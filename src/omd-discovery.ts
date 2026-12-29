import { isEnrichmentError, OmdEnrichmentError } from "./enrichment/errors.ts";
import { posix, win32 } from "node:path";
import { homedir } from "node:os";
import type { SpawnOptions, SpawnResult } from "./omd-bridge.ts";

export const OMD_INSTALL_GUIDE_URL = "https://github.com/omd-local/markdown-everything#quick-start";
export const OMD_MAC_INSTALL_GUIDE_URL = OMD_INSTALL_GUIDE_URL;

export type OmdDiscoveryMode = "automatic" | "custom";

export interface OmdDiscoveryEnvironment {
  platform: NodeJS.Platform;
  homeDirectory: string;
  condaPrefix?: string;
  virtualEnvironment?: string;
}

export function omdDiscoveryEnvironment(): OmdDiscoveryEnvironment {
  return {
    platform: process.platform,
    homeDirectory: homedir(),
    condaPrefix: process.env.CONDA_PREFIX,
    virtualEnvironment: process.env.VIRTUAL_ENV,
  };
}

export interface OmdDiscoveryResult {
  executable: string;
  mode: OmdDiscoveryMode;
  candidatesTried: string[];
}

export interface OmdInstallInstructions {
  buttonLabel: string;
  notice: string;
  commands: string;
}

export type OmdCapabilityProbe = (executable: string) => Promise<unknown>;

export async function findHomebrew(
  run: (executable: string, args: string[], options: SpawnOptions) => Promise<SpawnResult>,
): Promise<string | null> {
  for (const executable of ["/opt/homebrew/bin/brew", "/usr/local/bin/brew", "brew"]) {
    try {
      const result = await run(executable, ["--version"], {
        timeoutMs: 2_000, maxStdoutChars: 4_096, maxStderrChars: 4_096,
      });
      if (result.code === 0 && /^Homebrew \d/mu.test(result.stdout)) return executable;
    } catch {
      // GUI apps may not inherit Terminal's PATH; try each standard prefix.
    }
  }
  return null;
}
export type OmdExecutableResolver = (candidate: string) => Promise<string>;
export type OmdExecutableLocator = (
  command: string,
  args: string[],
  options?: SpawnOptions,
) => Promise<SpawnResult>;

export function isAutomaticOmdExecutable(value: string): boolean {
  const executable = value.trim().toLowerCase();
  return !executable || executable === "omd" || executable === "omd.exe";
}

export function omdExecutableCandidates(
  configuredExecutable: string,
  environment: OmdDiscoveryEnvironment,
  preferredExecutable = "",
): string[] {
  const configured = configuredExecutable.trim();
  if (!isAutomaticOmdExecutable(configured)) return [configured];

  const executableName = environment.platform === "win32" ? "omd.exe" : "omd";
  const pathApi = environment.platform === "win32" ? win32 : posix;
  const preferred = preferredExecutable.trim();
  const candidates: string[] = [];
  if (preferred && pathApi.isAbsolute(preferred)) candidates.push(preferred);
  const home = environment.homeDirectory.trim().replace(/[\\/]+$/u, "");
  if (environment.platform === "darwin") {
    candidates.push("/Applications/OMD Engine.app/Contents/MacOS/omd");
    if (home) candidates.push(`${home}/Applications/OMD Engine.app/Contents/MacOS/omd`);
  }
  if (environment.platform === "darwin") candidates.push(
    "/opt/homebrew/opt/omd/bin/omd",
    "/usr/local/opt/omd/bin/omd",
  );
  candidates.push(...(environment.platform === "win32" ? ["omd", "omd.exe"] : ["omd"]));
  const environmentPrefixes = [environment.condaPrefix, environment.virtualEnvironment];
  for (const prefix of environmentPrefixes) {
    if (prefix?.trim()) candidates.push(executableInPrefix(prefix, executableName, environment.platform));
  }

  if (environment.platform === "darwin") {
    candidates.push(
      "/opt/homebrew/bin/omd",
      "/usr/local/bin/omd",
      "/opt/local/bin/omd",
      "/opt/homebrew/Caskroom/miniconda/base/bin/omd",
      "/usr/local/Caskroom/miniconda/base/bin/omd",
    );
  } else if (environment.platform !== "win32") {
    candidates.push("/usr/local/bin/omd", "/usr/bin/omd", "/snap/bin/omd");
  }

  if (home) {
    if (environment.platform === "win32") {
      candidates.push(
        executableInPrefix(`${home}\\miniconda3`, executableName, environment.platform),
        executableInPrefix(`${home}\\anaconda3`, executableName, environment.platform),
        executableInPrefix(`${home}\\miniforge3`, executableName, environment.platform),
        executableInPrefix(`${home}\\mambaforge`, executableName, environment.platform),
      );
    } else {
      candidates.push(
        `${home}/.local/bin/omd`,
        `${home}/miniconda3/bin/omd`,
        `${home}/anaconda3/bin/omd`,
        `${home}/miniforge3/bin/omd`,
        `${home}/mambaforge/bin/omd`,
      );
    }
  }

  return uniqueNonEmpty(candidates);
}

