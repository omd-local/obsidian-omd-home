import { App, ButtonComponent, Notice, Platform, PluginSettingTab, requireApiVersion, Setting, TextComponent } from "obsidian";
import { formatDisplayTime } from "./display-time.ts";
import {
  AI_PROVIDER_VALUES,
  DEFAULT_AI_MODELS,
  answerModelOptionLabel,
  aiProviderDestination,
  aiProviderEnvVar,
  aiProviderLabel,
  isCloudAiProvider,
  isHostedApiProvider,
  isStoredAiProvider,
  modelIsCloudBacked,
  modelIsVerifiedOllamaCloud,
  normalizeAiModelMemory,
  providerSetupDescription,
  type AiModelMemory,
} from "./ai-provider.ts";
import { canOpenOllamaDesktopApp } from "./ollama-app";
import type OmdHomePlugin from "./main";
import type { ExternalCalendarDescriptor } from "./model";
import {
  buildModelSelectorState,
  classifyEmbeddingSetup,
  describeLocalCompletionCatalog,
  localModelNamesMatch,
  localWritingModelIsSelectable,
  localWritingModelOptionLabel,
  modelSupportsEmbedding,
  normalizeLocalOllamaHost,
  textModelInstallGuidance,
} from "./local-ai-readiness";
import type {
  HostedAiProvider,
  LocalAiModelEntry,
  LocalAiWorkflowDisplayState,
  LocalAiWorkflowId,
  StoredAiProvider,
} from "./ollama-local-types";
import { isAutomaticOmdExecutable, omdInstallInstructions } from "./omd-discovery.ts";
import {
  OCR_LANGUAGE_PRESETS,
  missingInstalledOcrPacks,
  normalizeOcrLanguageSet,
  ocrLanguagePresetLabel,
  type CaptureAsrSetting,
} from "./capture-request.ts";
import { localFilePathFromDataTransfer, normalizeLocalAccessPath } from "./omnibox-utils.ts";
import { renderSocialCaptureGuideLinks } from "./social-capture-guide.ts";

const CUSTOM_OCR_DEFAULT_DESCRIPTION = "Advanced: enter up to eight installed Tesseract language pack ids joined with +. Script packs such as script/HanS are supported.";
const INVALID_CUSTOM_OCR_NOTICE = "Custom OCR must use up to eight safe Tesseract language pack ids joined with +.";
const CALENDAR_HELPER_INPUT_DEBOUNCE_MS = 300;

function disableUnavailableLocalModelOptions(selectEl: HTMLSelectElement, models: LocalAiModelEntry[]): void {
  const unavailableNames = new Set(
    models.filter((model) => !localWritingModelIsSelectable(model)).map((model) => model.name),
  );
  for (const option of Array.from(selectEl.options)) {
    if (!unavailableNames.has(option.value)) continue;
    option.disabled = true;
    option.title = "This downloaded model cannot be used for local text answers.";
  }
}

function disableIncompatibleHostedModelOptions(
  selectEl: HTMLSelectElement,
  models: LocalAiModelEntry[],
): void {
  const catalog = new Map(models.map((model) => [model.name, model]));
  for (const option of Array.from(selectEl.options)) {
    const model = catalog.get(option.value);
    if (!model || !model.answerCompatibility || model.answerCompatibility === "supported") continue;
    option.disabled = true;
    option.title = model.answerCompatibilityReason
      ?? "OMD has not verified this model for its structured answer contract.";
  }
}

export interface OmdHomeSettings {
  openOnLaunch: boolean;
  omdExecutable: string;
  pythonExecutable: string;
  pythonBridgePath: string;
  eventKitHelperPath: string;
  selectedCalendarIds: string[];
  defaultExternalCalendarId: string;
  aiProvider: StoredAiProvider;
  aiModel: string;
  aiModels: AiModelMemory;
  allowedCloudAnswerProviders: StoredAiProvider[];
  hybridRetrievalEnabled: boolean;
  embeddingModel: string;
  semanticRerankEnabled: boolean;
  localWritingModel: string;
  ollamaHost: string;
  capturePolish: boolean;
  captureSuggestLinksAndTags: boolean;
  captureOcrLanguage: string;
  captureAsrLanguage: CaptureAsrSetting;
  douyinCookiesPath: string;
  xhsCookiesPath: string;
  pinnedNotes: string[];
  welcomeGuideShown: boolean;
}

export const DEFAULT_SETTINGS: OmdHomeSettings = {
  openOnLaunch: true,
  omdExecutable: "omd",
  pythonExecutable: "",
  pythonBridgePath: "",
  eventKitHelperPath: "",
  selectedCalendarIds: [],
  defaultExternalCalendarId: "",
  aiProvider: "ollama",
  aiModel: "qwen3:4b-instruct",
  aiModels: { ...DEFAULT_AI_MODELS },
  allowedCloudAnswerProviders: [],
  hybridRetrievalEnabled: false,
  embeddingModel: "bge-m3",
  semanticRerankEnabled: false,
  localWritingModel: "qwen3:4b-instruct",
  ollamaHost: "http://localhost:11434",
  capturePolish: false,
  captureSuggestLinksAndTags: false,
  captureOcrLanguage: "eng",
  captureAsrLanguage: "auto-detect",
  douyinCookiesPath: "",
  xhsCookiesPath: "",
  pinnedNotes: [],
  welcomeGuideShown: false,
};

export class OmdHomeSettingTab extends PluginSettingTab {
  private readonly plugin: OmdHomePlugin;
  private readonly customModelModes = new Set<LocalAiWorkflowId>();
  private readonly customModelDrafts = new Map<string, string>();
  private readonly hostedCredentialDrafts = new Map<HostedAiProvider, string>();
  private settingsSaveQueue: Promise<void> = Promise.resolve();
  private localAiAdvancedExpanded = false;
  private recognitionDefaultsExpanded = false;
  private pendingLocalAiFocusKey: string | null = null;
  private localAiBusyFocusMoved = false;

  constructor(app: App, plugin: OmdHomePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  // Render callbacks share the same native controls with the pre-1.13 fallback.
  // Aliases make nested/advanced controls discoverable without running setup
  // checks or rendering DOM while Obsidian registers the settings search index.
  getSettingDefinitions() {
    return [
      {
        name: "Setup guide",
        aliases: ["Open setup guide", "First capture", "Installation"],
        render: (setting: Setting) => this.renderSetupGuide(this.prepareDefinitionContainer(setting)),
      },
      {
        name: "Capture and processing",
        aliases: [
          "OMD converter", "OMD ready", "OMD not found", "OMD check needed", "OMD needs attention",
          "Detect OMD", "Check again", "Install guide", "Update guide", "Copy install command",
          "Social capture access", "Douyin cookies", "Xiaohongshu / Rednote cookies", "Clear",
          "Recognition defaults", "Image text language", "Custom image text language", "Speech language", "Whisper", "Audio transcription",
          "No language preference", "Clear preference", "Auto-detect speech", "English", "Chinese",
          ...OCR_LANGUAGE_PRESETS.map(ocrLanguagePresetLabel),
          "Advanced OMD paths", "OMD executable override", "Python executable override", "OMD Home bridge override",
          "Use automatic", "Use bundled",
        ],
        render: (setting: Setting) => this.renderCaptureSection(this.prepareDefinitionContainer(setting)),
      },
      {
        name: "AI answers",
        aliases: [
          "Answer provider", "Answer model", "Answer setup", "Developer key", "Save & check", "Remove key", "Remove stored key",
          "Check setup", "Open Ollama app", "Save model", "Copy install command",
          ...AI_PROVIDER_VALUES.map(aiProviderLabel),
          ...AI_PROVIDER_VALUES.filter(isCloudAiProvider).map((provider) => `Allow ${aiProviderLabel(provider)} answers`),
          "Advanced AI controls", "Vault retrieval", "Keyword + semantic search", "Embedding model", "Semantic rerank",
          "Test semantic search", "Use keyword search", "Local writing tools", "Local writing model",
          "Ollama troubleshooting", "Ollama endpoint", "Save endpoint", "Use automatic",
        ],
        render: (setting: Setting) => this.renderLocalAiSection(this.prepareDefinitionContainer(setting, "omd-settings-local-ai")),
      },
      {
        name: "Calendar",
        aliases: [
          "Apple Calendar unavailable", "Calendar connection", "Calendar helper unavailable", "Custom Calendar helper unavailable",
          "Update Calendar helper", "Calendar helper not checked", "Checking Calendar helper", "Refresh calendars", "Check helper",
          "Default calendar", "Selected calendars", "Advanced Calendar helper", "Helper override", "Use bundled",
          "Install OMD Companion", "Check setup", "Connect Apple Calendar", "Use automatic",
        ],
        render: (setting: Setting) => this.renderCalendarSection(this.prepareDefinitionContainer(setting, "omd-settings-calendar")),
      },
      {
        name: "Home",
        aliases: ["Open OMD Home on launch"],
        render: (setting: Setting) => this.renderHomeSettings(this.prepareDefinitionContainer(setting)),
      },
    ];
  }

  private prepareDefinitionContainer(setting: Setting, sectionClass?: string): HTMLElement {
    this.containerEl.addClass("omd-settings");
    const container = setting.settingEl;
    container.empty();
    container.removeClass("setting-item");
    container.addClass("omd-settings-section");
    if (sectionClass) container.addClass(sectionClass);
    return container;
  }

  // Obsidian <1.13 does not know about definitions. Walk the same renderers so
  // the supported 1.11.4 minimum does not gain a second, drifting settings UI.
  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("omd-settings");
    for (const definition of this.getSettingDefinitions()) definition.render(new Setting(containerEl));
  }

  private refreshSettings(): void {
    if (requireApiVersion("1.13.0")) this.update();
    else this.renderLegacySettings();
  }

  private renderSetupGuide(containerEl: HTMLElement): void {
    new Setting(containerEl)
      .setName("Setup guide")
      .setDesc("Read the current first-capture instructions without changing your welcome note.")
      .addButton((button) => button.setButtonText("Open setup guide")
        .onClick(() => this.plugin.openSetupGuide()));
  }

  private renderCaptureSection(containerEl: HTMLElement): void {
    new Setting(containerEl)
      .setName("Capture and processing")
      .setDesc("Connect OMD to save links and files as Markdown notes. Return to OMD Home after setup.")
      .setHeading().settingEl.addClass("omd-settings-heading");
    this.renderOmdSetup(containerEl);
  }

  private renderHomeSettings(containerEl: HTMLElement): void {
    new Setting(containerEl).setName("Home").setHeading().settingEl.addClass("omd-settings-heading");
    new Setting(containerEl)
      .setName("Open OMD Home on launch")
      .setDesc("Open the dashboard when Obsidian starts without closing restored tabs.")
      .setClass("omd-settings-toggle")
      .addToggle((toggle) => toggle.setValue(this.plugin.settings.openOnLaunch).onChange(async (value) => {
        this.plugin.settings.openOnLaunch = value;
        await this.saveSettingsInOrder();
      }));
  }

