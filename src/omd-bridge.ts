import { constants, lstat, mkdtemp, open, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import type { OmdProgressEvent, OmdSearchHit } from "./model.ts";
import { readSourceAnchor, readSourceAnchors } from "./source-locator.ts";
import type {
  AnswerModelCompatibilityStatus,
  HostedAiCatalog,
  HostedAiCheckResult,
  HostedAiCredentialState,
} from "./ollama-local-types.ts";
import {
  appendCommonExecutableDirectoriesToPath,
  type CapturePolishOptions,
  type CaptureSourceAccessOptions,
  omdCaptureArgs,
  parseOmdEvent,
  parsePythonShebang,
  sanitizeCaptureProgressEvent,
  prependExecutableDirectoryToPath,
} from "./omd-events.ts";
import type { CaptureRequest } from "./capture-request.ts";
import type { MarkdownFormattingMode } from "./markdown-formatting.ts";
import type { ReplacementTranscriptSegment } from "./transcript-repair.ts";
import { isXhsShortlinkSource, socialCaptureProvider } from "./omnibox-utils.ts";
import { redditCaptureFailureMessage, redditCaptureUrl } from "./reddit-capture.ts";
import { isHostedApiProvider, isStoredAiProvider, type HostedApiProvider } from "./ai-provider.ts";
import { omdProcessEnvironment } from "./process-environment.ts";
import { resolveOmdExecutablePath } from "./omd-discovery.ts";
import { capturedOutputVaultPath } from "./inbox.ts";
import { inspectVaultRelativeMarkdownPath, isContainedPath, normalizeRelativeMarkdownPath } from "./enrichment/path-safety.ts";

export interface SpawnResult {
  stdout: string;
  stderr: string;
  code: number;
}

export interface SpawnOptions {
  onStderrLine?: (line: string) => void;
  stdin?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  maxStdoutChars?: number;
  maxStderrChars?: number;
  maxStdoutBytes?: number;
  maxStderrBytes?: number;
  shell?: false;
  localWhisperModelsOnly?: boolean;
  networkSettings?: boolean;
  credentialProvider?: HostedApiProvider;
}

const DEFAULT_MAX_STDOUT_CHARS = 1_000_000;
const DEFAULT_MAX_STDERR_CHARS = 256_000;
const BRIDGE_TIMEOUT_MS = 95_000;
const HYBRID_BRIDGE_TIMEOUT_MS = 5 * 60_000;
const CAPTURE_TIMEOUT_MS = 10 * 60_000;
const MARKDOWN_FORMATTING_TIMEOUT_MS = 5 * 60_000;
const TRANSCRIPT_REPAIR_TIMEOUT_MS = 10 * 60_000;
const CAPTURE_INSPECT_TIMEOUT_MS = 30_000;
const MAX_CAPTURE_INSPECT_BYTES = 64 * 1024;
const WHICH_TIMEOUT_MS = 5_000;
const CAPTURE_MANIFEST_CLOCK_SKEW_MS = 1_000;
const CAPTURE_MANIFEST_RETRY_DELAYS_MS = [0, 75, 175, 350] as const;
const MAX_CAPTURE_MANIFEST_BYTES = 1_000_000;
const MAX_CAPTURE_MANIFESTS = 512;
const OMD_PLANNED_OUTPUT_NAME = /^\d{4}-\d{2}-\d{2}-.+-[0-9a-f]{8}\.md$/u;

export const MARKDOWN_FORMATTING_PROTECTED_CONTENT_MESSAGE =
  "The local model tried to change words, numbers, links, or another protected source detail. OMD discarded the result. Your note is unchanged.";

export const LOCAL_WHISPER_MODEL_MISSING_MESSAGE =
  "The local Whisper model is not installed or its cache is incomplete. Run OMD Home: Open setup guide, follow Audio transcription to install the model separately in Terminal, then retry. OMD Home does not download speech models.";
export const LOCAL_WHISPER_SETUP_REQUIRED_MESSAGE =
  "The selected faster-whisper backend requires tokenizers 0.15.2 or newer for offline model loading. Update tokenizers separately in the existing OMD Python environment, then retry. Run OMD Home: Open setup guide → Audio transcription for guidance. OMD Home does not install or update speech dependencies.";
export const LOCAL_WHISPER_TRANSCRIPTION_FAILED_MESSAGE =
  "Local Whisper could not produce a transcript. Run OMD Home: Open setup guide → Audio transcription to check the separately installed model and tools, then retry. OMD Home does not download speech models.";

function normalizeAnswerCompatibility(value: unknown): AnswerModelCompatibilityStatus {
  return value === "supported" || value === "unsupported" || value === "unverified"
    ? value
    : "unverified";
}

export interface AiPreview {
  preview: {
    provider: string;
    model: string;
    capability?: string;
    operation?: string;
    privacy_mode: string;
    destination_domain: string;
    character_count: number;
    estimated_input_tokens: number;
    sends_attachment?: boolean;
    policy_url?: string | null;
    data_handling_summary: string;
  };
  evidence: OmdSearchHit[];
  noEvidence?: boolean;
  consent_grant?: Record<string, unknown> | null;
  retrieval_mode?: "sparse" | "hybrid";
  retrieval_model?: string | null;
  warnings?: string[];
}

export interface AiAnswer {
  text: string;
  evidence: OmdSearchHit[];
  provider: string;
  model: string;
  retrieval_mode?: "sparse" | "hybrid";
  retrieval_model?: string | null;
  warnings?: string[];
  usage?: Record<string, number>;
  timing?: Record<string, number>;
  verification?: "numeric_evidence_fallback";
  embeddingFallbackModel?: string;
}

export type CaptureCookieStatus = "not_provided" | "found" | "missing" | "unreadable" | "invalid_format" | "wrong_domain" | "expired";

export interface CaptureInspection {
  detectedType: "douyin_url" | "xhs_url";
  ready: boolean;
  missingTools: string[];
  missingAuth: string[];
  blockingRisks: string[];
  cookieStatus: CaptureCookieStatus;
  cookieRuntimeRecheck: boolean;
}

export interface HybridRetrievalOptions {
  hybridRetrievalEnabled: boolean;
  embeddingModel: string;
  embeddingModelRevision?: string;
  semanticRerankEnabled: boolean;
}

export interface PreparedTranscriptRepairMedia {
  readonly path: string;
  readonly durationSeconds: number;
}

export interface RetranscribedTranscriptRange {
  readonly segments: readonly ReplacementTranscriptSegment[];
  readonly language: string | null;
  readonly chunkLanguages: readonly string[];
  readonly qualityWarnings: readonly string[];
  readonly suspectIntervals: readonly {
    readonly startSeconds: number;
    readonly endSeconds: number;
    readonly reasons: readonly string[];
  }[];
  readonly safeToApply: boolean;
  readonly contextStartSeconds: number;
  readonly contextEndSeconds: number;
}

export interface TranscriptRepairSessionRequest {
  readonly vaultPath: string;
  readonly configDir: string;
  readonly sessionId: string;
}

function normalizeCredential(value: Record<string, unknown> | undefined): HostedAiCredentialState | null {
  if (!value) return null;
  const provider = typeof value.provider === "string" ? value.provider : "";
  const envVar = typeof value.envVar === "string" ? value.envVar : "";
  const source = value.source;
  const keychainSupported = value.keychainSupported;
  if (!provider || !envVar) return null;
  if (source !== "missing" && source !== "env" && source !== "keychain") return null;
  if (typeof keychainSupported !== "boolean") return null;
  return {
    provider: provider as HostedAiCredentialState["provider"],
    envVar,
    source,
    keychainSupported,
    envPresent: typeof value.envPresent === "boolean" ? value.envPresent : source === "env",
    keychainPresent: typeof value.keychainPresent === "boolean" ? value.keychainPresent : source === "keychain",
  };
}

function normalizeSearchHits(value: unknown): OmdSearchHit[] | null {
  if (!Array.isArray(value)) return null;
  const hits: OmdSearchHit[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const record = item as Record<string, unknown>;
    if (
      typeof record.path !== "string"
      || typeof record.title !== "string"
      || typeof record.evidence !== "string"
      || typeof record.score !== "number"
      || !Number.isFinite(record.score)
    ) return null;
    const hit: OmdSearchHit = { path: record.path, title: record.title, evidence: record.evidence, score: record.score };
    if (typeof record.source_group === "string" && /^g[1-9][0-9]{0,2}$/u.test(record.source_group)) {
      hit.source_group = record.source_group;
    }
    if (Object.hasOwn(record, "source_anchors")) {
      const anchors = readSourceAnchors(record.source_anchors);
      if (anchors) {
        hit.source_anchors = anchors;
        if (anchors.length === 1) hit.source_anchor = anchors[0];
      }
    } else {
      const anchor = readSourceAnchor(record.source_anchor);
      if (anchor) hit.source_anchor = anchor;
    }
    hits.push(hit);
  }
  return hits;
}

function normalizeAiPreview(value: Record<string, unknown>): AiPreview | null {
  const previewValue = value.preview;
  if (!previewValue || typeof previewValue !== "object" || Array.isArray(previewValue)) return null;
  const preview = previewValue as Record<string, unknown>;
  const requiredStrings = ["provider", "model", "privacy_mode", "destination_domain", "data_handling_summary"] as const;
  if (requiredStrings.some((key) => typeof preview[key] !== "string" || !preview[key].trim())) return null;
  if (
    typeof preview.character_count !== "number"
    || !Number.isFinite(preview.character_count)
    || preview.character_count < 0
    || typeof preview.estimated_input_tokens !== "number"
    || !Number.isFinite(preview.estimated_input_tokens)
    || preview.estimated_input_tokens < 0
  ) return null;
  if (preview.policy_url !== undefined && preview.policy_url !== null && typeof preview.policy_url !== "string") return null;
  if (preview.sends_attachment !== undefined && typeof preview.sends_attachment !== "boolean") return null;
  const evidence = normalizeSearchHits(value.evidence);
  if (!evidence) return null;
  const retrievalMode = value.retrieval_mode;
  if (retrievalMode !== undefined && retrievalMode !== "sparse" && retrievalMode !== "hybrid") return null;
  const retrievalModel = value.retrieval_model;
  if (retrievalModel !== undefined && retrievalModel !== null && typeof retrievalModel !== "string") return null;
  const consentGrant = value.consent_grant;
  if (consentGrant !== undefined && consentGrant !== null && (typeof consentGrant !== "object" || Array.isArray(consentGrant))) return null;
  const warnings = value.warnings;
  const noEvidence = value.no_evidence;
  if (noEvidence !== undefined && typeof noEvidence !== "boolean") return null;
  if (warnings !== undefined && (!Array.isArray(warnings) || warnings.some((item) => typeof item !== "string"))) return null;
  return {
    preview: {
      provider: preview.provider as string,
      model: preview.model as string,
      capability: typeof preview.capability === "string" ? preview.capability : undefined,
      operation: typeof preview.operation === "string" ? preview.operation : undefined,
      privacy_mode: preview.privacy_mode as string,
      destination_domain: preview.destination_domain as string,
      character_count: preview.character_count,
      estimated_input_tokens: preview.estimated_input_tokens,
      sends_attachment: typeof preview.sends_attachment === "boolean" ? preview.sends_attachment : undefined,
      policy_url: preview.policy_url,
      data_handling_summary: preview.data_handling_summary as string,
    },
    evidence,
    noEvidence,
    consent_grant: consentGrant as Record<string, unknown> | null | undefined,
    retrieval_mode: retrievalMode,
    retrieval_model: retrievalModel,
    warnings: warnings as string[] | undefined,
  };
}

function normalizeNumberRecord(value: unknown): Record<string, number> | undefined | null {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result: Record<string, number> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "number" || !Number.isFinite(item) || item < 0) return null;
    result[key] = item;
  }
  return result;
}

