# Community directory submission preparation

This guide records the public Home **0.2.3** baseline and prepares the next listing and official preview scan. Before using the listing copy, complete [the next-candidate release gates](#before-submitting-the-next-candidate) and replace its version with the newly published release.
The public GitHub Release does not establish approval in the Obsidian Community directory.

The shared OMD **0.3.0b6** backend is available through the public
[beta Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6)
and Homebrew. Its [source revision and asset checksums](first-install-beta.md#engine-release-provenance)
are public build provenance. The public plugin is
[Home **0.2.3**](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.3).
Engine publication does not complete plugin review.

Run **Review branch → Run preview scan** against the exact final release commit, verify the
matching release assets and listing, then complete the official review below.
Keep raw acceptance screenshots, device details and account records in private
release records. Public listing screenshots should use synthetic demonstration data.

## Listing copy ready to paste

| Field | Value |
| --- | --- |
| GitHub repository URL | `https://github.com/omd-local/obsidian-omd-home` |
| Name / identifier | `OMD Home` / `omd-home` |
| Release version | `0.2.3` |
| Minimum Obsidian | `1.11.4` |
| Desktop only | Yes — matches `isDesktopOnly: true` |
| Payment type | **Optional payment** — optional hosted AI services can charge usage fees; core/local features do not require paying OMD Home. |
| Category suggestions | Capture, dashboard, calendar and AI; choose the closest options actually offered by the directory. These are suggestions, not verified category labels. |
| Owner | The responsible individual or an existing Community directory organization. The directory owner need not match the GitHub owner `omd-local`. |

Short description:

> Capture sources as Markdown, review your Inbox, and plan your day in a local-first workspace.

Long description:

> OMD Home brings capture, Inbox review, a calendar and vault questions into one
> Obsidian workspace. Capture supported webpages and local files as Markdown
> through the separately installed OMD engine, then review the resulting notes
> in your vault. Start with Capture; local AI, audio transcription and Apple
> Calendar integration are optional setups.
>
> Your Markdown remains the source of truth. Local AI uses Ollama on your
> computer. Optional hosted answers require provider setup and approval of the
> selected evidence for each question. Source conversion can access the network;
> audio features can create temporary files and a local transcript-repair cache.
> Read the installation and privacy guidance before enabling optional services.
> Desktop only. Distributed under the source-available PolyForm Shield license.

Listing/support links:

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

## Run the official preview and prepare the entry

1. Open [community.obsidian.md](https://community.obsidian.md/) and select
   **Sign in**. Under **Profile → GitHub**, select **Connect** and authorize the
   GitHub account that can verify ownership of the repository.
2. Open **Plugins → New plugin**. Enter the repository URL above, select the
   responsible **Owner**, review the policies and maintenance commitment, then
   select **Submit**. If an entry already exists, claim/manage it instead of
   submitting a duplicate. These account and commitment steps belong to the owner.
3. Open the entry under **Plugins → Your entries**. Select **Review branch**,
   enter the exact final release SHA, and select **Run preview scan**. This
   preview can run before a Release. Save the scan URL and each result under
   **Manifest**, **Releases**, **Source code**, and **Build verification**.
4. Fix errors and assess warnings. Errors prevent installation; warnings do not
   prevent submission. Re-run against the corrected commit. Do not record PASS
   from a local lint run or from another candidate's scan.
5. Select **Edit listing**, apply the copy and payment classification above,
   choose actual categories, add current screenshots, then select **Save**.

The account flow is verified against [Set up and claim](https://docs.obsidian.md/community-directory/set-up-and-claim);
preview, editing and screenshots follow [Manage your plugin or theme](https://docs.obsidian.md/community-directory/manage-entry).

## Prepare the installable Release, then finish review

After the final source is reviewed and merged, align `manifest.json`,
`package.json`, the lockfile and `versions.json`. The Home 0.2.3 release tag is
**`0.2.3`**, with no `v`; change all version records together if another release
uses that version first. Root `README.md`, `LICENSE` and `manifest.json` must be
on the default branch. An Actions artifact alone is not an installable Release.

The existing tag workflow runs the full audit and checks, then creates a
**draft GitHub Release** with `main.js`, `manifest.json`, and `styles.css`.
Before publishing a new Release, verify those exact downloads and hashes, a
clean-vault install and preservation of existing `data.json`. For the public
0.2.3 Release, retain the matching source SHA, asset hashes and installation result
in the private release records.

Once the matching Release is public, use **… → Check for new releases** if it is
not detected, then **… → Request review** to refresh review when needed. Resolve
the actual feedback before claiming directory availability. The directory's
**Publish** action controls the listing; it does not bypass installation errors.
The source manifest and matching tag/assets must agree. See the
[official submission walkthrough](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin).

## Before submitting the next candidate

The next source candidate restricts optional Whisper Capture and transcript repair to complete, independently installed local models. Its [manual model setup](getting-started-mac.en.md#7-optional-local-transcription-on-apple-silicon) replaces the old first-plugin-capture download route. Run the empty/partial/complete-cache gates in the release checklist and publish a new plugin version; the public 0.2.3 Release predates this guard and must not be relabelled as containing it. Preview the exact new release commit rather than reusing the 0.2.3 scan identity.

## Submission records

Still required from a signed-in owner: connect GitHub, choose/claim the owner,
accept the policies and maintenance commitment, submit/manage the entry, run the
official preview, save the listing/screenshots, and eventually publish the
directory listing after review. No official scan result or directory availability
is claimed here. Subsequent releases update the existing entry;
do not create a fresh submission for each version.

Keep detailed acceptance records and raw screenshots in private storage. Public
listing images must use synthetic content and receive an explicit review before
upload. Record these values in the private release review before publishing:

| Evidence | Status to record |
| --- | --- |
| Final source SHA / version | Exact reviewed commit and manifest version |
| Local checks | Run URLs or logs; full audit and production-only audit separately |
| Official preview | Entry/scan URL, scanned SHA, errors/warnings and resolutions |
| Plugin assets | Three filenames, SHA-256 hashes and verified clean-vault result |
| Listing | Saved descriptions, payment type, categories and screenshot set |
| Public install | Matching published Release, successful directory review, installation result |