  private renderCalendarSection(container: HTMLElement): void {
    container.empty();
    new Setting(container).setName("Calendar").setHeading().settingEl.addClass("omd-settings-heading");
    if (!Platform.isMacOS) {
      new Setting(container)
        .setName("Apple Calendar unavailable")
        .setDesc("Apple Calendar integration is supported on macOS only. Markdown events remain available on every device.");
      return;
    }

    new Setting(container)
      .setName("Calendar permission")
      .setDesc("macOS requires full access to read events. OMD Home lists calendar names and sources so you can choose calendars for display and sync. Linked-event checks and recreate recovery may inspect other calendars to find moved events or avoid duplicates. Your selection is an OMD Home rule, not a macOS permission limit.");

    const initialHelper = calendarHelperPresentation(
      this.plugin.settings.eventKitHelperPath,
      this.plugin.resolvedEventKitHelperPath(),
      this.plugin.hasEventKitHelper(),
      false,
      this.plugin.calendarHelperDiscovery().status === "incompatible" ? "incompatible" : this.plugin.calendarHelperProtocolStatus,
      this.plugin.calendarHelperDiscovery().status,
    );
    let helperAction = initialHelper.action;
    let refreshButton!: ButtonComponent;
    let companionInstallButton!: ButtonComponent;
    const connection = new Setting(container)
      .setName(initialHelper.connectionName)
      .setDesc(initialHelper.connectionDescription)
      .addButton((button) => {
        refreshButton = button;
        button
          .setButtonText(this.plugin.calendarLoading || this.plugin.calendarHelperChecking ? "Checking…" : initialHelper.buttonText)
          .setDisabled(this.plugin.calendarLoading || this.plugin.calendarHelperChecking)
          .onClick(async () => {
            // Keep the action the user clicked permission-free, even if an
            // external installer made the component available after rendering.
            if (helperAction === "discover") {
              this.plugin.checkCalendarCompanion();
              if (container.isConnected) this.renderCalendarSection(container);
              return;
            }
            if (helperAction === "verify") {
              button.setDisabled(true).setButtonText("Checking…");
              await this.plugin.checkCalendarHelperProtocol();
              if (container.isConnected) this.renderCalendarSection(container);
              return;
            }
            button.setDisabled(true).setButtonText("Loading…");
            await this.plugin.refreshExternalCalendars();
            if (container.isConnected) this.renderCalendarSection(container);
          });
      })
      .addButton((button) => {
        companionInstallButton = button;
        button.setButtonText("Install OMD Companion").onClick(() => this.plugin.openCompanionInstallGuide());
      })
      .addButton((button) => {
        button.setButtonText("Recheck after installation")
          .setDisabled(this.plugin.calendarLoading || this.plugin.calendarHelperChecking)
          .onClick(() => {
            this.plugin.checkCalendarCompanion(true);
            if (container.isConnected) this.renderCalendarSection(container);
          });
      });
    connection.settingEl.addClass("omd-settings-calendar-status");
    if (initialHelper.statusClass) connection.settingEl.addClass(initialHelper.statusClass);

    let calendarRefreshFeedback: HTMLElement | null = null;
    if (this.plugin.calendarFeedback) {
      calendarRefreshFeedback = container.createDiv({ cls: `omd-settings-feedback is-${this.plugin.calendarFeedback.tone}` });
      calendarRefreshFeedback.createEl("strong", { text: this.plugin.calendarFeedback.message });
      calendarRefreshFeedback.createSpan({ text: formatDisplayTime(this.plugin.calendarFeedback.at) });
    }

    const calendars = this.plugin.externalCalendars;
    const reconciledSettings = reconcileCalendarSelection(this.plugin.settings, calendars);
    if (
      reconciledSettings.defaultExternalCalendarId !== this.plugin.settings.defaultExternalCalendarId
      || reconciledSettings.selectedCalendarIds.join("\u0000") !== this.plugin.settings.selectedCalendarIds.join("\u0000")
    ) {
      this.plugin.settings = reconciledSettings;
      void this.saveSettingsInOrder();
    }

    if (!calendars.length) {
      container.createEl("p", {
        cls: "omd-settings-empty",
        text: this.plugin.calendarFeedback?.tone === "error"
          ? "Calendars are unavailable. Follow the message above, then check macOS Calendar permission if needed."
          : "Markdown events work without setup. To connect Apple Calendar, install the component if needed, then allow Calendar access if macOS asks.",
      });
    }
    for (const calendar of calendars) {
      new Setting(container)
        .setName(`${calendar.sourceTitle} / ${calendar.title}`)
        .setDesc(calendar.allowsModifications ? "Read and write" : "Read only")
        .setClass("omd-settings-toggle")
        .addToggle((toggle) => toggle
          .setValue(this.plugin.settings.selectedCalendarIds.includes(calendar.id))
          .onChange(async (enabled) => {
            const selected = new Set(this.plugin.settings.selectedCalendarIds);
            enabled ? selected.add(calendar.id) : selected.delete(calendar.id);
            this.plugin.settings = reconcileCalendarSelection({
              ...this.plugin.settings,
              selectedCalendarIds: [...selected],
            }, calendars);
            await this.saveSettingsInOrder();
            await this.plugin.refreshCalendarEvents();
            if (container.isConnected) this.renderCalendarSection(container);
          }));
    }

    const writable = calendars.filter(
      (calendar) => calendar.allowsModifications && this.plugin.settings.selectedCalendarIds.includes(calendar.id),
    );
    new Setting(container)
      .setName("Default calendar")
      .setDesc("New linked events use this calendar. Only selected writable calendars appear here.")
      .addDropdown((dropdown) => {
        dropdown.addOption("", "Choose a calendar");
        for (const calendar of writable) dropdown.addOption(calendar.id, `${calendar.sourceTitle} / ${calendar.title}`);
        dropdown.setValue(this.plugin.settings.defaultExternalCalendarId).onChange(async (value) => {
          this.plugin.settings = reconcileCalendarSelection({
            ...this.plugin.settings,
            defaultExternalCalendarId: value,
          }, calendars);
          await this.saveSettingsInOrder();
        });
      });

    const advanced = this.settingsDisclosure(
      container,
      "Advanced Calendar helper",
      "Leave this blank to detect OMD Companion automatically. Existing helpers installed beside the plugin are also supported. Set an absolute path only for development or recovery.",
    );
    advanced.toggleAttribute("open", Boolean(this.plugin.settings.eventKitHelperPath));
    let helperInput!: TextComponent;
    let useBundledButton!: ButtonComponent;
    let helperSaveTimer: number | null = null;
    let helperRevision = 0;
    const helperSetting = new Setting(advanced)
      .setName("Helper override")
      .setDesc(initialHelper.overrideDescription)
      .setClass("omd-settings-text")
      .addText((text) => {
        helperInput = text;
        text
          .setPlaceholder("Automatic detection")
          .setValue(this.plugin.settings.eventKitHelperPath)
          .onChange((value) => {
            const nextPath = value.trim();
            if (nextPath === this.plugin.settings.eventKitHelperPath) return;
            this.plugin.settings.eventKitHelperPath = nextPath;
            this.plugin.resetEventKitHelperCompatibility();
            this.plugin.calendarFeedback = null;
            calendarRefreshFeedback?.remove();
            calendarRefreshFeedback = null;
            const revision = ++helperRevision;
            if (helperSaveTimer !== null) window.clearTimeout(helperSaveTimer);
            updateHelperDisplay(Boolean(nextPath));
            helperSaveTimer = window.setTimeout(() => {
              helperSaveTimer = null;
              if (revision === helperRevision && container.isConnected) updateHelperDisplay(false);
              const finish = (): void => {
                if (revision === helperRevision && container.isConnected) updateHelperDisplay(false);
              };
              void this.saveSettingsInOrder().then(finish, finish);
            }, CALENDAR_HELPER_INPUT_DEBOUNCE_MS);
          });
      })
      .addButton((button) => {
        useBundledButton = button;
        button
          .setButtonText("Use automatic")
          .onClick(async () => {
            if (helperSaveTimer !== null) window.clearTimeout(helperSaveTimer);
            helperSaveTimer = null;
            helperRevision += 1;
            this.plugin.settings.eventKitHelperPath = "";
            this.plugin.resetEventKitHelperCompatibility();
            this.plugin.calendarFeedback = null;
            calendarRefreshFeedback?.remove();
            calendarRefreshFeedback = null;
            helperInput.setValue("");
            helperInput.inputEl.focus();
            updateHelperDisplay(false);
            await this.saveSettingsInOrder();
            if (container.isConnected) updateHelperDisplay(false);
          });
      });
    const helperFeedback = advanced.createDiv({ cls: "omd-settings-feedback" });
    helperFeedback.id = "omd-settings-calendar-helper-feedback";
    helperFeedback.setAttribute("aria-live", "polite");
    helperInput.inputEl.setAttribute("aria-describedby", helperFeedback.id);

    const updateHelperDisplay = (checking: boolean): void => {
      const presentation = calendarHelperPresentation(
        this.plugin.settings.eventKitHelperPath,
        this.plugin.resolvedEventKitHelperPath(),
        this.plugin.hasEventKitHelper(),
        checking,
        this.plugin.calendarHelperDiscovery().status === "incompatible" ? "incompatible" : this.plugin.calendarHelperProtocolStatus,
        this.plugin.calendarHelperDiscovery().status,
      );
      connection.setName(presentation.connectionName).setDesc(presentation.connectionDescription);
      helperAction = presentation.action;
      connection.settingEl.removeClass("is-ready", "is-unavailable");
      if (presentation.statusClass) connection.settingEl.addClass(presentation.statusClass);
      refreshButton
        .setButtonText(this.plugin.calendarLoading || this.plugin.calendarHelperChecking ? "Checking…" : presentation.buttonText)
        .setDisabled(this.plugin.calendarLoading || this.plugin.calendarHelperChecking || checking);
      const showInstall = !presentation.custom && (!this.plugin.hasEventKitHelper() || this.plugin.calendarHelperProtocolStatus === "incompatible");
      companionInstallButton.buttonEl.hidden = !showInstall;
      companionInstallButton.buttonEl.style.display = showInstall ? "" : "none";
      helperSetting.setDesc(presentation.overrideDescription);
      useBundledButton.buttonEl.hidden = !presentation.custom;
      useBundledButton.buttonEl.style.display = presentation.custom ? "" : "none";
      helperFeedback.empty();
      helperFeedback.removeClass("is-success", "is-error", "is-neutral");
      helperFeedback.hidden = presentation.feedback === null;
      helperInput.inputEl.removeAttribute("aria-invalid");
      if (presentation.feedback) {
        helperFeedback.addClass(`is-${presentation.feedback.tone}`);
        helperFeedback.setAttribute("role", presentation.feedback.tone === "error" ? "alert" : "status");
        helperFeedback.createEl("strong", { text: presentation.feedback.message });
        if (presentation.feedback.tone === "error") helperInput.inputEl.setAttribute("aria-invalid", "true");
      } else {
        helperFeedback.removeAttribute("role");
      }
    };
    updateHelperDisplay(false);
  }