function normalizePreparedTranscriptMedia(value: unknown): PreparedTranscriptRepairMedia | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.path !== "string" || !record.path.trim()) return null;
  if (typeof record.duration_seconds !== "number"
    || !Number.isFinite(record.duration_seconds)
    || record.duration_seconds <= 0) return null;
  return {
    path: record.path,
    durationSeconds: record.duration_seconds,
  };
}

function normalizeRetranscribedTranscriptRange(value: unknown): RetranscribedTranscriptRange | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.segments) || !record.segments.length) return null;
  const segments: ReplacementTranscriptSegment[] = [];
  for (const item of record.segments) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const segment = item as Record<string, unknown>;
    if (typeof segment.start !== "number" || !Number.isFinite(segment.start) || segment.start < 0
      || typeof segment.end !== "number" || !Number.isFinite(segment.end) || segment.end <= segment.start
      || typeof segment.text !== "string" || !segment.text.trim()) return null;
    segments.push({ start: segment.start, end: segment.end, text: segment.text.trim() });
  }
  const contextStart = record.context_start_seconds;
  const contextEnd = record.context_end_seconds;
  if (typeof contextStart !== "number" || !Number.isFinite(contextStart) || contextStart < 0
    || typeof contextEnd !== "number" || !Number.isFinite(contextEnd) || contextEnd <= contextStart) return null;
  if (record.language !== null && record.language !== undefined && typeof record.language !== "string") return null;
  const chunkLanguages = normalizeStringArray(record.chunk_languages);
  const qualityWarnings = normalizeStringArray(record.quality_warnings);
  if (!chunkLanguages || !qualityWarnings) return null;
  const suspectIntervals: Array<{
    startSeconds: number;
    endSeconds: number;
    reasons: readonly string[];
  }> = [];
  if (record.suspect_intervals !== undefined) {
    if (!Array.isArray(record.suspect_intervals)) return null;
    for (const item of record.suspect_intervals) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;
      const interval = item as Record<string, unknown>;
      const reasons = normalizeStringArray(interval.reasons);
      if (typeof interval.start !== "number" || !Number.isFinite(interval.start) || interval.start < 0
        || typeof interval.end !== "number" || !Number.isFinite(interval.end) || interval.end <= interval.start
        || !reasons || !reasons.length) return null;
      suspectIntervals.push({
        startSeconds: interval.start,
        endSeconds: interval.end,
        reasons,
      });
    }
  }
  if (record.safe_to_apply !== undefined && typeof record.safe_to_apply !== "boolean") return null;
  const safeToApply = record.safe_to_apply !== false
    && qualityWarnings.length === 0
    && suspectIntervals.length === 0;
  return {
    segments,
    language: typeof record.language === "string" && record.language.trim() ? record.language.trim() : null,
    chunkLanguages,
    qualityWarnings,
    suspectIntervals,
    safeToApply,
    contextStartSeconds: contextStart,
    contextEndSeconds: contextEnd,
  };
}

function normalizeStringArray(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const strings: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) return null;
    const normalized = item.trim();
    if (!strings.includes(normalized)) strings.push(normalized);
  }
  return strings;
}

function normalizeAiAnswer(value: Record<string, unknown>): AiAnswer | null {
  const text = value.text;
  const provider = value.provider;
  const model = value.model;
  if (
    value.grounding_contract_version !== 1
    ||
    typeof text !== "string"
    || !text.trim()
    || typeof provider !== "string"
    || !provider.trim()
    || typeof model !== "string"
    || !model.trim()
  ) return null;
  const evidence = normalizeSearchHits(value.evidence);
  if (!evidence) return null;
  const retrievalMode = value.retrieval_mode;
  if (retrievalMode !== undefined && retrievalMode !== "sparse" && retrievalMode !== "hybrid") return null;
  const retrievalModel = value.retrieval_model;
  if (retrievalModel !== undefined && retrievalModel !== null && typeof retrievalModel !== "string") return null;
  const warnings = value.warnings;
  if (warnings !== undefined && (!Array.isArray(warnings) || warnings.some((item) => typeof item !== "string"))) return null;
  const usage = normalizeNumberRecord(value.usage);
  const timing = normalizeNumberRecord(value.timing);
  if (usage === null || timing === null) return null;
  const verification = value.verification;
  if (verification !== undefined && verification !== "numeric_evidence_fallback") return null;
  if (warnings?.includes("answer_numeric_evidence_unverified")
    && verification !== "numeric_evidence_fallback") return null;
  if (verification === "numeric_evidence_fallback"
    && (!warnings?.includes("answer_numeric_evidence_unverified")
      || !text.startsWith("The model's numeric answer could not be verified. The generated answer was withheld."))) return null;
  return {
    text,
    evidence,
    provider,
    model,
    retrieval_mode: retrievalMode,
    retrieval_model: retrievalModel,
    warnings,
    usage,
    timing,
    ...(verification ? { verification } : {}),
  };
}

function assertGroundedAnswerContract(answer: AiAnswer): void {
  const warnings = new Set(answer.warnings ?? []);
  const missingCitations = warnings.has("answer_citation_coverage_incomplete");
  const invalidSections = warnings.has("answer_provenance_labels_missing");
  if (missingCitations && invalidSections) {
    throw new Error(
      "The answer model omitted claim citations and did not clearly separate facts from suggestions. No unverified answer was shown. Try again or ask a narrower question.",
    );
  }
  if (missingCitations) {
    throw new Error("The answer model did not cite every claim from the retrieved notes. No unverified answer was shown; try again or ask a narrower question.");
  }
  if (invalidSections) {
    throw new Error("The answer model did not clearly separate facts from suggestions. No unverified answer was shown. Try again.");
  }
  if (!answer.evidence.length) {
    throw new Error(
      "The answer model did not return a verifiable grounded answer. No retrieved evidence was attached, so no answer was shown.",
    );
  }
}

const BUNDLED_BRIDGE_BOOTSTRAP = "import json,sys\ns=json.loads(sys.stdin.readline())['source']\nexec(compile(s,'<omd-home-bridge>','exec'))";

export function pythonBridgeArgs(configuredPath: string, embeddedSource: string): string[] {
  const configured = configuredPath.trim();
  if (configured) {
    if (!path.isAbsolute(configured)) throw new Error("Choose an absolute path to the custom Python bridge in settings.");
    return [configured];
  }
  if (!embeddedSource.trim()) {
    throw new Error("The OMD Home Python bridge is unavailable. Choose a custom bridge path in settings.");
  }
  return ["-c", BUNDLED_BRIDGE_BOOTSTRAP];
}

