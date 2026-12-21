import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  EventKitBridge,
  EventKitHelperCompatibilityError,
  EventKitMutationError,
  eventKitMutationDefinitelyDidNotCommit,
} from "../src/eventkit-bridge.ts";
import type { CalendarEventRecord } from "../src/model.ts";

const PRIVATE_DETAIL = "/Users/qa-private/Calendar PRIVATE_EVENT_TOKEN";
const event: CalendarEventRecord = {
  id: "synthetic-local-event",
  title: "Synthetic transport event",
  start: "2026-12-14T09:00:00.000Z",
  end: "2026-12-14T10:00:00.000Z",
  allDay: false,
  calendar: "Synthetic selected calendar",
  source: "linked",
  appleCalendarId: "selected-a",
  clientRequestId: "synthetic-request",
};

type Scenario = "normal" | "denied" | "old-version" | "invalid-json" | "stdout-limit"
  | "stderr-limit" | "hang" | "committed-then-failed";

interface Launch {
  args: string[];
  child: ChildProcess;
  closed: Promise<void>;
}

interface Fixture {
  bridge: EventKitBridge;
  launches: Launch[];
  journal: () => Array<{ command: string; pid: number }>;
  committed: () => boolean;
  waitForCommand: (command: string) => Promise<Launch>;
  assertStopped: () => Promise<void>;
  activeTimers: Set<ReturnType<typeof setTimeout>>;
}

async function bounded<T>(promise: Promise<T>, milliseconds = 2_000): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Synthetic helper did not finish within the test bound")), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function withFixture(
  scenario: Scenario,
  run: (fixture: Fixture) => Promise<void>,
  operationTimeout = 5_000,
): Promise<void> {
  const directory = mkdtempSync(join(tmpdir(), "omd-eventkit-transport-"));
  const helper = join(directory, "synthetic-helper.cjs");
  const journalPath = join(directory, "calls.jsonl");
  const commitPath = join(directory, "committed.json");
  const readyPath = join(directory, "ready");
  const source = `#!${process.execPath}\n` + String.raw`
const fs = require("node:fs");
const scenario = SCENARIO;
const command = process.argv[2];
fs.appendFileSync(JOURNAL, JSON.stringify({ command, pid: process.pid }) + "\n");
if (command === "version") {
  process.stdout.write(JSON.stringify({ ok: true, version: scenario === "old-version" ? 2 : 3 }));
} else {
  fs.writeFileSync(READY, command);
  if (scenario === "denied") {
    process.stderr.write("Calendar access was not granted in System Settings\n" + PRIVATE);
    process.exitCode = 1;
  } else if (scenario === "invalid-json") {
    process.stdout.write("not-json " + PRIVATE);
  } else if (scenario === "stdout-limit" || scenario === "stderr-limit") {
    const stream = scenario === "stdout-limit" ? process.stdout : process.stderr;
    stream.write(PRIVATE + "x".repeat(2 * 1024 * 1024 + 1));
    setInterval(() => {}, 1_000);
  } else if (scenario === "hang") {
    setInterval(() => {}, 1_000);
  } else if (scenario === "committed-then-failed") {
    process.stdin.resume();
    process.stdin.on("end", () => {
      fs.writeFileSync(COMMIT, JSON.stringify({ command }));
      process.stderr.write("Synthetic interruption after save " + PRIVATE);
      process.exitCode = 1;
    });
  } else if (command === "upsert") {
    let input = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { input += chunk; });
    process.stdin.on("end", () => {
      process.stdout.write(JSON.stringify({ ok: true, event: JSON.parse(input) }));
    });
  } else if (command === "events") {
    process.stdout.write(JSON.stringify({ ok: true, events: [] }));
  } else {
    process.stdout.write(JSON.stringify({ ok: true, calendars: [] }));
  }
}
`;
  const replacements: Record<string, string> = {
    SCENARIO: scenario,
    JOURNAL: journalPath,
    COMMIT: commitPath,
    READY: readyPath,
    PRIVATE: PRIVATE_DETAIL,
  };
  writeFileSync(helper, source.replace(/\b(SCENARIO|JOURNAL|COMMIT|READY|PRIVATE)\b/gu,
    (key) => JSON.stringify(replacements[key])));
  chmodSync(helper, 0o700);

  const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const launches: Launch[] = [];
  const activeTimers = new Set<ReturnType<typeof setTimeout>>();
  // CI is Linux. Only bypass the desktop platform gate; every helper call below
  // still uses the real Node spawn, pipes, OS signals, and executable fixture.
  Object.defineProperty(process, "platform", { configurable: true, value: "darwin" });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      require(id: string) {
        assert.equal(id, "node:child_process");
        return {
          spawn(command: string, args: string[], options: Parameters<typeof spawn>[2]) {
            assert.equal(command, helper);
            assert.equal(options?.shell, false);
            assert.ok(options.env);
            assert.equal(options.env.OPENAI_API_KEY, undefined);
            assert.equal(options.env.OMD_WHISPER_BACKEND, undefined);
            assert.equal(options.env.PATH, process.env.PATH);
            const child = spawn(command, args, options);
            const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
            launches.push({ args: [...args], child, closed });
            return child;
          },
        };
      },
      setTimeout(handler: () => void, milliseconds: number) {
        assert.equal(milliseconds, 30_000, "preserve the production 30-second transport deadline");
        const command = launches.at(-1)?.args[0];
        const timer = setTimeout(handler, command === "version" ? 5_000 : operationTimeout);
        activeTimers.add(timer);
        return timer;
      },
      clearTimeout(timer: ReturnType<typeof setTimeout>) {
        activeTimers.delete(timer);
        clearTimeout(timer);
      },
    },
  });
  const bridge = new EventKitBridge(() => helper);
  const fixture: Fixture = {
    bridge,
    launches,
    activeTimers,
    journal: () => existsSync(journalPath)
      ? readFileSync(journalPath, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
      : [],
    committed: () => existsSync(commitPath),
    async waitForCommand(command) {
      // Racing the loop against a timeout leaves it polling a deleted fixture.
      const deadline = performance.now() + operationTimeout;
      while (!existsSync(readyPath) || readFileSync(readyPath, "utf8") !== command) {
        if (performance.now() >= deadline) throw new Error(`Synthetic helper did not start ${command} in time`);
        await delay(10);
      }
      const launch = launches.find((entry) => entry.args[0] === command);
      assert.ok(launch);
      return launch;
    },
    async assertStopped() {
      await bounded(Promise.all(launches.map((entry) => entry.closed)));
      assert.equal(activeTimers.size, 0, "all transport deadlines must be cleared");
      for (const launch of launches) {
        assert.ok(launch.child.exitCode !== null || launch.child.signalCode !== null,
          `synthetic ${launch.args[0]} helper is still running`);
      }
    },
  };
  const parent = process.env;
  try {
    process.env = { ...parent, OPENAI_API_KEY: "synthetic", OMD_WHISPER_BACKEND: "synthetic" };
    await run(fixture);
    await fixture.assertStopped();
  } finally {
    process.env = parent;
    bridge.dispose();
    for (const launch of launches) {
      if (launch.child.exitCode === null && launch.child.signalCode === null) launch.child.kill("SIGKILL");
    }
    await bounded(Promise.all(launches.map((entry) => entry.closed))).catch(() => {});
    for (const timer of activeTimers) clearTimeout(timer);
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else Reflect.deleteProperty(globalThis, "window");
    if (platformDescriptor) Object.defineProperty(process, "platform", platformDescriptor);
    rmSync(directory, { recursive: true, force: true });
  }
}

