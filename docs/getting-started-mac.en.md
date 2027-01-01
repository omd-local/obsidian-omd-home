# Install on a Mac and complete your first Capture

[Back to OMD Home](../README.md) · [简体中文](getting-started-mac.md) · **English**

Start with the Community plugins search in [section 2](#install-plugin). If OMD
Home does not appear in your app, [install the published 0.2.9 Release manually](#manual-install).
The [public listing](https://community.obsidian.md/plugins/omd-home) provides
project details. Neither route needs a GitHub account, Git or Node.js; BRAT is
another optional installation method.

Follow **prepare a vault → install the plugin → install the OMD backend → save your first webpage**
in sections **1 → 2 → 4–6**. Skip section 3 unless you choose manual installation.
Transcription, AI, and Apple Calendar are optional additions afterward.

This guide pairs **OMD Home 0.2.9** with the separately installed **OMD CLI 0.3.0b7 beta**
for basic Capture and optional DeepSeek. The plugin provides the Obsidian interface;
the backend converts sources. Installing the plugin does not install the backend
or models. OMD's separate browser UI is deferred and is not needed for Home.
For an explicitly requested unreleased build, use the [optional CI testing guide](first-install-beta.md#optional-test-a-ci-candidate).

**One optional Companion install:** [OMD Companion](companion-install.md) provides
the Calendar component and an optional Capture setup. Choose **Calendar only**
to avoid Capture dependencies, or **Capture + Calendar** to reuse OMD or install
it through existing Homebrew. Compatible existing installations can be skipped.

| What you want to do | Where to stop |
|---|---|
| Explore Home, note search, and Markdown calendar events | Complete sections 1–2 |
| Save webpages or files as Markdown | Continue through sections 4–6 |
| Use Apple Calendar only | After sections 1–2, go straight to section 11; no Capture dependencies |
| Transcribe audio or use AI | After basic Capture succeeds, choose the relevant sections 7–9 |

## 1. Check your Mac and prepare a vault

1. Open the **Apple menu → About This Mac** and record the chip and macOS version. CLI installation follows Homebrew or your existing Python environment requirements. Optional Apple Calendar integration requires **macOS 14+**. This guide does not provide a standalone app package.
2. If Obsidian is installed, open it. Otherwise, download the Mac version from the [Obsidian website](https://obsidian.md/download), open the download, drag Obsidian into **Applications**, and launch it from there. You need desktop **1.11.4 or newer**.
3. **Existing vault:** open the vault where you want to use OMD. Plugins are installed per vault; stay in this same vault throughout the instructions.
4. **New to Obsidian:** in the vault management window, find **Create new vault → Create**, enter `OMD Demo`, use **Browse** to choose your Documents folder, then select **Create**. From an open vault, use the bottom-left vault menu → **Manage Vaults…**. See the [official vault guide](https://obsidian.md/help/manage-vaults).

A vault is an ordinary folder containing your notes. Obsidian creates its hidden `.obsidian` settings directory when you open it; **you do not need to create that hidden directory yourself**. Use Obsidian's folder button to open the plugin directory for manual installation.

The instructions use the English labels shown by OMD. Open **Settings** using the bottom-left gear or **⌘,**. **⌘** means Command, **⇧** means Shift, and Return is the Enter key.

<a id="2-after-release-optional-installation-with-brat"></a>
<a id="2-optional-installation-with-brat"></a>

## 2. Install from Community Plugins

<a id="install-plugin"></a>

1. In your target vault, open **Settings → Community plugins**. In Obsidian 1.15.1, read the notice and select **Exit Restricted mode** if shown. Older versions may show **Turn on community plugins** instead.
2. Select **Browse**, search for `OMD Home`, and open only the result for `omd-local/obsidian-omd-home`. **No matching result?** [Install the published 0.2.9 Release manually in section 3](#manual-install), then continue to section 4. Do not install a similarly named plugin.
3. Select **Install**, wait for the download to finish, then select **Enable**.
4. Close Settings. The first-use **Welcome to OMD Home** note opens once. Press **⌘P**, type `OMD Home: Open home`, and select that command. Use **OMD Home: Open setup guide** whenever you want to return to the current guide.

**Success check:** Home opens and OMD Home appears under **Community plugins → Installed plugins**. Continue to [section 4](#install-backend); skip section 3. Capture needs the separately installed backend. The directory installs the current published plugin, without OMD, Python, models or the Calendar helper.

<details>
<summary>Optional: pin a specific release with BRAT</summary>

[BRAT](https://community.obsidian.md/plugins/obsidian42-brat) is a separate third-party community plugin by **TfTHacker**. Use this alternative only if you want to select a particular published version. Do not install a second copy after completing the directory steps above.

1. In your target vault, open **Settings → Community plugins**. In Obsidian 1.15.1, read the notice and select **Exit Restricted mode** if shown. Older versions may show **Turn on community plugins** instead.
2. Select **Browse**, search for `BRAT`, confirm the author is **TfTHacker**, select **Install**, then **Enable**.
3. Back in Settings, select **BRAT** in the left sidebar. If it is hard to find, locate BRAT in the installed Community plugins list and select its gear button.
4. Select **Add beta plugin** and paste this line into the repository address field:

   ```text
   https://github.com/omd-local/obsidian-omd-home
   ```

5. Click outside the field and wait for repository verification and the version list. Under **Select a version**, choose **0.2.9**, without a `v`. This is a public repository: **leave GitHub token blank; no GitHub account is required**.
6. Check **Enable after installing the plugin**, select **Add plugin**, and wait. If it is not enabled, return to **Community plugins → Installed plugins**, refresh the list, and turn on **OMD Home**.
7. Close Settings, press **⌘P**, type `OMD Home: Open home`, and select that command.

**Success check:** the OMD Home page opens. Go [straight to section 4](#install-backend); skip section 3. The plugin can open now, but Capture still needs the backend.

Selecting **0.2.9** pins that version; OMD Home will not update automatically. BRAT's **Latest version** selection and update checks are a different update option, so do not select Latest accidentally during this installation. BRAT does not install the backend, models, or Calendar helper. If GitHub rate-limits a request, retry later or use the manual method; creating a token is not a required first-install step. See the [BRAT author's guide](https://tfthacker.com/brat-quick-guide).

</details>

<a id="3-download-and-install-the-candidate-plugin-from-github"></a>
<a id="3-download-and-install-the-plugin-from-github"></a>

## 3. Optional: download and install the plugin from GitHub

<a id="3-put-the-files-in-the-hidden-plugin-folder"></a>

<a id="manual-install"></a>

**Already opened Home through section 2? Skip this section.** For an existing-vault upgrade, first [back up and disable the plugin as described in section 12](#12-upgrades-backups-and-demo-checks), preserving `data.json`.

<a id="3a-download-the-matching-test-package"></a>

### 3A. Download the three Release files

No GitHub sign-in is required for these public downloads.

Open the [OMD Home 0.2.9 release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9), expand **Assets** near the bottom, and select each of these files, or use the direct links below. Downloads normally appear in Finder's **Downloads** folder.

| Required file | Download |
|---|---|
| `main.js` | [Download main.js](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/main.js) |
| `manifest.json` | [Download manifest.json](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/manifest.json) |
| `styles.css` | [Download styles.css](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/styles.css) |

**Do not choose Source code (zip) or Source code (tar.gz).** These three individual files need no extraction or code editor. All must come from the same version and have exactly these names, without an extra `.txt` or `(1)` suffix. If your browser renames duplicate downloads, check and restore the names above.

### 3B. Open the installation location from Obsidian

1. Back in your **target vault**, open **Settings → Community plugins** and read the notice. If shown in Obsidian 1.15.1, select **Exit Restricted mode**; older versions may show **Turn on community plugins**.
2. Find the **folder icon** beside **Installed plugins** and select it. Finder opens this vault's plugin directory. The icon is documented in [Obsidian's official help](https://help.obsidian.md/community-plugins).
3. In that directory, press **⌘⇧N** and name the new ordinary folder `omd-home`. If it already exists, open it; **do not create another omd-home inside it**.
4. Select the three downloaded files in Downloads and press **⌘C**. Open `omd-home` and press **⌘V**. The result should be:

   ```text
   <your vault>/
   └── .obsidian/
       └── plugins/
           └── omd-home/
               ├── main.js
               ├── manifest.json
               └── styles.css
   ```

   This is a location diagram: **do not create a folder literally named `<your vault>`**. Leave any existing `data.json` and `omd-eventkit` in place.
5. Back in Obsidian's Community plugins settings, select the **refresh icon** beside the installed list. If OMD Home is still absent, use **⌘Q** to quit Obsidian completely, then reopen the same vault.
6. Turn on **OMD Home**. Close Settings, press **⌘P**, and run **OMD Home: Open home**.

**Success check:** the Home page opens. Continue to [section 4](#install-backend).

<details>
<summary><strong>No folder button, no plugins directory, or .obsidian is hidden in Finder?</strong></summary>

`.obsidian` is hidden by default; it is an ordinary usable directory. First open the target vault in Obsidian, then:

1. Open the **actual vault folder** in Finder. For the example vault, this is `OMD Demo` in the Documents location you chose.
2. Press **⌘⇧.** (Command, Shift, and a period) to show hidden items, then open `.obsidian`. Press the same shortcut afterward to hide them again.
3. If `plugins` is absent, press **⌘⇧N** **inside .obsidian** to create the ordinary folder `plugins`. Open it and create the ordinary folder `omd-home`. Neither name starts with a dot.
4. If you know your vault path, Finder's **⌘⇧G** opens **Go to Folder**. Enter the existing settings directory and press Return. Copy the following line **only if you actually created the example vault at that location**:

   ```text
   ~/Documents/OMD Demo/.obsidian/
   ```

   `~` means your home directory; use the actual location for a different vault. **Go to Folder opens existing directories; it does not create them.** If `.obsidian` is absent, return to Obsidian and confirm this vault is open; do not create another `.obsidian` in Downloads or another vault.
5. Return to **step 4 of 3B** to copy the three files.

References: [Obsidian's settings directory](https://obsidian.md/help/data-storage), [Apple's Finder shortcuts](https://support.apple.com/en-sg/102650).

</details>

## 4. Install the OMD backend

<a id="install-backend"></a>

**Capture needs a separately installed local OMD CLI.** Home, existing notes and Markdown calendar events work before it is installed.
Use [OMD **0.3.0b7**](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b7) for both Capture and optional DeepSeek.
Follow the [backend macOS CLI guide](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md).
Start with [OMD Companion](companion-install.md), or use the Homebrew and
[Python wheel alternatives](#python-wheel) below for an existing CLI environment.
Homebrew and its Python/conversion dependencies may require current Command Line Tools;
the Python core wheel does not install those dependencies or require a native app.

Follow [OMD Companion](companion-install.md), choose **Capture + Calendar**, then
return to section 4B to check OMD. A compatible existing engine skips installation. If it reuses an older version and you want to use this guide’s b7 pairing, follow the upgrade steps below.
If Homebrew is not installed, that optional Capture route stops and links its
official setup; the offline **Calendar only** choice does not require it.
If you complete that route, skip the manual CLI installation in 4A.

### 4A. Install the CLI outside Obsidian

In Home, select **Needs attention → Download OMD engine**. The window first checks
your existing OMD engine. If it connects, select **Capture URL or file**; no
Homebrew or developer-tool setup is needed to use that working engine.
Otherwise, the current Homebrew source-install route checks Homebrew, the actual
CLT compiler and SDK, and whether Homebrew can use them. The full Xcode app is not required.
If a problem appears, follow the numbered repair steps at the top. Use **Copy repair command**
when offered, run it in Terminal, wait for installation to finish, then select **Check tools again**.
An installation receipt or an `install requested` message alone does not confirm completion.
If Homebrew is missing, select **Open Homebrew website**, complete its official installation
and Next steps, then return and select **Check Homebrew**. After the tool check passes,
select **Copy install command** and run it in Terminal. After it succeeds,
return to **OMD connection** at the bottom of **Download OMD engine** and select **Check OMD connection**; **OMD ready** enables
**Capture URL or file**. The plugin does not run the install command.
The separate connection control in Settings → **Capture and processing** is still named **Detect OMD** or **Check again**.

If the tool check is uncertain or times out, **Check tools again** is the main
action. You can also use the explicitly labelled manual installation command;
this does not mean the tools or installation have been verified. If Terminal
refuses to install, expand **Technical details → Copy diagnostics** for the cause.

For a new installation, prepare Homebrew using its [official instructions](https://brew.sh/), then run in Terminal:

```bash
brew install omd-local/omd/omd
```

Wait for installation to succeed, then check each line:

```bash
command -v omd
omd --version
omd doctor
omd capabilities --json
```

Confirm **0.3.0b7**, protocol **1**, and `build_revision` matching the [published source revision](https://github.com/omd-local/markdown-everything/releases/download/v0.3.0b7/build-info.json) for the current recommended pair. The Home 0.2.9 release bridge with b7 passed local HTML/PDF capture checks on 2027-01-01; earlier b6 verification records refer to their original build. Optional missing models,
OCR or transcription tools in `doctor` do not make every basic feature unavailable;
follow the requirements for the feature you are testing. If no `omd` executable is
available, complete installation before trying Capture. Upgrade an existing Homebrew installation with:

```bash
brew update
brew upgrade omd-local/omd/omd
```

After upgrading, rerun the four checks above. If an old version still appears,
compare `command -v omd` with the path selected in Obsidian in section 4B.
Do not mix Python and `omd` from different environments. Homebrew manages its
formula's Python; the dependency-free core supports Python 3.10+ and optional
Pillow 13 document tools require Python 3.11+.

<a id="python-wheel"></a>
<a id="deepseek-merged-source"></a>

#### Alternative: install the Release wheel in a Python environment

Use this instead of Homebrew, not in addition to it. Run `python3 --version`;
if Python is missing, download and finish the installer from
[python.org for macOS](https://www.python.org/downloads/macos/), open a new Terminal,
and check again. Use Python 3.10+ for the core, or 3.11+ for optional Pillow 13 tools.

1. Download the [OMD 0.3.0b7 wheel](https://github.com/omd-local/markdown-everything/releases/download/v0.3.0b7/omd-0.3.0b7-py3-none-any.whl), [SHA256SUMS](https://github.com/omd-local/markdown-everything/releases/download/v0.3.0b7/SHA256SUMS), and [build-info.json](https://github.com/omd-local/markdown-everything/releases/download/v0.3.0b7/build-info.json) from the same [Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b7) into one folder. In Terminal, type `cd `, drag that folder from Finder, then press Return. Run `shasum -a 256 omd-0.3.0b7-py3-none-any.whl build-info.json` and compare both full hashes with their entries in `SHA256SUMS`; stop if either differs. Record `source_revision` from `build-info.json`. These checks establish file consistency, not a signed installer.
2. Create a dedicated environment and install the downloaded wheel:

   ```bash
   python3 -m venv "$HOME/.local/share/omd/b7"
   "$HOME/.local/share/omd/b7/bin/python" -m pip install ./omd-0.3.0b7-py3-none-any.whl
   "$HOME/.local/share/omd/b7/bin/omd" --version
   "$HOME/.local/share/omd/b7/bin/omd" capabilities --json
   "$HOME/.local/share/omd/b7/bin/omd" doctor
   ```

   If that directory already exists, choose a new directory and replace every path consistently; preserve the working environment for rollback. Confirm **0.3.0b7**, protocol **1**, and `build_revision` matching the [published source revision](https://github.com/omd-local/markdown-everything/releases/download/v0.3.0b7/build-info.json).
3. Continue to section 4B using this environment's absolute `bin/omd` path. The wheel contains core CLI code, not Python, converters, OCR, transcription or models. For common PDF/Office/web converters, use the command in the [engine wheel guide](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md#install-the-release-wheel-in-an-isolated-environment), with this environment's `bin/python -m pip` path. Install only what your sources need and rerun this environment's `omd doctor`; do not use `sudo pip`. The b7 wheel route uses the explicitly pinned patched Pillow source backport for optional document tools. Follow its [installation and verification policy](https://github.com/omd-local/markdown-everything/blob/main/docs/pillow-backport.md), including the documented raw scanner exception and backport review expiry; use the exact verified source asset.

### 4B. Connect from Obsidian

Open **Settings → OMD Home → Capture and processing** and select **Detect OMD**
or **Check again**. Home scans common CLI locations. Continue when the backend
reports ready; this is separate from AI answers' **Check setup** button.

If Terminal finds OMD but Obsidian does not, restart Obsidian first. If it still fails, run:

```bash
echo "$(brew --prefix omd-local/omd/omd)/bin/omd"
```

Paste the actual full executable path into **Advanced OMD paths → OMD executable override**,
then choose **Check again**. For source/Python environments, use the actual path from
`command -v omd`. Existing overrides are not silently replaced; clear an old one to
resume automatic discovery. Do not put a source directory or Python executable in
the OMD field. Compare `--version` and `capabilities --json` using that exact OMD path.

### 4C. Command Line Tools/Tahoe errors mean installation is incomplete

**Your Command Line Tools are outdated**, **Xcode alone is not sufficient on Tahoe**,
or a subsequent **zsh: command not found: omd** means this installation has not completed.
Downloading dependency bottles is not proof that OMD installed. The **install requested**
response to `xcode-select --install` only records a request; it does not prove the tools
were installed or updated.

Record the complete error and these diagnostic results:

```bash
sw_vers
xcode-select -p
pkgutil --pkg-info=com.apple.pkg.CLTools_Executables
/Library/Developer/CommandLineTools/usr/bin/clang --version
```

Return to **Download OMD engine → Check tools again**. The window distinguishes missing,
incomplete and outdated tools from a developer-directory selection problem. If a receipt exists
but the compiler is missing, finish any running installation. If files remain missing, install the
CLT update in **System Settings → General → Software Update**, or download a
[compatible version](https://developer.apple.com/support/xcode/) from
[Apple's downloads](https://developer.apple.com/download/all/?q=Command%20Line%20Tools).
Open the `.dmg`, then run its `.pkg`. A switch-to-CLT command is offered only when the installed
CLT works and the selected developer directory is unusable or Xcode reports an error.
The plugin checks tools and copies commands; it does not install tools, accept licenses or change
system paths. If still blocked, open **Technical details → Copy diagnostics**, review the content
before reporting it, and continue testing features that do not need OMD.

An Xcode license error is not a reason to reinstall CLT or a default requirement
to run `sudo xcodebuild -license accept`. When working CLT is available, use the
specific tool-selection guidance if offered. That command changes the Mac's
active developer-tool selection; copying it does not execute it. If CLT is already
selected, retry the check or use the labelled manual route and retain any real
installation error. Installing CLT itself has a separate agreement in Apple's installer.

## 5. Check recognition and first-capture options

Keep the language defaults for the first English-webpage test. For Chinese image OCR, open **Settings → OMD Home → Capture and processing**, expand **Recognition defaults**, and set **Image text language** to simplified or traditional Chinese plus English. **Speech language** defaults to **Auto-detect speech**; explicit English / Chinese are also available.

OCR affects supported image recognition, not translation or automatic OCR for ordinary or scanned PDFs. Changing a language in Capture affects only that item; Retry preserves it. Keep your saved language preferences when upgrading.

## 6. Complete your first Capture

<a id="first-capture"></a>

1. Close Settings. Press **⌘P**, find and run **OMD Home: Capture URL or file**, or select that button on Home.
2. Paste `https://example.com/` into **URL, share text, or file path**. Start without login-protected pages or long videos.
3. Turn off **Polish Markdown** and **Review links and tags**, leaving other optional fields blank. Ollama is not needed for this test.
4. Select **Capture** to start processing. **Current task** appears only during active work; a fast task may appear briefly.
5. When it finishes, open **OMD Inbox** on Home, open the new Markdown note, and check its text and source link. The example webpage is saved under `Sources/Web/` in this vault; OMD creates the folder for you.

**Success check: you can open and read the generated note in OMD Inbox. Basic installation is complete here; everything below is optional.**

For a local file, drag **one small HTML or PDF file** from Finder onto **Drop a local file here** inside the Capture dialog. Confirm its path is filled in, then select **Capture**. No typed file path or separate Choose file button is needed. Submit one source at a time.

Notes normally go under `Sources/<source type>/` with adjacent `.omd.json` metadata. `<source type>` is a generated category, not a placeholder directory to create. Capture writes the new note immediately; optional link/tag proposals require **Apply**, and **Done reviewing** marks the item Reviewed. Submitting saves that capture's toggle choices; cancelling does not. On failure, read **Needs attention**, fix the cause, and select **Retry capture**.

## 7. Optional: local transcription on Apple Silicon

**Complete basic Capture first.** This route needs an Apple M series chip; MLX is not the Intel route. CLI transcription also needs ffmpeg, Whisper and its model. This optional route uses [Homebrew](https://brew.sh/); install it separately and follow its own requirements only if you want transcription. Skip this section for document capture.

Run this whole block in Terminal, waiting for each line to finish:

```bash
brew install python@3.12 pipx ffmpeg
pipx install --python "$(brew --prefix python@3.12)/bin/python3.12" mlx-whisper
pipx ensurepath
```

As prompted, **close this Terminal window and open a new one**, then run:

```bash
command -v mlx_whisper
```

It should print the program path. Already installed? Use this check and continue with the model check below. Video URL capture also needs `yt-dlp` (`brew install yt-dlp`); it is unnecessary for a local recording. See the official [pipx installation guide](https://pipx.pypa.io/latest/how-to/install-pipx.html) and [Homebrew Python formula](https://formulae.brew.sh/formula/python@3.12).

**Install the model separately in Terminal before using audio Capture.** This Apple Silicon setup uses `mlx-community/whisper-large-v3-turbo`; install the exact model your OMD configuration selects. Installing the Whisper program does not install its model. This optional download needs network access, disk space and time; it does not require Ollama or a cloud AI account.

1. Choose a **10–30 second local recording** you have permission to use. In Finder, select the file and press **⌥⌘C** to copy its full path.
2. Replace `/absolute/path/to/short-recording.m4a` below with that path, retaining the quotes. Run the complete command in Terminal, outside Obsidian:

   ```bash
   mlx_whisper "/absolute/path/to/short-recording.m4a" \
     --model mlx-community/whisper-large-v3-turbo \
     --output-format txt --output-dir "$TMPDIR/omd-whisper-setup"
   ```

   Terminal downloads any missing model files from [the model's Hugging Face repository](https://huggingface.co/mlx-community/whisper-large-v3-turbo), then creates a test transcript in the displayed temporary output directory. Wait for completion. If it fails, resolve the Terminal error before returning to Obsidian. If your OMD configuration selects another model, install that exact model instead; do not switch it only to pass this test.
3. **Already downloaded, or checking success?** Run the same command with `HF_HUB_OFFLINE=1 ` before `mlx_whisper`. A completed transcript confirms this environment can use the cached model without contacting Hugging Face. A missing or incomplete cache error means setup is unfinished. Keep the same user account and any custom `HF_HOME`/`HF_HUB_CACHE` settings when running Obsidian.
4. Use **⌘Q** to quit and reopen Obsidian. Drop that recording onto **Drop a local file here** in Capture. Keep both AI toggles off, choose the speech language you need, then select **Capture**. **Success means an Inbox note contains a readable transcript.** No Whisper executable path needs to be entered.

Since Home 0.2.4, transcription and transcript repair run with model downloads disabled. If a model is missing, use the displayed setup guidance, complete the independent Terminal installation above, then select **Retry capture**; do not reinstall OMD or change the AI answer provider. The older **0.2.3** plugin predates this guard, so complete Terminal model setup before testing audio in that version. Basic webpage/document capture does not need Whisper.

See the [official mlx-whisper instructions](https://pypi.org/project/mlx-whisper/). Intel users should follow the [backend's other installation routes](https://github.com/omd-local/markdown-everything#quick-start); MLX is Apple Silicon only, and this guide has not verified a complete Intel transcription setup. Other Whisper backends need their own complete local model and tokenizer files before plugin use.

**Existing faster-whisper environments:** since Home 0.2.4, selecting this backend requires `tokenizers` 0.15.2 or newer; older versions can bypass the offline model-cache setting. If this check fails, update that dependency separately in your existing OMD Python environment using its package manager, then retry. Do not run pip against a Homebrew-managed environment. This compatibility check does not establish a complete Intel/model setup.

## 8. Optional: local AI, formatting, and semantic search

1. Download the Mac app from the [Ollama website](https://ollama.com/download), open the download, drag Ollama into **Applications**, and launch it from Applications to finish first-run setup. If asked to install the CLI, complete that prompt and keep Ollama running. See [Ollama's Mac requirements](https://docs.ollama.com/macos).
2. Open **Settings → OMD Home → AI answers**, set **Answer provider** to **Ollama on this computer**, and choose **Check setup**. If the selected text model (for example `qwen3:4b-instruct`) is missing, use **Copy install command** in Home's **Needs attention** or Settings. Paste it into Terminal, press Return, and wait for the download to finish.

   OMD Home verifies the command line separately. When it finds Ollama.app in system or user **Applications**, it uses the built-in program's full path, even if Terminal cannot find `ollama`. Wait while detection runs. If no usable CLI is found, follow the displayed steps to move Ollama into Applications and open it; allow command-line installation if asked. If reinstalling is needed, choose **Download Ollama**, finish installation, and return to **Check setup**. No PATH edit, Xcode/CLT installation or OMD Python-path change is required for this model-install flow.
3. Choose a compatible local text model; `qwen3:4b-instruct` is an optional default. On Home, **Use another model** opens the matching **Answer model** or **Local writing model** setting. Select a downloaded model, or choose **Custom…**, enter its exact local model ID, select **Save model**, then **Check setup** to verify compatibility. If the list is stale, run **OMD Home: Refresh local AI models**. Answer and writing models are separate selections.
4. For formatting or link/tag proposals, expand **Advanced AI controls → Local writing tools**, choose a text model under **Local writing model**, and choose **Check setup**. These writing tools use local Ollama only.

   If the selected answer or writing model is missing, use **Copy install command** beside its setup message. Run that exact command in Terminal, wait for the download to finish, then **Check setup** again. The plugin refreshes the model list while retaining your selected model and provider; copying the command does not install it.
5. For semantic search, under **Advanced AI controls → Vault retrieval**, enable **Keyword + semantic search**, select a separate embedding model such as `bge-m3`, and select **Test semantic search**. If the model is missing, use **Copy install command**; it uses the same verified full executable path. Run it yourself in Terminal, wait for completion, then repeat **Check setup** and **Test semantic search**. The plugin does not download models; copying a command does not run it. For keyword-only search, leave the switch off; no embedding model is needed.
6. Close Settings and type `@` plus a question answerable from your test notes in Home's omnibox. **Success means an answer has citations that open the original notes.** Vault Q&A is read-only. Preview formatting on a test note before Apply; enable Capture's AI toggles only after the relevant checks pass.

Keep the endpoint `http://localhost:11434`; no Ollama executable path is needed. Custom endpoints require loopback on this Mac and an explicit port; select **Save endpoint** when changing one. A downloaded model may not fit every workflow, so follow each check's result.

Local models do not require disabling all Ollama cloud features. If desired, use the [official local-only instructions](https://docs.ollama.com/faq#how-do-i-disable-ollama-cloud-features); that setting also disables Ollama Cloud and is not a required installation step here.

## 9. Optional: cloud answers

Cloud answers need a separate account or developer API access and may incur charges. Local capture, raw transcription, and local writing do not require them.

| Provider | What to do |
|---|---|
| **Ollama Cloud** | Follow the [official Cloud guide](https://docs.ollama.com/cloud) for `ollama signin` and a cloud model. Select Ollama Cloud under AI answers, Check setup, and a model. Ollama local-only mode must be off. |
| **OpenAI API / Anthropic API** | Select the provider under AI answers, paste a real developer API key into **Developer key**, and select **Save & check** to store it in macOS Keychain and check access; then select a model. ChatGPT / Claude subscriptions do not include API credit. |
| **DeepSeek API** | Use the same OMD 0.3.0b7 backend installed in section 4. Follow [the checks below](#deepseek-candidate) to configure a key, enable **Allow DeepSeek API answers**, run **Check setup**, and approve each request preview. |

After enabling the selected provider's **Allow … answers**, inspect each question's destination, model, and bounded evidence excerpts before explicitly approving it. Cancel sends nothing; no other provider is chosen automatically. Only the question and approved excerpts are sent, and retrieval stays local. Writing, link/tag proposals, and embeddings still use local Ollama.

<a id="deepseek-candidate"></a>

### 9A. Optional: set up DeepSeek API

Use the same **OMD 0.3.0b7** backend from section 4; no second engine installation is needed.

1. Under **Settings → OMD Home → Capture and processing**, select **Check again**. Confirm Home uses b7, or the compatible engine you intentionally selected. To inspect the disclosure directly, run that same executable's `capabilities --json` in Terminal and check `hosted_ai_disclosure.providers.deepseek.status` is `ready`. Missing, unverified or expired disclosures still block setup and requests; readiness does not establish key or model access. The b7 disclosure review is dated 2026-11-18 and expires 2027-02-16; verify the actual capability response for later builds.
2. Open **AI answers**, choose **DeepSeek API**, enable **Allow DeepSeek API answers**, and use **Developer key → Save & check**. Select a model actually returned for your account and run **Check setup**. Access to `deepseek-flash` or `deepseek-v4-pro` is not guaranteed for every account.
3. Ask about one test note. In **Send selected excerpts?**, check the provider, model, `api.deepseek.com`, excerpts and **Data handling**. Choose **Cancel** to check that nothing is sent. Submit again and choose **Send and answer** in the fresh preview; the answer should retain citations. No Vault evidence is sent before approval or when disclosure/key/model checks fail.

The disclosure describes default disk context caching, usual hours-to-days cleanup of unused cache, and the limits of published complete API retention/storage-location and cache opt-out information. It does not promise zero retention.

## 10. Optional: Douyin or Xiaohongshu sources

OMD accepts a Douyin or Xiaohongshu / Rednote share message with **exactly one HTTP(S) URL**. Paste only the URL for ordinary webpages. Platforms may require login or restrict conversion; not every post is guaranteed to work. Video transcription still needs section 7's program and model.

For the complete export, drag-and-drop, access-check and retry walkthrough, open the **[Cookie setup guide](social-capture-cookies.md)**. It covers Chrome extensions, Firefox and the limits of a no-extension Terminal export.

If a session is needed, export your own account's Netscape-format `cookies.txt`. Find the actual file in Finder, right-click it, hold **Option**, and select **Copy … as Pathname**. Paste that absolute path into settings without quotes. See [Apple's pathname instructions](https://support.apple.com/en-mn/guide/terminal/apd3cf6fe02-3ec8-48f1-951f-866e52955fc8/mac).

Under **Settings → OMD Home → Capture and processing → Social capture access**, paste the path into the matching platform's field; **Site access** in Capture is another entry. Configure each platform separately; the files are not interchangeable. Only the path is saved, and local OMD uses matching cookies for approved source-platform HTTPS requests, never AI providers. Keep cookie files out of your vault, GitHub, and issue reports. Start with a short item you can open in your own browser.

## 11. Optional: Apple Calendar

**This is optional. Basic Capture and Markdown events in your vault do not need it.** Apple Calendar sync, including Google / Outlook accounts already added to macOS Calendar, needs **macOS 14+, a separate EventKit helper, Calendar permission, and explicitly selected calendars**. Neither BRAT nor the three standard plugin files include the helper.

**Calendar access**

macOS requires **Full Access** for the helper to read Calendar events. OMD Home lists calendar names and sources and uses your selection for normal display and sync. The selection applies inside OMD Home. macOS grants access to the whole event store. Checks for linked or moved events and confirmed **Recreate** recovery may look in other calendars to prevent incorrect changes or duplicates. Writes require a writable calendar and the corresponding save or sync action. See [Apple's Calendar access documentation](https://developer.apple.com/documentation/eventkit/accessing-the-event-store).

<a id="companion-enabled-candidates-install-once-then-connect"></a>

### Install Companion once, then connect

1. Follow the [OMD Companion guide](companion-install.md). Choose **Calendar only**
   to install the precompiled component without Capture tools, Homebrew or Python.
   If already compatible, skip installation.
2. Return to **Settings → OMD Home → Calendar**. If the component is still shown
   as missing, choose **Check setup** to rescan. If **Connect Apple Calendar** is
   already shown, continue directly. The component check does not read Calendar
   data or request permission.
3. Once ready, choose **Connect Apple Calendar**, grant access when macOS asks, then select
   calendars and a writable **Default calendar** if needed. Multiple vaults share
   the same user-level component; leave **Helper override** blank for this route.

For the public 0.2.9 download, macOS security prompts, Capture prerequisites and
removal, use the Companion guide. The component is ad hoc signed, the installer
is unsigned and neither is Apple notarized. No manual helper copying or compilation
is needed. Older 0.2.7 installations use the preserved route below.

<details>
<summary>Published 0.2.7 or advanced QA: manual helper setup</summary>

### 11A. Get a matching helper

Follow the **[precompiled Calendar helper download and verification guide](calendar-helper-download.md)** for the exact 0.2.7 release source and matching test download. For a specified CI candidate, compare the full `source_commit` in both packages’ `build-info.json`. Downloading and extracting this test build requires no Swift, Xcode or Command Line Tools. Apple has not notarized the helper.

The public **0.2.7 Release currently contains only the three plugin files**. Its version number alone does not identify this candidate. Do not use the candidate helper for a different source commit. The plugin and Obsidian's directory do not install or update the helper.

<details>
<summary>Developer fallback: build from matching source</summary>

If no matching precompiled helper is available, build on this Mac from the matching plugin source. This optional helper needs Xcode Command Line Tools; the Homebrew backend installation may also require current CLT. If absent, request them with `xcode-select --install`, wait for the system installation to finish, then check in Terminal:

```bash
swift --version
```

You need **Swift 6 or newer**; update the developer tools first if older. The helper script uses Swift directly: **no Node.js installation or npm ci is needed for it**.

The block defaults to the **0.2.7 release tag**. For a **main or PR candidate**, set `OMD_HOME_REF` to the full `source_commit` in the plugin package's `build-info.json`. A PR's `tested_commit` can refer to a separate test merge. If the exact source is unavailable, stop and request a matching helper.

Paste the whole block into Terminal and press Return. It stops on failure and refuses to overwrite an existing source directory. If `~/Developer/omd-home-0.2.7` exists, change the clone destination and following cd to the same new directory name.

```bash
(
set -e
OMD_HOME_REF='0.2.7'
mkdir -p ~/Developer
cd ~/Developer
git clone --no-checkout https://github.com/omd-local/obsidian-omd-home.git omd-home-0.2.7
cd omd-home-0.2.7
git checkout --detach "$OMD_HOME_REF"
sh scripts/build-eventkit.sh
open dist
)
```

On success, Terminal prints the helper's version and Finder opens `dist` containing the **omd-eventkit** executable. Do not double-click it.

</details>

### 11B. Copy with Finder, without typing a hidden path

1. In the verified, extracted helper folder (or `dist` after a source build), select **omd-eventkit** and press **⌘C**.
2. In Obsidian, open **Settings → Community plugins**, select the folder icon, then open **omd-home** in Finder.
3. Press **⌘V** to copy the helper beside `main.js`, `manifest.json`, and `styles.css`, preserving executable permission. For a helper update, disable OMD Home before replacing only `omd-eventkit`, keep `data.json` and your notes, then enable the plugin again. The macOS permission message is embedded in the helper. To update it, replace the helper with the matching download or build from 11A. Updating the three plugin files leaves the helper unchanged.
4. Return to **Settings → OMD Home → Calendar** and select **Check helper** (**Refresh calendars** if already checked). **Check helper** checks the helper protocol, then reads calendar names and sources and may request macOS Calendar access. Grant access when asked.
5. Select the calendars for normal display and sync, then choose a writable test calendar as **Default calendar**. A calendar marked **Read only** can be viewed but cannot be a write destination.
6. Close Settings, press **⌘P**, and run **OMD Home: Create event**. Enter a test title, Start and End; set **Destination** to **Vault + your test calendar name**, then select **Save**.
7. Check the event in OMD Home Calendar and the system Calendar app, and open its vault note. Creating an ordinary event only in the system Calendar does not automatically create a vault note.

**Success check:** selected calendars and the test event load and can be checked. If both copies change, choose which to keep.

**If access is denied or revoked:** open **System Settings → Privacy & Security → Calendars** and allow the corresponding helper or host entry shown by macOS. The helper's name is **OMD Home Calendar Bridge**; the system may show its executable or host name instead. Return to **Settings → OMD Home → Calendar** and select **Check helper** (**Refresh calendars** if already checked). Then check your selected calendars and writable **Default calendar**. If access remains unavailable, keep using Markdown events and check the displayed helper error before retrying. Do not treat a failed sync as a successful save.

To keep the helper elsewhere, copy the actual executable's pathname into **Calendar → Advanced Calendar helper → Helper override**. Do not select source code or the `dist` directory. Moving that executable afterward requires updating the override.

</details>

## 12. Upgrades, backups, and demo checks

Before upgrading, back up the whole vault, stop captures, and disable OMD Home in Community plugins. Keep a separate copy of `.obsidian/plugins/omd-home/`, especially `data.json` (settings), your notes, and any installed helper.

- **Directory installation:** in **Settings → Community plugins**, select **Check for updates**, then **Update** beside OMD Home when offered. Confirm the installed version afterward. This updates the plugin only.
- **BRAT installation:** the optional route in section 2 pins 0.2.9, so later versions will not replace it automatically. When ready to upgrade, change the plugin's version selection in BRAT's plugin list and update to your chosen version; switching to Latest version is unnecessary.
- **Manual installation:** download the target release's three files and replace only `main.js`, `manifest.json`, and `styles.css`. Preserve `data.json` and `omd-eventkit`; do not delete the entire plugin folder to update it.
- **Backend:** use the existing Homebrew or source/Python environment upgrade route in section 4. Stop active work first, then recheck its version and capabilities; the plugin does not update it.
- **Companion:** stop Calendar work and quit Obsidian, download the matching public package, then rerun its installer as described in [the Companion guide](companion-install.md). Compatible existing components are reused. For an advanced manual helper, preserve its override and follow section 11. Plugin updates do not update either external installation.

Enable the plugin again, reopen Obsidian, and recheck OMD and the AI / Calendar features you use. To roll back, disable it and restore backed-up files/settings without deleting notes. Do not overwrite your vault with a demo vault's settings.

| Demo workflow | Completion check |
|---|---|
| Basic Capture | A simple webpage and one local HTML/PDF open in Inbox with correct sources |
| Transcription, if used | The model was installed independently in Terminal before Capture, and a person has checked the short transcript |
| Local AI, if used | Check setup passes, citations open, and edits are previewed |
| Calendar, if used | The helper is executable, permission is granted, selected calendars participate, and a test event can be checked |

## Troubleshooting

| Where you are stuck | Next step |
|---|---|
| OMD Home is absent from the community directory | Check Obsidian desktop is 1.11.4 or newer, then search for the exact name in Settings → Community plugins → Browse. If there is no result for `omd-local/obsidian-omd-home`, [install the published 0.2.9 Release manually](#manual-install). Do not choose a similarly named plugin. A public listing page alone does not confirm availability in your app. |
| BRAT has no version list or GitHub rate-limits a request | Check the repository address, click outside it, and wait; retry later or install manually. A public repository needs no token. |
| Finder hides .obsidian or Go to Folder cannot find the path | Start with Obsidian's plugin-folder icon, then section 3's disclosed fallback. Confirm the actual vault location. |
| OMD Home is absent from Installed plugins | Check the same vault, exact filenames, and one omd-home directory level; refresh, or ⌘Q and reopen. |
| Terminal cannot find omd | Installation may be incomplete or the CLI may be outside the current PATH. Check the Homebrew result and actual executable path in section 4, then Check again in Home. |
| OMD is missing or outdated | Use section 4's diagnostics, update, then Check again under Capture and processing; AI's check button is separate. |
| An OCR language pack is missing | Check tesseract --list-langs and install the pack; clearing preferences does not install missing dependencies. |
| mlx_whisper is unavailable | Check Apple Silicon, pipx, and the program path; reopen Obsidian and try a short-audio capture. |
| Terminal cannot find ollama | Open the app, finish CLI setup, and open a new Terminal; leave OMD/Python overrides alone. |
| AI setup fails | Keep Ollama running and check the model finished downloading; use Check setup under AI answers and check text/embedding models separately. |
| Current task disappears after completion | It shows active work only; open the result in Inbox. |
| A webpage rejects access or requires login | Try a public page needing no login, or capture a local copy you may save; use section 10 for platform-specific setup. |
| Calendar has no results | Follow [Companion setup](companion-install.md); choose **Check setup** if missing, then **Connect Apple Calendar**, or **Refresh calendars** if connected. Check system permission and selected calendars. Keep deliberate advanced overrides until their recovery is complete. |

Report plugin and OMD versions, Mac chip, the failed step, and error text; include diagnostics if needed after removing personal paths. Do not attach your whole vault, API keys, or cookie contents.

## Developers: build the pinned plugin source

Regular users need no plugin build. Developers with Git and Node.js/npm can reproduce **0.2.9 from its release tag** using the block below. For a **main CI candidate** (`source_commit` equals `tested_commit`), first replace `OMD_HOME_REF` with that exact commit from its `build-info.json`; a moving branch or the old PR #8 source may not match the installed plugin.

```bash
(
set -e
OMD_HOME_REF='0.2.9'
git clone --no-checkout https://github.com/omd-local/obsidian-omd-home.git
cd obsidian-omd-home
git checkout --detach "$OMD_HOME_REF"
npm ci
npm run build
)
```

The output is still the three plugin files, without backend or models. A successful main CI package is a test artifact, not a published Release. Retain the exact source commit when reproducing a candidate. Use the [testing guide](testing.md) to check behavior in a disposable vault with synthetic inputs.