function bridgeEnvironmentOptions(payload: Record<string, unknown>): Pick<SpawnOptions, "credentialProvider" | "networkSettings"> {
  const { action, provider } = payload;
  if (action === "capture_reddit_embed" || action === "prepare_transcript_repair_media") {
    return { networkSettings: typeof payload.source === "string" && /^https?:\/\//iu.test(payload.source) };
  }
  if (!isStoredAiProvider(provider) || !isHostedApiProvider(provider)) return {};
  switch (action) {
    case "hosted_credential_state":
    case "store_hosted_api_key":
    case "delete_hosted_api_key":
      return { credentialProvider: provider };
    case "discover_provider_models":
    case "check_provider_model":
      return { credentialProvider: provider, networkSettings: true };
    case "execute_ai":
      // The bridge still verifies the grant against the question and evidence.
      return payload.consent_granted === true && isPlainRecord(payload.consent_grant)
        ? { credentialProvider: provider, networkSettings: true }
        : {};
    default:
      return {};
  }
}

export function pythonBridgeStdin(
  configuredPath: string,
  embeddedSource: string,
  payload: Record<string, unknown>,
): string {
  if (configuredPath.trim()) return JSON.stringify(payload);
  return `${JSON.stringify({ source: embeddedSource })}\n${JSON.stringify(payload)}`;
}

export function windowsPythonCandidatesForOmd(omdExecutable: string): string[] {
  const executable = omdExecutable.trim().replaceAll("/", "\\");
  if (!path.win32.isAbsolute(executable)) return [];
  const scriptsDirectory = path.win32.dirname(executable);
  const candidates = [
    path.win32.join(scriptsDirectory, "python.exe"),
    path.win32.join(scriptsDirectory, "python3.exe"),
  ];
  if (path.win32.basename(scriptsDirectory).toLowerCase() === "scripts") {
    const environmentRoot = path.win32.dirname(scriptsDirectory);
    candidates.push(
      path.win32.join(environmentRoot, "python.exe"),
      path.win32.join(environmentRoot, "python3.exe"),
    );
  }
  return [...new Set(candidates)];
}

export async function firstVerifiedWindowsPython(
  omdExecutable: string,
  verify: (candidate: string) => Promise<boolean>,
): Promise<string | null> {
  for (const candidate of windowsPythonCandidatesForOmd(omdExecutable)) {
    if (await verify(candidate)) return candidate;
  }
  return null;
}

export function portableOmdAppContents(executable: string): string | null {
  const candidate = executable.trim();
  if (!path.posix.isAbsolute(candidate) || path.posix.basename(candidate) !== "omd") return null;
  const macos = path.posix.dirname(candidate);
  const contents = path.posix.dirname(macos);
  if (path.posix.basename(macos) !== "MacOS" || path.posix.basename(contents) !== "Contents"
    || path.posix.basename(path.posix.dirname(contents)) !== "OMD Engine.app") return null;
  return contents;
}

export async function resolvePortableOmdPython(
  executable: string,
  execute: (command: string, args: string[], options?: SpawnOptions) => Promise<SpawnResult>,
  signal?: AbortSignal,
): Promise<string | null> {
  const contents = portableOmdAppContents(executable);
  if (!contents) return null;
  signal?.throwIfAborted();
  const candidate = path.join(contents, "MacOS", "python3");
  try {
    const [bundleRoot, runtimeRoot, interpreter, launcher] = await Promise.all([
      realpath(contents),
      realpath(path.join(contents, "runtime")),
      realpath(candidate),
      realpath(executable),
    ]);
    if (!isContainedPath(bundleRoot, runtimeRoot) || !isContainedPath(runtimeRoot, interpreter)
      || !isContainedPath(bundleRoot, launcher)) return null;
    const probe = await execute(interpreter, ["-I", "-B", "-c", [
      "import json,os,sys,omd",
      "print(json.dumps({'version':list(sys.version_info[:2]),'prefix':os.path.realpath(sys.prefix),'module':os.path.realpath(getattr(omd,'__file__',None) or '')}))",
    ].join("\n")], {
      signal,
      shell: false,
      timeoutMs: WHICH_TIMEOUT_MS,
      maxStdoutChars: 4_096,
      maxStderrChars: 4_096,
    });
    signal?.throwIfAborted();
    if (probe.code !== 0) return null;
    const result = JSON.parse(probe.stdout) as Record<string, unknown> | null;
    if (!result || typeof result !== "object" || !Array.isArray(result.version) || result.version[0] !== 3
      || typeof result.version[1] !== "number" || result.version[1] < 12
      || result.prefix !== runtimeRoot || typeof result.module !== "string"
      || !isContainedPath(runtimeRoot, result.module)) return null;
    return interpreter;
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
    return null;
  }
}

export class OmdBridge {
  private readonly omdExecutable: () => string;
  private readonly pythonExecutable: () => string;
  private readonly bridgePath: () => string;
  private readonly embeddedBridgeSource: () => string;
  private readonly activeControllers = new Set<AbortController>();

  constructor(
    omdExecutable: () => string,
    pythonExecutable: () => string,
    bridgePath: () => string,
    embeddedBridgeSource: () => string = () => "",
  ) {
    this.omdExecutable = omdExecutable;
    this.pythonExecutable = pythonExecutable;
    this.bridgePath = bridgePath;
    this.embeddedBridgeSource = embeddedBridgeSource;
  }

  async capture(
    executable: string,
    request: CaptureRequest,
    vaultPath: string,
    polish: CapturePolishOptions,
    sourceAccess: CaptureSourceAccessOptions,
    onEvent: (event: OmdProgressEvent) => void,
    signal?: AbortSignal,
  ): Promise<string | null> {
    this.assertDesktop();
    if (isFasterWhisperBackend()) {
      const inspection = await this.spawnManagedProcess(executable, ["inspect", request.source, "--json"], {
        signal,
        networkSettings: /^https?:\/\//iu.test(request.source),
        timeoutMs: CAPTURE_INSPECT_TIMEOUT_MS,
        maxStdoutBytes: MAX_CAPTURE_INSPECT_BYTES,
        maxStderrBytes: 16 * 1024,
        shell: false,
      });
      signal?.throwIfAborted();
      const inspected = parseJsonLine(inspection.stdout);
      const type = isPlainRecord(inspected) ? inspected.detected_type : undefined;
      if (inspection.code !== 0 || !isNonTranscribingCaptureType(type)) {
        await this.callPythonBridge({ action: "check_local_whisper_compatibility" }, { signal, engineExecutable: executable });
      }
    }
    const captureStartedAt = Date.now();
    const diagnosticLines: string[] = [];
    const canReadRedditEmbed = Boolean(redditCaptureUrl(request.source)
      && (this.embeddedBridgeSource().trim() || this.bridgePath().trim()));
    const deferredErrors: OmdProgressEvent[] = [];
    let result: SpawnResult;
    try {
      result = await this.spawnManagedProcess(
        executable,
        omdCaptureArgs(request, vaultPath, polish, sourceAccess),
        {
          signal,
          localWhisperModelsOnly: true,
          networkSettings: /^https?:\/\//iu.test(request.source),
          timeoutMs: CAPTURE_TIMEOUT_MS,
          maxStdoutChars: 32_000,
          maxStderrChars: 1_000_000,
          onStderrLine: (line) => {
            diagnosticLines.push(line.slice(0, 2_000));
            if (diagnosticLines.length > 16) diagnosticLines.shift();
            const event = parseOmdEvent(line);
            if (event) {
              const surfacedEvent = event.event === "error" || event.event === "fatal"
                ? { ...event, message: mapCaptureEventToUserMessage(event, request.source, diagnosticLines.join("\n")) }
                : event;
              const sanitized = sanitizeCaptureProgressEvent(surfacedEvent, [
                sourceAccess.douyinCookiesPath,
                sourceAccess.xhsCookiesPath,
              ]);
              if (canReadRedditEmbed && (event.event === "error" || event.event === "fatal")
                && ["fetch_failed", "parse_failed"].includes(event.kind ?? "")) {
                deferredErrors.push(sanitized);
              } else onEvent(sanitized);
            }
          },
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new Error(captureProcessErrorMessage(error), { cause: error });
    }
    signal?.throwIfAborted();
    if (result.code !== 0) {
      const failure = captureErrorMessage(result.stderr, request.source);
      const terminal = result.stderr.split(/\r?\n/u).map(parseOmdEvent)
        .findLast((event) => event?.event === "error" || event?.event === "fatal");
      if (canReadRedditEmbed && ["fetch_failed", "parse_failed"].includes(terminal?.kind ?? "")
        && !/\b(?:HTTP(?:\s*Error)?\s*:?\s*|returned error\s+)429\b/iu.test(result.stderr)) {
        onEvent({ v: 1, ts: Date.now() / 1_000, event: "stage", name: "Reddit", message: "Reading Reddit's public embed" });
        try {
          const response = await this.callPythonBridge({
            action: "capture_reddit_embed", source: request.source, vault: vaultPath,
            tags: request.tags.map((tag) => tag.trim().replace(/^#/u, "")).filter(Boolean),
            polish_md: request.polish && polish.enabled, model: polish.model, host: polish.host,
          }, {
            signal,
            onStderrLine: (line) => {
              const event = parseOmdEvent(line);
              if (event) onEvent(sanitizeCaptureProgressEvent(event));
            },
          });
          signal?.throwIfAborted();
          if (typeof response.output !== "string") throw new Error("OMD returned no verified Reddit note.");
          return await resolveOmdCaptureOutput(response.output, request.source, vaultPath, captureStartedAt);
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") throw error;
          for (const event of deferredErrors) onEvent(event);
          throw new Error(`${failure} Automatic recovery from Reddit's public embed also failed: ${error instanceof Error ? error.message : "Try again later."}`, { cause: error });
        }
      }
      for (const event of deferredErrors) onEvent(event);
      throw new Error(failure);
    }
    const done = result.stderr.split(/\r?\n/).map(parseOmdEvent).findLast((event) => event?.event === "done");
    return await resolveOmdCaptureOutput(done?.output ?? null, request.source, vaultPath, captureStartedAt);
  }

  async previewMarkdownFormatting(
    executable: string,
    markdown: string,
    model: string,
    host: string,
    signal?: AbortSignal,
    mode: MarkdownFormattingMode = "layout-only",
  ): Promise<string> {
    this.assertDesktop();
    const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "omd-home-format-"));
    const temporaryNote = path.join(temporaryDirectory, "note.md");
    try {
      signal?.throwIfAborted();
      await writeFile(temporaryNote, markdown, "utf8");
      const args = [
        temporaryNote,
        "--polish-md",
        "--polish-md-model",
        model,
        "--polish-md-host",
        host,
        "--json-events",
      ];
      if (mode === "transcript-cleanup") args.push("--polish-md-transcript-cleanup");
      const result = await this.spawnManagedProcess(executable, args, {
        signal,
        shell: false,
        timeoutMs: MARKDOWN_FORMATTING_TIMEOUT_MS,
        maxStdoutChars: 32_000,
        maxStderrChars: 1_000_000,
      });
      signal?.throwIfAborted();
      if (result.code !== 0) {
        throw new Error("OMD could not improve formatting. The note was not changed.");
      }
      const formattingFailure = markdownFormattingFailureMessage(result.stderr);
      if (formattingFailure) throw new Error(formattingFailure);
      const formatted = await readFile(temporaryNote, "utf8");
      if (!formatted.trim()) {
        throw new Error("OMD returned an empty formatting preview. The note was not changed.");
      }
      return formatted;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      if (error instanceof Error && (
        /note was not changed/u.test(error.message)
        || error.message === MARKDOWN_FORMATTING_PROTECTED_CONTENT_MESSAGE
      )) throw error;
      throw new Error("OMD could not improve formatting. The note was not changed.", { cause: error });
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }

  async inspectCaptureSource(
    executable: string,
    source: string,
    expectedType: "douyin_url" | "xhs_url",
    cookiesPath: string,
    signal?: AbortSignal,
  ): Promise<CaptureInspection> {
    this.assertDesktop();
    const args = ["inspect", source, "--json", "--with-readiness"];
    if (cookiesPath.trim()) args.push("--cookies", cookiesPath.trim());
    const result = await this.spawnManagedProcess(executable, args, {
      signal,
      networkSettings: true,
      shell: false,
      timeoutMs: CAPTURE_INSPECT_TIMEOUT_MS,
      maxStdoutBytes: MAX_CAPTURE_INSPECT_BYTES,
      maxStderrBytes: 16 * 1024,
      maxStdoutChars: MAX_CAPTURE_INSPECT_BYTES,
      maxStderrChars: 16 * 1024,
    });
    if (result.code !== 0) {
      throw new Error("OMD could not check this social source. Update OMD or verify the link, then try again.");
    }
    const inspection = parseCaptureInspection(result.stdout);
    if (!inspection || inspection.detectedType !== expectedType) {
      throw new Error("OMD could not verify this link as the selected social source. Check the link and try again.");
    }
    return inspection;
  }

  async prepareTranscriptRepairMedia(
    session: TranscriptRepairSessionRequest,
    source: string,
    cookiesPath: string,
    signal?: AbortSignal,
  ): Promise<PreparedTranscriptRepairMedia> {
    const response = await this.callPythonBridge({
      action: "prepare_transcript_repair_media",
      vault: session.vaultPath,
      config_dir: session.configDir,
      session_id: session.sessionId,
      source,
      cookies_path: cookiesPath || null,
    }, { signal });
    const media = normalizePreparedTranscriptMedia(response.media);
    if (!media) throw new Error("OMD Home bridge returned invalid transcript review media.");
    return media;
  }

  async retranscribeTranscriptRange(
    session: TranscriptRepairSessionRequest,
    mediaPath: string,
    startSeconds: number,
    endSeconds: number,
    language: string | null,
    signal?: AbortSignal,
  ): Promise<RetranscribedTranscriptRange> {
    const response = await this.callPythonBridge({
      action: "retranscribe_transcript_range",
      vault: session.vaultPath,
      config_dir: session.configDir,
      session_id: session.sessionId,
      media_path: mediaPath,
      start_seconds: startSeconds,
      end_seconds: endSeconds,
      context_seconds: 8,
      chunk_seconds: 25,
      language,
    }, { signal });
    const transcript = normalizeRetranscribedTranscriptRange(response.transcript);
    if (!transcript) throw new Error("OMD Home bridge returned an invalid transcript range.");
    return transcript;
  }

  async search(vaultPath: string, query: string, signal?: AbortSignal): Promise<OmdSearchHit[]> {
    const response = await this.callPythonBridge({ action: "search", vault: vaultPath, query, limit: 10 }, { signal });
    return Array.isArray(response.hits) ? response.hits as OmdSearchHit[] : [];
  }

  async storeHostedApiKey(
    provider: HostedAiCredentialState["provider"],
    apiKey: string,
    signal?: AbortSignal,
  ): Promise<HostedAiCredentialState> {
    const response = await this.callPythonBridge(
      { action: "store_hosted_api_key", provider, api_key: apiKey },
      { signal },
    );
    const credential = normalizeCredential(response.credential as Record<string, unknown> | undefined);
    if (!credential) throw new Error("OMD Home bridge returned an invalid credential state");
    return credential;
  }

  async hostedCredentialState(
    provider: HostedAiCredentialState["provider"],
    signal?: AbortSignal,
  ): Promise<HostedAiCredentialState> {
    const response = await this.callPythonBridge({ action: "hosted_credential_state", provider }, { signal });
    const credential = normalizeCredential(response.credential as Record<string, unknown> | undefined);
    if (!credential) throw new Error("OMD Home bridge returned an invalid credential state");
    return credential;
  }

  async deleteHostedApiKey(
    provider: HostedAiCredentialState["provider"],
    signal?: AbortSignal,
  ): Promise<HostedAiCredentialState> {
    const response = await this.callPythonBridge({ action: "delete_hosted_api_key", provider }, { signal });
    const credential = normalizeCredential(response.credential as Record<string, unknown> | undefined);
    if (!credential) throw new Error("OMD Home bridge returned an invalid credential state");
    return credential;
  }

  async discoverProviderModels(
    provider: HostedAiCredentialState["provider"],
    signal?: AbortSignal,
  ): Promise<HostedAiCatalog> {
    const response = await this.callPythonBridge({ action: "discover_provider_models", provider }, { signal });
    return {
      provider,
      destinationDomain: typeof response.destination_domain === "string" ? response.destination_domain : "",
      models: Array.isArray(response.models) ? response.models.filter((value): value is string => typeof value === "string") : [],
      elapsedSeconds: typeof response.elapsed_seconds === "number" ? response.elapsed_seconds : undefined,
      credential: normalizeCredential(response.credential as Record<string, unknown> | undefined) ?? undefined,
    };
  }

  async checkProviderModel(
    provider: HostedAiCredentialState["provider"],
    model: string,
    signal?: AbortSignal,
  ): Promise<HostedAiCheckResult> {
    const response = await this.callPythonBridge({ action: "check_provider_model", provider, model }, { signal });
    const normalizedAnswerCompatibility = normalizeAnswerCompatibility(response.answer_compatibility);
    const answerContract = typeof response.answer_contract === "string" && response.answer_contract.trim()
      ? response.answer_contract.trim()
      : null;
    const answerCompatibility = normalizedAnswerCompatibility === "supported" && answerContract === null
      ? "unverified"
      : normalizedAnswerCompatibility;
    const backendReason = typeof response.answer_compatibility_reason === "string"
      && response.answer_compatibility_reason.trim()
      ? response.answer_compatibility_reason.trim()
      : null;
    const answerCompatibilityReason = normalizedAnswerCompatibility === "supported" && answerContract === null
      ? `OMD reported ${model} as compatible without identifying the answer contract. Run Check setup after updating OMD.`
      : backendReason ?? `OMD did not verify ${model} against the selected provider's answer contract.`;
    return {
      provider,
      destinationDomain: typeof response.destination_domain === "string" ? response.destination_domain : "",
      models: Array.isArray(response.models) ? response.models.filter((value): value is string => typeof value === "string") : [],
      elapsedSeconds: typeof response.elapsed_seconds === "number" ? response.elapsed_seconds : undefined,
      credential: normalizeCredential(response.credential as Record<string, unknown> | undefined) ?? undefined,
      model: typeof response.model === "string" ? response.model : model,
      available: response.available === true,
      alternativeModels: Array.isArray(response.alternative_models)
        ? response.alternative_models.filter((value): value is string => typeof value === "string")
        : [],
      answerCompatibility,
      answerCompatibilityReason,
      answerContract,
    };
  }

  async previewAi(
    vaultPath: string,
    query: string,
    provider: string,
    model: string,
    endpoint: string,
    retrieval: HybridRetrievalOptions,
    signal?: AbortSignal,
  ): Promise<AiPreview> {
    const response = await this.callPythonBridge({
      action: "preview_ai",
      vault: vaultPath,
      query,
      provider,
      model,
      endpoint,
      limit: 8,
      hybrid_retrieval_enabled: retrieval.hybridRetrievalEnabled,
      embedding_model: retrieval.embeddingModel,
      embedding_model_revision: retrieval.embeddingModelRevision ?? null,
      semantic_rerank_enabled: retrieval.semanticRerankEnabled,
    }, { signal });
    const preview = normalizeAiPreview(response);
    if (!preview) throw new Error("OMD Home bridge returned an invalid AI preview.");
    return preview;
  }

  async executeAi(
    vaultPath: string,
    query: string,
    provider: string,
    model: string,
    endpoint: string,
    consentGranted: boolean,
    consentGrant: Record<string, unknown> | null,
    retrieval: HybridRetrievalOptions,
    signal?: AbortSignal,
  ): Promise<AiAnswer> {
    const response = await this.callPythonBridge({
      action: "execute_ai",
      vault: vaultPath,
      query,
      provider,
      model,
      endpoint,
      consent_granted: consentGranted,
      consent_grant: consentGrant,
      limit: 8,
      hybrid_retrieval_enabled: retrieval.hybridRetrievalEnabled,
      embedding_model: retrieval.embeddingModel,
      embedding_model_revision: retrieval.embeddingModelRevision ?? null,
      semantic_rerank_enabled: retrieval.semanticRerankEnabled,
    }, { signal });
    const answer = normalizeAiAnswer(response);
    if (!answer) {
      throw new Error(
        "OMD Home bridge returned an invalid AI answer. Grounding contract v1 is required; use the bundled bridge or update the custom bridge. No answer was shown.",
      );
    }
    assertGroundedAnswerContract(answer);
    return answer;
  }

  private async callPythonBridge(
    payload: Record<string, unknown>,
    options: { signal?: AbortSignal; onStderrLine?: (line: string) => void; engineExecutable?: string } = {},
  ): Promise<Record<string, unknown>> {
    this.assertDesktop();
    const configuredBridgePath = this.bridgePath();
    const embeddedBridgeSource = this.embeddedBridgeSource();
    const args = pythonBridgeArgs(configuredBridgePath, embeddedBridgeSource);
    let result: SpawnResult;
    try {
      const python = await this.resolvePythonExecutable(options.signal, options.engineExecutable);
      result = await this.spawnManagedProcess(python.executable, python.isolated ? ["-I", "-B", ...args] : args, {
        ...bridgeEnvironmentOptions(payload),
        stdin: pythonBridgeStdin(configuredBridgePath, embeddedBridgeSource, payload),
        timeoutMs: bridgeTimeoutMs(payload),
        signal: options.signal,
        localWhisperModelsOnly: payload.action === "retranscribe_transcript_range",
        onStderrLine: options.onStderrLine,
        maxStdoutChars: DEFAULT_MAX_STDOUT_CHARS,
        maxStderrChars: DEFAULT_MAX_STDERR_CHARS,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new Error(bridgeProcessErrorMessage(error), { cause: error });
    }
    options.signal?.throwIfAborted();
    const response = parseBridgeResponse(result.stdout);
    if (result.code !== 0) {
      if (response?.ok === false) throw bridgeError(response.error, "OMD Home bridge failed");
      throw new Error(bridgeProcessFailureMessage(result.stderr, result.code));
    }
    if (!response) throw new Error("OMD Home bridge returned no response");
    if (response.ok !== true) throw bridgeError(response.error, "OMD Home bridge rejected the request");
    return response;
  }

  private async resolvePythonExecutable(signal?: AbortSignal, engineExecutable?: string): Promise<{ executable: string; isolated: boolean }> {
    const configured = engineExecutable === undefined ? this.pythonExecutable().trim() : "";
    if (/[\\/]/u.test(configured) && !path.isAbsolute(configured)) {
      throw new Error("Choose an absolute path to the Python interpreter in settings.");
    }
    if (configured) return { executable: configured, isolated: false };
    const executable = await resolveOmdExecutablePath(
      engineExecutable ?? this.omdExecutable(),
      process.platform,
      async (command, args, options = {}) => await this.spawnManagedProcess(command, args, options),
      signal,
    );
    if (process.platform === "win32") {
      const interpreter = await firstVerifiedWindowsPython(executable, async (candidate) => {
        try {
          const result = await this.spawnManagedProcess(candidate, ["--version"], {
            signal,
            timeoutMs: WHICH_TIMEOUT_MS,
            maxStdoutChars: 16_000,
            maxStderrChars: 16_000,
          });
          return result.code === 0 && /\bPython\s+\d+(?:\.\d+)+/u.test(`${result.stdout}\n${result.stderr}`);
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") throw error;
          return false;
        }
      });
      if (!interpreter) {
        throw new Error("Could not find Python beside the detected OMD launcher. Open Advanced OMD paths to choose the environment's python.exe.");
      }
      return { executable: interpreter, isolated: false };
    }
    const canonicalExecutable = await realpath(executable).catch(() => executable);
    const portableExecutable = portableOmdAppContents(canonicalExecutable) ? canonicalExecutable : executable;
    if (portableOmdAppContents(portableExecutable)) {
      const interpreter = await resolvePortableOmdPython(
        portableExecutable,
        async (command, args, options = {}) => await this.spawnManagedProcess(command, args, options),
        signal,
      );
      if (!interpreter) {
        throw new Error("The OMD Engine runtime could not be verified. Select a compatible OMD CLI executable in Advanced OMD paths, then choose Check again in OMD Home settings.");
      }
      return { executable: interpreter, isolated: true };
    }
    const interpreter = await readLauncherInterpreter(executable);
    if (!interpreter) throw new Error("Could not determine OMD's Python interpreter. Open Advanced OMD paths to choose it.");
    return { executable: interpreter, isolated: false };
  }

  private assertDesktop(): void {
    if (!isDesktopApp()) throw new Error("This OMD action requires the desktop Obsidian app");
  }

  dispose(): void {
    for (const controller of this.activeControllers) controller.abort();
    this.activeControllers.clear();
  }

  cancelActive(): void { this.dispose(); }

  private async spawnManagedProcess(command: string, args: string[], options: SpawnOptions): Promise<SpawnResult> {
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (options.signal?.aborted) {
      controller.abort();
    } else {
      options.signal?.addEventListener("abort", relayAbort, { once: true });
    }
    this.activeControllers.add(controller);
    try {
      return await spawnProcess(command, args, { ...options, signal: controller.signal });
    } finally {
      options.signal?.removeEventListener("abort", relayAbort);
      this.activeControllers.delete(controller);
    }
  }
}

function markdownFormattingFailureMessage(stderr: string): string | null {
  let failed = false;
  for (const line of stderr.split(/\r?\n/u)) {
    const event = parseOmdEvent(line);
    if (!event) continue;
    if (event.event === "error" || event.event === "fatal") {
      failed = true;
      continue;
    }
    if (event.event !== "warn" || typeof event.message !== "string") continue;
    const warning = event.message.toLowerCase();
    if (
      warning.includes("model changed source content")
      || warning.includes("model changed numeric content")
      || warning.includes("model changed protected link")
      || warning.includes("model changed protected links")
      || warning.includes("model changed semantic operators")
    ) {
      return MARKDOWN_FORMATTING_PROTECTED_CONTENT_MESSAGE;
    }
    failed ||= warning.includes("markdown polish skipped")
      || (warning.includes("polish chunk") && warning.includes("failed"))
      || warning.includes("markdown polish failed");
  }
  return failed ? "OMD could not improve formatting. The note was not changed." : null;
}

async function readLauncherInterpreter(executable: string): Promise<string | null> {
  const file = await open(executable, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    if (!info.isFile()) return null;
    const buffer = Buffer.alloc(256);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    const header = buffer.toString("utf8", 0, bytesRead);
    if (bytesRead < info.size && !header.includes("\n")) return null;
    return parsePythonShebang(header);
  } finally {
    await file.close();
  }
}

function captureMarkdownPath(output: string, vaultRoot: string, realVaultRoot: string): string | null {
  // Inbox writes to this file. Never let normalization select a different note.
  if (typeof output !== "string" || output !== output.trim()) return null;
  if (path.sep === "/" && output.includes("\\")) return null;
  const relative = capturedOutputVaultPath(output, vaultRoot) ?? capturedOutputVaultPath(output, realVaultRoot);
  return relative && normalizeRelativeMarkdownPath(relative) === relative ? relative : null;
}

export async function resolveOmdCaptureOutput(
  reportedOutput: string | null,
  source: string,
  vaultRoot: string,
  captureStartedAt: number,
): Promise<string | null> {
  if (!reportedOutput) return null;
  const root = await realpath(vaultRoot).catch(() => null);
  if (!root) return null;
  // Both the launcher and the sidecar can report a path. Validate each
  // against the configured vault or its canonical name before touching it.
  const relative = captureMarkdownPath(reportedOutput, vaultRoot, root);
  if (!relative) return null;
  const result = path.isAbsolute(reportedOutput) ? path.join(vaultRoot, relative) : relative;
  if (!OMD_PLANNED_OUTPUT_NAME.test(path.basename(relative))
    && (await inspectVaultRelativeMarkdownPath(root, relative)).ok) return result;

  for (const delayMs of CAPTURE_MANIFEST_RETRY_DELAYS_MS) {
    if (delayMs > 0) await pause(delayMs);
    const resolved = await matchingCaptureManifestOutput(relative, source, vaultRoot, root, captureStartedAt);
    if (resolved) return resolved;
  }
  return (await inspectVaultRelativeMarkdownPath(root, relative)).ok ? result : null;
}

async function matchingCaptureManifestOutput(
  relative: string,
  source: string,
  vaultRoot: string,
  realVaultRoot: string,
  captureStartedAt: number,
): Promise<string | null> {
  try {
    // The planned file may already have been renamed. Check the parent
    // components separately so even an absent note cannot redirect the scan.
    let directory = realVaultRoot;
    for (const component of relative.split("/").slice(0, -1)) {
      directory = path.join(directory, component);
      if (!(await lstat(directory)).isDirectory()) return null;
    }

    const entries = (await readdir(directory, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && !entry.name.startsWith(".") && entry.name.endsWith(".omd.json"))
      .slice(0, MAX_CAPTURE_MANIFESTS);
    let best: { output: string; updatedAt: number } | null = null;
    for (const entry of entries) {
      const manifestPath = path.join(directory, entry.name);
      const data = await readCaptureManifest(manifestPath).catch(() => null);
      if (!data) continue;
      const { manifest, mtimeMs } = data;
      if (!manifest || !captureManifestMatchesSource(manifest, source)) continue;
      const updatedAt = captureManifestTimestamp(manifest, mtimeMs);
      if (updatedAt < captureStartedAt - CAPTURE_MANIFEST_CLOCK_SKEW_MS) continue;

      const output = typeof manifest.output === "string" ? manifest.output : "";
      if (!path.isAbsolute(output)) continue;
      const candidate = captureMarkdownPath(output, vaultRoot, realVaultRoot);
      if (!candidate || path.relative(path.dirname(relative), path.dirname(candidate))) continue;
      const checked = await inspectVaultRelativeMarkdownPath(realVaultRoot, candidate);
      if (!checked.ok || !checked.absolutePath || path.relative(directory, path.dirname(checked.absolutePath))) continue;
      if (!best || updatedAt > best.updatedAt) best = { output: path.join(vaultRoot, candidate), updatedAt };
    }
    return best?.output ?? null;
  } catch {
    return null;
  }
}

async function readCaptureManifest(filename: string) {
  const file = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat();
    const { size, mtimeMs } = info;
    if (!info.isFile() || size <= 0 || size > MAX_CAPTURE_MANIFEST_BYTES) return null;
    const buffer = Buffer.alloc(size);
    const { bytesRead } = await file.read(buffer, 0, size, 0);
    if (bytesRead !== size) return null;
    return { manifest: parseCaptureManifest(buffer.toString("utf8")), mtimeMs };
  } finally {
    await file.close();
  }
}

function parseCaptureManifest(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function captureManifestMatchesSource(manifest: Record<string, unknown>, source: string): boolean {
  const expectedIdentity = persistedCaptureSourceIdentity(source);
  return [manifest.source, manifest.local_source_path].some((candidate) => (
    typeof candidate === "string"
    && persistedCaptureSourceIdentity(candidate) === expectedIdentity
  ));
}

function persistedCaptureSourceIdentity(source: string): string {
  if (socialCaptureProvider(source) !== "xhs") return source;
  const queryIndex = source.indexOf("?");
  const fragmentIndex = source.indexOf("#");
  const boundary = [queryIndex, fragmentIndex]
    .filter((index) => index >= 0)
    .reduce((lowest, index) => Math.min(lowest, index), source.length);
  return source.slice(0, boundary);
}

function captureManifestTimestamp(manifest: Record<string, unknown>, fallback: number): number {
  for (const field of ["updated_at", "created_at"] as const) {
    const value = manifest[field];
    if (typeof value !== "string") continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function bridgeTimeoutMs(payload: Record<string, unknown>): number {
  const action = typeof payload.action === "string" ? payload.action : "";
  if (action === "capture_reddit_embed") return CAPTURE_TIMEOUT_MS;
  if (action === "prepare_transcript_repair_media" || action === "retranscribe_transcript_range") {
    return TRANSCRIPT_REPAIR_TIMEOUT_MS;
  }
  const hybridEnabled = payload.hybrid_retrieval_enabled === true;
  if (hybridEnabled && (action === "preview_ai" || action === "execute_ai")) {
    return HYBRID_BRIDGE_TIMEOUT_MS;
  }
  return BRIDGE_TIMEOUT_MS;
}


export async function spawnProcess(
  command: string,
  args: string[],
  options: SpawnOptions = {},
): Promise<SpawnResult> {
  const runtimeWindow = window as Window & { require?: (id: string) => typeof import("node:child_process") };
  if (!runtimeWindow.require) throw new Error("Desktop process APIs are unavailable");
  const { spawn } = runtimeWindow.require("node:child_process");
  const delimiter = process.platform === "win32" ? ";" : ":";
  const env = omdProcessEnvironment(options.networkSettings === true, options.credentialProvider);
  const configuredPath = prependExecutableDirectoryToPath(command, env.PATH ?? "", delimiter);
  env.PATH = appendCommonExecutableDirectoriesToPath(configuredPath, homedir(), delimiter, process.platform);
  if (options.localWhisperModelsOnly) {
    env.HF_HUB_OFFLINE = "1";
    env.HF_HUB_DISABLE_TELEMETRY = "1";
    env.TRANSFORMERS_OFFLINE = "1";
  }
  return await new Promise((resolve, reject) => {
    const {
      onStderrLine,
      stdin,
      timeoutMs,
      signal,
      maxStdoutChars = DEFAULT_MAX_STDOUT_CHARS,
      maxStderrChars = DEFAULT_MAX_STDERR_CHARS,
      maxStdoutBytes,
      maxStderrBytes,
    } = options;
    const child = spawn(command, args, {
      env,
      shell: false,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let pending = "";
    let failure: Error | null = null;
    let stdinFailure: Error | null = null;
    let settled = false;
    let forceKillTimer: number | null = null;
    const killTree = (signalName: NodeJS.Signals) => {
      if (process.platform !== "win32" && typeof child.pid === "number") {
        try {
          process.kill(-child.pid, signalName);
          return;
        } catch {
          // The process may have already left its group; retain the direct-child fallback.
        }
      }
      child.kill(signalName);
    };
    const stop = (error: Error) => {
      if (failure) return;
      failure = error;
      killTree("SIGTERM");
      forceKillTimer = window.setTimeout(() => {
        forceKillTimer = null;
        killTree("SIGKILL");
      }, 1_000);
    };
    const timeoutHandle = timeoutMs === undefined
      ? null
      : window.setTimeout(() => stop(new Error(`Process timed out after ${timeoutMs}ms`)), timeoutMs);
    const abort = () => stop(abortError());
    const cleanup = (keepForceKill = false) => {
      if (timeoutHandle) window.clearTimeout(timeoutHandle);
      if (forceKillTimer && !keepForceKill) {
        window.clearTimeout(forceKillTimer);
        forceKillTimer = null;
      }
      signal?.removeEventListener("abort", abort);
    };
    const failForOverflow = (stream: "stdout" | "stderr", limit: number) => {
      if (failure) return;
      stop(new Error(`Process ${stream} exceeded ${limit} characters`));
    };
    const failForByteOverflow = (stream: "stdout" | "stderr", limit: number) => {
      if (failure) return;
      stop(new Error(`Process ${stream} exceeded ${limit} bytes`));
    };
    if (signal?.aborted) {
      abort();
    } else if (signal) {
      signal.addEventListener("abort", abort, { once: true });
    }
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      stdoutBytes += Buffer.byteLength(chunk, "utf8");
      if (stdout.length > maxStdoutChars) failForOverflow("stdout", maxStdoutChars);
      if (maxStdoutBytes !== undefined && stdoutBytes > maxStdoutBytes) failForByteOverflow("stdout", maxStdoutBytes);
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
      stderrBytes += Buffer.byteLength(chunk, "utf8");
      if (stderr.length > maxStderrChars) {
        failForOverflow("stderr", maxStderrChars);
        return;
      }
      if (maxStderrBytes !== undefined && stderrBytes > maxStderrBytes) {
        failForByteOverflow("stderr", maxStderrBytes);
        return;
      }
      pending += chunk;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() ?? "";
      for (const line of lines) onStderrLine?.(line);
    });
    child.stdin.on("error", (error: Error) => {
      stdinFailure = error;
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    });
    child.on("close", (code: number | null) => {
      if (settled) return;
      settled = true;
      // A direct child can exit on SIGTERM while a nested converter ignores it.
      // Keep the bounded SIGKILL escalation alive until it has reached the group.
      cleanup(failure !== null);
      if (pending) onStderrLine?.(pending);
      if (failure) {
        reject(failure);
        return;
      }
      if (stdinFailure && code === 0) {
        reject(stdinFailure);
        return;
      }
      if (code === null) {
        reject(new Error("Process ended without an exit code"));
        return;
      }
      resolve({ stdout, stderr, code });
    });
    if (stdin !== undefined) child.stdin.end(stdin); else child.stdin.end();
  });
}

function abortError(): Error {
  const error = new Error("Process aborted");
  error.name = "AbortError";
  return error;
}

function parseJsonLine(value: string): unknown {
  const line = value.trim().split(/\r?\n/).findLast(Boolean);
  if (!line) return null;
  try {
    return JSON.parse(line) as unknown;
  } catch {
    return null;
  }
}

export function parseBridgeResponse(value: string): Record<string, unknown> | null {
  const parsed = parseJsonLine(value);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

export function parseCaptureInspection(value: string): CaptureInspection | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;
  const detectedType = parsed.detected_type;
  if (detectedType !== "douyin_url" && detectedType !== "xhs_url") return null;
  if (!isPlainRecord(parsed.readiness)) return null;
  const readiness = parsed.readiness;
  if (typeof readiness.ready !== "boolean") return null;
  const missingTools = boundedInspectionStrings(readiness.missing_tools, 16, 64);
  const missingAuth = boundedInspectionStrings(readiness.missing_auth, 8, 64);
  const blockingRisks = boundedInspectionStrings(readiness.blocking_risks, 16, 64);
  if (!missingTools || !missingAuth || !blockingRisks || !isPlainRecord(readiness.cookies_file)) return null;
  const cookieStatus = readiness.cookies_file.status;
  if (!isCaptureCookieStatus(cookieStatus)) return null;
  if (typeof readiness.cookie_runtime_recheck !== "boolean") return null;
  return {
    detectedType,
    ready: readiness.ready,
    missingTools,
    missingAuth,
    blockingRisks,
    cookieStatus,
    cookieRuntimeRecheck: readiness.cookie_runtime_recheck,
  };
}

export function captureInspectionError(
  inspection: CaptureInspection,
  provider: "douyin" | "xhs",
  source = "",
): string | null {
  const label = provider === "douyin" ? "Douyin" : "Xiaohongshu / Rednote";
  if (provider === "xhs" && isXhsShortlinkSource(source) && !inspection.cookieRuntimeRecheck) {
    return "Update OMD and run Check OMD setup before capturing this Xiaohongshu shortlink.";
  }
  if (inspection.missingTools.length) {
    return `Install the required local tools (${inspection.missingTools.join(", ")}), then try again.`;
  }
  if (inspection.cookieStatus === "missing") {
    return `The saved ${label} cookies file was not found. Choose it again, then retry.`;
  }
  if (inspection.cookieStatus === "unreadable") {
    return `The saved ${label} cookies file cannot be read. Check its permissions or choose it again, then retry.`;
  }
  if (inspection.cookieStatus === "invalid_format") {
    return `The ${label} cookies file is not valid Netscape cookies.txt format. Export it again, then retry.`;
  }
  if (inspection.cookieStatus === "wrong_domain") {
    return `The cookies file does not contain ${label} cookies. Export cookies from that site, then retry.`;
  }
  if (inspection.cookieStatus === "expired") {
    return `The ${label} cookies have expired. Sign in again, export fresh cookies, then retry.`;
  }
  if (inspection.cookieStatus === "not_provided") {
    return `Add a local Netscape cookies.txt path for ${label}, then try again.`;
  }
  if (inspection.missingAuth.length) {
    return `${label} access is unavailable. Choose a valid local cookies.txt file, then retry.`;
  }
  if (inspection.blockingRisks.length) {
    return "This source is not ready to capture. Check the public link and try again.";
  }
  if (inspection.ready) return null;
  return "OMD could not verify that this source is ready. Check the local setup, then try again.";
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedInspectionStrings(value: unknown, maxItems: number, maxChars: number): string[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !item.trim() || item.length > maxChars || !/^[A-Za-z0-9_.-]+$/u.test(item)) return null;
    result.push(item);
  }
  return result;
}

function isCaptureCookieStatus(value: unknown): value is CaptureCookieStatus {
  return value === "not_provided"
    || value === "found"
    || value === "missing"
    || value === "unreadable"
    || value === "invalid_format"
    || value === "wrong_domain"
    || value === "expired";
}

export function bridgeErrorMessage(error: unknown, fallback: string): string {
  const detail = extractBridgeErrorDetail(error);
  if (!detail) return sanitizeBridgeFallback(fallback);
  return mapBridgeDetailToUserMessage(detail) ?? sanitizeBridgeFallback(fallback);
}

function bridgeError(error: unknown, fallback: string): Error {
  return new Error(bridgeErrorMessage(error, fallback));
}

export function bridgeProcessFailureMessage(stderr: string, code: number): string {
  const detail = extractBridgeErrorDetail(stderr);
  const mapped = detail ? mapBridgeDetailToUserMessage(detail) : null;
  if (mapped) return mapped;
  const exitCode = Number.isInteger(code) && code >= 0 ? code : 1;
  return `OMD Home's Python bridge exited before returning a result (exit ${exitCode}). Check the detected OMD and Python environment, then try again.`;
}

function isDesktopApp(): boolean {
  return typeof window !== "undefined"
    && typeof (window as Window & { require?: (id: string) => unknown }).require === "function";
}

export function captureErrorMessage(value: string, source = ""): string {
  const detail = normalize(value);
  if (
    detail.includes("missingdependencyexception")
    && (detail.includes("pdfconverter") || detail.includes("markitdown[pdf]"))
  ) {
    return "OMD cannot convert PDFs because MarkItDown PDF support is missing. Install markitdown[pdf] in the detected OMD environment, then retry.";
  }
  const events = value.trim().split(/\r?\n/).map(parseOmdEvent);
  const terminal = events.findLast((event) => event?.event === "error" || event?.event === "fatal");
  if (terminal) {
    return mapCaptureEventToUserMessage(terminal, source, value);
  }
  const warning = events.findLast((event) => event?.event === "warn" || event?.event === "warning");
  if (warning) return mapCaptureEventToUserMessage(warning, source, value);
  if (isMissingWhisperModel(value) && /\b(?:mlx[_-]whisper|faster[_-]whisper)\b/iu.test(value)) {
    return LOCAL_WHISPER_MODEL_MISSING_MESSAGE;
  }
  return redditCaptureFailureMessage(undefined, value, source)
    ?? "OMD capture failed. Check the OMD setup and try again.";
}

function extractBridgeErrorDetail(error: unknown): BridgeErrorDetail | null {
  if (typeof error === "string") {
    const parsed = parseJsonLine(error);
    if (parsed) return extractBridgeErrorDetail(parsed);
    return { message: error.trim() };
  }
  if (!error || typeof error !== "object") return null;
  const record = error as Record<string, unknown>;
  const detail: BridgeErrorDetail = {};
  for (const key of ["message", "error", "detail", "reason"] as const) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      detail.message = value.trim();
      break;
    }
  }
  for (const key of ["type", "kind"] as const) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      detail.kind = value.trim();
      break;
    }
  }
  if (typeof record.code === "string" && record.code.trim()) detail.code = record.code.trim();
  if (typeof record.provider === "string" && record.provider.trim()) detail.provider = record.provider.trim();
  const statusCode = record.status_code ?? record.statusCode;
  if (typeof statusCode === "number" && Number.isInteger(statusCode)) detail.statusCode = statusCode;
  if (typeof record.retryable === "boolean") detail.retryable = record.retryable;
  if (typeof record.action === "string" && record.action.trim()) detail.action = record.action.trim();
  return detail.message || detail.kind || detail.code || detail.provider || detail.statusCode ? detail : null;
}

function mapBridgeDetailToUserMessage(detail: BridgeErrorDetail): string | null {
  const tokens = normalize(`${detail.kind ?? ""} ${detail.code ?? ""} ${detail.message ?? ""}`);
  if (!tokens) return null;
  const provider = hostedProviderDisplayName(detail.provider);
  const approvedEvidenceWasSent = detail.action === "execute_ai";
  if (detail.action === "retranscribe_transcript_range" && detail.code === "local_whisper_model_missing") return LOCAL_WHISPER_MODEL_MISSING_MESSAGE;
  if (detail.action === "retranscribe_transcript_range" && detail.code === "local_whisper_transcription_failed") return LOCAL_WHISPER_TRANSCRIPTION_FAILED_MESSAGE;
  if (["check_local_whisper_compatibility", "retranscribe_transcript_range"].includes(detail.action ?? "")
    && detail.code === "local_whisper_setup_required") return LOCAL_WHISPER_SETUP_REQUIRED_MESSAGE;
  if (detail.code === "credentials_invalid") {
    return `${provider} rejected the developer API key. Replace it in Settings → OMD Home → AI answers, then check setup again.`;
  }
  if (detail.code === "credentials_missing") {
    return `${provider} developer API key is unavailable. Add or replace it in Settings → OMD Home → AI answers, then check setup again.`;
  }
  if (detail.code === "disclosure_unavailable") {
    return "OMD Home could not prepare the exact evidence disclosure. Nothing was sent. Retry the question; if it repeats, run Check OMD setup.";
  }
  if (detail.code === "provider_mismatch") {
    return "The selected provider no longer matches the approved request. Nothing was sent. Review the current provider and evidence, then approve a new request.";
  }
  if (detail.code === "cancelled") {
    return "The AI request was cancelled. Start a new request when you are ready.";
  }
  if (detail.code === "model_unavailable" || detail.code === "model_check_invalid") {
    return `${provider} could not use the selected answer model. Check setup and choose an available model, then try again.`;
  }
  if (detail.code === "answer_schema_unsupported") {
    return "The installed OMD version cannot enforce citation-safe answers. No vault evidence was sent. Update OMD, then run Check setup again.";
  }
  if (detail.code === "timeout") {
    return `${provider} did not respond before the request timed out. Try again.`;
  }
  if (detail.code === "transport_error") {
    return `OMD Home could not connect to ${provider}. Check the network connection and try again.`;
  }
  if (detail.code === "incomplete_response") {
    return approvedEvidenceWasSent
      ? `${provider} stopped before completing the answer. The approved vault evidence was sent, but no unverified answer was shown. Try again or ask a narrower question.`
      : `${provider} stopped before completing the answer. Try again or ask a narrower question.`;
  }
  if (detail.code === "refused") {
    return `${provider} declined this request. Revise the question or choose another model.`;
  }
  if (detail.code === "malformed_structured_output") {
    return approvedEvidenceWasSent
      ? "OMD Home could not verify the answer format. The approved vault evidence was sent. No unverified answer was shown. Try again."
      : "OMD Home could not verify the answer format. No unverified answer was shown. Try again.";
  }
  if (detail.code === "malformed_response") {
    return `${provider} returned a response OMD Home could not read. Try again or choose another model.`;
  }
  if (detail.code === "response_too_large") {
    return `${provider} returned more data than OMD Home can safely process. Ask a narrower question and try again.`;
  }
  if (detail.code === "provider_failure") {
    return `${provider} could not complete the request. Check the provider setup and try again.`;
  }
  if (detail.code === "stream_error") {
    return `${provider} stopped while returning the answer. Try again or ask a narrower question.`;
  }
  if (detail.code === "consent_required" || detail.code === "consent_expired" || detail.code === "consent_mismatch" || detail.code === "consent_preview_required") {
    return "The cloud request approval is no longer current. Review the destination and exact evidence again, then approve a new request.";
  }
  if (detail.code === "http_error" || tokens.includes("http error")) {
    const operation = detail.action === "discover_provider_models" || detail.action === "check_provider_model"
      ? "provider setup request"
      : "answer request";
    if (detail.statusCode === 401) {
      return `${provider} rejected the developer API key. Replace the key in Settings → OMD Home → AI answers, then check setup again.`;
    }
    if (detail.statusCode === 403) {
      return `${provider} denied access. Check that the API account and selected model are permitted, then try again.`;
    }
    if (detail.statusCode === 429) {
      return `${provider} is rate-limited or the API account has no available quota. Check the provider account, then try again.`;
    }
    if (typeof detail.statusCode === "number" && detail.statusCode >= 500) {
      return `${provider} is temporarily unavailable (HTTP ${detail.statusCode}). Try again later.`;
    }
    if (detail.statusCode === 400) {
      return `${provider} rejected the ${operation} (HTTP 400). Check that the selected model supports this request, then try again.`;
    }
    return `${provider} rejected the ${operation}${typeof detail.statusCode === "number" ? ` (HTTP ${detail.statusCode})` : ""}. Check the provider setup and try again.`;
  }
  if (tokens.includes("no module named") || tokens.includes("modulenotfounderror")) {
    return "The Python environment used by OMD Home is missing a required module. Use Advanced OMD paths to select the current OMD environment, then try again.";
  }
  if (
    tokens.includes("cannot access provider credentials")
    || tokens.includes("cannot validate provider models")
    || tokens.includes("cannot create cloud consent grants")
    || tokens.includes("cannot run ai answers")
    || tokens.includes("cannot run cloud vault q&a")
  ) {
    return "The detected OMD build is too old for this AI provider. Update OMD, run Check OMD setup, then check the provider setup again.";
  }
  if (tokens.includes("can't open file") || tokens.includes("cannot open file")) {
    return "The configured OMD Home bridge file could not be opened. Use the bundled bridge or choose an existing bridge file.";
  }
  if (tokens.includes("syntaxerror") || tokens.includes("unsupported python") || tokens.includes("requires python")) {
    return "The selected Python version cannot run the OMD Home bridge. Use Advanced OMD paths to select the Python used by the detected OMD executable.";
  }
  if (tokens.includes("permission denied") || tokens.includes("eacces")) {
    return "OMD Home could not start the configured Python bridge because of file permissions.";
  }
  if (tokens.includes("loopback ollama endpoint")) {
    return "OMD Home v1 only permits a local Ollama endpoint.";
  }
  if (
    tokens.includes("does not expose its ai service modules")
    || tokens.includes("fallback execution only through local ollama")
  ) {
    return "This OMD build only supports local Ollama for vault questions.";
  }
  if (tokens.includes("ollama is not reachable at")) {
    return "Ollama is not reachable at the configured local endpoint. Open the Ollama app or start its local service, then try again.";
  }
  if (tokens.includes("ollama rejected the request")) {
    return "Ollama rejected the request. Check the selected local model and try again.";
  }
  if (tokens.includes("ollama returned an empty answer")) {
    return "Ollama returned an empty answer. Try again or choose another local model.";
  }
  if (tokens.includes("ollama returned an incomplete response")) {
    return "The local model ran out of answer space before finishing. Try again; if it repeats, ask a narrower question or choose a larger local model.";
  }
  if (tokens.includes("ollama returned an invalid response")) {
    return "Ollama returned an invalid response. Try again after the local service is ready.";
  }
  if (tokens.includes("the question is too long for the ai context budget")) {
    return "The question is too long for the AI context budget. Shorten it and try again.";
  }
  if (tokens.includes("context budget") || tokens.includes("context_limit_exceeded")) {
    return "The retrieved vault evidence exceeded the local model context budget. OMD Home reduced the evidence selection; try again or ask a narrower question.";
  }
  if (tokens.includes("vault path does not exist")) {
    return "The selected vault could not be read by OMD Home.";
  }
  if (tokens.includes("retrieval root must be an existing directory")) {
    return "The selected vault could not be read by OMD Home.";
  }
  if (tokens.includes("no matched vault body excerpts are available for this question")) {
    return "No relevant vault evidence was found. No model request was sent.";
  }
  if (tokens.includes("selected model is not a verified ollama cloud model routed to https://ollama.com")) {
    return "The selected model could not be verified as an Ollama Cloud model routed to https://ollama.com. Run Check setup and choose a verified Ollama Cloud model, then try again. No vault evidence was sent.";
  }
  if (
    tokens.includes("request must be a json object")
    || tokens.includes("unsupported action")
    || tokens.includes("must be a non-empty string")
    || tokens.includes("limit must be between 1 and 20")
  ) {
    return "OMD Home rejected the request. Check the plugin settings and try again.";
  }
  return null;
}

function hostedProviderDisplayName(value: string | undefined): string {
  if (value === "openai") return "OpenAI";
  if (value === "anthropic") return "Anthropic";
  if (value === "deepseek") return "DeepSeek";
  if (value === "ollama-cloud") return "Ollama Cloud";
  if (value === "ollama") return "Ollama";
  return "The selected AI provider";
}

function sanitizeBridgeFallback(fallback: string): string {
  const tokens = normalize(fallback);
  if (tokens.includes("returned no response")) return "OMD Home bridge returned no response.";
  if (tokens.includes("rejected the request")) return "OMD Home rejected the request. Check the plugin settings and try again.";
  if (tokens.includes("timed out")) return "OMD Home bridge timed out. Try again.";
  if (tokens.includes("stdout exceeded") || tokens.includes("stderr exceeded")) {
    return "OMD Home bridge output exceeded its safety limit.";
  }
  return "OMD Home bridge failed. Check the local bridge setup and try again.";
}

function bridgeProcessErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "AbortError") return "OMD Home bridge was cancelled.";
  const detail = error instanceof Error ? error.message : String(error);
  const tokens = normalize(detail);
  if (tokens.includes("omd engine runtime could not be verified")) {
    return "The OMD Engine runtime could not be verified. Select a compatible OMD CLI executable in Advanced OMD paths, then choose Check again in OMD Home settings.";
  }
  if (tokens.includes("could not find the configured omd executable") || tokens.includes("spawn enoent")) {
    return "The detected OMD executable could not be found. Run Check OMD setup and try again.";
  }
  if (tokens.includes("could not determine omd's python interpreter")) {
    return "OMD Home could not determine OMD's Python interpreter. Open Advanced OMD paths to choose it.";
  }
  if (tokens.includes("could not find python beside the detected omd launcher")) {
    return "Could not find Python beside the detected OMD launcher. Open Advanced OMD paths to choose the environment's python.exe.";
  }
  if (tokens.includes("timed out")) return "OMD Home bridge timed out. Try again.";
  if (tokens.includes("stdout exceeded") || tokens.includes("stderr exceeded")) {
    return "OMD Home bridge output exceeded its safety limit.";
  }
  return sanitizeBridgeFallback(detail);
}

function captureProcessErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "AbortError") return "OMD capture was cancelled.";
  const detail = error instanceof Error ? error.message : String(error);
  const tokens = normalize(detail);
  if (tokens.includes("spawn enoent") || tokens.includes("could not find the configured omd executable")) {
    return "The detected OMD executable could not be found. Run Check OMD setup and try again.";
  }
  if (tokens.includes("timed out")) return "OMD capture timed out. Try again.";
  if (tokens.includes("stdout exceeded") || tokens.includes("stderr exceeded")) {
    return "OMD capture output exceeded its safety limit.";
  }
  return "OMD capture failed. Check the OMD setup and try again.";
}

