export const FIRST_USE_GUIDE_PATH = "OMD Home/Welcome to OMD Home.md";

const MAC_SETUP_GUIDE = "https://github.com/omd-local/obsidian-omd-home/blob/agent/public-beta-first-install/docs/getting-started-mac.en.md";

// Obsidian displays the filename as an inline title above this note.
export const FIRST_USE_GUIDE_TEXT = `Set up the local OMD converter to save webpages and files as Markdown notes in this vault.

## Before you begin

1. **Check the converter.** [Open OMD settings](obsidian://omd-home-settings) → **Capture and processing** → **Detect OMD** (or **Check again**). If you see **OMD ready**, skip to step 3.

2. **Install OMD if needed.** On macOS, follow the [Mac backend setup](${MAC_SETUP_GUIDE}#install-backend): install Homebrew if needed, then run \`brew install omd-local/omd/omd\` in Terminal. On other desktop systems, follow the [CLI quick start](https://github.com/omd-local/markdown-everything#quick-start). Already installed? Run \`omd --version\` in your terminal to check it. Once it prints a version, return to [OMD settings](obsidian://omd-home-settings) and select **Check again**. Continue when it shows **OMD ready**. If installation reports a Command Line Tools error, follow the Mac guide's troubleshooting before continuing.

3. **Capture a webpage.** Close Settings. Open the command palette (**⌘P** on Mac; **Ctrl+P** on Windows/Linux) and run **OMD Home: Capture URL or file**. Paste \`https://example.com/\` into **URL, share text, or file path**. Turn off **Polish Markdown** and **Review links and tags**, then select **Capture**.

4. **Open your saved note.** Run **OMD Home: Open home** from the command palette, then open the new note in **OMD Inbox**. Check its text and source link. The Markdown file is saved under \`Sources/<source type>/\` in this vault. If capture fails, read **Needs attention** at the top of Home, fix the reported issue, and select **Retry capture**.

## Optional — after your first capture

- **Audio transcription:** Turn recordings into text. Follow [Apple Silicon transcription setup](${MAC_SETUP_GUIDE}#7-optional-local-transcription-on-apple-silicon) to install ffmpeg, Whisper and a model; use the [CLI guide](https://github.com/omd-local/markdown-everything#quick-start) for other systems.
- **Local AI:** Add formatting and answers from your notes. Follow [local AI setup](${MAC_SETUP_GUIDE}#8-optional-local-ai-formatting-and-semantic-search) to install Ollama and a model, then return to **AI answers → Check setup**. [Cloud answers](${MAC_SETUP_GUIDE}#9-optional-cloud-answers) have separate, opt-in setup.
- **Calendar:** Create Markdown events without extra setup. To sync Apple Calendar on macOS 14+, follow [Calendar helper setup](${MAC_SETUP_GUIDE}#11-optional-apple-calendar).

Image text recognition defaults to English; audio transcription detects the spoken language automatically. [Open language settings](obsidian://omd-home-language-settings) to change these defaults.
`;

export function shouldShowFirstUseGuide(stored: unknown): boolean {
  if (!isRecord(stored)) return true;
  if (typeof stored.welcomeGuideShown === "boolean") return !stored.welcomeGuideShown;
  return Object.keys(stored).length === 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