  private renderLocalAiSection(section: HTMLElement): void {
    const container = section.querySelector<HTMLElement>(":scope > .omd-settings-ai-controls")
      ?? section.createDiv({ cls: "omd-settings-ai-controls" });
    container.empty();
    new Setting(container).setName("AI answers").setHeading().settingEl.addClass("omd-settings-heading");

    const provider = this.plugin.settings.aiProvider;
    const aiSetupBusy = this.plugin.aiSetupBusy();
    const providerSetting = new Setting(container)
      .setName("Answer provider")
      .setDesc(`Choose where @ questions are answered. ${providerSetupDescription(provider)}`)
      .addDropdown((dropdown) => {
        for (const value of AI_PROVIDER_VALUES) dropdown.addOption(value, aiProviderLabel(value));
        dropdown.setValue(provider).setDisabled(aiSetupBusy).onChange(async (value) => {
          await this.changeAnswerProvider(value);
        });
      });
    providerSetting.settingEl.addClass("omd-settings-model", "omd-settings-answer-provider");

    if (isCloudAiProvider(provider)) {
      const permission = new Setting(container)
        .setName(`Allow ${aiProviderLabel(provider)} answers`)
        .setDesc(`Allow @ answers to use ${aiProviderDestination(provider)} only while ${aiProviderLabel(provider)} is selected. Before every request, OMD Home shows the destination, model, and bounded evidence excerpts and asks you to approve sending them.`)
        .setClass("omd-settings-toggle")
        .addToggle((toggle) => toggle
          .setValue(this.plugin.settings.allowedCloudAnswerProviders.includes(provider))
          .setDisabled(aiSetupBusy)
          .onChange(async (enabled) => {
            await this.changeCloudAnswerPermission(provider, enabled);
          }));
      if (provider === "ollama-cloud") {
        permission.addButton((button) => button
          .setButtonText("Setup guide")
          .onClick(() => this.plugin.openCloudAiGuide()));
      }
      permission.settingEl.addClass("omd-settings-model", "omd-settings-cloud-permission");
    }

    if (isHostedApiProvider(provider)) this.hostedCredentialSetting(container, provider);
    this.answerModelSetting(container, provider);
    this.answerProviderStatusSetting(container, provider);
    if (isHostedApiProvider(provider)
      && (!this.plugin.hostedAiState || this.plugin.hostedAiState.provider !== provider
        || (!this.plugin.hostedAiState.credential && this.plugin.hostedAiState.checkedAt === undefined && !this.plugin.hostedAiState.activeAction))) {
      void this.plugin.ensureHostedCredentialState(provider).finally(() => {
        if (container.isConnected && this.plugin.settings.aiProvider === provider) {
          this.rerenderLocalAiSection();
        }
      });
    }

    // Keep the live region mounted so assistive technology can announce later action results.
    const feedback = section.querySelector<HTMLElement>(":scope > .omd-settings-ai-feedback")
      ?? section.createDiv({ cls: "omd-settings-ai-feedback" });
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    const updateFeedback = (): void => {
      const action = this.plugin.localAiFeedback;
      feedback.empty();
      feedback.className = "omd-settings-ai-feedback";
      if (!action) return;
      feedback.addClass("omd-settings-feedback", `is-${action.tone}`);
      feedback.createEl("strong", { text: action.message });
      feedback.createSpan({ text: formatDisplayTime(action.at) });
    };
    section.querySelector(":scope > .omd-settings-advanced")?.remove();
    const advanced = this.settingsDisclosure(
      section,
      "Advanced AI controls",
      "Configure vault retrieval, the local writing model, and Ollama troubleshooting.",
    );
    advanced.open = this.localAiAdvancedExpanded;
    advanced.addEventListener("toggle", () => {
      this.localAiAdvancedExpanded = advanced.open;
    });
    new Setting(advanced).setName("Vault retrieval").setHeading().settingEl.addClass("omd-settings-subheading");
    this.hybridRetrievalSetting(advanced);
    const embeddingSettings = advanced.createDiv();
    const updateEmbeddingSettings = (): void => {
      updateFeedback();
      embeddingSettings.empty();
      this.embeddingModelSetting(embeddingSettings);
    };
    updateEmbeddingSettings();
    new Setting(advanced)
      .setName("Semantic rerank")
      .setDesc("Reorder selected evidence with the local embedding model. Keyword search order is kept if reranking fails.")
      .setClass("omd-settings-toggle")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.semanticRerankEnabled)
        .setDisabled(aiSetupBusy || !this.plugin.settings.hybridRetrievalEnabled)
        .onChange(async (value) => {
          this.plugin.settings.semanticRerankEnabled = value;
          this.plugin.invalidateLocalAiState("retrieval");
          await this.saveSettingsInOrder();
        }));

    new Setting(advanced)
      .setName("Local writing tools")
      .setDesc("The capture dialog turns optional writing actions on or off. Choose the loopback Ollama model they share here. These actions never use the cloud answer provider.")
      .setHeading().settingEl.addClass("omd-settings-subheading");
    this.modelSetting(
      advanced,
      "Local writing model",
      "Used by optional Markdown polish and review-first link and tag proposals. The default is optional; choose any compatible local text model.",
      "localWritingModel",
      "enrichment",
    );
    new Setting(advanced).setName("Ollama troubleshooting").setHeading().settingEl.addClass("omd-settings-subheading");
    this.ollamaEndpointSetting(advanced, updateEmbeddingSettings);
  }

  private ollamaEndpointSetting(container: HTMLElement, updateEmbeddingSettings: () => void): void {
    const aiSetupBusy = this.plugin.aiSetupBusy();
    let endpointValidation: ((value: string, announceInvalid?: boolean) => boolean) | undefined;
    let saveEndpointButton!: ButtonComponent;
    let useAutomaticButton!: ButtonComponent;
    let validation: HTMLElement | null = null;
    let endpointDraft = this.plugin.settings.ollamaHost;
    let endpointValid = true;
    let endpointDirty = false;
    const updateAutomaticVisibility = (value: string): void => {
      useAutomaticButton?.buttonEl.toggleAttribute("hidden", value.trim() === DEFAULT_SETTINGS.ollamaHost);
    };
    const updateButtonState = (): void => {
      saveEndpointButton?.setDisabled(aiSetupBusy || !endpointValid || !endpointDirty);
    };
    const setValidationText = (value: string, reannounce = false): void => {
      if (!validation || (!reannounce && validation.textContent === value)) return;
      if (reannounce) validation.setText("");
      validation.setText(value);
    };
    const endpoint = new Setting(container)
      .setName("Ollama endpoint")
      .setDesc("Automatic uses http://localhost:11434. Manual endpoints may use localhost, 127.0.0.1, or [::1] with a custom port. Only Ollama addresses on this computer are allowed.")
      .setClass("omd-settings-text")
      .addText((text) => {
        const updateValidation = (value: string, announceInvalid = false): boolean => {
          const candidate = value.trim();
          updateAutomaticVisibility(candidate);
          try {
            const normalized = normalizeLocalOllamaHost(candidate);
            endpointDraft = normalized;
            endpointValid = true;
            endpointDirty = normalized !== this.plugin.settings.ollamaHost;
            endpoint.settingEl.removeClass("is-invalid");
            text.inputEl.removeAttribute("aria-invalid");
            validation?.setAttribute("role", "status");
            validation?.setAttribute("aria-live", "polite");
            setValidationText(endpointDirty ? "Valid local endpoint. Select Save endpoint to apply it." : "");
            updateButtonState();
            return true;
          } catch {
            endpointDraft = candidate;
            endpointValid = false;
            endpointDirty = false;
            endpoint.settingEl.addClass("is-invalid");
            text.inputEl.setAttribute("aria-invalid", "true");
            if (announceInvalid) {
              validation?.setAttribute("role", "alert");
              validation?.removeAttribute("aria-live");
            } else {
              validation?.removeAttribute("role");
              validation?.setAttribute("aria-live", "off");
            }
            setValidationText("Use http://localhost, http://127.0.0.1, or http://[::1] with an explicit port. Do not add credentials, a path, query, or fragment. The last valid endpoint remains saved.", announceInvalid);
            updateButtonState();
            return false;
          }
        };
        endpointValidation = updateValidation;
        text.inputEl.setAttribute("data-omd-ai-action", "ollama-endpoint-input");
        text.setValue(this.plugin.settings.ollamaHost).setDisabled(aiSetupBusy).onChange((value) => {
          updateValidation(value);
        });
        text.inputEl.addEventListener("blur", () => {
          if (!endpointValid) updateValidation(text.inputEl.value, true);
        });
      })
      .addButton((button) => {
        saveEndpointButton = button;
        button
          .setButtonText("Save endpoint")
          .setDisabled(true)
          .onClick(async () => {
            if (!endpointValidation?.(endpointDraft) || !endpointDirty) return;
            this.plugin.settings.ollamaHost = normalizeLocalOllamaHost(endpointDraft);
            this.plugin.invalidateLocalAiState("host", false);
            updateEmbeddingSettings();
            await this.saveSettingsInOrder();
            if (container.isConnected) {
              this.pendingLocalAiFocusKey = "ollama-endpoint-input";
              this.rerenderLocalAiSection();
            }
          });
      })
      .addButton((button) => {
        useAutomaticButton = button;
        button
          .setButtonText("Use automatic")
          .setDisabled(aiSetupBusy)
          .onClick(async () => {
            this.plugin.settings.ollamaHost = DEFAULT_SETTINGS.ollamaHost;
            this.plugin.invalidateLocalAiState("host", false);
            updateEmbeddingSettings();
            await this.saveSettingsInOrder();
            if (container.isConnected) {
              this.pendingLocalAiFocusKey = "ollama-endpoint-input";
              this.rerenderLocalAiSection();
            }
          });
      });
    validation = endpoint.settingEl.createDiv({ cls: "omd-settings-endpoint-validation" });
    validation.id = "omd-settings-endpoint-validation";
    validation.setAttribute("role", "status");
    endpoint.controlEl.querySelector<HTMLInputElement>("input")?.setAttribute("aria-describedby", validation.id);
    endpoint.settingEl.addClass("omd-settings-model", "omd-settings-endpoint");
    endpointValidation?.(this.plugin.settings.ollamaHost);
    updateAutomaticVisibility(this.plugin.settings.ollamaHost);
    updateButtonState();
  }

  private rerenderLocalAiSection(): void {
    this.refreshLocalAiSection();
  }

  refreshLocalAiSection(): void {
    const section = this.containerEl.querySelector<HTMLElement>(".omd-settings-local-ai");
    if (!section?.isConnected) return;
    this.renderLocalAiSection(section);
    const focusKey = this.pendingLocalAiFocusKey;
    const view = section.ownerDocument.defaultView;
    if (!focusKey || !view) return;
    view.setTimeout(() => {
      if (!section.isConnected || this.pendingLocalAiFocusKey !== focusKey) return;
      if (this.plugin.aiSetupBusy()) {
        if (this.localAiBusyFocusMoved) return;
        const status = section.querySelector<HTMLElement>(".omd-settings-ai-feedback");
        status?.setAttribute("tabindex", "-1");
        status?.focus({ preventScroll: true });
        this.localAiBusyFocusMoved = true;
        return;
      }
      const target = Array.from(section.querySelectorAll<HTMLElement>("[data-omd-ai-action]"))
        .find((element) => element.dataset.omdAiAction === focusKey && !element.hasAttribute("disabled"));
      target?.focus({ preventScroll: true });
      this.pendingLocalAiFocusKey = null;
      this.localAiBusyFocusMoved = false;
    }, 0);
  }

  private saveSettingsInOrder(): Promise<void> {
    const pending = this.settingsSaveQueue.then(() => this.plugin.saveSettings());
    this.settingsSaveQueue = pending.catch(() => {
      new Notice("Could not save settings. Your changes remain in this session. Try the change again.");
    });
    return pending;
  }

  private async changeAnswerProvider(value: string): Promise<boolean> {
    if (!isStoredAiProvider(value)) return false;
    const previousProvider = this.plugin.settings.aiProvider;
    if (value === previousProvider) return false;
    this.plugin.settings.aiModels[previousProvider] = this.plugin.settings.aiModel.trim();
    this.plugin.settings.aiProvider = value;
    this.plugin.settings.aiModel = this.plugin.settings.aiModels[value];
    this.customModelModes.delete("qa");
    this.plugin.invalidateLocalAiState("provider");
    this.rerenderLocalAiSection();
    const aiSetupRevision = this.plugin.aiSetupRevision();
    await this.saveSettingsInOrder();
    if (isHostedApiProvider(value)) await this.autoCheckHostedProvider(value, aiSetupRevision);
    return true;
  }

  private async autoCheckHostedProvider(provider: HostedAiProvider, aiSetupRevision: number): Promise<void> {
    await this.plugin.ensureHostedCredentialState(provider);
    if (this.plugin.settings.aiProvider !== provider) return;
    if (this.plugin.aiSetupRevision() !== aiSetupRevision) return;
    const state = this.plugin.hostedAiState?.provider === provider
      ? this.plugin.hostedAiState
      : null;
    if (state?.credential?.source !== "env" && state?.credential?.source !== "keychain") return;
    await this.runAiSetupAction(() => this.plugin.checkHostedAiConnection());
  }

  private async changeCloudAnswerPermission(provider: StoredAiProvider, enabled: boolean): Promise<boolean> {
    if (!isCloudAiProvider(provider) || this.plugin.settings.aiProvider !== provider) return false;
    const allowed = new Set(this.plugin.settings.allowedCloudAnswerProviders.filter(isCloudAiProvider));
    enabled ? allowed.add(provider) : allowed.delete(provider);
    this.plugin.settings.allowedCloudAnswerProviders = [...allowed];
    this.plugin.invalidateCloudAnswerConsent();
    this.rerenderLocalAiSection();
    await this.saveSettingsInOrder();
    new Notice(enabled
      ? `${aiProviderLabel(provider)} answers allowed. OMD Home will still ask before every request.`
      : `${aiProviderLabel(provider)} answers disabled. No new vault evidence will be sent to this provider.`);
    return true;
  }

  showRetrievalSettings(): void {
    this.localAiAdvancedExpanded = true;
    this.refreshSettings();
    const target = this.containerEl.querySelector<HTMLElement>(".omd-settings-embedding-model");
    target?.scrollIntoView({ block: "center" });
    (target?.querySelector<HTMLElement>("select:enabled, button:enabled") ?? target)?.focus({ preventScroll: true });
  }

  showAnswerModelSettings(): void {
    this.refreshSettings();
    const target = this.containerEl.querySelector<HTMLElement>(".omd-settings-answer-model");
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.querySelector<HTMLElement>("select, input, button")?.focus();
  }

  showLocalWritingSettings(): void {
    this.localAiAdvancedExpanded = true;
    this.refreshSettings();
    const target = this.containerEl.querySelector<HTMLElement>(".omd-settings-local-writing-model");
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.querySelector<HTMLElement>("select, input, button")?.focus();
  }

  showCaptureSettings(): void {
    const target = this.containerEl.querySelector<HTMLElement>(".omd-settings-omd-status");
    target?.scrollIntoView({ block: "center" });
    target?.querySelector<HTMLButtonElement>("button:enabled")?.focus({ preventScroll: true });
  }

  showRecognitionSettings(): void {
    this.recognitionDefaultsExpanded = true;
    this.refreshSettings();
    const target = this.containerEl.querySelector<HTMLElement>(".omd-settings-recognition");
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
    target?.querySelector<HTMLSelectElement>("select")?.focus();
  }

  private async runAiSetupAction<T>(action: () => Promise<T>, focusKey?: string): Promise<T> {
    const active = this.containerEl?.ownerDocument?.activeElement
      ?.closest<HTMLElement>("[data-omd-ai-action]") ?? null;
    this.pendingLocalAiFocusKey = focusKey ?? active?.dataset.omdAiAction ?? null;
    this.localAiBusyFocusMoved = false;
    const pending = action();
    this.rerenderLocalAiSection();
    try {
      return await pending;
    } finally {
      this.rerenderLocalAiSection();
    }
  }

  private hostedCredentialSetting(container: HTMLElement, provider: HostedAiProvider): void {
    const state = this.plugin.hostedAiState?.provider === provider ? this.plugin.hostedAiState : null;
    const aiSetupBusy = this.plugin.aiSetupBusy();
    const credential = state?.credential;
    const envVar = aiProviderEnvVar(provider);
    if (!Platform.isMacOS || credential?.keychainSupported === false) {
      const setting = new Setting(container)
        .setName("Developer key")
        .setDesc(credential?.source === "env"
          ? `Using ${credential.envVar || envVar} from the OMD environment. Consumer subscriptions do not include API usage.`
          : `Set ${envVar} before starting Obsidian, then run Check setup. In-app saving appears only when macOS Keychain is available. Consumer subscriptions do not include API usage.`);
      setting.settingEl.addClass("omd-settings-model", "omd-settings-secret");
      return;
    }
    const savedDraft = this.hostedCredentialDrafts.get(provider) ?? "";
    const setting = new Setting(container)
      .setName("Developer key")
      .setDesc(credential?.source === "env"
        ? credential.keychainPresent
          ? `Using ${credential.envVar} from the OMD environment. A separate stored Keychain key is present and can be removed below. Consumer subscriptions do not include API usage.`
          : `Using ${credential.envVar} from the OMD environment. Consumer subscriptions do not include API usage.`
        : credential?.source === "keychain"
          ? "Saved in macOS Keychain. Consumer subscriptions do not include API usage."
          : `Paste a developer API key to save it in macOS Keychain, or set ${envVar} before starting Obsidian. The key is never stored in plugin settings. Consumer subscriptions do not include API usage.`);
    setting.settingEl.addClass("omd-settings-text");
    const secret = new TextComponent(setting.controlEl)
      .setValue(savedDraft)
      .setPlaceholder(credential?.source === "keychain" ? "Key saved" : "Paste API key")
      .setDisabled(aiSetupBusy)
      .onChange((value) => {
        if (value) this.hostedCredentialDrafts.set(provider, value);
        else this.hostedCredentialDrafts.delete(provider);
      });
    secret.inputEl.type = "password";
    secret.inputEl.autocomplete = "off";
    setting.addButton((button) => {
      button.buttonEl?.setAttribute("data-omd-ai-action", "hosted-key-save");
      return button.setButtonText(state?.activeAction === "save-key"
        ? "Saving…"
        : state?.activeAction === "check-connection"
          ? "Checking…"
          : "Save & check")
      .setDisabled(aiSetupBusy)
      .onClick(async () => {
        const submittedDraft = this.hostedCredentialDrafts.get(provider) ?? "";
        if (!submittedDraft.trim()) return void new Notice("Paste a developer key first.");
        let saved = false;
        try {
          saved = await this.runAiSetupAction(() => this.plugin.saveHostedApiKey(submittedDraft), "hosted-key-save");
        } catch {
          // The plugin records and surfaces the safe provider error.
        }
        if (saved && this.hostedCredentialDrafts.get(provider) === submittedDraft) {
          this.hostedCredentialDrafts.delete(provider);
          this.rerenderLocalAiSection();
        }
        if (saved) {
          await this.runAiSetupAction(() => this.plugin.checkHostedAiConnection(), "check-setup");
        }
      });
    });
    if (credential?.keychainPresent) {
      setting.addButton((button) => {
        button.buttonEl?.setAttribute("data-omd-ai-action", "hosted-key-delete");
        if (requireApiVersion("1.13.0")) button.setDestructive();
        else button.buttonEl.addClass("mod-warning");
        return button.setButtonText(credential.source === "env" ? "Remove stored key" : "Remove key")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          await this.runAiSetupAction(() => this.plugin.deleteHostedApiKey(), "hosted-key-delete");
        });
      });
    }
    setting.settingEl.addClass("omd-settings-model", "omd-settings-secret");
  }

  private answerModelSetting(container: HTMLElement, provider: StoredAiProvider): void {
    const draftKey = `answer:${provider}`;
    const aiSetupBusy = this.plugin.aiSetupBusy();
    const qaWorkflow = this.plugin.localAiState.workflows.qa;
    const catalogChecked = typeof this.plugin.localAiState.catalogCheckedAt === "number";
    const localModels = this.plugin.localAiState.models.filter((model) => !modelIsCloudBacked(model));
    const selectableLocalModels = localModels.filter(localWritingModelIsSelectable);
    const hostedState = isHostedApiProvider(provider) && this.plugin.hostedAiState?.provider === provider
      ? this.plugin.hostedAiState
      : null;
    const hostedCredentialReady = hostedState?.credential?.source === "env"
      || hostedState?.credential?.source === "keychain";
    const models = provider === "ollama"
      ? localModels
      : provider === "ollama-cloud"
        ? this.plugin.localAiState.models.filter(modelIsVerifiedOllamaCloud)
        : this.plugin.hostedAiState?.provider === provider ? this.plugin.hostedAiState.models : [];
    const current = this.plugin.settings.aiModel.trim();
    const allowCustom = provider !== "ollama-cloud"
      && (!isHostedApiProvider(provider) || hostedCredentialReady);
    const ollamaCatalogProvider = provider === "ollama" || provider === "ollama-cloud";
    const matchingOllamaModel = ollamaCatalogProvider
      ? models.find((model) => localModelNamesMatch(model.name, current))
      : undefined;
    const known = ollamaCatalogProvider
      ? Boolean(matchingOllamaModel)
      : models.some((model) => model.name === current);
    const custom = allowCustom && this.customModelModes.has("qa");
    const checkedLocalSelector = buildModelSelectorState(current, selectableLocalModels);
    const selector = provider === "ollama"
      ? custom
        ? { optionValue: "__custom__", useCustom: true, stale: false, customValue: current }
        : !catalogChecked
          ? { optionValue: current || "__custom__", useCustom: !current, stale: false, customValue: current }
          : checkedLocalSelector.stale && matchingOllamaModel
            ? { ...checkedLocalSelector, optionValue: matchingOllamaModel.name, useCustom: false }
            : checkedLocalSelector
      : current
        ? {
          optionValue: known ? matchingOllamaModel?.name ?? current : "__stale__",
          useCustom: custom,
          stale: !known,
          customValue: current,
        }
        : {
          optionValue: custom ? "__custom__" : "__empty__",
          useCustom: custom,
          stale: false,
          customValue: "",
        };
    const options = models.reduce<Record<string, string>>((result, model) => {
      result[model.name] = provider === "ollama"
        ? localWritingModelOptionLabel(model)
        : isHostedApiProvider(provider) ? answerModelOptionLabel(model) : model.name;
      return result;
    }, {});
    if (provider === "ollama" && !catalogChecked && current && !options[current]) options[current] = current;
    if (allowCustom) options.__custom__ = "Custom…";
    if (selector.stale && !options[selector.optionValue]) {
      options.__stale__ = provider === "ollama"
        ? `${current} (saved, unavailable for local answers)`
        : isHostedApiProvider(provider)
          ? `${current} (saved, absent from catalog)`
          : `${current} (saved, not installed)`;
    }
    if (!models.length && !selector.useCustom && !current) {
      options.__empty__ = isHostedApiProvider(provider) && !hostedCredentialReady
        ? "Add developer key first"
        : "Check setup to load models";
    }
    const credentialBlocked = isHostedApiProvider(provider) && !hostedCredentialReady;
    if (credentialBlocked) {
      for (const key of Object.keys(options)) delete options[key];
      options.__credential__ = "Add developer key first";
    }
    const showCustom = !credentialBlocked && (custom || (!current && selector.useCustom));
    selector.customValue = this.customModelDrafts.get(draftKey) ?? selector.customValue;
    const title = "Answer model";
    const catalogDescription = provider === "ollama"
      ? describeLocalCompletionCatalog(this.plugin.localAiState.models, catalogChecked)
      : "";
    const catalogHint = catalogDescription ? ` ${catalogDescription}` : "";
    const verificationHint = selector.stale && provider !== "ollama"
      ? " The saved model is not in the latest catalog; press Check setup to verify it."
      : "";
    const setting = new Setting(container)
      .setName(title)
      .setDesc(provider === "ollama-cloud"
        ? `Choose a Cloud model exposed by the signed-in local Ollama app. Answers run on Ollama Cloud only after per-request approval.${verificationHint}`
        : provider === "ollama"
          ? `Choose the local Ollama model used to answer read-only @ questions. qwen3:4b-instruct is the default; you can use another compatible local text model.${catalogHint}${verificationHint}`
          : !hostedCredentialReady
            ? "Add a developer API key first. Then Check setup will load the models available to that key."
            : `Choose the provider model used after per-request approval.${verificationHint}`)
      .addDropdown((dropdown) => {
        dropdown.addOptions(options);
        if (provider === "ollama") disableUnavailableLocalModelOptions(dropdown.selectEl, models);
        if (isHostedApiProvider(provider)) disableIncompatibleHostedModelOptions(dropdown.selectEl, models);
        dropdown.setValue(credentialBlocked ? "__credential__" : showCustom ? "__custom__" : selector.optionValue)
          .setDisabled(aiSetupBusy || (isHostedApiProvider(provider) && !hostedCredentialReady));
        dropdown.onChange(async (value) => {
          if (this.plugin.settings.aiProvider !== provider) return;
          if (value === "__empty__" || value === "__credential__") return;
          if (value === "__custom__" || value === "__stale__") {
            this.customModelModes.add("qa");
            if (value === "__custom__") {
              new Notice("Enter the exact model ID, then run check setup to verify it.");
            }
            this.rerenderLocalAiSection();
            return;
          }
          this.customModelModes.delete("qa");
          this.customModelDrafts.delete(draftKey);
          await this.saveAnswerModel(provider, value);
        });
      });
    if (showCustom) {
      let draft = selector.customValue;
      setting.setClass("omd-settings-text")
        .addText((text) => {
        text
          .setPlaceholder("Exact provider model ID")
          .setValue(selector.customValue)
          .setDisabled(aiSetupBusy)
          .onChange((value) => {
            draft = value.trim();
            this.customModelDrafts.set(draftKey, value);
          });
      });
      setting.addButton((button) => button
        .setButtonText("Save model")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          if (this.plugin.settings.aiProvider !== provider) return;
          if (!draft.trim()) {
            new Notice("Enter the exact model ID first.");
            return;
          }
          await this.saveAnswerModel(provider, draft, "Custom model id saved. Run Check setup to verify it is installed.");
          if (this.plugin.settings.aiProvider === provider) this.customModelModes.add("qa");
        }));
    }
    setting.settingEl.addClass("omd-settings-model", "omd-settings-answer-model");
    if (provider === "ollama") this.modelReadinessRail(container, "Answer model", qaWorkflow, selector.stale);
  }

  private async saveAnswerModel(provider: StoredAiProvider, value: string, notice?: string): Promise<boolean> {
    if (this.plugin.settings.aiProvider !== provider) return false;
    const model = value.trim();
    this.plugin.settings.aiModel = model;
    this.plugin.settings.aiModels[provider] = model;
    this.plugin.invalidateLocalAiState("answer-model");
    this.rerenderLocalAiSection();
    await this.saveSettingsInOrder();
    if (notice) new Notice(notice);
    return true;
  }

  private answerProviderStatusSetting(container: HTMLElement, provider: StoredAiProvider): void {
    const hostedState = isHostedApiProvider(provider) && this.plugin.hostedAiState?.provider === provider
      ? this.plugin.hostedAiState
      : null;
    const activeAction = hostedState?.activeAction || this.plugin.localAiState.activeAction;
    const aiSetupBusy = this.plugin.aiSetupBusy();
    const detail = hostedState?.detail
      ?? (provider === "ollama-cloud"
        ? "Check the signed-in local Ollama app and selected Cloud model."
        : this.plugin.localAiState.daemonDetail);
    const status = new Setting(container)
      .setName("Answer setup")
      .setDesc(isCloudAiProvider(provider)
        ? `${detail} Check setup verifies access and model availability without sending vault content.`
        : detail);
    status.settingEl.addClass("omd-settings-answer-status");
    const canOpenOllama = (provider === "ollama" || provider === "ollama-cloud")
      && canOpenOllamaDesktopApp()
      && this.plugin.localAiState.daemonCode === "daemon_unreachable";
    if (canOpenOllama) {
      status.addButton((button) => {
        button.buttonEl?.setAttribute("data-omd-ai-action", "ollama-open");
        return button.setButtonText("Open Ollama app").setCta().onClick(async () => {
          await this.runAiSetupAction(() => this.plugin.openOllamaApp(), "ollama-open");
        });
      });
    }
    status.addButton((button) => {
      button.buttonEl?.setAttribute("data-omd-ai-action", "check-setup");
      return button.setButtonText(activeAction === "check-connection" ? "Checking…" : "Check setup")
      .setDisabled(aiSetupBusy)
      .onClick(async () => {
        await this.runAiSetupAction(async () => {
          if (provider === "ollama") return await this.plugin.checkLocalAiConnection();
          if (provider === "ollama-cloud") return await this.plugin.checkOllamaCloudConnection();
          return await this.plugin.checkHostedAiConnection();
        }, "check-setup");
      });
    });
    if (provider === "ollama") {
      status.addButton((button) => button.setButtonText("Recheck after installation").setDisabled(aiSetupBusy)
        .onClick(async () => { await this.runAiSetupAction(() => this.plugin.checkLocalAiConnection("ollama"), "check-setup"); }));
    }
  }

  private modelReadinessRail(
    container: HTMLElement,
    name: string,
    state: Pick<LocalAiWorkflowDisplayState, "model" | "code" | "detail">,
    savedUnavailable = false,
  ): void {
    const ready = !savedUnavailable && state.code === "ready";
    const checking = !savedUnavailable && state.code === "checking";
    const neutral = !savedUnavailable && state.code === "unchecked";
    const status = new Setting(container)
      .setName(savedUnavailable
        ? `${name} needs attention`
        : ready
          ? `${name} available`
          : checking
            ? `Checking ${name.toLowerCase()}`
            : neutral
              ? `Verify ${name.toLowerCase()}`
              : `${name} needs attention`)
      .setDesc(savedUnavailable
        ? "The saved model is not available for this local workflow. Choose another downloaded model or run Check setup to refresh the catalog."
        : state.detail);
    status.settingEl.addClass(
      "omd-settings-model-status",
      ready ? "is-ready" : checking ? "is-checking" : neutral ? "is-neutral" : "is-unavailable",
    );
    const busy = this.plugin.aiSetupBusy();
    if (state.model.trim()) status.addButton((button) => button
      .setButtonText("Recheck after model download").setDisabled(busy)
      .onClick(async () => { await this.runAiSetupAction(() => this.plugin.checkLocalAiConnection("models"), "text-model-check"); }));
    const guidance = textModelInstallGuidance({
      model: state.model,
      host: this.plugin.settings.ollamaHost,
      windows: process.platform === "win32",
      cli: this.plugin.ollamaCli,
      models: this.plugin.localAiState.models,
      catalogChecked: typeof this.plugin.localAiState.catalogCheckedAt === "number",
      connectionCode: this.plugin.localAiState.connectionCode,
      code: state.code,
    });
    if (!guidance) return;
    if (guidance.pullCommand) {
      const command = guidance.pullCommand;
      status.setDesc(`Ollama and its models are separate downloads. Run this command in a terminal to download ${guidance.model}. When it finishes, choose Check setup below. Download time and space depend on the model.`);
      if (this.plugin.ollamaCli) status.descEl.createEl("p", { text: this.plugin.ollamaCli.detail });
      status.descEl.createEl("pre").createEl("code", { text: command });
      status.addButton((button) => button
        .setButtonText("Copy install command")
        .setDisabled(busy)
        .onClick(async () => {
          try {
            await navigator.clipboard.writeText(command);
            new Notice("Model install command copied. Run it in a terminal, then check setup.");
          } catch {
            new Notice("Copy failed. Select and copy the displayed install command.");
          }
        }));
    } else if (this.plugin.ollamaCli && this.plugin.ollamaCli.state !== "ready") {
      status.setDesc(this.plugin.ollamaCli.detail);
      if (this.plugin.ollamaCli.state !== "checking") {
        status.descEl.createEl("p").createEl("a", { text: "Download Ollama", href: "https://ollama.com/download/mac" });
      }
    } else {
      status.setDesc("The selected text model is missing. Find its exact local model ID in the Ollama model library, save it above, then run check setup. A safe install command could not be generated for this selection.");
      status.descEl.createEl("p").createEl("a", { text: "Ollama model library", href: "https://ollama.com/library" });
    }
    status.descEl.createEl("p", { text: "This model is optional. Choose another downloaded local text model above. Custom… lets you enter its exact ID. Save model stores your choice. Check setup verifies compatibility." });
    status.addButton((button) => {
      button.buttonEl?.setAttribute("data-omd-ai-action", "text-model-check");
      return button.setButtonText("Check setup")
        .setDisabled(busy)
        .onClick(async () => {
          await this.runAiSetupAction(() => this.plugin.checkLocalAiConnection(), "text-model-check");
        });
    });
  }

  private settingsDisclosure(container: HTMLElement, label: string, description: string): HTMLDetailsElement {
    const details = container.createEl("details", { cls: "omd-settings-advanced" });
    details.createEl("summary", { text: label });
    details.createEl("p", { text: description });
    return details;
  }

  private renderOmdSetup(container: HTMLElement): void {
    const capability = this.plugin.enrichmentCapability;
    const automatic = this.plugin.usesAutomaticOmdDiscovery();
    const instructions = omdInstallInstructions(process.platform);
    const setting = new Setting(container)
      .setName(omdStatusTitle(capability.status, capability.code, capability.mode))
      .setDesc(capability.message);
    setting.settingEl.addClass("omd-settings-omd-status");
    setting.settingEl.addClass(`is-${capability.status}`);

    if (!automatic && capability.status === "unavailable") {
      setting.addButton((button) => button
        .setButtonText("Use automatic")
        .setCta()
        .onClick(async () => {
          button.setDisabled(true).setButtonText("Detecting...");
          const ready = await this.plugin.useAutomaticOmdDiscovery();
          new Notice(ready ? "OMD was found automatically." : this.plugin.enrichmentCapability.message);
          this.refreshSettings();
        }));
    }
    if (capability.status === "unavailable" && capability.code === "missing_executable") {
      if (process.platform === "darwin" && automatic) {
        setting.setDesc(`${capability.message} Install the OMD CLI outside Obsidian using the install guide, then choose Check again. Homebrew may require current Command Line Tools.`);
      }
      setting.addButton((button) => {
        button.setButtonText(instructions.buttonLabel);
        if (automatic) button.setCta();
        button.onClick(async () => {
          await this.plugin.copyOmdInstallInstructions();
        });
      });
    }
    if (capability.status === "unavailable") {
      setting.addButton((button) => button
        .setButtonText(capability.code === "missing_executable" ? "Install guide" : "Update guide")
        .onClick(() => this.plugin.openOmdInstallGuide()));
    }
    setting.addButton((button) => button
      .setButtonText(capability.status === "checking"
        ? "Detecting..."
        : capability.status === "unchecked" ? "Detect OMD" : "Check again")
      .setDisabled(capability.status === "checking")
      .onClick(async () => {
        button.setDisabled(true).setButtonText("Detecting...");
        const ready = await this.plugin.checkEnrichmentCapability(true);
        new Notice(ready ? "OMD is ready." : this.plugin.enrichmentCapability.message);
        this.refreshSettings();
      }));

    const sourceAccess = container.createEl("details", { cls: "omd-settings-advanced" });
    sourceAccess.open = Boolean(this.plugin.settings.douyinCookiesPath || this.plugin.settings.xhsCookiesPath);
    sourceAccess.createEl("summary", { text: "Social capture access" });
    sourceAccess.createEl("p", {
      text: "For public Douyin or Xiaohongshu/Rednote posts that need your session, export your own Netscape cookies.txt and add it to the matching field below. Only the path is saved; cookie contents stay inside the local OMD process.",
    });
    renderSocialCaptureGuideLinks(sourceAccess);
    this.renderCookiePathSetting(
      sourceAccess,
      "douyin",
      "Douyin cookies",
      this.plugin.settings.douyinCookiesPath,
      async (value) => { this.plugin.settings.douyinCookiesPath = value; },
    );
    this.renderCookiePathSetting(
      sourceAccess,
      "xhs",
      "Xiaohongshu / Rednote cookies",
      this.plugin.settings.xhsCookiesPath,
      async (value) => { this.plugin.settings.xhsCookiesPath = value; },
    );

    const recognition = container.createEl("details", {
      cls: "omd-settings-advanced omd-settings-recognition",
    });
    recognition.open = this.recognitionDefaultsExpanded;
    recognition.createEl("summary", { text: "Recognition defaults" });
    const languageAvailability = this.plugin.captureLanguageAvailability();
    const recognitionReady = languageAvailability.status === "supported";
    const recognitionChecking = languageAvailability.status === "unchecked";
    recognition.createEl("p", {
      text: recognitionReady
        ? `Vault defaults for new image, audio, and video captures. Recognition only; OMD does not translate the captured text. A language selected while capturing applies only to that item; a retry repeats it. ${languageAvailability.message}`
        : recognitionChecking
          ? `Vault defaults for new image, audio, and video captures. Recognition only; OMD does not translate the captured text. Checking whether the local converter supports these saved defaults. ${languageAvailability.message}`
          : `Vault defaults for new image, audio, and video captures. Recognition only; OMD does not translate the captured text. Language preferences require a compatible local converter. ${languageAvailability.message}`,
    });
    const savedOcrLanguage = this.plugin.settings.captureOcrLanguage;
    const readyOcrPresets = languageAvailability.ocrPresets.filter((preset) => (
      languageAvailability.ocrBackendAvailable !== false
      && missingInstalledOcrPacks(preset.value, languageAvailability.ocrInstalledPacks).length === 0
    ));
    const savedIsPreset = OCR_LANGUAGE_PRESETS.includes(savedOcrLanguage as typeof OCR_LANGUAGE_PRESETS[number]);
    const savedOcrSupported = recognitionChecking || !savedOcrLanguage
      || (savedIsPreset
        ? languageAvailability.ocrPresets.some((preset) => preset.value === savedOcrLanguage)
        : languageAvailability.customOcr);
    const savedOcrReady = recognitionChecking || (savedOcrSupported
      && languageAvailability.ocrBackendAvailable !== false
      && missingInstalledOcrPacks(savedOcrLanguage, languageAvailability.ocrInstalledPacks).length === 0);
    const savedOcrUnavailable = !recognitionChecking && (!recognitionReady || !savedOcrReady);
    const ocrSetting = new Setting(recognition)
      .setName("Image text language")
      .setDesc(recognitionChecking
        ? "Default for new image captures. Converter support is still being checked."
        : savedOcrLanguage && savedOcrUnavailable
        ? "The saved image text preference is unavailable in the detected converter. Choose an installed language or clear the preference."
        : "Default for new image captures. Choose a language only when image text is recognized incorrectly.")
      .addDropdown((dropdown) => {
        dropdown.addOption("", "No language preference");
        if (recognitionReady) {
          for (const preset of readyOcrPresets) {
            dropdown.addOption(preset.value, preset.label);
          }
        }
        const savedCustom = savedOcrLanguage && !savedIsPreset;
        if (recognitionReady && savedOcrReady && savedCustom) {
          dropdown.addOption(savedOcrLanguage, `Custom: ${savedOcrLanguage}`);
        }
        if (savedOcrLanguage && (recognitionChecking || savedOcrUnavailable)) {
          const pendingLabel = savedIsPreset
            ? ocrLanguagePresetLabel(savedOcrLanguage as typeof OCR_LANGUAGE_PRESETS[number])
            : `Custom: ${savedOcrLanguage}`;
          dropdown.addOption(
            savedOcrLanguage,
            recognitionChecking ? pendingLabel : `${savedOcrLanguage} (saved, unavailable)`,
          );
          const unavailable = Array.from(dropdown.selectEl.options).find((option) => option.value === savedOcrLanguage);
          if (unavailable && savedOcrUnavailable) unavailable.disabled = true;
        }
        dropdown
          .setValue(savedOcrLanguage)
          .setDisabled(!recognitionReady || (readyOcrPresets.length === 0 && !savedCustom))
          .onChange(async (value) => {
          this.plugin.settings.captureOcrLanguage = value;
          await this.saveSettingsInOrder();
          });
      });
    if (savedOcrUnavailable && savedOcrLanguage) {
      ocrSetting.addButton((button) => button.setButtonText("Clear preference").onClick(async () => {
        this.plugin.settings.captureOcrLanguage = "";
        await this.saveSettingsInOrder();
        this.refreshSettings();
      }));
    }
    if (recognitionReady && languageAvailability.customOcr && languageAvailability.ocrBackendAvailable !== false) {
      const presetValues = languageAvailability.ocrPresets.map((preset) => preset.value);
      const customValue = presetValues.includes(savedOcrLanguage as typeof presetValues[number]) ? "" : savedOcrLanguage;
      new Setting(recognition)
        .setName("Custom image text language")
        .setDesc(CUSTOM_OCR_DEFAULT_DESCRIPTION)
        .setClass("omd-settings-text")
        .addText((text) => {
          text.setPlaceholder("Example: deu+eng").setValue(customValue);
          text.inputEl.addEventListener("change", () => {
            const value = text.getValue().trim() ? normalizeOcrLanguageSet(text.getValue()) : "";
            if (value === null) {
              new Notice(INVALID_CUSTOM_OCR_NOTICE);
              return;
            }
            const missingPacks = missingInstalledOcrPacks(value, languageAvailability.ocrInstalledPacks);
            if (missingPacks.length) {
              new Notice(`Missing installed Tesseract language packs: ${missingPacks.join(", ")}. Install them, then retry.`);
              return;
            }
            this.plugin.settings.captureOcrLanguage = value;
            void this.saveSettingsInOrder().then(() => this.refreshSettings());
          });
        });
    }
    const savedAsrLanguage = this.plugin.settings.captureAsrLanguage;
    const savedAsrReady = recognitionChecking || savedAsrLanguage === "inherit-adapter-default"
      || (recognitionReady && (savedAsrLanguage === "auto-detect"
        ? languageAvailability.asrAutoDetect : languageAvailability.asrExplicit));
    const savedAsrUnavailable = !recognitionChecking && !savedAsrReady;
    const asrSetting = new Setting(recognition)
      .setName("Speech language")
      .setDesc(recognitionChecking
        ? "Default for new audio and video captures. Converter support is still being checked."
        : savedAsrReady
        ? "Default for new audio and video captures. Choose auto-detect when the recording's language is unknown."
        : "The saved speech preference is unavailable in the detected converter. Choose a supported language or clear the preference.")
      .addDropdown((dropdown) => {
        dropdown.addOption("inherit-adapter-default", "No language preference");
        if (recognitionReady && languageAvailability.asrAutoDetect) {
          dropdown.addOption("auto-detect", "Auto-detect speech");
        }
        if (recognitionReady && languageAvailability.asrExplicit) {
          dropdown.addOption("en", "English").addOption("zh", "Chinese");
        }
        if (recognitionChecking && savedAsrLanguage !== "inherit-adapter-default" || savedAsrUnavailable) {
          const label = savedAsrLanguage === "auto-detect" ? "Auto-detect speech" : savedAsrLanguage === "zh" ? "Chinese" : "English";
          dropdown.addOption(savedAsrLanguage, recognitionChecking ? label : `${label} (saved, unavailable)`);
          const unavailable = Array.from(dropdown.selectEl.options).find((option) => option.value === savedAsrLanguage);
          if (unavailable && savedAsrUnavailable) unavailable.disabled = true;
        }
        dropdown
          .setValue(savedAsrLanguage)
          .setDisabled(!recognitionReady)
          .onChange(async (value) => {
          this.plugin.settings.captureAsrLanguage = normalizeCaptureAsrLanguage(value);
          await this.saveSettingsInOrder();
          });
      });
    if (savedAsrUnavailable) {
      asrSetting.addButton((button) => button.setButtonText("Clear preference").onClick(async () => {
        this.plugin.settings.captureAsrLanguage = "inherit-adapter-default";
        await this.saveSettingsInOrder();
        this.refreshSettings();
      }));
    }

    const advanced = container.createEl("details", { cls: "omd-settings-advanced" });
    advanced.open = !automatic
      || Boolean(this.plugin.settings.pythonExecutable)
      || Boolean(this.plugin.settings.pythonBridgePath);
    advanced.createEl("summary", { text: "Advanced OMD paths" });
    advanced.createEl("p", {
      text: "Leave these blank for automatic setup. Use an override only when OMD Home cannot reach the correct local environment.",
    });

    let executableOverrideChanged = false;
    const executableSetting = new Setting(advanced)
      .setName("OMD executable override")
      .setDesc("Leave blank to scan the app path and common package manager, environment, and user install locations.")
      .setClass("omd-settings-text")
      .addText((text) => {
        text
          .setPlaceholder("Automatic discovery")
          .setValue(isAutomaticOmdExecutable(this.plugin.settings.omdExecutable) ? "" : this.plugin.settings.omdExecutable)
          .onChange(async (value) => {
            const executable = value.trim() || DEFAULT_SETTINGS.omdExecutable;
            if (executable === this.plugin.settings.omdExecutable) return;
            executableOverrideChanged = true;
            this.plugin.settings.omdExecutable = executable;
            this.plugin.resetEnrichmentCapability();
            setting
              .setName("OMD check needed")
              .setDesc("The executable override changed. OMD Home will validate it when you leave the field.");
            setting.settingEl.removeClass("is-ready", "is-unavailable", "is-checking");
            setting.settingEl.addClass("is-unchecked");
            await this.saveSettingsInOrder();
          });
        text.inputEl.addEventListener("blur", () => {
          if (!executableOverrideChanged) return;
          executableOverrideChanged = false;
          void this.plugin.checkEnrichmentCapability(true).finally(() => {
            if (container.isConnected) this.refreshSettings();
          });
        });
      });
    if (!automatic) {
      executableSetting.addButton((button) => button
        .setButtonText("Use automatic")
        .onClick(async () => {
          button.setDisabled(true).setButtonText("Detecting...");
          const ready = await this.plugin.useAutomaticOmdDiscovery();
          new Notice(ready ? "OMD was found automatically." : this.plugin.enrichmentCapability.message);
          this.refreshSettings();
        }));
    }

    new Setting(advanced)
      .setName("Python executable override")
      .setDesc("Leave blank for automatic detection from the OMD environment. Advanced users can provide an exact interpreter path.")
      .setClass("omd-settings-text")
      .addText((text) => text
        .setPlaceholder("Automatic from OMD")
        .setValue(this.plugin.settings.pythonExecutable)
        .onChange(async (value) => {
          this.plugin.settings.pythonExecutable = value.trim();
          await this.saveSettingsInOrder();
        }));

    const pythonBridgeSetting = new Setting(advanced)
      .setName("OMD Home bridge override")
      .setDesc(
        this.plugin.settings.pythonBridgePath
          ? "Using a custom Python bridge path. Clear it to use the bridge bundled inside OMD Home."
          : "Using the bridge bundled inside OMD Home automatically. No bridge path is required.",
      )
      .setClass("omd-settings-text")
      .addText((text) => text
        .setPlaceholder("Bundled bridge")
        .setValue(this.plugin.settings.pythonBridgePath)
        .onChange(async (value) => {
          this.plugin.settings.pythonBridgePath = value.trim();
          await this.saveSettingsInOrder();
        }));
    if (this.plugin.settings.pythonBridgePath) {
      pythonBridgeSetting.addButton((button) => button
        .setButtonText("Use bundled")
        .onClick(async () => {
          this.plugin.settings.pythonBridgePath = "";
          await this.saveSettingsInOrder();
          this.refreshSettings();
        }));
    }

    if (capability.status === "unchecked" || capability.status === "checking") {
      void this.plugin.checkEnrichmentCapability().finally(() => {
        if (container.isConnected) this.refreshSettings();
      });
    }
  }

  private renderCookiePathSetting(
    container: HTMLElement,
    provider: "douyin" | "xhs",
    name: string,
    currentValue: string,
    update: (value: string) => Promise<void>,
  ): void {
    let validation: HTMLElement | null = null;
    let textComponent: TextComponent | null = null;
    let setClearVisible = (_visible: boolean): void => {};
    const validationId = `omd-settings-${provider}-cookies-validation`;
    const persistPath = async (value: string): Promise<boolean> => {
      let normalized: string;
      try {
        normalized = normalizeLocalAccessPath(value);
      } catch (error) {
        setting.settingEl.addClass("is-invalid");
        textComponent?.inputEl.setAttribute("aria-invalid", "true");
        validation?.setText(error instanceof Error ? error.message : "Choose an absolute local cookies.txt path.");
        return false;
      }
      setting.settingEl.removeClass("is-invalid");
      textComponent?.inputEl.removeAttribute("aria-invalid");
      validation?.setText("");
      setClearVisible(Boolean(normalized));
      await update(normalized);
      await this.saveSettingsInOrder();
      return true;
    };
    const setting = new Setting(container)
      .setName(name)
      .setDesc("Paste an absolute path or drop a local Netscape cookies.txt file here.")
      .setClass("omd-settings-text")
      .addText((text) => {
        textComponent = text;
        text.inputEl.setAttribute("dir", "ltr");
        text.inputEl.setAttribute("aria-describedby", validationId);
        text.setPlaceholder("/Users/…/cookies.txt")
          .setValue(currentValue)
          .onChange(async (value) => { await persistPath(value); });
      });
    setting.settingEl.addClass("omd-settings-cookie-path", "omd-cookie-path-drop-target");
    validation = setting.settingEl.createDiv({ cls: "omd-settings-path-validation" });
    validation.id = validationId;
    validation.setAttribute("role", "alert");
    const setDropActive = (active: boolean): void => setting.settingEl.toggleClass("is-drag-over", active);
    setting.settingEl.addEventListener("dragenter", (event) => {
      event.preventDefault();
      setDropActive(true);
    });
    setting.settingEl.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      setDropActive(true);
    });
    setting.settingEl.addEventListener("dragleave", () => { setDropActive(false); });
    setting.settingEl.addEventListener("drop", (event) => {
      event.preventDefault();
      setDropActive(false);
      const path = localFilePathFromDataTransfer(event.dataTransfer);
      if (!path) {
        setting.settingEl.addClass("is-invalid");
        textComponent?.inputEl.setAttribute("aria-invalid", "true");
        validation?.setText("Drop one local cookies.txt file.");
        return;
      }
      textComponent?.setValue(path);
      void persistPath(path).catch(() => {});
    });
    setting.addButton((button) => {
      setClearVisible = (visible) => {
        button.buttonEl.hidden = !visible;
        button.buttonEl.style.display = visible ? "" : "none";
      };
      setClearVisible(Boolean(currentValue));
      button.setButtonText("Clear").onClick(async () => {
        textComponent?.setValue("");
        textComponent?.inputEl.focus();
        setClearVisible(false);
        await update("");
        await this.saveSettingsInOrder();
        setting.settingEl.removeClass("is-invalid");
        textComponent?.inputEl.removeAttribute("aria-invalid");
        validation?.setText("");
      });
    });
  }

  private modelSetting(
    container: HTMLElement,
    name: string,
    description: string,
    key: "localWritingModel",
    workflow: LocalAiWorkflowId,
  ): void {
    const draftKey = `writing:${workflow}`;
    const aiSetupBusy = this.plugin.aiSetupBusy();
    const workflowState = this.plugin.localAiState.workflows[workflow];
    const catalogChecked = typeof this.plugin.localAiState.catalogCheckedAt === "number";
    const localModels = this.plugin.localAiState.models
      .filter((model) => !modelIsCloudBacked(model));
    const selectableModels = localModels.filter(localWritingModelIsSelectable);
    const selector = this.customModelModes.has(workflow)
      ? {
        optionValue: "__custom__",
        useCustom: true,
        stale: false,
        customValue: selectableModels.some((model) => localModelNamesMatch(model.name, this.plugin.settings[key])) ? "" : this.plugin.settings[key],
      }
      : !catalogChecked
        ? {
          optionValue: this.plugin.settings[key] || "__custom__",
          useCustom: !this.plugin.settings[key],
          stale: false,
          customValue: this.plugin.settings[key],
        }
        : (() => {
          const checked = buildModelSelectorState(this.plugin.settings[key], selectableModels);
          const matchingLocalModel = localModels.find((model) => localModelNamesMatch(model.name, this.plugin.settings[key]));
          return checked.stale && matchingLocalModel
            ? { ...checked, optionValue: matchingLocalModel.name, useCustom: false }
            : checked;
        })();
    selector.customValue = this.customModelDrafts.get(draftKey) ?? selector.customValue;
    const options = localModels
      .reduce<Record<string, string>>((result, model) => {
        result[model.name] = localWritingModelOptionLabel(model);
        return result;
      }, {});
    if (!catalogChecked && this.plugin.settings[key] && !options[this.plugin.settings[key]]) {
      options[this.plugin.settings[key]] = this.plugin.settings[key];
    }
    options.__custom__ = "Custom…";
    if (selector.stale && !options[selector.optionValue]) {
      options.__stale__ = `${this.plugin.settings[key]} (saved, unavailable for local writing)`;
    }
    const catalogDescription = describeLocalCompletionCatalog(this.plugin.localAiState.models, catalogChecked);
    const catalogHint = catalogDescription ? ` ${catalogDescription}` : "";
    const setting = new Setting(container)
      .setName(name)
      .setDesc(`${description}${catalogHint}`)
      .addDropdown((dropdown) => {
        dropdown.addOptions(options);
        disableUnavailableLocalModelOptions(dropdown.selectEl, localModels);
        dropdown.setValue(selector.optionValue).setDisabled(aiSetupBusy);
        dropdown.onChange(async (value) => {
          if (value === "__custom__" || value === "__stale__") {
            this.customModelModes.add(workflow);
            this.rerenderLocalAiSection();
            return;
          }
          this.customModelModes.delete(workflow);
          this.customModelDrafts.delete(draftKey);
          this.plugin.settings[key] = value;
          this.plugin.invalidateLocalAiState("model");
          await this.saveSettingsInOrder();
          this.rerenderLocalAiSection();
        });
    });
    if (selector.useCustom) {
      let draft = selector.customValue;
      setting.setClass("omd-settings-text")
        .addText((text) => {
        text.setPlaceholder("Custom Ollama model ID");
        text.setValue(selector.customValue).setDisabled(aiSetupBusy);
        text.onChange((value) => {
          draft = value.trim();
          this.customModelDrafts.set(draftKey, value);
        });
      });
      setting.addButton((button) => button
        .setButtonText("Save model")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          if (!draft.trim()) {
            new Notice("Enter a custom model ID first.");
            return;
          }
          this.customModelModes.add(workflow);
          await this.saveModelValue(key, draft);
          new Notice(`Saved ${name.toLowerCase()}. Press Check setup to verify it.`);
          if (container.isConnected) this.rerenderLocalAiSection();
        }));
    }
    setting.settingEl.addClass("omd-settings-model", "omd-settings-local-writing-model");
    this.modelReadinessRail(container, name, workflowState, selector.stale);
  }

  private async saveModelValue(
    key: "localWritingModel",
    value: string,
  ): Promise<void> {
    this.plugin.settings[key] = value.trim();
    this.plugin.invalidateLocalAiState("model");
    await this.saveSettingsInOrder();
  }

  private hybridRetrievalSetting(container: HTMLElement): void {
    const aiSetupBusy = this.plugin.aiSetupBusy();
    new Setting(container)
      .setName("Keyword + semantic search")
      .setDesc("Combine keyword matches with related meanings using a local embedding model. Turn off to use keyword search only.")
      .setClass("omd-settings-toggle")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.hybridRetrievalEnabled)
        .setDisabled(aiSetupBusy)
        .onChange(async (value) => {
          this.plugin.settings.hybridRetrievalEnabled = value;
          this.plugin.invalidateLocalAiState("retrieval");
          await this.saveSettingsInOrder();
          this.rerenderLocalAiSection();
        }));
  }

  private embeddingModelSetting(container: HTMLElement): void {
    const aiSetupBusy = this.plugin.aiSetupBusy();
    const catalogChecked = typeof this.plugin.localAiState.catalogCheckedAt === "number";
    const savedHost = this.plugin.settings.ollamaHost;
    const savedModel = this.plugin.settings.embeddingModel.trim();
    const catalogModel = this.plugin.localAiState.models.find((model) => localModelNamesMatch(model.name, savedModel));
    const embeddingModels = this.plugin.localAiState.models
      .filter((model) => !modelIsCloudBacked(model) && (!model.capabilities.length || modelSupportsEmbedding(model)));
    const options: Record<string, string> = Object.fromEntries(embeddingModels.map((model) => [
      model.name,
      modelSupportsEmbedding(model) ? model.name : `${model.name} (embedding support unverified)`,
    ]));
    const presentation = classifyEmbeddingSetup({
      model: savedModel,
      models: catalogChecked ? this.plugin.localAiState.models : undefined,
      host: savedHost,
      windows: Platform.isWin,
      cli: this.plugin.ollamaCli,
      connectionCode: this.plugin.localAiState.connectionCode,
      probe: this.plugin.localAiEmbeddingProbe,
      localAnswer: this.plugin.settings.aiProvider === "ollama",
    });
    const savedMissing = presentation.kind === "model-missing" || presentation.kind === "no-local-models";
    const savedRemote = presentation.kind === "model-cloud-backed";
    const savedUnsupported = presentation.kind === "model-incompatible";
    const savedUnavailable = savedMissing || savedRemote || savedUnsupported;
    const savedUnavailableLabel = savedRemote
      ? `${savedModel} (cloud-backed; unavailable for local retrieval)`
      : savedUnsupported
        ? `${savedModel} (does not support embeddings)`
        : `${savedModel} (saved, not installed)`;
    if (savedUnavailable) {
      options.__saved__ = savedUnavailableLabel;
    } else if (!catalogChecked && savedModel && !options[savedModel]) {
      options[savedModel] = savedModel;
    }
    const selected = !savedUnavailable && catalogModel
      ? catalogModel.name
      : options[savedModel] ? savedModel : "__saved__";
    const setting = new Setting(container)
      .setName("Embedding model")
      .setDesc("Adds related-meaning search and optional reranking to keyword search. It is separate from the text model used to write answers or edit notes.")
      .addDropdown((dropdown) => {
        if (!Object.keys(options).length) dropdown.addOption("__saved__", this.plugin.settings.embeddingModel || "No local embedding model found");
        else dropdown.addOptions(options);
        dropdown.setValue(selected);
        dropdown.setDisabled(aiSetupBusy);
        dropdown.onChange(async (value) => {
          if (value === "__saved__") return;
          this.plugin.settings.embeddingModel = value;
          this.plugin.invalidateLocalAiState("embedding-model");
          await this.saveSettingsInOrder();
          this.rerenderLocalAiSection();
        });
      });
    if (savedModel) setting.addButton((button) => button
      .setButtonText("Recheck after model download").setDisabled(aiSetupBusy)
      .onClick(async () => { await this.runAiSetupAction(() => this.plugin.testLocalEmbeddings(true), "embedding-test"); }));
    if (presentation.action === "test-embeddings") {
      setting.addButton((button) => {
        button.buttonEl?.setAttribute("data-omd-ai-action", "embedding-test");
        return button.setButtonText(this.plugin.localAiState.activeAction === "test-embeddings" ? "Testing…" : "Test semantic search")
        .setDisabled(aiSetupBusy || !savedModel)
        .onClick(async () => {
          await this.runAiSetupAction(() => this.plugin.testLocalEmbeddings(), "embedding-test");
        });
      });
    } else if (presentation.action === "copy-pull-command" && presentation.pullCommand) {
      const command = presentation.pullCommand;
      setting.descEl.createEl("pre").createEl("code", { text: command });
      setting.addButton((button) => button
        .setButtonText("Copy install command")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          try {
            await navigator.clipboard.writeText(command);
            button.setButtonText("Copied");
            new Notice("Install command copied. Run it in a terminal, then check setup and test semantic search.");
          } catch {
            new Notice("Copy failed. Select and copy the displayed install command.");
          }
        }));
    } else if (presentation.action === "check-setup" || presentation.action === "start-ollama" || presentation.action === "open-ollama"
      || (savedMissing && this.plugin.ollamaCli && this.plugin.ollamaCli.state !== "ready")) {
      if (presentation.action !== "check-setup") {
        setting.descEl.createEl("p").createEl("a", {
          text: "Download Ollama",
          href: "https://ollama.com/download",
        });
        if (presentation.action === "start-ollama" && canOpenOllamaDesktopApp()) {
          setting.addButton((button) => {
            button.buttonEl?.setAttribute("data-omd-ai-action", "ollama-open");
            return button.setButtonText("Open Ollama app").setDisabled(aiSetupBusy)
              .onClick(async () => { await this.runAiSetupAction(() => this.plugin.openOllamaApp(), "ollama-open"); });
          });
        }
      }
      setting.addButton((button) => {
        button.buttonEl?.setAttribute("data-omd-ai-action", "embedding-check");
        return button.setButtonText("Check setup")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          await this.runAiSetupAction(() => this.plugin.checkLocalAiConnection(), "embedding-check");
        });
      });
    }
    if (presentation.action === "choose-model" && this.plugin.settings.hybridRetrievalEnabled) {
      setting.addButton((button) => button
        .setButtonText("Use keyword search")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          const selected = await this.plugin.useSparseRetrieval();
          if (selected && container.isConnected) this.rerenderLocalAiSection();
        }));
    }
    if (presentation.action === "copy-pull-command" || presentation.action === "refresh-models") {
      setting.addButton((button) => {
        button.buttonEl?.setAttribute("data-omd-ai-action", "embedding-check");
        return button.setButtonText(this.plugin.localAiState.activeAction === "check-connection" ? "Checking…" : "Check setup")
        .setDisabled(aiSetupBusy)
        .onClick(async () => {
          await this.runAiSetupAction(() => this.plugin.checkLocalAiConnection(), "embedding-check");
        });
      });
    }
    setting.settingEl.addClass("omd-settings-model");
    const textModelHint = presentation.needsTextModel
      ? " Semantic search can work with this model, but local answers and writing tools still need a separate text model."
      : "";
    const keywordHint = presentation.kind === "ready" || presentation.kind === "verified" || presentation.kind === "embedding-only"
      ? ""
      : " Keyword search remains available if you turn off Keyword + semantic search.";
    const embeddingStatus = new Setting(container)
      .setName(presentation.title)
      .setDesc(`${presentation.detail}${textModelHint}${keywordHint}`);
    const ready = presentation.kind === "verified";
    const neutral = presentation.kind === "unchecked" || presentation.kind === "ready" || presentation.kind === "embedding-only";
    embeddingStatus.settingEl.addClass(
      "omd-settings-model-status",
      ready ? "is-ready" : neutral ? "is-neutral" : "is-unavailable",
    );
    setting.settingEl.addClass("omd-settings-embedding-model");
    setting.settingEl.tabIndex = -1;
  }
}