export async function discoverOmdExecutable(
  configuredExecutable: string,
  environment: OmdDiscoveryEnvironment,
  probe: OmdCapabilityProbe,
  resolveExecutable: OmdExecutableResolver = async (candidate) => candidate,
  preferredExecutable = "",
): Promise<OmdDiscoveryResult> {
  const candidates = omdExecutableCandidates(configuredExecutable, environment, preferredExecutable);
  const candidatesTried: string[] = [];
  let preferredError: unknown;

  for (const executable of candidates) {
    candidatesTried.push(executable);
    try {
      const resolvedExecutable = await resolveExecutable(executable);
      await probe(resolvedExecutable);
      return {
        executable: resolvedExecutable,
        mode: isAutomaticOmdExecutable(configuredExecutable) ? "automatic" : "custom",
        candidatesTried,
      };
    } catch (error) {
      if (isEnrichmentError(error) && error.code === "cancelled") throw error;
      preferredError = chooseMoreActionableError(preferredError, error);
    }
  }

  if (preferredError instanceof Error) throw preferredError;
  if (preferredError) {
    throw new OmdEnrichmentError("omd_failed", "OMD discovery failed while checking a local candidate.");
  }
  throw new OmdEnrichmentError(
    "missing_executable",
    "OMD was not found in common install locations.",
  );
}

export async function resolveOmdExecutablePath(
  executable: string,
  platform: NodeJS.Platform,
  execute: OmdExecutableLocator,
  signal?: AbortSignal,
): Promise<string> {
  const candidate = executable.trim();
  if (!candidate) throw missingExecutableError();
  if (signal?.aborted) throw cancelledDiscoveryError();
  const pathApi = platform === "win32" ? win32 : posix;
  if (pathApi.isAbsolute(candidate)) return candidate;
  if (/[\\/]/u.test(candidate)) {
    throw new OmdEnrichmentError(
      "missing_executable",
      "A custom OMD executable path must be absolute.",
    );
  }
  const locator = platform === "win32" ? "where.exe" : "which";
  try {
    const result = await execute(locator, [candidate], {
      signal,
      shell: false,
      timeoutMs: 5_000,
      maxStdoutChars: 16_000,
      maxStderrChars: 16_000,
    });
    if (signal?.aborted) throw cancelledDiscoveryError();
    if (result.code === 1) throw missingExecutableError();
    if (result.code !== 0) throw executableLookupFailedError();
    const resolved = result.stdout
      .split(/\r?\n/u)
      .filter((line) => ![...line].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))
      .map((line) => line.trim().replace(/^"|"$/gu, ""))
      .find((line) => pathApi.isAbsolute(line));
    if (!resolved) throw executableLookupFailedError();
    return resolved;
  } catch (error) {
    if (signal?.aborted) throw cancelledDiscoveryError(error instanceof Error ? error : undefined);
    if (isEnrichmentError(error)) throw error;
    if (error instanceof Error && error.name === "AbortError") throw cancelledDiscoveryError(error);
    if (error instanceof Error && /^Process timed out after 5000ms$/u.test(error.message)) {
      throw new OmdEnrichmentError(
        "capability_timeout",
        "The OMD executable lookup timed out after five seconds. Retry Check OMD setup.",
        { cause: error },
      );
    }
    throw executableLookupFailedError(error);
  }
}

export function omdInstallInstructions(platform: NodeJS.Platform): OmdInstallInstructions {
  if (platform === "darwin") {
    return {
      buttonLabel: "Copy install steps",
      notice: "Copied the OMD CLI install steps. Run them in a terminal, then check OMD setup.",
      commands: [
        `# Official macOS CLI guide: ${OMD_MAC_INSTALL_GUIDE_URL}`,
        "# Homebrew may require current Command Line Tools. If it fails, installation is not complete.",
        "(",
        "set -e",
        "brew install omd-local/omd/omd",
        "omd doctor",
        "omd capabilities --json",
        ")",
        "# After successful installation, choose Check again in OMD Home settings.",
      ].join("\n"),
    };
  }
  if (platform === "win32") {
    return {
      buttonLabel: "Copy install steps",
      notice: "Copied the official source install steps.",
      commands: [
        "git clone https://github.com/omd-local/markdown-everything.git",
        "cd markdown-everything",
        "py -m pip install -e \".[all]\"",
        "omd doctor",
      ].join("\n"),
    };
  }
  return {
    buttonLabel: "Copy install steps",
    notice: "Copied the official source install steps.",
    commands: [
      "git clone https://github.com/omd-local/markdown-everything.git",
      "cd markdown-everything",
      "python3 -m pip install -e '.[all]'",
      "omd doctor",
    ].join("\n"),
  };
}

function executableInPrefix(prefix: string, executableName: string, platform: NodeJS.Platform): string {
  const cleanPrefix = prefix.trim().replace(/[\\/]+$/u, "");
  return platform === "win32"
    ? `${cleanPrefix}\\Scripts\\${executableName}`
    : `${cleanPrefix}/bin/${executableName}`;
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function chooseMoreActionableError(current: unknown, candidate: unknown): unknown {
  return errorPriority(candidate) > errorPriority(current) ? candidate : current;
}

function errorPriority(error: unknown): number {
  if (!isEnrichmentError(error)) return error ? 2 : 0;
  if (error.code === "unsupported_capability" || error.code === "unsupported_schema") return 5;
  if (error.code === "capability_timeout" || error.code === "capability_invalid_json") return 4;
  if (error.code === "missing_executable") return 1;
  return 3;
}

function missingExecutableError(cause?: unknown): OmdEnrichmentError {
  return new OmdEnrichmentError(
    "missing_executable",
    "The configured OMD executable could not be resolved to an absolute path.",
    cause instanceof Error ? { cause } : undefined,
  );
}

function executableLookupFailedError(cause?: unknown): OmdEnrichmentError {
  return new OmdEnrichmentError(
    "omd_failed",
    "The OMD executable lookup could not be completed. Retry Check OMD setup; installation has not been verified.",
    cause instanceof Error ? { cause } : undefined,
  );
}

function cancelledDiscoveryError(cause?: Error): OmdEnrichmentError {
  return new OmdEnrichmentError(
    "cancelled",
    "OMD discovery was cancelled.",
    cause ? { cause } : undefined,
  );
}
