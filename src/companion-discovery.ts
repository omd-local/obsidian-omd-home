import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { posix } from "node:path";

export const COMPANION_CALENDAR_SAFETY_CONTRACT = 1;
const MAX_MANIFEST_BYTES = 16_384;
const MAX_HELPER_BYTES = 64 * 1024 * 1024;
const UPDATE_MESSAGE = "OMD Companion could not be verified. Run the matching OMD Companion installer, then check Calendar setup again. No Calendar data was read or changed.";
const INSPECTION_UNAVAILABLE_MESSAGE = "Calendar setup could not be checked. Check access to the component and retry; installation has not been verified.";

type CompanionFileSystem = Pick<typeof import("node:fs"),
  "constants" | "statSync" | "lstatSync" | "readFileSync" | "accessSync">;

export interface CalendarHelperDiscoveryOptions {
  configuredPath: string;
  vaultBasePath: string;
  manifestDirectory: string;
  homeDirectory: string;
  platform: NodeJS.Platform;
  fileSystem?: CompanionFileSystem;
}

export interface CalendarHelperDiscovery {
  path: string;
  source: "custom" | "companion" | "plugin";
  status: "ready" | "missing" | "incompatible" | "unknown";
  available: boolean;
  message?: string;
}

export function companionDiscoveryEnvironment(): Pick<CalendarHelperDiscoveryOptions, "homeDirectory" | "platform"> {
  return { homeDirectory: homedir(), platform: process.platform };
}

export function companionHelperPath(homeDirectory: string): string {
  const home = homeDirectory.trim();
  if (!posix.isAbsolute(home) || home.includes("\0") || posix.normalize(home) === "/") return "";
  return posix.join(home, "Library", "Application Support", "OMD Home", "Companion", "omd-eventkit");
}

export function isCompanionHelperPath(path: string, homeDirectory: string): boolean {
  const expected = companionHelperPath(homeDirectory);
  return Boolean(expected) && posix.isAbsolute(path) && posix.normalize(path) === expected;
}

function desktopFileSystem(): CompanionFileSystem | undefined {
  if (typeof window === "undefined") return undefined;
  const runtimeWindow = window as Window & { require?: (id: string) => typeof import("node:fs") };
  return runtimeWindow.require?.("node:fs");
}

