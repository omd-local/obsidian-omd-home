import { applyEnrichmentSelection, type ApplyEnrichmentPlan, type ApplyEnrichmentResult, type ApplyServices } from "./apply.ts";
import { sha256HexUtf8 } from "./contract.ts";
import { maskFencedMarkdown } from "../markdown-structure.ts";
import { personalThoughtsFingerprint, type PersonalThoughtsStore } from "./personal-thoughts-store.ts";
import { setOmdHomeStatusInMarkdown } from "../inbox.ts";

const START = "<!-- omd:personal-thoughts:start -->";
const END = "<!-- omd:personal-thoughts:end -->";
const HEADING = "## In my own words";

export interface PersonalThoughtsContext {
  readonly vault: object;
  readonly note: object;
  readonly isCurrent: () => boolean;
  readonly store?: PersonalThoughtsStore;
}

interface OwnedRegion {
  path: string;
  prefix: string;
  block: string;
  suffix: string;
}

// Source text cannot mint a receipt. These keys belong to the live local vault
// and TFile objects, and a receipt is recorded only after an owned write succeeds.
const ownedRegions = new WeakMap<object, WeakMap<object, OwnedRegion>>();

export interface PersonalThoughtsSnapshot {
  content: string;
  saved: string;
}

export async function readPersonalThoughts<FileRef>(
  path: string,
  services: ApplyServices<FileRef>,
  context?: PersonalThoughtsContext,
): Promise<PersonalThoughtsSnapshot> {
  const file = await services.resolveMarkdown(path);
  if (!file || !(await services.validate(file))) throw new Error("The target note is unavailable.");
  const content = await services.read(file);
  if (context && !validContext(context)) throw new Error("The local note identity changed. Its source was not changed.");
  await restoreOwnedRegion(content, path, context);
  if (context && !validContext(context)) throw new Error("The local note identity changed. Its source was not changed.");
  return { content, saved: thoughtsRange(content, path, context)?.text ?? "" };
}

export async function savePersonalThoughts<FileRef>(
  path: string,
  original: PersonalThoughtsSnapshot,
  draft: string,
  services: ApplyServices<FileRef>,
  context?: PersonalThoughtsContext,
): Promise<PersonalThoughtsSnapshot> {
  if (!validContext(context)) throw new Error("The local ownership context is unavailable. Your draft was kept; no note changes were made.");
  if (draft.includes(START) || draft.includes(END)) throw new Error("Personal thoughts contain a reserved review marker. Your draft was kept.");
  const file = await services.resolveMarkdown(path);
  if (!file || !(await services.validate(file))) throw new Error("The target note is unavailable. Your draft was kept.");
  if (!draft.trim() && !original.saved.trim()) return original;
  await restoreOwnedRegion(original.content, path, context);
  let conflict = false;
  let next = original.content;
  const saved = draft.trim() ? draft.replace(/\r\n/gu, "\n") : "";
  let receipt: OwnedRegion | null = null;
  const written = await services.process(file, (current) => {
    if (!validContext(context)) throw new Error("The local note identity changed. Your draft was kept; no note changes were made.");
    if (current !== original.content) {
      conflict = true;
      return current;
    }
    const range = thoughtsRange(current, path, context);
    assertSafeBoundary(range ? current.slice(0, range.start) : current);
    const newline = current.includes("\r\n") ? "\r\n" : "\n";
    const block = [START, HEADING, "", saved.replace(/\n/gu, newline), END].join(newline);
    next = range
      ? current.slice(0, range.start) + block + current.slice(range.end)
      : current + (current.endsWith(newline + newline) ? "" : current.endsWith(newline) ? newline : newline + newline) + block + newline;
    const start = next.indexOf(START);
    receipt = { path, prefix: ownershipPrefix(next.slice(0, start)), block, suffix: next.slice(start + block.length) };
    return next;
  });
  if (conflict) throw new Error("The note changed while you were reviewing it. Your draft was kept; copy it before reopening the current note.");
  if (receipt) {
    if (!validContext(context) || !(await services.validate(written)) || await services.read(written) !== next || !validContext(context)) {
      throw new Error("The note changed while its write was being checked. Your draft was kept; reopen the note before continuing.");
    }
    await commitOwnedRegion(receipt, written, next, services, context);
  }
  return { content: next, saved };
}

