import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { ApplyEnrichmentPlan, ApplyServices } from "../src/enrichment/apply.ts";
import { applyEnrichmentWithPersonalThoughts, markPersonalThoughtsReviewed, readPersonalThoughts, savePersonalThoughts } from "../src/enrichment/personal-thoughts.ts";
import { sha256HexUtf8 } from "../src/enrichment/contract.ts";
import { createPersonalThoughtsStore } from "../src/enrichment/personal-thoughts-store.ts";

const notePath = "Inbox/Source.md";
const source = "---\nomd_home_status: inbox\nsource_url: https://example.test/article\n---\n# Author\nOriginal source bytes.\n\n<!-- omd-home:summary:start -->\nAI proposal stays separate.\n<!-- omd-home:summary:end -->\n";

test("persisted thoughts reopen with fresh vault and file identities after Done", async (t) => {
  for (const original of [source, "# Author\nOriginal source bytes.\n", "---\nsource_url: https://example.test/article\n---\n# Author\nSource.\n"]) {
    const fixture = await createFixture(t, original);
    const first = fixture.session();
    const initial = await readPersonalThoughts(notePath, first.services, first.context);
    await savePersonalThoughts(notePath, initial, "My own judgment: 作者可能错了。", first.services, first.context);
    await markPersonalThoughtsReviewed(notePath, first.services, first.context);
    const reopened = fixture.session();
    const restored = await readPersonalThoughts(notePath, reopened.services, reopened.context);
    assert.equal(restored.saved, "My own judgment: 作者可能错了。");
    const updated = await savePersonalThoughts(notePath, restored, "Revised judgment", reopened.services, reopened.context);
    assert.equal(updated.saved, "Revised judgment");
    assert.match(updated.content, /^omd_home_status: reviewed$/mu);
    assert.ok(updated.content.includes(original.slice(original.indexOf("# Author"))));
    const ledger = await readFile(fixture.ledger, "utf8");
    assert.ok(!ledger.includes("Revised judgment") && !ledger.includes("Original source bytes") && !ledger.includes("AI proposal"));
  }
});

test("accepted summary and tag preserve owned thoughts through Done and a fresh session", async (t) => {
  const fixture = await createFixture(t, source.slice(0, source.indexOf("\n<!-- omd-home:summary:start -->")) + "\n");
  const session = fixture.session();
  const initial = await readPersonalThoughts(notePath, session.services, session.context);
  const saved = await savePersonalThoughts(notePath, initial, "My own judgment", session.services, session.context);
  const services = {
    ...session.services,
    async processFrontMatter(_file: object, update: (frontmatter: Record<string, unknown>) => void) {
      await fixture.write(prepareTestFrontMatter(await fixture.read(), update));
    },
  };
  const { result } = await applyEnrichmentWithPersonalThoughts({
    targetPath: notePath, originalContent: saved.content, originalHash: sha256HexUtf8(saved.content),
    linkCandidates: [], selectedCandidateIds: [], selectedTags: ["verified"], selectedSummary: "Accepted AI summary.", markReviewed: false,
  }, services, session.context, prepareTestFrontMatter);
  assert.equal(result.status, "applied");
  await markPersonalThoughtsReviewed(notePath, session.services, session.context);
  const reopened = fixture.session();
  const restored = await readPersonalThoughts(notePath, reopened.services, reopened.context);
  assert.equal(restored.saved, saved.saved);
  assert.match(restored.content, /^omd_home_status: reviewed$/mu);
  assert.match(restored.content, /^tags: \[verified\]$/mu);
  assert.ok(restored.content.includes("Original source bytes."));
  assert.ok(restored.content.indexOf("Accepted AI summary.") < restored.content.indexOf("<!-- omd:personal-thoughts:start -->"));
});

test("own Apply refuses foreign blocks, recapture, and invalid proposal hashes before writing", async (t) => {
  const foreign = source + "\n<!-- omd:personal-thoughts:start -->\n## In my own words\n\nForeign.\n<!-- omd:personal-thoughts:end -->\n";
  const foreignFixture = await createFixture(t, foreign);
  const stranger = foreignFixture.session();
  await assert.rejects(applyEnrichmentWithPersonalThoughts(planFor(foreign), stranger.services, stranger.context, prepareTestFrontMatter), /without a matching local ownership receipt/u);
  assert.equal(await foreignFixture.read(), foreign);
  const fixture = await createFixture(t, source);
  const session = fixture.session();
  const saved = await savePersonalThoughts(notePath, await readPersonalThoughts(notePath, session.services, session.context), "Mine", session.services, session.context);
  await assert.rejects(applyEnrichmentWithPersonalThoughts({ ...planFor(saved.content), originalHash: "0".repeat(64) }, session.services, session.context, prepareTestFrontMatter), /snapshot hash is invalid/u);
  assert.equal(await fixture.read(), saved.content);
  const recaptured = saved.content.replace("Original source bytes.", "Recaptured bytes.");
  await fixture.write(recaptured);
  await assert.rejects(applyEnrichmentWithPersonalThoughts(planFor(recaptured), session.services, session.context, prepareTestFrontMatter), /without a matching local ownership receipt/u);
  assert.equal(await fixture.read(), recaptured);
});