function mapCaptureEventToUserMessage(event: OmdProgressEvent, source = "", diagnosticContext = event.message ?? ""): string {
  if (/^(?:transcribe_failed|transcription_failed|xhs_transcription_failed)$/u.test(event.kind ?? "")
    && isMissingWhisperModel(diagnosticContext)) return LOCAL_WHISPER_MODEL_MISSING_MESSAGE;
  if (event.kind === "transcribe_failed" && /mlx_whisper produced no JSON for this run/iu.test(event.message ?? "")) {
    return LOCAL_WHISPER_TRANSCRIPTION_FAILED_MESSAGE;
  }
  const redditFailure = redditCaptureFailureMessage(event.kind, diagnosticContext, source);
  if (redditFailure) return redditFailure;
  const socialFailure = socialCaptureEventMessage(event.kind, source);
  if (socialFailure) return socialFailure;
  if (event.kind === "ocr_language_pack_missing") return missingOcrLanguagePackMessage(event);
  const tokens = normalize(`${event.kind ?? ""} ${event.event} ${event.message ?? ""}`);
  if (tokens.includes("cancel")) return "OMD capture was cancelled.";
  if (
    tokens.includes("file_not_found")
    || tokens.includes("file not found")
    || tokens.includes("no such file")
    || tokens.includes("enoent")
  ) {
    const displayedSource = boundedLocalCaptureSource(source);
    return displayedSource
      ? `File not found: ${displayedSource}. Check the filename and location, then try again.`
      : "The selected file does not exist. Check the filename and location, then try again.";
  }
  if (tokens.includes("unsupported_extension") || tokens.includes("unsupported extension")) {
    return "OMD does not support this file type as a capture source. Choose a supported document, media file, or URL.";
  }
  if (tokens.includes("converter created empty output") || tokens.includes("empty output")) {
    return "OMD could not extract readable content from this file. For an image-only PDF, capture its pages as images with OCR or use a PDF with a text layer.";
  }
  const pageNotFound = webpageNotFoundMessage(event, source, diagnosticContext);
  if (pageNotFound) return pageNotFound;
  if (tokens.includes("playwright") || tokens.includes("browser")) {
    return "OMD could not load the page. Check the local browser capture setup and try again.";
  }
  if (
    tokens.includes("unsupported url")
    || tokens.includes("invalid url")
    || tokens.includes("permission denied")
  ) {
    return "OMD could not read that source. Check the URL or file path and try again.";
  }
  if (tokens.includes("timed out") || tokens.includes("timeout")) return "OMD capture timed out. Try again.";
  return "OMD capture failed. Check the OMD setup and try again.";
}

