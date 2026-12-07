**[English](README.md) | [简体中文](README.zh-CN.md)**

<div align="center">

<img src="docs/assets/omd-home-icon.png" alt="OMD Home pixel icon: a doorway inside a Markdown note" width="64">

<sub>OMD HOME // PUBLIC BETA 0.2.3 // CANDIDATE</sub>

# OMD Home

</div>

## About

OMD Home is an Obsidian desktop plugin for turning files and web pages into
Markdown notes, seeing what's on your calendar, and asking questions with
answers grounded in your own notes. Save a source, review suggested links and
tags, and keep the result in your own vault.

Capture needs the separately installed OMD backend. AI and Apple Calendar
integration are optional.

**[Get started →](#install)**

[English installation guide](docs/getting-started-mac.en.md) · [简体中文安装指南](docs/getting-started-mac.md)

[Star this repository on GitHub](https://github.com/omd-local/obsidian-omd-home) · [Follow the developer on LinkedIn](https://www.linkedin.com/in/jacquelin-r-915655123/)

<a href="docs/assets/omd-home-preview.png"><img src="docs/assets/omd-home-preview.png" alt="OMD Home in Obsidian with capture actions, upcoming events, and Markdown captures in Inbox." width="100%" /></a>

<sub>Edited Home preview with illustrative demo content. Personal titles have been replaced; the view is cropped to the top dashboard. Click the image to view it at full size.</sub>

## From a web page to a Markdown note

Paste an article URL into **Capture URL or file**. OMD saves a Markdown note
in your vault and lists it in **Inbox**. With local AI configured, review its
suggested links and tags before choosing **Apply**.

<img src="docs/assets/omd-home-capture-flow.svg" alt="Save a URL or file as Markdown, then review optional local AI suggestions before applying links and tags." />

## Install

> **First-install candidate testing:** download Home 0.2.3 from the matching
> successful PR #11 CI artifact for these UX updates (or the main artifact after merge), then follow the Mac guide in a test vault. Install OMD **0.3.0b6**
> separately for basic Capture and optional DeepSeek; no separate DeepSeek
> engine environment, app or native installer is required.
> **Engine beta available (2026-12-05):** the OMD 0.3.0b6 Release and matching Homebrew formula are public. Home 0.2.3 remains a plugin candidate.
> Home 0.2.3 Release assets are not published; versioned download/BRAT instructions
> apply after publication. The public plugin remains [Home 0.2.2](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.2).
> See [candidate scope and acceptance](docs/first-install-beta.md).

For a complete Mac walkthrough, follow the [English guide](docs/getting-started-mac.en.md)
or [简体中文指南](docs/getting-started-mac.md). The steps below pair the
**OMD Home 0.2.3 candidate** with [OMD CLI **0.3.0b6**](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6).
Install or upgrade the backend using Homebrew, or choose the guide's
[Python wheel alternative](docs/getting-started-mac.en.md#python-wheel).
Install the plugin and backend separately; basic conversion does not need AI.

<a id="from-a-github-release"></a>

### 1. Install the Obsidian plugin

You need **Obsidian desktop 1.11.4 or newer**. OMD Home is **desktop-only**;
it does not run on Obsidian Mobile.

For the current unmerged UI/readiness candidate, open [PR #11](https://github.com/omd-local/obsidian-omd-home/pull/11), select its latest successful CI run under **Checks**, and download **omd-home-pr-candidate**. Confirm `build-info.json`'s `source_commit` matches that PR head; retain `tested_commit` as its tested merge identity. After merging, use the main route below.

For main candidate testing, sign in to GitHub and open the [main CI runs](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml?query=branch%3Amain).
Choose the latest successful **push** run for the main commit you intend to test.
On its run summary, download **Artifacts → omd-home-main-candidate**. Check that
`build-info.json`'s `source_commit` and `tested_commit` both match that run's commit;
an old PR package does not contain later main changes.
Unpack it and install the three files inside `omd-home` using the same
[English](docs/getting-started-mac.en.md#manual-install) or
[简体中文](docs/getting-started-mac.md#manual-install) guide. The download includes
checksums, build information and test instructions. Artifacts are retained for
14 days; the guides explain expired or missing builds.

<details>
<summary><strong>After the 0.2.3 Release is published: BRAT and manual Release downloads</strong></summary>

Until it is listed in Community Plugins,
the easiest installation route is **BRAT**, a separate community plugin that
downloads and places the release files for you:

1. Open the vault where you want OMD Home. In **Settings > Community plugins > Browse**,
   search for **BRAT** by **TfTHacker**, then **Install** and **Enable** it.
2. In **Settings > BRAT**, select **Add beta plugin** and paste
   `https://github.com/omd-local/obsidian-omd-home`. Click outside the field and wait for the version list.
3. Choose **0.2.3**, leave GitHub token blank for this public repository,
   check **Enable after installing the plugin**, and select **Add plugin**.
4. Close Settings, press **Command–P**, and run **OMD Home: Open home**.

Choosing **0.2.3** pins that plugin version. BRAT does not install the backend,
models, or Calendar helper. Follow the full [English](docs/getting-started-mac.en.md#install-plugin)
or [简体中文](docs/getting-started-mac.md#install-plugin) guide for each click and the manual alternative.

<details>
<summary><strong>Install manually without BRAT</strong></summary>

1. Download the three assets from [release 0.2.3](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.3):
   [main.js](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/main.js),
   [manifest.json](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/manifest.json), and
   [styles.css](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/styles.css).
2. In the target vault, open **Settings > Community plugins**, turn on community plugins if needed,
   and select the **folder icon** beside Installed plugins. This opens the current vault's plugin folder.
3. Create an ordinary folder named `omd-home` there; on Mac use **Command–Shift–N**.
   Copy the three files directly inside it. Obsidian creates `.obsidian`; you do not need to create a hidden folder yourself.
4. Back in Community plugins, select the **refresh icon**, enable **OMD Home**,
   and run **OMD Home: Open home**. If absent, quit and reopen Obsidian.

Use files from the same release. GitHub's **Source code (zip)** is not an
installable plugin. The plugin files do not include OMD, Python, models, or
the optional Calendar helper. If the folder icon cannot open a missing directory,
the [manual Mac steps](docs/getting-started-mac.en.md#manual-install) explain how to enter the existing `.obsidian`
directory and create only the ordinary `plugins` and `omd-home` folders.

</details>

</details>

### 2. Install the local OMD backend for capture

OMD performs conversion on your computer. OMD Home does not install, update,
or bundle OMD, Python, Ollama, or the EventKit helper.

On macOS, use the [CLI installation guide](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md).
Use **OMD 0.3.0b6** for the current candidate. If Homebrew is already installed
and its prerequisites are ready, run in Terminal:

```bash
brew install omd-local/omd/omd
omd --version
omd doctor
omd capabilities --json
```

For an existing Homebrew installation, run `brew update` and
`brew upgrade omd-local/omd/omd` instead. Confirm **0.3.0b6** and protocol **1**
using the exact executable that Home checks.

An existing compatible OMD engine can connect and capture without Homebrew or
developer-tool setup. **Download OMD engine** checks that connection first.
The current Homebrew source-install route may require current Command Line Tools
and installs its own Python and
conversion dependencies. A downloaded bottle or an `xcode-select: install requested`
message does not prove installation completed. If Homebrew fails with an outdated
Command Line Tools or Tahoe error, open **Download OMD engine** for automatic tool
checks and specific repair steps, then choose **Check tools again**. Manual diagnostics are in
[English](docs/getting-started-mac.en.md#install-backend) or
[简体中文](docs/getting-started-mac.md#install-backend). This candidate improves
guidance; it does not remove those external prerequisites. Existing source/Python
environment users can retain the [public source-install route](https://github.com/omd-local/markdown-everything#quick-start).

The full Xcode app and `sudo xcodebuild -license accept` are not default setup
requirements. An uncertain tool check offers **Check tools again** first and a
clearly labelled manual installation option. A real missing prerequisite still
needs repair. After installing, use **Check OMD connection** to confirm success.

In **Settings > OMD Home**, scroll to **Capture and processing** and select
**Detect OMD** or **Check again**. These backend checks are separate from AI's
**Check setup**. Home scans common CLI locations and preserves custom paths;
see [Connect OMD](#connect-omd) if Obsidian resolves a different installation from
Terminal. Continue after the backend reports ready. AI, OCR, transcription and
Calendar are configured separately according to the features you use.

### 3. Save your first Markdown note

1. Open **Capture URL or file**.
2. Paste a simple public URL such as `https://example.com/`, or drag one small HTML or PDF file from Finder onto **Drop a local file here** inside the dialog.
3. For this first conversion test, leave **Polish Markdown** and **Review links and tags** off. Enable them after setting up local AI.
4. Select **Capture**, watch **Current task**, then open the saved note from **OMD Inbox** and check its content and source.

Next, add [OCR languages, audio transcription, local AI or Calendar integration](#choose-your-setup)
for the workflows you use. The separate backend browser UI is deferred; OMD
Home provides the Obsidian interface.

**Upgrading:** back up your vault, stop captures and disable the plugin before
replacing the three plugin files. Preserve `data.json`, your notes and any
separately installed helper. Upgrade the external CLI through its existing
Homebrew or source/Python environment route; the plugin does not update it.
See the Mac guides for recovery and helper upgrades.

## Core workflows

### One doorway, four rooms

Home, Omnibox, Calendar and Inbox are the four rooms behind one doorway into
your vault. Use each surface for a different part of your day; your Markdown
files remain the source of truth.

<img src="docs/assets/omd-home-system-overview.svg" alt="OMD Home system overview" />

#### Four rooms, one source of truth

| Surface | What it is for |
|---|---|
| **Home** | A centered dashboard for Today, Upcoming, Recent notes, Pinned notes, Vault tags, system health, and the work that needs attention. |
| **Omnibox** | Vault search, Obsidian and community commands, quick notes, URL or file capture, event creation, recording commands, and read-only `@` vault questions. |
| **Calendar** | Month, week, day, and list views for Markdown events plus explicitly selected macOS calendars. |
| **OMD Inbox** | Recent OMD captures, review-first link and tag suggestions, current work, failures, timestamps, details, retry, and cancellation. |

Widgets use a 12-column grid, move occupied cards out of the way, and keep their
layout per device viewport. Standard sizes are always available from each
widget menu, so a desktop layout does not have to fit a different screen.

### Bring sources in. Decide what changes.

Paste one public URL, paste one local file path, drop one file onto Home, or
paste a common Douyin or Xiaohongshu / Rednote share message that contains
exactly one HTTP(S) URL.
OMD Home starts a managed OMD process, reports progress, and leaves conversion
ownership with [Markdown Everything](https://github.com/omd-local/markdown-everything).

Local folder and one-item-per-line batch capture are not connected in OMD Home.
Capture writes the requested Markdown note immediately; only optional link and
tag changes wait for review.

#### Source menu

<img src="docs/assets/omd-home-source-menu.svg" alt="OMD source menu: documents, OCR images, local audio, webpages, public posts, media URLs, backend-only batches, and separate Douyin and Xiaohongshu cookie access." />

<details>
<summary><strong>Text version // formats, sources, and requirements</strong></summary>

| Source | Formats or examples | Requirements and limits |
|---|---|---|
| **Documents** | PDF, DOCX, PPTX, XLSX, HTML, CSV, JSON, XML, EPUB, ZIP | MarkItDown and the relevant converters. |
| **Images** | PNG, JPG, WEBP, TIFF, BMP | Tesseract OCR and the selected language packs. |
| **Audio** | MP3, WAV, M4A, FLAC, OGG | Local Whisper, its model, and ffmpeg must be installed; see the Mac guide for the Apple Silicon setup. |
| **Web** | Articles, WeChat, public webpages | A source adapter or web conversion; source access rules apply. |
| **Public posts** | Reddit, X, Bluesky, Mastodon, Threads, Hacker News, Telegram | Bounded public adapters; browser login does not guarantee converter access. |
| **Media URLs** | Apple Podcasts, YouTube, TikTok, Bilibili | Metadata and local transcription; install the selected route's tools and model, including yt-dlp for video URLs. Missing tools or source access can stop Capture. |
| **Local batches** | Folders and saved one-item-per-line lists | Backend CLI only; each item is routed independently. Not connected to Home Capture. |
| **Douyin / Xiaohongshu (Rednote)** | A URL or supported single-link share message | Normally require separate Netscape-format `cookies.txt` exports from `douyin.com` and `xiaohongshu.com`, respectively. Use only authorised accounts and content; do not reuse cookie files across platforms or commit them. |

</details>

OMD does not bypass paywalls, login gates, captchas, access controls, or platform
restrictions. Public posts may be deleted, private, quarantined, region-blocked,
or rate-limited. See the **Douyin and Xiaohongshu / Rednote access** setup below
for local cookie paths and readiness checks.

#### Improve a note without losing the source

- **Review links and tags** is proposal-only. Nothing is written until you explicitly press **Apply**.
  Suggested note topics remain ideas only, new tags start unchecked, and adding the proposal summary is optional.
  Applying suggestions keeps the note in Inbox; **Done reviewing** is the only action that marks it Reviewed.
- The **Polish Markdown** and **Review links and tags** capture toggles appear
  only in the Capture dialog. New captures remember the last submitted choices. Cancelling the
  dialog does not change them. Polish Markdown is off by default.

Open a note's **AI tools > Improve formatting**, or run **OMD Home: Improve
note formatting**, to preview a local formatting pass and choose whether to
apply it. Rich captures limit the pass to their Body or Transcript; source
metadata, images, and OCR remain protected. Rejected output leaves the note
unchanged. This requires a backend advertising the local writing interfaces.

When OMD flags an incomplete or problematic transcript, **Review and repair
transcript** offers a separate review flow. Inspect the proposed repair before
applying it; automatic tests do not guarantee every speech segment is correct.

### Ask the vault. See the evidence.

Type `@` in the omnibox to ask a question. Vault Q&A is read-only and renders
its answer in an owned result panel with evidence chips, retrieval mode,
elapsed time, and **Copy result**.

Open the cited notes to check the evidence before using an answer.

<img src="docs/assets/omd-home-vault-ai.svg" alt="OMD Home vault Q&A flow" />

Keyword + semantic search combines keyword matches with a locally installed embedding
model. If semantic search fails, OMD Home labels the keyword-only fallback instead of
claiming a combined result. Optional semantic reranking is off by default.

Vault answers describe the evidence actually retrieved, not the whole Vault. A one-source
answer begins with **Based on 1 retrieved note.** Direct evidence appears under **From the
note** (or **From your notes**), while a non-empty interpretation appears under **What this
may mean**. Each substantive claim must carry an inline source citation. Vault links are
restored locally after a cloud answer returns.

For model selection and optional hosted answers, see [local AI and cloud answers](#local-ai-and-cloud-answers).

### Calendar sync with no silent winner

Create a vault-only Markdown event or link it to a writable calendar selected
in settings. OMD Home never enables every calendar by default.

<img src="docs/assets/omd-home-calendar-flow.svg" alt="OMD Home calendar sync flow" />

- **Vault**, **Calendar**, and **Linked** are live source filters. At least one
  source remains visible.
- Google Calendar and Outlook Calendar can participate when they have already been added to macOS Calendar.
  Their calendars must also be explicitly selected in OMD Home.
- Start and End use local date and time controls. An all-day End is the
  exclusive calendar date.
- When both linked copies change before sync, OMD Home asks which side to keep.

## Choose your setup

Start with the vault and basic capture, then add tools for the workflows you
want. The plugin checks each backend capability before enabling its integration.

| Capability | Minimum setup | Boundary |
|---|---|---|
| Home, search, commands, quick notes, Markdown events | Obsidian desktop | Current vault only |
| URL, social share-message, and file capture | A compatible local OMD install, discovered automatically when possible; social captures require the exact capture-auth capability contract and, when needed, a provider-specific Netscape `cookies.txt` | One submitted URL, supported one-URL Douyin/Xiaohongshu share message, or file; URLs contact their source |
| Image OCR | Tesseract and the selected language packs | Image text; no promise of scanned-PDF OCR |
| Audio transcription | A local Whisper installation, its model, and ffmpeg | The Mac guide uses Apple Silicon MLX; tools and models are separate from the plugin |
| Link and tag proposals | A compatible OMD executable and local Ollama | Review-first; no write before Apply |
| Local Vault Q&A | OMD with retrieval support, a Python interpreter, and local Ollama | Bounded evidence over loopback; read-only |
| Hosted answer providers | OMD with `ai_service`, provider-model discovery, credential support, and per-question consent grants; DeepSeek requires OMD 0.3.0b6 or a later compatible release | Retrieval stays local; after approval the provider receives only the question, bounded excerpts, and opaque source IDs. OMD Home does not add source filenames or paths; text already written inside an approved excerpt is sent exactly as previewed. |
| Keyword + semantic search | A local embedding model selected in settings | Derived vectors stay local; query vectors are not persisted |
| Apple Calendar sync | macOS 14+, EventKit helper, Calendar permission | Explicitly selected calendars only |
| Google or Outlook calendar sync | Account already added to macOS Calendar | Uses the same selected EventKit calendars |

This table describes the plugin's integrations. Availability depends on the
installed backend's advertised capabilities and optional tools. OMD **0.3.0b6**
provides the shared backend for basic Capture and the DeepSeek disclosure fix.
Start with basic capture, then follow the [optional DeepSeek setup](docs/getting-started-mac.en.md#deepseek-candidate)
only if you need it.

### OCR and audio transcription

Capture keeps OCR and speech recognition separate. On first use, image text
starts with **English** and speech starts with **Auto-detect speech**. Set
vault-wide choices under **Recognition defaults** in Settings, or follow the
language-settings link in the first-run **Welcome to OMD Home** view. OCR can
use `chi_sim+eng` or `chi_tra+eng`; speech can use explicit `en` or `zh`.
Existing saved choices, including **No language preference**, are preserved.
Changing a language in Capture affects only that capture; Retry preserves the
choice without changing your vault defaults.

Capture language scope is deliberately narrow. OCR applies to images,
screenshots, and enabled article-image OCR, not ordinary webpage text or
ordinary/scanned PDF pages. OMD Home does not promise automatic OCR-language
detection. **No language preference** sends no explicit language flag, so the
lower-priority converter setting remains in control. **Auto-detect** explicitly
requests speech-language detection. Polish Markdown is a post-conversion
cleanup step; it is neither OCR nor translation. If an OCR
preset fails, install the named Tesseract language pack and check
`tesseract --list-langs` before retrying.

The [audio transcription steps](docs/getting-started-mac.en.md#7-optional-local-transcription-on-apple-silicon)
cover Whisper and its default model. A first model download needs network
access and disk space; complete a short real capture before a demo.

### Local AI and cloud answers

OMD Home supports explicit answer-provider setup for local Ollama on this computer,
Ollama Cloud through the local Ollama app, OpenAI API, and Anthropic API.
DeepSeek API uses the same OMD **0.3.0b6** installation as Capture, including
the previously validated disclosure fix. Follow the
[optional DeepSeek checks](docs/getting-started-mac.en.md#deepseek-candidate).
The release owner [confirmed real-account acceptance on 2026-12-03](docs/deepseek-acceptance.md).
Missing, unverified or expired disclosures still block requests; a ready
disclosure does not validate an API key or guarantee model availability.

Settings provide:

- **Check setup** for the selected provider, model, and safety boundary.
- **Test semantic search** for local retrieval.
- `OMD Home: Refresh local AI models` from the command palette when you want to
  rescan local Ollama models without changing the saved selection.

<details>
<summary><strong>ASK VAULT SETUP // local by default, cloud by per-request approval</strong></summary>

1. [Install the Ollama Mac app](https://ollama.com/download), move it to
   Applications, open it, and leave it running. OMD Home checks the macOS CLI
   separately from the daemon and uses the verified program inside Ollama.app
   when available, so Terminal does not need an `ollama` PATH entry. The
   [complete Mac guide](docs/getting-started-mac.en.md#8-optional-local-ai-formatting-and-semantic-search)
   includes the model, writing, and retrieval checks.
2. If you want local Vault Q&A, enrichment, or Polish Markdown, choose a
   compatible local text model, then run **Check setup**. `qwen3:4b-instruct`
   is an optional default. **Use another model** on Home opens the matching
   **Answer model** or **Local writing model** setting. Choose a downloaded model,
   or **Custom… → Save model → Check setup** with its exact local model ID.

   When the checked catalog is missing your selected answer or writing model,
   Home's **Needs attention** card and Settings show its exact safe command and
   **Copy install command**. Copying shows **Copied** and tells you where to run
   it; a clipboard failure leaves the command selectable. Run it in Terminal,
   wait for the download to finish, then choose **Check setup** again.
   On macOS the copied command uses the verified full executable path, including
   user Applications paths with spaces. While CLI discovery is pending, no install
   command is offered. If unavailable, follow the displayed Applications/first-run
   repair steps or **Download Ollama**, then **Check setup** to retry. These checks
   use file access and bounded `--version` calls; they do not install or change PATH.
   That check refreshes the catalog and verifies the same model. Unreachable
   Ollama and incompatible models receive different recovery guidance; the
   plugin does not download or switch a text model for you.

3. To add semantic search to keyword search, choose a local embedding model such
   as `bge-m3` under **Advanced AI controls > Vault retrieval**, then press
   **Test semantic search**. If the selected model is missing, use
   **Copy install command**, run the command yourself in Terminal, wait for it to
   finish, then run **Check setup** and **Test semantic search** again. Copying,
   checking setup, and asking a question do not download a model.
   **Switch to keyword search** turns off semantic search for
   future vault questions and saves that choice; keyword search needs no embedding model.
4. In **Settings > OMD Home > AI answers**, choose an answer provider.
   - For **Ollama on this computer**, choose a local model and press **Check setup**.
     A downloaded model marked **unverified** is still selectable when Ollama
     omits capability metadata; Check setup inspects it before use.
   - For **Ollama Cloud**, follow [Ollama Cloud](#ollama-cloud) for the
     first-run sign-in, model selection, and per-request preview flow.
   - For **OpenAI API**, **Anthropic API**, or **DeepSeek API**, configure a
     developer API key, enable the selected provider's **Allow … answers**
     setting, choose a model from the catalog, and run **Check setup**.
     DeepSeek uses the same [OMD 0.3.0b6 backend](docs/getting-started-mac.en.md#install-backend).
     On macOS, paste the actual API key into the password field and press
     **Save & check** to store it in macOS Keychain and immediately check the
     provider connection. On Windows and
     Linux, set `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `DEEPSEEK_API_KEY` before starting
     Obsidian. Keys never enter notes or plugin settings.
     OpenAI API billing stays separate from ChatGPT subscriptions, and Anthropic API billing stays separate from Claude subscriptions.
5. If local models changed on disk, run **OMD Home: Refresh local AI models**
   from the command palette, then return to **Check setup**.
6. Leave the Python bridge override blank to use the bridge bundled in
   `main.js`. On macOS/Linux, Home follows the installed CLI launcher's
   shebang to find its Python environment. On Windows, it verifies `python.exe`
   beside the launcher or at the root of its `Scripts` environment. For a
   non-standard environment, set an explicit Python executable.

#### Ollama Cloud

Ollama Cloud requires an Ollama account and whatever cloud billing or usage rules Ollama applies to cloud models. OMD Home only reads the local Ollama app's cloud state; it does not manage Ollama billing or switch providers for you.

1. Sign in to Ollama:

   ```bash
   ollama signin
   ```

2. Confirm a cloud-backed model is available:

   ```bash
   ollama pull gpt-oss:120b-cloud
   ollama run gpt-oss:120b-cloud
   ```

3. In **Settings > OMD Home > AI answers**, choose **Ollama Cloud**.
4. Press **Check setup** to load the detected cloud model metadata.
5. Select the cloud-backed model you want to use.
6. Turn on the selected provider's **Allow … answers** toggle only when you want `@`
   questions to send the question plus bounded evidence excerpts. The label always matches the
   current provider, for example **Allow Ollama Cloud answers**.
7. Review the preview modal every time. Cancel sends nothing; Send keeps the selected provider and model fixed.

Official provider references:

- [Ollama API introduction](https://docs.ollama.com/api/introduction)
- [OpenAI API model docs](https://developers.openai.com/api/docs/models)
- [Anthropic API overview](https://platform.claude.com/docs/en/api/overview)
- [DeepSeek API docs](https://api-docs.deepseek.com/api/deepseek-api)

OMD Home does not download models, auto-select models, or auto-switch providers.
Model installation commands are copied for you to run independently in Terminal.
Local answer and writing dropdowns show all downloaded models that
stay on this computer. Compatible completion models and models awaiting
capability verification are selectable; known incompatible models remain
visible but disabled with a reason. Remote-backed models stay out of the local
catalog. An incompatible, remote-backed, or stale saved selection remains
visible with recovery guidance and is never silently replaced.

If you want Ollama itself to run in local-only mode, you can still set
`disable_ollama_cloud` in `~/.ollama/server.json` or export `OLLAMA_NO_CLOUD=1`
inside Ollama. OMD Home does not require that setting for local model use, and
it never writes the file for you.

</details>

### Apple Calendar setup

<details>
<summary><strong>CALENDAR SETUP // EventKit and selected accounts</strong></summary>

Apple Calendar integration needs macOS 14+ and a separately built EventKit helper.
Follow the [complete Calendar steps](docs/getting-started-mac.en.md#11-optional-apple-calendar)
to clone the pinned 0.2.3 source, build with Swift 6+ and Xcode Command Line
Tools, and copy `omd-eventkit` through Finder into the actual plugin folder.
The helper build uses `sh scripts/build-eventkit.sh`; it needs neither Node.js
nor npm dependencies. Markdown-only events need no helper.

In **Settings > OMD Home > Calendar**, select **Refresh calendars**, grant the
requested macOS permission, enable only approved calendars, and choose a writable
**Default calendar**. Create a test event in OMD Home with **Destination** set to
**Vault + [your calendar]** and check both copies. A system Calendar event alone
does not automatically become a vault note.

For a helper stored elsewhere, paste its actual executable path into
**Advanced Calendar helper > Helper override**. Do not select a source directory.

Windows and Linux keep Markdown calendar features but do not expose Apple
Calendar controls.

</details>

### Douyin and Xiaohongshu / Rednote access

Some public posts need your own signed-in browser session. Export a separate
Netscape `cookies.txt` file for each platform, then add its local path in OMD Home.

1. **Export the current website's cookies.** Follow the
   [step-by-step cookie guide](docs/social-capture-cookies.md) for Chrome's
   **Get cookies.txt LOCALLY**, Firefox, or an advanced Terminal alternative.
   Already have a file? [Go straight to adding it in Obsidian](docs/social-capture-cookies.md#add-the-file-in-obsidian).
2. **Return to Settings → OMD Home → Capture and processing → Social capture access**,
   or expand **Site access** in **Capture URL or file**. Drag your file from Finder
   onto **Douyin cookies** or **Xiaohongshu / Rednote cookies**, or paste its absolute
   path. Keep the files outside your vault and Git repositories; the two fields
   are separate and never substitute for each other.
3. **Capture a public post you can open in your browser.** Select **Capture** to
   check access and start conversion. Find the Markdown note in **Home → Inbox**.
   If the session expires, sign in again, export a fresh file, update the path,
   then use **Needs attention → Retry capture**.

**[English cookie guide](docs/social-capture-cookies.md) · [中文 Cookie 操作指南](docs/social-capture-cookies.zh-CN.md)**

Home saves paths only; it does not import your browser session automatically.
Local OMD uses matching cookies for approved platform HTTPS requests, never AI
providers. Cookie files can represent your login: use authorised accounts and
content, and never commit or share the files. Exporting cookies does not guarantee
that a platform will allow capture.

<details>
<summary><strong>Readiness checks and retries</strong></summary>

Paste a URL or a platform share message containing exactly one HTTP(S) URL.
Start with a real public post you can open; illustrative short links are not test
content. Before Capture closes, OMD Home runs a source-specific check. Missing,
unreadable, invalid-format, wrong-domain, and expired cookie files produce
corrective messages without exposing the full local path. See the guide's
[troubleshooting table](docs/social-capture-cookies.md#if-something-needs-attention).

For a Xiaohongshu short link, the first check is provisional because the final
host is known only after redirect. Local OMD checks the resolved destination
again before using cookies; a rejected redirect never receives them.

Social capture needs an OMD capability contract advertising
`capture_auth_options.share_text.supported: true`,
`capture_auth_options.share_text.requires_single_http_url: true`, and
`capture_auth_options.platform_cookie_flags` with `douyin: --douyin-cookies`
and `xhs: --xhs-cookies`. If it is missing or differs, update OMD and choose
**Check again** under **Capture and processing**. **Retry capture** restores
the original source and choices, using the current saved cookie paths so a
repaired or replaced file is used.

</details>

## Platform support

| Platform | Available now |
|---|---|
| **macOS desktop** | Home, Inbox, omnibox, and Markdown events; capture and AI require compatible tools. Selected-calendar sync requires macOS 14+ and the helper. The external CLI follows its documented Homebrew/Python prerequisites; see the guide for candidate test limits. |
| **Windows and Linux desktop** | Home, capture, Inbox, omnibox, Markdown events, and local AI; no Apple Calendar integration |
| **Mobile** | The plugin is desktop-only. |

## Privacy and failure boundaries

- No OMD Home telemetry, ads, account creation, or payment flow.
- No helper install, executable update, model download, or automatic model switch.
  Model setup displays a validated command; copying it does not execute it.
- OMD setup actions copy official text or open an external guide. They never
  execute an installer or mutate a Python environment.
- OMD Home reads and writes the current vault. A local file capture reads only
  the external path you explicitly submit; it does not scan neighboring files.
- Some local processing creates temporary Markdown or audio copies in the system
  temporary directory. Normal cleanup removes them; interrupted processes can
  leave temporary files. They are not uploaded by this temporary-file step.
- **Review transcript** also caches a complete audio copy at
  `<vault>/<configDir>/plugins/omd-home/transcript-repair-cache/<session>/source.m4a`.
  `<configDir>` is the vault's configuration directory, normally `.obsidian`;
  a custom configuration directory changes this location. Closing the review
  attempts to delete its session cache. A crash or failed deletion can leave
  audio behind; old sessions are not automatically swept at startup. Backup or
  sync tools that include this directory may copy the audio. To remove leftovers,
  close transcript review and stop audio processing, then delete only the stale
  session folders or `transcript-repair-cache` inside this plugin's directory.
  Keep your notes, `data.json`, and the rest of the plugin folder.
- Optional social capture stores separate local cookie paths. See the
  [cookie access boundaries](#douyin-and-xiaohongshu--rednote-access) before
  enabling these routes.
- Optional EventKit integration uses local macOS permissions and only the
  calendars selected in OMD Home.
- URL conversion is local-first, not offline: OMD contacts the URL you submit.
- Review-first note enrichment sends only bounded note content, ranked
  candidate metadata, and bounded vault tags to the detected local OMD
  installation.
- Polish Markdown sends only the captured note content needed for that local
  cleanup pass.
- Retrieval, capture, enrichment, and embedding work remain local. Only an
  explicitly approved cloud answer request sends selected evidence to its
  provider. Review generated answers, links, and tags before relying on them.

<details>
<summary><strong>Local AI endpoints and per-request cloud approval</strong></summary>

Local Ollama remains the default answer path. Hosted providers are explicit
opt-ins: every cloud answer request shows a preview with the selected provider,
model, and bounded evidence excerpts before anything leaves the device. OMD Home sends only the question plus the selected local evidence snippets; it never sends the whole vault. The UI uses that preview only for the immediately approved request; there is no silent fallback across providers or auto-switch to another provider.

Local endpoint rules:

- The live local Ollama path defaults to `http://localhost:11434`. A manual
  endpoint may use `localhost`, `127.0.0.1`, or `[::1]` with an explicit custom
  port. Select **Save endpoint** before checking the new daemon; the previous
  verified setup is invalidated only when that explicit save succeeds. LAN and
  remote hosts, credentials, paths, queries, fragments, proxies, and redirects
  are rejected.
- Local answer mode, note enrichment, Polish Markdown, and local embedding-based
  retrieval stay on loopback Ollama. Cloud availability does not block local
  model selection.

</details>

## Troubleshooting

**Needs attention** shows setup and capture failures with a recovery action.
Start with the matching check below, or use the [Mac troubleshooting guide](docs/getting-started-mac.en.md#troubleshooting).

| Problem | What to check |
|---|---|
| OMD is missing or still reports b4 | Update the backend, select **Check again** under **Capture and processing**, and check the executable selected under Advanced OMD paths. |
| OCR language is unavailable | Run `tesseract --list-langs` and install the required language pack. |
| Audio transcription fails | Check the Whisper program, downloaded model and ffmpeg; follow the Apple Silicon transcription steps in the Mac guide. |
| Local AI cannot connect or use a model | Start Ollama, confirm a compatible downloaded model, then run **Check setup**. |
| A social post cannot be captured | Check source access, the matching platform cookie file and the readiness message. A browser login does not guarantee converter access. |
| Reddit Capture fails | The bundled bridge automatically tries Reddit's public embed for the original post when the engine cannot read its JSON/old HTML. If all automatic sources fail, the card shows the reason; **Open Reddit → Paste page text** remains a manual recovery option. |
| Apple Calendar is missing | Check the separate helper, macOS permission and explicitly selected calendars. |

[Report a bug or request a feature](https://github.com/omd-local/obsidian-omd-home/issues)
with your plugin/backend versions and relevant check output. Remove private
paths and credentials; never include cookies or API keys. Use the
[security policy](SECURITY.md) for private vulnerability reports.

### Capture a Reddit post

Paste a Reddit post URL into **Capture URL or file** and run Capture. If the
engine cannot read Reddit's JSON or old HTML, the bundled plugin bridge
automatically reads the original post from Reddit's official public embed.
The resulting note appears in **OMD Inbox**, under
`Sources/Reddit/`, with the source URL, author, body and your tags. No copy/paste
of the body, browser session, AI, third-party proxy or engine update is required.
The embed provides the original post. The bridge also attempts Reddit's public
discussion endpoint for top comments; when available, the note includes them
under **Top comments**. If Reddit denies that request, the note says comments
were unavailable. Scores are optional, and the note identifies its sources.

The fallback uses the Python environment of your existing compatible OMD CLI.
If you configured a custom Python bridge, update it or choose **Use bundled**
beside **OMD Home bridge override** in **Advanced OMD paths**.

#### If all automatic sources fail

Reddit may deny all automatic sources even when a post opens in your browser.
Turning off **Polish Markdown** and **Review links and tags** does not change
Reddit's access restrictions. A browser sign-in is not shared with OMD.

1. In the failed Capture card, choose **Open Reddit** and confirm you can read the post.
2. Copy the post title and body, return to Home and choose **Paste page text**.
3. Fill in **Title** and **Post text**, then choose **Save to inbox**. The saved
   Markdown note opens and appears in **OMD Inbox**, under `Sources/Reddit/`.

This recovery path saves only explicitly pasted text, retains the original post
URL and tags, and labels the note `capture_method: pasted_text`. It does not
read browser cookies or the clipboard, fetch missing comments, use AI, or require
a new engine version. Existing notes are not overwritten. If Reddit returns
HTTP 429, wait before retrying automatic Capture.

### Connect OMD

On startup, OMD Home checks safe common executable locations
used by Homebrew, MacPorts, user installs, and local Python environments. It
probes candidates for the compatible OMD capability contract and can continue
past a missing or outdated candidate to find a current one.

Search and Capture appear first in Home. **Needs attention** sits below them,
to the left of **OMD Inbox** in wider panes; narrow panes stack these sections.
If no compatible install is found, **Needs attention** offers **Download OMD engine**.
It opens an installation window that checks
Homebrew on macOS, links to its official installer when needed, and provides
`brew install omd-local/omd/omd` to copy into Terminal. Return to that window and
select **Check again** after installation; a successful check enables
**Capture URL or file**. Settings still offers **Copy install steps** and
**Check again** under **Capture and processing**. Installation runs outside
Obsidian; the plugin only checks readiness and copies commands.

Most users should leave **Advanced OMD paths** closed. Open it only to select a
specific OMD or Python environment when automatic discovery cannot reach the
right one. Clearing the OMD override restores automatic discovery.

If Terminal and OMD Home appear to use different installs, run `omd --version`
and `omd capabilities --json` against the executable path shown by OMD Home.
Capability checks determine readiness; a version number alone does not verify
every optional tool or model.

To launch the bundled bridge, OMD Home may read the detected OMD launcher's
file to inspect its shebang and validate the selected interpreter. Existing
optional app-runtime compatibility uses isolated Python with bytecode writes
disabled; this release does not distribute an app. Home starts only the local executable you
configured or that passed automatic capability checks.

### Commands and status

The command palette exposes the main workflows without requiring the Home view
to be open:

<details>
<summary><strong>Commands, task status and cancellation</strong></summary>

- **Open home** and **Focus omnibox**
- **Open calendar**, **Create event**, and **Sync linked calendar events**
- **Capture URL or file** and **Cancel active OMD action**
- **Check OMD setup** and **Open OMD install guide**
- **Open language settings** and **Improve note formatting**
- **Suggest links and tags**
- **Refresh local AI models**, **Check local AI connection**, and
  **Test local AI embeddings**
- **Start or stop recording**, **Start recording**, and **Stop recording**
- **Refresh macOS calendars**

The omnibox **Commands** action also searches commands from Obsidian core and
enabled community plugins. Recording exposes a wrapper command that delegates to Obsidian's own recorder toggle or Start/Stop commands; if the underlying recorder is unavailable, OMD Home should tell you how to enable it rather than guess a second recorder state.

**Current task** shows only active work. **Cancel** appears only while that work
can still be stopped; after OMD has saved a capture, the short Inbox/indexing
finalization remains visible without a misleading Cancel button. **Needs
attention** owns unresolved failures with a timestamp, safe source label,
details, and the right recovery action for that failure, such as capture retry,
Local AI checks, or Calendar follow-up. A failed capture keeps its own Retry even
if a later setup check reports another issue. Missing or incompatible OMD,
Ollama, model, bridge, and EventKit states surface there instead of failing
silently.

Share-message extraction is deliberately limited to Douyin and Xiaohongshu /
Rednote. Paste an ordinary webpage URL by itself. Text with no HTTP(S) URL,
more than one URL, or a non-HTTP(S) scheme is rejected instead of guessing.

- Public URL capture processes one submitted source, including required
  redirects and media resources. A local file capture reads only the single
  file path you submit.
- Drag and drop, `~/` paths, and shell-escaped spaces are normalized without
  evaluating a shell command.
- Capture continues when the Home tab is backgrounded or closed. Cancel,
  plugin unload, or quitting Obsidian stops plugin-owned child work. On macOS
  and Linux, cancellation also stops the OMD process group, including nested
  `yt-dlp`, `ffmpeg`, and Whisper work, with a bounded forced stop if needed.

</details>

## Development and release

[![CI](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml/badge.svg)](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/omd-local/obsidian-omd-home?style=flat-square&label=release)](https://github.com/omd-local/obsidian-omd-home/releases/latest)

### From source

<details>
<summary><strong>Build current main and install into a test vault</strong></summary>

```bash
git clone --branch main --single-branch https://github.com/omd-local/obsidian-omd-home.git
cd obsidian-omd-home
npm ci
npm run build
```

This builds current `main`, which changes over time. For a candidate artifact,
check out its exact `build-info.json` `source_commit` before building. The
`0.2.3` tag becomes available only after that plugin Release is published.

If you also want to test Apple Calendar integration from source on macOS, build
the helper before installing into the repository test vault:

```bash
npm run build:eventkit
npm run install:test-vault
```

`npm run install:test-vault` always copies `main.js`, `manifest.json`, and
`styles.css` into this repository's disposable `test-vault/`, preserving an
existing plugin `data.json`. It also copies `dist/omd-eventkit` when a built
executable helper is present. Settings and this optional helper are not release assets.

</details>

### Checks and contract fixtures

<details>
<summary><strong>Run checks and review backend contract updates</strong></summary>

Run typecheck, lint, tests and the production build:

```bash
npm run check
```

To check the copied OMD enrichment contract fixtures without writing:

```bash
node scripts/sync-omd-contract-fixtures.mjs /path/to/omd
```

After reviewing upstream contract and validator changes, accept an intentional
fixture update with `--accept`.

</details>

### Release and contributor guides

| Read this | When you need it |
|---|---|
| [Mac guide: English](docs/getting-started-mac.en.md) / [简体中文](docs/getting-started-mac.md) | Downloads, backend, first capture, optional features, upgrades, and recovery |
| [Manual test plan](docs/manual-test-plan.md) | Exact desktop QA, local AI benchmarks, background work, reload, and unload cases |
| [Native Obsidian acceptance on another Mac](docs/native-obsidian-acceptance.md) | Download a GitHub candidate, complete first Capture, and record native UI results |
| [Update and verification log](docs/update-log.md) | Dated changes, checks, release provenance, and remaining acceptance work |
| [Release checklist](docs/release-checklist.md) | Community Plugins packaging, privacy, compatibility, and release gates |
| [Community directory submission](docs/community-directory-submission.md) | Prepared listing copy, official preview scan, release assets, and account handoff |
| [Security policy](SECURITY.md) | Supported versions and private vulnerability reporting |
| [Third-party notices](THIRD_PARTY_NOTICES) | Licences and notices for bundled third-party components |

<details>
<summary><strong>Release packaging and acceptance</strong></summary>

GitHub release assets contain exactly `main.js`, `manifest.json`, and
`styles.css`. External helpers remain optional manual prerequisites and must not
be assumed present after a Community Plugins install.

Pushing a tag matching the manifest version builds a draft GitHub release.
Verify the three downloaded assets and install them in a clean test vault before
publishing the draft. Mark releases with incomplete desktop acceptance as
prereleases and describe the remaining validation gaps in their release notes.

The plugin release tag must exactly match `manifest.json`, without a `v`
prefix. Helpers, models and runtimes are separate from the three plugin assets.

</details>

## Author

OMD Home is maintained by [shion92](https://github.com/shion92) and OMD Local
contributors.

## License

[![License: PolyForm Shield](https://img.shields.io/badge/License-PolyForm%20Shield-202124?style=flat-square)](LICENSE)

OMD Home is source-available under the
[PolyForm Shield License 1.0.0](LICENSE). Company-wide internal use is
permitted. You may not use OMD Home to provide or market a product or service
that competes with OMD Home or the OMD product family without a separate
license from the copyright holders.

The licence text controls if this summary and the licence differ. Third-party
components remain under their own licences; see
[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

<div align="center">

**CAPTURE ON REQUEST -> REVIEW AI CHANGES -> KEEP THE VAULT YOURS**

[Get started](#install)

</div>
