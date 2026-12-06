# Cookie 指引与双语主页验证 — 2026-12-06

## 已完成

- **Social capture access** 和 **Site access** 的平台字段上方提供英文／中文 GitHub 操作指南；共用同一链接生成函数。
- 完整 `README.md`／`README.zh-CN.md` 顶部提供 **English | 简体中文** 导航；两版均覆盖安装、工作流、设置、隐私、故障排查、开发与许可。
- Cookie 指南覆盖 Chrome 当前网站导出、Firefox 替代方式、进阶无扩展 CLI 的全部配置文件导出范围，以及原生 Finder 拖入／绝对路径填写。
- 补齐分别配置平台、访问检查、过期刷新、Retry capture、Settings／Site access 的保存及 Clear 区别；未加入自动读取浏览器登录状态的功能。
- 修复窄设置窗口中 Cookie 路径控件继承横向 `280px` flex 基准后产生的大留白；覆盖仅限这两行的纵向布局。
- 保留并行提交 `51f8bab` 中的取消采集提示修复，没有覆盖或改动原始工作库。

## 文档身份与检查

界面链接固定到已公开的文档提交 [`e1de91eac796ad50b484de1ce3ee3ee7428ec68f`](https://github.com/omd-local/obsidian-omd-home/commit/e1de91eac796ad50b484de1ce3ee3ee7428ec68f)，候选包在合并前也能打开指南，分支删除后仍有效。

| 检查 | 结果 |
|---|---|
| 本地 typecheck、lint、测试与生产构建 | PASS；1112 passed、0 failed、1 项已有 Python bridge 环境 skip |
| 完整 npm audit | 0 vulnerabilities |
| 双语主页与相关指南的本地文件／段落跳转 | 167 项通过 |
| GitHub 实际渲染 | 两份 README 和两份 Cookie 指南均可访问；语言入口及添加文件锚点存在 |
| 双语完整性 | 两版 README 均为 34 个标题、52 行表格、11 个折叠区和 7 个一致的命令代码块 |
| 独立 code-review／architecture review | APPROVE／CLEAR |

## 本次原生验收范围

新建独立测试 vault 和独立 profile，使用原生 **Obsidian 1.15.1** 与实际 **OMD 0.3.0b6**，引擎修订 `36a489057aff4c99dcc919178014aaa7879f29f3`。原有用户 Obsidian 实例和 vault 未作修改。

- Capture 的 **Site access**：1024px／420px，亮色／暗色，共四种布局。
- Settings 的 **Social capture access**：900px／600px，亮色／暗色，共四种布局。
- 两个语言链接均可见，目标为同一文档提交，原生外链属性正确，没有横向溢出；键盘 Tab 可从英文切到中文链接。
- 窄设置窗口的 Cookie 控件高度由 280px 恢复为 30px。虚拟路径的错误提示、保存和 Clear 行为通过；未创建或读取 Cookie 文件。

测试资产 SHA-256（与本轮原生截图对应）：

| 文件 | SHA-256 |
|---|---|
| `main.js` | `02bf3a6e4e428f1ff4acd0a2ee44e8ccc401d7a3ab5b2220b661836b198b71bf` |
| `styles.css` | `e8bf8e58c4b1e1f5f2a671d5bfe9a150092d4c6851c8a9854c967c07237edeb1` |
| `manifest.json` | `f61de1b2622aebc7d4b16cb64419f72dcda5c44db8f0418c99f7965e0e77cfb8` |

这是 Cookie 帮助入口、文档与局部布局的验收，不代表重新运行此前的全部 b6 场景，也不代表真实账号 Cookie 导出、抖音／小红书采集、Intel 或最低支持版本验收。GitHub 候选包以本 PR 最新成功 CI 的 `build-info.json` 和校验和为准；本次未发布 Marketplace Release。
