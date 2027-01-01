import type { App, EventRef, WorkspaceLeaf } from "obsidian";

export interface NativeSearchRecoveryOptions {
  readonly isUnloaded?: () => boolean;
  readonly onError?: () => void;
  readonly debounceMs?: number;
  readonly inputQuietMs?: number;
  readonly now?: () => number;
  readonly schedule?: (callback: () => void, delay: number) => () => void;
}

interface ObservedDocument {
  lastInputAt: number;
  composing: boolean;
  readonly removeListeners: () => void;
}

/**
 * Reapply public view state after rename/delete batches to recover stale native
 * Search results. This neither reads Search internals nor rebuilds its index.
 * The input quiet period mitigates pending-input races; the public API does not
 * provide a native input-commit or cancellation guarantee.
 */
export class NativeSearchRecovery {
  private readonly app: App;
  private readonly options: NativeSearchRecoveryOptions;
  private readonly vaultEvents: EventRef[];
  private readonly workspaceEvents: EventRef[];
  private readonly documents = new Map<Document, ObservedDocument>();
  private readonly closedDocuments = new WeakSet<Document>();
  private readonly pending = new Set<WorkspaceLeaf>();
  private readonly inFlight = new Set<WorkspaceLeaf>();
  private readonly debounceMs: number;
  private readonly inputQuietMs: number;
  private readonly now: () => number;
  private readonly scheduleTask: (callback: () => void, delay: number) => () => void;
  private cancelTimer: (() => void) | null = null;
  private disposed = false;

  constructor(app: App, options: NativeSearchRecoveryOptions = {}) {
    this.app = app;
    this.options = options;
    this.debounceMs = options.debounceMs ?? 200;
    this.inputQuietMs = options.inputQuietMs ?? 500;
    this.now = options.now ?? Date.now;
    this.scheduleTask = options.schedule ?? ((callback, delay) => {
      const timer = window.setTimeout(callback, delay);
      return () => window.clearTimeout(timer);
    });
    this.vaultEvents = [
      app.vault.on("rename", () => this.requestRecovery()),
      app.vault.on("delete", () => this.requestRecovery()),
    ];
    this.workspaceEvents = [
      app.workspace.on("layout-change", () => this.layoutChanged()),
      app.workspace.on("window-open", () => this.layoutChanged()),
      app.workspace.on("window-close", (_workspaceWindow, window) => this.documentClosed(window.document)),
    ];
    this.syncDocuments();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelTimer?.();
    this.cancelTimer = null;
    for (const event of this.vaultEvents) this.app.vault.offref(event);
    for (const event of this.workspaceEvents) this.app.workspace.offref(event);
    for (const observed of this.documents.values()) observed.removeListeners();
    this.documents.clear();
    this.pending.clear();
    this.inFlight.clear();
  }

  private stopped(): boolean {
    return this.disposed || !!this.options.isUnloaded?.();
  }

  private searchLeaves(): WorkspaceLeaf[] {
    return this.app.workspace.getLeavesOfType("search").filter((leaf) => !leaf.isDeferred
      && leaf.view.getViewType() === "search"
      && !this.closedDocuments.has(leaf.view.containerEl.ownerDocument)
      && !leaf.view.containerEl.ownerDocument.defaultView?.closed);
  }

  private syncDocuments(): void {
    if (this.stopped()) return;
    const leaves = this.searchLeaves();
    const current = new Set(leaves.map((leaf) => leaf.view.containerEl.ownerDocument));
    for (const [document, observed] of this.documents) {
      if (current.has(document)) continue;
      observed.removeListeners();
      this.documents.delete(document);
    }
    for (const document of current) {
      if (!this.documents.has(document)) this.observeDocument(document);
    }
    for (const leaf of this.pending) {
      if (!leaves.includes(leaf)) this.pending.delete(leaf);
    }
  }

  private observeDocument(document: Document): void {
    const activity = () => {
      observed.lastInputAt = this.now();
      if (this.pending.size) this.arm(this.inputQuietMs);
    };
    const compositionStart = () => { observed.composing = true; activity(); };
    const compositionEnd = () => { observed.composing = false; activity(); };
    const focusOut = () => { if (observed.composing) compositionEnd(); };
    const window = document.defaultView;
    const observed: ObservedDocument = {
      lastInputAt: Number.NEGATIVE_INFINITY,
      composing: false,
      removeListeners() {
        document.removeEventListener("input", activity, true);
        document.removeEventListener("keydown", activity, true);
        document.removeEventListener("compositionstart", compositionStart, true);
        document.removeEventListener("compositionend", compositionEnd, true);
        document.removeEventListener("focusout", focusOut, true);
        window?.removeEventListener("blur", compositionEnd);
      },
    };
    document.addEventListener("input", activity, true);
    document.addEventListener("keydown", activity, true);
    document.addEventListener("compositionstart", compositionStart, true);
    document.addEventListener("compositionend", compositionEnd, true);
    document.addEventListener("focusout", focusOut, true);
    window?.addEventListener("blur", compositionEnd);
    this.documents.set(document, observed);
  }

  private documentClosed(document: Document): void {
    this.closedDocuments.add(document);
    this.documents.get(document)?.removeListeners();
    this.documents.delete(document);
    for (const leaf of this.pending) {
      if (leaf.view.containerEl.ownerDocument === document) this.pending.delete(leaf);
    }
    if (!this.stopped() && this.pending.size) this.arm(this.debounceMs);
  }

  private layoutChanged(): void {
    this.syncDocuments();
    if (!this.stopped() && this.pending.size && !this.cancelTimer) this.arm(this.debounceMs);
  }

  private requestRecovery(): void {
    if (this.stopped()) return;
    this.syncDocuments();
    for (const leaf of this.searchLeaves()) this.pending.add(leaf);
    if (this.pending.size) this.arm(this.debounceMs);
  }

  private arm(delay: number): void {
    if (this.stopped()) return;
    this.cancelTimer?.();
    this.cancelTimer = this.scheduleTask(() => {
      this.cancelTimer = null;
      this.recover();
    }, Math.max(0, delay));
  }

  private recover(): void {
    if (this.stopped()) return;
    this.syncDocuments();
    if (!this.pending.size || [...this.documents.values()].some((document) => document.composing)) return;
    const quietWait = Math.max(0, ...[...this.documents.values()]
      .map((document) => document.lastInputAt + this.inputQuietMs - this.now()));
    if (quietWait > 0) { this.arm(quietWait); return; }

    let errorReported = false;
    const reportError = () => {
      if (errorReported || this.stopped()) return;
      errorReported = true;
      try { this.options.onError?.(); }
      catch { /* Host diagnostics must not leave a rejected recovery promise. */ }
    };
    for (const leaf of [...this.pending]) {
      if (this.inFlight.has(leaf)) continue;
      this.pending.delete(leaf);
      if (!this.searchLeaves().includes(leaf)) continue;
      this.inFlight.add(leaf);
      try {
        // Keep the opaque state local to this synchronous application. Never
        // queue a query captured before input, navigation or another mutation.
        const state = leaf.getViewState();
        if (this.stopped() || state.type !== "search" || !this.searchLeaves().includes(leaf)) {
          this.inFlight.delete(leaf);
          continue;
        }
        void leaf.setViewState({ ...state, active: false }).catch(reportError).finally(() => {
          this.inFlight.delete(leaf);
          if (!this.stopped() && this.pending.size) this.arm(this.debounceMs);
        });
      } catch {
        this.inFlight.delete(leaf);
        reportError();
      }
    }
  }
}
