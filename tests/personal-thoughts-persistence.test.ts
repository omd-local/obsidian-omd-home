import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { ApplyServices } from "../src/enrichment/apply.ts";
import { markPersonalThoughtsReviewed, readPersonalThoughts, savePersonalThoughts } from "../src/enrichment/personal-thoughts.ts";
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