export async function markPersonalThoughtsReviewed<FileRef>(
  path: string,
  services: ApplyServices<FileRef>,
  context: PersonalThoughtsContext,
): Promise<PersonalThoughtsSnapshot> {
  if (!validContext(context)) throw new Error("The target note was replaced. It was not marked Reviewed.");
  const original = await readPersonalThoughts(path, services, context);
  const range = thoughtsRange(original.content, path, context);
  const next = setOmdHomeStatusInMarkdown(original.content, "reviewed");
  if (!isStatusOnlyChange(original.content, next)) {
    throw new Error("The status update would change note content. Your draft and note were kept.");
  }
  const file = await services.resolveMarkdown(path);
  if (!file || !(await services.validate(file))) throw new Error("The target note is unavailable. It was not marked Reviewed.");
  const written = await services.process(file, (current) => {
    if (!validContext(context) || current !== original.content) throw new Error("The note changed before its review status was saved. Your draft was kept.");
    return next;
  });
  if (!validContext(context) || !(await services.validate(written)) || await services.read(written) !== next || !validContext(context)) {
    throw new Error("The note changed while its review status was being checked. Your draft was kept.");
  }
  if (range) {
    const start = next.indexOf(START);
    const end = next.indexOf(END) + END.length;
    await commitOwnedRegion({ path, prefix: ownershipPrefix(next.slice(0, start)), block: next.slice(start, end), suffix: next.slice(end) }, written, next, services, context);
  }
  return { content: next, saved: original.saved };
}

export async function applyEnrichmentWithPersonalThoughts<FileRef>(
  plan: ApplyEnrichmentPlan,
  services: ApplyServices<FileRef>,
  context: PersonalThoughtsContext,
  prepareFrontMatter: (content: string, update: (frontmatter: Record<string, unknown>) => void) => string,
): Promise<{ result: ApplyEnrichmentResult; snapshot?: PersonalThoughtsSnapshot }> {
  if ((services.contentHash ?? sha256HexUtf8)(plan.originalContent) !== plan.originalHash) throw new Error("The proposal snapshot hash is invalid. No suggestions were written.");
  const original = await readPersonalThoughts(plan.targetPath, services, context);
  if (original.content !== plan.originalContent) {
    return { result: { status: "conflict", changedBody: false, message: "The note changed after the proposal was generated. Generate again before applying." } };
  }
  const range = thoughtsRange(original.content, plan.targetPath, context);
  if (!range) return { result: await applyEnrichmentSelection(plan, services) };
  // The old receipt proves this exact boundary before any suggestion is prepared.
  // Only the source prefix participates in Apply; personal bytes stay at the end.
  const file = await services.resolveMarkdown(plan.targetPath);
  if (!file || !validContext(context) || !(await services.validate(file))) throw new Error("The target note is unavailable. No suggestions were written.");
  const prefix = original.content.slice(0, range.start);
  const block = original.content.slice(range.start, range.end);
  const suffix = original.content.slice(range.end);
  let prepared = prefix;
  const result = await applyEnrichmentSelection({
    ...plan, originalContent: prefix, originalHash: (services.contentHash ?? sha256HexUtf8)(prefix),
  }, {
    ...services,
    read: async () => prepared,
    process: async (target, update) => { prepared = update(prepared); return target; },
    processFrontMatter: async (_target, update) => { prepared = prepareFrontMatter(prepared, update); },
  });
  if (result.status !== "applied") return { result };
  if (prepared.includes(START) || prepared.includes(END)) throw new Error("The selected suggestions contain a reserved personal marker. No suggestions were written.");
  assertSafeBoundary(prepared);
  const next = prepared + block + suffix;
  // Never re-read arbitrary post-Apply text and bless its markers. This exact
  // prepared value is the only content that can receive the successor receipt.
  let written: FileRef;
  let writePrepared = false;
  try {
    written = await services.process(file, (current) => {
      if (!validContext(context) || current !== original.content) throw new Error("The note changed before Apply could save. No suggestions were written.");
      writePrepared = true;
      return next;
    });
  } catch (error) {
    if (!writePrepared) return { result: { status: "conflict", changedBody: false, message: "The note changed before Apply could save. No suggestions were written; generate again from the current note." } };
    // The host may fail after committing bytes. Be conservative about the result.
    return { result: { status: "partial-failure", changedBody: true, message: error instanceof Error ? error.message + " Inspect the note before continuing; Apply could not confirm the write." : "Apply could not confirm the write. Inspect the note before continuing." } };
  }
  try {
    if (!validContext(context) || !(await services.validate(written)) || await services.read(written) !== next || !validContext(context)) {
      throw new Error("The note changed while the selected suggestions were being checked. Ownership was not confirmed.");
    }
    await commitOwnedRegion({ path: plan.targetPath, prefix: ownershipPrefix(prepared), block, suffix }, written, next, services, context);
  } catch (error) {
    return { result: { status: "partial-failure", changedBody: true, message: "The selected suggestions were written. " + (error instanceof Error ? error.message : "Their ownership receipt could not be confirmed. Inspect the note before continuing.") } };
  }
  return { result, snapshot: { content: next, saved: original.saved } };
}

