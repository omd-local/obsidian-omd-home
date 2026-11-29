import { Modal, Notice, Setting } from "obsidian";
import type OmdHomePlugin from "./main";
import { spawnProcess } from "./omd-bridge";
import { findHomebrew, OMD_INSTALL_GUIDE_URL } from "./omd-discovery";

export class OmdSetupModal extends Modal {
  private closed = false;
  private checkingHomebrew = false;

  constructor(private readonly plugin: OmdHomePlugin) {
    super(plugin.app);
  }

  onOpen(): void {
    this.closed = false;
    this.contentEl.empty();
    this.setTitle("Download OMD engine");
    this.contentEl.createEl("p", {
      text: "Install the local converter in Terminal, then return here to check the connection.",
    });
    const instructions = this.contentEl.createDiv();
    if (process.platform === "darwin") {
      void this.showHomebrew(instructions);
    } else {
      instructions.createEl("a", { text: "Install OMD using the CLI quick start", href: OMD_INSTALL_GUIDE_URL });
      instructions.createEl("p", { text: "Follow the instructions for your system, then return here." });
    }
    const status = this.contentEl.createEl("p", { attr: { role: "status" } });
    let omdReady = false;
    new Setting(this.contentEl).setName("After installation").addButton((button) => button
      .setButtonText("Check again")
      .onClick(async () => {
        if (omdReady) {
          this.close();
          this.plugin.openCaptureModal();
          return;
        }
        button.setDisabled(true);
        try {
          const ready = await this.plugin.checkEnrichmentCapability(true);
          if (this.closed) return;
          status.setText(ready ? "OMD ready. You can capture a webpage now." : this.plugin.enrichmentCapability.message);
          if (ready) {
            omdReady = true;
            button.setButtonText("Capture URL or file").setCta();
          }
        } catch {
          if (!this.closed) status.setText("Could not check OMD. Open OMD Home settings to retry the connection check.");
        } finally {
          button.setDisabled(false);
        }
      }));
  }

  onClose(): void {
    this.closed = true;
  }

  private async showHomebrew(container: HTMLElement): Promise<void> {
    if (this.checkingHomebrew) return;
    this.checkingHomebrew = true;
    container.empty();
    container.createEl("p", { text: "Checking Homebrew…" });
    const executable = await findHomebrew(spawnProcess);
    this.checkingHomebrew = false;
    if (this.closed) return;
    container.empty();
    if (!executable) {
      container.createEl("h3", { text: "1. Install Homebrew" });
      container.createEl("p", {
        text: "Homebrew was not detected. Open the official website, download its macOS .pkg installer or follow its Terminal instructions, and complete the installer's Next steps.",
      });
      container.createEl("a", { text: "Open Homebrew website", href: "https://brew.sh/" });
      container.createEl("p", { text: "Already installed? Run brew --version in Terminal, then return here and use the button below." });
      new Setting(container).addButton((button) => button.setButtonText("Check Homebrew")
        .onClick(() => { void this.showHomebrew(container); }));
    } else {
      container.createEl("p", { text: "Homebrew detected. Continue in Terminal." });
    }
    container.createEl("h3", { text: executable ? "1. Install OMD" : "2. Install OMD" });
    container.createEl("p", { text: "Copy this command, paste it into Terminal and press Return. Wait until it finishes." });
    const command = "brew install omd-local/omd/omd";
    container.createEl("pre").createEl("code", { text: command });
    new Setting(container).addButton((button) => button.setButtonText("Copy install command")
      .setDisabled(!executable)
      .onClick(async () => {
        try {
          await navigator.clipboard.writeText(command);
          new Notice("Command copied. Run it in Terminal, then return here to check the connection.");
        } catch {
          new Notice("Copy failed. Select and copy the command above.");
        }
      }));
    container.createEl("p", { text: "Run this command in Terminal to confirm installation:" });
    const versionCommand = "omd --version";
    container.createEl("pre").createEl("code", { text: versionCommand });
    container.createEl("p", {
      text: "If Terminal cannot find brew, finish Homebrew setup in Terminal first. Command Line Tools errors mean installation is incomplete; a downloaded bottle is not a successful installation.",
    });
    container.createEl("a", { text: "Homebrew installation requirements", href: "https://docs.brew.sh/Installation" });
  }
}