const options = { skip: process.platform === "win32", timeout: 15_000 };

test("a missing helper command stops polling before fixture cleanup", options, async () => {
  await withFixture("normal", async ({ waitForCommand }) => {
    await assert.rejects(waitForCommand("calendars"), /did not start calendars in time/);
  }, 25);
});

test("real EventKit transport returns calendars and sends an exact JSON write through stdin", options, async () => {
  await withFixture("normal", async ({ bridge, journal }) => {
    assert.deepEqual(await bridge.calendars(), []);
    assert.deepEqual(JSON.parse(JSON.stringify(await bridge.upsert(event))), event);
    assert.deepEqual(journal().map((entry) => entry.command), ["version", "calendars", "version", "upsert"]);
  });
});

test("an empty Calendar selection launches no transport or compatibility probe", options, async () => {
  await withFixture("normal", async ({ bridge, launches, journal }) => {
    assert.deepEqual(await bridge.events([], event.start, event.end), []);
    assert.deepEqual(launches, []);
    assert.deepEqual(journal(), []);
  });
});

test("real EventKit event queries send only the selected calendar IDs", options, async () => {
  await withFixture("normal", async ({ bridge, launches }) => {
    assert.deepEqual(await bridge.events(["selected-a"], event.start, event.end), []);
    assert.deepEqual(launches.map((entry) => entry.args), [
      ["version"],
      ["events", "--start", event.start, "--end", event.end, "--calendars", "selected-a"],
    ]);
  });
});

