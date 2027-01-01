import { ButtonComponent, ItemView, Notice, WorkspaceLeaf } from "obsidian";
import {
  addManualEnrichmentTag,
  canApplyEnrichment,
  createEnrichmentSelection,
  describeEnrichmentPhase,
  enrichmentSummaryValidation,
  reconcileEnrichmentSelection,
  removeManualEnrichmentTag,
  selectedEnrichmentCount,
  selectedSuggestions,
  stageRailItems,
  toggleEnrichmentSelection,
  updateEnrichmentSummarySelection,
  type EnrichmentReviewState,
  type EnrichmentSelection,
  type EnrichmentSuggestion,
} from "./workflow.ts";

export interface EnrichmentApplyPayload {
  state: EnrichmentReviewState;
  selection: EnrichmentSelection;
  selectedSuggestions: EnrichmentSuggestion[];
}

export interface EnrichmentReviewViewCallbacks {
  onGenerate: () => void | Promise<void>;
  onCancelGeneration: () => void | Promise<void>;
  onTranslateSummary: (summary: string) => Promise<string>;
  onApply: (payload: EnrichmentApplyPayload) => void | Promise<void>;
  onDoneReviewing: () => void | Promise<void>;
  onThoughtsChange?: (draft: string) => void;
  onSaveThoughts?: (draft: string) => void | Promise<void>;
  onClose: () => void;
  onOpenPath?: (path: string) => void | Promise<void>;
  onChangeLocalModel?: () => void;
}

export const ENRICHMENT_REVIEW_VIEW_TYPE = "omd-home-enrichment-review";
const TRANSLATE_TO_ENGLISH_LABEL = ["Translate to", "English"].join(" ");

