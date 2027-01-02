import { getFrontMatterInfo, Modal, TFolder, type App, type EventRef, type TAbstractFile, type TFile } from "obsidian";
import { BodySearchController, type BodySearchLocator, type BodySearchState } from "./note-content-search-model.ts";

export interface NoteContentSearchActions {
  readonly openNote: (file: TFile, path: string, isCurrent: () => boolean, locator?: BodySearchLocator) => Promise<boolean>;
  readonly closed?: () => void;
}

const SHOWN_NOTES = 50;

export class NoteContentSearchModal extends Modal {
  private readonly initialQuery: string;
  private readonly actions: NoteContentSearchActions;
  private controller?: BodySearchController;
  private statusEl?: HTMLElement;
  private rowsEl?: HTMLElement;
  private retryButton?: HTMLButtonElement;
  private readonly vaultEvents: EventRef[] = [];
  private closed = false;
  private openIntent: object | null = null;

  constructor(app: App, query: string, actions: NoteContentSearchActions) {
    super(app);
    this.initialQuery = query;
    this.actions = actions;
  }

  onOpen(): void {
    this.modalEl.addClass("omd-note-content-search-modal");
    this.titleEl.setText("Search note contents");
    this.contentEl.createEl("p", {
      cls: "omd-note-content-search-help",
      text: "Local, case-insensitive text search in Markdown note bodies. File names, paths and YAML properties are excluded. Enter literal text; search operators are not supported. No AI or network is used.",
    });
    const input = this.contentEl.createEl("input", {
      type: "search",
      cls: "omd-note-content-search-input",
      attr: { "aria-label": "Text in note bodies", placeholder: "Text in note bodies", spellcheck: "false" },
    });
    input.value = this.initialQuery;
    this.statusEl = this.contentEl.createDiv({
      cls: "omd-note-content-search-status",
      attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
    });
    this.retryButton = this.contentEl.createEl("button", { text: "Search again", type: "button" });
    this.retryButton.hidden = true;
    this.rowsEl = this.contentEl.createDiv({ cls: "omd-note-content-search-results" });
    this.controller = new BodySearchController(this.app.vault, (state) => this.renderState(state, input), {
      schedule(callback, delay) {
        const timer = window.setTimeout(callback, delay);
        return () => window.clearTimeout(timer);
      },
      yieldControl: () => new Promise((resolve) => window.setTimeout(resolve, 0)),
      bodyText(markdown) {
        const text = markdown.replace(/^\uFEFF/u, "");
        const info = getFrontMatterInfo(text);
        return info.exists ? text.slice(info.contentStart) : text;
      },
    });
    input.addEventListener("input", () => this.controller?.setQuery(input.value));
    this.retryButton.addEventListener("click", () => this.controller?.retry());
    const invalidate = (file: TAbstractFile, oldPath?: string) => {
      if (file instanceof TFolder || /\.md$/iu.test(file.path) || (oldPath !== undefined && /\.md$/iu.test(oldPath))) {
        this.controller?.invalidate();
      }
    };
    this.vaultEvents.push(
      this.app.vault.on("create", invalidate),
      this.app.vault.on("modify", invalidate),
      this.app.vault.on("rename", invalidate),
      this.app.vault.on("delete", invalidate),
    );
    this.controller.setQuery(input.value);
    input.focus();
    input.select();
  }

  onClose(): void {
    if (this.closed) return;
    this.closed = true;
    this.openIntent = null;
    this.controller?.dispose();
    for (const event of this.vaultEvents) this.app.vault.offref(event);
    this.vaultEvents.length = 0;
    this.contentEl.empty();
    this.actions.closed?.();
  }

  private renderState(state: BodySearchState, input: HTMLInputElement): void {
    if (this.closed || !this.statusEl || !this.rowsEl || !this.retryButton) return;
    this.rowsEl.empty();
    const hideRetry = state.kind !== "error" && state.kind !== "incomplete";
    if (hideRetry && this.retryButton.ownerDocument.activeElement === this.retryButton
      && input.isConnected && !this.modalEl.hidden && !input.closest("[hidden]")) input.focus();
    this.retryButton.hidden = hideRetry;
    if (state.kind === "idle") this.statusEl.setText("Enter text to search note bodies.");
    else if (state.kind === "indexing") this.statusEl.setText("Searching local note bodies…");
    else if (state.kind === "updating") this.statusEl.setText("Notes changed. Updating local results…");
    else if (state.kind === "error") this.statusEl.setText("Note search could not finish. Search again to retry.");
    else {
      const total = state.results.length;
      const shown = Math.min(total, SHOWN_NOTES);
      if (state.kind === "incomplete") {
        this.statusEl.setText(`Incomplete search: ${state.failedFiles} note${state.failedFiles === 1 ? "" : "s"} could not be read. Showing ${shown} of ${total} verified matches; more may exist.`);
      } else if (!total) {
        this.statusEl.setText(`No notes contain this text in their bodies. Searched ${state.totalFiles} Markdown note${state.totalFiles === 1 ? "" : "s"}.`);
      } else {
        this.statusEl.setText(`Showing ${shown} of ${total} matching note${total === 1 ? "" : "s"}. Searched ${state.totalFiles} Markdown note${state.totalFiles === 1 ? "" : "s"}.`);
      }
      for (const hit of state.results.slice(0, SHOWN_NOTES)) {
        const row = this.rowsEl.createDiv({ cls: "omd-note-content-search-row" });
        const button = row.createEl("button", {
          cls: "omd-note-content-search-open", text: hit.path, type: "button", attr: { dir: "auto" },
        });
        row.createEl("p", { cls: "omd-note-content-search-snippet", text: hit.snippet, attr: { dir: "auto" } });
        let openIntent: object | null = null;
        const isCurrent = () => {
          if (this.openIntent !== openIntent || !this.controller?.isCurrent(state) || !button.isConnected || this.modalEl.hidden || button.closest("[hidden]")) return false;
          const file = this.app.vault.getFileByPath(hit.path);
          return this.controller.isCurrent(state) && file === hit.file && hit.file.path === hit.path;
        };
        button.addEventListener("click", () => {
          if (!this.controller?.isCurrent(state) || button.disabled || !button.isConnected || this.modalEl.hidden || button.closest("[hidden]")) return;
          if (this.app.vault.getFileByPath(hit.path) !== hit.file || hit.file.path !== hit.path) {
            this.controller.invalidate(); return;
          }
          if (!this.controller.isCurrent(state) || !button.isConnected || this.modalEl.hidden || button.closest("[hidden]")) return;
          openIntent = {};
          this.openIntent = openIntent;
          button.disabled = true;
          void this.actions.openNote(hit.file, hit.path, isCurrent, hit.locator).then((opened) => {
            if (this.openIntent !== openIntent || !this.controller?.isCurrent(state)) return;
            if (opened) {
              this.shouldRestoreSelection = false;
              this.close();
            } else {
              this.controller.invalidate();
            }
          }).catch(() => {
            if (this.closed || this.openIntent !== openIntent || !this.controller?.isCurrent(state)) return;
            button.disabled = false;
            this.statusEl?.setText("This note could not be opened. Search again and retry.");
            if (this.retryButton) this.retryButton.hidden = false;
          });
        });
      }
    }
  }
}