test("real incompatible helpers are stopped before a Calendar operation", options, async () => {
  await withFixture("old-version", async ({ bridge, journal }) => {
    await assert.rejects(bridge.upsert(event), EventKitHelperCompatibilityError);
    assert.deepEqual(journal().map((entry) => entry.command), ["version"]);
  });
});

test("real helper permission rejection is safe and definitely did not commit", options, async () => {
  await withFixture("denied", async ({ bridge, journal, committed }) => {
    for (const operation of [() => bridge.upsert(event), () => bridge.remove("synthetic-id")]) {
      await assert.rejects(operation(), (error: unknown) => {
        assert.ok(error instanceof EventKitMutationError);
        assert.equal(eventKitMutationDefinitelyDidNotCommit(error), true);
        assert.match(error.message, /Calendar access/);
        assert.equal(error.message.includes(PRIVATE_DETAIL), false);
        return true;
      });
    }
    assert.equal(committed(), false);
    assert.deepEqual(journal().map((entry) => entry.command), ["version", "upsert", "version", "delete"]);
  });
});

test("real malformed JSON fails safely without exposing helper output", options, async () => {
  await withFixture("invalid-json", async ({ bridge }) => {
    await assert.rejects(bridge.calendars(), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, "EventKit helper returned invalid JSON");
      assert.equal(error.message.includes(PRIVATE_DETAIL), false);
      return true;
    });
    await assert.rejects(bridge.upsert(event), (error: unknown) => {
      assert.ok(error instanceof EventKitMutationError);
      assert.equal(error.commitState, "unknown");
      return true;
    });
  });
});

for (const scenario of ["stdout-limit", "stderr-limit"] as const) {
  test(`real ${scenario} terminates the helper and leaves a write result unknown`, options, async () => {
    await withFixture(scenario, async ({ bridge, launches }) => {
      await assert.rejects(bridge.upsert(event), (error: unknown) => {
        assert.ok(error instanceof EventKitMutationError);
        assert.equal(error.commitState, "unknown");
        assert.match(error.message, /exceeded 2 MB/);
        assert.equal(error.message.includes(PRIVATE_DETAIL), false);
        return true;
      });
      assert.deepEqual(launches.map((entry) => entry.args[0]), ["version", "upsert"]);
    });
  });
}

test("a real hanging write times out, terminates, and is never automatically replayed", options, async () => {
  await withFixture("hang", async ({ bridge, launches }) => {
    await assert.rejects(bridge.upsert(event), (error: unknown) => {
      assert.ok(error instanceof EventKitMutationError);
      assert.equal(error.commitState, "unknown");
      assert.match(error.message, /timed out/);
      return true;
    });
    assert.deepEqual(launches.map((entry) => entry.args[0]), ["version", "upsert"]);
  }, 750);
});

test("disposing during real helper work releases the process and prevents later launches", options, async () => {
  await withFixture("hang", async ({ bridge, launches, waitForCommand }) => {
    const result = bridge.calendars().then(() => null, (error: unknown) => error);
    await waitForCommand("calendars");
    bridge.dispose();
    assert.ok(await bounded(result) instanceof Error);
    await assert.rejects(bridge.protocolVersion(), /OMD Home was disabled/);
    assert.deepEqual(launches.map((entry) => entry.args[0]), ["version", "calendars"]);
  });
});

test("disposing a real in-flight write keeps its commit result unknown", options, async () => {
  await withFixture("hang", async ({ bridge, launches, waitForCommand }) => {
    const result = bridge.upsert(event).then(() => null, (error: unknown) => error);
    await waitForCommand("upsert");
    bridge.dispose();
    const error = await bounded(result);
    assert.ok(error instanceof EventKitMutationError);
    assert.equal(error.commitState, "unknown");
    assert.equal(eventKitMutationDefinitelyDidNotCommit(error), false);
    assert.deepEqual(launches.map((entry) => entry.args[0]), ["version", "upsert"]);
  });
});

test("an interrupted real write stays unknown and is not replayed after its commit marker", options, async () => {
  await withFixture("committed-then-failed", async ({ bridge, journal, committed }) => {
    await assert.rejects(bridge.upsert(event), (error: unknown) => {
      assert.ok(error instanceof EventKitMutationError);
      assert.equal(eventKitMutationDefinitelyDidNotCommit(error), false);
      assert.equal(error.commitState, "unknown");
      assert.equal(error.message.includes(PRIVATE_DETAIL), false);
      return true;
    });
    assert.equal(committed(), true, "the synthetic save completed before the transport failure");
    assert.deepEqual(journal().map((entry) => entry.command), ["version", "upsert"]);
  });
});