export class EnrichmentReviewView extends ItemView {
  private state: EnrichmentReviewState | null = null;
  private selection: EnrichmentSelection = emptySelection();
  private callbacks: EnrichmentReviewViewCallbacks | null = null;
  private focusTimer: number | null = null;
  private focusNextRender = true;
  private summaryTranslated = false;
  private summaryBeforeTranslation: string | null = null;
  private translationPending = false;
  private translationError = "";
  private confirmFinishWithDraft = false;
  private thoughtsDraft = "";
  private thoughtsSaved = "";

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType(): string { return ENRICHMENT_REVIEW_VIEW_TYPE; }
  getDisplayText(): string { return "OMD review"; }
  getIcon(): string { return "list-checks"; }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("omd-enrichment-view");
    this.render();
  }

  async onClose(): Promise<void> {
    if (this.focusTimer !== null) {
      window.clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
    const callbacks = this.callbacks;
    this.callbacks = null;
    this.state = null;
    this.selection = emptySelection();
    this.contentEl.empty();
    callbacks?.onClose();
  }

  bindTarget(state: EnrichmentReviewState, callbacks: EnrichmentReviewViewCallbacks, thoughts = { draft: "", saved: "" }): void {
    this.state = state;
    this.selection = createEnrichmentSelection(state);
    this.callbacks = callbacks;
    this.confirmFinishWithDraft = false;
    this.thoughtsDraft = thoughts.draft;
    this.thoughtsSaved = thoughts.saved;
    this.resetSummaryTranslation();
    this.focusNextRender = true;
    this.render();
  }

  updateState(state: EnrichmentReviewState): void {
    if (state.targetPath !== this.state?.targetPath) return;
    const proposalChanged = state.summary !== this.state?.summary;
    if (state.phase !== this.state?.phase) {
      this.focusNextRender = true;
      this.confirmFinishWithDraft = false;
    }
    this.state = state;
    this.selection = reconcileEnrichmentSelection(state, this.selection);
    if (proposalChanged) this.resetSummaryTranslation();
    if (this.contentEl.isConnected) this.render();
  }

  getReviewState(): EnrichmentReviewState | null {
    return this.state;
  }

  closeReview(): void {
    this.leaf.detach();
  }

  private render(): void {
    if (!this.state || !this.callbacks) {
      this.renderEmpty();
      return;
    }
    if (this.focusTimer !== null) window.clearTimeout(this.focusTimer);
    const focusKey = this.currentFocusKey();
    const scrollTop = this.focusNextRender
      ? 0
      : this.contentEl.querySelector<HTMLElement>(".omd-enrichment-scroll")?.scrollTop ?? 0;
    this.contentEl.empty();
    const shell = this.contentEl.createDiv({ cls: "omd-enrichment-shell" });
    const scroll = shell.createDiv({ cls: "omd-enrichment-scroll" });
    const phase = describeEnrichmentPhase(this.state.phase);
    const phaseTitle = this.state.canChangeLocalModel ? "Suggestions took too long" : phase.title;
    const header = scroll.createDiv({ cls: "omd-enrichment-header" });
    const title = header.createDiv({ cls: "omd-enrichment-title-block" });
    title.createSpan({ cls: "omd-enrichment-eyebrow", text: "OMD enrichment" });
    title.createEl("h2", { text: phaseTitle });
    title.createEl("p", { cls: "omd-enrichment-subtitle", text: this.state.detailText || phase.detail });

    const meta = header.createDiv({ cls: "omd-enrichment-meta" });
    this.renderMeta(meta, "Target", this.state.targetPath);
    this.renderMeta(meta, "Model", this.state.model);
    this.renderMeta(meta, "Endpoint", this.state.endpoint);

    const stages = header.createDiv({ cls: "omd-enrichment-stages", attr: { "aria-label": "Enrichment progress" } });
    for (const stage of stageRailItems(this.state.phase)) {
      stages.createSpan({
        cls: `omd-enrichment-stage tone-${stage.tone}${stage.active ? " is-active" : ""}`,
        text: stage.label,
      });
    }

    const generating = this.state.phase === "capability" || this.state.phase === "catalog" || this.state.phase === "generating";
    const status = scroll.createDiv({
      cls: "omd-enrichment-status",
      attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
    });
    const statusBadge = status.createSpan({
      cls: `omd-enrichment-status-badge tone-${phase.tone}${generating ? " omd-enrichment-status-badge--loading" : ""}`,
    });
    if (generating) statusBadge.createSpan({
      cls: "omd-enrichment-loading-indicator",
      attr: { "aria-hidden": "true" },
    });
    statusBadge.createSpan({
      cls: "omd-enrichment-status-label",
      text: generating ? "Generating suggestions… Please wait." : phaseTitle,
    });
    this.renderStatusCopy(status, this.state.statusText || phase.detail);
    if (this.state.reviewStatus === "reviewed" || this.state.phase === "reviewed") {
      status.createSpan({ cls: "omd-enrichment-workflow-status", text: "Status · reviewed" });
    } else if (this.state.reviewStatus === "inbox") {
      status.createSpan({ cls: "omd-enrichment-workflow-status", text: "Status · inbox" });
    } else {
      status.createSpan({ cls: "omd-enrichment-workflow-status", text: "Status · not confirmed" });
    }

    this.renderThoughts(scroll);
    if (showsProposal(this.state)) this.renderProposal(scroll);
    else if (this.state.warnings.length) this.renderWarnings(scroll, this.state.warnings);

    const footer = shell.createDiv({ cls: "omd-enrichment-footer" });
    const footerCopy = footer.createDiv({
      cls: `omd-enrichment-footer-copy${this.confirmFinishWithDraft ? " is-confirmation" : ""}`,
      attr: this.confirmFinishWithDraft
        ? { role: "alert", "aria-live": "assertive", "aria-atomic": "true" }
        : {},
    });
    const counts = selectedEnrichmentCount(this.state, this.selection);
    footerCopy.createDiv({
      cls: "omd-enrichment-count",
      text: this.confirmFinishWithDraft
        ? "Personal thoughts are not saved"
        : showsProposal(this.state) ? selectionCountText(this.state, this.selection, counts) : phaseTitle,
    });
    footerCopy.createDiv({
      cls: "omd-enrichment-footer-note",
      text: this.confirmFinishWithDraft
        ? "Save your thoughts before finishing, or keep editing. Unsaved drafts do not survive restarting Obsidian."
        : footerNote(this.state),
    });
    this.renderActions(footer.createDiv({ cls: "omd-enrichment-actions" }));
    scroll.scrollTop = scrollTop;
    if (focusKey || this.focusNextRender) {
      this.focusNextRender = false;
      this.focusTimer = window.setTimeout(() => {
        this.focusTimer = null;
        const preserved = focusKey ? this.findFocusableByKey(focusKey) : null;
        const firstAvailable = this.contentEl.querySelector<HTMLElement>(".omd-enrichment-actions button:not([disabled])");
        const focusTarget = preserved ?? firstAvailable ?? null;
        focusTarget?.focus({ preventScroll: true });
      }, 0);
    }
  }

  markThoughtsSaved(draft: string): void {
    this.thoughtsSaved = draft.replace(/\r\n/gu, "\n");
    this.thoughtsDraft = this.thoughtsSaved;
    this.confirmFinishWithDraft = false;
    if (this.contentEl.isConnected) this.render();
  }

  private thoughtsDirty(): boolean {
    return this.thoughtsSaved.trim() ? this.thoughtsDraft !== this.thoughtsSaved : Boolean(this.thoughtsDraft.trim());
  }

  private thoughtsEditable(): boolean {
    return !!this.state && !["capability", "catalog", "generating", "applying", "finishing", "unavailable", "partial-failure"].includes(this.state.phase);
  }

  private renderThoughts(parent: HTMLElement): void {
    if (!this.callbacks?.onSaveThoughts) return;
    const section = parent.createDiv({ cls: "omd-enrichment-section" });
    section.createEl("h3", { text: "In my own words" });
    section.createEl("p", { text: "Your thoughts are separate from the source and AI suggestions. Saving them keeps the current review status." });
    const textarea = section.createEl("textarea", { attr: { rows: "5", "aria-label": "My personal thoughts", dir: "auto" } });
    textarea.dataset.omdFocusKey = "thoughts:draft";
    textarea.value = this.thoughtsDraft;
    textarea.readOnly = !this.thoughtsEditable();
    textarea.addEventListener("input", () => {
      this.thoughtsDraft = textarea.value;
      this.callbacks?.onThoughtsChange?.(this.thoughtsDraft);
      const button = this.contentEl.querySelector<HTMLButtonElement>('[data-omd-focus-key="action:Save my thoughts"]');
      if (button) {
        button.disabled = !this.thoughtsDirty();
        button.setAttribute("aria-disabled", String(button.disabled));
      }
    });
  }

  private renderEmpty(): void {
    this.contentEl.empty();
    const empty = this.contentEl.createDiv({ cls: "omd-enrichment-empty" });
    empty.createSpan({ cls: "omd-enrichment-eyebrow", text: "OMD review" });
    empty.createEl("h2", { text: "No note selected" });
    const instruction = empty.createEl("p", { text: "Choose " });
    instruction.createEl("strong", { text: "Review" });
    instruction.append(" on an OMD Inbox note to read it beside this pane.");
  }

  private renderStatusCopy(parent: HTMLElement, text: string): void {
    const recovery = this.state?.phase === "error" ? modelInstallRecovery(text) : null;
    if (!recovery) {
      parent.createSpan({ cls: "omd-enrichment-status-copy", text });
      return;
    }

    // Copy feedback has its own live region; do not re-announce the whole error.
    parent.removeAttribute("aria-live");
    parent.removeAttribute("aria-atomic");
    parent.setAttribute("role", "group");
    parent.setAttribute("aria-label", "Local model setup");
    const body = parent.createDiv({ cls: "omd-enrichment-recovery" });
    body.createEl("p", {
      cls: "omd-enrichment-status-copy",
      text: `${recovery.intro} Copy this command and run it in Terminal.`,
    });
    body.createEl("pre", { cls: "omd-enrichment-recovery-command" }).createEl("code", { text: recovery.command });
    const copy = new ButtonComponent(body).setButtonText("Copy install command");
    copy.buttonEl.addClass("omd-enrichment-recovery-copy");
    copy.buttonEl.dataset.omdFocusKey = "recovery:copy-install";
    const feedback = body.createEl("p", {
      cls: "omd-enrichment-recovery-feedback",
      attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
    });
    copy.onClick(async () => {
      if (copy.buttonEl.disabled || !body.isConnected) return;
      copy.setDisabled(true);
      feedback.setText("");
      try {
        await navigator.clipboard.writeText(recovery.command);
        if (body.isConnected) feedback.setText("Command copied. Paste it into Terminal and press Return.");
      } catch {
        if (body.isConnected) feedback.setText("Copy failed. Select and copy the command above.");
      } finally {
        if (body.isConnected) copy.setDisabled(false);
      }
    });
    body.createEl("p", { cls: "omd-enrichment-status-copy", text: recovery.next });
  }

  private renderProposal(shell: HTMLElement): void {
    const state = this.state;
    if (!state) return;
    const summary = shell.createDiv({ cls: "omd-enrichment-summary" });
    const summaryHeader = summary.createDiv({ cls: "omd-enrichment-summary-header" });
    summaryHeader.createDiv({ cls: "omd-enrichment-section-label", text: "Proposal summary" });
    const summaryActions = summaryHeader.createDiv({ cls: "omd-enrichment-summary-actions" });
    const editable = state.phase === "review";
    const copy = summaryActions.createEl("button", {
      cls: "omd-inline-action omd-enrichment-summary-copy",
      type: "button",
      text: "Copy summary",
    });
    copy.dataset.omdFocusKey = "summary:copy";
    copy.disabled = !this.selection.summaryDraft.trim();
    copy.addEventListener("click", () => void this.copySummary());

    if (editable && this.selection.summaryDraft.trim()) {
      const translate = this.summaryTranslated
        ? summaryActions.createEl("button", {
          cls: "omd-inline-action omd-enrichment-summary-translate",
          type: "button",
          text: "Show original",
        })
        : summaryActions.createEl("button", {
          cls: "omd-inline-action omd-enrichment-summary-translate",
          type: "button",
          text: TRANSLATE_TO_ENGLISH_LABEL,
        });
      translate.dataset.omdFocusKey = "summary:translate";
      translate.disabled = this.translationPending;
      translate.addEventListener("click", () => {
        if (this.summaryTranslated) this.restoreOriginalSummary();
        else void this.translateSummaryToEnglish();
      });
    }

    if (this.translationPending || this.translationError) {
      summary.createDiv({
        cls: "omd-enrichment-summary-translation-status",
        text: this.translationPending ? "Translating locally…" : this.translationError,
        attr: {
          role: this.translationError ? "alert" : "status",
          "aria-live": "polite",
        },
      });
    }

    const includeRow = summary.createEl("label", { cls: "omd-enrichment-summary-option" });
    const include = includeRow.createEl("input", { type: "checkbox" });
    include.dataset.omdFocusKey = "summary:include";
    include.checked = this.selection.includeSummary;
    include.disabled = !editable || this.translationPending || !state.summary.trim();
    includeRow.createSpan({ text: "Add summary to note" });
    include.addEventListener("change", () => {
      this.selection = updateEnrichmentSummarySelection(this.selection, { includeSummary: include.checked });
      this.render();
    });

    let summaryError: HTMLElement | null = null;
    if (this.selection.includeSummary) {
      const textarea = summary.createEl("textarea", {
        cls: "omd-enrichment-summary-editor",
        attr: {
          dir: "auto",
          rows: "5",
          "aria-label": "Summary to add to note",
        },
      });
      textarea.dataset.omdFocusKey = "summary:draft";
      textarea.value = this.selection.summaryDraft;
      textarea.readOnly = !editable || this.translationPending;
      summaryError = summary.createDiv({
        cls: "omd-enrichment-summary-error",
        attr: { role: "alert" },
      });
      this.syncSummaryError(summaryError, textarea);
      textarea.addEventListener("input", () => {
        this.selection = updateEnrichmentSummarySelection(this.selection, { summaryDraft: textarea.value });
        this.syncSummaryError(summaryError!, textarea);
        this.syncApplyAction();
      });
    } else {
      summary.createDiv({
        cls: "omd-enrichment-summary-text",
        text: this.selection.summaryDraft || "No summary was generated.",
        attr: { dir: "auto" },
      });
    }
    summary.createDiv({
      cls: "omd-enrichment-summary-footnote",
      text: "Generated in the source language by default. Translation is optional. Done reviewing does not add it.",
    });

    this.renderWarnings(shell, state.warnings);
    const sections = shell.createDiv({ cls: "omd-enrichment-sections" });
    this.renderSuggestionSection(sections, "Existing links", state.existingLinks);
    this.renderSuggestionSection(sections, "Existing tags", state.existingTags);
    this.renderSuggestionSection(sections, "New tags", state.newTags);
    this.renderSuggestionSection(sections, "Suggested note topics", state.concepts, true);
    this.renderManualTags(sections);
  }

  private renderManualTags(parent: HTMLElement): void {
    const editable = this.state?.phase === "review";
    const tags = this.selection.manualTags ?? [];
    if (!editable && tags.length === 0) return;

    const section = parent.createDiv({ cls: "omd-enrichment-section omd-enrichment-manual-tags" });
    const header = section.createDiv({ cls: "omd-enrichment-section-header" });
    header.createEl("h3", { text: "Add your own tags" });
    header.createSpan({ cls: "omd-enrichment-section-count", text: String(tags.length) });
    section.createEl("p", {
      cls: "omd-enrichment-section-description",
      text: "Add a tag directly when the local model did not suggest the taxonomy you need.",
    });

    if (tags.length) {
      const list = section.createDiv({ cls: "omd-enrichment-manual-tag-list", attr: { "aria-label": "Tags you added" } });
      for (const tag of tags) {
        const chip = list.createDiv({ cls: "omd-enrichment-manual-tag" });
        chip.createSpan({ text: `#${tag}`, attr: { dir: "auto" } });
        if (editable) {
          const remove = chip.createEl("button", {
            cls: "omd-enrichment-manual-tag-remove",
            type: "button",
            text: "×",
            attr: { "aria-label": "Remove tag #" + tag },
          });
          remove.dataset.omdFocusKey = `manual-tag:remove:${tag}`;
          remove.addEventListener("click", () => {
            this.selection = removeManualEnrichmentTag(this.selection, tag);
            this.render();
          });
        }
      }
    }

    if (!editable) return;
    const form = section.createDiv({ cls: "omd-enrichment-manual-tag-form" });
    const input = form.createEl("input", {
      type: "text",
      placeholder: "project/research",
      attr: { "aria-label": "New tag", autocomplete: "off", spellcheck: "false" },
    });
    input.dataset.omdFocusKey = "manual-tag:input";
    const add = form.createEl("button", {
      cls: "omd-inline-action",
      type: "button",
      text: "Add tag",
    });
    add.dataset.omdFocusKey = "manual-tag:add";
    const error = section.createDiv({
      cls: "omd-enrichment-manual-tag-error",
      attr: { role: "alert" },
    });
    error.hidden = true;
    const submit = (): void => {
      const result = addManualEnrichmentTag(this.selection, input.value);
      if (result.error) {
        error.setText(result.error);
        error.hidden = false;
        input.setAttribute("aria-invalid", "true");
        return;
      }
      this.selection = result.selection;
      this.render();
    };
    add.addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    });
  }

  private renderSuggestionSection(
    parent: HTMLElement,
    label: string,
    suggestions: EnrichmentSuggestion[],
    displayOnly = false,
  ): void {
    if (!suggestions.length) return;
    const section = parent.createDiv({ cls: "omd-enrichment-section" });
    const header = section.createDiv({ cls: "omd-enrichment-section-header" });
    header.createEl("h3", { text: label });
    header.createSpan({ cls: "omd-enrichment-section-count", text: String(suggestions.length) });
    if (displayOnly) {
      section.createEl("p", {
        cls: "omd-enrichment-section-description",
        text: "Ideas for separate notes. Apply does not create notes or add these topics as tags.",
      });
    }
    const list = section.createDiv({ cls: "omd-enrichment-list" });
    const editable = this.state?.phase === "review" && !displayOnly;

    for (const suggestion of suggestions) {
      const selectable = editable && suggestion.selectable !== false;
      const row = list.createDiv({
        cls: `omd-enrichment-item${displayOnly ? " is-display-only" : ""}${this.selection.selectedIds[suggestion.id] ? " is-selected" : ""}${selectable ? " is-selectable" : ""}`,
      });
      const checkbox = displayOnly
        ? null
        : row.createEl("input", { type: "checkbox", cls: "omd-enrichment-checkbox" });
      if (checkbox) {
        checkbox.dataset.omdFocusKey = `suggestion:${suggestion.id}`;
        checkbox.checked = this.selection.selectedIds[suggestion.id] ?? false;
        checkbox.disabled = !selectable;
        checkbox.setAttribute("aria-label", `${suggestionKindLabel(suggestion)}: ${suggestion.label}`);
      } else {
        row.createSpan({ cls: "omd-enrichment-display-mark", attr: { "aria-hidden": "true" }, text: "◇" });
      }
      const toggle = (selected: boolean): void => {
        this.selection = toggleEnrichmentSelection(this.selection, suggestion.id, selected);
        this.render();
      };
      checkbox?.addEventListener("change", () => toggle(checkbox.checked));

      const body = row.createDiv({ cls: "omd-enrichment-item-body" });
      const labelRow = body.createDiv({ cls: "omd-enrichment-item-labelrow" });
      labelRow.createDiv({ cls: "omd-enrichment-item-label", text: suggestion.label });
      labelRow.createSpan({ cls: "omd-enrichment-item-kind tone-idle", text: suggestionKindLabel(suggestion) });
      if (suggestion.path) {
        const pathButton = body.createEl("button", {
          cls: "omd-enrichment-path",
          type: "button",
          text: suggestion.path,
          attr: { "aria-label": `Open note: ${suggestion.path}`, title: suggestion.path },
        });
        pathButton.dataset.omdFocusKey = `path:${suggestion.id}`;
        pathButton.addEventListener("click", (event) => {
          event.stopPropagation();
          void this.callbacks?.onOpenPath?.(suggestion.path!);
        });
      }
      if (suggestion.evidence) body.createDiv({ cls: "omd-enrichment-item-evidence", text: suggestion.evidence });
      if (suggestion.detail) body.createDiv({ cls: "omd-enrichment-item-detail", text: suggestion.detail });
      if (selectable) {
        row.addEventListener("click", (event) => {
          const target = event.target as Node | null;
          if (isHtmlElement(target) && (target.tagName === "INPUT" || target.tagName === "BUTTON")) return;
          if (checkbox) toggle(!checkbox.checked);
        });
      }
    }
  }

  private renderWarnings(parent: HTMLElement, warnings: string[]): void {
    if (!warnings.length) return;
    const groups = groupEnrichmentWarnings(warnings);
    const section = parent.createDiv({ cls: "omd-enrichment-section" });
    const header = section.createDiv({ cls: "omd-enrichment-section-header" });
    header.createEl("h3", { text: "Review notes" });
    const list = section.createDiv({ cls: "omd-enrichment-warning-list" });

    if (groups.sourceContext.length) {
      this.renderReviewNote(
        list,
        "Suggestions may be incomplete",
        "Only part of this note fit in the model's context. Suggestions may miss content from the rest of the note.",
        groups.sourceContext,
      );
    }

    for (const warning of groups.unknown) {
      this.renderReviewNote(
        list,
        "Some suggestions need review",
        "OMD reported an unexpected review limitation. Check the suggestions before applying.",
        [warning],
      );
    }

    if (groups.relatedContext.length || groups.filtered.length) {
      const details = list.createEl("details", { cls: "omd-enrichment-review-details" });
      details.createEl("summary", { text: "More about this review" });
      const body = details.createDiv({ cls: "omd-enrichment-review-details-body" });
      const detailList = body.createEl("ul");
      if (groups.relatedContext.length) {
        detailList.createEl("li", {
          text: relatedContextDescription(groups.relatedContext),
          attr: { title: groups.relatedContext.join(", ") },
        });
      }
      for (const warning of groups.filtered) {
        detailList.createEl("li", {
          text: warningDescription(warning),
          attr: { title: warning },
        });
      }
    }
  }

  private renderReviewNote(
    parent: HTMLElement,
    title: string,
    body: string,
    warningCodes: string[],
  ): void {
    const note = parent.createDiv({
      cls: "omd-enrichment-review-note is-caution",
      attr: { role: "note", title: warningCodes.join(", ") },
    });
    note.createDiv({ cls: "omd-enrichment-review-note-title", text: title });
    note.createDiv({ cls: "omd-enrichment-review-note-body", text: body });
  }

  private renderMeta(parent: HTMLElement, label: string, value: string): void {
    const row = parent.createDiv({ cls: "omd-enrichment-meta-row" });
    if (label === "Target") row.addClass("is-target");
    row.createSpan({ cls: "omd-enrichment-meta-label", text: label });
    row.createEl("code", { cls: "omd-enrichment-meta-value", text: value, attr: { title: value } });
  }

  private renderActions(parent: HTMLElement): void {
    const state = this.state;
    const callbacks = this.callbacks;
    if (!state || !callbacks) return;
    const phase = state.phase;
    const closeLabel = state.reviewStatus === "reviewed" ? "Close review" : "Keep in Inbox";
    if (this.confirmFinishWithDraft) {
      this.button(parent, "Keep editing", false, () => {
        this.confirmFinishWithDraft = false;
        this.focusNextRender = true;
        this.render();
      });
      if (callbacks.onSaveThoughts) this.button(parent, "Save my thoughts", true, () => callbacks.onSaveThoughts!(this.thoughtsDraft));
      return;
    }
    if (callbacks.onSaveThoughts && this.thoughtsEditable()) {
      const save = this.button(parent, "Save my thoughts", false, () => callbacks.onSaveThoughts!(this.thoughtsDraft));
      save.disabled = !this.thoughtsDirty();
      save.setAttribute("aria-disabled", String(save.disabled));
    }
    const doneReviewing = (): void | Promise<void> => {
      if (!this.thoughtsDirty()) return callbacks.onDoneReviewing();
      this.confirmFinishWithDraft = true;
      this.focusNextRender = true;
      this.render();
    };
    if (phase === "idle") {
      this.button(parent, closeLabel, false, () => this.closeReview());
      this.button(parent, "Generate suggestions", false, () => callbacks.onGenerate());
      this.button(parent, "Done reviewing", true, doneReviewing);
      return;
    }
    if (phase === "review") {
      this.button(parent, closeLabel, false, () => this.closeReview());
      const apply = this.button(parent, "Apply suggestions", false, async () => {
        if (!canApplyEnrichment(state, this.selection)) return;
        await callbacks.onApply({
          state,
          selection: {
            selectedIds: { ...this.selection.selectedIds },
            includeSummary: this.selection.includeSummary,
            summaryDraft: this.selection.summaryDraft,
            summarySource: this.selection.summarySource,
            manualTags: [...(this.selection.manualTags ?? [])],
          },
          selectedSuggestions: selectedSuggestions(state, this.selection),
        });
      });
      apply.disabled = this.translationPending || !canApplyEnrichment(state, this.selection);
      apply.setAttribute("aria-disabled", String(apply.disabled));
      const done = this.button(parent, "Done reviewing", true, doneReviewing);
      done.disabled = this.translationPending;
      done.setAttribute("aria-disabled", String(done.disabled));
      return;
    }
    if (phase === "capability" || phase === "catalog" || phase === "generating") {
      this.button(parent, "Cancel generation", false, () => callbacks.onCancelGeneration());
      return;
    }
    if (phase === "applied" || phase === "error" || phase === "conflict" || phase === "cancelled") {
      this.button(parent, closeLabel, false, () => this.closeReview());
      const retainedProposal = phase === "error" && showsProposal(state);
      if (retainedProposal) {
        const open = this.button(parent, "Open note", false, async () => {
          if (!callbacks.onOpenPath) return;
          try {
            await callbacks.onOpenPath(state.targetPath);
          } catch {
            new Notice("Could not open the target note. Use the target path shown above.");
          }
        });
        open.disabled = !callbacks.onOpenPath;
        open.setAttribute("aria-disabled", String(open.disabled));
      }
      if (state.canChangeLocalModel && callbacks.onChangeLocalModel) {
        this.button(parent, "Change local model", false, callbacks.onChangeLocalModel);
      }
      if (state.canRetry !== false) this.button(parent, "Generate again", false, () => callbacks.onGenerate());
      this.button(parent, "Done reviewing", true, doneReviewing);
      return;
    }
    if (phase === "partial-failure") {
      const open = this.button(parent, "Open note", true, async () => {
        if (!callbacks.onOpenPath) return;
        const targetPath = state.targetPath;
        try {
          await callbacks.onOpenPath(targetPath);
        } catch {
          new Notice("Could not open the target note. Use the target path shown above.");
        }
      });
      open.disabled = !callbacks.onOpenPath;
      open.setAttribute("aria-disabled", String(open.disabled));
      return;
    }
    if (phase === "unavailable") {
      this.button(parent, "Close review", false, () => this.closeReview());
      return;
    }
    if (phase === "applying" || phase === "finishing") {
      const applying = this.button(parent, phase === "finishing" ? "Finishing" : "Applying", false, () => undefined);
      applying.disabled = true;
      return;
    }
    this.button(parent, "Close review", false, () => this.closeReview());
  }

  private button(parent: HTMLElement, label: string, primary: boolean, action: () => void | Promise<void>): HTMLButtonElement {
    const button = parent.createEl("button", {
      cls: `omd-action-button omd-enrichment-button${primary ? " mod-cta" : ""}`,
      type: "button",
      text: label,
    });
    button.dataset.omdFocusKey = `action:${label}`;
    button.addEventListener("click", () => void action());
    return button;
  }

  private currentFocusKey(): string | null {
    const active = this.contentEl.ownerDocument.activeElement;
    if (!isHtmlElement(active) || !this.contentEl.contains(active)) return null;
    return active.dataset.omdFocusKey ?? null;
  }

  private findFocusableByKey(focusKey: string): HTMLElement | null {
    const focusable = focusableElements(this.contentEl);
    for (const element of focusable) {
      if (element.getAttribute("data-omd-focus-key") === focusKey) return element;
    }
    return null;
  }

  private async copySummary(): Promise<void> {
    const value = this.selection.summaryDraft;
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value);
      new Notice("Summary copied.");
    } catch {
      new Notice("Could not copy the summary.");
    }
  }

  private syncSummaryError(element: HTMLElement, textarea?: HTMLTextAreaElement): void {
    const validation = enrichmentSummaryValidation(this.selection);
    const message = validation && !validation.ok ? validation.message : "";
    element.setText(message);
    element.hidden = !message;
    textarea?.setAttribute("aria-invalid", String(Boolean(message)));
  }

  private syncApplyAction(): void {
    if (!this.state) return;
    const apply = this.contentEl.querySelector<HTMLButtonElement>('[data-omd-focus-key="action:Apply suggestions"]');
    if (apply) {
      apply.disabled = this.translationPending || !canApplyEnrichment(this.state, this.selection);
      apply.setAttribute("aria-disabled", String(apply.disabled));
    }
    const count = this.contentEl.querySelector<HTMLElement>(".omd-enrichment-count");
    if (count) count.setText(selectionCountText(this.state, this.selection, selectedEnrichmentCount(this.state, this.selection)));
  }

  private async translateSummaryToEnglish(): Promise<void> {
    const callbacks = this.callbacks;
    const source = this.selection.summaryDraft;
    if (!callbacks || this.translationPending || !source.trim()) return;
    this.translationPending = true;
    this.translationError = "";
    this.summaryBeforeTranslation = source;
    this.render();
    try {
      const translated = await callbacks.onTranslateSummary(source);
      if (
        !this.callbacks
        || this.summaryBeforeTranslation !== source
        || this.selection.summaryDraft !== source
      ) return;
      this.selection = updateEnrichmentSummarySelection(this.selection, { summaryDraft: translated });
      this.summaryTranslated = true;
    } catch (error) {
      this.summaryTranslated = false;
      this.summaryBeforeTranslation = null;
      this.translationError = error instanceof Error
        ? error.message
        : "The local model could not translate this summary.";
    } finally {
      this.translationPending = false;
      if (this.contentEl.isConnected) this.render();
    }
  }

  private restoreOriginalSummary(): void {
    if (this.summaryBeforeTranslation !== null) {
      this.selection = updateEnrichmentSummarySelection(this.selection, {
        summaryDraft: this.summaryBeforeTranslation,
      });
    }
    this.resetSummaryTranslation();
    this.render();
  }

  private resetSummaryTranslation(): void {
    this.summaryTranslated = false;
    this.summaryBeforeTranslation = null;
    this.translationPending = false;
    this.translationError = "";
  }

}

