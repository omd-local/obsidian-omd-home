<a id="community-directory-submission-preparation"></a>

# Community directory listing and release updates

[OMD Home is published in the Obsidian Community directory](https://community.obsidian.md/plugins/omd-home).
This guide tracks the public **0.2.9** GitHub Release with optional Companion setup
for that existing entry. A published GitHub Release does not by itself confirm
the version offered by the directory. Verify detection, review and the actual
directory download before recording the update as complete. Do not submit the plugin again.
Listing publication and an exact candidate's preview do not establish that a
later Release has passed review.

The shared OMD **0.3.0b6** backend is available through the public
[beta Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6)
and Homebrew. Its [source revision and asset checksums](first-install-beta.md#engine-release-provenance)
are public build provenance. The public plugin is
[Home **0.2.9**](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9).
Engine publication does not complete plugin review.

Run **Review branch → Run preview scan** against the exact final release commit, verify the
matching release assets and listing, then complete the official review below.
Keep raw acceptance screenshots, device details and account records in private
release records. Public listing screenshots should use synthetic demonstration data.

**0.2.9 verification status:** Official preview, release-asset review and directory
download verification remain pending until their exact results are recorded.

## Listing copy ready to paste

| Field | Value |
| --- | --- |
| GitHub repository URL | `https://github.com/omd-local/obsidian-omd-home` |
| Name / identifier | `OMD Home` / `omd-home` |
| Release version | `0.2.9` |
| Minimum Obsidian | `1.11.4` |
| Desktop only | Yes — matches `isDesktopOnly: true` |
| Payment type | **Optional payment** — optional hosted AI services can charge usage fees; core/local features do not require paying OMD Home. |
| Category suggestions | Capture, dashboard, calendar and AI; choose the closest options actually offered by the directory. These are suggestions, not verified category labels. |
| Owner | The responsible individual or an existing Community directory organization. The directory owner need not match the GitHub owner `omd-local`. |

<a id="proposed-directory-introduction"></a>

### Current directory introduction

The English descriptions below are the current saved listing copy, last saved
for 0.2.8, and remain applicable to 0.2.9. This records the reviewed wording;
saving a description does not complete release review or prove the version
offered for installation. Future copy changes use
**Plugins → Your entries → OMD Home → Edit listing → Save**; check **View listing**
afterward. Merging this file alone does not update the directory. See the
[official listing-edit instructions](https://docs.obsidian.md/community-directory/manage-entry#update-your-listing).
Listing edits can be published independently of a plugin release. Users receive
the manifest funding link when they install or update to a release containing it.
Keep the long description within 1,000 characters; the current text has 978.
Author details and sponsorship links remain in the READMEs and support links below.

Short description (136 characters):

> Capture webpages and supported files as Markdown, review them in one Inbox, and find the original source. Local-first, with optional AI.

Long description (978 characters, including paragraph breaks):

> Capture webpages and supported files as Markdown in your own vault. Open a saved note from OMD Inbox, review it, then choose Done reviewing. The note stays in your vault with its source link or path. Official Web Clipper notes can enter the same Inbox without automatic URL fetching or AI.
>
> On macOS, install the optional OMD Companion once. Choose Calendar only without Python, Homebrew or Capture tools; OMD Home detects compatible installations automatically. For Apple Calendar, choose Connect Apple Calendar, grant macOS Full Access and select calendars. Capture requires the separate OMD engine.
>
> Basic capture and review need no AI account. Web capture contacts source sites. Cloud AI needs your account and per-request approval; provider charges may apply. Audio can leave temporary files or a local repair cache.
>
> Setup guides: https://github.com/omd-local/obsidian-omd-home#install
>
> Desktop 1.11.4+. Apple Calendar: macOS 14+. PolyForm Shield. Sponsorship is optional.

<details>
<summary>Chinese translation for reuse</summary>

This translation is for Chinese introductions and does not imply the directory
offers separate locale fields.

**简短介绍：** 将网页和支持的文件保存为 Markdown，在同一个 Inbox 中审阅，并找回原始来源。本地优先，AI 可选。

**详细介绍：** 将网页和支持的文件保存为自己笔记库中的 Markdown。从 OMD Inbox 打开已保存的笔记，审阅后选择 Done reviewing。笔记仍保存在库中，保留来源链接或路径。官方 Web Clipper 笔记也可进入同一 Inbox，不会自动重新抓取网址或运行 AI。

在 macOS 上，按需安装一次 OMD Companion。选择 Calendar only，无需 Python、Homebrew 或 Capture 工具；OMD Home 会自动识别兼容安装。使用 Apple Calendar 时，选择 Connect Apple Calendar，授予 macOS Full Access，再选择日历。Capture 需要独立的 OMD 引擎。

基础采集和审阅无需 AI 账号。网页采集会访问来源网站。云端 AI 需要自己的账号及逐次请求授权，服务商可能收费。音频处理可能留下临时文件或本地修复缓存。

设置指南：https://github.com/omd-local/obsidian-omd-home#install

Obsidian 桌面版 1.11.4+；Apple Calendar 需要 macOS 14+。采用 PolyForm Shield 许可。赞助完全自愿。

</details>

Use the same GitHub Sponsors account (`shion92`) for the directory listing,
both READMEs, `.github/FUNDING.yml`, and `fundingUrl` in `manifest.json`.

Listing/support links:

- [Sponsor on GitHub Sponsors](https://github.com/sponsors/shion92)
- [English installation guide](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md)
  / [中文安装指南](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.md)
- [Privacy and failure boundaries](https://github.com/omd-local/obsidian-omd-home#privacy-and-failure-boundaries)
- [License](https://github.com/omd-local/obsidian-omd-home/blob/main/LICENSE),
  [third-party notices](https://github.com/omd-local/obsidian-omd-home/blob/main/THIRD_PARTY_NOTICES),
  [security policy](https://github.com/omd-local/obsidian-omd-home/blob/main/SECURITY.md)
- [Issues](https://github.com/omd-local/obsidian-omd-home/issues)

The [official payment guidance](https://docs.obsidian.md/community-directory/faq)
requires **Optional payment** for paid third-party services even when a free
alternative exists. Keep this classification when local Ollama is available.
PolyForm Shield is source-available; a custom-license warning should be assessed
against the actual license, rather than relabelling it as open source.

## Complete local preflight

Use the exact reviewed commit and a clean lockfile install. These are commands,
not a claim that this document itself ran or passed them:

```bash
npm ci
npm audit --audit-level=low
npm audit --omit=dev
npm run typecheck
npm run lint -- --max-warnings=0
npm test
npm run build
git diff --check
```

The existing production command is `npm run build`, which runs
`node esbuild.mjs production`. The official Obsidian ESLint rules are already
configured locally. Local lint does not replace the directory's source/build
verification. The scanner selects `build` before `build:plugin` or `compile`.
See the [official scanning FAQ](https://docs.obsidian.md/community-directory/faq).

Complete the [release checklist](release-checklist.md), particularly the clean
vault, first Capture, optional-feature boundaries, licenses and exact-asset
checks. Record final source SHA, test run URLs and asset SHA-256 hashes. Use fresh
screenshots of the final UI: up to five desktop images, **1200 × 800**, JPEG/PNG/WebP,
at most **5 MB** each. This desktop-only plugin does not need mobile screenshots.

<a id="run-the-official-preview-and-prepare-the-entry"></a>

## Preview the next release and update the existing entry

1. Sign in to [community.obsidian.md](https://community.obsidian.md/) with the entry owner's account. Open **Plugins → Your entries → OMD Home**. GitHub ownership and initial registration are already configured for this entry; do not choose **New plugin** for an update.
2. Select **Review branch**, enter the exact final release SHA, and select **Run preview scan**. A preview can run before a Release. Record the scanned commit and actual results, not another candidate's result or a local lint run.
3. Fix errors and assess warnings. Errors prevent installation; warnings do not prevent submission. Re-run against the corrected commit.
4. Use **Edit listing** when descriptions, payment classification or screenshots change, then select **Save**. Preserve **Optional payment** while optional paid hosted services remain available.
5. After publishing the matching GitHub Release, use **… → Check for new releases** if it has not appeared, then **… → Request review** when a review refresh is needed. Verify the version and the release-asset/build results on the existing entry.

Initial registration is documented in [Set up and claim](https://docs.obsidian.md/community-directory/set-up-and-claim).
For subsequent releases, follow [Manage your plugin or theme](https://docs.obsidian.md/community-directory/manage-entry).

## Prepare the installable Release, then finish review

After the final source is reviewed and merged, align `manifest.json`,
`package.json`, the lockfile and `versions.json`. The Home 0.2.9 release tag is
**`0.2.9`**, with no `v`; change all version records together for future releases.
Root `README.md`, `LICENSE` and `manifest.json` must be
on the default branch. An Actions artifact alone is not an installable Release.

The existing tag workflow runs the full audit and checks, then creates a
**draft GitHub Release** with `main.js`, `manifest.json`, `styles.css`,
`OMD-Companion-macOS.zip`, its `SHA256SUMS`, and `build-info.json`. Before
publishing, verify all six exact downloads, hashes, source identity and artifact
attestations. Directory installation uses only the three plugin files; Companion
is a separate optional download and is never installed by the plugin. Verify
preservation of existing `data.json`. Retain installation and native acceptance
records privately, scoped to the tested source; do not repeat accepted, unaffected
native cases for a documentation-only change. Disclose the ad hoc component
signature, unsigned installer and lack of Apple notarization.

Once the matching Release is public, use **… → Check for new releases** if it is
not detected, then **… → Request review** to refresh review when needed. Resolve
the actual feedback before calling the new version verified. The listing is
already public; its publication does not bypass a new version's installation errors.
The source manifest and matching tag/assets must agree. See the
[official submission walkthrough](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin).

## Before submitting the next candidate

Home 0.2.4 introduced the requirement for complete, independently installed local models for optional Whisper Capture and transcript repair; 0.2.5, 0.2.6, 0.2.7, 0.2.8 and 0.2.9 retain it. Its [manual model setup](getting-started-mac.en.md#7-optional-local-transcription-on-apple-silicon) replaces the old first-plugin-capture download route. Run the empty/partial/complete-cache gates in the release checklist. The older 0.2.3 Release predates this guard and must not be relabelled as containing it. Preview the exact new release commit rather than reusing the 0.2.3 scan identity.

## Submission records

The entry is already registered and published. Keep future version records on
that same entry. For each update, record its exact preview, published assets,
directory review and real directory-install result separately. A successful
source preview does not replace release-asset and native installation checks.

Keep detailed acceptance records and raw screenshots in private storage. Public
listing images must use synthetic content and receive an explicit review before
upload. Record these values in the private release review before publishing:

| Evidence | Status to record |
| --- | --- |
| Final source SHA / version | Exact reviewed commit and manifest version |
| Local checks | Run URLs or logs; full audit and production-only audit separately |
| Official preview | Entry/scan URL, scanned SHA, errors/warnings and resolutions |
| Release assets | Six filenames, source identity, SHA-256 hashes and attestations; the three plugin assets install from the directory, Companion is optional and external |
| Listing | Saved descriptions, payment type, categories and screenshot set |
| Public install | Matching published Release, successful directory review, installation result |