function executable(path: string, fs: CompanionFileSystem): boolean {
  if (!posix.isAbsolute(path) || path.includes("\0")) return false;
  try {
    if (!fs.statSync(path).isFile()) return false;
  } catch (error) {
    if (["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return false;
    throw error;
  }
  try {
    fs.accessSync(path, fs.constants.X_OK);
    return true;
  } catch (error) {
    // X_OK denial is known nonexecution; other inspection errors remain uncertain.
    if (["ENOENT", "ENOTDIR", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")) return false;
    throw error;
  }
}

function matchesManifest(value: unknown, hash: string): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const manifest = value as Record<string, unknown>;
  return manifest.schema_version === 1
    && typeof manifest.companion_version === "string"
    && /^1\.\d+\.\d+$/u.test(manifest.companion_version)
    && manifest.helper_protocol_version === 3
    && manifest.calendar_safety_contract === COMPANION_CALENDAR_SAFETY_CONTRACT
    && manifest.helper_sha256 === hash
    && typeof manifest.source_commit === "string"
    && /^[a-f0-9]{40}$/u.test(manifest.source_commit)
    && manifest.minimum_macos_version === "14.0"
    && Array.isArray(manifest.architectures)
    && manifest.architectures.length === 2
    && manifest.architectures.includes("arm64")
    && manifest.architectures.includes("x86_64");
}

// UI rendering asks about availability several times. Hash only unchanged,
// stat-identified files; check executable permission and symlinks every time.
const validationCache = new WeakMap<CompanionFileSystem, Map<string, { identity: string; valid: boolean }>>();

function validateSharedHelper(path: string, homeDirectory: string, fs: CompanionFileSystem): boolean {
  const relativeDirectory = posix.relative(posix.normalize(homeDirectory.trim()), posix.dirname(path));
  let directory = posix.normalize(homeDirectory.trim());
  for (const segment of relativeDirectory.split("/")) {
    directory = posix.join(directory, segment);
    const stat = fs.lstatSync(directory);
    if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
  }
  const manifestPath = posix.join(directory, "companion.json");
  const helperStat = fs.lstatSync(path);
  const manifestStat = fs.lstatSync(manifestPath);
  if (!helperStat.isFile() || helperStat.isSymbolicLink()
    || !manifestStat.isFile() || manifestStat.isSymbolicLink()
    || helperStat.size < 1 || helperStat.size > MAX_HELPER_BYTES
    || manifestStat.size < 1 || manifestStat.size > MAX_MANIFEST_BYTES
    || !executable(path, fs)) return false;
  const identity = [helperStat, manifestStat].map(stat =>
    [stat.dev, stat.ino, stat.mode, stat.size, stat.mtimeMs, stat.ctimeMs].join(":"),
  ).join("|");
  let cache = validationCache.get(fs);
  if (!cache) {
    cache = new Map();
    validationCache.set(fs, cache);
  }
  const previous = cache.get(path);
  if (previous?.identity === identity) return previous.valid;
  const helper = fs.readFileSync(path);
  const metadata = fs.readFileSync(manifestPath);
  const hash = createHash("sha256").update(helper).digest("hex");
  const valid = helper.length === helperStat.size
    && metadata.length === manifestStat.size
    && matchesManifest(JSON.parse(metadata.toString("utf8")), hash);
  if (cache.size >= 8) cache.clear();
  cache.set(path, { identity, valid });
  return valid;
}

function sharedInstallation(
  path: string,
  homeDirectory: string,
  fs: CompanionFileSystem,
): CalendarHelperDiscovery {
  const missing: CalendarHelperDiscovery = { path, source: "companion", status: "missing", available: false };
  if (!path) return missing;
  try {
    fs.lstatSync(posix.dirname(path));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return missing;
    return { ...missing, status: "unknown", message: INSPECTION_UNAVAILABLE_MESSAGE };
  }
  try {
    if (validateSharedHelper(path, homeDirectory, fs)) return { ...missing, status: "ready", available: true };
  } catch (error) {
    if (["EACCES", "EPERM", "EIO"].includes((error as NodeJS.ErrnoException).code ?? "")) {
      return { ...missing, status: "unknown", message: INSPECTION_UNAVAILABLE_MESSAGE };
    }
    // Incomplete, tampered or unrecognized installations must not be executed.
  }
  return { ...missing, status: "incompatible", message: UPDATE_MESSAGE };
}

export function discoverCalendarHelper(options: CalendarHelperDiscoveryOptions): CalendarHelperDiscovery {
  const unavailable: CalendarHelperDiscovery = { path: "", source: "companion", status: "missing", available: false };
  if (options.platform !== "darwin") return unavailable;
  const fs = options.fileSystem ?? desktopFileSystem();
  const configured = options.configuredPath.trim();
  if (!fs) return {
    ...unavailable, path: configured || companionHelperPath(options.homeDirectory),
    source: configured ? "custom" : "companion", status: "unknown",
    message: "Calendar setup could not be checked. Desktop file access is unavailable; installation has not been verified.",
  };
  if (configured) {
    // A deliberate QA/recovery override is never silently replaced.
    if (fs && isCompanionHelperPath(configured, options.homeDirectory)) {
      const shared = sharedInstallation(companionHelperPath(options.homeDirectory), options.homeDirectory, fs);
      return { ...shared, path: configured, source: "custom" };
    }
    try {
      const available = executable(configured, fs);
      return { path: configured, source: "custom", status: available ? "ready" : "missing", available };
    } catch {
      return { path: configured, source: "custom", status: "unknown", available: false, message: INSPECTION_UNAVAILABLE_MESSAGE };
    }
  }
  const path = companionHelperPath(options.homeDirectory);
  const shared = sharedInstallation(path, options.homeDirectory, fs);
  if (shared.status !== "missing") return shared;
  const base = options.vaultBasePath.trim().replace(/\/+$/u, "");
  const manifest = options.manifestDirectory.trim().replace(/^\/+|\/+$/gu, "");
  const localPath = base && manifest ? `${base}/${manifest}/omd-eventkit` : "";
  if (localPath) {
    try {
      if (executable(localPath, fs)) return { path: localPath, source: "plugin", status: "ready", available: true };
    } catch {
      return { path: localPath, source: "plugin", status: "unknown", available: false, message: INSPECTION_UNAVAILABLE_MESSAGE };
    }
  }
  return shared;
}
