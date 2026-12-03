# First-install beta: Home 0.2.3 / public OMD CLI 0.3.0b5 / optional DeepSeek 0.3.0b6

Download the plugin candidate from its main CI workflow artifact and use a separate
test vault. Home 0.2.3 Release assets are not published; versioned Release and
BRAT links apply after publication. The public Home 0.2.2 and OMD 0.3.0b5 releases
are unchanged. Basic Capture pairs the new plugin with the existing public b5
CLI. Optional DeepSeek tests use the separate b6 wheel or merged-source candidate
described below.

## Scope and release status

Home's complete dependency audit is zero at the last release-closure check,
including the development build chain. CI and release builds gate on the full
audit and zero lint warnings. Re-run these gates for the final commit.

All model setup is external: the plugin displays/copies commands and never
calls Ollama's model-download endpoint. The English/Chinese guides and manual
test plan use **Copy install command → Terminal → Check setup**; embeddings also
require **Test semantic search**.

[Engine PR #16](https://github.com/omd-local/markdown-everything/pull/16) was squash-merged
into engine `main` on November 30 as [`8f9a722`](https://github.com/omd-local/markdown-everything/commit/8f9a722f97cdcc9fabfc4961af3761ccf01f51c7),
including the **0.3.0b6** candidate and previously validated DeepSeek disclosure fix.
Its final reviewed PR head was `6c115890ff7836c63a1705c8457ae001882e4a65`.
All required checks passed, and [verified CI run 46249262677](https://github.com/omd-local/markdown-everything/actions/runs/46249262677)
provides the retained **omd-engine-pr-wheel** artifact: CLI wheel, checksums,
build provenance and testing instructions. It is a separate optional download,
with no app or native installer. This merge does not create a tag, Release or
Homebrew update; the latest public engine Release and formula remain **0.3.0b5**,
so `brew install` / `brew upgrade` does not install b6. Home 0.2.3 remains an unpublished release candidate. Keep public b5 for
basic Capture. Its documented Homebrew or source/Python route remains valid;
Homebrew may require current Command Line Tools. This candidate improves setup
guidance and does not claim those external installation problems are fixed.

## Download the plugin and follow the Mac guide

Use the same [English installation guide](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md#manual-install)
or [简体中文安装指南](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.md#manual-install)
on the test Mac. Follow sections **1 → 3 → 4–6** for basic Capture.

1. Sign in to GitHub and open the [main CI runs](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml?query=branch%3Amain).
   Select the latest successful **push** run for the main commit you intend to
   test, then download **Artifacts → omd-home-main-candidate**.
2. Unpack it. `omd-home/` contains `main.js`, `manifest.json` and `styles.css`;
   install those files using guide section 3B. Keep `SHA256SUMS`, `build-info.json`
   and this `TESTING.md` outside the plugin folder. Confirm `source_commit` and
   `tested_commit` both equal that main run's commit, retain its run URL, and
   run `shasum -a 256 -c SHA256SUMS` from the extracted package directory on Mac;
   every item must report **OK**. No Git, Node.js or local plugin build is required.
3. Follow guide section 4 to install the public b5 CLI outside Obsidian or connect
   an existing compatible installation. Complete sections 5–6 for basic Capture.
   For optional DeepSeek afterward, use the separate b6 wheel from the fixed
   verified engine CI run above
   and follow [English section 9A](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md#deepseek-candidate)
   or [中文第 9A 节](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.md#deepseek-candidate). Create a new Python
   environment and connect its exact executable; changing a version label does
   not upgrade the installed backend.

Home workflow artifacts last **14 days**. A run must contain the packaging
workflow and an actual downloadable artifact; older main runs may not. If
missing or expired, choose a newer successful main run and record its commit,
or report the run URL and wait for a rebuild. Do not substitute closed PR #8's
old artifact for later main changes. Only when explicitly testing an open PR,
use its matching successful run's **omd-home-pr-candidate**: `source_commit`
matches `pull_request_head`, while `tested_commit` records the tested merge and
may differ. Retain that PR identity separately from main.
The merged engine PR's [fixed wheel artifact](https://github.com/omd-local/markdown-everything/actions/runs/46249262677/artifacts/15304603905)
expires on **2026-12-13**. If expired or unavailable, use the verified
[merged-source alternative](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md#deepseek-merged-source)
or [中文源码备用路线](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.md#deepseek-merged-source).
It installs fixed commit `8f9a722f97cdcc9fabfc4961af3761ccf01f51c7` into a new
Python environment without Git; an existing successful wheel installation needs
no replacement. This is a source install, not a published PyPI/Release update.
Downloading artifacts requires a signed-in GitHub account with read access;
see [GitHub's instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts).

## Included

- Missing selected local answer/writing/embedding models show an exact, validated
  Ollama command, a copy action and a fresh **Check setup** path. Copying does not
  install, select or change the provider/model.
- Missing OMD in **Needs attention** offers **Download OMD engine**. Its window
  checks Homebrew, the actual CLT compiler/SDK and Homebrew's focused tool checks.
  Missing, incomplete or outdated tools and developer-directory errors get numbered
  repair instructions, official Apple links and **Check tools again**. Commands are
  copied for the user to run in Terminal. The window links to Homebrew when needed and
  offers **Copy install command → Terminal → Check again**. A successful OMD
  check enables **Capture URL or file**. Automatic Homebrew commands are read-only
  checks; the plugin never runs `brew install`, `pip install`, an installer or a
  privilege prompt.
- Common CLI discovery and explicit executable/Python overrides remain available.
  The resolved executable's capability contract determines readiness.
- OCR/languages, transcription, local AI and the Calendar helper remain optional
  feature setup. Public b5 runtime behavior is unchanged.
- DeepSeek is blocked by public b5's unverified disclosure. The b6 candidate
  restores the development behavior with current review/expiry checks. Configure
  **Developer key → Save & check**, enable **Allow DeepSeek API answers**, choose
  an available model, run **Check setup**, then inspect and approve each preview.
  No credential, provider, or question approval is supplied by installing b6.

iPhone capture, SSH/URI pairing and experimental answer-verification/evidence
benchmark prototypes are outside this Home candidate. Phone pairing and Remote
Login are not needed.

## Acceptance

1. Back up an existing vault; preferably create a test vault. Install the three
   plugin files from one matching run. Confirm Home opens without OMD and shows
   a welcome note with one visible title, no duplicate Markdown heading and a working settings shortcut.
   Search and Capture appear first; **Needs attention** is below them and to the
   left of **OMD Inbox** in wider panes, stacking before Inbox in narrow panes.
   Existing attention-first defaults migrate while hidden choices and custom layouts
   remain intact. **Download OMD engine** opens Homebrew
   and CLT detection, the official Homebrew installer link when missing, a copyable
   OMD install command, and **Check again**. Copying must not start installation.
2. Install/connect the public b5 CLI outside Obsidian. Record `omd --version`,
   `omd doctor` and `omd capabilities --json` using the exact executable resolved
   by Home. Under **Capture and processing**, choose **Check again**.
3. If Homebrew reports outdated CLT or **Xcode alone is not sufficient on Tahoe**,
   check the matching repair steps in **Download OMD engine**, then run **Check tools again**.
   Verify that a receipt without a compiler is treated as incomplete, the working-CLT/Xcode-error
   case offers the CLT selection command, and an optional newer CLT release does not block a
   usable installation. Unknown checks must allow a retry without claiming success. Close the
   window during a check and confirm no late update appears. Record focused diagnostics from
   **Technical details**, reviewing them before sharing. Treat installation as
   incomplete; `install requested` or downloaded bottles are not a success result.
   Plugin-only testing can continue while this external prerequisite is unresolved.
4. Once OMD reports ready, capture a small HTML/PDF and a simple public URL with
   AI options off. Open each generated note and check its content/source.
   Test the reported Reddit URL with both AI options off:
   `https://www.reddit.com/r/LocalLLM/comments/1y7ycyj/what_can_i_run_on_a_gtx_1660_super_6gb_vram_and/`.
   If JSON/old HTML fails, Capture should automatically show **Reading Reddit's
   public embed** and save the original post with title, author, full returned
   body, source URL and tags under `Sources/Reddit/` and **OMD Inbox**. No manual
   body copying or engine upgrade is needed. Confirm **Top comments** appears
   when Reddit exposes comment bodies to the converter or its public discussion
   fallback. When the embed is the only accessible source, confirm the note
   identifies it and says comments were unavailable. Scores are optional.
   If all automatic sources are denied, **Needs attention** must show a
   specific access/content message (and HTTP status when available), not just
   **Capture failed**. Choose **Open Reddit**, copy the readable title/body,
   return to **Paste page text**, and choose **Save to inbox**. Check the opened
   note under `Sources/Reddit/`, its original URL/tags, `capture_method: pasted_text`
   and Inbox status. Empty input and failed saves must retain the draft; repeated
   Save clicks must not create duplicates. Reusing a title must preserve the old note.
5. On first opening Home, confirm **Checking local AI** appears while checking.
   With the selected text model missing, confirm **Choose a local AI model**
   names the affected features and offers **Copy install command**, **Use another
   model**, and **Check setup**. **View install command** reveals the exact
   command. Shared models appear once. Check **Copied** feedback and
   the selectable command after a clipboard failure. After the download finishes,
   return to **Check setup**; the alert clears when the required models are ready.
   Settings must offer the same command even when the overall AI status is
   **Model missing**. **Check setup** must retain the selected
   provider/model; **Test semantic search** verifies embeddings after installation.
   Also test stopped Ollama and incompatible/remote-backed models.
   On macOS, test an installed Ollama.app with no `ollama` entry in Terminal's
   PATH: the displayed/copied command must use the verified app executable and
   show **Ollama.app found**. Check system and user Applications, including spaces
   and apostrophes, plus a standalone CLI install. During discovery, hide the
   install command. With no usable CLI, show Applications/first-run repair steps,
   **Download Ollama** and **Check setup**; a failed version probe must not claim
   readiness. Repeat **Check setup** after repair without reloading the plugin.
   Verify the same path/recovery in text and embedding Settings. Detection and
   copying must not download a model, create symlinks, change PATH or need CLT.
   The default `qwen3:4b-instruct` must be described as optional. **Use another
   model** must open the missing answer model's **Answer model** selector, or
   **Local writing model** for a writing-only issue, without changing selections.
   This action must remain available while CLI repair is needed. Choose a
   downloaded compatible local text model, or **Custom… → Save model → Check
   setup** with its exact ID; an embedding-only or cloud-backed model must still
   fail local text-model verification. Keep all three actions visible in the
   default widget and wrap them in narrow windows.
6. Recheck an existing custom executable path, paths containing spaces, cancellation
   and reload. Missing optional tools should identify the affected feature.

### Optional DeepSeek acceptance

1. Download **omd-engine-pr-wheel** from [verified CI run 46249262677](https://github.com/omd-local/markdown-everything/actions/runs/46249262677/artifacts/15304603905).
   Check that `build-info.json` records reviewed PR head
   `6c115890ff7836c63a1705c8457ae001882e4a65`; retain its tested commit and run URL.
   The installed wheel's `build_revision` must match that `tested_commit`,
   which may differ from final squash merge `8f9a722`;
   verify `SHA256SUMS`, install into a new venv using guide section 9A, and retain
   the working b5 installation. The core wheel does not install converters or models.
   If using the merged-source alternative instead, record exact source commit
   `8f9a722f97cdcc9fabfc4961af3761ccf01f51c7` and confirm that `build_revision`
   matches it. This source-only revision check does not apply to the retained CI wheel.
2. Select that venv's absolute **OMD executable override**, and its Python override
   if needed. Choose **Check again**, confirm **0.3.0b6** / protocol **1**, and
   verify disclosure readiness. Missing, unverified or expired disclosures must
   still block requests; a ready disclosure does not establish key/model access.
3. Configure the key, provider opt-in and available model, then run **Check setup**.
   Preview one test-note question; check provider, model, `api.deepseek.com`, bounded
   excerpts and **Data handling**. Choose **Cancel** first, request a new preview,
   then **Send and answer** and check the answer's citations. Keep keys out of reports.

**2026-12-03:** the release owner [confirmed that real-account DeepSeek acceptance
had already passed](deepseek-acceptance.md). The human gate is closed; this is not
a new API run by the release-preparation agent. The November 18/21 records retain
their historical versions and dates, and offline tests remain separate evidence.
The steps above are the reproducible setup/check procedure, not an outstanding
request to repeat the accepted test.

## Remaining plugin release gates

- Complete desktop acceptance for minimum Obsidian 1.11.4, supported environments,
  a new CLI installation, real model download/retry and narrow settings layouts.
  Record external CLT installation failures as unresolved when they occur.
- Keep full npm audit, zero-warning lint, typecheck, tests and the final production
  build passing after every source/lockfile change. Retain plugin third-party notices.
- Review/merge the final source, rebuild the exact plugin Release assets, verify
  downloads and upgrades preserve `data.json`, then complete directory review.
- Keep installation guides truthful about the CLI prerequisites and optional
  capabilities. A successful CI run does not establish real-machine acceptance
  or Obsidian directory approval.
- Engine PR #16 is merged and real-account DeepSeek acceptance is owner-confirmed.
  Keep the documented b6 installation available when advertising DeepSeek;
  public b5 still blocks it, and the merge did not update Release or Homebrew.

Record exact versions, chip/macOS/Obsidian versions, steps and errors. Never include
API keys, cookies, vault content or personal paths in reports.
