import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { tarEntries } from "./helpers/archive-entries.ts";

function fixture(t: test.TestContext) {
  const root = mkdtempSync(join(tmpdir(), "omd-reviewed-archive-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "run.command"), "#!/bin/sh\nexit 0\n", { mode: 0o700 });
  writeFileSync(join(root, "README.md"), "reviewed text\n", { mode: 0o700 });
  writeFileSync(join(root, "._README.md"), "must not be archived\n");
  writeFileSync(join(root, "unreviewed-private.txt"), "must not be archived\n");
  return root;
}

test("reviewed archive modes and membership come from the explicit list, not staging chmod or directory traversal", async t => {
  const root = fixture(t);
  const { reviewedTar } = await import("../scripts/package-archive.mjs");
  const entries = tarEntries(reviewedTar(root, [
    { file: "run.command", mode: "100755" }, { file: "README.md", mode: "100644" },
  ], "Public bundle"));
  assert.equal(new Set(entries.map(entry => entry.name)).size, entries.length);
  assert.deepEqual(entries.map(entry => entry.name).sort(), ["Public bundle/", "Public bundle/README.md", "Public bundle/run.command"]);
  assert.equal(entries.find(entry => entry.name.endsWith("run.command"))?.mode, 0o755);
  assert.equal(entries.find(entry => entry.name.endsWith("README.md"))?.mode, 0o644);
  assert.equal(entries.find(entry => entry.name.endsWith("README.md"))?.content.toString(), "reviewed text\n");
});

test("reviewed archives reject duplicate members, symlinks, escaping names and undeclared modes", async t => {
  const root = fixture(t);
  const { reviewedTar } = await import("../scripts/package-archive.mjs");
  const member = { file: "README.md", mode: "100644" };
  assert.throws(() => reviewedTar(root, [member, member], "Public bundle"), /duplicate/iu);
  for (const file of ["../README.md", "/README.md", "./README.md", "a/../README.md", "README.md\nprivate"]) {
    assert.throws(() => reviewedTar(root, [{ ...member, file }], "Public bundle"), /member/iu);
  }
  assert.throws(() => reviewedTar(root, [{ ...member, mode: "100777" }], "Public bundle"), /mode/iu);
  symlinkSync(join(root, "README.md"), join(root, "linked.md"));
  assert.throws(() => reviewedTar(root, [{ ...member, file: "linked.md" }], "Public bundle"), /symlink|regular/iu);
  mkdirSync(join(root, "sub"));
  symlinkSync(join(root, "sub"), join(root, "linked-dir"));
  writeFileSync(join(root, "sub/note.md"), "private\n");
  assert.throws(() => reviewedTar(root, [{ ...member, file: "linked-dir/note.md" }], "Public bundle"), /symlink/iu);
  assert.equal(readFileSync(join(root, "README.md"), "utf8"), "reviewed text\n");
});

test("only well-formed, non-symlink AppleDouble metadata is exempted from allowlisting", async t => {
  const root = fixture(t);
  const { isAppleDoubleSidecar } = await import("../scripts/package-archive.mjs");
  const sidecar = join(root, "._README.md");
  const metadata = Buffer.alloc(42);
  metadata.writeUInt32BE(0x00051607, 0);
  metadata.writeUInt32BE(0x00020000, 4);
  metadata.writeUInt16BE(1, 24);
  metadata.writeUInt32BE(9, 26);
  metadata.writeUInt32BE(38, 30);
  metadata.writeUInt32BE(4, 34);
  writeFileSync(sidecar, metadata);
  assert.equal(isAppleDoubleSidecar(sidecar), true);
  for (const [offset, value] of [[0, 0], [4, 0], [26, 1], [30, 0], [34, 1000]] as const) {
    const malformed = Buffer.from(metadata);
    malformed.writeUInt32BE(value, offset);
    writeFileSync(sidecar, malformed);
    assert.equal(isAppleDoubleSidecar(sidecar), false, `malformed field ${offset}`);
  }
  rmSync(sidecar);
  symlinkSync(join(root, "README.md"), sidecar);
  assert.equal(isAppleDoubleSidecar(sidecar), false);
});

test("archive plumbing cannot inherit Git write locations from an unrelated repository", async t => {
  const root = fixture(t);
  const unrelated = join(root, "unrelated-git");
  mkdirSync(join(unrelated, "objects"), { recursive: true });
  const index = join(unrelated, "index");
  const object = join(unrelated, "objects", "preserved-object");
  writeFileSync(index, "unrelated index must remain unchanged\n");
  writeFileSync(object, "unrelated object must remain unchanged\n");
  const before = [readFileSync(index), readFileSync(object)];
  const variables: Record<string, string> = {
    GIT_DIR: unrelated, GIT_COMMON_DIR: unrelated, GIT_WORK_TREE: root,
    GIT_INDEX_FILE: index, GIT_OBJECT_DIRECTORY: join(unrelated, "objects"),
    GIT_ALTERNATE_OBJECT_DIRECTORIES: join(unrelated, "objects"), GIT_CONFIG_PARAMETERS: "invalid inherited configuration",
  };
  const previous = Object.fromEntries(Object.keys(variables).map(name => [name, process.env[name]]));
  try {
    Object.assign(process.env, variables);
    const { reviewedTar } = await import("../scripts/package-archive.mjs");
    assert.ok(tarEntries(reviewedTar(root, [{ file: "README.md", mode: "100644" }], "Public bundle")).some(entry => entry.name === "Public bundle/README.md"));
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  assert.deepEqual([readFileSync(index), readFileSync(object)], before);
});
