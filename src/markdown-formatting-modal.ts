import { ButtonComponent, Modal, Setting, type App } from "obsidian";
import type { MarkdownFormattingMode } from "./markdown-formatting.ts";

let formattingModalSequence = 0;
type FormattingFailurePhase = "generate" | "apply";
interface FormattingModelSetup {
  model: string;
  pullCommand: string | null;
}

export class MarkdownFormattingModal extends Modal {
  private resolved = false;
  private generating = true;
  private closed = false;
  private readonly pendingDecision: Promise<boolean>;
  private resolveDecision!: (apply: boolean) => void;
  private introEl?: HTMLElement;
  private statusEl?: HTMLElement;
  private modelSetupSection?: HTMLElement;
  private previewSection?: HTMLElement;
  private previewCode?: HTMLElement;
  private closeButton?: ButtonComponent;
  private localModelButton?: ButtonComponent;
  private applyButton?: ButtonComponent;
  private generateAgainButton?: ButtonComponent;
  private generateAgain?: () => void;
  private readonly previewHeadingId = `omd-formatting-preview-heading-${++formattingModalSequence}`;

  constructor(
    app: App,
    private readonly noteName: string,
    private readonly mode: MarkdownFormattingMode,
    private readonly scopeDescription: string,
    private readonly onCancelGeneration: () => void,
    private readonly onClosed: () => void,
    private readonly onOpenLocalWritingSettings: () => void,
  ) {
    super(app);
    this.pendingDecision = new Promise<boolean>((resolve) => {
      this.resolveDecision = resolve;
    });
  }

  onOpen(): void {
    this.modalEl.addClass("omd-formatting-modal");
    const transcriptCleanup = this.mode === "transcript-cleanup";
    this.titleEl.setText(transcriptCleanup ? "Clean transcript" : "Improve formatting");
    this.introEl = this.contentEl.createEl("p", {
      cls: "omd-modal-intro",
      text: this.scopeDescription,
    });
    this.statusEl = this.contentEl.createDiv({
      cls: "omd-formatting-status is-active",
      text: transcriptCleanup ? "Cleaning transcript…" : "Improving formatting…",
      attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
    });
    this.modelSetupSection = this.contentEl.createEl("section", {
      cls: "omd-formatting-recovery",
      attr: { "aria-label": "Local model setup" },
    });
    this.setElementVisible(this.modelSetupSection, false);
    this.previewSection = this.contentEl.createEl("section", {
      cls: "omd-formatting-preview",
      attr: { role: "region", "aria-labelledby": this.previewHeadingId },
    });
    this.setElementVisible(this.previewSection, false);
    this.previewSection.createEl("h3", {
      text: "Formatting preview",
      attr: { id: this.previewHeadingId },
    });
    const preview = this.previewSection.createEl("pre", { attr: { tabindex: "0" } });
    this.previewCode = preview.createEl("code", { attr: { dir: "auto" } });

    const actions = new Setting(this.contentEl)
      .addButton((button) => {
        button.setButtonText("Cancel").onClick(() => this.close());
        this.closeButton = button;
      })
      .addButton((button) => {
        button.setButtonText("Change local model").onClick(() => {
          this.close();
          this.onOpenLocalWritingSettings();
        });
        this.localModelButton = button;
        this.setButtonVisible(button, false);
      })
      .addButton((button) => {
        button.setCta().setButtonText("Try again").onClick(() => {
          const generateAgain = this.generateAgain;
          if (!generateAgain) return;
          button.setDisabled(true);
          generateAgain();
        });
        this.generateAgainButton = button;
        this.setButtonVisible(button, false);
      })
      .addButton((button) => {
        button.setCta().setButtonText(transcriptCleanup ? "Apply transcript cleanup" : "Apply formatting").setDisabled(true).onClick(() => {
          button.setDisabled(true);
          if (this.statusEl) {
            this.statusEl.addClass("is-active");
            this.statusEl.setText("Checking that the note has not changed…");
          }
          this.finish(true);
        });
        this.applyButton = button;
      });
    actions.settingEl.addClass("omd-modal-actions");
  }

  openAndWait(): Promise<boolean> {
    this.open();
    return this.pendingDecision;
  }

