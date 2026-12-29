import assert from "node:assert/strict";
import test from "node:test";
import { OmdCapabilityService } from "../src/enrichment/capability.ts";
import { OmdEnrichmentError } from "../src/enrichment/errors.ts";
import { discoverOmdExecutable, resolveOmdExecutablePath } from "../src/omd-discovery.ts";
import type { SpawnOptions, SpawnResult } from "../src/omd-bridge.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function capabilities(version: string): SpawnResult {
  return {
    code: 0,
    stderr: "",
    stdout: JSON.stringify({
      package_version: version,
      enrich_note: { supported: true, schema_versions: [1] },
    }),
  };
}

test("clear rejects a pending capability result even when the executor ignores abort", async () => {
  const process = deferred<SpawnResult>();
  const service = new OmdCapabilityService(async () => await process.promise);
  const pending = service.get("/isolated/omd");
  const rejected = assert.rejects(pending, { code: "cancelled" });
  service.clear("/isolated/omd");
  process.resolve(capabilities("old"));
  await rejected;
});

test("clear all rejects an obsolete failure as cancellation", async () => {
  const process = deferred<SpawnResult>();
  const service = new OmdCapabilityService(async () => await process.promise);
  const pending = service.get("/isolated/omd");
  const rejected = assert.rejects(pending, { code: "cancelled" });
  service.clear();
  process.reject(new Error("timed out after invalidation"));
  await rejected;
});

test("an aborted old caller cannot evict a replacement cache entry", async () => {
  const processes: ReturnType<typeof deferred<SpawnResult>>[] = [];
  const service = new OmdCapabilityService(async () => {
    const process = deferred<SpawnResult>();
    processes.push(process);
    return await process.promise;
  });
  const caller = new AbortController();
  const old = service.get("/isolated/omd", caller.signal);
  const oldRejected = assert.rejects(old, { code: "cancelled" });
  service.clear("/isolated/omd");
  const fresh = service.get("/isolated/omd");
  caller.abort();
  await oldRejected;
  const shared = service.get("/isolated/omd");
  processes[0]!.resolve(capabilities("old"));
  for (const process of processes.slice(1)) process.resolve(capabilities("new"));
  assert.equal((await fresh).package_version, "new");
  assert.equal((await shared).package_version, "new");
  assert.equal(processes.length, 2, "the replacement probe must remain shared");
});

test("cancelling one shared waiter keeps the probe for the remaining waiter", async () => {
  const process = deferred<SpawnResult>();
  let calls = 0;
  let probeSignal: AbortSignal | undefined;
  const service = new OmdCapabilityService(async (_command, _args, options?: SpawnOptions) => {
    calls += 1;
    probeSignal = options?.signal;
    return await process.promise;
  });
  const caller = new AbortController();
  const first = service.get("/isolated/omd", caller.signal);
  const rejected = assert.rejects(first, { code: "cancelled" });
  const second = service.get("/isolated/omd");
  caller.abort();
  await rejected;
  assert.equal(probeSignal?.aborted, false);
  process.resolve(capabilities("shared"));
  assert.equal((await second).package_version, "shared");
  assert.equal((await service.get("/isolated/omd")).package_version, "shared");
  assert.equal(calls, 1);
});

test("clearing a settled cache refreshes capability identity", async () => {
  let calls = 0;
  const service = new OmdCapabilityService(async () => capabilities(++calls === 1 ? "old" : "new"));
  assert.equal((await service.get(" /isolated/omd ")).package_version, "old");
  assert.equal((await service.get("/isolated/omd")).package_version, "old");
  service.clear(" /isolated/omd ");
  assert.equal((await service.get("/isolated/omd")).package_version, "new");
  assert.equal(calls, 2);
});

test("a pre-cancelled absolute path is not accepted", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(resolveOmdExecutablePath("/isolated/omd", "darwin", async () => {
    throw new Error("absolute paths need no locator");
  }, controller.signal), { code: "cancelled" });
});

test("a cancelled lookup rejects a late locator result and stops fallback discovery", async () => {
  const locator = deferred<SpawnResult>();
  const controller = new AbortController();
  let resolutions = 0;
  let probes = 0;
  const discovery = discoverOmdExecutable(
    "omd",
    { platform: "linux", homeDirectory: "/isolated" },
    async () => { probes += 1; },
    async (candidate) => {
      resolutions += 1;
      return await resolveOmdExecutablePath(candidate, "linux", async () => await locator.promise, controller.signal);
    },
  );
  const rejected = assert.rejects(discovery, { code: "cancelled" });
  controller.abort();
  locator.resolve({ code: 0, stdout: "/isolated/old-omd\n", stderr: "" });
  await rejected;
  assert.equal(resolutions, 1);
  assert.equal(probes, 0);
});

test("a cancelled lookup rejects a late locator error as cancellation", async () => {
  const locator = deferred<SpawnResult>();
  const controller = new AbortController();
  const pending = resolveOmdExecutablePath("omd", "darwin", async () => await locator.promise, controller.signal);
  const rejected = assert.rejects(pending, { code: "cancelled" });
  controller.abort();
  locator.reject(new Error("locator timed out after cancellation"));
  await rejected;
});

test("cancellation takes priority over a late typed discovery failure", async () => {
  for (const code of ["missing_executable", "capability_timeout", "omd_failed"] as const) {
    const locator = deferred<SpawnResult>();
    const controller = new AbortController();
    const pending = resolveOmdExecutablePath("omd", "darwin", async () => await locator.promise, controller.signal);
    const rejected = assert.rejects(pending, { code: "cancelled" });
    controller.abort();
    locator.reject(new OmdEnrichmentError(code, "obsolete private diagnostic"));
    await rejected;
  }
});

test("uncancelled lookup distinguishes absence from an unsuccessful check", async () => {
  for (const [code, expected] of [[1, "missing_executable"], [2, "omd_failed"], [127, "omd_failed"]] as const) {
    await assert.rejects(
      resolveOmdExecutablePath("omd", "darwin", async () => ({ code, stdout: "", stderr: "private diagnostic" })),
      (error: unknown) => error instanceof OmdEnrichmentError && error.code === expected && !error.message.includes("private diagnostic"),
    );
  }
  await assert.rejects(
    resolveOmdExecutablePath("omd", "darwin", async () => { throw new Error("Process timed out after 5000ms"); }),
    { code: "capability_timeout" },
  );
});

test("malformed locator rows cannot become executable paths", async () => {
  assert.equal(await resolveOmdExecutablePath("omd", "darwin", async () => ({
    code: 0, stdout: "/private/omd\u0000suffix\n/safe/omd\n", stderr: "",
  })), "/safe/omd");
  await assert.rejects(resolveOmdExecutablePath("omd", "darwin", async () => ({
    code: 0, stdout: "/private/omd\u0000suffix\n", stderr: "",
  })), { code: "omd_failed" });
});
