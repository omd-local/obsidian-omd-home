import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

async function fixture(run: (directory: string, wrapper: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "omd-calendar-wrapper-test-"));
  try {
    const wrapper = join(directory, "wrapper.sh");
    const helper = join(directory, "synthetic-helper.sh");
    await copyFile(new URL("../scripts/calendar-native-drop-response.sh", import.meta.url), wrapper);
    await writeFile(helper, '#!/bin/sh\nprintf "%s\\n" "$1" >> "$(dirname "$0")/calls.txt"\ncat >/dev/null\nprintf \'%s\\n\' \'{"ok":true,"version":3}\'\n', { mode: 0o700 });
    await writeFile(join(directory, "calendar-native-real-helper.txt"), `${helper}\n`);
    await writeFile(join(directory, "calendar-native-target-id.txt"), "synthetic-calendar\n");
    await run(directory, wrapper);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const syntheticCreate = {
  title: "OMD QA unknown result", appleCalendarId: "synthetic-calendar", clientRequestId: "synthetic-request",
};
const posixOnly = { skip: process.platform === "win32" };

test("native response-loss wrapper is transparent until explicitly armed", posixOnly, async () => {
  await fixture(async (directory, wrapper) => {
    const result = spawnSync("sh", [wrapper, "version"], { encoding: "utf8", input: "" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { ok: true, version: 3 });
    assert.equal(await readFile(join(directory, "calls.txt"), "utf8"), "version\n");
    assert.equal((await readdir(directory)).includes("calendar-native-private-results"), false);
  });
});

test("armed response-loss invokes the synthetic helper once, stores the result and never replays", posixOnly, async () => {
  await fixture(async (directory, wrapper) => {
    await writeFile(join(directory, "calendar-native-drop-next-upsert"), "armed\n");
    const result = spawnSync("sh", [wrapper, "upsert", "--span", "this"], {
      encoding: "utf8", input: JSON.stringify(syntheticCreate),
    });
    assert.equal(result.status, 0, result.stderr);
    assert.throws(() => JSON.parse(result.stdout));
    assert.equal(await readFile(join(directory, "calls.txt"), "utf8"), "upsert\n");
    const names = await readdir(join(directory, "calendar-native-private-results"));
    const response = names.find((name) => name.startsWith("response."));
    assert.ok(response);
    assert.deepEqual(JSON.parse(await readFile(join(directory, "calendar-native-private-results", response), "utf8")), { ok: true, version: 3 });
    assert.equal((await readdir(directory)).includes("calendar-native-drop-next-upsert"), false);
    // A deliberate rearm without reviewing/reconciling must fail before another write.
    await writeFile(join(directory, "calendar-native-drop-next-upsert"), "armed\n");
    const again = spawnSync("sh", [wrapper, "upsert"], { encoding: "utf8", input: JSON.stringify(syntheticCreate) });
    assert.notEqual(again.status, 0);
    assert.equal(await readFile(join(directory, "calls.txt"), "utf8"), "upsert\n");
  });
});

test("armed response-loss refuses other calendars, ordinary titles and existing events without invoking a helper", posixOnly, async () => {
  await fixture(async (directory, wrapper) => {
    await writeFile(join(directory, "calendar-native-drop-next-upsert"), "armed\n");
    for (const optimized of ["", "1"]) {
      for (const event of [
        { ...syntheticCreate, appleCalendarId: "other-calendar" },
        { ...syntheticCreate, title: "ordinary event" },
        { ...syntheticCreate, appleItemId: "existing-event" },
        [],
      ]) {
        const result = spawnSync("sh", [wrapper, "upsert"], {
          encoding: "utf8", input: JSON.stringify(event), env: { ...process.env, PYTHONOPTIMIZE: optimized },
        });
        assert.notEqual(result.status, 0, `Unsafe target passed with PYTHONOPTIMIZE=${optimized}`);
        assert.match(result.stderr, /nothing was sent/);
      }
    }
    assert.equal((await readdir(directory)).includes("calls.txt"), false);
  });
});

test("a failed synthetic real-helper write is forwarded without claiming a lost successful response", posixOnly, async () => {
  await fixture(async (directory, wrapper) => {
    await writeFile(join(directory, "synthetic-helper.sh"), '#!/bin/sh\ncat >/dev/null\nprintf \'%s\\n\' \'synthetic write refused\' >&2\nexit 7\n', { mode: 0o700 });
    await writeFile(join(directory, "calendar-native-drop-next-upsert"), "armed\n");
    const result = spawnSync("sh", [wrapper, "upsert"], { encoding: "utf8", input: JSON.stringify(syntheticCreate) });
    assert.equal(result.status, 7);
    assert.match(result.stderr, /synthetic write refused/);
    assert.equal(result.stdout, "");
  });
});

test("the documented N05 tool stops before a stale payload can reach a helper", posixOnly, async () => {
  await fixture(async (directory) => {
    const helper = join(directory, "synthetic-helper.sh");
    await writeFile(helper, `#!/bin/sh
case "$1" in
  calendars) printf '%s\n' '{"ok":true,"calendars":[{"id":"synthetic-calendar","title":"OMD QA A","allowsModifications":true}]}' ;;
  events) printf '%s\n' '{"ok":true,"events":[]}' ;;
  *) printf '%s\n' 'unexpected write' >> "$(dirname "$0")/calls.txt" ;;
esac
`, { mode: 0o700 });
    const stale = JSON.stringify(syntheticCreate);
    await writeFile(join(directory, "future.json"), stale);
    const guide = await readFile(new URL("../docs/calendar-native-testing.md", import.meta.url), "utf8");
    assert.match(guide, /N05A protocol write/u);
    assert.match(guide, /test menu \*\*2\*\*/u);
    const script = join(directory, "n05-future.sh");
    await copyFile(new URL("../scripts/calendar-qa-kit/tools/n05-future.sh", import.meta.url), script);
    const python = spawnSync("python3", ["-c", "import sys; print(sys.executable)"], { encoding: "utf8" });
    assert.equal(python.status, 0, python.stderr);
    for (const optimized of ["", "1"]) {
      const work = join(directory, optimized ? "optimized" : "normal");
      await mkdir(join(work, "evidence"), { recursive: true });
      const result = spawnSync("sh", [script], {
        encoding: "utf8", env: { ...process.env, PYTHONOPTIMIZE: optimized,
          OMD_CALENDAR_HELPER: helper, OMD_QA_WORK: work, OMD_QA_PYTHON: python.stdout.trim() },
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /exactly six unchanged weekly occurrences/u);
      assert.equal((await readdir(directory)).includes("calls.txt"), false);
      assert.equal(await readFile(join(directory, "future.json"), "utf8"), stale);
    }
  });
});