interface CalendarHelperPresentation {
  action: "discover" | "verify" | "connect";
  custom: boolean;
  connectionName: string;
  connectionDescription: string;
  overrideDescription: string;
  statusClass: "" | "is-ready" | "is-unavailable";
  buttonText: string;
  feedback: { tone: "success" | "error" | "neutral"; message: string } | null;
}

export function calendarHelperPresentation(
  configuredPath: string,
  resolvedPath: string,
  available: boolean,
  checking = false,
  protocolStatus: "unchecked" | "compatible" | "incompatible" = "compatible",
  discoveryStatus?: "ready" | "missing" | "incompatible" | "unknown",
): CalendarHelperPresentation {
  const custom = Boolean(configuredPath.trim());
  const automaticPath = resolvedPath.trim() || "not resolved";
  if (discoveryStatus === "unknown") return {
    custom, action: "discover", connectionName: "Calendar setup not verified",
    connectionDescription: "The Calendar component could not be checked. Check file access and choose Check setup again. Installation has not been verified; no Calendar access was requested.",
    overrideDescription: "Component inspection unavailable; installation has not been verified.",
    statusClass: "", buttonText: "Check setup",
    feedback: { tone: "neutral", message: "Calendar setup could not be checked. Retry without changing Calendar permissions." },
  };
  if (custom && checking) {
    return {
      custom,
      action: "discover",
      connectionName: "Checking Calendar helper",
      connectionDescription: "Saving and checking the custom helper path…",
      overrideDescription: "Saving and checking the custom helper path…",
      statusClass: "",
      buttonText: "Checking…",
      feedback: { tone: "neutral", message: "Checking the custom helper path…" },
    };
  }
  if (custom && !available && protocolStatus !== "incompatible") {
    return {
      custom,
      action: "discover",
      connectionName: "Custom Calendar helper unavailable",
      connectionDescription: "The custom helper is missing or not executable. Check the absolute path and file permissions.",
      overrideDescription: "Custom helper missing or not executable.",
      statusClass: "is-unavailable",
      buttonText: "Try again",
      feedback: {
        tone: "error",
        message: "Custom helper missing or not executable. Check the absolute path and file permissions.",
      },
    };
  }
  if (protocolStatus === "incompatible") {
    return {
      custom,
      action: "discover",
      connectionName: "Update Calendar component",
      connectionDescription: "This Calendar component is incompatible. Update OMD Companion, then choose Check setup. No Calendar data was read or changed.",
      overrideDescription: "Calendar helper protocol is incompatible. Update the helper, then check again.",
      statusClass: "is-unavailable",
      buttonText: "Check setup",
      feedback: { tone: "error", message: "Calendar helper update required. No Calendar data was read or changed." },
    };
  }
  if (available && protocolStatus === "unchecked") {
    return {
      custom,
      action: "verify",
      connectionName: custom ? "Calendar helper not checked" : "Calendar component found; not verified",
      connectionDescription: "Your existing component was found; its protocol has not been verified. Check helper verifies the protocol without requesting Calendar access. Connect Apple Calendar is a separate step that may ask for Full Access and read calendar names and sources.",
      overrideDescription: custom ? "Custom helper found; protocol not checked." : `Automatic helper found; protocol not checked: ${automaticPath}`,
      statusClass: "",
      buttonText: "Check helper",
      feedback: { tone: "neutral", message: "Check the Calendar helper before using Calendar sync." },
    };
  }
  if (custom) {
    return {
      custom,
      action: "connect",
      connectionName: "Calendar connection",
      connectionDescription: "The custom Calendar helper is ready. Refresh calendars to load accounts through it.",
      overrideDescription: "Custom helper ready.",
      statusClass: "is-ready",
      buttonText: "Connect Apple Calendar",
      feedback: { tone: "success", message: "Custom Calendar helper ready." },
    };
  }
  if (available) {
    return {
      custom,
      action: "connect",
      connectionName: "Calendar connection",
      connectionDescription: "Load Apple Calendar plus Google and Outlook accounts already added to macOS Calendar. You choose which calendars OMD Home can use.",
      overrideDescription: `Automatic helper ready: ${automaticPath}`,
      statusClass: "is-ready",
      buttonText: "Connect Apple Calendar",
      feedback: null,
    };
  }
  return {
    custom,
    action: "discover",
    connectionName: "Calendar component not installed",
    connectionDescription: "Install OMD Companion once and choose Calendar only. No Capture tools or developer tools are needed. Return here and choose Check setup; no helper path is required.",
    overrideDescription: `Automatic helper not found: ${automaticPath}`,
    statusClass: "is-unavailable",
    buttonText: "Check setup",
    feedback: null,
  };
}

