import {
  FileSystemAdapter,
  getFrontMatterInfo,
  parseYaml,
  stringifyYaml,
  TFile,
  type App,
} from "obsidian";
import type { ApplyServices } from "./apply.ts";
import { OmdEnrichmentError } from "./errors.ts";
import { inspectVaultRelativeMarkdownPath, normalizeRelativeMarkdownPath } from "./path-safety.ts";

interface BoundMarkdownFile {
  readonly file: TFile;
  readonly path: string;
  readonly absolutePath: string;
  readonly device: number;
  readonly inode: number;
}

export function desktopVaultRoot(app: App): string {
  if (!(app.vault.adapter instanceof FileSystemAdapter)) {
    throw new OmdEnrichmentError("vault_required", "OMD enrichment requires a desktop filesystem vault.");
  }
  return app.vault.adapter.getBasePath();
}

export function createObsidianApplyServices(
  app: App,
  vaultRoot = desktopVaultRoot(app),
): ApplyServices<BoundMarkdownFile> {
  const bind = async (relativePath: string): Promise<BoundMarkdownFile | null> => {
    const normalized = normalizeRelativeMarkdownPath(relativePath);
    if (!normalized) return null;
    const inspection = await inspectVaultRelativeMarkdownPath(vaultRoot, normalized);
    if (
      !inspection.ok
      || !inspection.absolutePath
      || inspection.device === null
      || inspection.inode === null
    ) return null;
    const file = app.vault.getFileByPath(normalized);
    if (!(file instanceof TFile)) return null;
    return {
      file,
      path: normalized,
      absolutePath: inspection.absolutePath,
      device: inspection.device,
      inode: inspection.inode,
    };
  };

  const validate = async (bound: BoundMarkdownFile): Promise<boolean> => {
    const inspection = await inspectVaultRelativeMarkdownPath(vaultRoot, bound.path);
    if (
      !inspection.ok
      || inspection.absolutePath !== bound.absolutePath
      || inspection.device !== bound.device
      || inspection.inode !== bound.inode
    ) return false;
    return app.vault.getFileByPath(bound.path) === bound.file;
  };

  const requireValid = async (bound: BoundMarkdownFile): Promise<TFile> => {
    if (!(await validate(bound))) {
      throw new OmdEnrichmentError("note_conflict", "A note changed after its filesystem path was validated.");
    }
    return bound.file;
  };

  const rebindAfterOwnedWrite = async (bound: BoundMarkdownFile): Promise<BoundMarkdownFile> => {
    const rebound = await bind(bound.path);
    if (
      !rebound
      || rebound.absolutePath !== bound.absolutePath
      || rebound.device !== bound.device
    ) {
      throw new OmdEnrichmentError("note_conflict", "A note changed while OMD Home was finalizing its own write.");
    }
    return rebound;
  };

  return {
    resolveMarkdown: bind,
    validate,
    read: async (bound) => {
      await requireValid(bound);
      // Vault.read strips a leading BOM, but Vault.process compares raw text.
      // Keep the same byte representation for snapshots, hashes and receipts.
      const content = await app.vault.adapter.read(bound.path);
      await requireValid(bound);
      return content;
    },
    process: async (bound, update) => {
      await app.vault.process(await requireValid(bound), update);
      return await rebindAfterOwnedWrite(bound);
    },
    processFrontMatter: async (bound, update) => {
      await app.fileManager.processFrontMatter(await requireValid(bound), (frontmatter) => {
        update(frontmatter as Record<string, unknown>);
      });
    },
    generateMarkdownLink: (bound, sourcePath, display) => app.fileManager.generateMarkdownLink(
      bound.file,
      sourcePath,
      undefined,
      display && display !== bound.file.basename ? display : undefined,
    ),
  };
}

/** Prepare Obsidian's YAML update without a second, unobserved note write. */
export function prepareObsidianFrontMatter(content: string, update: (frontmatter: Record<string, unknown>) => void): string {
  const bom = content.startsWith("\uFEFF") ? "\uFEFF" : "";
  const source = content.slice(bom.length);
  const info = getFrontMatterInfo(source);
  const parsed: unknown = info.exists && info.frontmatter.trim() ? parseYaml(info.frontmatter) : {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The existing frontmatter is not a property mapping. No suggestions were written.");
  const properties = parsed as Record<string, unknown>;
  update(properties);
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const yaml = stringifyYaml(properties).replace(/\r\n|\r|\n/gu, newline);
  return bom + "---" + newline + yaml + (yaml.endsWith(newline) ? "" : newline) + "---" + newline
    + (info.exists ? source.slice(info.contentStart) : source);
}
