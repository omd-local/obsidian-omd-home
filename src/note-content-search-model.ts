import type { TFile } from "obsidian";

export interface BodySearchVault {
  getMarkdownFiles(): TFile[];
  getFileByPath(path: string): TFile | null;
  cachedRead(file: TFile): Promise<string>;
}

/** A bounded, original-Markdown literal location, never a normalized snippet. */
export interface BodySearchLocator {
  readonly start: number;
  readonly end: number;
  readonly quote: string;
  readonly mtime: number;
  readonly size: number;
}

export interface BodySearchHit {
  readonly file: TFile;
  readonly path: string;
  readonly snippet: string;
  readonly locator?: BodySearchLocator;
}

export interface BodySearchState {
  readonly kind: "idle" | "indexing" | "updating" | "ready" | "incomplete" | "error";
  readonly query: string;
  readonly results: readonly BodySearchHit[];
  readonly failedFiles: number;
  readonly totalFiles: number;
}

interface SnapshotFile {
  readonly file: TFile;
  readonly path: string;
  readonly mtime: number;
  readonly size: number;
}

const WORK_SLICE_MS = 8;
const FILES_PER_SLICE = 32;

/** Only an opening, terminated YAML block is metadata. Markdown headings remain body text. */
export function noteBody(markdown: string): string {
  const opening = /^\uFEFF?---[\t ]*\r?\n/u.exec(markdown);
  if (!opening) return markdown;
  const rest = markdown.slice(opening[0].length);
  const closing = /^(?:---|\.\.\.)[\t ]*(?:\r?\n|$)/mu.exec(rest);
  return closing ? rest.slice(closing.index + closing[0].length) : markdown;
}

function searchable(file: TFile): boolean {
  return !file.path.split("/").some((part) => part.startsWith("."));
}

function snapshot(vault: BodySearchVault): SnapshotFile[] {
  return vault.getMarkdownFiles().filter(searchable).map((file) => ({
    file, path: file.path, mtime: file.stat.mtime, size: file.stat.size,
  }));
}

function unchanged(vault: BodySearchVault, entry: SnapshotFile): boolean {
  return vault.getFileByPath(entry.path) === entry.file
    && entry.file.path === entry.path
    && entry.file.stat.mtime === entry.mtime
    && entry.file.stat.size === entry.size;
}

function excerpt(body: string, offset: number, length: number): string {
  const start = Math.max(0, offset - 70);
  const end = Math.min(body.length, offset + Math.min(length, 160) + 100);
  return `${start ? "…" : ""}${body.slice(start, end).replace(/\s+/gu, " ")}${end < body.length ? "…" : ""}`;
}

const MAX_LOCATOR_QUOTE = 1024;

/** Revalidate the original range against a fresh read; ambiguous quotes open notes only. */
export function bodySearchLocatorMatches(markdown: string, locator: BodySearchLocator, file: TFile): boolean {
  if (!(file.stat.mtime === locator.mtime && file.stat.size === locator.size
    && Number.isInteger(locator.start) && Number.isInteger(locator.end)
    && locator.start >= 0 && locator.end <= markdown.length
    && locator.quote.length > 0 && locator.quote.length <= MAX_LOCATOR_QUOTE
    && locator.end - locator.start === locator.quote.length
    && markdown.slice(locator.start, locator.end) === locator.quote)) return false;
  // Validate uniqueness only for the clicked note, using the same case folding
  // as search. Folded offsets may differ from original Markdown offsets.
  const folded = markdown.toLowerCase();
  const needle = locator.quote.toLowerCase();
  const first = folded.indexOf(needle);
  const foldedStart = markdown.slice(0, locator.start).toLowerCase().length;
  const foldedEnd = markdown.slice(0, locator.end).toLowerCase().length;
  return first >= 0 && first === foldedStart && foldedEnd - foldedStart === needle.length
    && folded.lastIndexOf(needle) === first;
}

function originalLocator(markdown: string, body: string, foldedBody: string, offset: number, needle: string, entry: SnapshotFile): BodySearchLocator | undefined {
  // The body adapter may remove a prefix, but must never transform the retained
  // text. Unicode case folding can expand UTF-16 offsets; decline that mapping.
  if ((body !== markdown && !markdown.endsWith(body)) || foldedBody.length !== body.length
    || needle.length > MAX_LOCATOR_QUOTE) return undefined;
  const start = markdown.length - body.length + offset;
  const quote = markdown.slice(start, start + needle.length);
  if (quote.toLowerCase() !== needle) return undefined;
  // Keep only a bounded candidate here. Whole-note uniqueness is checked after
  // a click against a fresh read, rather than rescanning every matching note.
  return { start, end: start + quote.length, quote, mtime: entry.mtime, size: entry.size };
}

/**
 * An on-demand, in-memory snapshot search. It never claims to rebuild Obsidian's
 * native index. Counts and rows are published together only after the entire
 * current snapshot has been verified. Text buffers are discarded after a scan.
 */
