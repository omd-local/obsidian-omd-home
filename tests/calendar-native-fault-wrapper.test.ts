import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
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

test("the documented future-write block stops before a stale payload can reach a helper", posixOnly, async () => {
  await fixture(async (directory) => {
    const helper = join(directory, "synthetic-helper.sh");
    await writeFile(helper, '#!/bin/sh\nif [ "$1" = events ]; then\n  printf \'%s\\n\' \'{"events":[]}\'\nelse\n  printf \'%s\\n\' \'unexpected write\' >> "$(dirname "$0")/calls.txt"\nfi\n', { mode: 0o700 });
    await writeFile(join(directory, "future.json"), JSON.stringify(syntheticCreate));
    const guide = await readFile(new URL("../docs/calendar-native-testing.md", import.meta.url), "utf8");
    const block = guide.match(/```sh\n(\(\nset -eu\nqa_helper=[\s\S]*?)\n```/)?.[1];
    assert.ok(block, "Expected the fail-fast future-write shell block");
    const shellQuote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
    const script = block
      .replace("qa_helper='/absolute/path/to/tested/omd-eventkit'", `qa_helper=${shellQuote(helper)}`)
      .replace("qa_calendar_id='identifier-of-OMD-QA-A-in-the-test-account'", "qa_calendar_id='synthetic-calendar'")
      .replace("qa_records='/absolute/path/to/private/qa-records'", `qa_records=${shellQuote(directory)}`);
    for (const optimized of ["", "1"]) {
      const result = spawnSync("sh", ["-c", script], {
        encoding: "utf8", env: { ...process.env, PYTHONOPTIMIZE: optimized },
      });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Expected one unchanged third occurrence/);
      assert.equal((await readdir(directory)).includes("calls.txt"), false);
    }
  });
});
