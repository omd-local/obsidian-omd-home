import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { transformSync } from "esbuild";

const adapterSource = readFileSync(resolve("src/enrichment/obsidian-adapter.ts"), "utf8");

test("owned body writes rebind a refreshed inode and TFile before frontmatter", async () => {
  const harness = createAdapterHarness();
  const services = harness.createServices();
  const original = await services.resolveMarkdown("Inbox/target.md");
  assert.ok(original);

  const rebound = await services.process(original, (current) => `${current}\nManaged links\n`);

  assert.notEqual(rebound, original);
  assert.equal(await services.validate(original), false);
  assert.equal(await services.validate(rebound), true);
  assert.equal(await services.read(rebound), "# Target\n\nManaged links\n");
  await services.processFrontMatter(rebound, (frontmatter) => {
    frontmatter.omd_home_status = "reviewed";
  });
  assert.deepEqual(harness.frontmatter, { omd_home_status: "reviewed" });
  assert.equal(harness.processCalls, 1);
});

test("an external identity change before Apply remains a conflict", async () => {
  const harness = createAdapterHarness();
  const services = harness.createServices();
  const bound = await services.resolveMarkdown("Inbox/target.md");
  assert.ok(bound);
  harness.replaceIdentity();

  await assert.rejects(
    () => services.process(bound, (current) => `${current}\nShould not write\n`),
    (error: unknown) => error instanceof Error
      && "code" in error
      && (error as { code?: unknown }).code === "note_conflict",
  );
  assert.equal(harness.content, "# Target\n");
  assert.equal(harness.processCalls, 0);
});

test("prepared frontmatter uses parsed offsets while preserving body, BOM and line endings", () => {
  const harness = createAdapterHarness();
  for (const newline of ["\n", "\r\n"]) for (const bom of ["", "\uFEFF"]) for (const closer of ["---", "..."]) {
    const body = `# Author${newline}Unchanged source.${newline}${newline}<!-- omd:personal-thoughts:start -->${newline}Personal bytes.${newline}`;
    const original = `${bom}---${newline}omd_home_status: reviewed${newline}source_url: https://example.test/a${newline}${closer}${newline}${body}`;
    const prepared = harness.prepareFrontMatter(original, (properties) => { properties.tags = ["verified"]; });
    assert.ok(prepared.startsWith(bom + "---" + newline));
    assert.ok(prepared.endsWith(body), "formatting may never serialize note body or personal bytes");
    assert.ok(prepared.includes("omd_home_status: reviewed" + newline));
    assert.ok(prepared.includes("tags: [verified]" + newline));
    assert.equal(prepared.includes("\uFEFF"), Boolean(bom));
    if (newline === "\r\n") assert.doesNotMatch(prepared, /(?<!\r)\n/u);
  }
  assert.equal(harness.processCalls, 0, "preparation must perform no vault write");
});

test("prepared frontmatter supports absent or empty mappings and rejects scalar or array documents", () => {
  const harness = createAdapterHarness();
  for (const original of ["# Source\n", "\uFEFF# Source\n", "---\n\n---\n# Source\n", "---\n---\n# Source\n"]) {
    const prepared = harness.prepareFrontMatter(original, (properties) => { properties.tags = ["verified"]; });
    assert.ok(prepared.endsWith("# Source\n"));
    assert.ok(prepared.includes("tags: [verified]\n"));
  }
  for (const document of ["scalar", "[array]"]) {
    assert.throws(() => harness.prepareFrontMatter(`---\n${document}\n---\n# Source\n`, () => assert.fail("unsafe document must not be updated")), /not a property mapping/u);
  }
});

type FileRef = object;

interface AdapterServices {
  resolveMarkdown(path: string): Promise<FileRef | null>;
  validate(file: FileRef): Promise<boolean>;
  read(file: FileRef): Promise<string>;
  process(file: FileRef, update: (current: string) => string): Promise<FileRef>;
  processFrontMatter(file: FileRef, update: (frontmatter: Record<string, unknown>) => void): Promise<void>;
}

