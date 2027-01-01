**English** · [简体中文](README.zh-CN.md)

<img src="docs/assets/omd-home-icon.png" alt="OMD Home icon" width="48" align="right">

# OMD Home

**Turn what you save into what you know.**

Save articles, PDFs and other sources as Markdown in your own vault. Review them at your own pace, connect them with your ideas, and return to the original when you need it.

**Local-first · AI optional · Source traceability · Human review**

[**Get OMD Home**](https://community.obsidian.md/plugins/omd-home) · [Install on Mac](https://omd-docs.shionshine.workers.dev/install/) · [See it in action (2 min)](https://www.youtube.com/watch?v=My4fUUdLzPg)

OMD Home 0.2.9 · Obsidian desktop 1.11.4+ · Capture uses the separately installed [OMD Engine](https://github.com/omd-local/markdown-everything). Basic capture and review need no AI account.

### A source you can return to

From a real capture of [USGS Gold, 2026](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-gold.pdf).

| Original PDF | Saved Markdown |
|---|---|
| In 2025, domestic gold mine production was estimated to be 160 tons… | In 2025, domestic gold mine production was estimated to be 160 tons… |
| Gold, Mineral Commodity Summaries 2026 | `usgs-gold-2026.md` · `source_type: pdf` · `omd_home_status: inbox` |

<sub>Selected real capture excerpt, Home 0.2.9 + Engine 0.3.0b7, 2027-01-01. The full note records the local source path. Review the extracted formatting before quoting it.</sub>

<a href="docs/assets/omd-home-preview.png"><img src="docs/assets/omd-home-preview.png" alt="OMD Home in Obsidian with upcoming events, capture controls and Markdown notes awaiting review in Inbox" width="960"></a>

<sub>Edited Home overview with illustrative demo content. Private titles have been replaced.</sub>

<a id="about"></a>

## Why OMD exists

A week after saving an article, you may remember the idea but forget where it came from. OMD gives your sources a place to wait, so you can review them when you're ready and come back to the original when it matters.

Your notes live in your Obsidian vault as ordinary Markdown. You decide when a source is ready, which links and tags to add, and whether to use AI. OMD Home is the space where you work with your notes. OMD Engine handles the conversion.

<a id="from-a-web-page-to-a-markdown-note"></a>
<a id="from-capture-to-inbox"></a>

## From a source to your own notes

[Watch the short demos with playback controls](https://omd-docs.shionshine.workers.dev/#workflow).

### Save a source

Open **Capture** on Home and paste a public URL or drop in a local file. OMD Engine converts the source to Markdown and keeps its URL or local path. Your note appears in OMD Inbox, ready to read.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/capture.png">
  <img src="docs/assets/brand-demos/capture.webp" alt="Save a source in Capture and locate the resulting Markdown note in OMD Inbox" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · Actual capture of the public USGS Gold PDF into Inbox.</sub>

### Review your Inbox

Open a note with **Review**. Read the material and decide what to keep. With local AI configured, **Generate suggestions** proposes links and tags for your approval. Choose **Apply suggestions** when you want to write the selected changes, then **Done reviewing** when you have finished.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/review.png">
  <img src="docs/assets/brand-demos/review.webp" alt="Read and review a note in OMD Inbox, with optional suggestions and a review decision" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · Local qwen3:4b-instruct. Waiting time shortened. One selected tag was applied; Done reviewing changed the status. The panel warns that suggestions may be incomplete.</sub>

### Return to the original

Find the reviewed note in **Recent notes**. Open its **Source** link or recorded file path when you need to check a claim. Inbox is a review view. The Markdown note stays in its saved location.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/revisit.png">
  <img src="docs/assets/brand-demos/revisit.webp" alt="Find the reviewed note again and use its source information to return to the original" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · Recent notes → reviewed note → Source link opens the original Chicago Fed article in Obsidian Web viewer. The extracted filename remains `464`, and navigation and missing-image text require review.</sub>

[Follow the step-by-step tutorial](https://omd-docs.shionshine.workers.dev/#web-guide) · [Capture and review reference](docs/home-reference.md#bring-sources-in-decide-what-changes)

<a id="core-workflows"></a>
<a id="one-doorway-four-rooms"></a>
<a id="four-rooms-one-source-of-truth"></a>
<a id="bring-sources-in-decide-what-changes"></a>
<a id="improve-a-note-without-losing-the-source"></a>
<a id="ask-the-vault-see-the-evidence"></a>

## Explore more when you need it

### Ask your vault. Check its sources.

Type `@` in the omnibox to ask a question about your notes. The read-only answer panel includes references to the retrieved notes and the retrieval mode. Open the cited notes and check their original sources before using the answer.

Local AI can run through Ollama on your computer. You can also choose a hosted provider, preview its question and selected evidence, and approve that individual request.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/ask.png">
  <img src="docs/assets/brand-demos/ask.webp" alt="Ask the vault and inspect cited notes in the answer panel" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · Local qwen3:4b-instruct, keyword search. For this question, one retrieved USGS note supports 160 tons. Open the cited note to verify.</sub>

[See Ask test examples and their limits](https://omd-docs.shionshine.workers.dev/ask-tests/#example) · [Model, retrieval and hosted-provider setup](docs/home-reference.md#local-ai-and-cloud-answers)

### Make your notes easier to revisit

Use Home to see your Inbox, recent and pinned notes, tags and upcoming events. The Omnibox also brings together vault search, quick notes, commands, Capture and recording. When you need help with a note's structure, use the optional local formatting or transcript repair tools and review the proposed changes.

<a id="calendar-sync-with-no-silent-winner"></a>

### Plan your research time

Create Markdown events in your vault. On macOS, optionally connect selected Apple Calendar calendars through the Calendar component. When both linked copies have changed, OMD Home asks which version to keep.

[Explore Home, Omnibox and Calendar](docs/home-reference.md#core-workflows) · [Apple Calendar setup](docs/home-reference.md#apple-calendar-setup)

## Install

### 1. Install the Obsidian plugin

In Obsidian desktop, open **Settings > Community plugins > Browse** and search for **OMD Home**. Choose the entry for `omd-local/obsidian-omd-home`, then **Install** and **Enable**. Open the command palette and run **OMD Home: Open home**.

If it is unavailable in the directory, [install the published 0.2.9 release manually](docs/home-reference.md#from-a-github-release). The public installation routes need no GitHub account, Git or Node.js.

<a id="2-install-the-local-omd-backend-for-capture"></a>
<a id="2-install-companion-once-if-needed"></a>

### 2. Connect OMD Engine when you want Capture

On Mac, follow [OMD Companion](docs/companion-install.md). Install **Capture + Calendar** for capture, or **Calendar only** for Apple Calendar integration. An existing compatible engine can be reused.

Companion is a separate download. The installer is unsigned, the Calendar component is ad hoc signed, and neither is Apple notarized. Follow the guide's download verification, setup and recovery instructions; the Capture route may need Homebrew and Command Line Tools.

See the [Mac guide](docs/getting-started-mac.en.md#install-backend) or [Engine CLI guide](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md) for other installation routes.

Back in **Settings > OMD Home > Capture and processing**, choose **Detect OMD** or **Check again**. Continue when the backend reports ready. The [current Engine guide](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md) recommends Home 0.2.9 + [Engine 0.3.0b7 beta](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b7). Companion reuses a compatible existing engine; follow the CLI guide if you need to upgrade it. Check the actual executable and its capability contract.

### 3. Save your first Markdown note

Open **Capture URL or file** and paste `https://example.com/`, or choose a small local HTML or PDF file. Leave **Polish Markdown** and **Review links and tags** off for your first test. Watch **Current task**, then open the saved Markdown note from **OMD Inbox** and check its content and source.

**Success check:** You can open the note, finish reviewing it and revisit its source. If suggestions have not been applied, confirm **Mark reviewed anyway** when prompted.

[Full Mac walkthrough](docs/getting-started-mac.en.md) · [Other platforms, manual installation, BRAT and CI candidates](docs/home-reference.md#install)

<a id="from-a-github-release"></a>
<a id="install-a-specific-github-release"></a>
<a id="install-with-brat"></a>
<a id="test-an-unreleased-ci-candidate"></a>
<a id="source-menu"></a>
<a id="ocr-and-audio-transcription"></a>
<a id="local-ai-and-cloud-answers"></a>
<a id="ollama-cloud"></a>
<a id="apple-calendar-setup"></a>
<a id="douyin-and-xiaohongshu--rednote-access"></a>

## Choose your setup

Start with the features you need and configure the others later.

| I want to… | What I need |
|---|---|
| Organize and find notes, use Markdown events | Obsidian desktop |
| Capture webpages, PDFs and other supported files | A compatible OMD Engine |
| Recognize text in images or transcribe audio | Tesseract or local Whisper and ffmpeg, with the required language packs or models |
| Get local link and tag suggestions or ask my vault | Compatible local OMD and Ollama; an embedding model for optional semantic retrieval |
| Use hosted answers | An explicitly configured provider, separate account and applicable fees, and per-request approval |
| Sync selected Apple calendars | macOS 14+, the local Calendar component and Calendar permission |

[Formats and optional tools](https://omd-docs.shionshine.workers.dev/media-to-markdown/) · [Complete setup reference](docs/home-reference.md#choose-your-setup) · [Web Clipper guide](docs/web-clipper.md) · [Social capture access and cookie handling](docs/social-capture-cookies.md)

<a id="platform-support"></a>

**Platform support:** OMD Home is desktop-only on Obsidian 1.11.4 or later. Apple Calendar integration is macOS-only. Windows and Linux use compatible tools for Capture and AI, and keep Markdown calendar features. Home accepts one source per Capture; folder and list batch conversion uses the Engine CLI.

## Privacy and failure boundaries

**Your notes stay in your vault.** OMD Home has no telemetry, ads, account creation or payment flow. Basic local conversion and manual review require no AI account. URL capture contacts its source and required related resources; public capture respects access controls.

**AI when you choose.** Local Ollama use and retrieval stay on your computer. Hosted-answer providers receive the approved question and bounded evidence for that request after you review the disclosure. Provider setup can contact the selected service. OMD Home does not silently switch providers or models.

**Review before writing.** Link and tag proposals require **Apply suggestions**, and **Done reviewing** is your review decision. Conversion, OCR, transcription and AI can make mistakes. Source links and paths help you check the original.

The [full privacy and failure boundaries](docs/home-reference.md#privacy-and-failure-boundaries) explain executable discovery, provider credentials, temporary and cached files, social cookies, Calendar permissions and local AI endpoints. See also the [privacy FAQ](https://omd-docs.shionshine.workers.dev/privacy/) for the product and website data flows.

<a id="capture-a-reddit-post"></a>
<a id="if-all-automatic-sources-fail"></a>
<a id="connect-omd"></a>
<a id="commands-and-status"></a>

## Troubleshooting

| Where I got stuck | What to do |
|---|---|
| Capture says OMD is missing | Check **Capture and processing**, then [Connect OMD](docs/home-reference.md#connect-omd). |
| Capture or extraction failed | Open **Needs attention** to see the source-specific reason and recovery action. Check [Reddit manual recovery](docs/home-reference.md#capture-a-reddit-post) and [social capture access](docs/social-capture-cookies.md) for those routes. |
| I cannot find a reviewed note | Open **Recent notes** or search your vault. Check its original saved path and Source. |
| My model, OCR, audio or Calendar setup needs help | Use the [complete troubleshooting reference](docs/home-reference.md#troubleshooting). |

[Report a bug or request a feature](https://github.com/omd-local/obsidian-omd-home/issues). For a capture issue, include the URL (when relevant and safe to share), whether capture fails completely or extracts incorrect content, and which fields are affected. Include plugin/backend versions and relevant check output. Remove private paths and credentials; use the [security policy](SECURITY.md) for private vulnerability reports.

<a id="release-and-contributor-guides"></a>

## Guides and support

Could you get back to the original source after reviewing your note? [Reader feedback / 读者反馈表](https://docs.google.com/forms/d/e/1FAIpQLSdmmRMsJxRPKWXUISKV53UcUBNYgN2HhYJMgr7zqQE3Vofw9g/viewform) is a place to tell us where you succeeded or got stuck.

- [Official field guide (English)](https://omd-docs.shionshine.workers.dev/) · [官方使用指南（简体中文）](https://omd-docs.shionshine.workers.dev/zh/)
- [Detailed feature and setup reference](docs/home-reference.md) · [详细参考（简体中文）](docs/home-reference.zh-CN.md)
- [Mac guide (English)](docs/getting-started-mac.en.md) / [简体中文](docs/getting-started-mac.md) · [Web Clipper](docs/web-clipper.md) · [Product changes](docs/update-log.md) · [Latest release](https://github.com/omd-local/obsidian-omd-home/releases/latest)

<a id="development-and-release"></a>
<a id="from-source"></a>
<a id="checks-and-contract-fixtures"></a>
<a id="release-packaging-and-acceptance"></a>

### Development and release

[![CI](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml/badge.svg)](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/omd-local/obsidian-omd-home?style=flat-square&label=release)](https://github.com/omd-local/obsidian-omd-home/releases/latest)

[Contributing](CONTRIBUTING.md) · [Testing](docs/testing.md) · [Build and release reference](docs/home-reference.md#development-and-release) · [Release checklist](docs/release-checklist.md) · [Community directory submission](docs/community-directory-submission.md)

## Author

[shion92](https://github.com/shion92) built OMD Home with AI assistance and maintains it with OMD Local contributors. The project focuses on bringing source capture and note review into your own Markdown vault, with optional tools you choose to enable.

[Follow the developer on LinkedIn](https://www.linkedin.com/in/jacquelin-r-915655123/)

## Support development

If OMD Home helps your workflow, sharing feedback, reporting bugs or [starring the project](https://github.com/omd-local/obsidian-omd-home) helps improve it.

[Sponsor on GitHub Sponsors](https://github.com/sponsors/shion92). Sponsorship is optional and helps fund maintenance, compatibility fixes and setup guides. Everyone gets the same features under the same license; optional hosted AI services may charge their own fees.

## License

[![License: PolyForm Shield](https://img.shields.io/badge/License-PolyForm%20Shield-202124?style=flat-square)](LICENSE)

OMD Home is source-available under the [PolyForm Shield License 1.0.0](LICENSE). Company-wide internal use is permitted. You may not use OMD Home to provide or market a product or service that competes with OMD Home or the OMD product family without a separate license from the copyright holders.

The licence text controls if this summary and the licence differ. Third-party components remain under their own licences; see [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).
