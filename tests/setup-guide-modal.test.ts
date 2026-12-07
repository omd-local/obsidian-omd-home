import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { FIRST_USE_GUIDE_PATH, FIRST_USE_GUIDE_TEXT } from "../src/onboarding.ts";

function harness(reject = false) {
  const source = ts.createSourceFile("guide.ts", readFileSync("src/setup-guide-modal.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find(ts.isClassDeclaration)!;
  const compiled = ts.transpileModule(declaration.getText(source).replace("export class", "class"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const text: string[] = [];
  let rendered = "";
  let unloads = 0;
  const element = { empty() { text.length = 0; }, createDiv() { return this; }, createEl(_tag: string, options: { text: string }) { text.push(options.text); } };
  const modal = new Function("Modal", "Component", "MarkdownRenderer", "FIRST_USE_GUIDE_PATH", "FIRST_USE_GUIDE_TEXT",
    `${compiled}\nreturn new SetupGuideModal({});`)(
    class { app = {}; contentEl = element; modalEl = { addClass() {} }; setTitle(title: string) { text.push(title); } },
    class { load() {} unload() { unloads += 1; } },
    { async render(_app: unknown, markdown: string, _el: unknown, path: string) {
      assert.equal(path, FIRST_USE_GUIDE_PATH);
      rendered = markdown;
      if (reject) throw new Error("render unavailable");
    } }, FIRST_USE_GUIDE_PATH, FIRST_USE_GUIDE_TEXT,
  );
  return { modal, text, rendered: () => rendered, unloads: () => unloads };
}

test("the current guide renders from the template without writing a welcome note", () => {
  const h = harness();
  h.modal.onOpen();
  assert.equal(h.rendered(), FIRST_USE_GUIDE_TEXT);
  assert.doesNotMatch(h.rendered(), /^# /mu);
  h.modal.onClose();
  assert.equal(h.unloads(), 1);
});

test("a render failure provides installation help, and closing prevents late feedback", async () => {
  const h = harness(true);
  h.modal.onOpen();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(h.text.includes("Open installation guide"));
  const closed = harness(true);
  closed.modal.onOpen();
  closed.modal.onClose();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(closed.text, []);
});
