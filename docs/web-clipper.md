# Use Obsidian Web Clipper with OMD Home

[简体中文](web-clipper.zh-CN.md) · [OMD Home](../README.md)

Save an article and its highlights with the official browser extension, then
review the saved Markdown in OMD Inbox. Saving a clip or opening its review does
not make OMD Home fetch the URL again or run AI.

## Set up once

1. **Install [Obsidian Web Clipper](https://obsidian.md/clipper)** in your browser.
   Enable OMD Home in the Obsidian desktop vault where you want to save clips.
   The extension runs in your browser; OMD Home runs in Obsidian. You do not need
   the OMD engine or an AI model to save clips and open their review pane.
2. **Download the [OMD Home template](web-clipper/omd-home.json).** On GitHub, open
   that file and select **Download raw file**. Keep the downloaded `.json` file;
   do not save the GitHub page as HTML.
3. **Import the template in Web Clipper.** Open the extension, select its
   **Settings** cog, select a template in the sidebar, then select **Import** and
   choose the downloaded JSON. Confirm **OMD Home — article and highlights**
   appears in the template list. Under **General → Vaults**, enter the exact
   name of your target Obsidian vault in **Press enter to add a vault**, then
   press **Enter**. This makes it available in the extension's Vault selector.
   See the [official template instructions](https://obsidian.md/help/web-clipper/templates).
4. **Keep the full article when highlighting.** In Web Clipper settings, open
   **Highlighter → Clip behavior** and select **Do nothing**. The template saves
   highlight text separately. **Highlight the page content** also keeps the full
   article but adds inline highlight marks; **Replace the page content** saves
   highlights instead of the article. This setting affects other templates too.

The template has no URL-match rules. Keep your usual fallback template first in
Web Clipper's template list: the first template can be selected for unmatched
pages. Choose the OMD template when you want a clip to enter OMD Inbox. It
contains no Interpreter prompts; leave **Enable Interpreter** off for this first
check.

## Save and review your first clip

1. **Open a readable article in your browser.** Clear any active text selection
   by clicking outside the text. A selection can replace the article content.
   Optionally use Web Clipper's **Highlighter** to mark a passage.
2. **Open Web Clipper and choose `OMD Home — article and highlights`.** In the
   footer, choose the same **Vault** you opened in Obsidian and check **Folder**
   is `Sources/Web/Clippings`. You can change that folder; the Inbox property
   works elsewhere too.
3. **Inspect the content before saving.** Confirm it contains the extracted
   article, including text outside your highlight, and a separate **Highlights**
   section when highlights exist. If only a selection or highlights appear,
   clear the selection, check **Clip behavior**, then reopen the extension.
   This saves extracted content, not a complete HTML snapshot of the website.
4. **Select `Add to Obsidian`.** In Obsidian, open **OMD Home: Open home** from
   the Command palette. Find the note in **OMD Inbox** and open it. The file is
   under `Sources/Web/Clippings/` unless you changed the folder.
5. **Select `Review` in Inbox**, or right-click the Markdown note and select
   **Review in OMD Home**. The review pane opens without generating suggestions.
   You can read the note and keep it in Inbox. **Done reviewing** marks it
   Reviewed; if prompted, confirm **Mark reviewed anyway**. This does not rewrite
   the article or highlights. Optional
   **Generate suggestions** requires the [separate local AI setup](getting-started-mac.en.md#8-optional-local-ai-formatting-and-semantic-search);
   suggestions are written only when you choose **Apply suggestions**.

**Success check:** the saved note contains your source URL, article and
highlights; it appears in Inbox; opening Review creates no Capture task or AI
request. Do not submit its source again through **Capture URL or file** to
complete this handoff.

## Shared metadata, preserved content

The template uses the same small intake contract as OMD's URL captures:

| Property | Meaning |
|---|---|
| `source_url` | Original page URL, supplied by Web Clipper's `{{url}}` variable |
| `captured_at` | Capture time with timezone, supplied by `{{date}}` |
| `capture_method: web_clipper` | The browser extension supplied this content |
| `omd_home_status: inbox` | Include the note in OMD Inbox, regardless of its folder |

These properties align the two entry points without changing engine-generated
body layouts, sidecars or old notes. A `source_url` alone does not put a note in
Inbox. Existing Clipper templates may keep their own properties and content;
add `omd_home_status` with text value `inbox` if you want that same handoff.
See the [official variables reference](https://obsidian.md/help/web-clipper/variables).

The **Highlights** section keeps the captured passage text. This template does
not export browser highlight annotations or their timestamps.

## Limits and recovery

- **Reddit:** open the post and load or expand the comments you want before
  clipping. Check the preview for both the post and wanted comments. Do not
  assume collapsed, unloaded or inaccessible comments were captured. If the
  article extraction is incomplete, intentionally clip a selection or highlights
  as a partial note and inspect the result. Browser clipping is a different route
  from OMD's URL Capture; neither guarantees all comments or bypasses access
  restrictions.
- **Images and network access:** Web Clipper normally keeps remote image links.
  Loading the page or viewing those images can use the network even though OMD
  does not fetch the source URL again. To keep supported attachments locally,
  open the saved note and run **Download attachments for current file** from
  Obsidian's Command palette. Verify the attachments before relying on an offline
  copy. See [Clip web pages](https://obsidian.md/help/web-clipper/capture).
- **Repeated clips:** the date/time in the note name reduces name collisions,
  but OMD Home does not deduplicate by URL. Before saving, check that the name is
  unused in the destination folder, especially for two clips within one second.
  Choose a different name if needed; do not rely on same-name handling to keep
  independent copies.
- **Missing from Inbox:** check that you saved to the right vault and that the
  note's Properties contain `omd_home_status` with text value `inbox`. A value of
  `reviewed` deliberately hides it from Inbox.
- **Mobile:** supported mobile browsers can clip into Obsidian. Sync the saved
  Markdown through your existing vault-sync method, then review it in OMD Home
  on desktop. This does not make OMD Home a mobile plugin.

## Verify in a disposable vault

Use a synthetic article with at least two paragraphs and one highlight. Check
the article text outside the highlight survives, the separate Highlights section
is present, the source URL and capture time are correct, and the note enters
Inbox. Open Review and confirm no Capture task or AI request starts. Choose
**Done reviewing** and confirm the note leaves Inbox while the article and
highlights remain unchanged. Test a repeat clip with a different note name.
Keep personal screenshots and detailed acceptance records private.
