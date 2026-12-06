**[English](social-capture-cookies.md) | [简体中文](social-capture-cookies.zh-CN.md)**

# Set up Douyin and Xiaohongshu / Rednote cookies

Use a local cookie file when a public post needs your signed-in browser session. You will export one website's cookies, add the file to OMD Home, and try a capture. Basic webpage capture does not require this setup.

**Already have a Netscape `cookies.txt` file?** Go straight to [Add the file in Obsidian](#add-the-file-in-obsidian).

## 1. Choose an export method

| Method | Best for | What to expect |
|---|---|---|
| [Chrome extension](#chrome-extension-recommended) | Chrome users, including existing cookie-extension users | Export the current website as Netscape `cookies.txt`; recommended starting point. |
| [Firefox extension](#firefox-extension) | People already using Firefox | Export **Current Site**, or **Current Container and Site** for a container tab. |
| [Terminal without an extension](#terminal-without-an-extension-advanced) | Experienced users who already use yt-dlp | Exports all cookies from the selected browser profile. Use a dedicated profile for one platform. |

**What is native?** Finder drag-and-drop and copying a file path are native ways to load an existing file. Chrome's built-in [Cookie panel](https://developer.chrome.com/docs/devtools/application/cookies) lets you inspect cookies, but is not a Netscape exporter. A DevTools HAR download, JSON export, screenshot, or copied `Cookie:` header cannot be loaded as this file. OMD Home does not import your browser session automatically.

### Chrome extension (recommended)

1. **Install [Get cookies.txt LOCALLY](https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc)** from the Chrome Web Store. Check the name and developer **kairi003**. If you already use another exporter, it must support **Netscape / cookies.txt** and the **current website**; JSON alone will not work.
2. **Open the target website in Chrome**: [Douyin](https://www.douyin.com/) or [Xiaohongshu](https://www.xiaohongshu.com/). Sign in with your own account if needed, then open the public post you want to capture. Start from the full website, rather than the short-link redirect page.
3. **Open the extension** from Chrome's extensions menu. Set **Export Format:** to **Netscape**, then choose **Export As** (or **Export**, followed by renaming the downloaded file). Use the current-site export, **not Export All Cookies**.
4. **Save a separate file for each platform**, such as `douyin-cookies.txt` and `xiaohongshu-cookies.txt`, in a private local folder outside your Obsidian vault and Git repositories. Keep the `.txt` file; do not paste its contents into a note. Then [add it in Obsidian](#add-the-file-in-obsidian).

The extension is a separate third-party tool with access to cookies. Review its permissions and privacy information before installing. OMD does not install or audit it. The [upstream interface](https://github.com/kairi003/Get-cookies.txt-LOCALLY/blob/master/src/popup.html) documents the export controls.

### Firefox extension

1. **Install [cookies.txt](https://addons.mozilla.org/en-US/firefox/addon/cookies-txt/)** from Mozilla Add-ons, reviewing its permissions.
2. **Open and sign in to the target website** in Firefox, then open the full public post.
3. **Open the extension**, choose **Current Site**, then **Download**. For Firefox Containers, use **Current Container and Site**. Avoid **ALL**.
4. **Rename and save the file** as `douyin-cookies.txt` or `xiaohongshu-cookies.txt` outside your vault and repositories, then [add it in Obsidian](#add-the-file-in-obsidian).

See the exporter's [current UI labels](https://github.com/hrdl-github/cookies-txt/blob/main/_locales/en/messages.json) if your installed version differs.

### Terminal without an extension (advanced)

This route uses a separate CLI, rather than a built-in browser export. yt-dlp's [official cookie instructions](https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp) combine `--cookies-from-browser` and `--cookies`. **The saved file contains every website's cookies in the selected browser profile, even if you supply one post URL.**

1. **Create a dedicated browser profile** for one platform using [Chrome's profile guide](https://support.google.com/chrome/answer/2364824?hl=en). Do not enable browser sync or use your everyday profile. Sign in only to Douyin or only to Xiaohongshu in that profile.
2. **Check `yt-dlp --version` in Terminal**. If it is unavailable, use the [official installation guide](https://github.com/yt-dlp/yt-dlp#installation), or use an extension above to avoid another CLI setup.
3. **Follow the official cookie export instructions**, explicitly naming that dedicated profile and a separate output file outside the vault. To identify Chrome's profile directory, open `chrome://version` in that profile and read **Profile Path**; its last folder is the profile argument, such as `Profile 1`. Do not paste that path or cookie contents into an issue report.
4. **Confirm the output file exists**, then [add it in Obsidian](#add-the-file-in-obsidian). macOS may ask for Keychain access while yt-dlp decrypts Chrome cookies. If decryption fails, use the current-site extension route; do not disable system protections.

This method is optional. Adding a post URL does not make a normal profile's export site-specific.

<a id="add-the-file-in-obsidian"></a>

## 2. Add the file in Obsidian

1. **Open Settings → OMD Home → Capture and processing → Social capture access.** Expand **Social capture access** if collapsed. Alternatively, open **Capture URL or file** and expand **Site access**.
2. **Drag the actual file from Finder** onto its matching row: **Douyin cookies** or **Xiaohongshu / Rednote cookies**. Drop one file on the row, not into the main source field. Use a separate file for each platform; either row may be left empty if you do not use that site.
3. **Or paste its absolute local path** into that row. On macOS, select the file in Finder, hold **Option** while opening its context menu, then select **Copy … as Pathname**. Remove any outer quotation marks before pasting, on any operating system. See [Apple's file-path instructions](https://support.apple.com/en-gw/guide/mac-help/mchlp1774/mac). On Windows, use **Copy as path** and remove any outer quotes. A path should name a file, not a folder or a web URL.
4. **Keep the file at that location.** Settings save the path when you change it. **Site access** saves its draft once the access check passes and capture starts; closing or cancelling the dialog does not save the draft. **Clear** in Settings removes the saved path immediately; **Clear** in Site access applies when you submit Capture. Neither action deletes the file or signs you out of the website.

Only the path is stored in plugin settings. Cookie contents stay with local OMD for matching approved source-platform HTTPS requests; they are not sent to AI providers. The plugin does not copy the file into your vault. Moving or deleting the original file breaks the saved path.

## 3. Verify with a first capture

1. **Open Home → Capture URL or file** and paste a public post URL, or its share message containing exactly one HTTP(S) URL, that opens in your own signed-in browser.
2. **Expand Site access** and check that the matching platform row shows your file's path. Leave optional AI features off for this first check.
3. **Select Capture.** OMD checks the matching file before starting. If setup passes, the dialog closes and capture starts; find the resulting Markdown note under **Home → Inbox**. A Xiaohongshu short link may say access will be checked again after redirect; this is a provisional check, not completed capture.

The readiness check validates file access, format and relevant cookies. It cannot guarantee a platform will accept every post or session; website restrictions still apply. A Douyin capture never substitutes the Xiaohongshu file, or vice versa.

## If something needs attention

| Message or symptom | Next action |
|---|---|
| Path must be absolute | Drag the actual file onto its matching cookie row, or copy its full path without quotes. |
| Missing or unreadable file | Restore the file at the saved location, or update the row to its new path. Do not select a folder. |
| Invalid cookie format | Re-export with **Netscape** selected. Renaming JSON or HAR to `.txt` does not convert it. |
| Wrong platform / missing domain | Open the full target website and export its current-site cookies again; fill the matching platform row. |
| Expired session / login required | Sign in again in the browser, re-export a fresh file, and replace the old file or update its path. |
| OMD update required | Update the separate OMD engine, then choose **Check again** under **Capture and processing**. |
| Capture failed after setup passed | Confirm the post still opens in your browser. Website limits can still prevent capture. Open **Needs attention → Retry capture**, check the current path in **Site access**, and retry. |

If a readiness check fails while the dialog is open, correct the file/path there and select **Capture** again. After a runtime failure, **Retry capture** restores the original source and choices, but uses your current saved cookie paths. Refresh expired cookies before retrying.

## Keep session files private

Cookies can act as your signed-in session. Use your own account and content you are authorised to access. Keep exports outside shared/synced vaults, Git repositories, screenshots and issue reports. Do not share or commit them. If a file is exposed, use that platform's account-security controls to end the affected sessions, then export again. Deleting an export or choosing **Clear** alone does not revoke the session.

[Back to the English homepage](../README.md#douyin-and-xiaohongshu--rednote-access) · [Mac installation guide](getting-started-mac.en.md)