function isFasterWhisperBackend(): boolean {
  return ["faster", "faster-whisper", "faster_whisper"].includes((process.env.OMD_WHISPER_BACKEND ?? "").trim().toLowerCase());
}

function isNonTranscribingCaptureType(value: unknown): boolean {
  return typeof value === "string" && [
    "document_file", "image_file", "generic_url", "missing_file", "unsupported_file",
    "wechat_article_url", "wechat_unsupported_url", "reddit_post_url", "x_post_url",
    "bluesky_post_url", "mastodon_status_url", "threads_post_url", "hacker_news_item_url", "telegram_post_url",
  ].includes(value);
}

function isMissingWhisperModel(detail: string): boolean {
  return /LocalEntryNotFoundError|OfflineModeIsEnabled|cannot find an appropriate cached snapshot|outgoing traffic has been disabled|not found in the cached files/iu.test(detail)
    || /(?:FileNotFoundError|no such file)[\s\S]{0,300}(?:config\.json|tokenizer\.json|model\.bin|(?:model|weights)\.(?:safetensors|npz))/iu.test(detail);
}

function webpageNotFoundMessage(event: OmdProgressEvent, source: string, diagnosticContext: string): string | null {
  if (!["", "error", "fetch_failed", "webpage_fetch_failed"].includes(event.kind ?? "")) return null;
  try {
    if (!["http:", "https:"].includes(new URL(source).protocol)) return null;
  } catch {
    return null;
  }
  const message = typeof event.message === "string" ? event.message : "";
  const networkFailure = /\b(?:(?:connect|read)?timeout(?:error)?|timed out|connectionerror|connection refused|connection reset|name resolution|network unreachable|sslerror|certificate)\b/iu;
  const authenticationFailure = /\b(?:unauthori[sz]ed|forbidden|authentication|credentials?|cookies?|sign[ -]?in|login)\b/iu;
  if (networkFailure.test(message) || authenticationFailure.test(message)) return null;
  const statusForMessage = (detail: string): string | undefined => [...detail
    .replace(/https?:\/\/\S+/giu, "")
    .matchAll(/\bHTTP(?:\s+Error|Error)?(?:[ \t]*:[ \t]*|[ \t]+)([1-5]\d{2})\b/giu)]
    .at(-1)?.[1];
  if (!statusForMessage(message) && !/could not load (?:the|this) page|^Open the page in your browser, save it as HTML or PDF/iu.test(message)
    && !["fetch_failed", "webpage_fetch_failed"].includes(event.kind ?? "")) return null;
  const diagnostics = diagnosticContext.split(/\r?\n/u).map(parseOmdEvent)
    .filter((detail) => detail && ["warn", "warning", "error", "fatal"].includes(detail.event))
    .map((detail) => typeof detail?.message === "string" ? detail.message : "");
  let status: string | undefined;
  for (const detail of [...diagnostics, message]) {
    const currentStatus = statusForMessage(detail);
    if (currentStatus) status = currentStatus;
    else if (networkFailure.test(detail) || authenticationFailure.test(detail)) status = undefined;
  }
  return status === "404"
    ? "The page was not found (HTTP 404). Check the URL and open it in your browser, then choose Retry capture with a working link."
    : null;
}