export class BodySearchController {
  private readonly vault: BodySearchVault;
  private readonly publish: (state: BodySearchState) => void;
  private readonly debounceMs: number;
  private readonly yieldControl: () => Promise<void>;
  private readonly now: () => number;
  private readonly bodyText: (markdown: string) => string;
  private readonly scheduleTask: (callback: () => void, delay: number) => () => void;
  private generation = 0;
  private query = "";
  private disposed = false;
  private running = false;
  private requested = false;
  private cancelTimer: (() => void) | null = null;
  private current: BodySearchState | null = null;

  constructor(
    vault: BodySearchVault,
    publish: (state: BodySearchState) => void,
    options: {
      schedule: (callback: () => void, delay: number) => () => void;
      yieldControl: () => Promise<void>;
      debounceMs?: number;
      bodyText?: (markdown: string) => string;
      now?: () => number;
    },
  ) {
    this.vault = vault;
    this.publish = publish;
    this.debounceMs = options.debounceMs ?? 100;
    this.yieldControl = options.yieldControl;
    this.now = options.now ?? Date.now;
    this.bodyText = options.bodyText ?? noteBody;
    this.scheduleTask = options.schedule;
  }

  isCurrent(state: BodySearchState): boolean {
    return !this.disposed && this.current === state;
  }

  setQuery(value: string): void {
    if (this.disposed) return;
    const query = value.trim();
    if (this.current && query === this.query) return;
    this.query = query;
    this.request("indexing");
  }

  invalidate(): void {
    if (this.disposed || !this.query) return;
    this.request("updating");
  }

  retry(): void {
    if (this.disposed || !this.query) return;
    this.request("indexing");
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.generation += 1;
    this.requested = false;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.current = null;
  }

  private emit(state: BodySearchState): void {
    if (this.disposed) return;
    this.current = state;
    this.publish(state);
  }

  private request(kind: "indexing" | "updating"): void {
    this.generation += 1;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.requested = Boolean(this.query);
    this.emit({ kind: this.query ? kind : "idle", query: this.query, results: [], failedFiles: 0, totalFiles: 0 });
    if (this.requested) this.schedule(this.debounceMs);
  }

  private schedule(delay: number): void {
    this.cancelTimer = this.scheduleTask(() => {
      this.cancelTimer = null;
      void this.scan();
    }, delay);
  }

  private async scan(): Promise<void> {
    if (this.disposed || !this.requested || this.running) return;
    this.running = true;
    this.requested = false;
    const generation = this.generation;
    const query = this.query;
    const current = () => !this.disposed && this.generation === generation;
    try {
      const files = snapshot(this.vault);
      const matches: BodySearchHit[] = [];
      let failedFiles = 0;
      let next = 0;
      let invalid = false;
      let sliceStarted = this.now();
      let processed = 0;
      let yielding: Promise<void> | null = null;
      const yieldIfNeeded = () => {
        processed += 1;
        if (!yielding && (processed >= FILES_PER_SLICE || this.now() - sliceStarted >= WORK_SLICE_MS)) {
          // All four workers share this pause; a hot cache must neither create
          // one timer per file nor run without giving the UI a turn.
          yielding = this.yieldControl().then(() => {
            processed = 0;
            sliceStarted = this.now();
            yielding = null;
          });
        }
        return yielding;
      };
      const needle = query.toLowerCase();
      const worker = async () => {
        while (current() && !invalid && next < files.length) {
          const entry = files[next++];
          try {
            const markdown = await this.vault.cachedRead(entry.file);
            if (!current()) return;
            if (!unchanged(this.vault, entry)) { invalid = true; return; }
            const body = this.bodyText(markdown);
            const foldedBody = body.toLowerCase();
            const offset = foldedBody.indexOf(needle);
            if (offset >= 0) matches.push({
              file: entry.file, path: entry.path, snippet: excerpt(body, offset, query.length),
              locator: originalLocator(markdown, body, foldedBody, offset, needle, entry),
            });
          } catch {
            if (!current()) return;
            failedFiles += 1;
          }
          const pause = yieldIfNeeded();
          if (pause) await pause;
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
      if (!current()) return;
      const after = snapshot(this.vault);
      const originalPaths = new Map(files.map((entry) => [entry.file, entry.path]));
      const sameMembership = after.length === files.length
        && files.every((entry) => unchanged(this.vault, entry))
        && after.every((entry) => originalPaths.get(entry.file) === entry.path);
      if (invalid || !sameMembership) { this.request("updating"); return; }
      matches.sort((a, b) => a.path.localeCompare(b.path));
      this.emit({ kind: failedFiles ? "incomplete" : "ready", query, results: matches, failedFiles, totalFiles: files.length });
    } catch {
      if (current()) this.emit({ kind: "error", query, results: [], failedFiles: 0, totalFiles: 0 });
    } finally {
      this.running = false;
      if (!this.disposed && this.requested && this.cancelTimer === null) this.schedule(0);
    }
  }
}
