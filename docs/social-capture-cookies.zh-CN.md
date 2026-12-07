**[English](social-capture-cookies.md) | [简体中文](social-capture-cookies.zh-CN.md)**

# 设置抖音与小红书 / Rednote Cookie

如果公开帖子需要浏览器的登录状态，可以使用本地 Cookie 文件。下面会带你导出一个网站的 Cookie，在 OMD Home 中添加文件，再尝试一次采集。普通网页采集不需要这项设置。

**已经有 Netscape 格式的 `cookies.txt`？** 直接跳到[在 Obsidian 中添加文件](#add-the-file-in-obsidian)。

## 1. 选择导出方式

| 方式 | 适合谁 | 会发生什么 |
|---|---|---|
| [Chrome 扩展](#chrome-extension-recommended) | Chrome 用户，包括已经使用 Cookie 扩展的用户 | 将当前网站的 Cookie 导出为 Netscape `cookies.txt`，建议从这里开始。 |
| [Firefox 扩展](#firefox-extension) | 已经使用 Firefox 的用户 | 导出 **Current Site**；容器标签页使用 **Current Container and Site**。 |
| [Terminal，无需扩展](#terminal-without-an-extension-advanced) | 已经使用 yt-dlp 的进阶用户 | 导出所选浏览器配置文件中所有网站的 Cookie。请为单个平台使用专用配置文件。 |

**哪些操作是原生的？** Finder 拖放和复制文件路径都是添加现有文件的原生方式。Chrome 自带的 [Cookie 面板](https://developer.chrome.com/docs/devtools/application/cookies)可以查看 Cookie，但不能直接导出 Netscape 文件。DevTools 下载的 HAR、JSON 导出、截图或复制的 `Cookie:` 请求头都不能作为这里的文件加载。OMD Home 不会自动导入浏览器登录状态。

<a id="chrome-extension-recommended"></a>

### Chrome 扩展（推荐）

1. **从 Chrome Web Store 安装 [Get cookies.txt LOCALLY](https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc)**。确认名称及开发者 **kairi003**。如果已经使用其他导出扩展，确认它支持 **Netscape / cookies.txt** 和**当前网站**导出；只支持 JSON 的扩展不适用。
2. **在 Chrome 打开目标网站**：[抖音](https://www.douyin.com/)或[小红书](https://www.xiaohongshu.com/)。如有需要，使用自己的账号登录，再打开想采集的公开帖子。请从完整网站开始，不要停留在短链接的跳转页面。
3. **从 Chrome 的扩展菜单打开扩展**。将 **Export Format:** 设置为 **Netscape**，然后点击 **Export As**；也可以点击 **Export**，下载后再重命名。使用当前网站导出，**不要点击 Export All Cookies**。
4. **分别保存两个平台的文件**，例如 `douyin-cookies.txt` 和 `xiaohongshu-cookies.txt`。放在 Obsidian vault 和 Git 仓库之外的私人本地文件夹。保留 `.txt` 文件，不要把内容粘贴到笔记中。然后[在 Obsidian 中添加文件](#add-the-file-in-obsidian)。

该扩展是独立的第三方工具，可以访问 Cookie。安装前请查看它的权限和隐私说明。OMD 不会安装或审计该扩展。导出控件可参见[上游界面](https://github.com/kairi003/Get-cookies.txt-LOCALLY/blob/master/src/popup.html)。

<a id="firefox-extension"></a>

### Firefox 扩展

1. **从 Mozilla Add-ons 安装 [cookies.txt](https://addons.mozilla.org/en-US/firefox/addon/cookies-txt/)**，并查看它请求的权限。
2. **在 Firefox 打开并登录目标网站**，然后打开公开帖子的完整页面。
3. **打开扩展**，选择 **Current Site**，再点击 **Download**。如果使用 Firefox Containers，选择 **Current Container and Site**。不要选择 **ALL**。
4. **重命名并保存文件**为 `douyin-cookies.txt` 或 `xiaohongshu-cookies.txt`，放在 vault 和 Git 仓库之外，然后[在 Obsidian 中添加文件](#add-the-file-in-obsidian)。

如果已安装的版本显示不同，可参见导出扩展[当前的界面标签](https://github.com/hrdl-github/cookies-txt/blob/main/_locales/en/messages.json)。

<a id="terminal-without-an-extension-advanced"></a>

### Terminal，无需扩展（进阶）

这条路线使用独立的命令行工具，不是浏览器内置导出。yt-dlp 的[官方 Cookie 说明](https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp)组合使用 `--cookies-from-browser` 和 `--cookies`。**保存的文件会包含所选浏览器配置文件中所有网站的 Cookie，即使你只提供了一个帖子 URL。**

1. **为单个平台创建专用浏览器配置文件**，可参考 [Chrome 配置文件指南](https://support.google.com/chrome/answer/2364824?hl=en)。不要开启浏览器同步，也不要使用日常配置文件。在这个专用配置文件中，只登录抖音或只登录小红书。
2. **在 Terminal 运行 `yt-dlp --version`**。如果命令不可用，可按[官方安装指南](https://github.com/yt-dlp/yt-dlp#installation)安装；也可以改用上面的扩展方式，省去额外的命令行工具设置。
3. **按照官方 Cookie 导出说明操作**，明确指定专用配置文件，以及 vault 之外的独立输出文件。要查找 Chrome 配置文件的目录，在该配置文件中打开 `chrome://version`，查看 **Profile Path**；路径最后一层文件夹就是配置文件参数，例如 `Profile 1`。不要把该路径或 Cookie 内容粘贴到问题报告中。
4. **确认输出文件已经保存**，然后[在 Obsidian 中添加文件](#add-the-file-in-obsidian)。yt-dlp 解密 Chrome Cookie 时，macOS 可能询问是否允许访问 Keychain。若解密失败，改用当前网站的扩展导出方式，不要关闭系统保护。

这条路线完全可选。附上一个帖子 URL，并不会让日常配置文件的导出范围缩小到该网站。

<a id="add-the-file-in-obsidian"></a>

## 2. 在 Obsidian 中添加文件

1. **打开 Settings → OMD Home → Capture and processing → Social capture access。** 如果 **Social capture access** 已折叠，先展开它。也可以打开 **Capture URL or file**，展开 **Site access**。
2. **从 Finder 拖入实际文件**到对应的平台行：**Douyin cookies** 或 **Xiaohongshu / Rednote cookies**。每行只放一个文件，不要放到主采集输入框里。两个平台各用一个文件；不使用的平台可以留空。
3. **也可以在对应行粘贴绝对本地路径**。在 macOS 的 Finder 选中文件，打开右键菜单时按住 **Option**，选择 **Copy … as Pathname**；无论哪种系统，粘贴前都要去掉最外层引号。可参见 [Apple 文件路径说明](https://support.apple.com/en-gw/guide/mac-help/mchlp1774/mac)。在 Windows 上，**Copy as path** 复制的路径可能带引号，粘贴前去掉最外层引号。路径应指向文件，不能是文件夹或网页 URL。
4. **把文件保留在这个位置**。设置页会在你修改路径后保存。**Site access** 在访问检查通过、开始采集时保存草稿；直接关闭或取消弹窗不会保存。设置页的 **Clear** 会立即清除已保存路径；**Site access** 的 **Clear** 在提交 **Capture** 时生效。两者都不会删除文件或退出网站登录。

插件设置只保存文件路径。Cookie 内容由本地 OMD 用于对应平台已批准的 HTTPS 来源请求，不会发送给 AI 服务商。插件不会把文件复制进 vault。移动或删除原文件后，保存的路径就会失效。

## 3. 用一次采集确认设置

1. **打开 Home → Capture URL or file**，粘贴能在你已登录的浏览器中打开的公开帖子 URL，也可以粘贴只包含一个 HTTP(S) URL 的分享文本。
2. **展开 Site access**，确认对应平台行显示的是你的文件路径。第一次检查时先关闭可选 AI 功能。
3. **点击 Capture**。OMD 会先检查对应文件。检查通过后，弹窗关闭并开始采集；完成的 Markdown 笔记会出现在 **Home → Inbox**。小红书短链接可能提示跳转后还会再次检查访问权限；这只是初步检查，不表示采集已经完成。

就绪检查会验证文件能否访问、格式是否正确，以及是否有相关 Cookie；它不能保证平台接受每条帖子或每次登录状态，网站本身的限制仍然适用。抖音采集不会改用小红书文件，反过来也一样。

<a id="if-something-needs-attention"></a>

## 遇到问题时

| 提示或现象 | 下一步 |
|---|---|
| 路径必须是绝对路径 | 将实际文件拖到对应平台的 Cookie 行，或复制不带引号的完整路径。 |
| 文件不存在或无法读取 | 把文件放回保存的路径，或将对应行更新为新路径。不要选择文件夹。 |
| Cookie 格式无效 | 重新导出并选择 **Netscape**。把 JSON 或 HAR 重命名为 `.txt` 不会转换格式。 |
| 平台不匹配／缺少对应域名 | 打开目标网站的完整页面，重新导出当前网站的 Cookie，再填写对应的平台行。 |
| 登录状态过期／需要登录 | 在浏览器重新登录，导出新文件，替换旧文件或更新文件路径。 |
| 需要更新 OMD | 更新独立安装的 OMD 引擎，再点击 **Capture and processing** 下的 **Check again**。 |
| 设置通过后采集仍失败 | 确认浏览器仍能打开该帖子。网站限制仍可能阻止采集。打开 **Needs attention → Retry capture**，在 **Site access** 检查当前路径后重试。 |

如果弹窗尚未关闭就检查失败，在弹窗内修正文件或路径，再点击 **Capture**。如果采集开始后失败，**Retry capture** 会恢复原始来源和采集选项，但使用当前保存的 Cookie 路径。登录状态过期时，先更新 Cookie，再重试。

## 保管好登录文件

Cookie 可以代表你的登录状态。请使用自己的账号，以及你有权访问的内容。导出文件不要放进共享或同步的 vault、Git 仓库、截图或问题报告中，也不要分享或提交它。如果文件泄露，请使用对应平台的账号安全设置结束受影响的登录会话，再重新导出。只删除导出文件或点击 **Clear** 不会撤销登录会话。

[返回中文主页](../README.zh-CN.md#douyin-and-xiaohongshu--rednote-access) · [Mac 安装指南](getting-started-mac.md)
