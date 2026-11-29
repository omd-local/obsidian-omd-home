import assert from "node:assert/strict";
import test from "node:test";
import {
  discoverOmdExecutable,
  findHomebrew,
  isAutomaticOmdExecutable,
  omdExecutableCandidates,
  omdInstallInstructions,
  resolveOmdExecutablePath,
} from "../src/omd-discovery.ts";
import { OmdEnrichmentError } from "../src/enrichment/errors.ts";

const macEnvironment = {
  platform: "darwin" as const,
  homeDirectory: "/Users/example",
  condaPrefix: "/Users/example/active-conda",
};

test("Homebrew detection supports Apple Silicon, Intel and Terminal PATH without installing anything", async () => {
  for (const available of ["/opt/homebrew/bin/brew", "/usr/local/bin/brew", "brew"]) {
    const attempts: string[] = [];
    const result = await findHomebrew(async (executable, args, options) => {
      attempts.push(executable);
      assert.deepEqual(args, ["--version"]);
      assert.equal(options.timeoutMs, 2_000);
      if (executable !== available) throw new Error("unavailable");
      return { code: 0, stdout: "Homebrew 5.0.0", stderr: "" };
    });
    assert.equal(result, available);
    assert.equal(attempts.at(-1), available);
  }
  assert.equal(await findHomebrew(async () => ({ code: 1, stdout: "", stderr: "failed" })), null);
  assert.equal(await findHomebrew(async () => ({ code: 0, stdout: "different program", stderr: "" })), null);
});

test("automatic OMD discovery includes PATH, environment, package manager, and user locations", () => {
  const candidates = omdExecutableCandidates("omd", macEnvironment);
  assert.deepEqual(candidates.slice(0, 2), [
    "/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd",
  ]);
  assert.ok(candidates.includes("omd"));
  assert.ok(candidates.includes("/Users/example/active-conda/bin/omd"));
  assert.ok(candidates.includes("/opt/homebrew/bin/omd"));
  assert.ok(candidates.includes("/opt/homebrew/Caskroom/miniconda/base/bin/omd"));
  assert.ok(candidates.includes("/Users/example/.local/bin/omd"));
  assert.equal(new Set(candidates).size, candidates.length);
});

test("automatic OMD discovery tries an already verified executable before PATH candidates", () => {
  const candidates = omdExecutableCandidates(
    "omd",
    macEnvironment,
    "/Applications/OMD/bin/omd",
  );
  assert.deepEqual(candidates.slice(0, 6), [
    "/Applications/OMD/bin/omd",
    "/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/opt/homebrew/opt/omd/bin/omd",
    "/usr/local/opt/omd/bin/omd",
    "omd",
  ]);
  assert.equal(new Set(candidates).size, candidates.length);
});

test("automatic discovery keeps the verified executable when another compatible candidate exists", async () => {
  const verified = "/Applications/OMD/bin/omd";
  const probed: string[] = [];
  const result = await discoverOmdExecutable(
    "omd",
    macEnvironment,
    async (executable) => { probed.push(executable); },
    async (candidate) => candidate,
    verified,
  );
  assert.equal(result.executable, verified);
  assert.deepEqual(result.candidatesTried, [verified]);
  assert.deepEqual(probed, [verified]);
});

test("automatic discovery finds a user-installed engine app before consulting terminal PATH", async () => {
  const userApp = "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd";
  const attempts: string[] = [];
  const result = await discoverOmdExecutable("omd", macEnvironment, async (executable) => {
    attempts.push(executable);
    if (executable !== userApp) throw new OmdEnrichmentError("missing_executable", "missing");
  }, async (candidate) => {
    assert.notEqual(candidate, "omd", "app discovery must not require a terminal PATH entry");
    return candidate;
  });
  assert.equal(result.executable, userApp);
  assert.deepEqual(attempts, ["/Applications/OMD Engine.app/Contents/MacOS/omd", userApp]);
});

test("a custom OMD executable is the only discovery candidate", () => {
  assert.deepEqual(
    omdExecutableCandidates(" /custom/omd ", macEnvironment),
    ["/custom/omd"],
  );
});

test("Windows discovery uses Scripts executables for local Python environments", () => {
  const candidates = omdExecutableCandidates("", {
    platform: "win32",
    homeDirectory: "C:\\Users\\example",
    condaPrefix: "C:\\envs\\notes",
  });
  assert.ok(candidates.includes("C:\\envs\\notes\\Scripts\\omd.exe"));
  assert.ok(candidates.includes("C:\\Users\\example\\miniconda3\\Scripts\\omd.exe"));
  assert.doesNotMatch(candidates.join("\n"), /\/bin\/omd/u);
});

test("automatic discovery skips missing and legacy candidates to find a compatible OMD", async () => {
  const attempts: string[] = [];
  const result = await discoverOmdExecutable("omd", macEnvironment, async (executable) => {
    attempts.push(executable);
    if (executable === "omd") {
      throw new OmdEnrichmentError("unsupported_capability", "legacy");
    }
    if (executable === "/Users/example/active-conda/bin/omd") return {};
    throw new OmdEnrichmentError("missing_executable", "missing");
  });
  assert.equal(result.executable, "/Users/example/active-conda/bin/omd");
  assert.equal(result.mode, "automatic");
  assert.deepEqual(result.candidatesTried, attempts);
});