function showsProposal(state: EnrichmentReviewState): boolean {
  const phase = state.phase;
  if (phase === "review" || phase === "applying" || phase === "applied" || phase === "conflict" || phase === "partial-failure") return true;
  if (phase !== "error") return false;
  return Boolean(state.summary.trim())
    || state.existingLinks.length > 0
    || state.existingTags.length > 0
    || state.newTags.length > 0
    || state.concepts.length > 0;
}

function footerNote(state: EnrichmentReviewState): string {
  const phase = state.phase;
  if (phase === "idle" && state.reviewStatus === "reviewed") return "This note is already Reviewed. Saving your thoughts keeps that status.";
  if (phase === "idle") return "Suggestions are optional. Done reviewing is the only action that changes Inbox status.";
  if (phase === "review") return state.reviewStatus === "reviewed" ? "Apply saves the selected suggestions and keeps this note Reviewed." : "Apply saves the selected summary, links, and tags while keeping this note in Inbox.";
  if (phase === "conflict") return "The old proposal cannot be applied. Generate again from the current note.";
  if (phase === "unavailable") return "Close this view, then start again from an available Markdown note.";
  if (phase === "partial-failure") return "Inspect Summary, Related notes, and Properties, then generate a new proposal before trying again.";
  if (phase === "applied") return state.reviewStatus === "reviewed" ? "Suggestions were saved. This note remains Reviewed." : "Suggestions were saved. The note stays in Inbox until you choose Done reviewing.";
  if (phase === "reviewed") return "The note is marked Reviewed and remains available in Recent notes.";
  if (phase === "error" && state.hasAppliedSuggestions) return "Earlier suggestions remain saved. Review did not finish; inspect the note before continuing.";
  if (phase === "error" && showsProposal(state)) {
    return state.summary.trim()
      ? "Nothing was written. Copy the summary or open the note, then generate again."
      : "Nothing was written. Review the proposal or open the note, then generate again.";
  }
  return "Generating suggestions does not write to the note.";
}

