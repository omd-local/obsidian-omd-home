import { Notice, setIcon, type App, type EventRef, type TFile } from "obsidian";
import type OmdHomePlugin from "./main";
import { captureRequestFromSettings } from "./capture-request.ts";
import {
  captureSourceFromDataTransfer,
  isPluginRecordingWrapperCommand,
  isLocalImageSource,
  looksCapturable,
  parseCaptureSourceInput,
  registeredCommandRefs,
  socialCaptureProvider,
  recordingQuickActions,
  safeFileName,
} from "./omnibox-utils";

interface ObsidianCommand {
  id: string;
  name: string;
}

interface CommandRegistry {
  commands?: Record<string, ObsidianCommand>;
  executeCommandById(id: string): boolean;
}

interface OmniboxRow {
  title: string;
  detail: string;
  action: () => void;
  currentPath?: () => string | null;
  file?: TFile;
}

interface OmniboxResultRequest {
  generation: number;
  controller: AbortController | null;
  output: HTMLElement;
}

export class Omnibox {
  private readonly app: App;
  private readonly plugin: OmdHomePlugin;
  private readonly onResultVisibilityChange?: (visible: boolean) => void;
  private root?: HTMLElement;
  private input!: HTMLInputElement;
  private resultPanel!: HTMLElement;
  private results!: HTMLElement;
  private actionBar!: HTMLElement;
  private quickActionSignature = "";
  private previewTimer: number | null = null;
  private resultGeneration = 0;
  private resultController: AbortController | null = null;
  private resultOutput: HTMLElement | null = null;
  private disposed = false;
  private readonly vaultEvents: EventRef[] = [];
  private notePreviewQuery: string | null = null;

  constructor(
    app: App,
    plugin: OmdHomePlugin,
    onResultVisibilityChange: ((visible: boolean) => void) | undefined,
  ) {
    this.app = app;
    this.plugin = plugin;
    this.onResultVisibilityChange = onResultVisibilityChange;
  }

  mount(container: HTMLElement): void {
    if (!this.root) this.render();
    if (!this.root) return;
    this.renderQuickActions();
    if (this.root.parentElement === container && container.childElementCount === 1) return;
    container.empty();
    container.appendChild(this.root);
  }