  showPreview(markdown: string): void {
    this.finishGeneration();
    this.clearModelSetup();
    this.titleEl.setText("Review formatting");
    this.introEl?.setText("Review the suggested structure for the selected text. Metadata, images, links, and other protected source details stay unchanged.");
    if (this.statusEl) {
      this.statusEl.removeClass("is-active");
      this.statusEl.removeClass("is-conflict");
      this.statusEl.removeClass("is-error");
      this.statusEl.removeClass("is-no-changes");
      this.statusEl.setAttr("role", "status");
      this.statusEl.setAttr("aria-live", "polite");
      this.statusEl.setText(`Preview ready for ${this.noteName}. The note is unchanged until you apply it.`);
    }
    if (this.previewCode) this.previewCode.setText(markdown);
    this.setElementVisible(this.previewSection, true);
    this.setButtonVisible(this.localModelButton, false);
    this.setButtonVisible(this.generateAgainButton, false);
    if (this.applyButton) {
      this.setButtonVisible(this.applyButton, true);
      this.applyButton.setDisabled(false);
    }
  }

  showConflict(message: string, onGenerateAgain: () => void): void {
    this.clearModelSetup();
    this.generateAgain = onGenerateAgain;
    this.titleEl.setText("Note changed during review");
    this.introEl?.setText("Your newer edits were kept. Generate a fresh preview before applying formatting.");
    if (this.statusEl) {
      this.statusEl.removeClass("is-active");
      this.statusEl.removeClass("is-error");
      this.statusEl.removeClass("is-no-changes");
      this.statusEl.addClass("is-conflict");
      this.statusEl.setAttr("role", "alert");
      this.statusEl.setAttr("aria-live", "assertive");
      this.statusEl.setText(message);
    }
    this.setButtonVisible(this.localModelButton, false);
    this.applyButton?.setDisabled(true);
    this.setButtonVisible(this.applyButton, false);
    if (this.generateAgainButton) {
      this.generateAgainButton.setCta().setButtonText("Try again");
      this.setButtonVisible(this.generateAgainButton, true);
      this.generateAgainButton.setDisabled(false);
      this.generateAgainButton.buttonEl.focus();
    }
  }

  showFailure(
    message: string,
    onGenerateAgain?: () => void,
    offerLocalModelSettings = false,
    phase: FormattingFailurePhase = "generate",
    modelSetup?: FormattingModelSetup,
  ): void {
    this.finishGeneration();
    this.clearModelSetup();
    if (phase !== "generate") modelSetup = undefined;
    offerLocalModelSettings ||= Boolean(modelSetup);
    this.generateAgain = onGenerateAgain;
    this.generateAgainButton?.setButtonText("Try again");
    if (modelSetup) this.generateAgainButton?.removeCta();
    else this.generateAgainButton?.setCta();
    this.titleEl.setText(phase === "apply" ? "Formatting couldn’t be applied" : "Formatting couldn’t be generated");
    this.introEl?.setText(phase === "apply" ? "Your note is unchanged." : "OMD kept the original note safe.");
    if (this.statusEl) {
      this.statusEl.removeClass("is-active");
      this.statusEl.removeClass("is-conflict");
      this.statusEl.removeClass("is-no-changes");
      this.statusEl.addClass("is-error");
      this.statusEl.setAttr("role", "alert");
      this.statusEl.setAttr("aria-live", "assertive");
      this.statusEl.setText(modelSetup ? `The local model ${modelSetup.model} is not installed.` : message);
      if (modelSetup) {
        this.statusEl.removeClass("is-error");
        this.statusEl.addClass("is-setup");
      }
    }
    const copyButton = modelSetup ? this.showModelSetup(modelSetup) : undefined;
    this.setElementVisible(this.previewSection, false);
    this.applyButton?.setDisabled(true);
    this.setButtonVisible(this.applyButton, false);
    this.localModelButton?.setButtonText(modelSetup ? "Use another model" : "Change local model");
    this.setButtonVisible(this.localModelButton, offerLocalModelSettings);
    if (this.generateAgainButton) {
      this.setButtonVisible(this.generateAgainButton, Boolean(onGenerateAgain));
      this.generateAgainButton.setDisabled(!onGenerateAgain);
    }
    this.closeButton?.setButtonText("Close");
    (copyButton ?? (onGenerateAgain
      ? this.generateAgainButton
      : offerLocalModelSettings
        ? this.localModelButton
        : this.closeButton))?.buttonEl.focus();
  }

