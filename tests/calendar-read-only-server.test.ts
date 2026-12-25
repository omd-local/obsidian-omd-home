import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { type TestContext } from "node:test";

const source = resolve("scripts/calendar-qa-kit/tools/n08-serve.py");
const fixtureSource = resolve("scripts/calendar-qa-kit/fixtures/read-only.ics");
const python = execFileSync("python3", ["-c", "import sys;print(sys.executable)"], { encoding: "utf8" }).trim();

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "omd synthetic subscription "));
  const kit = join(root, "calendar-qa");
  mkdirSync(join(kit, "tools"), { recursive: true });
  mkdirSync(join(kit, "fixtures"));
  const script = join(kit, "tools/n08-serve.py");
  copyFileSync(source, script);
  copyFileSync(fixtureSource, join(kit, "fixtures/read-only.ics"));
  const secret = "SYNTHETIC PRIVATE FILE MUST NOT BE SERVED";
  writeFileSync(join(root, "private.txt"), secret);
  writeFileSync(join(kit, "fixtures/private.txt"), secret);
  writeFileSync(join(kit, "fixtures/another.ics"), secret);
  const helperCalls = join(root, "helper-calls.txt");
  const helper = join(root, "fake-helper");
  writeFileSync(helper, `#!/bin/sh\nprintf called > '${helperCalls}'\nexit 9\n`);
  chmodSync(helper, 0o755);
  const stops: Array<() => Promise<void>> = [];
  t.after(async () => {
    await Promise.all(stops.map(stop => stop()));
    rmSync(root, { recursive: true, force: true });
  });

  async function start() {
    const child = spawn(python, [script], {
      cwd: root, env: { ...process.env, HOME: root, OMD_CALENDAR_HELPER: helper },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let closed = false;
    const finished = new Promise<void>(resolve => child.once("close", () => { closed = true; resolve(); }));
    const stop = async () => {
      if (closed) return;
      child.kill("SIGINT");
      const force = setTimeout(() => child.kill("SIGKILL"), 2000);
      try { await finished; } finally { clearTimeout(force); }
    };
    stops.push(stop);
    let output = "";
    let errors = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => { errors += chunk; });
    const ready = await new Promise<{ url: string; name: string }>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error(`Server did not become ready: ${errors}`)), 5000);
      child.once("error", error => { clearTimeout(deadline); reject(error); });
      child.once("close", () => { clearTimeout(deadline); reject(new Error(`Server exited before readiness: ${errors}`)); });
      child.stdout.on("data", (chunk: string) => {
        output += chunk;
        const url = output.match(/^Subscription URL: (http:\/\/127\.0\.0\.1:\d+\/omd-qa-[a-f0-9]+\/read-only\.ics)$/mu)?.[1];
        const name = output.match(/^Subscription name: (OMD QA Read Only [a-f0-9]+)$/mu)?.[1];
        if (url && name) { clearTimeout(deadline); resolve({ url, name }); }
      });
    });
    return { ...ready, stop, output: () => output, errors: () => errors, child };
  }
  return { root, kit, script, start, helperCalls, secret };
}

function get(url: string, path = new URL(url).pathname, method = "GET") {
  const address = new URL(url);
  return new Promise<{ status: number | undefined; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = request({ hostname: address.hostname, port: address.port, path, method, agent: false }, response => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.setTimeout(2000, () => req.destroy(new Error("Synthetic subscription request timed out")));
    req.end();
  });
}

test("N08 launches independent loopback subscriptions without reusing an old URL, name, or UID", { timeout: 15000 }, async t => {
  const s = setup(t);
  const first = await s.start();
  const second = await s.start();
  assert.notEqual(first.url, second.url);
  assert.notEqual(first.name, second.name);
  const original = readFileSync(fixtureSource, "utf8");
  const bodies: string[] = [];
  for (const server of [first, second]) {
    assert.equal(new URL(server.url).hostname, "127.0.0.1");
    const response = await get(server.url);
    assert.equal(response.status, 200);
    assert.equal(response.headers["content-type"], "text/calendar; charset=utf-8");
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(Number(response.headers["content-length"]), response.body.length);
    const body = response.body.toString("utf8");
    const uid = body.match(/^UID:readonly-([a-f0-9]+)@omd-home\.invalid\r$/mu)?.[1];
    assert.ok(uid);
    assert.ok(server.url.includes(`/omd-qa-${uid}/`));
    assert.equal(server.name, `OMD QA Read Only ${uid}`);
    assert.equal(body.replace(`UID:readonly-${uid}@omd-home.invalid`, "UID:readonly@omd-home.invalid"), original);
    assert.equal(body.replaceAll("\r\n", "").includes("\n"), false);
    assert.equal((body.match(/BEGIN:VEVENT\r\n/gu) ?? []).length, 1);
    assert.match(body, /SUMMARY:OMD QA subscribed read-only\r\n/u);
    assert.match(body, /DTSTART:20270106T010000Z\r\nDTEND:20270106T020000Z\r\n/u);
    bodies.push(body);
    const head = await get(server.url, undefined, "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.equal(head.headers["content-length"], response.headers["content-length"]);
  }
  assert.notEqual(bodies[0], bodies[1]);
  await first.stop();
  await second.stop();
  assert.equal(first.child.exitCode, 0, first.errors());
  assert.equal(second.child.exitCode, 0, second.errors());
  assert.match(first.output(), /server stopped/u);
  assert.equal(existsSync(s.helperCalls), false, "the server must not invoke even a synthetic helper");
});

test("N08 serves only its exact in-memory ICS route and cannot list or traverse local files", { timeout: 10000 }, async t => {
  const s = setup(t);
  const server = await s.start();
  const route = new URL(server.url).pathname;
  for (const path of [
    "/", "/read-only.ics", "/fixtures/", "/fixtures/another.ics", "/private.txt",
    route.replace("read-only.ics", ""), route.replace("read-only.ics", "private.txt"),
    `${route}?file=private.txt`, "/../private.txt", "/%2e%2e/private.txt",
    `${route}/../../private.txt`, "/%2Fprivate.txt",
  ]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await get(server.url, path, method);
      assert.equal(response.status, 404, `${method} ${path}`);
      assert.equal(response.body.length, 0, `${method} ${path}`);
    }
  }
  assert.equal((await get(server.url)).status, 200, "rejected routes must not interrupt the intended subscription");
  assert.equal(existsSync(s.helperCalls), false);
  assert.doesNotMatch(server.output(), /SYNTHETIC PRIVATE FILE/u);
});

test("N08 refuses an unexpected fixture or CLI arguments without opening a server or invoking a helper", t => {
  const s = setup(t);
  const unexpected = spawnSync(python, [s.script, "--directory", s.root], { encoding: "utf8" });
  assert.equal(unexpected.status, 2);
  assert.match(unexpected.stderr, /no arguments/u);
  assert.doesNotMatch(unexpected.stdout, /Subscription URL/u);
  writeFileSync(join(s.kit, "fixtures/read-only.ics"), s.secret);
  const invalid = spawnSync(python, [s.script], { encoding: "utf8" });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /synthetic.*fixture.*not valid/u);
  assert.doesNotMatch(invalid.stderr, /SYNTHETIC PRIVATE FILE/u);
  assert.doesNotMatch(invalid.stdout, /Subscription URL/u);
  assert.equal(existsSync(s.helperCalls), false);
});