function splitFrontmatter(content: string): { frontmatter: string; body: string } {
  const source = content.replace(/^\uFEFF/u, "");
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\r?\n/u.exec(source);
  return frontmatter ? { frontmatter: frontmatter[0], body: source.slice(frontmatter[0].length) } : { frontmatter: "", body: source };
}

function isStatusOnlyChange(before: string, after: string): boolean {
  const original = splitFrontmatter(before);
  const next = splitFrontmatter(after);
  if (original.body !== next.body || before.startsWith("\uFEFF") !== after.startsWith("\uFEFF")) return false;
  // The existing status tool handles a simple bare key, not general YAML key
  // syntax. Refuse quoted/explicit/merged keys rather than append a second
  // semantic status key or attempt to adopt a YAML serialization change.
  if (/^[ \t]*(?:["']|\?|\{|<<[ \t]*:|[&*!])/mu.test(original.frontmatter)) return false;
  const status = /^omd_home_status[ \t]*:[^\r\n]*(?:\r?\n|$)/gmu;
  const previousStatuses = [...original.frontmatter.matchAll(status)];
  const nextStatuses = [...next.frontmatter.matchAll(status)];
  if (previousStatuses.length > 1 || nextStatuses.length !== 1) return false;
  if (previousStatuses.some((match) => !/^omd_home_status[ \t]*:[ \t]*(?:inbox|reviewed|"inbox"|"reviewed"|'inbox'|'reviewed')[ \t]*\r?\n$/u.test(match[0]))) return false;
  if (!/^omd_home_status: reviewed\r?\n$/u.test(nextStatuses[0][0])) return false;
  if (!original.frontmatter) return /^---\r?\nomd_home_status: reviewed\r?\n---\r?\n$/u.test(next.frontmatter);
  return original.frontmatter.replace(status, "") === next.frontmatter.replace(status, "");
}

async function commitOwnedRegion<FileRef>(receipt: OwnedRegion, written: FileRef, content: string, services: ApplyServices<FileRef>, context: PersonalThoughtsContext): Promise<void> {
  if (context.store) {
    try { await context.store.write(receipt.path, personalThoughtsFingerprint(receipt)); }
    catch {
      throw new Error("The note text was written, but its local ownership receipt could not be saved. Your draft was kept. Open the note directly before retrying; ownership was not confirmed.");
    }
    if (!validContext(context) || !(await services.validate(written)) || await services.read(written) !== content || !validContext(context)) {
      throw new Error("The note changed while its ownership receipt was being saved. Your draft was kept; reopen the note before continuing.");
    }
  }
  let notes = ownedRegions.get(context.vault);
  if (!notes) { notes = new WeakMap<object, OwnedRegion>(); ownedRegions.set(context.vault, notes); }
  notes.set(context.note, receipt);
}

function thoughtsRange(content: string, path: string, context?: PersonalThoughtsContext): { start: number; end: number; text: string } | null {
  const starts = [...content.matchAll(/<!-- omd:personal-thoughts:start -->/gu)];
  const ends = [...content.matchAll(/<!-- omd:personal-thoughts:end -->/gu)];
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length !== 1 || ends.length !== 1) throw new Error("The personal thoughts block is ambiguous. No note changes were made.");
  const start = starts[0].index;
  const end = ends[0].index;
  if (end <= start) throw new Error("The personal thoughts block is damaged. No note changes were made.");
  const block = content.slice(start, end + END.length);
  const receipt = validContext(context) ? ownedRegions.get(context.vault)?.get(context.note) : undefined;
  if (!receipt || receipt.path !== path || receipt.block !== block
    || receipt.prefix !== ownershipPrefix(content.slice(0, start))
    || receipt.suffix !== content.slice(end + END.length)) {
    throw new Error("This note contains a personal-thoughts-like region without a matching local ownership receipt. Its source was not changed. Open the original note directly; source or recaptured content is never adopted automatically.");
  }
  const newline = block.includes("\r\n") ? "\r\n" : "\n";
  const prefix = START + newline + HEADING + newline + newline;
  if ((start > 0 && content[start - 1] !== "\n") || !block.startsWith(prefix) || !block.endsWith(newline + END)) {
    throw new Error("The personal thoughts block is damaged. No note changes were made.");
  }
  if (!/^[\r\n]*$/u.test(content.slice(end + END.length))) throw new Error("Source content follows the personal region. No note changes were made.");
  assertSafeBoundary(content.slice(0, start));
  return { start, end: end + END.length, text: block.slice(prefix.length, -(newline + END).length).replace(/\r\n/gu, "\n") };
}

async function restoreOwnedRegion(content: string, path: string, context?: PersonalThoughtsContext): Promise<void> {
  if (!validContext(context) || !context.store) return;
  // Read even when no marker is present, so corrupt/unknown ledgers fail before
  // a note write. Only a successful independently stored fingerprint restores
  // ownership; the note's marker shape alone is never sufficient.
  const fingerprint = await context.store.read(path);
  ownedRegions.get(context.vault)?.delete(context.note);
  const starts = [...content.matchAll(/<!-- omd:personal-thoughts:start -->/gu)];
  const ends = [...content.matchAll(/<!-- omd:personal-thoughts:end -->/gu)];
  if (starts.length !== 1 || ends.length !== 1 || ends[0].index <= starts[0].index) return;
  const start = starts[0].index;
  const end = ends[0].index + END.length;
  const region = { path, prefix: ownershipPrefix(content.slice(0, start)), block: content.slice(start, end), suffix: content.slice(end) };
  if (!fingerprint || personalThoughtsFingerprint(region) !== fingerprint || !validContext(context)) return;
  let notes = ownedRegions.get(context.vault);
  if (!notes) { notes = new WeakMap<object, OwnedRegion>(); ownedRegions.set(context.vault, notes); }
  notes.set(context.note, region);
}

function validContext(context: PersonalThoughtsContext | undefined): context is PersonalThoughtsContext {
  return !!context && typeof context.vault === "object" && context.vault !== null
    && typeof context.note === "object" && context.note !== null
    && typeof context.isCurrent === "function" && context.isCurrent();
}

function ownershipPrefix(prefix: string): string {
  // Done reviewing owns this one scalar transition; other source edits
  // invalidate the receipt rather than silently moving an authored boundary.
  const frontmatter = /^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n(?:---|\.\.\.)\r?\n)/u.exec(prefix);
  if (!frontmatter) return prefix;
  const normalized = frontmatter[2].replace(/^omd_home_status:[ \t]*(?:inbox|reviewed)[ \t]*$/gmu, "omd_home_status: <local-review-status>");
  return frontmatter[1] + normalized + frontmatter[3] + prefix.slice(frontmatter[0].length);
}

function assertSafeBoundary(prefix: string): void {
  const probe = "OMD_PERSONAL_BOUNDARY_PROBE";
  const masked = maskFencedMarkdown(prefix + "\n" + probe);
  const failure = (): never => { throw new Error("The source ends inside a code, HTML, or AI region. Your draft was kept; no note changes were made."); };
  if (!masked.endsWith(probe)) failure();
  let inlineFence = 0;
  for (const ticks of masked.matchAll(/`+/gu)) {
    if (!inlineFence) inlineFence = ticks[0].length;
    else if (inlineFence === ticks[0].length) inlineFence = 0;
  }
  if (inlineFence) failure();
  const ai: string[] = [];
  for (const match of masked.matchAll(/<!-- omd-home:(summary|links):(start|end) -->/gu)) {
    if (match[2] === "start") ai.push(match[1]);
    else if (ai.pop() !== match[1]) failure();
  }
  if (ai.length) failure();
  // Masking must neither join characters nor turn interrupted tag names into attributes.
  const html = masked.replace(/<!--[\s\S]*?-->/gu, (_comment, offset: number) => {
    if (/<\/?[a-z][a-z0-9-]*$/iu.test(masked.slice(0, offset))) failure();
    return " ";
  });
  if (html.includes("<!--")) failure();
  const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
  const tags: string[] = [];
  for (const match of html.matchAll(/<\/?([a-z][a-z0-9-]*)(?:\s[^<>]*?)?\s*\/?>/giu)) {
    const tag = match[1].toLowerCase();
    if (voidTags.has(tag) || match[0].endsWith("/>")) continue;
    if (match[0].startsWith("</")) { if (tags.pop() !== tag) failure(); }
    else tags.push(tag);
  }
  if (tags.length) failure();
}