  showTranscriptReviewRequired(message: string, onReviewTranscript: () => void): void {
    this.showFailure(message);
    this.titleEl.setText("Review transcript first");
    this.introEl?.setText("Formatting has not started. Resolve the transcript warning, then return to improve formatting.");
    this.generateAgain = onReviewTranscript;
    if (this.generateAgainButton) {
      this.generateAgainButton.setButtonText("Review transcript");
      this.setButtonVisible(this.generateAgainButton, true);
      this.generateAgainButton.setDisabled(false);
      this.generateAgainButton.buttonEl.focus();
    }
  }

  showNoChanges(message: string): void {
    this.finishGeneration();
    this.clearModelSetup();
    this.generateAgain = undefined;
    this.titleEl.setText("No formatting changes");
    this.introEl?.setText("Your note is unchanged.");
    if (this.statusEl) {
      this.statusEl.removeClass("is-active");
      this.statusEl.removeClass("is-conflict");
      this.statusEl.removeClass("is-error");
      this.statusEl.addClass("is-no-changes");
      this.statusEl.setAttr("role", "status");
      this.statusEl.setAttr("aria-live", "polite");
      this.statusEl.setText(message);
    }
    this.setElementVisible(this.previewSection, false);
    this.setButtonVisible(this.localModelButton, false);
    this.setButtonVisible(this.generateAgainButton, false);
    this.applyButton?.setDisabled(true);
    this.setButtonVisible(this.applyButton, false);
    this.closeButton?.setButtonText("Close");
    this.closeButton?.buttonEl.focus();
  }

  finishGeneration(): void {
    this.generating = false;
  }

  onClose(): void {
    if (this.generating) this.onCancelGeneration();
    this.clearModelSetup();
    this.contentEl.empty();
    this.finish(false);
    if (!this.closed) {
      this.closed = true;
      this.onClosed();
    }
  }

  private showModelSetup(setup: FormattingModelSetup): ButtonComponent | undefined {
    const section = this.modelSetupSection;
    if (!section) return;
    this.setElementVisible(section, true);
    const action = this.mode === "transcript-cleanup" ? "Clean transcript" : "Improve formatting";
    if (!setup.pullCommand) {
      section.createEl("p", {
        text: `Open Settings → OMD Home → AI answers → Check setup. Follow the local model installation guidance there, then retry ${action} on this note.`,
      });
      return;
    }

    const install = section.createDiv();
    install.createEl("h3", { text: "1. Install the local model" });
    install.createEl("p", { text: "Paste this command into Terminal, run it, and wait for the download to finish." });
    const command = setup.pullCommand;
    const row = install.createDiv({ cls: "omd-setup-command" });
    row.createEl("pre", { attr: { tabindex: "0", "aria-label": "Model installation command" } })
      .createEl("code", { text: command, attr: { dir: "ltr" } });
    const feedback = install.createEl("p", {
      cls: "omd-setup-copy-status",
      attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
    });
    let copying = false;
    const copy = new ButtonComponent(row).setButtonText("Copy install command").setCta();
    copy.onClick(async () => {
      if (copying || this.closed || !feedback.isConnected) return;
      copying = true;
      copy.setDisabled(true);
      feedback.setText("");
      try {
        await navigator.clipboard.writeText(command);
        if (this.closed || !feedback.isConnected) return;
        feedback.setText("Command copied. Paste it into Terminal and run it.");
      } catch {
        if (this.closed || !feedback.isConnected) return;
        feedback.setText("Copy failed. Select and copy the command above.");
      } finally {
        copying = false;
        if (!this.closed && feedback.isConnected) copy.setDisabled(false);
      }
    });
    const check = section.createDiv();
    check.createEl("h3", { text: "2. Check setup and retry" });
    check.createEl("p", {
      text: `Open Settings → OMD Home → AI answers → Check setup. When the model is ready, run ${action} on this note again, or select Try again below.`,
    });
    return copy;
  }

  private clearModelSetup(): void {
    this.modelSetupSection?.empty();
    this.setElementVisible(this.modelSetupSection, false);
    this.statusEl?.removeClass("is-setup");
  }

  private setButtonVisible(button: ButtonComponent | undefined, visible: boolean): void {
    if (!button) return;
    button.buttonEl.hidden = !visible;
    button.buttonEl.style.display = visible ? "" : "none";
  }

  private setElementVisible(element: HTMLElement | undefined, visible: boolean): void {
    if (!element) return;
    element.hidden = !visible;
    element.style.display = visible ? "" : "none";
  }

  private finish(apply: boolean): void {
    if (this.resolved) return;
    this.resolved = true;
    this.resolveDecision(apply);
  }
}
