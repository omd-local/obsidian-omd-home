# Testing OMD Home

Use a disposable vault and synthetic inputs. Keep personal notes, account data, device details, screenshots and individual acceptance records in private storage. Public issues and pull requests should contain a minimal redacted reproduction and a concise result.

## Test a directory installation

1. Create an empty disposable vault. Do not copy plugin files or personal settings into it.
2. Follow the [Mac installation guide](getting-started-mac.en.md#install-plugin): **Settings > Community plugins > Browse**, search for **OMD Home**, then select **Install** and **Enable**.
3. Confirm the installed version in **Settings > Community plugins** matches the directory's current release. Follow the welcome note to connect OMD **0.3.0b6**, capture `https://example.com/` with optional AI off, and open the saved note in **OMD Inbox**.
4. After a release update, repeat this check with the actual directory download. A branch preview or a manually copied candidate does not verify that installation route.

## Install a candidate

1. Follow the [candidate installation guide](first-install-beta.md) to download a matching GitHub Actions package.
2. Check `build-info.json`, then run `shasum -a 256 -c SHA256SUMS` in the extracted folder.
3. Copy the `omd-home` folder into the test vault's `.obsidian/plugins/` folder and enable **OMD Home**. Preserve `data.json` when updating an existing test installation.
4. Follow the welcome note to connect the separately installed OMD 0.3.0b6 engine and capture `https://example.com/` with optional AI off. Open the saved note in **OMD Inbox**.

## Exercise common workflows

- Edit and close the welcome note, then reload the plugin. Confirm the edit is retained and the note does not reopen automatically. Use **Open setup guide** to open the current instructions.
- Submit empty text or two URLs. Confirm a clear validation message and a preserved draft.
- Submit a nonexistent file path. Confirm a useful failure and **Retry capture** restoring the original input.
- Cancel a slow capture. Confirm **Capture cancelled**, with no new successful capture or retry card.
- Drag a synthetic file from Finder into Capture and the Omnibox. Test spaces and non-English filenames.
- Use a synthetic Cookie file to check path selection, multiple-file rejection, saving and **Clear**. Never include real browser cookies in a report.
- Check both themes, narrow and wide windows, keyboard navigation, copy feedback and plugin reload.

[Fixture inputs](manual-test-fixtures/README.md) and the [synthetic benchmark vault](benchmark-vault/README.md) contain disposable examples. See the [installation guide](getting-started-mac.en.md) for missing-engine or Command Line Tools recovery. Optional model and API setup requires separate consent and installation.

<a id="optional-transcription-model-boundary-next-candidate"></a>

## Optional transcription model boundary (0.2.4 and later)

Use a disposable user/profile or a temporary Hugging Face cache; do not remove your working model cache. With no model in that isolated cache, run audio Capture and a transcript-range repair. Each must stop with manual setup guidance, leave existing notes unchanged, and make no model-download request. A partial snapshot, including a missing tokenizer for faster-whisper, must also fail closed.

Install the exact selected model independently in Terminal following [optional transcription setup](getting-started-mac.en.md#7-optional-local-transcription-on-apple-silicon). Check it offline, then retry in the same environment: audio Capture should create an Inbox transcript; a range repair should remain a preview until Apply. Confirm ordinary webpage Capture, cancellation and approved cloud answers still work. Version 0.2.3 predates this guard; record the exact tested source SHA and repeat these checks on the published plugin assets.

## Check source changes

From a clean source checkout with Node.js installed:

```sh
npm ci
npm run check
```

CI runs the same source checks and audits dependencies. Release packages explicitly include the three standard plugin files; candidate packages add a public testing guide, build identity and checksums. A manually requested main candidate also provides a [signed checksum manifest](first-install-beta.md#verify-a-signed-main-candidate) in the separate provenance artifact from the same run. Raw screenshots and individual acceptance records must not be committed, attached to public PRs or copied into these packages.