function socialCaptureEventMessage(kind: string | undefined, source: string): string | null {
  if (!kind) return null;
  const sourceProvider = socialCaptureProvider(source);
  const provider = kind.startsWith("douyin_")
    ? "douyin"
    : kind.startsWith("xhs_") ? "xhs" : sourceProvider;
  if (!provider) return null;
  const label = provider === "douyin" ? "Douyin" : "Xiaohongshu / Rednote";
  switch (kind) {
    case "cookies_rejected":
      return `${label} rejected the saved cookies. Sign in again, export fresh ${label} cookies, then retry.`;
    case "cookies_wrong_domain":
      return `The saved cookies file does not contain ${label} cookies. Export cookies from the matching signed-in site, then retry.`;
    case "cookies_expired":
      return `The saved ${label} cookies have expired. Sign in again, export fresh cookies, then retry.`;
    case "cookies_invalid":
      return `The saved ${label} cookies could not be verified. Sign in again, export fresh cookies, then retry.`;
    case "cookies_invalid_format":
      return `The saved ${label} cookies file is not valid Netscape cookies.txt format. Export it again, then retry.`;
    case "cookies_not_provided":
      return `Add a local Netscape cookies.txt path for ${label}, then retry.`;
    case "cookies_missing":
      return `The saved ${label} cookies file was not found. Choose it again, then retry.`;
    case "cookies_unreadable":
      return `The saved ${label} cookies file cannot be read. Check its permissions or choose it again, then retry.`;
    case "douyin_fetch_failed":
      return "Douyin could not fetch this post. Check that the link is public and still available, update yt-dlp, then retry.";
    case "xhs_fetch_failed":
      return "Xiaohongshu / Rednote could not fetch this post. Check that the link is public and still available, then retry.";
    case "xhs_video_unavailable":
      return "Xiaohongshu / Rednote identified a video post but found no supported video stream. Update OMD or export fresh cookies, then retry.";
    case "xhs_media_download_failed":
      return "Xiaohongshu / Rednote found the post, but could not download its video. Check the post, network connection, and available local storage, then retry.";
    case "xhs_audio_extract_failed":
      return "The Rednote video downloaded, but OMD could not extract its audio. Check ffmpeg with omd doctor in Terminal, using the same OMD executable shown in Settings → OMD Home → Capture and processing. For optional-tool installation, see https://github.com/omd-local/markdown-everything#optional-transcription-and-ocr. After resolving the tool issue, choose Retry capture.";
    case "xhs_transcription_failed":
      return "The Rednote audio was prepared, but local transcription could not finish. Check Whisper with omd doctor in Terminal, using the same OMD executable shown in Settings → OMD Home → Capture and processing. For optional-tool installation, see https://github.com/omd-local/markdown-everything#optional-transcription-and-ocr. After resolving the tool issue, choose Retry capture.";
    case "xhs_polish_failed":
      return "The Rednote transcript was created, but Markdown polish could not finish. Check the local writing model, then retry.";
    case "douyin_redirect_rejected":
    case "xhs_redirect_rejected":
      return `${label} could not safely resolve this shared link. No cookies were sent to an unapproved destination. Check the link and network, then retry.`;
    default:
      return null;
  }
}