function emptySelection(): EnrichmentSelection {
  return { selectedIds: {}, includeSummary: false, summaryDraft: "", summarySource: "", manualTags: [] };
}

function selectionCountText(
  state: EnrichmentReviewState,
  selection: EnrichmentSelection,
  counts = selectedEnrichmentCount(state, selection),
): string {
  const summaryAvailable = Boolean(state.summary.trim());
  const manualTags = selection.manualTags?.length ?? 0;
  const selected = counts.selected + manualTags + (selection.includeSummary ? 1 : 0);
  const available = counts.available + manualTags + (summaryAvailable ? 1 : 0);
  return `${selected} selected / ${available} available`;
}

function suggestionKindLabel(suggestion: EnrichmentSuggestion): string {
  switch (suggestion.kind) {
    case "existing-link": return "Existing note";
    case "existing-tag": return "Existing tag";
    case "new-tag": return "New tag";
    case "new-concept": return "Idea only";
    default: return "Suggestion";
  }
}

interface EnrichmentWarningGroups {
  sourceContext: string[];
  relatedContext: string[];
  filtered: string[];
  unknown: string[];
}

function groupEnrichmentWarnings(warnings: string[]): EnrichmentWarningGroups {
  const groups: EnrichmentWarningGroups = {
    sourceContext: [],
    relatedContext: [],
    filtered: [],
    unknown: [],
  };
  for (const warning of warnings) {
    switch (warning) {
      case "source_truncated_for_model_context":
        groups.sourceContext.push(warning);
        break;
      case "candidate_catalog_truncated_for_model_context":
      case "vault_tags_truncated_for_model_context":
        groups.relatedContext.push(warning);
        break;
      case "existing_tag_already_present":
      case "existing_concept_omitted":
      case "unexplained_tag_omitted":
      case "unknown_tag_reference_omitted":
        groups.filtered.push(warning);
        break;
      default:
        groups.unknown.push(warning);
    }
  }
  return groups;
}