function createAdapterHarness(): {
  createServices(): AdapterServices;
  prepareFrontMatter(content: string, update: (properties: Record<string, unknown>) => void): string;
  replaceIdentity(): void;
  readonly content: string;
  readonly frontmatter: Record<string, unknown>;
  readonly processCalls: number;
} {
  class FakeFileSystemAdapter {
    getBasePath(): string { return "/vault"; }
  }
  class FakeTFile {
    readonly path: string;
    readonly basename: string;

    constructor(path: string, basename: string) {
      this.path = path;
      this.basename = basename;
    }
  }
  class FakeOmdEnrichmentError extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  }

  let inode = 41;
  let currentFile = new FakeTFile("Inbox/target.md", "target");
  let content = "# Target\n";
  let frontmatter: Record<string, unknown> = {};
  let processCalls = 0;
  const replaceIdentity = (): void => {
    inode += 1;
    currentFile = new FakeTFile("Inbox/target.md", "target");
  };

  const app = {
    vault: {
      adapter: new FakeFileSystemAdapter(),
      getFileByPath(path: string) {
        return path === currentFile.path ? currentFile : null;
      },
      async read(file: InstanceType<typeof FakeTFile>) {
        assert.equal(file, currentFile);
        return content;
      },
      async process(file: InstanceType<typeof FakeTFile>, update: (current: string) => string) {
        assert.equal(file, currentFile);
        processCalls += 1;
        content = update(content);
        replaceIdentity();
      },
    },
    fileManager: {
      async processFrontMatter(
        file: InstanceType<typeof FakeTFile>,
        update: (value: Record<string, unknown>) => void,
      ) {
        assert.equal(file, currentFile);
        const next = structuredClone(frontmatter);
        update(next);
        frontmatter = next;
      },
      generateMarkdownLink() {
        return "[[Target]]";
      },
    },
  };

  const compiled = transformSync(adapterSource, {
    loader: "ts",
    format: "cjs",
    target: "es2022",
  }).code;
  const module = { exports: {} as Record<string, unknown> };
  const localRequire = (specifier: string): unknown => {
    if (specifier === "obsidian") return {
      FileSystemAdapter: FakeFileSystemAdapter, TFile: FakeTFile,
      getFrontMatterInfo(content: string) {
        const match = /^\uFEFF?---\r?\n([\s\S]*?)(?:\r?\n)?(?:---|\.\.\.)(?:\r?\n|$)/u.exec(content);
        return { exists: Boolean(match), frontmatter: match?.[1] ?? "", contentStart: match?.[0].length ?? 0 };
      },
      parseYaml(frontmatter: string): unknown {
        if (!frontmatter.trim()) return null;
        if (frontmatter.trim() === "scalar") return "scalar";
        if (frontmatter.trim() === "[array]") return ["array"];
        return Object.fromEntries(frontmatter.split(/\r?\n/u).filter(Boolean).map((line) => {
          const colon = line.indexOf(":"); return [line.slice(0, colon), line.slice(colon + 1).trim()];
        }));
      },
      stringifyYaml(properties: Record<string, unknown>) {
        return Object.entries(properties).map(([key, value]) => `${key}: ${Array.isArray(value) ? `[${value.join(", ")}]` : String(value)}`).join("\n") + "\n";
      },
    };
    if (specifier === "./errors.ts") return { OmdEnrichmentError: FakeOmdEnrichmentError };
    if (specifier === "./path-safety.ts") {
      return {
        normalizeRelativeMarkdownPath(path: string) {
          return path === "Inbox/target.md" ? path : null;
        },
        async inspectVaultRelativeMarkdownPath(vaultRoot: string, path: string) {
          return {
            ok: true,
            normalizedPath: path,
            absolutePath: `${vaultRoot}/${path}`,
            device: 7,
            inode,
            reason: null,
          };
        },
      };
    }
    throw new Error(`Unexpected adapter dependency: ${specifier}`);
  };
  new Function("require", "module", "exports", compiled)(localRequire, module, module.exports);
  const exports = module.exports as {
    createObsidianApplyServices(app: unknown, vaultRoot: string): AdapterServices;
    prepareObsidianFrontMatter(content: string, update: (properties: Record<string, unknown>) => void): string;
  };

  return {
    createServices: () => exports.createObsidianApplyServices(app, "/vault"),
    prepareFrontMatter: exports.prepareObsidianFrontMatter,
    replaceIdentity,
    get content() { return content; },
    get frontmatter() { return frontmatter; },
    get processCalls() { return processCalls; },
  };
}