test("own Apply refuses a prewrite external edit or changed note identity without renewing its receipt", async (t) => {
  for (const changedIdentity of [false, true]) {
    const fixture = await createFixture(t, source);
    const session = fixture.session();
    const saved = await savePersonalThoughts(notePath, await readPersonalThoughts(notePath, session.services, session.context), "Mine", session.services, session.context);
    const oldLedger = await readFile(fixture.ledger, "utf8");
    let currentIdentity = true;
    const external = saved.content.replace("Original source bytes.", "Concurrent source edit.");
    const services = { ...session.services, async process(target: object, update: (content: string) => string) {
      if (changedIdentity) currentIdentity = false;
      else await fixture.write(external);
      return await session.services.process(target as typeof session.context.note, update);
    } };
    const { result } = await applyEnrichmentWithPersonalThoughts(planFor(saved.content), services, { ...session.context, isCurrent: () => currentIdentity }, prepareTestFrontMatter);
    assert.equal(result.status, "conflict");
    assert.equal(await fixture.read(), changedIdentity ? saved.content : external);
    assert.equal(await readFile(fixture.ledger, "utf8"), oldLedger);
  }
});

test("own Apply reports an actual write when the host or ownership receipt fails afterwards", async (t) => {
  for (const failure of ["host-after-write", "receipt-write", "receipt-race"] as const) {
    const fixture = await createFixture(t, source);
    const session = fixture.session();
    const saved = await savePersonalThoughts(notePath, await readPersonalThoughts(notePath, session.services, session.context), "Mine", session.services, session.context);
    const context = { ...session.context, store: { ...session.context.store, async write(path: string, fingerprint: string) {
      if (failure === "receipt-write") throw new Error("Synthetic ledger failure");
      await session.context.store.write(path, fingerprint);
      if (failure === "receipt-race") await fixture.write((await fixture.read()).replace("Original source bytes.", "Concurrent source edit."));
    } } };
    const services = { ...session.services, async process(target: object, update: (content: string) => string) {
      const written = await session.services.process(target as typeof session.context.note, update);
      if (failure === "host-after-write") throw new Error("Synthetic host failure after write");
      return written;
    } };
    const { result, snapshot } = await applyEnrichmentWithPersonalThoughts(planFor(saved.content), services, context, prepareTestFrontMatter);
    assert.equal(result.status, "partial-failure");
    assert.equal(snapshot, undefined);
    assert.ok((await fixture.read()).includes("Accepted AI summary."));
    if (result.status === "partial-failure") assert.doesNotMatch(result.message, /nothing was written|no suggestions were written/iu);
    const reopened = fixture.session();
    await assert.rejects(readPersonalThoughts(notePath, reopened.services, reopened.context), /without a matching local ownership receipt/u);
  }
});

test("own Apply keeps personal bytes opaque while refreshing the saved snapshot", async (t) => {
  const fixture = await createFixture(t, source);
  const session = fixture.session();
  const thoughts = "My wording includes <!-- omd-home:summary:start --> as text.";
  const saved = await savePersonalThoughts(notePath, await readPersonalThoughts(notePath, session.services, session.context), thoughts, session.services, session.context);
  const oldPersonal = saved.content.slice(saved.content.indexOf("<!-- omd:personal-thoughts:start -->"));
  const { result, snapshot } = await applyEnrichmentWithPersonalThoughts(planFor(saved.content), session.services, session.context, prepareTestFrontMatter);
  assert.equal(result.status, "applied");
  assert.ok(snapshot);
  assert.ok(snapshot.content.endsWith(oldPersonal));
  assert.equal(snapshot.saved, thoughts);
  const updated = await savePersonalThoughts(notePath, snapshot, "My revised wording", session.services, session.context);
  assert.ok(updated.content.includes("Accepted AI summary."));
  assert.equal(updated.saved, "My revised wording");
});

test("a source-shaped personal block never proves ownership", async (t) => {
  const original = source + "\n<!-- omd:personal-thoughts:start -->\n## In my own words\n\nAuthor template.\n<!-- omd:personal-thoughts:end -->\n";
  const fixture = await createFixture(t, original);
  const session = fixture.session();
  await assert.rejects(readPersonalThoughts(notePath, session.services, session.context), /without a matching local ownership receipt/u);
  assert.equal(await fixture.read(), original);
});

test("recapture and stale snapshots cannot overwrite source or saved thoughts", async (t) => {
  const fixture = await createFixture(t, source);
  const session = fixture.session();
  const initial = await readPersonalThoughts(notePath, session.services, session.context);
  const saved = await savePersonalThoughts(notePath, initial, "My judgment", session.services, session.context);
  const recaptured = saved.content.replace("Original source bytes.", "Recaptured source bytes.");
  await fixture.write(recaptured);
  await assert.rejects(savePersonalThoughts(notePath, saved, "Stale draft", session.services, session.context), /note changed/u);
  const reopened = fixture.session();
  await assert.rejects(readPersonalThoughts(notePath, reopened.services, reopened.context), /without a matching local ownership receipt/u);
  assert.equal(await fixture.read(), recaptured);
});

