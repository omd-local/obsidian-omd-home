import { publicGuideUrl } from "./public-guides.ts";

export const FIRST_USE_GUIDE_PATH = "OMD Home/Welcome to OMD Home.md";

const MAC_SETUP_GUIDE = publicGuideUrl("getting-started-mac.en.md");

// Obsidian displays the filename as an inline title above this note.
export const FIRST_USE_GUIDE_TEXT = `## Before you begin

Set up the local OMD converter, then save your first webpage as a Markdown note in this vault. AI is optional.

1. **Check OMD.** [Open OMD settings](obsidian://omd-home-settings) → **Capture and processing** → **Detect OMD** (or **Check again**). Already installed? Use this check too. When it shows **OMD ready**, skip to step 3.

2. **Install OMD if missing.** On macOS, close Settings and run **OMD Home: Open home** (**⌘P**), then choose **Needs attention → Download OMD engine**.
   - The window checks your existing engine first. If ready, select **Capture URL or file**; no installation is needed. Otherwise choose **Install OMD Companion**, follow its guide, and select **Capture + Calendar** in the installer. When the external installer finishes, return here → **Check OMD connection**. New Capture installations may need [Homebrew prerequisites](${MAC_SETUP_GUIDE}#install-backend); the full Xcode app is not required.
   - On **Windows/Linux**, follow the [manual CLI installation](https://github.com/omd-local/markdown-everything#manual-install), then return to [OMD settings](obsidian://omd-home-settings) → **Check again**.
   - Already installed on Mac? Use the [connection checks](${MAC_SETUP_GUIDE}#4b-connect-from-obsidian), including \`omd --version\`.

3. **Capture a webpage.** Select **Capture URL or file** in the ready installation window. If you skipped installation, close Settings and run **OMD Home: Capture URL or file** from the command palette (**⌘P** on Mac; **Ctrl+P** on Windows/Linux). Paste \`https://example.com/\` into **URL, share text, or file path**. Turn off **Polish Markdown** and **Review links and tags**, then select **Capture**. Wait for processing to finish.

4. **Open your saved note.** Run **OMD Home: Open home**, then open the new note in **OMD Inbox**. Check its text and source link: your first Capture is complete. The Markdown file is under \`Sources/<source type>/\`; OMD creates that folder for you. If capture fails, read **Needs attention** on Home, fix the reported issue, and select **Retry capture**.

## Optional — after your first capture

- **Audio transcription:** Turn recordings into text. Follow [Apple Silicon transcription setup](${MAC_SETUP_GUIDE}#7-optional-local-transcription-on-apple-silicon) to install ffmpeg, Whisper and its model separately in Terminal before audio Capture. That setup requires an Apple M series Mac. If the model is missing, complete that setup, then retry your capture.
- **AI:** Add local formatting, semantic search and answers. Follow [local AI setup](${MAC_SETUP_GUIDE}#8-optional-local-ai-formatting-and-semantic-search) to install Ollama and a model, then return to **AI answers → Check setup**. [Cloud answers](${MAC_SETUP_GUIDE}#9-optional-cloud-answers) use separate accounts and per-question approval.
- **Calendar:** Markdown events work now. For Apple Calendar on macOS 14+, follow [Companion Calendar setup](${MAC_SETUP_GUIDE}#11-optional-apple-calendar) and choose **Calendar only** to install without Capture dependencies. Return to **Settings → OMD Home → Calendar**. If the component is already found, skip installation; choose **Connect Apple Calendar** when shown and select calendars after granting access.

Image text recognition defaults to English; audio transcription detects the spoken language automatically. [Open language settings](obsidian://omd-home-language-settings) to change these defaults.

To read the latest instructions later, run **OMD Home: Open setup guide** from the command palette. Your edited welcome note stays unchanged.
`;

export function shouldShowFirstUseGuide(stored: unknown): boolean {
  if (!isRecord(stored)) return true;
  if (typeof stored.welcomeGuideShown === "boolean") return !stored.welcomeGuideShown;
  return Object.keys(stored).length === 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
