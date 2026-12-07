# Testing with synthetic content

Use a disposable vault and the documented OMD CLI 0.3.0b6 backend. Keep raw
screenshots, device details, personal notes and execution results in private
storage. Do not include API keys, cookies or real vault content in public reports.

## Install a candidate

1. Follow the [candidate download guide](first-install-beta.md) and verify every
   entry in `SHA256SUMS`. Install only `main.js`, `manifest.json` and `styles.css`
   in the disposable vault's `.obsidian/plugins/omd-home/` directory.
2. Enable **OMD Home**. Follow [the Mac setup guide](getting-started-mac.en.md)
   to connect OMD and complete a first Capture. Optional features can stay off.
3. Capture `https://example.com/` or
   `docs/manual-test-fixtures/capture/small-local-file.html`. Open the resulting
   note from **OMD Inbox** and check the source and readable Markdown.
4. Submit a missing copy of the fixture path. Check the actionable error, use
   **Retry capture**, and correct the request. Cancel a slow fixture capture and confirm
   it does not create a successful note.
5. Review a [synthetic note fixture](manual-test-fixtures/README.md). Confirm
   review and optional formatting do not change the note before explicit approval.
6. Reopen Home and restart Obsidian. Check saved settings, notes, light/dark
   themes, narrow panes and keyboard navigation.

## Optional feature checks

- [Local AI and hosted-provider setup](getting-started-mac.en.md#9-optional-cloud-answers):
  use synthetic evidence and approve each hosted request only after inspecting its preview.
- [Retrieval fixtures](benchmark-vault/README.md): use the supplied original
  notes to check citations, distractor exclusion and abstention.
- [Capture fixtures](manual-test-fixtures/README.md): use the generated OCR and
  speech inputs when their optional tools are installed.

For the full release conditions, use the [release checklist](release-checklist.md).
Automated checks run with `npm run typecheck`, `npm run lint`, `npm test` and
`npm run build`. Automated test source and explicitly synthetic fixtures are public;
manual execution records and unreviewed screenshots stay outside this repository.
