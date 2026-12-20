# 将 Obsidian Web Clipper 接入 OMD Home

[English](web-clipper.md) · [OMD Home](../README.zh-CN.md)

先用官方浏览器扩展保存文章和高亮，再到 OMD Inbox 审阅保存的 Markdown。
保存剪藏或打开审阅面板，不会让 OMD Home 再次抓取来源 URL，也不会自动运行 AI。

## 首次设置

1. **在浏览器安装 [Obsidian Web Clipper](https://obsidian.md/clipper)。**
   在 Obsidian 桌面端打开目标 vault，并启用 OMD Home。Web Clipper 运行在浏览器中，
   OMD Home 运行在 Obsidian 中。保存剪藏、打开审阅面板不需要 OMD 引擎或 AI 模型。
2. **下载 [OMD Home 模板](web-clipper/omd-home.json)。** 在 GitHub 打开该文件，
   选择 **Download raw file**，保留下载的 `.json` 文件；不要把 GitHub 页面另存为 HTML。
3. **在 Web Clipper 导入模板。** 打开扩展，选择 **Settings** 齿轮，
   在侧栏选择一个模板，再选择 **Import**，导入下载的 JSON。
   确认模板列表出现 **OMD Home — article and highlights**。
   在 **General → Vaults** 的 **Press enter to add a vault** 输入框中，
   输入目标 Obsidian vault 的完整名称，再按 **Enter**，让它出现在扩展的 Vault 选择器中。
   操作也可参照[官方模板说明](https://obsidian.md/help/web-clipper/templates)。
4. **设置高亮时保留全文。** 在 Web Clipper 设置中打开
   **Highlighter → Clip behavior**，选择 **Do nothing**；模板会单独保存高亮文字。
   **Highlight the page content** 也保留全文，但会在正文加入高亮标记；
   **Replace the page content** 会用高亮替换文章。此设置也影响其他模板。

模板没有 URL 匹配规则。请将平时使用的默认模板保留在列表第一位：
没有匹配规则的网页可能使用第一个模板。希望剪藏进入 OMD Inbox 时，选择 OMD 模板。
模板不包含 Interpreter 提示词；首次检查请保持 **Enable Interpreter** 关闭。

## 保存并审阅第一篇剪藏

1. **在浏览器打开一篇能阅读的文章。** 点击正文以外的位置，清除当前文字选区；
   选区可能替换文章内容。可以用 Web Clipper 的 **Highlighter** 标记一段文字。
2. **打开 Web Clipper，选择 `OMD Home — article and highlights`。**
   在底部 **Vault** 选择 Obsidian 中同一个 vault，确认 **Folder** 为
   `Sources/Web/Clippings`。也可以改成其他目录；Inbox 属性不依赖此目录。
3. **保存前检查内容。** 确认预览包含提取的文章正文，尤其是高亮之外的段落；
   有高亮时还应有单独的 **Highlights** 部分。如果只剩选区或高亮，清除选区、
   检查 **Clip behavior**，再重新打开扩展。保存的是提取内容，不是网站的完整 HTML 快照。
4. **选择 `Add to Obsidian`。** 回到 Obsidian，通过命令面板运行
   **OMD Home: Open home**，在 **OMD Inbox** 找到并打开新笔记。
   未修改目录时，文件位于 `Sources/Web/Clippings/`。
5. **点击 Inbox 中的 `Review`**，或右键 Markdown 笔记，选择 **Review in OMD Home**。
   这只打开审阅面板，不会生成建议。你可以阅读并将笔记留在 Inbox。
   **Done reviewing** 将它标记为 Reviewed；出现确认时，选择 **Mark reviewed anyway**。
   此操作不会改写文章或高亮。
   可选的 **Generate suggestions** 需要[单独配置本地 AI](getting-started-mac.md#8-选装本地-ai格式整理和语义检索)；
   只有选择 **Apply suggestions**，才会将建议写入笔记。

**成功标志：** 笔记保留来源 URL、文章和高亮，并出现在 Inbox；打开 Review 时，
没有启动 Capture 任务或 AI 请求。完成这条接入流程，不需要再把来源提交给 **Capture URL or file**。

## 统一属性，保留内容

模板与 OMD 的 URL 采集共用以下最小接入属性：

| 属性 | 含义 |
|---|---|
| `source_url` | 原始页面 URL，由 Web Clipper 的 `{{url}}` 提供 |
| `captured_at` | 带时区的采集时间，由 `{{date}}` 提供 |
| `capture_method: web_clipper` | 表示内容来自浏览器扩展 |
| `omd_home_status: inbox` | 将笔记纳入 OMD Inbox，不受目录限制 |

统一的是这几个接入属性；引擎生成的正文结构、sidecar 和旧笔记保持原样。
只有 `source_url` 不会让笔记进入 Inbox。已有 Clipper 模板可以保留自己的属性和内容；
添加文本属性 `omd_home_status`，值为 `inbox`，也能使用相同接入方式。
变量说明见[官方参考](https://obsidian.md/help/web-clipper/variables)。

**Highlights** 部分保留剪藏时的高亮段落文字；此模板不会导出浏览器高亮的批注或时间戳。

## 限制与恢复

- **Reddit：** 先打开帖子，加载或展开想保存的评论，再剪藏。检查预览是否包含帖子和所需评论；
  不要假设折叠、未加载或无权访问的评论已经保存。提取不完整时，可以明确选择只保存选区或高亮，
  作为部分剪藏，并检查结果。浏览器剪藏与 OMD URL Capture 是不同入口；二者均不保证获取全部评论，
  也不会绕过访问限制。
- **图片与网络：** Web Clipper 默认通常保留远程图片链接。浏览网页或查看这些图片仍可能联网，
  即使 OMD 没有再次请求来源 URL。需要本地附件时，打开保存的笔记，在 Obsidian 命令面板运行
  **Download attachments for current file**，再确认附件确实可离线使用。
  详见[官方剪藏说明](https://obsidian.md/help/web-clipper/capture)。
- **重复剪藏：** 笔记名称中的日期与时间可减少重名，但 OMD Home 不会按 URL 自动去重。
  保存前确认目标目录中没有同名笔记，尤其是同一秒内连续剪藏时；有同名就先修改名称。
  不要依赖重名处理来保留独立副本。
- **Inbox 找不到笔记：** 确认保存到了正确 vault，并在笔记的 Properties 中检查
  `omd_home_status` 是否为文本值 `inbox`；值为 `reviewed` 时，笔记会按预期离开 Inbox。
- **手机端：** 支持的手机浏览器可以剪藏到 Obsidian；用现有 vault 同步方式将 Markdown 同步到桌面，
  再通过桌面 OMD Home 审阅。此流程不代表 OMD Home 支持手机端运行。

## 在可丢弃 vault 中验收

使用至少包含两段正文和一处高亮的合成文章。确认高亮以外的正文仍在、单独的 Highlights 部分存在、
来源 URL 和采集时间正确，且笔记进入 Inbox。打开 Review，确认没有启动 Capture 或 AI。
选择 **Done reviewing** 后，确认笔记离开 Inbox，文章和高亮保持不变。
再用不同笔记名称测试重复剪藏。个人截图和详细验收记录请保持私密。
