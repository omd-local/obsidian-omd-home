# Install on a Mac and complete your first Capture

[Back to OMD Home](../README.md) · [简体中文](getting-started-mac.md) · **English**

> **Test the candidate from GitHub:** sign in and download the Home 0.2.3 main CI artifact in [section 3](#manual-install). Use the existing public OMD 0.3.0b5 CLI, installed outside Obsidian using [section 4](#install-backend). [Engine PR #16](https://github.com/omd-local/markdown-everything/pull/16) is merged into engine `main`; optional DeepSeek tests use its verified **0.3.0b6 CLI wheel** in [the candidate steps below](#deepseek-candidate). The merge does not publish a tag, Release or Homebrew update; basic Capture keeps using b5. Home 0.2.3 Release assets are not published; current public releases remain Home 0.2.2 / OMD 0.3.0b5. See [candidate status and acceptance](first-install-beta.md).

Follow **prepare a vault → install the plugin → install the OMD backend → save your first webpage**. **For this candidate, follow sections 1 → 3 → 4–6**; section 2 applies after release. Transcription, AI, and Apple Calendar are optional additions afterward.

This guide covers **OMD Home 0.2.3 candidate + public OMD CLI 0.3.0b5 for basic Capture**, with the **0.3.0b6 candidate** for optional DeepSeek tests. The plugin provides the Obsidian interface; the separate backend converts sources. Installing the plugin does not install the backend or models. OMD's separate browser UI is deferred and is not needed for Home.

| What you want to do | Where to stop |
|---|---|
| Explore Home, note search, and Markdown calendar events | Complete section 1, then install the candidate plugin using section 3 |
| Save webpages or files as Markdown | Continue through sections 4–6 |
| Transcribe audio, use AI, or sync Apple Calendar | After basic Capture succeeds, choose the relevant sections 7–11 |

## 1. Check your Mac and prepare a vault

1. Open the **Apple menu → About This Mac** and record the chip and macOS version. CLI installation follows Homebrew or your existing Python environment requirements. Optional Apple Calendar integration requires **macOS 14+**. This guide does not provide a standalone app package.
2. If Obsidian is installed, open it. Otherwise, download the Mac version from the [Obsidian website](https://obsidian.md/download), open the download, drag Obsidian into **Applications**, and launch it from there. You need desktop **1.11.4 or newer**.
3. **Existing vault:** open the vault where you want to use OMD. Plugins are installed per vault; stay in this same vault throughout the instructions.
4. **New to Obsidian:** in the vault management window, find **Create new vault → Create**, enter `OMD Demo`, use **Browse** to choose your Documents folder, then select **Create**. From an open vault, use the bottom-left vault menu → **Manage Vaults…**. See the [official vault guide](https://obsidian.md/help/manage-vaults).

A vault is an ordinary folder containing your notes. Obsidian creates its hidden `.obsidian` settings directory when you open it; **you do not need to create that hidden directory yourself**. Use Obsidian's folder button to open the plugin directory for the candidate installation.

The instructions use the English labels shown by OMD. Open **Settings** using the bottom-left gear or **⌘,**. **⌘** means Command, **⇧** means Shift, and Return is the Enter key.

## 2. After release: optional installation with BRAT

<a id="install-plugin"></a>

**For this candidate, go directly to [section 3](#manual-install).** The steps below require the 0.2.3 Release to exist. The older public version currently available through BRAT does not include these first-install fixes.

[BRAT](https://community.obsidian.md/plugins/obsidian42-brat) is a separate third-party community plugin by **TfTHacker**. It downloads and places the OMD Home files for you. **OMD Home is not yet listed in Community plugins: search for BRAT first, then use it to install OMD Home.** If you prefer no BRAT, use the [manual method in section 3](#manual-install). Choose one method.

1. In your target vault, open **Settings → Community plugins**. If shown, read the prompt and select **Turn on community plugins**.
2. Select **Browse**, search for `BRAT`, confirm the author is **TfTHacker**, select **Install**, then **Enable**.
3. Back in Settings, select **BRAT** in the left sidebar. If it is hard to find, locate BRAT in the installed Community plugins list and select its gear button.
4. Select **Add beta plugin** and paste this line into the repository address field:

   ```text
   https://github.com/omd-local/obsidian-omd-home
   ```

5. Click outside the field and wait for repository verification and the version list. Under **Select a version**, choose **0.2.3**, without a `v`. This is a public repository: **leave GitHub token blank; no GitHub account is required**.
6. Check **Enable after installing the plugin**, select **Add plugin**, and wait. If it is not enabled, return to **Community plugins → Installed plugins**, refresh the list, and turn on **OMD Home**.
7. Close Settings, press **⌘P**, type `OMD Home: Open home`, and select that command.

**Success check:** the OMD Home page opens. Go [straight to section 4](#install-backend); skip section 3. The plugin can open now, but Capture still needs the backend.

Selecting **0.2.3** pins that version; OMD Home will not update automatically. BRAT's **Latest version** selection and update checks are a different update option, so do not select Latest accidentally during this installation. BRAT does not install the backend, models, or Calendar helper. If GitHub rate-limits a request, retry later or use the manual method; creating a token is not a required first-install step. See the [BRAT author's guide](https://tfthacker.com/brat-quick-guide).

## 3. Download and install the candidate plugin from GitHub

<a id="3-put-the-files-in-the-hidden-plugin-folder"></a>

<a id="manual-install"></a>

**Already opened Home through section 2? Skip this section.** For an existing-vault upgrade, first [back up and disable the plugin as described in section 12](#12-upgrades-backups-and-demo-checks), preserving `data.json`.

### 3A. Download the current main test package

1. Sign in to GitHub in this Mac's browser and open the [main CI runs](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml?query=branch%3Amain). Select the latest successful **push** run for the main commit you intend to test.
2. On its **Summary**, under **Artifacts**, select **omd-home-main-candidate**. This is a workflow artifact, separate from Release assets; [GitHub requires you to be signed in to download it](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts).
3. Unpack the downloaded ZIP. It contains an **omd-home** folder plus `SHA256SUMS`, `build-info.json` and `TESTING.md`. The folder directly contains `main.js`, `manifest.json` and `styles.css`; there is no second plugin ZIP to unpack.
4. Open `build-info.json`. Its `source_commit` and `tested_commit` must both equal the commit shown by that main run. Retain them and the workflow run URL for feedback. On Mac, open Terminal, type `cd `, drag the extracted package folder into Terminal, press Return, then run `shasum -a 256 -c SHA256SUMS`; every file must report **OK**. This package contains no engine or models and needs no Git, Node.js or npm. Continue with **3B**.

Artifacts are retained for **14 days**. A run must contain the packaging workflow and a downloadable artifact; older main runs may not. If a package is absent or expired, check a newer successful main run and record its commit, or report the run URL and wait for a rebuild. Do not substitute closed PR #8's old package for later main changes. When explicitly testing an open PR instead, use its matching successful run's **omd-home-pr-candidate**: `source_commit` must match `pull_request_head`, while `tested_commit` identifies the tested merge and may differ. Keep that identity separate from main.

<details>
<summary><strong>After release: download the three files from Release assets instead</strong></summary>

Open the [OMD Home 0.2.3 release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.3), expand **Assets** near the bottom, and select each of these files, or use the direct links below. Downloads normally appear in Finder's **Downloads** folder.

| Required file | Download |
|---|---|
| `main.js` | [Download main.js](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/main.js) |
| `manifest.json` | [Download manifest.json](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/manifest.json) |
| `styles.css` | [Download styles.css](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/styles.css) |

**Do not choose Source code (zip) or Source code (tar.gz).** These three individual files need no extraction or code editor. All must come from the same version and have exactly these names, without an extra `.txt` or `(1)` suffix. If your browser renames duplicate downloads, check and restore the names above.

</details>

### 3B. Open the installation location from Obsidian

1. Back in your **target vault**, open **Settings → Community plugins** and turn on community plugins if needed.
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
The paired backend is public **0.3.0b5**, not a new app or `.pkg`.
The public engine Release and Homebrew formula remain b5: `brew install` or
`brew upgrade` will not provide b6. For DeepSeek, use [section 9A](#deepseek-candidate).
Follow the [backend macOS CLI guide](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md).
Homebrew and its Python/conversion dependencies may require current Command Line Tools;
this candidate does not remove those external prerequisites.

### 4A. Install the CLI outside Obsidian

In Home, select **Needs attention → Download OMD engine**. The window checks
Homebrew, the actual CLT compiler and SDK, and whether Homebrew can use them.
If a problem appears, follow the numbered repair steps at the top. Use **Copy repair command**
when offered, run it in Terminal, wait for installation to finish, then select **Check tools again**.
An installation receipt or an `install requested` message alone does not confirm completion.
If Homebrew is missing, select **Open Homebrew website**, complete its official installation
and Next steps, then return and select **Check Homebrew**. After the tool check passes,
select **Copy install command** and run it in Terminal. After it succeeds,
return to the window and select **Check again**; **OMD ready** enables
**Capture URL or file**. The plugin does not run the install command.

Keep an existing compatible b5 installation; you do not need to reinstall it to test the plugin.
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

Record **0.3.0b5** and protocol **1** for the paired test. Optional missing models,
OCR or transcription tools in `doctor` do not make every basic feature unavailable;
follow the requirements for the feature you are testing. If no `omd` executable is
available, complete installation before trying Capture. Upgrade an existing Homebrew installation with:

```bash
brew update
brew upgrade omd-local/omd/omd
```

Existing source/Python environment users should keep the [public source-install route](https://github.com/omd-local/markdown-everything#quick-start).
Do not mix Python and `omd` from different environments. The dependency-free core
supports Python 3.10+; current optional document converters need Python 3.11+.
Homebrew manages its formula's Python.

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

## 5. Check recognition and first-capture options

Keep the language defaults for the first English-webpage test. For Chinese image OCR, open **Settings → OMD Home → Capture and processing**, expand **Recognition defaults**, and set **Image text language** to simplified or traditional Chinese plus English. **Speech language** defaults to **Auto-detect speech**; explicit English / Chinese are also available.

OCR affects supported image recognition, not translation or automatic OCR for ordinary or scanned PDFs. Changing a language in Capture affects only that item; Retry preserves it. b5 needs none of the older b4 preference-clearing workarounds.

## 6. Complete your first Capture

<a id="first-capture"></a>

1. Close Settings. Press **⌘P**, find and run **OMD Home: Capture URL or file**, or select that button on Home.
2. Paste `https://example.com/` into **URL, share text, or file path**. Start without login-protected pages or long videos.
3. Turn off **Polish Markdown** and **Review links and tags**, leaving other optional fields blank. Ollama is not needed for this test.
4. Select **Capture** to start processing. **Current task** appears only during active work; a fast task may appear briefly.
5. When it finishes, open **OMD Inbox** on Home, open the new Markdown note, and check its text and source link.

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

It should print the program path. Then use **⌘Q** to quit and reopen Obsidian; no Whisper executable path needs to be entered. Video URL capture additionally needs `yt-dlp` (`brew install yt-dlp`); it is unnecessary for the local-audio test below. See the official [pipx installation guide](https://pipx.pypa.io/latest/how-to/install-pipx.html) and [Homebrew Python formula](https://formulae.brew.sh/formula/python@3.12).

Drop a **10–30 second local audio file** you have permission to use onto **Drop a local file here** in Capture. Keep **Auto-detect speech** and both AI toggles off, then select **Capture**. The default model is `mlx-community/whisper-large-v3-turbo`; its first use requires a network download, disk space, and waiting time. **Success means an Inbox note contains a transcript you can check**, not merely that Terminal printed a program path.

Complete one real OMD capture before a demo; other standalone Whisper examples may download another model. Raw transcription does not need Ollama. See the [official mlx-whisper instructions](https://pypi.org/project/mlx-whisper/). Intel users should check the [backend's other installation routes](https://github.com/omd-local/markdown-everything#quick-start); this guide has not verified a complete Intel transcription setup.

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

Local models do not require disabling all Ollama cloud features. If desired, use the [official local-only instructions](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features); that setting also disables Ollama Cloud and is not a required installation step here.

## 9. Optional: cloud answers

Cloud answers need a separate account or developer API access and may incur charges. Local capture, raw transcription, and local writing do not require them.

| Provider | What to do |
|---|---|
| **Ollama Cloud** | Follow the [official Cloud guide](https://docs.ollama.com/cloud) for `ollama signin` and a cloud model. Select Ollama Cloud under AI answers, Check setup, and a model. Ollama local-only mode must be off. |
| **OpenAI API / Anthropic API** | Select the provider under AI answers, paste a real developer API key into **Developer key**, and select **Save & check** to store it in macOS Keychain and check access; then select a model. ChatGPT / Claude subscriptions do not include API credit. |
| **DeepSeek API** | Public b5 still blocks it. Install the b6 candidate using [the steps below](#deepseek-candidate), configure a key, enable **Allow DeepSeek API answers**, run **Check setup**, and approve each request preview. |

After enabling the selected provider's **Allow … answers**, inspect each question's destination, model, and bounded evidence excerpts before explicitly approving it. Cancel sends nothing; no other provider is chosen automatically. Only the question and approved excerpts are sent, and retrieval stays local. Writing, link/tag proposals, and embeddings still use local Ollama.

<a id="deepseek-candidate"></a>

### 9A. Optional: test DeepSeek with the b6 candidate

The **0.3.0b6 candidate** includes the previously validated development disclosure fix; public b5 still blocks DeepSeek. Keep your working b5 installation for basic Capture.

1. Sign in to GitHub and open [final verified CI run 46249262677](https://github.com/omd-local/markdown-everything/actions/runs/46249262677). Under **Artifacts**, download [**omd-engine-pr-wheel**](https://github.com/omd-local/markdown-everything/actions/runs/46249262677/artifacts/15304603905) and extract it. This fixed test package is from merged PR #16's reviewed head `6c115890ff7836c63a1705c8457ae001882e4a65` and expires on **2026-12-13**. If expired or unavailable, use the [merged-source alternative below](#deepseek-merged-source), then continue at step 4.
2. Check that `build-info.json` records that PR head, tested commit and run URL. After installation, the wheel's `build_revision` must match `build-info.json`'s `tested_commit`; that CI revision may differ from final squash merge `8f9a722`. In the extracted directory, run `shasum -a 256 -c SHA256SUMS`; every entry must say `OK`. These checks establish file consistency, not a signed release.
3. Run `python3 --version`: the core needs Python 3.10+, or 3.11+ for optional Pillow 13 document tools. If missing, download and finish the installer from [python.org for macOS](https://www.python.org/downloads/macos/), open a new Terminal and check again. In the extracted directory run:

   ```bash
   python3 -m venv "$HOME/.local/share/omd/b6-test"
   "$HOME/.local/share/omd/b6-test/bin/python" -m pip install ./omd-0.3.0b6-py3-none-any.whl
   "$HOME/.local/share/omd/b6-test/bin/omd" --version
   "$HOME/.local/share/omd/b6-test/bin/omd" capabilities --json
   ```

   Use a new directory: if `b6-test` exists, choose a different new name and replace every path consistently. Expect **0.3.0b6**, protocol **1**, and DeepSeek disclosure **ready**. Its review is dated 2026-11-18 and expires 2027-02-16; expiry still blocks requests.
4. Return to **Settings → OMD Home → Capture and processing → Advanced OMD paths**. Set **OMD executable override** to this environment's absolute `bin/omd` path, expanding `~` to your actual home directory. If a **Python executable override** is needed, use the same environment's `bin/python`. Choose **Check again** and confirm Home checked b6.
5. Open **AI answers**, choose **DeepSeek API**, enable **Allow DeepSeek API answers**, and use **Developer key → Save & check**. Select a model actually returned for your account and run **Check setup**. Access to `deepseek-flash` or `deepseek-v4-pro` is not guaranteed for every account.
6. Ask about one test note. In **Send selected excerpts?**, check the provider, model, `api.deepseek.com`, excerpts and **Data handling**. First choose **Cancel**, then submit again and choose **Send and answer** in the fresh preview. The answer should retain citations; no Vault evidence is sent before approval or when disclosure/key/model checks fail.

<a id="deepseek-merged-source"></a>

#### If the wheel is expired or unavailable: install the merged source

Use this route instead of steps 1–3 above. It downloads merged commit `8f9a722f97cdcc9fabfc4961af3761ccf01f51c7` directly; Git and Xcode Command Line Tools are not required. If you already installed the wheel successfully, skip this section and keep that environment. Install Python using step 3 first if needed; optional Pillow 13 tools still require Python 3.11+.

Use a new environment directory. If `b6-test` exists, choose a different new name and replace every path consistently:

```bash
python3 -m venv "$HOME/.local/share/omd/b6-test"
OMD_BUILD_REVISION=8f9a722f97cdcc9fabfc4961af3761ccf01f51c7 "$HOME/.local/share/omd/b6-test/bin/python" -m pip install "https://github.com/omd-local/markdown-everything/archive/8f9a722f97cdcc9fabfc4961af3761ccf01f51c7.zip"
"$HOME/.local/share/omd/b6-test/bin/omd" --version
"$HOME/.local/share/omd/b6-test/bin/omd" capabilities --json
```

Expect **0.3.0b6**, protocol **1**, DeepSeek disclosure **ready**, and `build_revision` exactly `8f9a722f97cdcc9fabfc4961af3761ccf01f51c7` for this source route. Return to step 4 to select this environment, then complete key/model checks, **Check setup** and per-question previews. This does not update PyPI, Release or Homebrew; like the wheel, it includes no converters, OCR, transcription or models.

The b6 disclosure describes default disk context caching, usual hours-to-days cleanup of unused cache, and the limits of published complete API retention/storage-location and cache opt-out information. It does not promise zero retention. The release owner [confirmed real-account DeepSeek acceptance on 2026-12-03](deepseek-acceptance.md). The November 21 development-version record remains historical; this confirmation is separate from offline regressions and does not represent a new API run by the release-preparation agent.

Both candidate routes install core CLI code, not Python, converters, OCR, transcription or models. Before using this environment for Capture, run `"$HOME/.local/share/omd/b6-test/bin/omd" doctor`. Follow only the source-specific optional-tool items in the [manual installation guidance](https://github.com/omd-local/markdown-everything#manual-install); skip its clone and core/source-install steps to keep this b6 installation. For each Python conversion-tool command, replace `pip install` with `"$HOME/.local/share/omd/b6-test/bin/python" -m pip install` (use your renamed environment path if applicable). Optional Pillow 13 tools require Python 3.11+. Alternatively select the original b5 executable again in **Advanced OMD paths** and choose **Check again**. Do not uninstall b5 or use `sudo pip`. See the full [candidate installation guide on engine main](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md#test-the-b6-deepseek-candidate); the wheel artifact also includes `TESTING.md`.

## 10. Optional: Douyin or Xiaohongshu sources

b5 accepts a Douyin or Xiaohongshu / Rednote share message with **exactly one HTTP(S) URL**. Paste only the URL for ordinary webpages. Platforms may require login or restrict conversion; not every post is guaranteed to work. Video transcription still needs section 7's program and model.

If a session is needed, export your own account's Netscape-format `cookies.txt`. Find the actual file in Finder, right-click it, hold **Option**, and select **Copy … as Pathname**. Paste that absolute path into settings without quotes. See [Apple's pathname instructions](https://support.apple.com/en-mn/guide/terminal/apd3cf6fe02-3ec8-48f1-951f-866e52955fc8/mac).

Under **Settings → OMD Home → Capture and processing → Social capture access**, paste the path into the matching platform's field; **Site access** in Capture is another entry. Configure each platform separately; the files are not interchangeable. Only the path is saved, and local OMD uses matching cookies for approved source-platform HTTPS requests, never AI providers. Keep cookie files out of your vault, GitHub, and issue reports. Start with a short item you can open in your own browser.

## 11. Optional: Apple Calendar

**This is an advanced optional setup. Basic Capture and Markdown events in your vault do not need it.** Apple Calendar sync, including Google / Outlook accounts already added to macOS Calendar, needs **macOS 14+, a separate EventKit helper, Calendar permission, and explicitly selected calendars**. Neither BRAT nor the three standard plugin files include the helper.

### 11A. Build the helper

Build on this Mac from the matching plugin source. This optional helper needs Xcode Command Line Tools; the Homebrew backend installation may also require current CLT. If absent, request them with `xcode-select --install`, wait for the system installation to finish, then check in Terminal:

```bash
swift --version
```

You need **Swift 6 or newer**; update the developer tools first if older. The helper script uses Swift directly: **no Node.js installation or npm ci is needed for it**.

The block below defaults to the **0.2.3 tag after publication**. For a **main CI candidate** (`source_commit` equals `tested_commit`), replace `OMD_HOME_REF` with that exact commit from the plugin package's `build-info.json` before copying. Use the full commit, not a moving branch or an older PR's source. Paste the whole block into Terminal and press Return. It stops on failure and refuses to overwrite an existing source directory. If `~/Developer/omd-home-0.2.3` exists, change the clone destination and following cd to the same new directory name.

```bash
(
set -e
OMD_HOME_REF='0.2.3'
mkdir -p ~/Developer
cd ~/Developer
git clone --no-checkout https://github.com/omd-local/obsidian-omd-home.git omd-home-0.2.3
cd omd-home-0.2.3
git checkout --detach "$OMD_HOME_REF"
sh scripts/build-eventkit.sh
open dist
)
```

On success, Terminal prints the helper's version and Finder opens `dist` containing the **omd-eventkit** executable. Do not double-click it.

### 11B. Copy with Finder, without typing a hidden path

1. Select **omd-eventkit** in `dist` and press **⌘C**.
2. In Obsidian, open **Settings → Community plugins**, select the folder icon, then open **omd-home** in Finder.
3. Press **⌘V** to copy the helper beside `main.js`, `manifest.json`, and `styles.css`, preserving executable permission. For a helper update, disable OMD Home before replacement and enable it afterward.
4. Return to **Settings → OMD Home → Calendar**, select **Refresh calendars**, and grant access when macOS asks.
5. Enable only calendars OMD may access and choose a writable test calendar as **Default calendar**.
6. Close Settings, press **⌘P**, and run **OMD Home: Create event**. Enter a test title, Start and End; set **Destination** to **Vault + your test calendar name**, then select **Save**.
7. Check the event in OMD Home Calendar and the system Calendar app, and open its vault note. Creating an ordinary event only in the system Calendar does not automatically create a vault note.

**Success check:** selected calendars and the test event load and can be checked. If both copies change, choose which to keep. After denying access, adjust **System Settings → Privacy & Security → Calendars**.

To keep the helper elsewhere, copy the actual executable's pathname into **Calendar → Advanced Calendar helper → Helper override**. Do not select source code or the `dist` directory. Moving its source folder afterward requires updating the override.

## 12. Upgrades, backups, and demo checks

Before upgrading, back up the whole vault, stop captures, and disable OMD Home in Community plugins. Keep a separate copy of `.obsidian/plugins/omd-home/`, especially `data.json` (settings), your notes, and any installed helper.

- **BRAT installation:** section 2 pins 0.2.3, so later versions will not replace it automatically. When ready to upgrade, change the plugin's version selection in BRAT's plugin list and update to your chosen version; switching to Latest version is unnecessary.
- **Manual installation:** download the target release's three files and replace only `main.js`, `manifest.json`, and `styles.css`. Preserve `data.json` and `omd-eventkit`; do not delete the entire plugin folder to update it.
- **Backend:** use the existing Homebrew or source/Python environment upgrade route in section 4. Stop active work first, then recheck its version and capabilities; the plugin does not update it.
- **Calendar helper:** if updated, build and replace it from the matching tag using section 11.

Enable the plugin again, reopen Obsidian, and recheck OMD and the AI / Calendar features you use. To roll back, disable it and restore backed-up files/settings without deleting notes. Do not overwrite your vault with a demo vault's settings.

| Demo workflow | Completion check |
|---|---|
| Basic Capture | A simple webpage and one local HTML/PDF open in Inbox with correct sources |
| Transcription, if used | A real OMD capture has downloaded its model and a person has checked the short transcript |
| Local AI, if used | Check setup passes, citations open, and edits are previewed |
| Calendar, if used | The helper is executable, permission is granted, selected calendars participate, and a test event can be checked |

## Troubleshooting

| Where you are stuck | Next step |
|---|---|
| OMD Home is absent from the community directory | It is not yet listed. Follow section 2: find BRAT first, then add the OMD Home repository; or install manually with section 3. |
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
| Calendar has no results | Check the helper's folder or executable override, system permission, then Refresh calendars and select calendars. |

Report plugin and OMD versions, Mac chip, the failed step, and error text; include diagnostics if needed after removing personal paths. Do not attach your whole vault, API keys, or cookie contents.

## Developers: build the pinned plugin source

Regular users need no plugin build. Developers with Git and Node.js/npm can reproduce **0.2.3 after its tag is published** using the block below. For a **main CI candidate** (`source_commit` equals `tested_commit`), first replace `OMD_HOME_REF` with that exact commit from its `build-info.json`; a moving branch or the old PR #8 source may not match the installed plugin.

```bash
(
set -e
OMD_HOME_REF='0.2.3'
git clone --no-checkout https://github.com/omd-local/obsidian-omd-home.git
cd obsidian-omd-home
git checkout --detach "$OMD_HOME_REF"
npm ci
npm run build
)
```

The output is still the three plugin files, without backend or models. A successful main CI package is a test artifact, not a published Release. Retain the exact source commit when reproducing a candidate. See the [manual test plan](manual-test-plan.md) for desktop acceptance.