  render(): void {
    if (this.root) return;
    this.root = createDiv({ cls: "omd-omnibox-shell" });
    const form = this.root.createEl("form", { cls: "omd-omnibox" });
    const icon = form.createSpan({ cls: "omd-omnibox-icon" });
    setIcon(icon, "search");
    this.input = form.createEl("input", {
      type: "search",
      cls: "omd-omnibox-input",
      attr: {
        "aria-label": "Search, capture, command, note, event, or AI question",
        placeholder: "Search, capture, command, note, event, or ask OMD",
        autocomplete: "off",
        spellcheck: "false",
      },
    });
    this.actionBar = this.root.createDiv({ cls: "omd-omnibox-actions" });
    this.renderQuickActions();
    this.resultPanel = this.root.createDiv({ cls: "omd-omnibox-result-panel" });
    const resultBar = this.resultPanel.createDiv({ cls: "omd-omnibox-result-bar" });
    resultBar.createSpan({ text: "OMD result" });
    const dismiss = resultBar.createEl("button", {
      cls: "clickable-icon omd-omnibox-dismiss",
      type: "button",
      attr: { "aria-label": "Close OMD result" },
    });
    setIcon(dismiss, "x");
    dismiss.addEventListener("click", () => {
      this.clearResultShell();
      this.input.value = "";
      this.input.focus();
    });
    this.results = this.resultPanel.createDiv({ cls: "omd-omnibox-results" });
    this.setResultsVisible(false);

    this.input.addEventListener("input", () => this.schedulePreview());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.execute();
    });
    this.input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        void this.execute();
        return;
      }
      if (event.key === "Escape") {
        this.clearResultShell();
        this.input.value = "";
      }
    });
    this.bindDropTarget(this.root);
    const refreshPreview = () => this.scheduleVaultPreview();
    this.vaultEvents.push(
      this.app.vault.on("create", refreshPreview),
      this.app.vault.on("delete", refreshPreview),
      this.app.vault.on("rename", refreshPreview),
      this.app.vault.on("modify", refreshPreview),
    );
  }

  focus(): void { this.input?.focus(); }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.previewTimer !== null) {
      window.clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    for (const event of this.vaultEvents) this.app.vault.offref(event);
    this.vaultEvents.length = 0;
    this.notePreviewQuery = null;
    this.cancelPendingResult();
  }

  private usePrefix(prefix: string): void {
    this.input.value = prefix;
    this.input.focus();
    this.input.setSelectionRange(prefix.length, prefix.length);
    this.schedulePreview();
  }

  private quickAction(
    container: HTMLElement,
    iconName: string,
    label: string,
    action: () => void,
    primary = false,
  ): void {
    const button = container.createEl("button", {
      cls: `omd-quick-action${primary ? " mod-cta" : ""}`,
      type: "button",
    });
    const icon = button.createSpan();
    setIcon(icon, iconName);
    button.createSpan({ text: label });
    button.addEventListener("click", action);
  }

  private renderQuickActions(): void {
    const recording = recordingQuickActions(registeredCommandRefs(this.commands).filter(
      (command) => !isPluginRecordingWrapperCommand(command.id, this.plugin.manifest.id),
    ));
    const signature = recording.map((action) => action.id).join("|");
    if (this.actionBar.childElementCount && signature === this.quickActionSignature) return;
    this.quickActionSignature = signature;
    this.actionBar.empty();
    this.quickAction(this.actionBar, "link", "Capture URL or file", () => this.plugin.openCaptureModal());
    this.quickAction(this.actionBar, "calendar-plus", "New event", () => void this.plugin.createCalendarEvent());
    this.quickAction(this.actionBar, "terminal-square", "Commands", () => this.usePrefix(">"));
    this.quickAction(this.actionBar, "sparkles", "Ask vault", () => this.usePrefix("@"));
    if (!recording.length) {
      this.quickAction(this.actionBar, "mic", "Recording", () => this.plugin.toggleRecording());
    }
    for (const action of recording) {
      this.quickAction(this.actionBar, action.icon, action.label, () => {
        if (action.label === "Start recording") this.plugin.startRecording();
        else if (action.label === "Stop recording") this.plugin.stopRecording();
        else this.plugin.toggleRecording();
        this.renderQuickActions();
      });
    }
  }

  private get commands(): CommandRegistry {
    return (this.app as App & { commands: CommandRegistry }).commands;
  }

  private schedulePreview(): void {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    this.clearResultShell();
    this.previewTimer = window.setTimeout(() => {
      this.previewTimer = null;
      void this.preview();
    }, 80);
  }

  private scheduleVaultPreview(): void {
    const query = this.notePreviewQuery;
    if (this.disposed || query === null || this.resultPanel.hidden || this.input.value.trim() !== query) return;
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    // Remove stale paths immediately; event bursts share the ordinary preview delay.
    this.results.empty();
    this.previewTimer = window.setTimeout(() => {
      this.previewTimer = null;
      if (this.disposed || this.notePreviewQuery !== query || this.input.value.trim() !== query) return;
      void this.preview();
    }, 80);
  }

  private async preview(): Promise<void> {
    const query = this.input.value.trim();
    if (!query || query.startsWith("+") || query.startsWith("@") || looksCapturable(query)) {
      this.setResultsVisible(false);
      return;
    }
    if (query.startsWith(">")) {
      const needle = query.slice(1).trim().toLowerCase();
      const commands = registeredCommandRefs(this.commands).filter((command) => command.name.toLowerCase().includes(needle)).slice(0, 7);
      this.showRows(commands.map((command) => ({
        title: command.name,
        detail: command.id,
        action: () => {
          if (!this.commands.executeCommandById(command.id)) new Notice("This command is unavailable in the current view.");
        },
      })), "No matching commands", commands.length
        ? "Press Enter to run the first matching command."
        : "Try another command name after >.");
      return;
    }
    const matches = this.searchVault(query);
    const files = matches.slice(0, 7);
    this.notePreviewQuery = query;
    this.showRows(files.map((file) => {
      const path = file.path;
      const currentPath = () => !this.disposed && this.input.value.trim() === query
        && file.path === path && this.app.vault.getFileByPath(path) === file ? path : null;
      return {
        title: file.basename,
        detail: path,
        action: () => {
          if (currentPath() === null) return;
          void this.app.workspace.openLinkText(path, "", false);
        },
        currentPath,
        file,
      };
    }), "No matching notes", files.length
      ? "Searches note titles and paths. Choose a note to open it, or press Enter to ask your vault."
      : "Searches note titles and paths. Press Enter to ask your vault.", files.length
        ? files.length < matches.length
          ? `Showing ${files.length} of ${matches.length} title/path matches.`
          : `Showing ${files.length} title/path match${files.length === 1 ? "" : "es"}.`
        : undefined);
    const contentSearch = this.results.createEl("button", {
      cls: "omd-result-row",
      type: "button",
      text: "Search note contents",
      attr: { title: "Search literal text in Markdown bodies locally. No AI is used." },
    });
    this.results.createDiv({ cls: "omd-result-detail", text: "Search Markdown bodies locally. No AI is used." });
    const searchStillCurrent = () => !this.disposed && !this.resultPanel.hidden
      && this.results.contains(contentSearch) && this.notePreviewQuery === query && this.input.value.trim() === query;
    contentSearch.addEventListener("click", () => {
      if (contentSearch.disabled || !searchStillCurrent()) return;
      contentSearch.disabled = true;
      void this.plugin.openNoteContentSearch(query, () => {
        if (contentSearch.disabled || this.disposed || this.resultPanel.hidden || this.input.value.trim() !== query) return;
        if (searchStillCurrent()) contentSearch.focus();
        else this.input.focus();
      }).catch(() => {
        if (searchStillCurrent()) new Notice("Could not open note-content search. Your query is still available; try again.");
      }).finally(() => {
        contentSearch.disabled = false;
      });
    });
  }

  private async execute(): Promise<void> {
    if (this.previewTimer !== null) {
      window.clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    const query = this.input.value.trim();
    if (!query) return;
    this.beginSubmission();
    if (query.startsWith("@")) {
      const request = this.beginResult(true, "omd-omnibox-answer-surface");
      if (!request) return;
      this.setResultsVisible(true);
      try {
        await this.plugin.askOmd(query.slice(1).trim(), request.output, request.controller?.signal);
      } finally {
        this.finishResult(request);
      }
      return;
    }
    if (query.startsWith("+")) {
      await this.createQuickNote(query.slice(1).trim());
      return;
    }
    if (looksCapturable(query)) {
      try {
        // Keep omnibox routing strict even though the lower-level request
        // factory still accepts legacy relative fixture names.
        parseCaptureSourceInput(query);
        const request = captureRequestFromSettings(query, this.plugin.settings);
        if (isLocalImageSource(request.source) || socialCaptureProvider(request.source)) {
          this.plugin.openCaptureModal(request);
          return;
        }
        await this.plugin.captureWithOmd(request);
      } catch (error) {
        new Notice(error instanceof Error ? error.message : "Enter one HTTP(S) URL or an absolute local file path.");
      }
      return;
    }
    if (query.startsWith(">")) {
      const first = registeredCommandRefs(this.commands).find((command) => command.name.toLowerCase().includes(query.slice(1).trim().toLowerCase()));
      if (first) {
        if (!this.commands.executeCommandById(first.id)) new Notice("This command is unavailable in the current view.");
      }
      else new Notice("No matching command");
      return;
    }
    const request = this.beginResult(true, "omd-omnibox-answer-surface");
    if (!request) return;
    this.setResultsVisible(true);
    try {
      await this.plugin.askOmd(query, request.output, request.controller?.signal);
    } finally {
      this.finishResult(request);
    }
  }

  private beginSubmission(): void {
    this.clearResultShell();
  }

  private beginResult(abortable: boolean, className: string): OmniboxResultRequest | null {
    if (this.disposed) return null;
    const controller = abortable ? new AbortController() : null;
    this.resultController = controller;
    const output = this.results.createDiv({ cls: className });
    this.resultOutput = output;
    return {
      generation: this.resultGeneration,
      controller,
      output,
    };
  }

  private finishResult(request: OmniboxResultRequest): void {
    if (request.generation !== this.resultGeneration || request.output !== this.resultOutput) return;
    this.resultController = null;
    this.resultOutput = null;
  }

  private cancelPendingResult(): void {
    this.resultGeneration += 1;
    this.resultController?.abort();
    this.resultController = null;
    this.resultOutput?.remove();
    this.resultOutput = null;
  }

  private clearResultShell(): void {
    this.cancelPendingResult();
    this.results?.empty();
    this.setResultsVisible(false);
  }

  private searchVault(query: string): TFile[] {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.app.vault.getMarkdownFiles()
      .map((file) => ({ file, score: terms.reduce((score, term) => score + (file.path.toLowerCase().includes(term) ? 1 : 0), 0) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || b.file.stat.mtime - a.file.stat.mtime)
      .map(({ file }) => file);
  }

  private async createQuickNote(title: string): Promise<void> {
    const safeTitle = title || `Quick note ${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}`;
    const path = await this.plugin.uniquePath(`Inbox/${safeFileName(safeTitle)}.md`);
    const content = `---\ntype: inbox\ncaptured_at: ${JSON.stringify(new Date().toISOString())}\n---\n\n# ${safeTitle}\n\n`;
    await this.plugin.ensureFolder("Inbox");
    await this.app.vault.create(path, content);
    await this.app.workspace.openLinkText(path, "", false);
    this.input.value = "";
    new Notice("Saved to inbox");
  }

  private showRows(rows: OmniboxRow[], emptyMessage: string, hint: string, statusText?: string): void {
    this.results.empty();
    this.setResultsVisible(true);
    if (!rows.length) {
      this.results.createDiv({
        cls: "omd-omnibox-empty",
        text: emptyMessage,
        attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
      });
    } else if (statusText) {
      this.results.createDiv({
        cls: "omd-omnibox-status",
        text: statusText,
        attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
      });
    }
    for (const row of rows) {
      const parent = row.file
        ? this.results.createDiv({ cls: "omd-result-action-row" })
        : this.results;
      const button = parent.createEl("button", { cls: "omd-result-row", type: "button" });
      button.createSpan({ cls: "omd-result-title", text: row.title });
      button.createSpan({ cls: "omd-result-detail", text: row.detail });
      button.addEventListener("click", () => {
        if (this.disposed || this.resultPanel.hidden || !this.results.contains(button)) return;
        this.setResultsVisible(false);
        row.action();
      });
      if (row.file) this.createPinButton(parent, row.file, row.currentPath);
    }
    this.results.createDiv({ cls: "omd-result-detail omd-omnibox-hint", text: hint });
  }

  private createPinButton(parent: HTMLElement, file: TFile, currentPath?: () => string | null): void {
    const button = parent.createEl("button", { cls: "omd-pin-action", type: "button" });
    const syncState = (pinned: boolean) => {
      const label = pinned ? "Unpin" : "Pin";
      button.empty();
      button.toggleClass("is-active", pinned);
      button.setAttribute("title", `${label} ${file.basename} ${pinned ? "from" : "to"} OMD Home`);
      button.setAttribute("aria-label", `${label} ${file.basename} ${pinned ? "from" : "to"} OMD Home`);
      button.setAttribute("aria-pressed", String(pinned));
      setIcon(button, "pin");
      button.createSpan({ text: label });
    };
    syncState(this.plugin.isNotePinned(file.path));
    let pending = false;
    button.addEventListener("click", () => {
      if (pending) return;
      const path = currentPath?.();
      const isCurrent = () => !this.disposed && !this.resultPanel.hidden
        && this.results.contains(button) && path != null && currentPath?.() === path;
      if (!isCurrent()) return;
      pending = true;
      button.disabled = true;
      void (async () => {
        try {
          const pinned = await this.plugin.toggleNotePinned(path!);
          if (isCurrent()) syncState(pinned);
        } catch {
          if (isCurrent()) {
            syncState(this.plugin.isNotePinned(path!));
            new Notice("OMD Home could not save the pinned note. The current pin state may be temporary.");
          }
        } finally {
          pending = false;
          if (isCurrent()) button.disabled = false;
        }
      })();
    });
  }

  private setResultsVisible(visible: boolean): void {
    if (!this.resultPanel) return;
    if (!visible) this.notePreviewQuery = null;
    this.resultPanel.hidden = !visible;
    this.onResultVisibilityChange?.(visible);
  }

  private bindDropTarget(target: HTMLElement): void {
    const setActive = (active: boolean) => target.toggleClass("is-drop-target", active);
    target.addEventListener("dragenter", (event) => {
      event.preventDefault();
      setActive(true);
    });
    target.addEventListener("dragover", (event) => {
      event.preventDefault();
      setActive(true);
    });
    target.addEventListener("dragleave", (event) => {
      if (event.currentTarget === event.target) setActive(false);
    });
    target.addEventListener("drop", (event) => {
      event.preventDefault();
      setActive(false);
      const source = captureSourceFromDataTransfer(event.dataTransfer);
      if (!source) {
        if (event.dataTransfer?.files.length) {
          new Notice("OMD Home could not read this file's local path. Paste its full path into the capture dialog.");
        }
        return;
      }
      this.plugin.openCaptureModal(source);
    });
  }
}
