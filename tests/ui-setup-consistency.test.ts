import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as capture from "../src/capture-request.ts";
import * as source from "../src/omnibox-utils.ts";

// Exercise the production submission callback across the Obsidian boundary.
// A failed network preflight must leave a durable, retryable draft on screen.
function submissionHarness() {
  const file = ts.createSourceFile("modals.ts", readFileSync("src/modals.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = file.statements.find((node): node is ts.ClassDeclaration => ts.isClassDeclaration(node) && node.name?.text === "CaptureModal")!;
  const submit = declaration.members.find((node) => node.name?.getText(file) === "submit")!;
  const compiled = ts.transpileModule(`class Harness { ${submit.getText(file)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const notices: string[] = [];
  const dependencies = { ...capture, ...source, Notice: class { constructor(message: string) { notices.push(message); } } };
  const modal = new Function(...Object.keys(dependencies), `${compiled}\nreturn new Harness();`)(...Object.values(dependencies)) as Record<string, any>;
  const request = capture.createCaptureRequest({ source: "https://example.com" });
  const attributes = new Map<string, string>();
  const error = { hidden: true, textContent: "", setText(value: string) { this.textContent = value; } };
  let preflightCalls = 0;
  let captures = 0;
  let closes = 0;
  const busy: boolean[] = [];
  Object.assign(modal, {
    ...request, tags: "", submitting: false, sourceError: error,
    sourceInput: { setAttribute: (key: string, value: string) => attributes.set(key, value), focus() {} },
    initialSourceAccess: { douyinCookiesPath: "", xhsCookiesPath: "" },
    douyinCookiesPath: "", xhsCookiesPath: "",
    languageAvailability: { status: "supported" },
    captureButton: { disabled: false, textContent: "Capture", setText(value: string) { this.textContent = value; } },
    validPathOrPrevious: (value: string) => value,
    setPreflightBusy: (value: boolean) => busy.push(value),
    clearSourceError() { error.hidden = true; attributes.delete("aria-invalid"); },
    clearSourceAccessStatus() {},
    close() { closes += 1; },
    async onPreflight() {
      preflightCalls += 1;
      if (preflightCalls === 1) throw new Error("Network unavailable. Try again.");
    },
    async onCapture() { captures += 1; },
  });
  return { modal, error, attributes, busy, notices, captures: () => captures, closes: () => closes };
}

test("URL preflight failure remains visible and an unchanged draft can be retried", async () => {
  const h = submissionHarness();
  await h.modal.submit();
  assert.equal(h.error.hidden, false, "the error must remain in the open dialog after a transient Notice disappears");
  assert.equal(h.error.textContent, "Network unavailable. Try again.");
  assert.equal(h.attributes.has("aria-invalid"), false, "a network error does not make a valid URL invalid");
  assert.equal(h.modal.source, "https://example.com");
  assert.equal(h.modal.captureButton.disabled, false);
  assert.equal(h.modal.captureButton.textContent, "Capture");
  assert.equal(h.closes(), 0);
  assert.equal(h.captures(), 0);

  await h.modal.submit();
  assert.equal(h.error.hidden, true, "retry clears the previous error before the next attempt");
  assert.equal(h.captures(), 1);
  assert.equal(h.closes(), 1);
  assert.deepEqual(h.busy, [true, false, true, false]);
});
