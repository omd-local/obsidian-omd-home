import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import type { SpawnOptions, SpawnResult } from "../src/omd-bridge.ts";

const root = "/Library/Developer/CommandLineTools";
const brew = "/opt/homebrew/bin/brew";
const result = (stdout = "", code = 0, stderr = ""): SpawnResult => ({ stdout, code, stderr });

class Element {
  children: Element[] = [];
  buttons: Button[] = [];
  tag = "";
  open = false;
  listeners = new Map<string, () => void>();
  text = "";
  href = "";
  attr: Record<string, string> = {};
  createEl(tag: string, options = {}): Element {
    const element = Object.assign(new Element(), { tag }, options);
    this.children.push(element);
    return element;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  empty(): void { this.children = []; this.buttons = []; }
  setText(text: string): void { this.text = text; }
  addEventListener(name: string, callback: () => void): void { this.listeners.set(name, callback); }
  all(): Element[] { return [this, ...this.children.flatMap((element) => element.all())]; }
  button(label: string): Button {
    const button = this.all().flatMap((element) => element.buttons).find((item) => item.text === label);
    assert.ok(button, `Missing ${label}`);
    return button;
  }
}
class Button {
  constructor(container?: Element) { container?.buttons.push(this); }
  text = "";
  disabled = false;
  action: () => unknown = () => {};
  setButtonText(text: string): this { this.text = text; return this; }
  setDisabled(value: boolean): this { this.disabled = value; return this; }
  setCta(): this { return this; }
  removeCta(): this { return this; }
  onClick(action: () => unknown): this { this.action = action; return this; }
}

type Scenario = "ready" | "missing" | "receipt-only" | "compiler-failed" | "sdk-missing" | "unselected" | "xcode-loader" | "outdated" | "update-available" | "brew-unrecognized" | "unknown" | "healthy-xcode";

function harness(initial: Scenario = "ready") {
  let scenario = initial;
  const calls: { command: string; args: string[]; options: SpawnOptions }[] = [];
  const copied: string[] = [];
  const run = async (command: string, args: string[], options: SpawnOptions): Promise<SpawnResult> => {
    calls.push({ command, args, options });
    if (scenario === "unknown") throw new Error("probe unavailable");
    if (command === "/bin/test") {
      const absent = args[0] === "-x" ? ["missing", "receipt-only"].includes(scenario) : ["missing", "receipt-only", "sdk-missing"].includes(scenario);
      return result("", absent ? 1 : 0);
    }
    if (command === "/usr/sbin/pkgutil") return result("version: 26.6.0.0.1781586589\n", scenario === "missing" ? 1 : 0);
    if (command === "/usr/bin/xcode-select") return result(scenario === "unselected" ? "" : ["xcode-loader", "healthy-xcode"].includes(scenario) ? "/Applications/Xcode.app/Contents/Developer\n" : root + "\n", scenario === "unselected" ? 1 : 0);
    if (command === `${root}/usr/bin/clang`) return scenario === "compiler-failed" ? result("", 1, "loader error") : result("Apple clang version 21.0.0 (clang-2100)\n");
    assert.equal(command, brew);
    if (args[0] === "config") {
      if (scenario === "xcode-loader") return result("CLT: 26.6\nClang: N/A\n", 0, "Symbol not found: _XPCTypeBool\nlibxcodebuildLoader.dylib CoreDevice\n");
      if (scenario === "brew-unrecognized") return result("CLT: N/A\nClang: N/A\n");
      return result("CLT: 26.6.0.0.1781586589\nClang: 21.0.0\nHOMEBREW_GITHUB_API_TOKEN: private-test-token\n");
    }
    assert.deepEqual(args, ["doctor", "check_clt_minimum_version", "check_clt_up_to_date", "check_if_xcode_needs_clt_installed"]);
    if (scenario === "outdated") return result("", 1, "Your Command Line Tools are too outdated.\nYou should download the Command Line Tools for Xcode 27.0.\n");
    if (scenario === "update-available") return result("", 1, "A newer Command Line Tools release is available.\n");
    return result("Your system is ready to brew.\n");
  };
  const source = ts.createSourceFile("modal.ts", readFileSync("src/omd-setup-modal.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find(ts.isClassDeclaration);
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration.getText(source).replace("export class", "class"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const modal = new Function("Modal", "Notice", "Setting", "findHomebrew", "spawnProcess", "process", "navigator", "OMD_INSTALL_GUIDE_URL", "ButtonComponent",
    compiled + "\nreturn new OmdSetupModal(arguments[9]);")(
    class { contentEl = new Element(); modalEl = { addClass() {} }; setTitle() {} }, class {},
    class {
      private readonly container: Element;
      constructor(container: Element) { this.container = container; }
      setName(): this { return this; }
      addButton(callback: (button: Button) => void): this {
        const button = new Button(); this.container.buttons.push(button); callback(button); return this;
      }
    },
    async () => brew, run, { platform: "darwin" }, { clipboard: { writeText: async (value: string) => { copied.push(value); } } }, "", Button,
    { app: {}, enrichmentCapability: { message: "Engine is missing." }, checkEnrichmentCapability: async () => false },
  );
  return { modal, calls, copied, content: modal.contentEl as Element, scenario: (value: Scenario) => { scenario = value; } };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 60; i += 1) await Promise.resolve();
}

async function openHomebrewOptions(h: ReturnType<typeof harness>, wait = true): Promise<void> {
  const alternatives = h.content.all().find((element) => element.tag === "details"
    && element.children.some((child) => child.tag === "summary" && child.text === "Other install options"));
  assert.ok(alternatives, "Homebrew diagnostics require explicitly choosing the alternative install route");
  alternatives.open = true;
  alternatives.listeners.get("toggle")?.();
  if (wait) await settle();
}

test("receipt-only CLT installation shows a repair before allowing the OMD install command", async () => {
  const h = harness("receipt-only");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  assert.ok(h.content.all().some((element) => element.text === "Repair Command Line Tools"));
  assert.ok(h.content.all().some((element) => element.text.includes("installation record, but the CLT compiler is missing")));
  assert.ok(h.content.all().some((element) => element.href === "https://developer.apple.com/download/all/?q=Command%20Line%20Tools"));
  assert.equal(h.content.button("Copy install command").disabled, true);
  assert.equal(h.calls.some((call) => call.command === brew), false, "do not run brew's clang shim when CLT is missing");
});

test("fresh CLT setup copies the install request without running it and explains the system dialog", async () => {
  const h = harness("missing");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  await h.content.button("Copy repair command").action();
  assert.deepEqual(h.copied, ["xcode-select --install"]);
  assert.ok(h.content.all().some((element) => element.text.includes("wait for Done")));
  assert.equal(h.calls.some((call) => call.args.includes("--install")), false);
});

test("working CLT can replace the selected Xcode toolchain with the reported CoreDevice loading error", async () => {
  const h = harness("xcode-loader");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  assert.ok(h.content.all().some((element) => element.text === "Select Command Line Tools"));
  await h.content.button("Copy repair command").action();
  assert.deepEqual(h.copied, ["sudo xcode-select --switch /Library/Developer/CommandLineTools"]);
  assert.equal(h.calls.some((call) => call.command === "sudo" || call.args.includes("--switch")), false);
  h.scenario("ready");
  await h.content.button("Check tools again").action();
  assert.equal(h.content.button("Copy install command").disabled, false);
  assert.ok(h.content.all().some((element) => element.text === "Command Line Tools ready"));
});

test("compiler, SDK, developer selection, Homebrew recognition, and old CLT have distinct outcomes", async () => {
  for (const [scenario, expected] of [
    ["compiler-failed", "incomplete"], ["sdk-missing", "incomplete"], ["unselected", "selection"],
    ["brew-unrecognized", "incomplete"], ["outdated", "outdated"], ["unknown", "unknown"],
  ] as const) {
    const h = harness(scenario);
    const check = await h.modal.inspectDeveloperTools(brew);
    assert.equal(check.state, expected, scenario);
    if (scenario === "outdated") assert.match(check.message, /Command Line Tools for Xcode 27\.0/u);
  }
});

test("a working Xcode selection and an optional CLT update do not create unnecessary setup blockers", async () => {
  for (const scenario of ["ready", "healthy-xcode", "update-available"] as const) {
    const h = harness(scenario);
    assert.equal((await h.modal.inspectDeveloperTools(brew)).state, "ready", scenario);
  }
});

test("diagnostics copy only focused tool results and all automatic probes are bounded and read-only", async () => {
  const h = harness();
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  await h.content.button("Copy diagnostics").action();
  assert.ok(h.copied[0]?.includes("CLT: 26.6.0.0.1781586589"));
  assert.equal(h.copied[0]?.includes("private-test-token"), false);
  assert.equal(h.copied[0]?.includes("HOMEBREW_GITHUB_API_TOKEN"), false);
  for (const { command, args, options } of h.calls) {
    assert.ok(["/bin/test", "/usr/sbin/pkgutil", "/usr/bin/xcode-select", `${root}/usr/bin/clang`, brew].includes(command));
    assert.equal(options.shell, false);
    assert.ok(options.timeoutMs && options.timeoutMs <= 8_000);
    assert.ok(options.maxStdoutChars && options.maxStdoutChars <= 16_384);
    assert.equal(args.includes("--install") || args.includes("--switch") || args.includes("-license"), false);
  }
});

test("closing the setup window aborts the tools check and prevents stale results", async () => {
  const h = harness();
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h, false);
  for (let i = 0; i < 10 && !h.calls.length; i += 1) await Promise.resolve();
  assert.ok(h.calls.length > 0, "the tools check started before closing");
  h.modal.onClose();
  await settle();
  assert.ok(h.calls.every((call) => call.options.signal?.aborted));
  assert.equal(h.content.all().some((element) => element.text === "Command Line Tools ready"), false);
});
