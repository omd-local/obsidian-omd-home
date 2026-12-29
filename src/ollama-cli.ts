import { access, constants } from "node:fs/promises";
import { homedir } from "node:os";
import { posix } from "node:path";
import type { SpawnOptions, SpawnResult } from "./omd-bridge.ts";

export interface OllamaCliState {
  state: "checking" | "ready" | "missing" | "unavailable";
  executable: string | null;
  detail: string;
}

export const OLLAMA_CLI_CHECKING: OllamaCliState = {
  state: "checking", executable: null, detail: "Checking the Ollama command line…",
};

export async function detectOllamaCli(
  run: (executable: string, args: string[], options: SpawnOptions) => Promise<SpawnResult>,
  environment = { platform: process.platform as string, home: homedir(), path: process.env.PATH ?? "" },
  executableExists: (path: string) => Promise<boolean> = async (path) => {
    try { await access(path, constants.X_OK); return true; } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      if (code === "ENOENT" || code === "ENOTDIR") return false;
      throw error;
    }
  },
): Promise<OllamaCliState | undefined> {
  if (environment.platform !== "darwin") return undefined;
  const home = posix.isAbsolute(environment.home) ? environment.home.replace(/\/+$/u, "") : "";
  const candidates = [
    "/Applications/Ollama.app/Contents/Resources/ollama",
    ...(home ? [`${home}/Applications/Ollama.app/Contents/Resources/ollama`] : []),
    "/opt/homebrew/bin/ollama", "/usr/local/bin/ollama", "/opt/homebrew/opt/ollama/bin/ollama",
    ...environment.path.split(":").filter((dir) => posix.isAbsolute(dir)).slice(0, 32).map((dir) => posix.join(dir, "ollama")),
  ];
  let probes = 0;
  let checkUnavailable = false;
  for (const executable of new Set(candidates)) {
    if ([...executable].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) continue;
    try {
      if (!await executableExists(executable)) continue;
    } catch {
      checkUnavailable = true;
      continue;
    }
    if (++probes > 4) break;
    try {
      const result = await run(executable, ["--version"], {
        timeoutMs: 2_000, maxStdoutChars: 4_096, maxStderrChars: 4_096, shell: false,
      });
      // A stopped daemon can still print the local client version on stderr.
      if ((result.code === 0 || result.code === 1)
        && /\b(?:ollama|client) version(?: is)? v?\d+\.\d+/iu.test(`${result.stdout}\n${result.stderr}`)) {
        return {
          state: "ready", executable,
          detail: executable.includes("/Ollama.app/")
            ? "Using Ollama.app’s built-in command. No Terminal command-line setup is needed."
            : "Ollama command verified. The install command uses its full path.",
        };
      }
    } catch {
      // A broken app/link must not prevent discovery of another usable installation.
    }
  }
  return probes ? {
    state: "unavailable", executable: null,
    detail: "Ollama was found, but its command line could not run. Reopen Ollama.app in Applications. If it still fails, reinstall from the official download, then choose Check setup.",
  } : checkUnavailable ? {
    state: "unavailable", executable: null,
    detail: "Ollama’s command line could not be checked. Check access to Ollama.app or its command, then choose Check setup. Installation has not been verified.",
  } : {
    state: "missing", executable: null,
    detail: "Ollama’s command line was not found. Move Ollama.app to Applications and open it. Allow command-line installation if asked, then choose Check setup.",
  };
}
