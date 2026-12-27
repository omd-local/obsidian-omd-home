import { ButtonComponent, Modal, Setting } from "obsidian";
import type OmdHomePlugin from "./main";
import { spawnProcess, type SpawnResult } from "./omd-bridge";
import { findHomebrew, OMD_INSTALL_GUIDE_URL } from "./omd-discovery";

type DeveloperToolsState = "ready" | "missing" | "incomplete" | "outdated" | "selection" | "unknown";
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
  private installInstructions: HTMLElement | null = null;
  private engineReady = false;

  constructor(private readonly plugin: OmdHomePlugin) {
    super(plugin.app);
  }

  onOpen(): void {
    this.closed = false;
    this.generation += 1;
    this.checkingHomebrew = false;
    this.installButton = null;
    this.installInstructions = null;
    this.engineReady = false;
    const generation = this.generation;
    this.contentEl.empty();
    this.modalEl.addClass("omd-setup-modal");
    this.setTitle("Download OMD engine");
    const content = this.contentEl.createDiv({ cls: "omd-setup-content" });
    content.createEl("p", {
      cls: "omd-modal-intro",
      text: process.platform === "darwin"
        ? "Save webpages and files as Markdown. First, check whether OMD is already installed. Install it only if needed."
        : "Install the local converter to save webpages and files as Markdown, then return here to check the connection.",
    });
    const instructions = content.createDiv({ cls: "omd-setup-steps" });
    const status = content.createEl("p", { cls: "omd-setup-status", attr: { role: "status", "aria-live": "polite" } });
    const footer = content.createDiv({ cls: "omd-setup-footer" });
    let checking = false;
    let installationShown = false;
    let connectionButton: ButtonComponent;
    const checkConnection = async (): Promise<void> => {
      if (checking || this.closed || generation !== this.generation) return;
      checking = true;
      connectionButton.setDisabled(true).setButtonText("Checking…");
      status.setText("Checking OMD…");
      try {
        const ready = await this.plugin.checkEnrichmentCapability(true);
        if (this.closed || generation !== this.generation) return;
        this.engineReady = ready;
        status.setText(ready ? "OMD ready. You can capture a webpage now." : this.plugin.enrichmentCapability.message);
        if (ready) {
          this.toolsController?.abort();
          this.installButton = null;
          this.installInstructions = null;
          instructions.empty();
          instructions.createEl("p", { text: "Your existing OMD engine is connected. No additional installation is needed." });
          this.setTitle("OMD engine ready");
          connectionButton.setCta();
        }
      } catch {
        if (this.closed || generation !== this.generation) return;
        status.setText("Could not check OMD. Retry the connection check, or use the installation guidance below if OMD is not installed.");
      } finally {
        if (!this.closed && generation === this.generation) {
          checking = false;
          connectionButton.setDisabled(false).setButtonText(this.engineReady ? "Capture URL or file" : "Check OMD connection");
          if (!this.engineReady && !installationShown) {
            installationShown = true;
            if (process.platform === "darwin") {
              this.showCompanion(instructions);
            } else {
              instructions.createEl("a", { text: "Install OMD using the CLI quick start", href: OMD_INSTALL_GUIDE_URL });
              instructions.createEl("p", { text: "Follow the instructions for your system, then return here." });
            }
          }
        }
      }
    };
    new Setting(footer).setName("OMD connection").addButton((button) => {
      connectionButton = button;
      button.setButtonText("Check OMD connection").onClick(async () => {
        if (this.engineReady) {
          this.close();
          this.plugin.openCaptureModal();
          return;
        }
        await checkConnection();
      });
    });
    void checkConnection();
  }

  onClose(): void {
    this.closed = true;
    this.generation += 1;
    this.toolsController?.abort();
    this.toolsController = null;
  }

  private showCompanion(container: HTMLElement): void {
    container.createEl("p", {
      text: "Install OMD Companion once. Choose the capture and calendar option in its installer. It reuses compatible OMD or uses Homebrew when OMD is missing. The calendar-only option needs no Homebrew or developer tools.",
    });
    new Setting(container).addButton((button) => button
      .setButtonText("Install OMD Companion")
      .setCta()
      .onClick(() => this.plugin.openCompanionInstallGuide()));
    container.createEl("p", { text: "When installation finishes, return here and check the OMD connection below. The plugin does not install or update external components." });
    const alternatives = container.createEl("details");
    alternatives.createEl("summary", { text: "Other install options" });
    const advanced = alternatives.createDiv({ cls: "omd-setup-steps" });
    let shown = false;
    alternatives.addEventListener("toggle", () => {
      if (!alternatives.open || shown || this.closed) return;
      shown = true;
      void this.showHomebrew(advanced);
    });
  }

  private async showHomebrew(container: HTMLElement): Promise<void> {
    if (this.checkingHomebrew || this.closed || this.engineReady) return;
    this.checkingHomebrew = true;
    const generation = this.generation;
    this.toolsController?.abort();
    container.empty();
    container.createEl("p", { text: "Checking Homebrew…" });
    const executable = await findHomebrew(spawnProcess);
    if (this.closed || this.engineReady || generation !== this.generation) return;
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
    this.installInstructions = install.createEl("p", { text: "Wait for the installation-tool check above. Copying a command does not run it." });
    this.installButton = this.addCopyCommand(install, "brew install omd-local/omd/omd", "Copy install command")
      .setDisabled(true);
    install.createEl("p", { text: "Run this command in Terminal to confirm installation:" });
    this.addCopyCommand(install, "omd --version", "Copy version command");
    const help = container.createEl("details", { cls: "omd-setup-help" });
    help.createEl("summary", { text: "Installation help" });
    help.createEl("p", {
      text: "If Terminal cannot find brew, finish Homebrew's next steps. A downloaded bottle or an install requested message does not mean OMD is installed. After fixing a tool issue, check the tools again above, then rerun the OMD install command.",
    });
    help.createEl("a", { text: "Homebrew installation requirements", href: "https://docs.brew.sh/Installation" });
    help.createEl("a", { text: "Apple's Command Line Tools instructions", href: "https://developer.apple.com/documentation/xcode/installing-the-command-line-tools" });
  }

  private sanitizeToolDiagnostics(value: string): string {
    return value
      // eslint-disable-next-line no-control-regex -- Strip ANSI escapes from terminal output.
      .replace(/\x1b\[[0-9;]*[A-Za-z]/gu, "")
      .replace(/(Authorization\s*:\s*)(?:Bearer\s+|Basic\s+)?[^\r\n]+/giu, "$1[redacted]")
      .replace(/(\b[\w-]*(?:token|api[_-]?key|password|secret|cookie)[\w-]*\s*[:=]\s*)[^\r\n]+/giu, "$1[redacted]")
      .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/giu, "$1[redacted]@")
      .replace(/([?&](?:token|key|api_key|password|secret)=)[^&\s]+/giu, "$1[redacted]")
      .replace(/\/(?:Users|home)\/[^/\s]+/gu, "/[home]")
      .slice(0, 1_800);
  }

  private async toolProbe(command: string, args: string[], signal?: AbortSignal, timeoutMs = 2_000, diagnostics: string[] = []): Promise<SpawnResult | null> {
    const label = `${command} ${args.join(" ")}`;
    try {
      const result = await spawnProcess(command, args, {
        signal, shell: false, timeoutMs, maxStdoutChars: 16_384, maxStderrChars: 16_384,
      });
      if (result.code !== 0 || result.stderr.trim()) {
        const output = result.stderr.trim() || (args[0] === "config"
          ? result.stdout.split(/\r?\n/u).filter((line) => /^(?:Error:|Warning:)|invalid active developer path|permission denied/iu.test(line)).join("\n")
          : result.stdout.trim());
        diagnostics.push(this.sanitizeToolDiagnostics(`Command: ${label}\nExit code: ${result.code}\n${output || "No error details returned."}`));
      }
      return result;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The probe did not complete.";
      const outcome = /timed?\s*out|timeout/iu.test(detail) ? `Timed out (limit ${timeoutMs} ms)` : "Check unavailable";
      diagnostics.push(this.sanitizeToolDiagnostics(`Command: ${label}\nResult: ${outcome}\n${detail}`));
      return null;
    }
  }

  private async inspectDeveloperTools(brew: string | null, signal?: AbortSignal): Promise<DeveloperToolsCheck> {
    const root = "/Library/Developer/CommandLineTools";
    const probeDiagnostics: string[] = [];
    const probe = (command: string, args: string[], timeoutMs = 2_000) =>
      this.toolProbe(command, args, signal, timeoutMs, probeDiagnostics);
    const [file, receipt, selected, sdk] = await Promise.all([
      probe("/bin/test", ["-x", `${root}/usr/bin/clang`]),
      probe("/usr/sbin/pkgutil", ["--pkg-info=com.apple.pkg.CLTools_Executables"]),
      probe("/usr/bin/xcode-select", ["--print-path"]),
      probe("/bin/test", ["-d", `${root}/SDKs/MacOSX.sdk`]),
    ]);
    const version = receipt?.stdout.match(/^version:\s*(\S+)/mu)?.[1] ?? "not detected";
    const activePath = selected?.code === 0 ? selected.stdout.trim() : "not selected";
    let diagnostics = `CLT: ${version}\nSelected tools: ${activePath}\nCLT compiler: ${file?.code === 0 ? "found" : file ? "missing" : "check unavailable"}\nCLT SDK: ${sdk?.code === 0 ? "found" : sdk ? "missing" : "check unavailable"}`;
    const result = (state: DeveloperToolsState, message: string): DeveloperToolsCheck => ({
      state, message, diagnostics: [this.sanitizeToolDiagnostics(diagnostics), ...probeDiagnostics].join("\n\n").slice(0, 6_000),
    });
    if (!file || !receipt || !selected || !sdk || signal?.aborted) {
      return result("unknown", "The tool check did not finish. Check again, or open Installation help below for the manual checks.");
    }
    if (file.code !== 0) {
      return receipt.code === 0
        ? result("incomplete", "macOS has an installation record, but the CLT compiler is missing. Finish or repair the installation before installing OMD.")
        : result("missing", "This Homebrew route installs OMD from its source package and needs Apple's Command Line Tools. Install the tools first; the full Xcode app is not needed for this route.");
    }
    const compiler = await probe(`${root}/usr/bin/clang`, ["--version"]);
    diagnostics += `\nCompiler: ${compiler?.stdout.split(/\r?\n/u)[0] || "could not start"}`;
    if (!compiler || signal?.aborted) return result("unknown", "The compiler check did not finish. Check the tools again after any installer has finished.");
    if (compiler.code !== 0 || !/\bclang version\s+\d/iu.test(compiler.stdout) || sdk.code !== 0 || receipt.code !== 0 || version === "not detected") {
      return result("incomplete", "The CLT compiler, SDK, or version could not be verified. Repair the Command Line Tools installation before installing OMD.");
    }
    if (selected.code !== 0 || !activePath.startsWith("/")) {
      return result("selection", "Command Line Tools are installed, but macOS has no usable developer-tools selection. Select the installed tools, then check again.");
    }
    if (activePath.replace(/\/+$/u, "") !== root) {
      const directory = await probe("/bin/test", ["-d", activePath]);
      if (!directory) return result("unknown", "The selected tools could not be checked. Retry, or use the manual installation command below; installation has not been verified.");
      if (directory.code !== 0) return result("selection", "The selected developer-tools directory no longer exists. The CLT compiler and SDK work; select these installed tools for the Homebrew installation.");
    }
    if (!brew) return result("ready", "The CLT compiler and SDK are available. Install Homebrew next, then check the tools again.");
    const [config, doctor] = await Promise.all([
      probe(brew, ["config"], 8_000),
      probe(brew, ["doctor", "check_clt_minimum_version", "check_clt_up_to_date", "check_if_xcode_needs_clt_installed"], 8_000),
    ]);
    const output = [config?.stdout, config?.stderr, doctor?.stdout, doctor?.stderr].filter(Boolean).join("\n");
    // Keep diagnostic copies focused; never include the full Homebrew environment.
    const issues = output.split(/\r?\n/u).filter((line) => /Command Line Tools|Xcode alone|license|Symbol not found|CoreDevice|libxcodebuildLoader|dlopen/iu.test(line));
    if (issues.length) diagnostics += `\nHomebrew: ${this.sanitizeToolDiagnostics(issues.slice(0, 6).join("\n")).slice(0, 1_200)}`;
    if (/invalid active developer path|unable to get active developer directory/iu.test(output)) {
      return result("selection", "Homebrew cannot use the selected developer-tools path. The CLT compiler and SDK work; select these installed tools, then check again.");
    }
    const licenseIssue = /(?:Xcode[^\n]*license|license[^\n]*Xcode)/iu.test(output);
    const loaderIssue = /Symbol not found|libxcodebuildLoader|CoreDevice|dlopen/iu.test(output);
    if (activePath.replace(/\/+$/u, "") !== root && (licenseIssue || loaderIssue)) {
      return result("selection", "The CLT compiler and SDK work, but the selected Xcode tools report a license or loading error. This route does not need the full Xcode app. Select the working Command Line Tools for this installation.");
    }
    if (licenseIssue || loaderIssue) return result("unknown", "The CLT compiler and SDK work, but Homebrew reported an Xcode license or loading error. This route does not need the full Xcode app. Retry the check, or use the manual installation command below and share the diagnostics if Terminal still refuses to install.");
    if (/Command Line Tools[^\n]*(?:outdated|too old)/iu.test(output)) {
      const targetVersion = output.match(/download (?:the )?Command Line Tools for Xcode (\d+(?:\.\d+){0,2})/iu)?.[1];
      return result("outdated", targetVersion
        ? `Homebrew recommends Command Line Tools for Xcode ${targetVersion}. Check macOS compatibility below, install the update, then check again.`
        : "Homebrew reports that your Command Line Tools need an update. Install a version compatible with your macOS, then check again.");
    }
    if (/^CLT:\s*N\/A\s*$/imu.test(output) || /^Clang:\s*N\/A\s*$/imu.test(output) || /Xcode alone is not sufficient/iu.test(output)) {
      return result("incomplete", "The CLT files exist, but Homebrew cannot use them yet. Repair the installation, then check again.");
    }
    const updateAvailable = /newer Command Line Tools release/iu.test(output);
    if (!config || !doctor || config.code !== 0 || (doctor.code !== 0 && !updateAvailable) || !/^CLT:\s*\d/mu.test(config.stdout) || signal?.aborted || /^Error:/imu.test(output)) {
      return result("unknown", "The Homebrew tool check could not be completed. Retry the check, or use the manual installation command below. Installation has not been verified; if Terminal reports an error, use Copy diagnostics to help investigate.");
    }
    const displayVersion = version.split(".").slice(0, 2).join(".");
    if (updateAvailable) return result("ready", `Command Line Tools ${displayVersion} work. A newer release is recommended; you can continue with Install OMD below.`);
    return result("ready", `Command Line Tools ${displayVersion} are available. Continue with Install OMD below.`);
  }

  private async showDeveloperTools(container: HTMLElement, brew: string | null): Promise<void> {
    if (this.closed || this.engineReady) return;
    this.installButton?.setDisabled(true).removeCta();
    this.installInstructions?.setText("Wait for the installation-tool check above. Copying a command does not run it.");
    this.toolsController?.abort();
    const controller = new AbortController();
    this.toolsController = controller;
    container.empty();
    container.createEl("p", { text: "Checking Command Line Tools…", attr: { role: "status", "aria-live": "polite" } });
    const check = await this.inspectDeveloperTools(brew, controller.signal);
    if (this.closed || this.engineReady || controller.signal.aborted || this.toolsController !== controller) return;
    const blocked = check.state !== "ready" && check.state !== "unknown";
    this.installButton?.setDisabled(!brew || blocked);
    if (check.state === "ready" && brew) this.installButton?.setCta();
    else this.installButton?.removeCta();
    this.installInstructions?.setText(check.state === "ready" && brew
      ? "Copy this command, paste it into Terminal and press Return. Wait until it finishes, then check the OMD connection below."
      : check.state === "unknown" && brew
        ? "Manual installation (tool check not verified): you can copy this command and try it in Terminal, or retry the tool check above. Return here to check the OMD connection after installation."
        : "Complete the required setup above, then check the tools again. Copying a command does not install OMD.");
    container.empty();
    const titles: Record<DeveloperToolsState, string> = {
      ready: "Command Line Tools ready", missing: "Install Command Line Tools", incomplete: "Repair Command Line Tools",
      outdated: "Update Command Line Tools", selection: "Select Command Line Tools", unknown: "Tool check needs another look",
    };
    const report = container.createDiv({ cls: `omd-setup-tool-result${blocked ? " is-warning" : check.state === "ready" ? " is-ready" : ""}` });
    report.createEl("h3", { text: titles[check.state] });
    report.createEl("p", { text: check.message, attr: { role: "status", "aria-live": "polite" } });
    if (blocked) this.showToolsRepair(report, check.state);
    const toolsButton = new ButtonComponent(report.createDiv({ cls: "omd-setup-tool-actions" }))
      .setButtonText("Check tools again").onClick(() => this.showDeveloperTools(container, brew));
    if (check.state === "unknown" || (blocked && check.state !== "missing" && check.state !== "selection")) toolsButton.setCta();
    const details = report.createEl("details", { cls: "omd-setup-help omd-setup-diagnostics" });
    details.createEl("summary", { text: "Technical details" });
    this.addCopyCommand(details, check.diagnostics, "Copy diagnostics");
  }

  private showToolsRepair(container: HTMLElement, state: DeveloperToolsState): void {
    const steps = container.createEl("ol", { cls: "omd-setup-repair-steps" });
    if (state === "missing" || state === "selection") {
      const first = steps.createEl("li");
      first.createEl("p", { text: state === "missing"
        ? "Copy this command and run it in Terminal. In the macOS dialog, choose Install, review the Command Line Tools License Agreement, and wait for Done after accepting it. The full Xcode app is not required."
        : "Copy this command and run it in Terminal to change this Mac's active developer-tools selection to the verified Command Line Tools. This affects other developer tools on your Mac. Enter your administrator password if asked; the password will not appear as you type." });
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

  private addCopyCommand(container: HTMLElement, command: string, label: string, primary = false): ButtonComponent {
    const row = container.createDiv({ cls: "omd-setup-command" });
    row.createEl("pre").createEl("code", { text: command });
    const status = container.createEl("p", { cls: "omd-setup-copy-status", attr: { role: "status", "aria-live": "polite" } });
    const button = new ButtonComponent(row).setButtonText(label);
    if (primary) button.setCta();
    button.onClick(async () => {
      status.setText("");
      try {
        await navigator.clipboard.writeText(command);
        if (this.closed) return;
        status.setText(label === "Copy diagnostics"
          ? "Diagnostics copied. Review them before sharing."
          : "Command copied. Paste it into Terminal and press Return.");
      } catch {
        if (!this.closed) status.setText(label === "Copy diagnostics"
          ? "Copy failed. Select and copy the text above."
          : "Copy failed. Select and copy the command above.");
      }
    });
    return button;
  }
}
