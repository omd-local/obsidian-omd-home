import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import ts from "typescript";
import * as errors from "../../src/enrichment/errors.ts";
import * as pathSafety from "../../src/enrichment/path-safety.ts";
import * as personalThoughts from "../../src/enrichment/personal-thoughts.ts";
import { createPersonalThoughtsStore } from "../../src/enrichment/personal-thoughts-store.ts";
import { emptyReviewState, type EnrichmentReviewState } from "../../src/enrichment/workflow.ts";

interface ReviewCallbacks {
  onDoneReviewing(): void | Promise<void>;
}

interface Controller {
  review(file: FixtureFile): Promise<void>;
  phase: EnrichmentReviewState["phase"] | null;
}

class FixtureFile {
  readonly extension = "md";
  readonly path: string;
  constructor(path: string) { this.path = path; }
}

// The controller, personal-thoughts helper, ledger reader and path-safe apply
// adapter are production code. Only the Obsidian host and sidebar are synthetic.
export async function createOrdinaryReviewHost(
  notes: Record<string, string>,
  { allowReviewWrites = false } = {},
) {
  const root = await mkdtemp(join(tmpdir(), "omd-ordinary-review-"));
  const configDir = ".obsidian";
  const pluginId = "omd-home";
  const ledger = join(root, configDir, "plugins", pluginId, "personal-thoughts.json");
  const files = new Map<string, FixtureFile>();
  for (const [path, content] of Object.entries(notes)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
    files.set(path, new FixtureFile(path));
  }
  await mkdir(dirname(ledger), { recursive: true });

  const opened: string[] = [];
  const bound: EnrichmentReviewState[] = [];
  const forbiddenCalls: string[] = [];
  const reads: string[] = [];
  const writes: string[] = [];
  const ledgerReads: string[] = [];
  const forbidden = (name: string) => (): never => {
    forbiddenCalls.push(name);
    throw new Error(`Unexpected review side effect: ${name}`);
  };
  class FileSystemAdapter {
    getBasePath(): string { return root; }
  }
  class Notice {
    constructor(message: string) {
      if (!allowReviewWrites) forbidden(`notice: ${message}`)();
    }
  }
  class ReviewView {
    state: EnrichmentReviewState | null = null;
    callbacks: ReviewCallbacks | null = null;
    bindTarget(state: EnrichmentReviewState, callbacks: ReviewCallbacks): void {
      this.state = state;
      this.callbacks = callbacks;
      bound.push(state);
    }
    updateState(state: EnrichmentReviewState): void { this.state = state; }
  }
  const view = new ReviewView();
  const plugin = {
    manifest: { id: pluginId },
    settings: { localWritingModel: "", ollamaHost: "http://localhost:11434" },
    captureActive: false,
    enrichmentActive: false,
    refreshHomeViews() {},
    clearEnrichmentIssue() {},
    requireReadyOmdExecutable: forbidden("OMD readiness/process"),
    runLocalAiGated: forbidden("local AI"),
    capture: forbidden("Capture"),
    omdEnrichmentRunner: { run: forbidden("suggestion generation"), cancel: forbidden("generation cancellation") },
    app: {
      workspace: {
        async openLinkText(path: string) { opened.push(path); },
        async ensureSideLeaf() { return { view, async loadIfDeferred() {} }; },
      },
      vault: {
        configDir,
        adapter: new FileSystemAdapter(),
        getFileByPath(path: string) { return files.get(path) ?? null; },
        async read(file: FixtureFile) {
          reads.push(file.path);
          return await readFile(join(root, file.path), "utf8");
        },
        async process(file: FixtureFile, update: (content: string) => string) {
          if (!allowReviewWrites) forbidden("vault.process")();
          const next = update(await readFile(join(root, file.path), "utf8"));
          writes.push(file.path);
          await writeFile(join(root, file.path), next);
          return next;
        },
        modify: forbidden("vault.modify"),
        create: forbidden("vault.create"),
      },
      fileManager: { processFrontMatter: forbidden("processFrontMatter") },
    },
  };
  const obsidian = { Notice, TFile: FixtureFile, FileSystemAdapter };
  const apply = loadSource("../../src/enrichment/obsidian-adapter.ts", {
    obsidian,
    "./errors.ts": errors,
    "./path-safety.ts": pathSafety,
  });
  const exported = loadSource("../../src/enrichment/controller.ts", {
    obsidian,
    "./workflow.ts": { emptyReviewState },
    "./review-view.ts": { ENRICHMENT_REVIEW_VIEW_TYPE: "omd-enrichment-review", EnrichmentReviewView: ReviewView },
    "./obsidian-adapter.ts": apply,
    "./personal-thoughts.ts": personalThoughts,
    "./personal-thoughts-store.ts": {
      createPersonalThoughtsStore(vaultRoot: string, config: string, id: string) {
        const store = createPersonalThoughtsStore(vaultRoot, config, id);
        return {
          async read(path: string) { ledgerReads.push(path); return await store.read(path); },
          write: forbidden("ownership ledger.write"),
        };
      },
    },
  });
  const Controller = exported.EnrichmentWorkflowController as new (plugin: unknown) => Controller;
  return {
    root, files, opened, bound, forbiddenCalls, reads, writes, ledgerReads, view, plugin,
    newFile: (path: string) => new FixtureFile(path),
    newController: () => new Controller(plugin),
    read: async (path: string) => await readFile(join(root, path), "utf8"),
    async assertReadOnly() {
      assert.deepEqual(forbiddenCalls, []);
      assert.deepEqual(writes, []);
      for (const [path, original] of Object.entries(notes)) assert.equal(await readFile(join(root, path), "utf8"), original);
      await assert.rejects(access(ledger), { code: "ENOENT" });
    },
    cleanup: async () => await rm(root, { recursive: true, force: true }),
  };

  function loadSource(relative: string, dependencies: Record<string, unknown>): Record<string, unknown> {
    const source = readFileSync(new URL(relative, import.meta.url), "utf8");
    const compiled = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const exported: Record<string, unknown> = {};
    new Function("require", "exports", "fetch", compiled)(
      (name: string) => dependencies[name] ?? new Proxy({}, { get: (_target, key) => forbidden(`${name}:${String(key)}`) }),
      exported,
      forbidden("network fetch"),
    );
    return exported;
  }
}