test("failed receipt commit reports the partial note write without confirming ownership", async (t) => {
  const fixture = await createFixture(t, source);
  const session = fixture.session();
  const initial = await readPersonalThoughts(notePath, session.services, session.context);
  const broken = { ...session.context, store: { ...session.context.store, async write() { throw new Error("Synthetic receipt failure"); } } };
  await assert.rejects(savePersonalThoughts(notePath, initial, "Unconfirmed draft", session.services, broken), /note text was written.*draft was kept/iu);
  const written = await fixture.read();
  assert.ok(written.startsWith(source));
  assert.ok(written.includes("Unconfirmed draft"));
  const reopened = fixture.session();
  await assert.rejects(readPersonalThoughts(notePath, reopened.services, reopened.context), /without a matching local ownership receipt/u);
  assert.equal(await fixture.read(), written);
});

test("closed source comments cannot join separate characters into a false open boundary", async (t) => {
  const original = "# Author\n<!<!-- harmless source comment -->--\n";
  const fixture = await createFixture(t, original);
  const session = fixture.session();
  const initial = await readPersonalThoughts(notePath, session.services, session.context);
  const saved = await savePersonalThoughts(notePath, initial, "My judgment", session.services, session.context);
  assert.ok(saved.content.startsWith(original), "comment masking must never rewrite the source");
  const reopened = fixture.session();
  const restored = await readPersonalThoughts(notePath, reopened.services, reopened.context);
  assert.equal(restored.saved, "My judgment");
});

test("source comments cannot conceal an unfinished comment or HTML region", async (t) => {
  for (const original of [
    "# Author\n<!-- unfinished\n",
    "# Author\n<!-- closed -->\n<!-- unfinished\n",
    "# Author\n<div><!-- closed comment -->\n",
    "# Author\n<div><!-- closed comment --></span>\n",
    "# Author\n<pre>\n</pre<!-- closed comment -->x>\n",
    "# Author\n<pre<!-- closed comment -->x>\n",
  ]) {
    const fixture = await createFixture(t, original);
    const session = fixture.session();
    const initial = await readPersonalThoughts(notePath, session.services, session.context);
    await assert.rejects(savePersonalThoughts(notePath, initial, "Unsafe draft", session.services, session.context), /source ends inside/u);
    assert.equal(await fixture.read(), original, "unsafe boundaries must leave the source untouched");
  }
});

async function createFixture(t: TestContext, original: string) {
  const root = await mkdtemp(join(tmpdir(), "omd-thoughts-persistence-"));
  t.after(async () => await rm(root, { recursive: true, force: true }));
  const ledgerDirectory = join(root, ".obsidian", "plugins", "omd-home");
  const filename = join(root, notePath);
  await mkdir(ledgerDirectory, { recursive: true });
  await mkdir(join(root, "Inbox"));
  await writeFile(filename, original);
  return {
    ledger: join(ledgerDirectory, "personal-thoughts.json"),
    read: async () => await readFile(filename, "utf8"),
    write: async (text: string) => await writeFile(filename, text),
    session() {
      const file = { path: notePath };
      const services: ApplyServices<typeof file> = {
        resolveMarkdown: async (path) => path === notePath ? file : null,
        validate: async (target) => target === file,
        read: async () => await readFile(filename, "utf8"),
        async process(target, update) {
          assert.equal(target, file);
          await writeFile(filename, update(await readFile(filename, "utf8")));
          return file;
        },
        async processFrontMatter() { assert.fail("Personal thoughts must not serialize frontmatter"); },
        generateMarkdownLink() { return assert.fail("Personal thoughts must not generate AI links"); },
      };
      return { services, context: { vault: {}, note: file, isCurrent: () => true, store: createPersonalThoughtsStore(root, ".obsidian", "omd-home") } };
    },
  };
}

function prepareTestFrontMatter(content: string, update: (frontmatter: Record<string, unknown>) => void): string {
  const match = /^---\n([\s\S]*?)\n---\n/u.exec(content);
  assert.ok(match);
  const properties: Record<string, unknown> = {};
  for (const line of match[1].split("\n")) {
    const entry = /^([^:]+): (.*)$/u.exec(line);
    assert.ok(entry);
    properties[entry[1]] = entry[1] === "tags" ? entry[2].slice(1, -1).split(", ") : entry[2];
  }
  update(properties);
  return "---\n" + Object.entries(properties).map(([key, value]) => `${key}: ${Array.isArray(value) ? `[${value.join(", ")}]` : String(value)}`).join("\n") + "\n---\n" + content.slice(match[0].length);
}

function planFor(content: string): ApplyEnrichmentPlan {
  return { targetPath: notePath, originalContent: content, originalHash: sha256HexUtf8(content), linkCandidates: [], selectedCandidateIds: [], selectedTags: ["verified"], selectedSummary: "Accepted AI summary.", markReviewed: false };
}
