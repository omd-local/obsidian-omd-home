import { Component, MarkdownRenderer, Modal, type App } from "obsidian";
import { FIRST_USE_GUIDE_PATH, FIRST_USE_GUIDE_TEXT } from "./onboarding.ts";

/** A current guide for upgrades, without changing the user's welcome note. */
export class SetupGuideModal extends Modal {
  private renderComponent?: Component;

  constructor(app: App) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Set up your first capture");
    this.modalEl.addClass("omd-guide-modal");
    this.contentEl.empty();
    const content = this.contentEl.createDiv({ cls: "omd-guide-content markdown-rendered" });
    const component = new Component();
    this.renderComponent = component;
    component.load();
    void MarkdownRenderer.render(this.app, FIRST_USE_GUIDE_TEXT, content, FIRST_USE_GUIDE_PATH, component)
      .catch(() => {
        if (this.renderComponent !== component) return;
        content.empty();
        content.createEl("p", { text: "The setup guide could not be displayed. Open the installation guide below, then return to OMD Home." });
        content.createEl("a", {
          text: "Open installation guide",
          href: "https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md",
        });
      });
  }

  onClose(): void {
    this.renderComponent?.unload();
    this.renderComponent = undefined;
    this.contentEl.empty();
  }
}
