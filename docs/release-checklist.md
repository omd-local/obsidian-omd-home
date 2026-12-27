# OMD Home release checklist

Use this checklist for every GitHub release and before submitting or updating OMD Home in
Obsidian Community Plugins. A checked code gate does not replace the hands-on desktop gates.

For the public [**0.2.8 Release**](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.8),
use the matching OMD Companion for optional Apple Calendar. Calendar-only setup
must not require Capture dependencies. The older **0.2.7** manual helper setup
remains documented for existing installations.
Pair Home **0.2.8** with OMD CLI
**0.3.0b6** for basic Capture and optional DeepSeek. Use the same backend for both
features through Homebrew or the versioned [v0.3.0b6 Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6) wheel;
there is no separate DeepSeek installation. Start with [Obsidian Community Plugins](https://community.obsidian.md/plugins/omd-home)
and check the installed version. If 0.2.8 is not offered, use its published Home
Release assets; BRAT is another optional route. The complete beginner installation route is available in
[中文](getting-started-mac.md) and [English](getting-started-mac.en.md).

Use the exact final release build for each applicable desktop gate. PR artifacts expire
after 14 days and are not Release assets. Keep detailed acceptance results,
device information, screenshots and account records in private release records;
use synthetic data for public documentation and listing images.

OMD b6 includes the DeepSeek disclosure fix while retaining review/expiry,
credential, provider opt-in and per-question consent checks. iPhone direct capture
and experimental answer-verification prototypes are outside this release.

## Source and contract

- [ ] The worktree contains only reviewed release changes.
- [ ] `manifest.json`, `package.json`, the lockfile, and `versions.json` contain the same exact semantic version.
- [ ] `node scripts/sync-omd-contract-fixtures.mjs /path/to/omd` reports that fixtures are current.
- [ ] Any fixture update was reviewed against OMD's v1 contract before using `--accept`.
- [ ] The OMD executable resolved by automatic discovery reports `enrich_note.supported: true`, schema version `1`, and `local_ollama_transport.version: 1` from `capabilities --json`; content-bearing local-AI actions fail closed when the transport capability is absent.

## Automated gates

- [ ] `npm ci` succeeds from the committed lockfile.
- [ ] `npm run typecheck` succeeds.
- [ ] `npm run lint` succeeds without warnings.
- [ ] `npm test` succeeds.
- [ ] `npm run build` succeeds in production mode.
- [ ] `npm audit` reports no unresolved vulnerability across production and build dependencies; `npm audit --omit=dev` is also recorded separately.
- [ ] `main.js` has no source map, developer machine paths, vault paths, credentials, or test-vault content.

## Desktop behavior

- [ ] Optional transcription: with an isolated empty model cache, both Capture and transcript repair fail with specific manual-setup guidance and make no model-download request; with a complete independently installed cache, both work without Hub access. Include a partial cache/missing tokenizer and preserve cancellation, drafts and notes. This gate applies to Home 0.2.4 and later; the older 0.2.3 release predates it.

- [ ] OMD Home loads with OMD, Python, Ollama, and EventKit absent; unrelated modules remain usable.
- [ ] Calendar-only Companion installation, automatic discovery, explicit connection, restart and compatible reinstall are accepted for the identified candidate. Record a first-system-authorization prompt separately if the test account was already authorized. Do not relabel that untested prompt as PASS.
- [ ] A blank Calendar helper override discovers the compatible shared Companion; explicit advanced overrides and legacy plugin-local helpers retain their documented precedence. **Check setup** performs metadata checks only; **Connect Apple Calendar** requests Calendar access explicitly. Preserve all unknown-write recovery protections.
- [ ] First-use OMD setup checks documented common CLI locations automatically; a manual executable is available only under **Advanced OMD paths**.
- [ ] Missing OMD in Needs attention exposes Download OMD engine; its window checks Homebrew and the actual CLT compiler/SDK, distinguishes missing/incomplete/outdated/selection errors, and provides specific repair steps with Check tools again. Only read-only discovery and tool checks run automatically; install, switch and license commands remain user actions. The window checks OMD readiness before enabling Capture URL or file. Settings retains its independent install-guide and retry actions. Neither path opens a shell, installer or privilege prompt.
- [ ] Automatic discovery can skip a missing or outdated earlier candidate and retain the compatible resolved executable for capture, Vault Q&A, and enrichment.
- [ ] Home, Inbox, Markdown events, capture entry points, tags, drag/push layout, visible resizing, standard-size reset, light/dark themes, narrow windows, and keyboard focus work.
- [ ] Recent-note titles and paths share one left edge; an expanded omnibox result reflows the grid and never overlays another widget.
- [ ] AI answers expose explicit provider choices for local Ollama, Ollama Cloud, OpenAI API, Anthropic API, and DeepSeek API, and provider-scoped cloud opt-in never leaks across providers.
- [ ] Local writing, Polish Markdown, and embeddings remain loopback-only; hosted providers can answer only after per-request preview approval and stay bound to the selected provider/model.
- [ ] `OMD Home: Refresh local AI models` repopulates local Ollama catalogs without rewriting an unknown or stale saved selection behind the user's back.
- [ ] **Check setup** distinguishes invalid host, unreachable daemon, missing `/api/status`, cloud-enabled Ollama, no installed models, missing credentials, provider catalog failures, and missing/incompatible selected models.
- [ ] Local answer and writing dropdowns show every downloaded local model; incompatible entries stay visible, disabled, and labelled with a reason. Unchecked uses a neutral adjacent status rail; Ready and actual errors have distinct prominent rails with text labels.
- [ ] Invalid endpoint input lists the accepted `localhost`, `127.0.0.1`, and `[::1]` forms beside the field, preserves the last valid setting, and clears its error when corrected; a valid draft changes the active endpoint only after **Save endpoint**.
- [ ] **Test semantic search** validates the selected local embedding model with English and Chinese probes, reports vector dimensions, and rejects remote, malformed, or dimension-mismatched responses.
- [ ] A missing safe embedding model, including `bge-m3`, offers **Copy install command** and independent Terminal instructions. Copying sends no pull request, changes no selection and claims no installation success. After the user installs it, **Check setup** refreshes the catalog and **Test semantic search** verifies vectors while keeping **Advanced AI controls** open.
- [ ] Hybrid retrieval can be disabled without making an embedding request; when enabled it labels answers as Hybrid or Sparse and exposes any fallback warning.
- [ ] First-use hybrid indexing has a longer bounded timeout, remains cancellable, and namespaces cached vectors by the installed Ollama model digest when available.
- [ ] D01 (`这些阳台番茄笔记给新手哪些建议？`) recalls both benchmark fixture notes with `bge-m3`, excludes distractors, and fails closed in the sparse-only control.
- [ ] Optional semantic reranking uses the selected loopback embedding model, stays off by default, and cannot hide a fallback or change an evidence-grounded abstention into an unsupported answer.
- [ ] Blank Python and bridge overrides resolve the installed OMD CLI's interpreter and the bridge bundled in `main.js`; on Windows, environment-local Python discovery stops immediately on cancellation and missing Python guidance points to the advanced override.
- [ ] A blank EventKit helper override resolves a compatible shared Companion before a legacy executable regular file beside OMD Home. Validate the shared manifest, checksum, protocol and safety capabilities. An explicit override remains authoritative; missing/incompatible components and Calendar permission failures remain actionable.
- [ ] Local Ollama mode accepts only `http://localhost:<port>`, `http://127.0.0.1:<port>`, or `http://[::1]:<port>` with an explicit port from 1–65535; credentials, paths, queries, fragments, redirects, proxy routing, LAN and remote hosts are rejected. Hosted answer providers never inherit an arbitrary loopback override.
- [ ] Ollama Cloud and hosted APIs can validate model availability, and real hosted Vault Q&A only proceeds after per-request preview approval; cancel sends nothing, no fallback occurs, and no full vault leaves the device.
- [ ] On macOS, the password field accepts the actual developer API key, saves it to macOS Keychain, and clears after success; it never treats the input as an Obsidian SecretStorage name. On Windows/Linux, Settings shows the exact provider environment variable and no unsupported Save/Remove action.
- [ ] Credential hydration settles without an automatic request/render loop, including missing-key and failed-check states; provider switches and aborted older work cannot overwrite a newer provider's state or task.
- [ ] Hosted consent shows the exact selected bounded evidence excerpts and binds approval to that question/provider/model/evidence; Cancel, Escape, provider changes, and unload while awaiting approval send nothing and cannot reuse stale consent.
- [ ] Hosted developer credentials never appear in plugin settings, notes, copied release assets, logs, or error details.
- [ ] For a release changing DeepSeek behavior, recheck the shared b6 setup using guide section 9A: provider opt-in, key/model setup, **Check setup**, Cancel, a fresh approved preview and a cited answer. Missing, unverified or expired disclosures must still fail closed. Keep results in private release records.
- [ ] AI setup actions are serialized across local and hosted providers; a late, cancelled, or provider-stale setup result cannot overwrite the current provider state.
- [ ] Omnibox results obey latest-submission-wins across local answers, hosted consent, ordinary OMD search, capture, quick-note, and command submissions; obsolete work cannot restore a hidden result panel or leave a stale Needs attention error.
- [ ] macOS Calendar lists calendar descriptors for selection; normal event display/sync uses selected calendars. Identity-based recovery may look up an already-linked event after it moves. Selection is not a system permission boundary; Google and Outlook use accounts already added to Apple Calendar.
- [ ] Vault, Calendar, and Linked filters update events without resetting the current Calendar date/view, and at least one source stays enabled.
- [ ] Event Start/End use local native controls; timed-to-all-day conversion preserves a valid exclusive End date.
- [ ] A simultaneous Markdown/Apple Calendar edit shows a conflict and never silently chooses a side.
- [ ] Complete the [native Calendar boundary matrix](calendar-native-testing.md): timed/all-day DST, this-occurrence and future protocol/import cases, permission revocation/restoration, read-only calendars, edits after a conflict and unknown-write recovery. Keep exact build/helper identities and per-case PASS/FAIL/NOT RUN in private QA records; source-contract tests and the safe native date checker do not substitute for persisted EventKit/Obsidian acceptance.
- [ ] Capability failure, missing/old executable, unsupported schema, stopped Ollama, missing model, timeout, cancellation, malformed output, and output overflow are actionable and write nothing.
- [ ] Current task separates Active now from Recent activity and offers Cancel only while the operation is cancellable; committed capture finalization has no misleading Cancel. Needs attention shows a failed capture once with timestamp, source, detail, and a Retry that survives unrelated setup checks.
- [ ] A single public URL, ordinary local file path, `~/` file path, shell-escaped-space file path, and one drag-dropped local file all reach OMD without shell evaluation.
- [ ] Douyin/XHS share text is accepted only with one HTTP(S) URL and the exact advertised provider cookie flag; provider paths stay separate, readiness errors omit the path, Retry uses current settings, and cancel/unload leaves no nested converter process. Folder/list batches remain explicitly unsupported.
- [ ] Home Capture exposes separate OCR and ASR controls: both use the vault's Recognition defaults, which start as English and Auto-detect speech in a new vault; existing saved choices remain unchanged; Capture-dialog changes are item-only and do not silently rewrite those defaults; OCR also has `chi_sim+eng` and `chi_tra+eng`; ASR distinguishes No language preference, explicit Auto-detect, `en`, and `zh`.
- [ ] A new vault opens the Welcome to OMD Home note exactly once; its language-settings link expands and focuses Recognition defaults, reload does not reopen it, and edited or deleted guide notes are never recreated or overwritten after first display.
- [ ] Advanced AI controls contains one Local writing model and no duplicate capture-action toggles; verified completion models and local models awaiting capability verification are selectable, embedding-only or thinking-only models stay visible but disabled, and remote-backed models stay outside the local catalog; an unavailable saved value remains visible with recovery guidance; the Polish Markdown and Review links and tags capture toggles appear only in the Capture dialog.
- [ ] OCR/ASR recognition defaults affect capture only: changing them does not abort active Q&A or require optional recognition capabilities for unrelated supported Q&A operations.
- [ ] English, Simplified Chinese + English, and Traditional Chinese + English screenshots use the selected installed Tesseract packs; a missing pack is diagnosed with an actionable retry path.
- [ ] Plain webpage text bypasses OCR, and a scanned PDF is not presented as supported page OCR; polish is described only as post-conversion cleanup, never OCR or translation.
- [ ] ASR Auto and explicit `zh` produce distinct arguments, and capture Retry preserves OCR, ASR, polish, tags, and suggestion options.
- [ ] `omd config path` and `omd config show --json` expose valid versioned JSON, with explicit arguments overriding environment, config, then adapter/built-in defaults.
- [ ] Executable mismatch diagnostics compare `omd --version` and `capabilities --json` for the exact OMD path used by the plugin.
- [ ] Public docs prefer `--ocr-lang`/`--ocr-language`, identify top-level `--lang` as legacy OCR and adapter-local reel `--lang` as deprecated ASR, and do not claim automatic OCR-language detection ships.
- [ ] Commands discovers enabled core/community commands; recording uses an exact toggle or explicit Start/Stop actions without guessing state.
- [ ] English and Chinese/Unicode notes, long paths, and exact evidence remain readable without leaking unnecessary absolute paths.
- [ ] A question that cannot fit the model context is rejected before retrieval with guidance to shorten the question; accepted questions remain exact while only selected evidence may be shortened.
- [ ] Backgrounding or closing only the Home tab does not cancel a running capture; disabling/reloading the plugin and quitting Obsidian cancel plugin-owned child work and leave no orphan process.

## Review-first enrichment

- [ ] With the OMD override blank, both capture-triggered enrichment and **Suggest links and tags** immediately after capture retain the compatible automatically discovered executable, even when an older Homebrew launcher appears earlier among candidates.
- [ ] Generate displays the target, local model, loopback endpoint class, progress stages, evidence, links, tags, concepts, warnings, Cancel, Retry, and Apply.
- [ ] Generate and review leave every vault Markdown hash unchanged.
- [ ] Suggested note topics remain display-only and new tags begin unchecked.
- [ ] Add summary to note is off by default; when selected, the reviewed draft is written once in the managed Summary block.
- [ ] Apply writes only the selected summary/links/tags and keeps the note in Inbox; only **Done reviewing** sets `omd_home_status: reviewed`.
- [ ] Editing the target between Generate and Apply produces a zero-write conflict.
- [ ] A simulated frontmatter failure either rolls the body back or reports a recoverable partial failure without claiming success.

## Release artifact

- [ ] The final Home source is reviewed and merged, and the plugin tag matches the tested Home commit. Record that commit and external CLI versions in private release records. Advertising DeepSeek requires the documented b6 installation containing the disclosure fix. Rebuild after any source, dependency or license change; an earlier PR artifact does not cover a later commit.
- [ ] The Git tag exactly equals the manifest version, without a `v` prefix.
- [ ] The GitHub Release includes the three plugin assets `main.js`, `manifest.json`, and `styles.css`, plus the optional `OMD-Companion-macOS.zip`, its `SHA256SUMS`, and `build-info.json` from the same source commit. Verify all six artifact attestations; do not substitute a Calendar QA package for the user Companion.
- [ ] Keep a prepared Release as a draft until publication is authorized. Document component ad hoc signing, the unsigned installer and the lack of Apple notarization; do not describe checksums as Apple approval.
- [ ] A clean vault installs and loads those exact assets without a sibling source checkout.
- [ ] Installing/reinstalling does not overwrite the vault's plugin `data.json`.
- [ ] README, source-available license disclosure, third-party notices, security policy, privacy boundaries, desktop-only scope, explicit provider choices, provider-scoped cloud opt-ins, local-only writing gates, and optional local prerequisites are current.
- [ ] The production `main.js` banner contains the PolyForm Shield URL, exact Required Notice, and every bundled third-party runtime notice.
- [ ] README and release notes do not promise auto-install, auto-pull, alternate ports, automatic hosted failover, silent evidence egress, or automatic provider switching.
- [ ] The locally verified asset hashes match the published release assets.
- [ ] The Community Plugins submission/reviewer feedback is complete before claiming Marketplace availability.

## External CLI installation and connection

- [ ] Welcome and installation links use stable main or a matching published tag. For current main testing, download **omd-home-main-candidate** from a successful main push CI run; verify its `source_commit` and `tested_commit` equal that run's commit and check `SHA256SUMS`. Do not send users to closed PR #8's older package. Use **omd-home-pr-candidate** only for its explicitly identified PR, retaining the different tested merge identity where applicable.
- [ ] Both Cookie guides are present on main, and Capture **Site access** and Settings **Social capture access** open their English/Chinese main links without a historical commit pin.
- [ ] Before distributing a signed main candidate, manually run CI on the final main commit. Verify both jobs pass, download **omd-home-main-candidate** and **omd-home-main-provenance** from that same run, and verify the signed `SHA256SUMS` against the repository, CI workflow, main ref and exact source commit before checking all five files. See [candidate provenance verification](first-install-beta.md#verify-a-signed-main-candidate). Keep original desktop acceptance evidence private and scoped to its tested build.
- [ ] Every candidate/release guide matches the available version; For main CI candidates (`source_commit` equals `tested_commit`), Calendar helper/source builds check out that exact commit; released builds use their matching published tag. Verify links independently of the engine PR's merge status; the Homebrew and source/Python alternatives remain available. Capture and optional DeepSeek use the same b6 Homebrew or versioned Release wheel route, with `SHA256SUMS` and `build-info.json`; no expiring engine PR artifact or historical source pin is required.
- [ ] Privacy notes disclose the transcript repair audio cache under the vault's configuration directory, best-effort close cleanup, possible crash/deletion-failure leftovers, sync/backup implications and safe manual removal without deleting notes or `data.json`.
- [ ] A real installation or upgrade of OMD **0.3.0b6** passes the feature-appropriate `omd doctor` checks and reports protocol **1** from `capabilities --json`. Run version/capability checks against the exact executable resolved by Home, including after upgrade or an override change. Record the source revision/build revision; a version string alone does not identify the package.
- [ ] Verify the public [v0.3.0b6 Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6) wheel and sdist, `SHA256SUMS` and `build-info.json`; confirm wheel capabilities `build_revision` matches the Release's recorded `source_revision`. The core wheel includes no Python, converters, OCR, transcription or models. Check the selected environment's doctor before Capture; do not replace a working environment in place or use `sudo pip`.
- [ ] Verify the Homebrew formula resolves to b6 after `brew update` / `brew upgrade omd-local/omd/omd`, and its source checksum matches the Release sdist. Ensure the plugin does not keep an old executable/Python override after upgrade. Keep a documented rollback path and preserve `data.json`.
- [ ] Missing OMD, a Terminal/Obsidian PATH difference, an outdated executable and a stale explicit override each have actionable recovery. CLI installation happens outside Obsidian, followed by **Check again** under **Capture and processing**.
- [ ] A Homebrew CLT/Tahoe failure remains an incomplete installation. Record macOS, selected CLT location/version and the error; downloaded bottles or `install requested` are not accepted as success. The plugin does not accept licenses, install developer tools or claim these prerequisites have been removed.
- [ ] Record real-machine tests for the supported plugin environments and minimum Obsidian 1.11.4. macOS Calendar's separate macOS 14+/helper requirements do not become prerequisites for basic Home use.

<a id="community-directory-submission"></a>

## Community directory release update

OMD Home has a [public listing](https://community.obsidian.md/plugins/omd-home).
Use the [release-update guide and listing copy](community-directory-submission.md)
for that existing entry. A **Review branch → Run preview scan** checks a candidate
before a Release; it does not replace the new release's asset/build review or a
real installation from the directory. These boxes are reusable gates, not a
record of the initial registration or a claim that a candidate passed.

- [ ] Sign in with the entry owner's account, then open **Plugins → Your entries → OMD Home**. Do not create a new entry for an update.
- [ ] Set **Review branch** to the final candidate commit and choose **Run preview scan**. Fix errors and assess warnings; record the exact scanned SHA and result.
- [ ] Use **Edit listing** if copy or images change; retain **Optional payment** and use synthetic desktop screenshots, then select **Save**.
- [ ] After the matching GitHub Release is published, use **… → Check for new releases** if needed, then **… → Request review**. Ensure the default-branch manifest, tag and uploaded plugin assets describe the same release.
- [ ] Check the new version's release-asset, source and build-verification results; an older version's scan or a source-only preview is not sufficient.
- [ ] In a clean desktop vault with no preinstalled plugin files, use **Settings → Community plugins → Browse → OMD Home → Install → Enable**. Verify the downloaded version, first-use guide, backend connection and one basic Capture. Keep raw evidence private.

Official references: [Developer policies](https://docs.obsidian.md/community-directory/developer-policies),
[directory setup and submission](https://docs.obsidian.md/community-directory/set-up-and-claim),
[directory review FAQ](https://docs.obsidian.md/community-directory/faq).