function omdStatusTitle(
  status: OmdHomePlugin["enrichmentCapability"]["status"],
  code?: OmdHomePlugin["enrichmentCapability"]["code"],
  mode?: OmdHomePlugin["enrichmentCapability"]["mode"],
): string {
  if (status === "checking") return "Detecting OMD";
  if (status === "ready") return "OMD ready";
  if (status === "unavailable" && code === "missing_executable" && mode === "custom") {
    return "Custom OMD path not found";
  }
  if (status === "unavailable" && code === "missing_executable") return "OMD not found";
  if (status === "unavailable" && (code === "unsupported_capability" || code === "unsupported_schema")) {
    return "OMD update required";
  }
  if (status === "unavailable") return "OMD needs attention";
  return "OMD converter";
}

export function normalizeOmdHomeSettings(raw: unknown): OmdHomeSettings {
  const input = raw && typeof raw === "object"
    ? raw as Partial<OmdHomeSettings>
    : {};
  const legacyInput = Object.fromEntries(Object.entries(input));
  const aiProviderValue = input.aiProvider;
  const aiProvider = isStoredAiProvider(aiProviderValue) ? aiProviderValue : DEFAULT_SETTINGS.aiProvider;
  const legacyAiModel = typeof input.aiModel === "string"
    ? input.aiModel.trim()
    : aiProvider === "ollama" ? DEFAULT_SETTINGS.aiModel : "";
  const aiModels = normalizeAiModelMemory(input.aiModels, aiProvider, legacyAiModel);
  const allowedCloudAnswerProviders = typeof (input as { allowCloudVaultAnswers?: unknown }).allowCloudVaultAnswers === "boolean"
    ? (input as { allowCloudVaultAnswers?: boolean }).allowCloudVaultAnswers && isCloudAiProvider(aiProvider) ? [aiProvider] : []
    : uniqueStrings((input as { allowedCloudAnswerProviders?: unknown }).allowedCloudAnswerProviders)
      .filter(isStoredAiProvider)
      .filter(isCloudAiProvider);
  const legacyWritingModel = typeof legacyInput.enrichmentModel === "string" && legacyInput.enrichmentModel.trim()
    ? legacyInput.enrichmentModel.trim()
    : typeof legacyInput.capturePolishModel === "string" && legacyInput.capturePolishModel.trim()
      ? legacyInput.capturePolishModel.trim()
      : "";
  return {
    openOnLaunch: typeof input.openOnLaunch === "boolean" ? input.openOnLaunch : DEFAULT_SETTINGS.openOnLaunch,
    omdExecutable: cleanString(input.omdExecutable, DEFAULT_SETTINGS.omdExecutable),
    pythonExecutable: cleanString(input.pythonExecutable, DEFAULT_SETTINGS.pythonExecutable),
    pythonBridgePath: cleanString(input.pythonBridgePath, DEFAULT_SETTINGS.pythonBridgePath),
    eventKitHelperPath: cleanString(input.eventKitHelperPath, DEFAULT_SETTINGS.eventKitHelperPath),
    selectedCalendarIds: uniqueStrings(input.selectedCalendarIds),
    defaultExternalCalendarId: cleanString(input.defaultExternalCalendarId, DEFAULT_SETTINGS.defaultExternalCalendarId),
    aiProvider,
    aiModel: aiModels[aiProvider],
    aiModels,
    allowedCloudAnswerProviders,
    hybridRetrievalEnabled: typeof input.hybridRetrievalEnabled === "boolean"
      ? input.hybridRetrievalEnabled
      : DEFAULT_SETTINGS.hybridRetrievalEnabled,
    embeddingModel: cleanString(input.embeddingModel, DEFAULT_SETTINGS.embeddingModel),
    semanticRerankEnabled: typeof input.semanticRerankEnabled === "boolean"
      ? input.semanticRerankEnabled
      : DEFAULT_SETTINGS.semanticRerankEnabled,
    localWritingModel: cleanString(input.localWritingModel, legacyWritingModel || DEFAULT_SETTINGS.localWritingModel)
      || DEFAULT_SETTINGS.localWritingModel,
    ollamaHost: normalizeSavedOllamaHost(input.ollamaHost),
    capturePolish: typeof input.capturePolish === "boolean" ? input.capturePolish : DEFAULT_SETTINGS.capturePolish,
    captureSuggestLinksAndTags: typeof input.captureSuggestLinksAndTags === "boolean"
      ? input.captureSuggestLinksAndTags
      : DEFAULT_SETTINGS.captureSuggestLinksAndTags,
    captureOcrLanguage: normalizeCaptureOcrLanguage(input.captureOcrLanguage),
    captureAsrLanguage: normalizeCaptureAsrLanguage(input.captureAsrLanguage),
    douyinCookiesPath: normalizeSavedAccessPath(input.douyinCookiesPath),
    xhsCookiesPath: normalizeSavedAccessPath(input.xhsCookiesPath),
    pinnedNotes: uniqueStrings(input.pinnedNotes),
    welcomeGuideShown: typeof input.welcomeGuideShown === "boolean"
      ? input.welcomeGuideShown
      : DEFAULT_SETTINGS.welcomeGuideShown,
  };
}