function relatedContextDescription(warnings: string[]): string {
  const candidatesLimited = warnings.includes("candidate_catalog_truncated_for_model_context");
  const tagsLimited = warnings.includes("vault_tags_truncated_for_model_context");
  if (candidatesLimited && tagsLimited) {
    return "Some candidate notes and vault tags did not fit in the model's context. Relevant links or tags may be missing.";
  }
  return warningDescription(warnings[0] ?? "");
}

function warningDescription(warning: string): string {
  switch (warning) {
    case "source_truncated_for_model_context":
      return "Only part of this note fit in the model's context. Suggestions may miss content from the rest of the note.";
    case "candidate_catalog_truncated_for_model_context":
      return "Only some candidate notes fit in the model's context. Other relevant notes may be missing from these suggestions.";
    case "vault_tags_truncated_for_model_context":
      return "Only some vault tags fit in the model's context. Other relevant tags may be missing from these suggestions.";
    case "existing_tag_already_present":
      return "Tag suggestions already on this note were skipped.";
    case "existing_concept_omitted":
      return "Suggested topics that already have notes in this vault were skipped.";
    case "unexplained_tag_omitted":
      return "Tag suggestions without a useful explanation were skipped.";
    case "unknown_tag_reference_omitted":
      return "Tag suggestions that did not match the current vault catalog were skipped.";
    default:
      return warning;
  }
}

function modelInstallRecovery(text: string): { intro: string; command: string; next: string } | null {
  if (!text.startsWith("Ollama is reachable, but no local models are installed.")
    && !text.startsWith("The selected local model is not installed.")) return null;
  const marker = " Run this complete command in Terminal:\n";
  const markerIndex = text.indexOf(marker);
  if (markerIndex < 0) return null;
  const commandStart = markerIndex + marker.length;
  const commandEnd = text.indexOf("\n", commandStart);
  if (commandEnd < 0) return null;
  const command = text.slice(commandStart, commandEnd);
  const next = text.slice(commandEnd + 1);
  if (!command.trim() || /[\r\0]/u.test(command)
    || !next.startsWith("Then Open Settings → OMD Home → AI answers → Check setup")) return null;
  return { intro: text.slice(0, markerIndex), command, next };
}

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll("[data-omd-focus-key]")).filter(isHtmlElement);
}

function isHtmlElement(node: Node | null): node is HTMLElement {
  // Avoid realm constructors: pre-1.16 pop-outs can contain nodes created in another window.
  return node?.nodeType === 1 && (node as Element).namespaceURI === "http://www.w3.org/1999/xhtml";
}