test("automatic discovery probes and returns the same resolved absolute PATH executable", async () => {
  const probed: string[] = [];
  const result = await discoverOmdExecutable(
    "omd",
    macEnvironment,
    async (executable) => {
      probed.push(executable);
      if (executable.includes(".app/") || executable.endsWith("/opt/omd/bin/omd")) {
        throw new OmdEnrichmentError("missing_executable", "missing");
      }
    },
    async (candidate) => candidate === "omd" ? "/opt/homebrew/bin/omd" : candidate,
  );

  assert.equal(result.executable, "/opt/homebrew/bin/omd");
  assert.deepEqual(probed, [
    "/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/opt/homebrew/opt/omd/bin/omd",
    "/usr/local/opt/omd/bin/omd",
    "/opt/homebrew/bin/omd",
  ]);
  assert.deepEqual(result.candidatesTried, [
    "/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/opt/homebrew/opt/omd/bin/omd",
    "/usr/local/opt/omd/bin/omd",
    "omd",
  ]);
});

test("automatic discovery falls back to PATH when the verified absolute hint is no longer valid", async () => {
  const stale = "/Applications/OMD/bin/omd";
  const legacy = "/legacy/bin/omd";
  const probed: string[] = [];
  const result = await discoverOmdExecutable(
    "omd",
    macEnvironment,
    async (executable) => {
      probed.push(executable);
      if (executable === stale || executable.includes(".app/") || executable.endsWith("/opt/omd/bin/omd")) {
        throw new OmdEnrichmentError("missing_executable", "removed");
      }
    },
    async (candidate) => candidate === "omd" ? legacy : candidate,
    stale,
  );

  assert.equal(result.executable, legacy);
  assert.deepEqual(result.candidatesTried, [
    stale,
    "/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/opt/homebrew/opt/omd/bin/omd",
    "/usr/local/opt/omd/bin/omd",
    "omd",
  ]);
  assert.deepEqual(probed, [
    stale,
    "/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/Users/example/Applications/OMD Engine.app/Contents/MacOS/omd",
    "/opt/homebrew/opt/omd/bin/omd",
    "/usr/local/opt/omd/bin/omd",
    legacy,
  ]);
});

test("bare executable resolution uses a shell-free bounded locator on macOS and Windows", async () => {
  const calls: Array<{ command: string; args: string[]; shell?: boolean }> = [];
  const execute = async (command: string, args: string[], options?: { shell?: boolean }) => {
    calls.push({ command, args, shell: options?.shell });
    return {
      stdout: command === "where.exe" ? "C:\\Tools\\omd.exe\r\n" : "/opt/homebrew/bin/omd\n",
      stderr: "",
      code: 0,
    };
  };

  assert.equal(await resolveOmdExecutablePath("omd", "darwin", execute), "/opt/homebrew/bin/omd");
  assert.equal(await resolveOmdExecutablePath("omd.exe", "win32", execute), "C:\\Tools\\omd.exe");
  assert.deepEqual(calls, [
    { command: "which", args: ["omd"], shell: false },
    { command: "where.exe", args: ["omd.exe"], shell: false },
  ]);
});

test("executable resolution preserves an already absolute custom path without spawning", async () => {
  let calls = 0;
  const resolved = await resolveOmdExecutablePath(" /custom/bin/omd ", "linux", async () => {
    calls += 1;
    throw new Error("should not run");
  });
  assert.equal(resolved, "/custom/bin/omd");
  assert.equal(calls, 0);
});

test("cancelling automatic discovery during PATH resolution prevents the capability probe", async () => {
  const controller = new AbortController();
  let probes = 0;
  const discovery = discoverOmdExecutable(
    "omd",
    { platform: "linux", homeDirectory: "" },
    async () => { probes += 1; },
    async (candidate) => await resolveOmdExecutablePath(
      candidate,
      "linux",
      async (_command, _args, options) => await new Promise((resolve, reject) => {
        options?.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });
      }),
      controller.signal,
    ),
  );

  controller.abort();
  await assert.rejects(
    discovery,
    (error: unknown) => error instanceof OmdEnrichmentError && error.code === "cancelled",
  );
  assert.equal(probes, 0);
});

test("automatic discovery reports the most actionable failure after trying every candidate", async () => {
  await assert.rejects(
    discoverOmdExecutable("omd", { platform: "linux", homeDirectory: "" }, async (executable) => {
      if (executable === "/usr/local/bin/omd") {
        throw new OmdEnrichmentError("unsupported_schema", "Update this OMD build.");
      }
      throw new OmdEnrichmentError("missing_executable", "missing");
    }),
    (error: unknown) => error instanceof OmdEnrichmentError
      && error.code === "unsupported_schema"
      && error.message === "Update this OMD build.",
  );
});

test("blank and command-name settings use automatic discovery", () => {
  assert.equal(isAutomaticOmdExecutable(""), true);
  assert.equal(isAutomaticOmdExecutable("omd"), true);
  assert.equal(isAutomaticOmdExecutable("OMD.EXE"), true);
  assert.equal(isAutomaticOmdExecutable("/usr/local/bin/omd"), false);
});

test("macOS install guidance uses the existing external CLI route and reports incomplete tool setup", () => {
  const mac = omdInstallInstructions("darwin");
  const linux = omdInstallInstructions("linux");
  const windows = omdInstallInstructions("win32");
  assert.match(mac.commands, /brew install omd-local\/omd\/omd/u);
  assert.match(mac.commands, /omd doctor/u);
  assert.match(mac.commands, /omd capabilities --json/u);
  assert.match(mac.commands, /markdown-everything#quick-start/u);
  assert.match(mac.commands, /Command Line Tools.*installation is not complete/u);
  assert.doesNotMatch(mac.commands, /OMD Engine\.app|\.pkg|omd-engine-unsigned|sudo|pip install/u);
  assert.match(linux.commands, /python3 -m pip install/u);
  assert.match(windows.commands, /py -m pip install/u);
  for (const instructions of [linux, windows]) {
    assert.match(instructions.commands, /omd doctor$/u);
  }
});