export function reconcileCalendarSelection(
  settings: OmdHomeSettings,
  calendars: ExternalCalendarDescriptor[],
): OmdHomeSettings {
  if (!calendars.length) return settings;
  const knownCalendarIds = new Set(calendars.map((calendar) => calendar.id));
  const selectedCalendarIds = settings.selectedCalendarIds.filter((id) => knownCalendarIds.has(id));
  return {
    ...settings,
    selectedCalendarIds,
    defaultExternalCalendarId: normalizeDefaultExternalCalendarId(
      settings.defaultExternalCalendarId,
      calendars,
      selectedCalendarIds,
    ),
  };
}

export function normalizeDefaultExternalCalendarId(
  defaultCalendarId: string,
  calendars: ExternalCalendarDescriptor[],
  selectedCalendarIds: string[],
): string {
  if (!defaultCalendarId) return "";
  const calendar = calendars.find((entry) => entry.id === defaultCalendarId);
  if (!calendar?.allowsModifications) return "";
  return selectedCalendarIds.includes(defaultCalendarId) ? defaultCalendarId : "";
}

function cleanString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeSavedOllamaHost(value: unknown): string {
  const candidate = cleanString(value, DEFAULT_SETTINGS.ollamaHost).replace(/\/+$/u, "");
  try {
    return normalizeLocalOllamaHost(candidate);
  } catch {
    return DEFAULT_SETTINGS.ollamaHost;
  }
}

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean))];
}

function normalizeCaptureOcrLanguage(value: unknown): string {
  if (value === "") return "";
  return typeof value === "string"
    ? normalizeOcrLanguageSet(value) ?? ""
    : DEFAULT_SETTINGS.captureOcrLanguage;
}

function normalizeCaptureAsrLanguage(value: unknown): OmdHomeSettings["captureAsrLanguage"] {
  if (value === undefined || value === null) return DEFAULT_SETTINGS.captureAsrLanguage;
  return value === "inherit-adapter-default" || value === "auto-detect" || value === "en" || value === "zh"
    ? value
    : "inherit-adapter-default";
}

function normalizeSavedAccessPath(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    return normalizeLocalAccessPath(value);
  } catch {
    return "";
  }
}