function boundedLocalCaptureSource(source: string): string {
  const cleaned = Array.from(source, (character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1F || codePoint === 0x7F ? " " : character;
  }).join("").trim();
  if (!/^(?:\/|[A-Za-z]:[\\/]|\\\\)/u.test(cleaned)) return "";
  return cleaned.length <= 500 ? cleaned : `${cleaned.slice(0, 499)}…`;
}

function missingOcrLanguagePackMessage(event: OmdProgressEvent): string {
  const record = event as unknown as Record<string, unknown>;
  const detail = event.message ?? "";
  const requested = recognitionSummaryValue(record.requested)
    || detail.match(/Requested OCR language:\s*([^.]+)/iu)?.[1]?.trim();
  const missing = recognitionSummaryValue(record.missing)
    || detail.match(/Missing Tesseract language pack\(s\):\s*([^.]+)/iu)?.[1]?.trim();
  const available = recognitionSummaryValue(record.available)
    || detail.match(/Available language packs:\s*(.+)$/iu)?.[1]?.trim();
  const summary = [
    requested ? `Requested: ${boundedRecognitionDetail(requested)}` : "",
    missing ? `Missing: ${boundedRecognitionDetail(missing)}` : "",
    available ? `Available: ${boundedRecognitionDetail(available)}` : "",
  ].filter(Boolean).join(". ");
  const prefix = summary ? `${summary}. ` : "";
  return `OMD image recognition is missing required Tesseract language data. ${prefix}Install the missing packs (macOS Homebrew: brew install tesseract-lang; Linux: install the matching tesseract-ocr-* packages; Windows: add the matching .traineddata files to Tesseract's tessdata directory), then retry.`;
}

function recognitionSummaryValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string").join(", ");
  }
  return "";
}

function boundedRecognitionDetail(value: string): string {
  const printable = [...value].map((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint < 32 || codePoint === 127 ? " " : character;
  }).join("");
  return printable.replace(/\s+/gu, " ").trim().slice(0, 240);
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

interface BridgeErrorDetail {
  message?: string;
  kind?: string;
  code?: string;
  provider?: string;
  statusCode?: number;
  retryable?: boolean;
  action?: string;
}
