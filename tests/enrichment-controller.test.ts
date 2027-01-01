import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { createOrdinaryReviewHost } from "./helpers/ordinary-review-host.ts";
import { describeEnrichmentFailure, mapOmdErrorKind } from "../src/enrichment/errors.ts";
import {
  canApplyEnrichment,
  emptyReviewState,
  selectedSuggestions,
  type EnrichmentReviewState,
  type EnrichmentSelection,
} from "../src/enrichment/workflow.ts";

const controllerSource = readFileSync(resolve("src/enrichment/controller.ts"), "utf8");
const reviewViewSource = readFileSync(resolve("src/enrichment/review-view.ts"), "utf8");
const mainSource = readFileSync(resolve("src/main.ts"), "utf8");
const stylesSource = readFileSync(resolve("src/styles.css"), "utf8");

test("review uses a registered right sidebar ItemView instead of a blocking modal", () => {
  assert.match(reviewViewSource, /class EnrichmentReviewView extends ItemView/u);
  assert.doesNotMatch(reviewViewSource, /extends Modal|new Modal/u);
  assert.match(mainSource, /registerView\(ENRICHMENT_REVIEW_VIEW_TYPE/u);
  const open = extractMember(controllerSource, "private async open(");
  assert.match(open, /workspace\.openLinkText\(file\.path, "", false\)/u);
  assert.match(open, /workspace\.ensureSideLeaf\([\s\S]*"right"/u);
});

test("Inbox review opens the pane without invoking local AI", () => {
  const review = extractMember(controllerSource, "async review(file: TFile): Promise<void>");
  assert.match(review, /this\.open\(file, false\)/u);
  assert.doesNotMatch(review, /generate|requireReadyOmdExecutable|runLocalAiGated/u);
  assert.match(mainSource, /async reviewNote\(/u);
  assert.match(mainSource, /this\.enrichmentWorkflowController\.review\(file\)/u);
});

test("Suggest links and tags still opens the same pane with automatic generation", () => {
  const start = extractMember(controllerSource, "async start(file: TFile): Promise<void>");
  assert.match(start, /this\.open\(file, true\)/u);
  assert.match(mainSource, /this\.enrichmentWorkflowController\.start\(file\)/u);
});

test("only live suggestion generation is cancellable", () => {
  const canCancel = extractMember(controllerSource, "get canCancel(): boolean");
  assert.match(canCancel, /phase === "capability"/u);
  assert.match(canCancel, /phase === "catalog"/u);
  assert.match(canCancel, /phase === "generating"/u);
  assert.doesNotMatch(canCancel, /phase === "review"|phase === "applying"|phase === "finishing"/u);
});

test("generation releases the OMD mutex when the proposal becomes reviewable", () => {
  const generate = extractMember(controllerSource, "private async generate(");
  const reviewAt = generate.indexOf("active.state = reviewState(");
  const releaseAt = generate.indexOf("this.setBusy(false);", reviewAt);
  assert.ok(reviewAt >= 0 && releaseAt > reviewAt);
});

test("Apply suggestions does not finish review", () => {
  const apply = extractMember(controllerSource, "private async apply(");
  assert.match(apply, /markReviewed: false/u);
  assert.match(apply, /selectedSummary: payload\.selection\.includeSummary \? payload\.selection\.summaryDraft : undefined/u);
  assert.match(apply, /The note remains in Inbox\./u);
  assert.doesNotMatch(apply, /refreshInboxStatus\([^,]+, "reviewed"\)/u);
});

test("Done reviewing changes only review status and rejects a replacement note", async () => {
  const path = "Inbox/example.md";
  const original = "---\nomd_home_status: inbox\nsource_url: https://example.test/article\n---\nAuthor text.\n";
  const host = await createOrdinaryReviewHost({ [path]: original }, { allowReviewWrites: true });
  try {
    const controller = host.newController();
    await controller.review(host.files.get(path)!);
    assert.equal(await host.read(path), original, "opening review must not write");
    assert.deepEqual(host.writes, []);
    await host.view.callbacks!.onDoneReviewing();
    assert.equal(controller.phase, "reviewed");
    assert.equal(await host.read(path), original.replace("omd_home_status: inbox", "omd_home_status: reviewed"));
    assert.deepEqual(host.writes, [path]);
    assert.deepEqual(host.forbiddenCalls, [], "Done must not invoke frontmatter serialization, AI or Capture");

    const reopened = host.newController();
    await reopened.review(host.files.get(path)!);
    const beforeReplacement = await host.read(path);
    host.files.set(path, host.newFile(path));
    await host.view.callbacks!.onDoneReviewing();
    assert.equal(reopened.phase, "unavailable");
    assert.equal(await host.read(path), beforeReplacement);
    assert.deepEqual(host.writes, [path], "a replacement file must not inherit the review decision");
  } finally {
    await host.cleanup();
  }
});

test("Done reviewing needs no AI or confirmation when personal thoughts are clean", async () => {
  const idle = emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434");
  assert.equal(idle.hasAppliedSuggestions, false);
  for (const thoughts of [{ draft: "", saved: "" }, { draft: " \n\t", saved: "" }, { draft: "My saved judgment", saved: "My saved judgment" }]) {
    const rendered = renderActions(idle, undefined, { ...thoughts, editable: true });
    const save = rendered.buttons.find((button) => button.label === "Save my thoughts")!;
    assert.equal(save.disabled, true);
    await rendered.buttons.find((button) => button.label === "Done reviewing")!.action();
    assert.equal(rendered.done, 1);
    assert.equal(rendered.confirmations, 0);
    assert.equal(rendered.generates, 0);
    assert.equal(rendered.saves, 0);
  }
});

test("reopening review restores the saved note status without writing or using AI", async () => {
  for (const [status, expected] of [["reviewed", "reviewed"], ["inbox", "inbox"], ["unknown", null]] as const) {
    const path = "Inbox/reopened.md";
    const original = `---\nomd_home_status: ${status}\n---\nAuthor paragraph.\n`;
    const host = await createOrdinaryReviewHost({ [path]: original });
    try {
      await host.newController().review(host.files.get(path)!);
      assert.equal(host.view.state?.reviewStatus, expected);
      assert.equal(host.view.state?.phase, "idle", "saved status must not replace the review workflow phase");
      await host.assertReadOnly();
    } finally { await host.cleanup(); }
  }
});

test("the production controller saves thoughts, applies a proposal, finishes and reopens safely", async () => {
  const path = "Inbox/accepted-ai.md";
  const original = "---\nomd_home_status: inbox\n---\nOriginal source bytes.\n";
  const host = await createOrdinaryReviewHost({ [path]: original }, { allowReviewWrites: true, allowThoughtWrites: true });
  try {
    const controller = host.newController();
    await controller.review(host.files.get(path)!);
    await host.view.callbacks!.onSaveThoughts("My personal judgment");
    assert.equal(controller.phase, "idle");
    await host.stageProposal(controller, path, "Accepted AI summary.");
    await host.view.callbacks!.onApply({
      state: host.view.state!, selectedSuggestions: [],
      selection: { selectedIds: {}, includeSummary: true, summaryDraft: "Accepted AI summary.", summarySource: "Accepted AI summary.", manualTags: ["verified"] },
    });
    assert.equal(controller.phase, "applied", host.view.state?.statusText);
    assert.equal(host.view.state?.hasAppliedSuggestions, true);
    await host.view.callbacks!.onDoneReviewing();
    assert.equal(controller.phase, "reviewed", host.view.state?.statusText);
    const written = await host.read(path);
    assert.ok(written.includes("Original source bytes."));
    assert.ok(written.includes("My personal judgment"));
    assert.ok(written.indexOf("Accepted AI summary.") < written.indexOf("<!-- omd:personal-thoughts:start -->"));
    host.files.set(path, host.newFile(path));
    const reopened = host.newController();
    await reopened.review(host.files.get(path)!);
    assert.equal(reopened.phase, "idle", host.view.state?.statusText);
    assert.equal(host.view.state?.reviewStatus, "reviewed");
    assert.deepEqual(host.forbiddenCalls, [], "the protected Apply uses one ordinary note write, not an opaque frontmatter write or AI process");
  } finally { await host.cleanup(); }
});

test("BOM and CRLF survive the production read, Save, Apply, Done and reopened receipt", async () => {
  for (const [bom, newline] of [["\uFEFF", "\r\n"], ["\uFEFF", "\n"], ["", "\r\n"]]) {
    const path = "Inbox/byte-preservation.md";
    const body = `Original source bytes.${newline}Second source line.${newline}`;
    const original = `${bom}---${newline}omd_home_status: inbox${newline}---${newline}${body}`;
    const host = await createOrdinaryReviewHost({ [path]: original }, { allowReviewWrites: true, allowThoughtWrites: true });
    try {
      const controller = host.newController();
      await controller.review(host.files.get(path)!);
      assert.equal(host.view.state?.reviewStatus, "inbox", "BOM is omitted only from the parser input, never the snapshot");
      await host.view.callbacks!.onSaveThoughts("My first line\nMy second line");
      assert.equal(controller.phase, "idle", host.view.state?.statusText);
      const saved = await host.read(path);
      assert.ok(saved.startsWith(original), "the initial source must remain byte-for-byte identical");
      const personal = saved.slice(saved.indexOf("<!-- omd:personal-thoughts:start -->"));
      await host.stageProposal(controller, path, "Accepted summary.");
      await host.view.callbacks!.onApply({ state: host.view.state!, selectedSuggestions: [], selection: { selectedIds: {}, includeSummary: true, summaryDraft: "Accepted summary.", summarySource: "Accepted summary.", manualTags: ["verified"] } });
      assert.equal(controller.phase, "applied", host.view.state?.statusText);
      await host.view.callbacks!.onDoneReviewing();
      assert.equal(controller.phase, "reviewed", host.view.state?.statusText);
      const written = await host.read(path);
      assert.ok(written.includes(body), "Apply and Done must keep the exact source body bytes");
      assert.ok(written.endsWith(personal), "Apply and Done must keep the exact personal block bytes");
      assert.equal(written.startsWith("\uFEFF"), Boolean(bom));
      if (newline === "\r\n") assert.doesNotMatch(written, /(?<!\r)\n/u);
      host.files.set(path, host.newFile(path));
      const reopened = host.newController();
      await reopened.review(host.files.get(path)!);
      assert.equal(reopened.phase, "idle", host.view.state?.statusText);
      assert.equal(host.view.state?.reviewStatus, "reviewed");
    } finally { await host.cleanup(); }
  }
});

test("BOM or newline-only external changes still fail the full snapshot comparison", async () => {
  for (const change of [(text: string) => text.replace(/^\uFEFF/u, ""), (text: string) => text.replace(/\r\n/gu, "\n")]) {
    const path = "Inbox/external-byte-change.md";
    const original = "\uFEFF---\r\nomd_home_status: inbox\r\n---\r\nOriginal source.\r\n";
    const host = await createOrdinaryReviewHost({ [path]: original }, { allowReviewWrites: true, allowThoughtWrites: true });
    try {
      const controller = host.newController();
      await controller.review(host.files.get(path)!);
      const external = change(original);
      await host.write(path, external);
      await host.view.callbacks!.onSaveThoughts("My retained draft");
      assert.equal(controller.phase, "error");
      assert.match(host.view.state?.statusText ?? "", /note changed/u);
      assert.equal(await host.read(path), external);
      assert.ok(!(await host.read(path)).includes("<!-- omd:personal-thoughts:start -->"));
    } finally { await host.cleanup(); }
  }
});

test("renaming an opened note cannot transfer its Apply receipt to a same-content replacement", async () => {
  const path = "Inbox/original.md";
  const original = "---\nomd_home_status: inbox\n---\nOriginal source bytes.\n";
  const host = await createOrdinaryReviewHost({ [path]: original }, { allowReviewWrites: true, allowThoughtWrites: true });
  try {
    const controller = host.newController();
    await controller.review(host.files.get(path)!);
    await host.view.callbacks!.onSaveThoughts("My judgment");
    const saved = await host.read(path);
    await host.stageProposal(controller, path, "Selected AI summary.");
    await host.rename(path, "Inbox/renamed.md");
    await host.write(path, saved);
    host.files.set(path, host.newFile(path));
    const writesBefore = host.writes.length;
    await host.view.callbacks!.onApply({ state: host.view.state!, selectedSuggestions: [], selection: { selectedIds: {}, includeSummary: true, summaryDraft: "Selected AI summary.", summarySource: "Selected AI summary." } });
    assert.equal(await host.read(path), saved, "replacement A must not inherit the receipt of renamed B");
    assert.equal(await host.read("Inbox/renamed.md"), saved);
    assert.equal(host.writes.length, writesBefore);
    assert.notEqual(controller.phase, "applied");
  } finally { await host.cleanup(); }
});

test("saving after an ownership-ledger error clears the stale failure state", async () => {
  const path = "Inbox/recovered.md";
  const original = "---\nomd_home_status: inbox\n---\nOriginal source.\n";
  const host = await createOrdinaryReviewHost({ [path]: original }, { allowReviewWrites: true, allowThoughtWrites: true });
  try {
    const controller = host.newController();
    await controller.review(host.files.get(path)!);
    await mkdir(host.ledger);
    await host.view.callbacks!.onSaveThoughts("My preserved draft");
    assert.equal(controller.phase, "error");
    assert.equal(await host.read(path), original);
    await rm(host.ledger, { recursive: true });
    await host.view.callbacks!.onSaveThoughts("My preserved draft");
    assert.equal(controller.phase, "idle", host.view.state?.statusText);
    assert.ok((await host.read(path)).includes("My preserved draft"));
  } finally { await host.cleanup(); }
});

test("an already reviewed note offers Close review rather than Keep in Inbox", () => {
  const state = { ...emptyReviewState("Inbox/reopened.md", "", ""), reviewStatus: "reviewed" as const };
  const rendered = renderActions(state);
  assert.ok(rendered.buttons.some((button) => button.label === "Close review"));
  assert.ok(!rendered.buttons.some((button) => button.label === "Keep in Inbox"));
  assert.ok(rendered.buttons.some((button) => button.label === "Generate suggestions"));
});

test("Done reviewing retains unsaved personal thoughts until Keep editing or Save", async () => {
  const idle = emptyReviewState("Inbox/example.md", "", "");
  for (const thoughts of [{ draft: "My unsaved judgment", saved: "" }, { draft: "", saved: "My saved judgment" }]) {
    const rendered = renderActions(idle, undefined, { ...thoughts, editable: true });
    await rendered.buttons.find((button) => button.label === "Done reviewing")!.action();
    assert.equal(rendered.done, 0);
    assert.equal(rendered.confirmations, 1);
    assert.deepEqual(rendered.buttons.map((button) => button.label), ["Keep editing", "Save my thoughts"]);
    await rendered.buttons[0].action();
    assert.equal(rendered.done, 0);
    assert.equal(rendered.draft(), thoughts.draft);
    await rendered.buttons.find((button) => button.label === "Done reviewing")!.action();
    await rendered.buttons.find((button) => button.label === "Save my thoughts")!.action();
    assert.equal(rendered.saves, 1);
    assert.equal(rendered.savedDraft, thoughts.draft);
    assert.equal(rendered.done, 0, "saving thoughts and finishing review remain separate actions");
  }
});

test("closing the pane clears transient review state without marking the note reviewed", () => {
  const closed = extractMember(controllerSource, "private viewClosed(");
  assert.match(closed, /this\.active = null/u);
  assert.match(closed, /abortController\?\.abort\(\)/u);
  assert.doesNotMatch(closed, /refreshInboxStatus|reviewed/u);
  assert.doesNotMatch(reviewViewSource, /getState\(|setState\(/u, "review data must not be persisted as workspace view state");
});

test("review actions keep Apply suggestions separate from Done reviewing", async () => {
  const idle = renderActions(emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434"));
  assert.deepEqual(idle.buttons.map((button) => button.label), ["Keep in Inbox", "Generate suggestions", "Done reviewing"]);
  await idle.buttons[2].action();
  assert.equal(idle.done, 1);
  assert.equal(idle.confirmations, 0);
  assert.equal(idle.generates, 0);

  const review = renderActions({
    ...emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434"),
    phase: "review",
    existingTags: [{ id: "tag-1", kind: "existing-tag", label: "#writing", selected: true }],
  }, {
    selectedIds: { "tag-1": true },
    includeSummary: false,
    summaryDraft: "",
    summarySource: "",
  });
  assert.deepEqual(review.buttons.map((button) => button.label), ["Keep in Inbox", "Apply suggestions", "Done reviewing"]);
  await review.buttons[1].action();
  assert.equal(review.applies, 1);
  assert.equal(review.done, 0);
  await review.buttons[2].action();
  assert.equal(review.done, 1);
  assert.equal(review.applies, 1);
});

test("an edited summary can be applied by itself and stays opt-in", async () => {
  assert.match(reviewViewSource, /text: "Add summary to note"/u);
  assert.match(reviewViewSource, /includeSummary: false/u);
  assert.match(reviewViewSource, /cls: "omd-enrichment-summary-editor"/u);
  assert.match(reviewViewSource, /text: "Copy summary"/u);
  const state = {
    ...emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434"),
    phase: "review" as const,
    summary: "Model summary",
  };
  const rendered = renderActions(state, {
    selectedIds: {},
    includeSummary: true,
    summaryDraft: "Edited summary",
    summarySource: "Model summary",
  });
  assert.equal(rendered.buttons[1]?.label, "Apply suggestions");
  assert.equal(rendered.buttons[1]?.disabled, false);
  await rendered.buttons[1]?.action();
  assert.equal(rendered.applies, 1);
});

test("review keeps source-language output by default and offers an explicit English translation", () => {
  assert.match(reviewViewSource, /TRANSLATE_TO_ENGLISH_LABEL = \["Translate to", "English"\]\.join\(" "\)/u);
  assert.match(reviewViewSource, /text: "Show original"/u);
  assert.match(reviewViewSource, /onTranslateSummary/u);
  assert.match(controllerSource, /translateSummaryToEnglish/u);
  assert.match(mainSource, /translateLocalTextToEnglish/u);
  assert.match(stylesSource, /\.omd-enrichment-summary-translation-status/u);
  assert.match(reviewViewSource, /textarea\.readOnly = !editable \|\| this\.translationPending/u);
  assert.match(reviewViewSource, /this\.selection\.summaryDraft !== source/u);
});

test("review supports explicit user-authored tags alongside model suggestions", () => {
  assert.match(reviewViewSource, /text: "Add your own tags"/u);
  assert.match(reviewViewSource, /placeholder: "project\/research"/u);
  assert.match(reviewViewSource, /aria-label": "Remove tag/u);
  assert.match(controllerSource, /payload\.selection\.manualTags/u);
});

test("invalid edited summaries expose their error state to assistive technology", () => {
  assert.match(reviewViewSource, /syncSummaryError\(summaryError, textarea\)/u);
  assert.match(reviewViewSource, /textarea\?\.setAttribute\("aria-invalid", String\(Boolean\(message\)\)\)/u);
});

test("cancel, error, conflict and applied states remain explicitly finishable", () => {
  for (const phase of ["cancelled", "error", "conflict", "applied"] as const) {
    const rendered = renderActions({
      ...emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434"),
      phase,
    });
    assert.deepEqual(rendered.buttons.map((button) => button.label), ["Keep in Inbox", "Generate again", "Done reviewing"]);
  }
});

test("an apply error with a retained proposal keeps Copy summary and Open note recovery", async () => {
  const state = {
    ...emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434"),
    phase: "error" as const,
    summary: "Summary that could not be written.",
  };
  const rendered = renderActions(state);
  assert.deepEqual(rendered.buttons.map((button) => button.label), ["Keep in Inbox", "Open note", "Generate again", "Done reviewing"]);
  await rendered.buttons[1]?.action();
  assert.deepEqual(rendered.openedPaths, ["Inbox/example.md"]);
  assert.match(reviewViewSource, /if \(showsProposal\(this\.state\)\) this\.renderProposal\(scroll\)/u);
  assert.match(reviewViewSource, /Nothing was written\. Copy the summary or open the note, then generate again\./u);
});

test("a failure after accepted suggestions does not deny the earlier successful write", () => {
  const compiled = ts.transpileModule(extractMember(reviewViewSource, "function footerNote("), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const footer = new Function("showsProposal", `${compiled}; return footerNote;`)(() => true) as (state: EnrichmentReviewState) => string;
  const text = footer({ ...emptyReviewState("Inbox/source.md", "", ""), phase: "error", hasAppliedSuggestions: true, summary: "Saved earlier" });
  assert.match(text, /saved/iu);
  assert.doesNotMatch(text, /nothing was written|no proposal changes/iu);
});

test("a retained proposal without summary does not offer a misleading copy instruction", () => {
  assert.match(
    reviewViewSource,
    /state\.summary\.trim\(\)[\s\S]*Nothing was written\. Copy the summary[\s\S]*Nothing was written\. Review the proposal/u,
  );
});

test("candidate evidence failures can disable regeneration without removing Done reviewing", () => {
  const known = mapOmdErrorKind("invalid_request", undefined, "private terminal text", {
    field: "candidate.evidence", reason: "incompatible_text",
  });
  const state = {
    ...emptyReviewState("Inbox/example.md", "local-model", "http://localhost:11434"),
    ...describeEnrichmentFailure(known, "generation"),
  };
  const rendered = renderActions(state);
  assert.deepEqual(rendered.buttons.map((button) => button.label), ["Keep in Inbox", "Done reviewing"]);
});

test("unknown catalog tag omissions have concise user-facing copy", () => {
  assert.match(reviewViewSource, /case "unknown_tag_reference_omitted"[\s\S]*did not match the current vault catalog were skipped/u);
});

test("generation uses a namespaced non-overlapping progress indicator", () => {
  assert.match(reviewViewSource, /omd-enrichment-status-badge--loading/u);
  assert.match(reviewViewSource, /omd-enrichment-loading-indicator/u);
  assert.doesNotMatch(reviewViewSource, /[" ]is-loading[" ]/u);
  assert.doesNotMatch(stylesSource, /\.omd-enrichment-status-badge\.is-loading/u);
  assert.match(stylesSource, /\.omd-enrichment-status-badge--loading\s*\{[^}]*grid-template-columns:\s*13px minmax\(0, 1fr\)[^}]*gap:\s*6px/su);
  assert.match(stylesSource, /\.omd-enrichment-loading-indicator\s*\{[^}]*align-self:\s*start[^}]*margin-block-start:\s*1px/su);
  assert.match(stylesSource, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.omd-enrichment-loading-indicator\s*\{[^}]*animation:\s*none/su);
});

function renderActions(
  state: EnrichmentReviewState,
  selection: EnrichmentSelection | undefined = undefined,
  thoughts = { draft: "", saved: "", editable: false },
): {
  buttons: Array<{ label: string; action: () => void | Promise<void>; disabled: boolean }>;
  generates: number;
  cancels: number;
  applies: number;
  done: number;
  confirmations: number;
  openedPaths: string[];
  saves: number;
  savedDraft: string | null;
  draft: () => string;
} {
  const resolvedSelection = selection ?? {
    selectedIds: {},
    includeSummary: false,
    summaryDraft: "",
    summarySource: "",
  };
  const source = ts.createSourceFile("review-view.ts", reviewViewSource, ts.ScriptTarget.Latest, true);
  const members = source.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : []);
  const actualMethods = ["renderActions", "thoughtsDirty", "thoughtsEditable"].map((name) => {
    const member = members.find((node) => node.name?.getText(source) === name);
    assert.ok(member, `The production review view must define ${name}`);
    return member.getText(source);
  }).join("\n");
  const showsProposal = extractMember(reviewViewSource, "function showsProposal(");
  const compiled = ts.transpileModule(`${showsProposal}\nclass Harness { ${actualMethods} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const harness = new Function("canApplyEnrichment", "selectedSuggestions", `${compiled}\nreturn new Harness();`)(
    canApplyEnrichment, selectedSuggestions,
  ) as { renderActions: (parent: unknown) => void; thoughtsDraft: string };
  const result = {
    buttons: [] as Array<{ label: string; action: () => void | Promise<void>; disabled: boolean }>,
    generates: 0,
    cancels: 0,
    applies: 0,
    done: 0,
    confirmations: 0,
    openedPaths: [] as string[],
    saves: 0,
    savedDraft: null as string | null,
    draft: () => harness.thoughtsDraft,
  };
  Object.assign(harness, {
    state,
    selection: resolvedSelection,
    confirmFinishWithDraft: false,
    thoughtsDraft: thoughts.draft,
    thoughtsSaved: thoughts.saved,
    callbacks: {
      onGenerate() { result.generates += 1; },
      onCancelGeneration() { result.cancels += 1; },
      onApply() { result.applies += 1; },
      onDoneReviewing() { result.done += 1; },
      onOpenPath(path: string) { result.openedPaths.push(path); },
      ...(thoughts.editable ? { onSaveThoughts(draft: string) { result.saves += 1; result.savedDraft = draft; } } : {}),
    },
    closeReview() {},
    render() {
      result.confirmations += 1;
      result.buttons.length = 0;
      harness.renderActions({});
    },
    button(_parent: unknown, label: string, _primary: boolean, action: () => void | Promise<void>) {
      const button = { label, action, disabled: false, setAttribute() {} };
      result.buttons.push(button);
      return button;
    },
  });
  harness.renderActions({});
  return result;
}

function extractMember(source: string, signature: string): string {
  const start = source.indexOf(signature);
  if (start < 0) throw new Error(`Missing ${signature}`);
  const bodyStart = source.indexOf("{", start);
  let depth = 0;
  for (let index = bodyStart; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") depth -= 1;
    if (depth === 0) return source.slice(start, index + 1);
  }
  throw new Error(`Unclosed ${signature}`);
}
