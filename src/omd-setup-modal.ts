import { Modal, Notice, Setting, type ButtonComponent } from "obsidian";
import type OmdHomePlugin from "./main";
import { spawnProcess, type SpawnResult } from "./omd-bridge";
import { findHomebrew, OMD_INSTALL_GUIDE_URL } from "./omd-discovery";

type DeveloperToolsState = "ready" | "missing" | "incomplete" | "outdated" | "selection" | "failed" | "unknown";
interface DeveloperToolsCheck {
  state: DeveloperToolsState;
  message: string;
  diagnostics: string;
}

export class OmdSetupModal extends Modal {
  private closed = false;
  private checkingHomebrew = false;
  private generation = 0;
  private toolsController: AbortController | null = null;
  private installButton: ButtonComponent | null = null;

  constructor(private readonly plugin: OmdHomePlugin) {
    super(plugin.app);
  }

  onOpen(): void {
    this.closed = false;
    this.generation += 1;
    this.checkingHomebrew = false;
    this.installButton = null;
    this.contentEl.empty();
    this.setTitle("Download OMD engine");
    const content = this.contentEl.createDiv({ cls: "omd-setup-content" });
    content.createEl("p", {
      cls: "omd-modal-intro",
      text: process.platform === "darwin"
        ? "Save webpages and files as Markdown. Check your Mac, install OMD in Terminal, then return here."
        : "Install the local converter to save webpages and files as Markdown, then return here to check the connection.",
    });
    const instructions = content.createDiv({ cls: "omd-setup-steps" });
    if (process.platform === "darwin") {
      void this.showHomebrew(instructions);
    } else {
      instructions.createEl("a", { text: "Install OMD using the CLI quick start", href: OMD_INSTALL_GUIDE_URL });
      instructions.createEl("p", { text: "Follow the instructions for your system, then return here." });
    }
    const status = content.createEl("p", { cls: "omd-setup-status", attr: { role: "status", "aria-live": "polite" } });
    const footer = content.createDiv({ cls: "omd-setup-footer" });
    let omdReady = false;
    new Setting(footer).setName("Return to Obsidian").addButton((button) => button
      .setButtonText("Check again")
      .onClick(async () => {
        if (omdReady) {
          this.close();
          this.plugin.openCaptureModal();
          return;
        }
        button.setDisabled(true).setButtonText("Checking…");
        status.setText("Checking OMD…");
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
          button.setDisabled(false).setButtonText(omdReady ? "Capture URL or file" : "Check again");
        }
      }));
  }

  onClose(): void {
    this.closed = true;
    this.generation += 1;
    this.toolsController?.abort();
    this.toolsController = null;
  }

  private async showHomebrew(container: HTMLElement): Promise<void> {
    if (this.checkingHomebrew) return;
    this.checkingHomebrew = true;
    const generation = this.generation;
    this.toolsController?.abort();
    container.empty();
    container.createEl("p", { text: "Checking Homebrew…" });
    const executable = await findHomebrew(spawnProcess);
    if (this.closed || generation !== this.generation) return;
    this.checkingHomebrew = false;
    container.empty();
    const tools = container.createDiv({ cls: "omd-setup-tools" });
    void this.showDeveloperTools(tools, executable);
    if (!executable) {
      const homebrew = container.createDiv({ cls: "omd-setup-step" });
      homebrew.createEl("h3", { text: "1. Install Homebrew" });
      homebrew.createEl("p", {
        text: "Homebrew was not detected. Open the official website, download its macOS .pkg installer or follow its Terminal instructions, and complete the installer's Next steps.",
      });
      homebrew.createEl("a", { text: "Open Homebrew website", href: "https://brew.sh/" });
      homebrew.createEl("p", { text: "Already installed? Run brew --version in Terminal, then return here and use the button below." });
      new Setting(homebrew).addButton((button) => button.setButtonText("Check Homebrew")
        .onClick(() => { void this.showHomebrew(container); }));
    } else {
      container.createEl("p", { cls: "omd-setup-detected", text: "Homebrew detected." });
    }
    const install = container.createDiv({ cls: "omd-setup-step" });
    install.createEl("h3", { text: executable ? "1. Install OMD" : "2. Install OMD" });
    install.createEl("p", { text: "After the tool check passes, copy this command, paste it into Terminal and press Return. Wait until it finishes." });
    const command = "brew install omd-local/omd/omd";
    const commandRow = install.createDiv({ cls: "omd-setup-command" });
    commandRow.createEl("pre").createEl("code", { text: command });
    const copyStatus = install.createEl("p", { cls: "omd-setup-copy-status", attr: { role: "status", "aria-live": "polite" } });
    new Setting(commandRow).addButton((button) => {
      this.installButton = button;
      button.setButtonText("Copy install command")
      .setDisabled(true)
      .onClick(async () => {
        try {
          await navigator.clipboard.writeText(command);
          if (this.closed) return;
          button.setButtonText("Copied");
          copyStatus.setText("Command copied. Paste it into Terminal and press Return.");
          new Notice("Command copied. Run it in Terminal, then return here to check the connection.");
        } catch {
          if (this.closed) return;
          copyStatus.setText("Copy failed. Select and copy the command above.");
          new Notice("Copy failed. Select and copy the command above.");
        }
      });
    });
    install.createEl("p", { text: "Run this command in Terminal to confirm installation:" });
    const versionCommand = "omd --version";
    install.createEl("pre").createEl("code", { text: versionCommand });
    const help = container.createEl("details", { cls: "omd-setup-help" });
    help.createEl("summary", { text: "Installation help" });
    help.createEl("p", {
      text: "If Terminal cannot find brew, finish Homebrew's next steps. A downloaded bottle or an install requested message does not mean OMD is installed. After fixing a tool issue, check the tools again above, then rerun the OMD install command.",
    });
    help.createEl("a", { text: "Homebrew installation requirements", href: "https://docs.brew.sh/Installation" });
    help.createEl("a", { text: "Apple's Command Line Tools instructions", href: "https://developer.apple.com/documentation/xcode/installing-the-command-line-tools" });
  }

  private async toolProbe(command: string, args: string[], signal?: AbortSignal, timeoutMs = 2_000): Promise<SpawnResult | null> {
    try {
      return await spawnProcess(command, args, {
        signal, shell: false, timeoutMs, maxStdoutChars: 16_384, maxStderrChars: 16_384,
      });
    } catch {
      return null;
    }
  }

  private async inspectDeveloperTools(brew: string | null, signal?: AbortSignal): Promise<DeveloperToolsCheck> {
    const root = "/Library/Developer/CommandLineTools";
    const [file, receipt, selected, sdk] = await Promise.all([
      this.toolProbe("/bin/test", ["-x", `${root}/usr/bin/clang`], signal),
      this.toolProbe("/usr/sbin/pkgutil", ["--pkg-info=com.apple.pkg.CLTools_Executables"], signal),
      this.toolProbe("/usr/bin/xcode-select", ["--print-path"], signal),
      this.toolProbe("/bin/test", ["-d", `${root}/SDKs/MacOSX.sdk`], signal),
    ]);
    const version = receipt?.stdout.match(/^version:\s*(\S+)/mu)?.[1] ?? "not detected";
    const activePath = selected?.code === 0 ? selected.stdout.trim() : "not selected";
    let diagnostics = `CLT: ${version}\nSelected tools: ${activePath}\nCLT compiler: ${file?.code === 0 ? "found" : file ? "missing" : "check unavailable"}\nCLT SDK: ${sdk?.code === 0 ? "found" : sdk ? "missing" : "check unavailable"}`;
    const result = (state: DeveloperToolsState, message: string): DeveloperToolsCheck => ({ state, message, diagnostics });
    if (!file || !receipt || !selected || !sdk || signal?.aborted) {
      return result("unknown", "The tool check did not finish. Check again, or open Installation help below for the manual checks.");
    }
    if (file.code !== 0) {
      return receipt.code === 0
        ? result("incomplete", "macOS has an installation record, but the CLT compiler is missing. Finish or repair the installation before installing OMD.")
        : result("missing", "Homebrew's OMD installation needs Apple's Command Line Tools. Install the tools first; the full Xcode app is not needed for this route.");
    }
    const compiler = await this.toolProbe(`${root}/usr/bin/clang`, ["--version"], signal);
    diagnostics += `\nCompiler: ${compiler?.stdout.split(/\r?\n/u)[0] || "could not start"}`;
    if (!compiler || signal?.aborted) return result("unknown", "The compiler check did not finish. Check the tools again after any installer has finished.");
    if (compiler.code !== 0 || !/\bclang version\s+\d/iu.test(compiler.stdout) || sdk.code !== 0 || receipt.code !== 0 || version === "not detected") {
      return result("incomplete", "The CLT compiler, SDK, or version could not be verified. Repair the Command Line Tools installation before installing OMD.");
    }
    if (selected.code !== 0 || !activePath.startsWith("/")) {
      return result("selection", "Command Line Tools are installed, but macOS has no usable developer-tools selection. Select the installed tools, then check again.");
    }
    if (!brew) return result("ready", "The CLT compiler and SDK are available. Install Homebrew next, then check the tools again.");
    const [config, doctor] = await Promise.all([
      this.toolProbe(brew, ["config"], signal, 8_000),
      this.toolProbe(brew, ["doctor", "check_clt_minimum_version", "check_clt_up_to_date", "check_if_xcode_needs_clt_installed", "check_xcode_license_approved"], signal, 8_000),
    ]);
    const output = [config?.stdout, config?.stderr, doctor?.stdout, doctor?.stderr].filter(Boolean).join("\n");
    // Keep diagnostic copies focused; never include the full Homebrew environment.
    const issues = output.split(/\r?\n/u).filter((line) => /Command Line Tools|Xcode alone|license|Symbol not found|CoreDevice|libxcodebuildLoader|dlopen/iu.test(line));
    if (issues.length) diagnostics += `\nHomebrew: ${issues.slice(0, 6).join("\n").slice(0, 1_200)}`;
    if (/Command Line Tools[^\n]*(?:outdated|too old)/iu.test(output)) {
      const targetVersion = output.match(/download (?:the )?Command Line Tools for Xcode (\d+(?:\.\d+){0,2})/iu)?.[1];
      return result("outdated", targetVersion
        ? `Homebrew recommends Command Line Tools for Xcode ${targetVersion}. Check macOS compatibility below, install the update, then check again.`
        : "Homebrew reports that your Command Line Tools need an update. Install a version compatible with your macOS, then check again.");
    }
    const loaderIssue = /Symbol not found|libxcodebuildLoader|CoreDevice|dlopen|(?:Xcode[^\n]*license|license[^\n]*Xcode)/iu.test(output);
    if (activePath.replace(/\/+$/u, "") !== root && loaderIssue) {
      return result("selection", "CLT works, but the selected Xcode tools report a license or loading error. Select the working Command Line Tools for this installation.");
    }
    if (loaderIssue) return result("failed", "Homebrew encountered a developer-tools loading or license error. Finish any active installation, then follow the steps below.");
    if (/^CLT:\s*N\/A\s*$/imu.test(output) || /^Clang:\s*N\/A\s*$/imu.test(output) || /Xcode alone is not sufficient/iu.test(output)) {
      return result("incomplete", "The CLT files exist, but Homebrew cannot use them yet. Repair the installation, then check again.");
    }
    const updateAvailable = /newer Command Line Tools release/iu.test(output);
    if (!config || !doctor || config.code !== 0 || (doctor.code !== 0 && !updateAvailable) || !/^CLT:\s*\d/mu.test(config.stdout) || signal?.aborted || /^Error:/imu.test(output)) {
      return result("unknown", "CLT files are available, but Homebrew's check did not finish successfully. Retry the check before continuing.");
    }
    const displayVersion = version.split(".").slice(0, 2).join(".");
    if (updateAvailable) return result("ready", `Command Line Tools ${displayVersion} work. A newer release is recommended; you can continue with Install OMD below.`);
    return result("ready", `Command Line Tools ${displayVersion} are available. Continue with Install OMD below.`);
  }

  private async showDeveloperTools(container: HTMLElement, brew: string | null): Promise<void> {
    this.installButton?.setDisabled(true);
    this.toolsController?.abort();
    const controller = new AbortController();
    this.toolsController = controller;
    container.empty();
    container.createEl("p", { text: "Checking Command Line Tools…", attr: { role: "status", "aria-live": "polite" } });
    const check = await this.inspectDeveloperTools(brew, controller.signal);
    if (this.closed || controller.signal.aborted || this.toolsController !== controller) return;
    const blocked = check.state !== "ready" && check.state !== "unknown";
    this.installButton?.setDisabled(!brew || blocked);
    container.empty();
    const titles: Record<DeveloperToolsState, string> = {
      ready: "Command Line Tools ready", missing: "Install Command Line Tools", incomplete: "Repair Command Line Tools",
      outdated: "Update Command Line Tools", selection: "Select Command Line Tools", failed: "Developer tools need attention", unknown: "Tool check needs another look",
    };
    const report = container.createDiv({ cls: blocked ? "omd-setup-tool-result is-warning" : "omd-setup-tool-result" });
    report.createEl("h3", { text: titles[check.state] });
    report.createEl("p", { text: check.message, attr: { role: "status", "aria-live": "polite" } });
    if (blocked) this.showToolsRepair(report, check.state);
    new Setting(report).addButton((button) => {
      button.setButtonText("Check tools again").onClick(() => this.showDeveloperTools(container, brew));
      if (blocked && check.state !== "missing" && check.state !== "selection") button.setCta();
    });
    const details = report.createEl("details", { cls: "omd-setup-help omd-setup-diagnostics" });
    details.createEl("summary", { text: "Technical details" });
    this.addCopyCommand(details, check.diagnostics, "Copy diagnostics");
  }

  private showToolsRepair(container: HTMLElement, state: DeveloperToolsState): void {
    const steps = container.createEl("ol", { cls: "omd-setup-repair-steps" });
    if (state === "missing" || state === "selection") {
      const first = steps.createEl("li");
      first.createEl("p", { text: state === "missing"
        ? "Copy this command and run it in Terminal. In the macOS dialog, choose Install, accept the license, and wait for Done."
        : "Copy this command and run it in Terminal. Enter your Mac administrator password if asked; the password will not appear as you type." });
      this.addCopyCommand(first, state === "missing" ? "xcode-select --install" : "sudo xcode-select --switch /Library/Developer/CommandLineTools", "Copy repair command", true);
    } else {
      const updateSettings = ["System Settings", "General", "Software Update"].join(" → ");
      steps.createEl("li", { text: `Let any installation finish. Open ${updateSettings} and install the available Command Line Tools update.` });
    }
    if (state !== "selection") {
      const download = steps.createEl("li");
      download.createEl("p", { text: "If no update is offered, or macOS says the tools are already installed, download a compatible Command Line Tools for Xcode package from Apple. Open its .dmg, then run the .pkg installer. Apple ID sign-in may be required." });
      download.createEl("a", { text: "Apple's Command Line Tools downloads", href: "https://developer.apple.com/download/all/?q=Command%20Line%20Tools" });
      download.createEl("a", { text: "Check compatible versions", href: "https://developer.apple.com/support/xcode/" });
    }
    steps.createEl("li", { text: "Return here after installation finishes. Check tools again verifies the repair; once ready, install OMD below." });
  }

  private addCopyCommand(container: HTMLElement, command: string, label: string, primary = false): void {
    const row = container.createDiv({ cls: "omd-setup-command" });
    row.createEl("pre").createEl("code", { text: command });
    const status = container.createEl("p", { cls: "omd-setup-copy-status", attr: { role: "status", "aria-live": "polite" } });
    new Setting(row).addButton((button) => {
      button.setButtonText(label);
      if (primary) button.setCta();
      button.onClick(async () => {
        try {
          await navigator.clipboard.writeText(command);
          if (this.closed) return;
          button.setButtonText("Copied");
          status.setText(label === "Copy diagnostics" ? "Diagnostics copied. Review them before sharing." : "Command copied. Paste it into Terminal and press Return.");
        } catch {
          if (!this.closed) status.setText("Copy failed. Select and copy the text above.");
        }
      });
    });
  }
}
