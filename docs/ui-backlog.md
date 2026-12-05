# UI backlog

本文件追踪已观察到的 UI 收尾事项。代码修改不等于人工视觉测试通过；待验证项须按
`manual-test-plan.md` 的 AI-00／AI-02 检查宽、窄设置面板后才能关闭。

## UI-01：Settings section 标题与 helper/note 的字体层级不一致

**状态：已实现，待 AI-00 人工视觉验证。** 同级标题及其紧随说明共用字体层级；空状态说明也使用
相同的可读注释样式。

**证据与背景：** 在 Settings 的多个 section 中，紧贴 section 标题下方的 helper/note 文本在字号、
字重或颜色层级上不一致。有的看起来像正文说明，有的又像较弱的注释；用户连续浏览设置时会难以
判断哪些文字是同一层级的补充说明。此项涵盖同级 section 标题及其紧随的 helper/note，不扩展到表单 label、
错误状态或整个 Settings 的排版重做。

**验收标准：**

- 同级 section 标题彼此一致；其下 helper/note 也各自使用一致的字体、字重、字号、行高与对比层级，保留标题和说明之间的层级区别。
- 说明文字与错误/成功状态、可交互控件 label 仍能清楚区分。
- 窄宽 Settings 面板下不会因统一样式而截断、重叠或削弱可读性。

## UI-02：DeepSeek Developer key 与授权开关的说明/控件对齐不一致

**状态：已实现，待 AI-00 人工视觉验证。** 授权开关和 Developer key 共用设置行的列宽与响应式
规则；授权语义未改变。

**证据与背景：** 在 DeepSeek provider 设置中，**Developer key** 的说明与输入控件、以及
**Allow DeepSeek API answers** 的说明与开关，采用了不同的水平对齐/间距关系。两项都属于同一
provider-scoped 主流程，视觉节奏不一致会让 credential 与显式授权的关系显得断裂。此项只记录
对齐与间距问题，不改变授权语义、文案或 API 行为。

**验收标准：**

- Developer key 与 Allow DeepSeek API answers 在相同容器/列宽下具有一致的 label、说明和控件
  左右对齐规则及垂直间距。
- secret input、toggle、help text 和键盘 focus 状态在宽、窄 Settings 面板都保持可读且不重叠。
- 对齐调整不掩盖或弱化 DeepSeek API answers 的显式 opt-in 含义。

## UI-03：Ollama endpoint 校验信息挤压输入框与卡片留白

**状态：IMPLEMENTED CANDIDATE；即时安全校验原生 PASS，响应式布局待原生复测。** 错误位于输入框
下方的独立整行，保留即时校验、允许的两个地址和最后有效值；输入框通过
`aria-invalid`／`aria-describedby` 关联错误。候选在窄 Settings 中使用明确的 input＋action grid，极窄时
把 **Use automatic** 堆叠并左对齐。

**证据与背景：** 在 **Advanced AI controls → Ollama troubleshooting** 中输入不受支持的
endpoint 时，校验信息当前与输入框并排显示。较窄的 Settings 面板里，长提示会紧贴输入框并在
右侧狭窄空间中多行换行，挤压卡片原有留白，削弱错误与字段之间的视觉层级。此项只调整错误信息
的布局、间距与响应式呈现；当时不改变仅允许默认 loopback 地址、且无效值不覆盖最后有效设置的
校验行为。后续 ANSWER-06 已在相同安全边界内扩展为三个 loopback host 的任意有效显式端口。

2026-10-31 原生复测确认：输入 `http://example.invalid:11434` 后字段即时标红，独立错误行准确说明
允许地址与保留最后有效值；无效值未保存，因此不产生 Needs attention，也不需要先点 **Check setup**。
安全语义 PASS。视觉上，输入框与 **Use automatic** 换行后按钮单独靠右落在第二行，产生不自然的
空白且没有与输入框或相邻控件对齐，因此响应式布局仍为 FAIL。

2026-11-17 原生复测补充：把 Settings 窗口重新拉宽后，**Use automatic** 仍停留在 endpoint 输入框
下方，没有恢复为宽布局中的同行 action；按钮也没有与相邻设置项的右侧操作（例如
**Refresh calendars**）形成一致的控件列和边缘对齐。左侧 endpoint 说明同时被压成过窄的多行文本，
说明当前 breakpoint／grid 列宽没有随可用宽度正确恢复。这是宽窗口响应式布局 FAIL，不只是窄窗口下
允许的按钮堆叠。

**验收标准：**

- endpoint 校验信息在字段附近清楚可见，但不与输入框争抢同一狭窄行；优先在控件下方使用独立
  的整行区域，并与输入框、卡片边缘保留一致间距。
- 宽、窄 Settings 面板中均无文字贴边、异常断行、重叠或横向溢出；长提示保持可读。
- 宽窗口中 endpoint 输入框与 **Use automatic** 位于同一 control row、垂直居中，并与其他设置项的
  右侧操作列和卡片边缘对齐；只有空间确实不足时才允许按钮堆叠到下一行。
- 窗口从窄重新拉宽时必须立即恢复宽布局，不保留窄布局的列宽或按钮位置；错误信息仍独占输入控件
  下方的完整一行，不得通过挤窄左侧说明或把 action 永久推到第二行来腾出空间。
- 错误状态仍与 endpoint 字段明确关联，恢复有效 endpoint 后提示立即消失。
- 不改变允许的 loopback endpoint、即时校验或保留最后有效值的安全语义。

## UI-04：Generating proposal 的等待状态不够明显

**状态：等待语义已实现；原生复测发现 loading 标识压住文字，视觉修复转 UI-18 / P2。** 生成阶段
持续显示明确的等待文字、非纯颜色的 loading 标识和 live status；减少动态效果时保留静态标识，
阶段结束后自动清除。

**证据与背景：** 2026-09-17，用户在 CAP-02 人工测试中反馈：**Generating proposal**
不够醒目，难以判断模型仍在生成、此时需要等待，容易误以为按钮没有响应或流程停住。

**改进方向：** 保留原有 minimal 风格，在生成状态旁加入清楚可见的加载标识，配合简短的
等待文案，例如 **Generating suggestions… Please wait.**。提示应出现在当前任务区域，
生成完成或失败后及时替换，不增加弹窗或重复说明。

**验收标准：**

- 触发生成后立即显示“进行中”的图标 / 加载指示与文字，用户能明确知道请求已开始、需要等待；
  不只依赖颜色区分状态。
- 生成较慢时持续显示有效状态；若显示耗时，使用真实已等待时间，不编造百分比或剩余时间。
- 生成期间避免重复提交，保留已有可用的取消操作；完成、失败或取消后清除加载状态，展示相应结果。
- 深浅主题、窄窗口和放大字体下，提示与长文件名、模型信息、按钮不重叠；减少动态效果偏好下
  仍能通过静态标识和文字识别状态，并提供可访问的状态通知。
- 按 CAP-02 复测正常、慢响应、失败和取消路径；仅改进等待反馈，Review / Apply 的确认边界保持不变。

## UI-05：Summary preview 暗示 Apply 会保存摘要，实际不会写入

**状态：已完成；UI-19 的默认关闭 summary 写入选项已通过 RC-P2-02 原生复测。**

**证据与背景：** 2026-09-17 CAP-02 用户反馈：Review 中有 Summary preview，但 Apply 后笔记没有摘要。
源码确认当前 Apply 只写所选 links / tags 和 reviewed 状态，不写 summary；
“Preview only. Nothing is written until you choose Apply.” 容易被理解为 Apply 后会保存当前摘要。
终态仍保留这句未来时态说明，也与实际状态不符。

**改进方向与验收：** 明确摘要仅帮助检查建议、不会写入笔记；Review 与成功 / 失败终态的文字
各自准确，不暗示 Apply 会保存整个预览。若以后支持保存摘要，需独立可选操作与写入保护，
不得通过修文案顺便把模型摘要自动写入。保留 minimal 风格；人工核对保存范围和提示一致。

**实现：** 标题改为 **Proposal summary**，固定说明 Apply 只写入选中的 links / tags，
摘要仅供审阅且不会加入 note；终态不再显示“点 Apply 前什么都不会写入”的误导文案。
2026-09-17 在真正停用 / 启用插件后的新实例中生成并 Apply；弹窗显示新文案，保存后的测试
笔记只有已选 links、tags 和 reviewed 状态，不含 proposal summary。

**当前行为：** UI-19 提供明确、默认不选中的 **Add summary to note**；未勾选时仍保持本项已经验证的
行为。勾选后只写用户最终看到并确认的文本，Apply footer 会准确列出写入范围。

## UI-06：Apply 部分写入后显示 Review required，缺少明确恢复操作

**状态：Fixed；正常 Apply 原生重载复测 PASS。**

**证据与背景：** 2026-09-17 CAP-02，用户点击 Apply 后显示 **Review required**，
正文提示 links 可能已写入、frontmatter 未完成；用户无法理解还需审核什么，窗口没有相应恢复入口。
只读检查截图目标 `Sources/Documents/Small local capture fixture.md`：已存在 managed Related notes，
状态仍为 `omd_home_status: inbox`；另两个同源笔记也有相同组合。本项记录为 Apply **FAIL / partial failure**，
不能当成成功后尚待用户点一次 Review。根因是适配器在 `vault.process` 完成 OMD Home 自己的
正文写入后，仍校验写入前的 inode 和 `TFile` 对象；Obsidian 原子刷新后被误判为外部冲突。
旧 **Review required** 还对所有 partial-failure 误称已尝试 rollback，但某些分支根本未进入 rollback。

原始用户截图与现场副本保存在非公开的本地 QA 证据集中；公开仓库不包含用户 vault 副本。

**验收标准：**

- 查明本次部分写入的根因，正常 Apply 完成所选 links / tags 与 reviewed 状态；不靠隐藏错误或
  强行改 reviewed 掩盖未完成写入。原用户笔记现场保留。
- 完整成功、写入前 conflict、已回滚失败、部分写入失败明确区分；失败说明用普通语言指出
  已完成与未完成的部分，避免笼统的 Review required 和无证据的 rollback 描述。
- 部分失败提供 **Open note** 等明确入口，指出需检查 Related notes 和 Properties 中的 tags / status；
  后续恢复操作基于当前内容重新校验，不盲目重放旧 proposal、不覆盖其他修改或重复添加 links。
- 完成 / 失败后停止展示暗示“尚未写入，等待 Apply”的预览说明；保留关闭操作。
- 原生复测正常 Apply，确认正文、元数据与 UI 状态一致；修改后的 conflict、frontmatter 失败与
  保护性回滚路径使用可重复的故障注入测试验证，不要求普通用户在 Finder 中竞态修改目标文件。

**实现：** 自有正文写入成功后，适配器重新检查同一安全路径并更新 inode / `TFile`
绑定；写入前校验仍严格，外部身份替换仍拒绝。若正文已写入但重绑定失败，结果正确为
partial failure，不再误报“未写入”的 conflict。终态改为 **Apply incomplete**，说明 links 可能已存在、
Properties 未完成，并提供 **Open note**；点击后关闭弹窗并打开精确 target。旧 Finder 冲突
手工步骤已从普通用户计划移除，改由保留用户修改、不写入旧 proposal 的确定性测试覆盖。

**复测：** 2026-09-17 停用 / 启用插件并通过 Check setup 后，使用独立测试笔记和
`qwen3:0.6b` 完成正常 Apply：终态为 **Applied**，写入 5 个 links、4 个 tags，并把状态改为
`reviewed`；没有再出现 Review required。外部修改、写入前身份替换、自有原子写入后重绑定、
frontmatter 错误和无法安全回滚的部分写入均有确定性自动回归。原始失败现场继续保留为历史证据。

## Obsidian 原生关系与可视化

以下事项复用 Obsidian 的 Graph、Search、Backlinks 和 Bases；不新增 OMD 自有图数据库。本方向整体
为 Deferred / P2；条目顺序保留早先建议的内部实施先后，不进入本轮 P0 / P1 发布修复。第一阶段
不得直接修改 Graph Groups、颜色、过滤器、Bookmarks 或 workspace 内部配置。

### UI-07：提供可复制的 Graph Groups 查询配方

**状态：Deferred。优先级：P2（本方向内第一批）。**

**目标：** 在 Vault tags、System 或 Settings 的现有紧凑界面中提供 **Graph group recipes**，让用户
复制基于现有路径、Properties 和 tags 的原生查询，例如 `path:"Sources/Web"`、
`path:"Sources/Documents"`、`[omd_home_status:inbox]`、`[omd_home_status:reviewed]` 和
`tag:#research`。OMD Home 不自动创建或重排 Graph Groups。

**验收标准：**

- 每个配方有清楚名称、准确查询和可键盘操作的 Copy；复制后显示简短反馈。
- 查询须在目标 Obsidian 版本的 Search 与 Graph Groups 中实测；Unicode、空格及特殊字符正确转义。
- 只读取现有 metadata，不新增 Properties，不写 `.obsidian` 内部 Graph / workspace 状态。
- 保留 minimal 风格；深浅主题、窄窗口、长标签及放大字体下无溢出或大型说明卡片。

### UI-08：Apply 成功后提供原生关系视图入口

**状态：Deferred。优先级：P2（本方向内第一批）。**

**目标：** Enrichment 真正成功后提供 **View connections** 或等义操作，让用户通过当前 TARGET 的
Local Graph 或 Backlinks 查看刚写入的 Markdown links；不新增独立 OMD 图页面。

**验收标准：**

- 仅成功终态显示；目标始终是右上角 TARGET 的精确 note，未选择的候选不得显示为已有关系。
- 优先使用目标 Obsidian 版本验证过的稳定入口；不可用时打开 note 并给出简短的 Local Graph /
  Backlinks 提示，不显示无响应按钮。
- Conflict、Apply incomplete 与 error 保留各自恢复操作，不显示成功含义的关系入口。
- 原生复测 0、1、多个 links，以及长文件名和 Unicode 路径；不自动改 Graph 深度、颜色或过滤器。

### UI-09：笔记行显示入链／出链数量

**状态：Deferred。优先级：P2（本方向内后续）。**

**目标：** 在 Recent、Inbox、Continue 和 Pinned 的可见 note 行中，以低干扰样式显示唯一连接数，
例如 `2 in · 3 out`，并提供 Local Graph / Backlinks 次级操作。

**验收标准：**

- 数量来自 Obsidian metadata cache；同一 note 的重复链接不重复计数，Apply 写入的 Related notes
  能在索引刷新后反映出来。
- 复用共享关系索引，不逐行读取正文或重复扫描整个 Vault；create、delete、rename 和 metadata
  changed 后随现有 Home 刷新更新。
- note 主行仍打开 note；关系操作目标准确。零连接状态保持低干扰或省略。
- 窄窗口、长文件名、Pin / Unpin 和 AI tags 控件继续对齐且可点击。

### UI-10：Needs attention 提供原生 Search 查询

**状态：Deferred。优先级：P2（本方向内后续）。**

**目标：** 对实际存在的待处理状态提供 **Open search** 和可选的 **Copy query**，例如
`[omd_home_status:inbox]`、`[sync-state:conflict]` 与 `[sync-state:pending]`。用户可自行把查询保存到
Bookmarks 或粘贴进 Graph Groups。

**验收标准：**

- Open search 使用精确查询打开原生 Search，不覆盖其他已经打开的 Search tab 输入。
- Copy query 与打开的查询完全一致；Search 不可用时复制仍可用并有清楚反馈。
- 没有对应问题时不显示空操作；不声称已经替用户创建永久 saved search 或 Bookmark。
- 查询值正确转义，键盘、深浅主题和窄窗口下没有死按钮、截断或焦点丢失。

### UI-11：可选创建 OMD Library.base

**状态：Deferred。优先级：P2。**

**目标：** 在用户明确选择 **Create OMD Library** 后创建普通 `.base` 文件，以 Table / Cards 查看
来源、语言、状态、捕获时间和 tags；不在后台维护第二套资料库。

**验收标准：**

- 仅用户主动操作时创建；不在启动、升级或 Capture 时自动写入，不为此迁移现有 note Properties。
- 目标文件已存在时打开现有文件或要求新名称，绝不静默覆盖；用户修改后 OMD Home 不后台重写。
- Bases 未启用或版本不支持时不创建无效文件，并用简短文案说明要求。
- 使用合成 Vault 验证空库、Unicode 路径、长文件名、同名文件和 Bases 禁用路径；不新增第三方依赖。

### UI-12：在 Home 直接显示 Inbox／Reviewed 工作流状态

**状态：DONE / CLOSED。优先级：P0。** 自动状态回归与当前 test-vault 原生 Home 复核均已通过；Recent 直接读取当前
Properties 并只显示精确的 Inbox／Reviewed；成功终态显示 **Status · Reviewed**，普通笔记及失败终态
不显示工作流状态。

**证据与背景：** `omd_home_status` 当前只作为 Properties 中的内部工作流字段使用：`inbox` 笔记
显示在 OMD Inbox，成功 Apply 后写为 `reviewed` 并从 Inbox 移除。Review 终态虽显示 **Applied**，
但 Home 没有持久显示状态；用户看到笔记消失后，无法直接判断它是已处理、被过滤、尚未刷新或
发生错误，只能打开目标笔记检查 Properties / YAML。`reviewed` 仅表示本次选中的 links、tags 与
状态已完整写入，不表示笔记内容经过人工事实审核。

**改进方向：** 保留原有 minimal 风格，不新增状态面板。Apply 成功页明确显示
**Status · Reviewed**；Recent notes 中仅对带 `omd_home_status` 的笔记显示轻量的 **Inbox**／
**Reviewed** 状态文字；OMD Inbox 空状态说明 **Reviewed notes remain available in Recent notes.**
Properties 继续作为唯一数据源，Home 只呈现其当前值。

**验收标准：**

- Apply 只有在所选 links / tags 与 frontmatter 全部成功写入后才显示 **Status · Reviewed**；
  conflict、Apply incomplete、error 和取消路径不得显示成功状态。
- Recent notes 对带 `omd_home_status: inbox` 或 `reviewed` 的笔记显示对应状态；无该 Property 的普通
  笔记不增加占位文本。Capture 后、Apply 后及 metadata cache 刷新后状态及时更新。
- OMD Inbox 为空时简短说明 reviewed 笔记仍可在 Recent notes 找到；文案不把 `reviewed` 描述为
  内容已经人工核准，也不重复解释内部实现。
- 状态文字复用现有字体、间距与颜色变量，不新增大型卡片；深浅主题、窄窗口、长文件名、Unicode
  路径和放大字体下不挤压 Pin / Unpin、AI tags 或笔记主操作，并且不只依赖颜色表达状态。
- 原生复测 Capture 的 `inbox`、成功 Apply 的 `reviewed`、部分失败仍为 `inbox`、普通笔记无状态，
  同时确认 Properties 与 Home 显示一致。

### UI-13：统一 Capture 弹窗字段、控件与 section 的垂直留白

**状态：已完成；RC-P2-01 原生视觉复测 PASS。优先级：P1。** Capture modal 使用共享
spacing token，并以足够高且仅限该 modal 的选择器恢复 Obsidian 对最后一项移除的 block-end padding。

**证据与背景：** 2026-09-20 原生 Capture 弹窗复核发现，这不是单个控件的问题。Recognition 中
**Speech language → No language preference** 的 dropdown 底边几乎贴着字段卡片底边；
**Review links and tags** 的说明文字也靠近卡片底边。Image text language、Polish Markdown 以及
前后的 **Recognition (optional)**／**Optional local AI** section 边界使用了不同的内部与外部间距，
使同一级字段看起来像来自不同布局系统。

**2026-09-22 复测更新：** **Speech language** 的 dropdown 下方与卡片底部分隔线之间仍几乎没有
垂直留白；**Review links and tags** 的最后一行 **Suggest links and tags after capture. Review them
before applying.** 同样贴着卡片底边。两处都是“字段最后一个可见元素到容器底边”的 block-end
padding 缺失或被覆盖，不是文字字号问题。修复时应让分隔线位于完整 content padding 之外，并复用
同一个 spacing token；不得分别给这两个控件添加只在当前文案长度下成立的单次 margin。

**2026-09-22 测试方法缺口：** RC-UI-01 C 当前容易被理解为要求拖动 **Capture URL or file**
窗口本身。Capture 使用 Obsidian modal，没有用户可操作的 resize handle，测试者不能把 modal 单独
拖到某个宽度。可操作条件只有 Obsidian 主窗口的可用 viewport 与 **View → Zoom in / Reset zoom**；
modal 应通过现有 viewport 限制自动收缩。若主窗口缩窄后 modal 仍保持固定宽度、超出 viewport 或
产生横向滚动，应直接判为响应式失败，不能要求测试者寻找不存在的 resize 控件。开始下一次人工
复测前，应把 `manual-test-plan.md` 的步骤改成明确调整 Obsidian 主窗口，并记录实际窗口／viewport
宽度；不要写成“缩窄 Capture 窗口”或要求精确拖到约 390px。

[Review links and tags 截图](assets/ui-backlog/ui-13-review-links-spacing.png) ·
[Speech language 截图](assets/ui-backlog/ui-13-speech-language-spacing.png)

**设计复核：** Capture 属于任务型 app UI，应保持当前 minimal 风格、原生 Obsidian 控件和紧凑密度。
问题在于垂直节奏缺少共同规则，不需要更换字体、扩大卡片、添加阴影或装饰。URL / file path、Tags、
Recognition 的 image / speech dropdown、Optional local AI 的两个 toggle，以及底部操作区应共用一套
字段结构：label、helper、control、卡片底边和下一 section 之间的关系一致。

**统一方向：**

- 使用共享的 Capture modal spacing 规则，不分别给 `select`、toggle 或某一语言行添加一次性 margin。
- 字段卡片上下 padding 视觉等量；label 到 helper 保持紧凑，helper 到 dropdown 留出清楚的操作间隔，
  dropdown / 最后一行 helper 到卡片底边保留完整一档留白。
- **Speech language** 无论显示短选项还是换行的长选项，dropdown 底边到分隔线都必须保留与其他
  字段一致的 block-end padding；分隔线不能参与挤压 dropdown 的高度。
- **Review links and tags** 的 helper 是该卡片最后一个文字块时，其最后一行到卡片底边也必须保留
  完整一档 padding；toggle 的垂直居中不能通过压缩文字块下方空间实现。
- 同级 section 标题与前一张卡片的距离一致，并明显大于 section 标题与自身说明／首个字段的距离；
  标题应归属于后面的内容，不能贴在上一控件底边。
- toggle 行的 label / helper 作为一个文字块与开关垂直对齐；说明换成两行时卡片自然增高，底部留白
  不得消失。Dropdown 使用相同高度与左右 inset，但不为了对齐强行固定整张卡片高度。
- 优先复用 Obsidian spacing / font 变量；若现有变量不能表达，只在 Capture modal 作用域定义一组
  小型间距 token。字体、颜色、边框和圆角继续沿用当前 minimal 主题。

**验收标准：**

- URL / file path、Tags、Image text language、Speech language、Polish Markdown、Review links and tags
  六类字段逐项对照：文字不贴边，内部上下留白一致，同级 label / helper 的字号、字重、颜色与行高一致。
- Recognition 展开／折叠时，最后一个 dropdown 与 **Optional local AI** 之间没有挤压或突然过大的空洞；
  两个 local AI toggle 与底部 Cancel / Capture 操作区也保持同一节奏。
- Dropdown 使用 **No language preference**、**简体中文 + English**、**繁體中文 + English** 与较长的
  unavailable 选项复测；文字不截断到不可辨认，不改变控件高度或把下方 section 推到边框上。
- Toggle 的 on / off、helper 单行 / 多行以及 validation / unavailable 说明都要复测；不能靠隐藏说明
  维持对齐，也不能改变开关的点击区域或键盘焦点行为。
- 在深浅主题、默认 Obsidian 窗口、缩窄后的主窗口可用 viewport、100% / 150% 字体下原生复测；
  Capture modal 不需要可拖动 resize handle，但必须自动限制在 viewport 内。内容可以纵向滚动，底部
  Cancel / Capture 始终可达；不得裁切、重叠或产生横向滚动，所有字段仍能通过 Tab 顺序访问。
  Reset zoom 后点击 Cancel，不产生 note，也不改变已记住的 Capture 选项。

<a id="backlog-ui-14"></a>

### UI-14：Needs attention 可关闭单条已过期错误

**状态：已实现。优先级：P1；键盘关闭原生 PASS，待窄窗口／150% 复测。** 历史 issue 与独立 Retry
可按精确实例关闭；当前 setup／连接状态继续由实时健康检查驱动，不提供掩盖问题的关闭按钮。

**证据与背景：** 2026-09-20 CAP-06 人工测试时，Needs attention 仍显示此前 enrichment 的
**Vault AI failed** 和缺失测试模型产生的 **Capture can be retried**。后续流程已经恢复或用户已经
决定不再重试时，这些历史错误仍占据面板，且目前只能等待另一次同类操作覆盖，无法逐条清理。
用户需要关闭单个过期消息，同时保留其他仍有用的错误和恢复操作。

2026-10-31 原生复测确认：先聚焦 **Check setup** 后按 `Shift+Tab`，焦点可到达历史
**Vault AI failed** 的 `×`，按 Enter 能关闭该条。**AI answers need attention** 没有 `×` 属于预期，
因为它是当前 hosted setup 健康状态，应在修复凭证并重新检查后自动消失；这不属于 UI-14 失败。
键盘语义与操作 PASS，只剩窄窗口、150% 和多行内容排版待复测。

[现场截图](assets/ui-backlog/ui-14-needs-attention-dismiss.png)

**交互方向：** 在可关闭的历史错误卡片右上角加入与现有 minimal 风格一致的 `×` 图标按钮。点击后
立即只移除该条，不弹确认对话框；关闭表示用户不再需要这条提示，不表示底层错误已经修复。由当前
系统状态实时产生、且问题仍存在的 setup／连接状态应在恢复后自动消失，不能靠关闭按钮伪装为 ready。

**验收标准：**

- 每张历史任务错误卡片有独立的关闭按钮；关闭一条不会清空其他 Needs attention 项目、当前任务、
  Recent／Inbox 内容或成功记录，也不会删除已经生成的 note。
- 对带 **Retry capture** 的错误，关闭同时移除该条对应的过期 retry 快照和按钮；不启动 retry、
  不取消其他任务，也不修改 Capture 默认设置。用户仍可从 Capture 重新提交来源。
- 关闭按精确 issue 实例生效，而不是永久屏蔽同类错误；之后新发生的相同错误必须作为新项目再次出现。
- 在同一插件会话中关闭 Home tab、切换布局或重新打开 Home 后，该条不能重新出现；插件重载后不得从
  已失效的运行时对象恢复旧消息。当前仍不健康的 setup／连接检查可基于最新状态重新产生提示。
- `×` 使用 button 语义、明确的 `aria-label`／tooltip 和可见键盘焦点，可通过 Tab 与 Enter／Space
  操作；点击区域足够稳定，不与时间、滚动条、卡片正文或 widget 的 `…`／拖动控件重叠。
- 长来源路径、多行错误、多个错误、只剩一条及清空后的 **Nothing needs attention** 都保持正确排版；
  在深浅主题、窄窗口和 150% 字体下复测。实现时增加单条关闭、retry 记录清理、live setup 状态不可
  被伪装为已解决，以及重新出现的新 issue 等回归测试。

## P2：Review 工作区与笔记列表

本组把 2026-09-22 的原生使用反馈作为一个完整流程处理，不先往 note row 上堆更多按钮。本轮按实际
交付顺序完成：**UI-13 → ENRICH-01 → UI-15 → UI-16 / UI-17 → UI-19 → UI-18 → TEST-01**。
自动回归已经通过；RC-P2-01–03 保留原生深浅主题、窄窗口、150% 与真实本地模型验收，不能用源码
完成状态代替人工视觉结果。

这一组继续使用现有 Obsidian 字体、颜色、边框和紧凑密度。目标是让动作更清楚，同时减少每行同时
出现的文字和按钮；不新增大型卡片、渐变、阴影或独立的 OMD 资料库页面。

### ENRICH-01：短笔记不能因模型把新 tag 归错类而整份失败

**状态：已完成；RC-P2-02 真实模型复测 PASS。优先级：P2。** 未知、不透明的内部
`tag-N` reference 现在只省略该 tag 并给出 warning，其余有效 proposal 保留；未知 note/evidence、
越权目标、无效 schema 与保留 tag 继续 fail closed。

**证据与背景：** 用户原本按 RC-UI-01 对 `Small local capture fixture-4` 测试，但该 note 已是
`reviewed`，因此不在 OMD Inbox，也没有可见的 **AI tags** 入口；改用 Inbox 中的
`Small local capture fixture` 后，生成返回：
**The local model suggested a tag outside the current vault catalog. Generate again or choose another local
writing model.** 同一个模型换成内容更长的 note 后可以进入 Review。当前代码只有 Inbox 行显示
**AI tags**；生成本身不会改状态，只有 Review 中成功 Apply 至少一个 link / tag 才会写入
`omd_home_status: reviewed`。因此本项同时暴露了短输入／模型输出兼容性和入口可发现性问题，不能
归为普通视觉问题。

CAP-02-R1 已要求把“模型把透明的新 tag 误报为 existing tag”降级成可审阅的 **New tag**，但当前
原生结果仍落入旧的整体失败映射。开始修复前先记录插件 build、实际 OMD executable、endpoint、
model ID、目标 note 长度、vault tag catalog 与后端原始 error code；区分“载入了旧 OMD binary”与
“新修复没有覆盖另一种小模型输出”，不能仅靠换长 note 或换模型掩盖。

**验收标准：**

- 对语法有效、非保留、但尚未存在于 vault catalog 的透明 tag，若模型误归为 existing，确定性地
  转成默认未选中的 **New tag**；不得伪装成 existing，也不得因此拒绝整份 proposal。
- 无效／保留 tag、未知 existing note、越权目标与不符合 schema 的输出仍按安全边界拒绝；修复不能
  变成接受任意模型文本。若过滤后没有可用建议，打开一个清楚的空 Review 或给出具体原因，不能只
  显示“换模型”这一条泛化建议。
- 失败与 **Generate again** 保留精确 TARGET 和本轮输入；不自动切换模型。错误文案区分 catalog
  刷新、模型格式错误和本地模型不可用，并给出对应下一步。
- 用短／中／长 note、零 tag／已有 tag／新 tag、英文／简中混合内容及至少两个已安装本地模型回归；
  记录短 note 失败、长 note 成功的控制对照，并确认 loaded OMD binary 是预期版本。

### UI-15：用显式 Review 完成 Inbox，而不是让 AI tags 代表“已审阅”

**状态：已完成；RC-P2-02 原生操作复测 PASS。优先级：P2。** Review 现在是右侧
Obsidian `ItemView`：打开 Review 不调用模型，Apply 只保存已选内容并保留 Inbox，只有明确点击
**Done reviewing** 才写入 `reviewed`。关闭、取消、失败和 conflict 均不会暗中完成 Review。

**修复前语义：** Home 把 Inbox 行入口命名为 **AI tags**，但实际打开的是 links / tags proposal
的完整 Review；成功 Apply 任一选择后会同时写入 `reviewed` 并把 note 从 Inbox 移除。生成建议本身
不会改状态，关闭或取消也会保留 Inbox。用户仍容易把“点了 AI tags”理解为仅生成 tags，并把随后
消失的 note 理解为系统自动替自己完成了内容审核。当前也没有“看过 note、不采用任何 AI 建议，但
完成 review”的路径。

**目标流程：** OMD Inbox 行提供清楚的 **Review** 主操作。进入后先查看／编辑 note，再按需运行
**AI tags** 或 **Summarize**；这些辅助动作本身不改变状态。只有用户显式完成 Review 后才写入
`reviewed`。`reviewing` 可以是当前会话的临时 UI 状态，不必新增持久 Property。

**验收标准：**

- `inbox → Review → Done / Mark reviewed → reviewed` 是唯一清楚的成功路径；即使没有采纳任何
  links / tags，也能在看过 note 后显式完成。若建议写入失败、发生 conflict 或用户取消，状态保持
  `inbox`。
- **Generate suggestions** 只生成；**Apply suggestions** 只写用户所选内容；**Done / Mark reviewed**
  才完成队列状态。若最终交互把 Apply 与 Done 合并，按钮和确认文案必须明确同时会写选择并完成
  Review，不能继续只写 **Apply**。
- 普通 `×`、Escape、切 tab 或关闭 Home 不得静默标记 reviewed。若未来坚持“关闭即完成”，该操作
  必须明确命名 **Close and mark reviewed**，并另有 **Keep in Inbox**；不能让无标签的关闭图标产生
  数据写入。
- Inbox 只对未完成项显示一次醒目的 **Review**。Reviewed note 在 Recent 中可通过低优先级
  **Review again** 重新打开，但不能伪装成新的 Inbox 项，也不能重复改写状态或重复插入 links。
- 状态迁移、无修改完成、选中建议完成、Apply 失败、取消、重开 Home 与并发修改都有自动测试；
  UI 文案不得把 `reviewed` 描述为事实正确性、内容质量或模型输出已获认可。

### UI-16：保留 Inbox 作为待办队列，Recent 作为按时间找回的活动记录

**状态：已完成；RC-P2-03 原生操作复测 PASS。优先级：P2。** Inbox 与 Recent 共享
metadata snapshot 和 row renderer；Inbox 保持待办职责，Recent 保持按时间找回职责，并显示明确的
Captured／Updated 时间和仅在 Recent 出现的工作流状态。

**设计决策：** 暂不把两个列表混成一个无差别列表。**OMD Inbox** 只回答“接下来要 review 什么”，
显示 `inbox` 项；**Recent notes** 回答“刚刚转换或处理过什么”，继续包含 Inbox、Reviewed 和普通
recent note，并以最新在前帮助用户在 conversion 与 review 同时运行时找回目标。两者复用同一行
组件和 metadata 读取，但查询目的不同。若后续要减少 dashboard 重复，优先验证同一 **Notes** widget
中的 **Inbox / Recent** tabs，不直接删除待办视图。

**验收标准：**

- Inbox 以待 review 的最新 note 在前，并在标题显示数量；完成 Review 后只从 Inbox 移除，仍能在
  Recent 找到。Recent 使用明确且稳定的时间语义排序，不能因异步 metadata 刷新随机跳序。
- Capture note 优先显示 **Captured** 时间；缺少可靠 capture timestamp 时使用文件 `mtime` 并标为
  **Updated**。行内显示简短相对时间，hover / focus 和辅助技术可取得含时区的完整绝对时间。
- Recent 的 **Inbox / Reviewed** 使用紧凑、非纯颜色的 status chip；层级要比标题弱、比路径清楚。
  普通 note 不添加空 badge。Inbox 内不重复显示显而易见的 Inbox badge。
- 两个列表对同一 note 的标题、路径、状态、时间和 tags 使用同一个 view model；create、rename、
  delete、Capture 完成、Review 完成和 metadata change 后一致刷新，不逐行重读正文。
- 在实现合并或 tabs 前，用并行 conversion + review、空 Inbox、100+ recent notes、长文件名、Unicode
  和窄窗口做一次可用性复核；必须保留“待办队列”和“找回刚才操作”的两个能力。

### UI-17：统一 note row 的时间、tags、筛选与 AI 操作层级

**状态：metadata／filter／Pin 排版已完成并通过 RC-P2-03；旧 AI tags／Summarize 动作层级已由
UI-21 取代。优先级：P2。** 行内最多显示两个 tag，筛选支持 Unicode、nested parent tag 与多条件
AND；Reviewed 项显示低优先级 **Review again**。2026-09-24 的时间、状态、tags、filter、Pin／Unpin
与长文件名证据继续有效，不要求重跑旧按钮名称。

**排版方向：** 行的第一层只放 title 和一个上下文主操作；第二层按 `path · time · status` 呈现弱化
metadata。Tags 最多显示两个紧凑 token 和 `+N`，不能把每个 tag、时间和两个文字按钮同时铺满一行。
完整 tags 通过 hover / focus、展开或 note 打开后查看。最终发布动作层级以 UI-21 的单一
**AI tools** menu 为准；宽／窄窗口都不再平铺含义重复的 **AI tags** 与 **Summarize**。

**验收标准：**

- Recent 与 Inbox 都能到达 UI-21 的 **AI tools**；独立 **Review**／**Review again** 不再占用 row，
  note 主体仍负责打开 note。鼠标 hover、键盘 focus 和触屏下动作均可发现，不靠 hover 才能访问。
- summary、links 与 tags 保持同一个可审阅 proposal；生成不自动写 note 或标记 reviewed。可选的
  **Add summary to note**、写入范围和 conflict 防护仍沿用 UI-19。
- Widget header 提供一个紧凑的 tag filter；来源使用 Obsidian metadata cache，选择和清除状态明确，
  结果数随筛选更新。定义 nested tags、多个 tags 的 AND / OR 规则；不把过滤状态写入 note 或在
  Capture 时改变 tags。
- Status、relative time 和 tag token 使用现有 typography / spacing / theme variables；150% 字体、
  深浅主题、约 390px 宽度和超长 tags 下，title 保留主要宽度，Pin / Unpin、Review 与菜单保持对齐。
- 行内操作不得因 status 或 tags 是否存在而左右跳动；所有 icon-only fallback 都有 tooltip、
  `aria-label` 和可见 focus，Tab 顺序与视觉顺序一致。

### UI-18：等待动效使用独立空间，不覆盖 Generating suggestions 文字

**状态：已完成；RC-P2-02 原生视觉复测 PASS。优先级：P2。**

**证据与背景：** 当前 **Generating suggestions… Please wait.** 左侧紫色圆点压在第一个字母上，
看起来像文字渲染错误。修复前把通用 `is-loading` class 和 `::before` spinner 放在同一个文字 badge；
Obsidian／theme 的同名样式可能改变 pseudo-element 定位，因此即使默认主题正常也存在覆盖风险。

[原生截图](assets/ui-backlog/ui-18-generating-suggestions-overlap.png)

**设计方向与验收标准：**

- 改用 OMD namespaced state class 和显式 spinner child；indicator 占有固定的 `1em` 左侧槽位，并通过
  inline flex / grid 与文字保持一个标准 gap，不把 pseudo-element 定位到 glyph 上。
- 使用一个 12–14px 的细环或等价单一指示器，accent 色只用于 indicator；不增加发光、跳动文字、
  多层圆点或大面积紫色背景。动画平稳，不能让 badge 宽度或文字基线抖动。
- 保留 `role=status`、`aria-live` 和现有防重复提交／取消语义。`prefers-reduced-motion` 下停止旋转，
  显示同样占位的静态进度符号和完整等待文字，不能仅靠动画传达状态。
- 在默认主题、常用 community theme、深浅模式、100% / 150% 字体、窄弹窗与长翻译文案下截图复测；
  spinner、边框、文字和左侧状态 rail 均不重叠，完成／失败／取消后不残留。

### UI-19：Proposal summary 可选择随 links 与 tags 一起写入 note

**状态：已完成；RC-P2-02 原生写入与冲突复测 PASS。优先级：P2。** Summary 默认不选，
可编辑并可单独 Apply；受管 block 与 links 在一次正文 transaction 中写入，已有用户 Summary、损坏
markers 和并发修改会安全停止。Apply 后仍为 Inbox。

**原需求与边界：** 修复前 **Proposal summary** 只帮助用户理解模型建议，Apply 永远不写入。用户希望
在 Review 中像选择 existing / new links 与 tags 一样，获得一次把这段 summary 加入目标 note 的
机会。该能力必须是显式 opt-in；继续保留只阅读 summary、只 Apply links / tags 或完全不采用建议的
路径。它与 UI-17 的独立 **Summarize** 工具不同：本项复用当前 proposal 已经返回的 summary，不应
为勾选或 Apply 再调用一次模型。

**交互方向：** 在 **Proposal summary** 卡片内提供清楚的 **Add summary to note** checkbox，默认
不选中。选中后允许在受限文本区域内做最后编辑，并在 Apply footer 中与选择数量一起显示，例如
`2 links · 3 tags · summary`；取消选择后恢复为纯 preview。Summary 可以成为本次唯一的写入选择，
不能继续因没有 link / tag 而返回 **Choose at least one link or tag**。

**验收标准：**

- Apply 前准确列出将写入的 summary、links 和 tags；未选 summary 时保持 UI-05 已验证的当前行为，
  不写入任何 summary 占位、空 heading 或 Property。
- 选中 summary 后，把用户在 Review 中看到并最终确认的文本写入正文中的受管 summary block。位置
  必须确定且稳定，建议位于受管 **Related notes**／`## Full Content` 之前；不得把长摘要塞入
  frontmatter。受管 markers、heading 与最大长度需形成明确格式契约。
- 已存在 OMD 管理的 summary 时应幂等更新，不能重复追加；如果 note 已有用户手写的 Summary section
  或 markers 损坏，不得覆盖或吞并用户内容。界面应说明冲突并保留 Copy / Open note 等安全出口。
- Summary 与受管 links 应在同一次 body transaction 中基于 proposal 的原始 hash 写入；随后 tags／
  status 仍使用相同 conflict 与 rollback 边界。任何并发修改都应阻止旧 summary 覆盖新内容；部分
  失败必须准确说明 summary、links、tags 中哪些可能已经写入。
- 对编辑后的 summary 重新执行长度、控制字符、marker 注入和不安全 HTML 等确定性校验；保留 Unicode、
  简中／繁中／英文及 RTL 文本，不因写入而重新翻译或重新润色。复制和屏幕 preview 与最终正文一致。
- 生成或选择 summary 本身不改变 Inbox / Reviewed；状态迁移遵循 UI-15。若最终按钮同时 Apply 并
  完成 Review，按钮与确认文案必须明确这两个结果。
- 自动与原生测试覆盖：summary only、summary + links、summary + tags、全部选择、未选 summary、空
  summary、编辑后写入、已有 managed block、已有用户 Summary、并发修改、frontmatter 失败回滚、
  重复 Apply、长文件名、窄窗口和 150% 字体。

### UI-21：用一个 AI tools 层级提供诚实的 suggestions 与 review-first formatting

**状态：RC-P2-04 NATIVE PASS；2026-11-20 follow-up 部分原生 PASS，Transcript／row／Done confirmation
待定向验收。优先级：P1。** 普通 formatting 的 preview／Apply／Cancel／conflict／responsive 矩阵已经
关闭；source-language、Translate to English、人工 tag 与新增控件响应式已 PASS，不重开。当前只补测
Transcript scope 修复、两按钮 row 与零 Apply 的 Done confirmation。

**2026-11-18 UX follow-up：** Suggestions 现在把 note 原文语言写入受信任的模型合同，summary 与 reasons
默认保持原语言；Proposal summary 提供显式 **Translate to English**／**Show original**，翻译仍走既有
loopback local-AI gate 且不会自动选择写入。Review 增加 **Add your own tags** 输入、Enter／Add、可移除
chips 与既有 Apply/CAS 边界。含 `## Transcript` 的 capture 改用 **Clean transcript** 模式：若
`### Timestamped` 与完整 transcript 的原始字词一致，优先用可信 ASR 时间边界增加标点和段落；没有可用
时间边界时才回退到受保护的 local model。两条路径都禁止改写字词、数字、URL、时间戳与运算符。

**问题与决策：** 旧的 **AI tags** 和 **Summarize** 看似是两个不同工具，实际都生成同一份
proposal summary、links 与 tags；再增加独立 Polish 按钮会让每行继续堆叠动作，并把“生成建议”、
“改善正文格式”和“完成 Review”混在一起。最终 row 只显示 **AI tools**、**Pin**／**Unpin**；独立
**Review**／**Review again** 与 AI tools 内的 Generate suggestions 重复，已从 row 移除。**AI tools**
必须正好包含两个诚实名称的项目：
**Improve formatting** 与 **Generate suggestions · summary, links, tags**。旧 AI tags／Summarize 入口
已移除，不能以不同 label 重复同一个 proposal。

**Improve formatting 合同：**

- 读取精确 baseline 后，只把内容放进系统临时目录中的副本交给 OMD；生成期间显示可取消的明确进度，
  原 vault note、frontmatter、sidecar 与工作流状态保持不变。取消、关闭、模型缺失、运行错误、空输出
  和 no-op 都必须回到 idle 且零写入。
- 模型结果先在 modal 中以完整、可滚动、键盘可读的 Markdown preview 呈现；Apply 之前 note 不变。
  Preview 必须保留原 frontmatter；模型添加或改写的 YAML 不进入 vault。
- Apply 使用 Obsidian 串行写入接口并在同一次 transform 中逐字节比较 baseline。只要用户、sync 或
  其他插件在 preview 后改变 note，就显示 conflict 并拒绝旧结果，不能覆盖新内容。
- 成功 Apply 只采用用户看过的正文格式，保留原文字、语言、URL、timecode 与 fenced code；不创建
  `.raw.md`，不改 sidecar，也不自动把 Inbox 标为 Reviewed。Reviewed note 成功格式化后仍是 Reviewed。

**Suggestions 与 Review 合同：**

- **Generate suggestions · summary, links, tags** 打开现有 combined Review surface；生成本身不写
  summary、links、tags 或 status，只有用户选择并 Apply 才写所选内容。Apply 仍不等于
  **Done reviewing**。
- 未成功 Apply 任何 suggestion 时选择 **Done reviewing**，必须在同一侧栏显示持久的内联确认，提供
  **Keep reviewing** 与 **Mark reviewed anyway**；不能用瞬时 Notice 或 Needs attention 代替。
- Capture **Review links and tags** 与 AI tools **Generate suggestions** 使用同一个 source-language
  summary／links／tags proposal；Capture 只是在成功 conversion 后自动打开 review。Capture **Polish
  Markdown** 与 AI tools **Improve formatting** 使用同一 backend，含 `## Transcript` 时两者都启用
  Transcript cleanup。两组入口的差别只能是触发时机，不能是能力或安全边界。
- Improve formatting 是正文排版工具，不评价事实正确性或模型质量；Generate suggestions 才负责可选
  summary／links／tags 与显式完成 Review。

**视觉、响应式与可访问验收：**

- 继续使用 Obsidian 字体、颜色、细边框、紧凑间距和 focus 样式；不新增大卡片、渐变、阴影或常驻
  第三个文字按钮。宽／窄窗口使用同一套两个行级动作语义。
- 深浅主题、约 390px、100%／150%、长文件名、多语言 title、长 tags 与滚动状态下不得重叠、截断、
  横向滚动或让 Pin 列跳动。AI tools trigger 与两个 menu item 都有准确 accessible name、tooltip、
  可见 focus；Tab、Enter／Space、方向键和 Escape 行为与视觉顺序一致。
- RC-P2-04 使用受控 fixture 覆盖 Cancel、modal close、完整 preview、Apply、Reviewed 保持、exact
  baseline conflict、missing model、runtime error、no-op、combined suggestions，以及 marker／URL／
  timecode／code／简中／英文／阿拉伯文保真。原生结果完成前状态保持 **native retest pending**。

### TEST-01：Review 回归 fixture 不依赖已经离开 Inbox 的固定文件名

**状态：已完成；可重置 fixture 与 RC-P2-01–03 原生执行均 PASS。优先级：P2。**

**问题：** 当前 RC-UI-01 写死从 `Small local capture fixture-4` 的 Inbox 行点击 **AI tags**；但该
note 一旦完成 Apply 就是 `reviewed`，按设计不会继续出现在 Inbox。测试者只能换用另一个 note，
从而把 fixture 状态、短 note 失败和 UI 回归混在一起。

**验收标准：**

- 在 Case 开始时创建或 reset 一个名称唯一、内容固定、明确带 `omd_home_status: inbox` 的短 note；
  另建中／长 note 作为控制组。不要依赖递增后缀 `-4` 或前一轮测试遗留状态。
- 步骤先验证该 note 同时出现在 Inbox 与 Recent，再从 **Review** 入口运行 AI tags / Summarize，最后
  验证 Done 后只从 Inbox 消失、Recent 仍可按时间和状态找到。
- 记录 model、endpoint、OMD executable / version、插件 build 与实际错误 code；重复测试前恢复
  fixture，不用重新 Capture 产生另一个不可预测的文件名。
- 把首次测试与已通过证据分开；UI-15–19 完成后更新 `manual-test-plan.md` 的当前执行队列与例子，
  并保留本次短 note 失败和 loading overlap 截图作为回归基线。

## Capture source 集成状态

下表区分 OMD 引擎能力与 OMD Home 当前连接状态。**已连接**表示 Home 的单项 Capture 会把干净的
URL 或绝对文件路径交给 OMD；不等于列表中的每个扩展名和站点都已有本轮原生人工 PASS 证据。

| 来源范围 | OMD Home 当前状态 | 证据与剩余边界 |
| --- | --- | --- |
| PDF、DOCX、PPTX、XLSX、HTML、CSV、JSON、XML、EPUB、ZIP | 已连接单文件 Capture | Home 不按扩展名拦截绝对路径，OMD 路由到 MarkItDown；仍需按格式补齐 release fixture / 人工证据 |
| PNG、JPG、WEBP、TIFF、BMP | 已连接单文件 Capture | OCR language 会传给 OMD；扫描 PDF 仍不属于图片 OCR 路径 |
| MP3、WAV、M4A、FLAC、OGG | 已连接单文件 Capture | Speech language 会传给 OMD；依赖本地 Whisper，尚未逐格式完成发布矩阵 |
| 普通文章、WeChat、公开网页 | 已连接干净 URL | OMD inspect 分别路由 MarkItDown / WeChat；不绕过登录、验证码或访问限制 |
| Reddit、X、Bluesky、Mastodon、Threads、Hacker News、Telegram | 已连接干净的公开 URL | OMD inspect 能识别对应 bounded adapter；尚未逐站形成完整原生人工 PASS 证据 |
| Apple Podcasts、YouTube、TikTok、Bilibili | 已连接干净的公开 URL | OMD inspect 路由 podcast / reel，所需下载与转录工具在当前测试机 ready；登录受限媒体不在承诺范围 |
| Douyin | **修复候选已完成；待原生复测** | Home 接受干净 URL 或仅含一个 HTTP(S) URL 的常见分享文字；首次真实测试发现并修复 yt-dlp size argv 不兼容，见 CAPTURE-01 |
| Xiaohongshu / Rednote | **修复候选已完成；待视频复测** | 独立 XHS cookies 不回退到 Douyin；首次真实视频测试已补 EF stream、无-cookie HTTPS CDN 与分阶段错误，见 CAPTURE-02 |
| 本地文件夹、one-item-per-line 列表 | **未连接** | Home 始终调用单项 `omd capture`，没有 `--batch` 或 batch 入口；见 CAPTURE-03 |

### CAPTURE-01：Douyin 分享文案与本地 cookies bridge

**状态：首次人工测试已定位并修复 runtime argv；原生成功 Capture 待复测。原优先级：P2。**

**实现证据与剩余边界：** Capture 与 omnibox 现在会从常见 Douyin 分享文字中确定性提取唯一的
HTTP(S) URL，同时保留原始分享文字供 Retry 恢复；没有 URL、多个 URL、非 HTTP(S) scheme 与超长
输入都会在启动任务前停止。Settings 与 Capture 提供独立 Douyin Netscape `cookies.txt` 绝对路径，
提交前调用有界 `omd inspect … --with-readiness --cookies …`，正式 Capture 只传
`--douyin-cookies`。路径不会进入 CaptureRequest 或 failure record，cookie 内容不由 Home 读取。
OMD capability 必须精确声明 one-URL share text 与 `--douyin-cookies`；缺失或不一致时显示 Update OMD /
Check setup。自动测试已覆盖解析、argv 隔离、路径隐私、Retry 与进程组取消；真实登录态、下载和中文
转录仍须按人工计划给出原生证据，不能在完成前记人工 PASS。2026-10-03 的真实样本证明 post、当前
cookies 与 yt-dlp extractor 都可读取，失败来自 OMD 传入无效的 `524288000B`；候选已改为纯数字
byte count，并用已安装 yt-dlp parser 与自动测试锁定。

**验收标准：**

- Capture 可接受干净 Douyin URL 或包含唯一 HTTP(S) URL 的常见中文分享文案；复用 OMD 的解析规则
  或等价的严格实现。没有 URL、包含多个候选 URL 或非 HTTP(S) scheme 时保留弹窗并给出明确错误，
  不猜测目标。
- Settings 或 Capture 的 Advanced 区提供本地 Douyin Netscape `cookies.txt` 路径；只持久化必要路径，
  不读取 cookie 值到插件设置、通知、日志或错误详情。路径作为单一 argv 值交给 OMD，不经 shell。
- 提交前使用 OMD 的 inspect / readiness 结果检查 `yt-dlp`、`ffmpeg`、Whisper 和 cookies；缺失、格式
  不可读、格式无效、域不匹配、过期／下载拒绝分别给出简短原因与下一步，且不回显完整路径。
  Needs attention 的 Retry 保留原 share source、Speech language 与 AI 选项，但重新读取当前 Settings，
  因此修好的 cookies 路径立即生效。
- 向 OMD 传递经过验证的 `--douyin-cookies` 路径；取消、失败和插件 unload 清理临时状态，不复制
  cookies 到 Vault，也不把 cookies 纳入索引或生成笔记；macOS/Linux 取消会终止包含嵌套 converter
  的进程组，并在有界宽限期后强制清理仍存活的子进程。
- 自动与原生测试覆盖本次完整中文分享文案、干净 `v.douyin.com` URL、Unicode cookies 路径、无
  cookies、错误域、过期 cookies、下载失败、中文转录和 Retry；长分享文字与窄弹窗不破坏布局。

### CAPTURE-02：Xiaohongshu / Rednote 分享文案与独立 cookies bridge

**状态：metadata／正文首次人工通过，视频转录修复后待复测。原优先级：P2。**

**实现证据与剩余边界：** `xiaohongshu.com`、`xhslink.com` 与 `rednote.com` 的干净 URL 或仅含一个
HTTP(S) URL 的常见分享文字现在会路由到 `xhs`。Home 保存独立的 XHS / Rednote 路径，preflight 使用
该路径，正式 Capture 只传 `--xhs-cookies`；即使两种路径同时配置，也不会回退到 Douyin。运行失败
只把 canonical URL 作为安全来源标签，Retry 恢复原始分享文字但使用当前 Settings。自动测试已覆盖
host 边界、双路径隔离、错误映射与隐私；真实公开／受限帖子仍须人工计划完成。
2026-10-03 的真实 video post 返回 `EF4` stream 与 `rednotecdn.com` media host；候选现已兼容 EF stream，
只对无 cookies 的 HTTPS media 请求放行该 CDN。视频未暴露 stream、下载失败、ffmpeg、Whisper 与
polish 失败会明确停止并进入恢复流程，不能再以只有正文、没有 Transcript 的 note 作为成功。持久化
来源会去除 XHS／Rednote 访问查询参数，避免把浏览器访问上下文写进 Markdown 或 sidecar；抓取请求
仍使用测试者提交的原始 URL。

**验收标准：**

- 支持干净的 Xiaohongshu / Rednote URL、`xhslink.com` 短链及含唯一 URL 的常见分享文字；多 URL、
  无 URL 和非 HTTP(S) 输入使用与 CAPTURE-01 相同的确定性校验。
- 提供独立的 XHS / Rednote Netscape `cookies.txt` 路径，并向 OMD 传递 `--xhs-cookies`；不得回退
  使用 Douyin cookies，也不得在日志、Vault、frontmatter 或错误详情中暴露 cookie 内容。
- 提交前显示 source-specific readiness；cookies 缺失、无匹配域、失效、帖子私有／删除／地区受限
  与下载器缺失有不同且可执行的错误说明；缺失、不可读、格式错误、错误域和过期状态不显示完整
  路径。Retry 恢复原 Capture 选择，并从当前 Settings 取得更新后的 XHS 路径。
- 自动与原生测试覆盖公开／受限链接、短链、完整中文分享文案、两种 cookies 同时配置、只配置其中
  一种、Unicode 路径和失效 cookies；不宣称绕过登录、验证码或平台限制。

### CAPTURE-03：本地文件夹与 one-item-per-line batch 入口

**状态：Deferred。优先级：P2。发布决策：OMD Home 当前不声明 Local batches 已接入。**

**证据与背景：** OMD 支持 `omd capture … --batch`，可让文件夹或保存的一行一项列表分别路由。
OMD Home 的 `omdCaptureArgs` 只生成单项 `capture <source> --vault …`，Capture UI 也只描述 URL 或
单个文件。目录当前会到 OMD 后以 `capture_directory_unsupported` 失败；列表文件会被当成普通文件，
不会逐行 Capture。因此发布 UI 目前不能声称支持 Local batches。

**验收标准：**

- 增加明确的 **Capture batch** 入口或可靠的 source 类型选择，不让普通单文件 Capture 静默改变语义；
  文件夹和一行一项列表均明确显示预计 item 数、目标 Vault 和非覆盖规则。
- 只对显式 batch 请求传 `--batch`；每个条目独立规范化和路由，空行／注释规则明确，某一项失败不
  隐藏其他项结果，也不把列表文本本身保存成资料笔记。
- 运行中显示真实完成数与当前条目，支持取消；完成后汇总 succeeded / failed / skipped，并为失败
  条目提供安全 Retry，不生成重复笔记或重复 Needs attention。
- 测试混合 URL、PDF、图片、音频、Unicode／空格路径、重复项、缺失文件、部分失败、取消、插件
  unload 与大列表；窄窗口和长路径下仍保持 minimal 风格和可访问操作。

CAPTURE-01 与 CAPTURE-02 的实现已完成；CAP-07 A.1／A.4／A.5 与 B.2 已于 2026-11-18 原生通过，
发布前只保留 `manual-test-plan.md` 中仍未关闭的 CAP-07 C／D 证据。CAPTURE-03 继续保留为 Deferred /
P2；在它完成前，对外能力说明不得声明 OMD Home 支持 Local batches。

### CAPTURE-04：Capture 选项的键盘名称与焦点可见性

**状态：BACKLOG / FAIL；暂不修复。优先级：P2。**

**原生测试证据（2026-11-01）：** **Polish Markdown** 与 **Review links and tags** 都会进入 Tab
顺序，并可用 Space 切换，因此基本键盘操作存在；但聚焦后的控件被辅助功能树暴露为没有名称的
generic container，而不是带可访问名称与选中状态的 checkbox／switch。可见焦点提示也过于微弱，
用户难以确认当前焦点位于哪个选项。

**后续验收标准：**

- 两个控件都暴露与可见标签一致的 accessible name、合适的 checkbox／switch role，以及当前
  checked state；屏幕阅读器不再将其读作 unnamed generic container。
- Tab／Shift+Tab 可稳定到达，Space（以及所选控件语义适用时的 Enter）可切换状态，不改变现有
  Capture 行为。
- 深色／浅色主题、正常／窄窗口及 100%／150% zoom 下，焦点环都清晰可辨且不被裁切或与文字重叠。

按当前发布测试安排，此项只记录到 backlog；本轮候选不修改实现。

## Calendar UX

### CALENDAR-01：Helper override 输入后缺少即时校验反馈

**状态：DONE / CLOSED。优先级：P1。** 2026-10-21 当前 protocol v3 候选已完成原生 invalid override、
**Use bundled**、**Check helper** 与 selection/default 保留复核；边界由自动回归覆盖。

**证据与背景：** 2026-10-05 CAL-00 原生测试中，在 **Advanced Calendar helper** 输入不存在的
绝对路径后，页面仍保留之前的 helper 状态；只有点击 **Refresh calendars** 才显示 custom helper
missing/not executable。Refresh 的错误准确，**Use bundled** 也能恢复；是否保留已保存 calendar 选择当时尚待
单独确认。最终候选原生复测已确认：输入后在 Refresh 前出现统一红色错误；9 个 Calendar 列表、已保存选择
与 default 保留；Automatic 模式不显示 **Use bundled**，custom path 使按钮出现，点击后输入框清空且
按钮立即隐藏；**Check helper** 当时恢复 bundled protocol v2。这份 v2 probe 是历史证据。2026-10-21
当前安装中再次输入 `/tmp/omd-home-missing-eventkit-v3`，错误在手动 Refresh 前立即替换旧 ready；
**Use bundled** 清空 override，**Check helper** 恢复 Automatic helper ready 与 10 个 Calendar，default
仍为 `iCloud / Activity`，`data.json` hash 前后仍为 `97a63791…6206`。独立 helper CLI probe 返回 v3，
v2／read-before-check／路径与 debounce 边界由自动测试覆盖，因此本项不再要求原生重跑。

**验收标准：**

- Helper override 改变并完成必要的短防抖后，状态和字段说明立即反映当前路径是否存在且可执行，
  不要求用户先点击 Refresh。
- 无效路径不得继续显示旧的 ready 状态；有效自定义 helper 应显示正在使用 custom path。
- **Refresh calendars** 仍执行真实 helper 请求并显示准确运行错误；失败不得清空已保存 calendar 选择、
  default calendar 或现有列表。
- **Use bundled** 立即清空 override、恢复自动路径的可见状态；随后 Refresh 可以重新加载列表。
- 覆盖快速连续输入、保存延迟、路径含空格、不可执行文件、键盘操作及窄 Settings 布局。
- helper readiness 必须验证 protocol v3；仅“文件存在且可执行”不足以 ready。v2 及更早版本显示
  **Update Calendar helper** 与 **No Calendar data was read or changed**，提供 **Check again**，并在任何
  events/lookup/upsert/delete 前 fail closed，避免旧 helper 绕过 absent lookup、CAS、exact occurrence
  lookup 与 all-day date-only 契约。当前 v3 的原生 reload／Settings probe 已通过，旧 v2 PASS 只保留为
  历史证据。


### CALENDAR-02：Event editor 的时区与范围错误不够明确

**状态：IMPLEMENTED；2026-10-05 targeted native PASS，完整 CAL-01 仍为 PARTIAL。优先级：P1。**

- timed editor 在 Start／End 下方显示真实设备 IANA 时区；原生 `datetime-local` 只表达本地时间。
- all-day 的 exclusive End 规则保持中性帮助文字；只有 Save 发现无效范围时才显示统一红色 inline error。
- Start 错误聚焦 Start，End／顺序错误聚焦 End；修正后错误与 `aria-invalid` 一起清除。
- conflict 比较中的 timed 时间同时显示设备时区；Title／Location 支持混合 LTR／RTL。
- 原生已通过设备时区说明、无效 End 的红色 card、正确聚焦和修正即清除；empty Start、all-day、
  linked Calendar 对照及 conflict LTR／RTL 仍按 CAL-01 完整测试执行。

### CALENDAR-03：来源 legend 常驻且 Home 中含义不易发现

**状态：IMPLEMENTED；2026-10-05 targeted native PASS，完整 CAL-02 仍为 PARTIAL。优先级：P1。**

- Calendar 顶部把三个常驻 legend 合并成 **Sources · All / n of 3** disclosure；展开后保留真实筛选能力、
  来源形状与简短说明。
- 最后一个可见来源直接 disabled 并解释原因，避免“按钮可点但无响应”。
- Upcoming／Today 只保留紧凑形状；行的 tooltip／accessible name 写明来源与 sync state，`…` 菜单按需
  提供同一套 source key。颜色仍只是辅助，形状和文字承担主要语义。
- 原生已通过 compact disclosure、三项说明、筛选后的 **2 of 3** 与 Home source key；最后一个来源
  disabled 及完整三类 fixture 对账仍待 CAL-02 人工完成。

### CALENDAR-04：Sync 完成反馈与 conflict 版本完整性

**状态：IMPLEMENTED / NATIVE PASS；Q0–Q2 已由 release owner 确认完成。优先级：P0（完成）。**

- 只有全部 clean 才能显示 **Calendar sync complete**；conflict、unavailable、error、pending 均返回数量
  与下一步，Calendar 顶部 Sync 和命令使用同一结果文案。
- classification 读取当前 Markdown frontmatter，不依赖可能延迟的 metadata cache；等待 EventKit 和用户在
  conflict modal 做选择期间还要复核两侧版本，任何新修改都必须重新进入 review，不能覆盖。
- conflict modal 并排比较 Note／Calendar 的 Title、Time、Calendar、Location；两个选边操作权重相同，可 Cancel。
- conflict 禁止普通 editor／drag；只有按 Apple item ID 确认外部 event 已删除时才开放 Recreate／Detach。
  Calendar 未选择、抓取窗口未覆盖或 helper/read failure 必须给出对应恢复操作，不得把未知状态当成已删除。
  两轮连续冲突、已删除 event 的两条恢复路径及取消选择的防重复边界都写入 `manual-test-plan.md` 的确定性例子。
- EventKit exact ID 因跨 Calendar 移动／full sync 改变时，先按 stable external identity 在已选 calendars
  恢复；唯一候选才重绑，多候选或 external ID 缺失都停在 review，不能误报 deleted 或开放 Recreate。
- linked create 的 EventKit 写入失败时清理本次临时 pending note；同一 modal Retry 不得累计重复 note。
- protocol v3 的 read-only lookup 把 `occurrenceNotLocated` 返回为 absent data；Update／Delete 仍 fail closed。一个已删除
  occurrence 只进入本 event 的 unavailable recovery，不能把整轮或后续 Sync 锁在 read-failure loop。
- Vault-only／linked Markdown event note 有单独的 **Delete event note…**，经范围明确的二次确认后只使用
  Obsidian Trash；linked Apple event 保持不变。**Delete Calendar copy…** 使用另一份确认，只删除 Apple
  event 并把 note 留为 Vault only。Calendar-only event 也使用明确的 Apple Calendar 删除确认；三者不共用
  含糊的 Delete。Vault create／delete／rename 继续触发 Calendar cache refresh。
- destructive confirmation 必须展示本次具体对象：note trash 显示 **Selected event** 的 Title／Time／
  Note path，Calendar delete 显示 Title／Time／Calendar；同名、多日与相邻 occurrence 不能只靠 modal 标题
  让用户猜要删除哪一项。
- 每种 destructive action 都必须收到该动作专用的 exact confirmation；Calendar 删除在 commit 前重新读取
  exact occurrence 与 `externalModifiedAt`，note trash 在 commit 前逐字节重读 Markdown。版本改变时拒绝并
  refresh，不能删除用户刚修改的 event/note。
- Calendar delete 或 note trash 一旦已提交，当前 stale row 立即移除；后续 refresh 失败只进入可操作的
  Needs attention，不恢复旧格子、不重开旧 modal，也不重试 destructive mutation。commit 状态不确定时
  关闭 stale action path，并要求用户先到 Calendar 核实。
- refresh／Sync 进行中收到的新请求不能共享旧结果后直接结束；必须在旧 pass 成功或失败后排队完整重跑，
  并把任一 queued reconcile 请求提升到后续 pass。已提交删除期间的旧 pass 迟到结果不得复活已删除 row；
  queued pass 从当前 Vault／Calendar 状态重新分类真实剩余来源。
- action pending 时控件 disabled、modal 标记 busy，避免双击重复 mutation。plugin unload 会终止 EventKit
  helper child，并使 bridge 拒绝后续调用；lookup／note revalidation 后、commit 前发生 unload 时必须零删除。
  commit 已完成才 unload 时不得再启动 refresh，UI 仍按已提交状态收敛。
- Calendar editor／confirmation modal 现在统一登记，`onunload` 会关闭所有仍打开或 pending 的 Calendar
  action modal；modal action guard 让迟到 callback 不能继续 destructive action。原生 disable/reload smoke
  已确认无 stale button、Notice、孤儿 helper 或未处理 rejection。
- 历史 `0.2.0` 候选自动发布门禁已通过：841 / 841 tests、TypeScript、零 warning ESLint、production
  build 与 `git diff --check`；该证据只说明原候选，不替代 `0.2.1` 的重新构建与原生重测。protocol v3
  helper 的既有 release evidence 保留；最终 tag 附件哈希与 clean-vault 安装证据在冻结后单独记录。
- linked/read-only event 的字段与 Save 现在保持只读一致；仍可 Detach 或删除本地 note，不再先展示可编辑
  UI、提交后才以 Calendar 不可写失败。
- 原生已经通过 E.14 Recreate、E.15 Detach、E.16 Calendar 取消选择／恢复、Destination 显示、跨 Calendar
  移动、F.17–21，以及 Q0–Q2 的 final Sync、删除 CAS／Cancel／modal unload smoke；Week／Day 的 Pending
  sync 也不溢出。其余 race、refresh failure、token 与 note byte-CAS 由自动证据承担，不再要求人工故障注入。

<a id="backlog-calendar-05"></a>

### CALENDAR-05：Recovery 提示没有说明具体是哪条 linked note

**状态：PASS / CLOSED。优先级：P1。** 临时 Notice 继续提供即时
反馈；Calendar view 现在还会从持久的 linked recovery 状态渲染 title、状态与可点击的 **Review event**。

- 2026-11-16 `0.2.0` 原生重测发现：删除最后一条 recovery note 后数据删除正确，但 hidden summary 不再
  参与 CSS Grid 自动排布，Calendar host 因而落进第二个 `auto` row，第三个 `1fr` row 留空；日期主体
  空白且切换 Month／Week／Day／List 无法恢复。`0.2.1` 候选已把 topbar／recovery／Calendar 固定到命名
  grid areas，使 hidden summary 的 row 自然收缩而 Calendar 始终占据 `1fr` row。release owner 随后确认
  删除最后一条 recovery note 后 summary 消失、日期网格立即恢复，Month／Week／Day／List 与日期导航均
  保持可用；本项已通过首发门禁并关闭。

- 2026-10-12 原生 CAL-03 中，`CAL-03 Missing Does Not Block` 已 Detach 并移入 Trash，note 不再存在；
  再次 Sync 仍显示 `1 unavailable event`。Vault 与 EventKit 定向核对证明真正需要 recovery 的是更早的
  `CAL-03 Conflict Fixture – calendar`，不是刚删除的项。当项目在当前视图范围外时，临时 Notice 加 hover
  不足以让用户找到它。
- 用户文案不再使用容易被理解成“有事件还没同步下来”的 **unavailable event**；改为类似
  **1 linked note needs Calendar recovery**，并说明 Calendar copy 可能被删除、移动或所属 Calendar 未选中。
- Sync 后在 Calendar view 内保留紧凑的 review summary，至少显示问题项的 title 并提供 **Review event**；
  不要只依赖会消失的 toast 或必须 hover 才看到的 tooltip。未解决项在当前月／周范围外也必须可导航。
- 刚创建 linked event、用户没有修改 Calendar 时，只有 EventKit 的 `externalModifiedAt` 等链接 metadata
  变化不应被说成 **Calendar has newer changes**。安全门禁仍保留，但需区分真实内容改动与仅 metadata
  稳定化；后者应在创建流程中收敛，或使用不暗示内容冲突的准确说明。
- 2026-10-17 CAL-03 D 原生复测中，`CAL-03 Move Fixture` 在跨 Calendar 移动后准确更新为目标 Calendar，
  `event-source: linked`、`sync-state: clean`，OMD 与 macOS Calendar 均只有一条且没有红色 `!` 或
  **Recreate**；再次移动到 `Activity` 后仍满足这些条件，但每次 Sync 都继续报告
  **1 unavailable event**。Vault 搜索 `[sync-state:unavailable]` 与原始文字均无结果。需要核对 recovery
  分类的来源与生命周期：已恢复／clean 的移动项不得保留过期 unavailable 计数；若计数来自另一条 note，
  summary 必须显示具体 title 并能导航，不能让用户误以为刚移动的 clean event 仍然失败。
- 2026-11-15 候选新增 Calendar view 内的持久 summary；它直接读取当前 `plugin.calendarEvents`，不依赖
  会消失的最后一次 Sync Notice，也不受来源筛选或当前月／周范围影响。每项保留 `dir=auto` title、准确状态
  与 **Review event**，并复用现有安全恢复 modal。自动 selector／UI contract 已覆盖；仍需原生确认点击、
  隐藏 Linked 后入口保留、恢复完成后 summary 消失，以及窄窗／150%／深浅主题。

<a id="backlog-calendar-06"></a>

### CALENDAR-06：Upcoming 的来源说明不可读，跨日列表缺少日期

**状态：PASS / CLOSED。优先级：P1。**

- 2026-10-17 CAL-02 原生复测中，Upcoming 的 `…` 菜单虽然包含 **Event source key** 和三条来源说明，
  但它们被当作 disabled menu item 渲染成极低对比度灰字；用户实际判断为没有 source key。说明性内容
  不应借用 disabled action 的视觉语义，必须在深浅主题下保持普通可读对比度，并让键盘／辅助技术能够
  读出 Vault only、Calendar only、Linked 的含义。
- Upcoming 跨多个日期列出事件时，行内目前只显示 `ALL` 或时间，没有日期；用户无法仅凭列表判断事件
  属于今天、明天还是之后的某一天。保持紧凑布局，但至少用分组标题或简短日期标签表达日期，例如
  **Today · 15:00**、**Tomorrow · 09:00**、**Tue 20 Oct · 13:00**；all-day 与 multi-day 事件也要有
  明确且不误导的日期范围。
- 2026-10-21 原生 Home 已显示 **Tomorrow** 与更晚的具体日期；**Event source key…** modal 的 Vault only、
  Calendar only、Linked 三项普通文字可读，Escape 关闭后焦点回到 Upcoming 的 Options。仍只需补 timed
  跨日、all-day 多日、窄栏、150% 与深浅主题视觉对账。
- 来源 marker 继续保持轻量，不恢复常驻三项 legend；按需说明必须真正可读，日期信息不能只存在于 hover。
  验收覆盖 Today／Tomorrow／更晚日期、all-day、跨日 event、窄 Home widget、深浅主题、键盘与屏幕阅读器。
- 2026-10-18 候选把 **Event source key…** 改为可聚焦 action，打开可读说明 modal；Upcoming 行显示
  Today／Tomorrow／具体日期与全天范围，并按本地 civil date 处理全天 exclusive end。窄于 360px 时日期与
  标题分行。自动回归覆盖 Auckland／Los Angeles 边界、非法日期与窄栏；原生键盘 smoke 已通过，只剩
  timed 跨日、all-day 多日、窄栏／150%、深浅主题与屏幕阅读器说明的实景对账。
- 2026-11-16 release owner 确认 Q3 Calendar Core + UI 全部通过，包括 Today／Tomorrow／具体日期、timed
  跨日、all-day 多日、窄栏、150%、深浅主题、键盘与 VoiceOver；本项已通过首发门禁并关闭。

### CALENDAR-07：Recreate 在没有用户改动时立即报告 state changed

**状态：IMPLEMENTED / NATIVE PASS；CAL-03 E.14 已通过。优先级：P0（完成）。**

- 2026-10-17 CAL-03 E 原生复测中，用户已在 macOS Calendar 确认删除独立的
  `CAL-03 Recovery Fixture`；Sync 后目标准确显示 **CALENDAR EVENT NOT VERIFIED**，提示只有在确认
  Calendar 中确实不存在后才能使用 **Recreate…**。用户没有再修改 note、Calendar 或 Settings，但点击
  Recreate 后立即得到 **This event state changed after Recreate opened. Nothing was written; review the
  refreshed event.**，安全恢复流程因此无法进入预期的 Cancel／Confirm 验证。
- 保留真正的 compare-and-swap 门禁：确认框打开后若 note 内容、EventKit 候选、Calendar selection 或目标
  identity 真实改变，必须继续拒绝写入。修复应找出打开 modal／后台 refresh 自己改变 snapshot 或 action
  token 的原因；纯展示刷新、metadata 稳定化或同一 recovery 状态的等价重读不能制造假冲突。
- Recreate modal 打开时应显示准确目标 Title、Time、Calendar／Note path 与重复风险；Cancel 必须零写入。
  Confirm 前重新做 exact ID／stable identity lookup：找到任一候选则停止并要求 review，仍无候选时才创建
  恰好一条 event、更新原 note linkage，并在后续 Sync 保持 clean。若真实 CAS 失败，刷新后的目标与
  **Try again** 路径必须明确，不能只关闭操作后让用户重新寻找事件。
- 回归覆盖无改动 Recreate、modal 打开后的真实 note 修改、外部 Calendar event 重现、Calendar selection
  改变、重复点击、并发 Sync、metadata-only refresh、Cancel、plugin unload，以及已有旧 recovery 计数时的
  目标隔离；任何失败都不得创建 event 或改写 note。
- 2026-10-18 候选已修复 action 自己写入 pending 状态触发的假冲突，并冻结目标 Calendar 与完整 selection
  快照；确认前再次核对 exact／stable identity、note bytes、settings、generation 与 unload。EventKit upsert
  尚未开始时失效会精确回滚 staged note；upsert 已开始后的未知提交窗口保留 pending reconciliation note，
  避免制造无记录的 Calendar orphan。自动门禁为完整 818 / 818、定向 226 / 226、TypeScript、ESLint、build
  与 diff check；test-vault 已安装并 Force Reload。2026-10-18 原生复测确认 modal 显示准确 Title、Time、
  Target calendar 与 Note path；Cancel 零写入，Confirm 恰好重建一条 event，原 note path 不变，再次 Sync 后
  保持 linked／clean 且没有重复项。E.15／E.16 属于后续 Detach／Calendar selection 覆盖，不再阻塞本项。
- 2026-10-21 提交前并发审查又覆盖了一个真实一致性窗口：Recreate 的 EventKit upsert 在途时，full Sync
  可能已经把同一 pending note 收敛为 clean。最终 CAS 现在会重读 note，并只在 request、item、external、
  occurrence identity 与内容 `syncHash` 全部匹配时接受该并发完成；Calendar 只更新
  `externalModifiedAt` 等 metadata 也不会误删刚创建的 event。无法证明是同一写入时会保留 Calendar item
  与 pending reconciliation note，并要求先运行 Sync；不会回滚一个可能已提交的 EventKit create。pending
  note 已提交但 action 同时失效时，写入结果会回到 staging caller 做精确 CAS 恢复；plugin unload 则保留
  recovery record 且不再发布 override 或启动 EventKit。当前自动门禁为完整 **829 / 829**、
  Calendar／Home／runtime 定向 **255 / 255**、TypeScript、
  零 warning ESLint、独立 production build 与 `git diff --check`；test-vault 已重新安装并 Force Reload。

## Answer UX / 模型措辞方向

此方向独立于 UI-01–03 的 Settings 视觉整理；关注 Ask vault 答案如何把证据与建议清楚、自然地
呈现给普通用户，不改变 provider 选择或发送权限。

### ANSWER-01：用用户语言呈现原文事实与审慎建议

**状态：DONE / CLOSED（2026-11-24）。优先级：P2。**

**证据与背景：** AI-03 单来源问题的回答虽然正确区分了 `Source states` 与 `Model inference`，
但这两个标题暴露了内部校验术语，容易让用户误以为“1 source”和“model inference”代表两种
来源。回答还使用了 “A cautious planning inference is that …” 这类自我描述，而不是直接给出
有用、审慎的建议。测试笔记只写了 owner 是 Morgan；回答中的 “his” 也加入了未获证据支持的
性别假定。

**改进方向：** 保留内部结构化事实／推论字段、逐项来源引用和最终校验；只调整用户可见的标题、
空状态和模型措辞。例如把 `Source states` 呈现为 **From the note**（笔记明确写到），把非空的
`Model inference` 呈现为 **What this may mean**（这可能意味着什么）。若没有合理推论，不展示空的
推论分区或 `None.`。模型应直接写出带不确定性边界的建议，例如 “Consider coordinating the review
preparations with Morgan”，避免 “A cautious planning inference is …” 等元话语，以及原文没有
支持的人称、身份或背景假定。

**验收标准：**

- 单来源问题先给准确的原文事实，再给题目要求且有实际帮助的审慎建议；两者仍可被用户区分，
  但不出现 `Source states`、`Model inference`、`source_states` 等内部术语或原始 JSON。
- 没有合理推论时只显示有来源的答案，不出现空标题或 `None.`；题目明确要求推论时不得用隐藏分区
  来掩盖未回答问题。
- 每个实质性事实和建议仍紧邻本次检索来源的引用；复制结果与屏幕显示保持一致；本地与各获准的
  cloud provider 均遵守相同规则。
- 内部结构化输出、引用 allowlist、事实／推论分区校验及不合格答案拒绝展示的安全边界不回退；
  文案改动不改变逐题 preview、用户批准或 provider 路由。

**完成证据：** 屏幕与 Copy result 现在共用同一展示转换：单来源显示 **From the note**，多来源显示
**From your notes**，非空推论显示 **What this may mean**；带引用或 Markdown 包装的 `None`／`N/A`
等空推论也不再渲染，真实的否定性结论仍会保留。
桥接层仍要求内部 `source_states`／`model_inference` 结构与逐项引用，用户错误文案不再暴露内部字段名。
自动回归同时覆盖单／多来源、空推论、真实含引用的否定性结论、复制一致性、引用校验与无证据安全边界。

### ANSWER-02：OpenAI 模型可见不等于支持结构化回答

**状态：已实现自动修复，仍需 AI-04 有效 OpenAI key 原生复测。** OMD 后端现在负责精确的
provider／model 回答契约，Home 只消费检查结果；`gpt-4.1` 可按已验证 strict schema 进入 ready，
`gpt-4` 与未验证型号不会因出现在 catalog 中就成为 ready。Check setup 与发送前门槛都要求同一
provider／model 的检查仍有效，不会自动换模型或把 OpenAI strict schema 降级为 JSON mode。

**证据与背景：** 2026-09-14 人工测试中，OpenAI API 的 `gpt-4` 可被选择，但实际获批回答
返回 HTTP 400；同一 provider 改用 `gpt-4o-mini` 后成功返回有来源引用的答案。OMD Home 的
**Check setup** 当前只通过 provider catalog 核对模型 ID 是否存在，而 Ask vault 需要 OpenAI
Responses API 的严格 JSON schema 输出。OpenAI 的 [GPT-4 模型文档](https://developers.openai.com/api/docs/models/gpt-4)
将 Structured Outputs 标为不支持；`gpt-4o-mini` 的[模型文档](https://developers.openai.com/api/docs/models/gpt-4o-mini)
标为支持。实际 HTTP 400 的响应正文未读取或记录，因此具体被拒参数尚未独立确认；这里的
兼容性缺口由现有请求格式与官方模型能力共同证实，不能归因于本地 `bge-m3` 检索。

**验收标准：**

- OpenAI **Answer model** 和 **Check setup** 将“账户目录中可见”与“支持本插件的严格结构化回答”
  分开；已知不兼容的 `gpt-4` 不得被显示为可直接使用的 ready answer model。保留可见性时，
  在模型附近给出明确原因与可选的兼容模型引导，而不是等用户批准发送后才显示泛化的 HTTP 400。
- 不自动换成 `gpt-4o-mini` 或其他模型；更换模型后仍须重新 Check setup、展示逐题 preview 并由用户
  明确批准。未知新模型按可验证能力处理，不把 catalog presence 当作兼容性证明。
- 受控测试覆盖不兼容模型的预发送阻断、兼容模型的请求格式，以及其他 HTTP 400 的安全分类；
  不向 UI、日志或测试记录泄漏 key、Authorization header、provider response body 或证据片段。
- 用真实目录中有权限的兼容模型及合成笔记完成一次人工回答回归；完整结果应显示来源引用、
  正确 provider/model 和检索模式。此项通过前，不将 AI-04 的模型兼容性判为发布通过。

### UI-20：Answer provider 在关闭状态保持可读

**状态：已修复并通过隔离原生视觉复测。优先级：P1。** AI answers 的 provider 行现在给说明列和
控件列稳定的最小宽度；下拉框占满控件列。原生 Obsidian 在约 500px Settings viewport 下实测
select 为 189px，当前 **Ollama on this computer** 完整可读，页面没有横向滚动；宽面板为 564px。

继续保持原有 minimal Settings 排版，不固定整行高度，也不为单个 provider 写特殊宽度。后续新增
更长 provider 名称时，AI-00 仍需检查宽／窄面板、150% 字体、键盘 focus 与关闭状态；不能只在
下拉展开后确认 option 可见。

### ANSWER-03：区分本次 keyword fallback 与以后问题的默认检索

**状态：已修复并通过原生动作矩阵。优先级：P1。** 结果已经显示 **Keyword search** 时，恢复动作
不再写成容易被理解为“再次切换本次答案”的 **Switch to keyword search**。按钮现为
**Use keyword search by default**，title 明确它会关闭以后问题的 semantic search；点击后显示
**Keyword search is default**。如果持久设置本来就是 keyword-only，该按钮不渲染，只保留与当前
故障相符的 Install model／Open retrieval settings。

本次答案仍只执行一次；按钮不会重发问题、改变 provider 或安装模型。隔离原生复测确认 hybrid
开启时显示三个准确动作，关闭后重复渲染只显示 Install model（适用时）与 Open retrieval settings，
并在测试后恢复原设置。

### ANSWER-04：DeepSeek Pro 结构化答案不能把输出预算耗尽在 thinking

**状态：DONE / CLOSED。优先级：P0。** 后端自动回归与真实 `deepseek-v4-pro`／`deepseek-flash`
原生实网对照均已通过；两次结果都保留实际 model ID、完整结构与引用，没有静默 fallback。用户此前观察到 `deepseek-v4-pro` 返回
**stopped before completing**，而 `deepseek-flash` 成功。该安全错误表示流在完整结构化答案前结束；
结合 DeepSeek 当前默认开启高强度 thinking，以及 OMD grounded answer 的 1200-token 有界输出，
最可能的原因是 Pro 的 reasoning 消耗了可用输出预算。由于错误路径有意不保存 provider 原始正文，
不能把这一次历史请求断言为已确认的 `finish_reason=length`。

OMD 现在只对带 `output_schema` 的 DeepSeek 请求同时发送 JSON mode 与显式
`thinking: {type: disabled}`，把预算留给最终 JSON；普通非结构化请求不受影响。没有通过提高 token
上限掩盖问题，也没有自动改用 Flash。后端 1685 tests、Ruff 和过滤 AppleDouble 文件后的
`py_compile` 通过。最终原生回归已分别显示两个真实 model ID 与完整引用答案；历史的 Pro 失败仍保留为
修复前证据，不再把本项列为发布前待测。

### ANSWER-05：补全本地 embedding model 的首次使用与故障引导

**状态：DONE / CLOSED（2026-11-24；原生视觉 smoke 随发布候选执行）。优先级：P2。** 默认保存的 `bge-m3` 缺失时，当前 Settings 和 Ask 结果已经提供
明确的 **Install model**、**Use keyword search by default** 与 **Open retrieval settings**；下载只在
用户明确点击后开始，不允许页面加载、Check setup 或提问静默 pull。这个默认路径继续保留。

**修复前缺口：** 一键安装只允许经过审核的 `bge-m3`。如果缺失的是其他已保存 model（例如
`all-minilm:22m`），界面只提示在 Ollama 中手工安装，没有准确、可复制的下一步。Ollama 未安装、daemon
未启动、Ollama 可达但没有任何 model、只有 embedding model 而没有 text/completion model 等状态，也
没有形成连续的首次使用向导。用户容易把“用于 Vault 检索的 embedding model”和“用于本地回答／笔记
处理的 text model”误认为同一个模型。

**改进方向：** 根据实际检查结果只展示当前需要的一项主要操作，并说明完成后的下一步：安装或打开
Ollama、启动本地服务、安装推荐的 embedding model、刷新 catalog、运行 **Test semantic search**。对非一键
白名单 model，提供经过 model-id 校验的可复制 `ollama pull <model-id>` 命令或明确的 Ollama 操作说明，
但不得直接执行任意已保存 ID。始终同时提供 **Use keyword search by default**，说明关键词检索不需要
embedding model。若用户还选择 **Ollama on this computer** 作为回答 provider，另行说明需要一个
text/completion model；使用 hosted answer provider 时，不应误导用户安装本地回答模型。

**验收标准：**

- 覆盖首次未检查、daemon 无响应（跨平台不臆测“未安装”还是“未启动”，同时提供安装／启动路径）、
  零本地模型、缺少 embedding model、缺少任意非默认已保存 model、embedding-only、待测试、测试失败和
  已验证状态；每种状态显示准确原因、主要恢复动作和可返回的验证步骤。
- `bge-m3` 等审核过的推荐模型仍可在用户确认后由 Home 一键安装，并显示下载可能需要的时间／空间；
  其他 model 不静默执行、替换或下载。
- 安装或手工恢复后刷新 catalog，用户可直接运行 **Test semantic search**；只有真实 probe 成功且同一
  model digest 仍有效时才显示绿色已验证；重拉同名 tag、digest 变化或无法确认 revision 后回到待测试。
  失败状态不把 daemon、缺失 model、能力不兼容和 cloud-backed model 混为一类。
- Settings 与 Ask 的恢复文案、按钮命名和目标页面一致；窄窗口、150% zoom、键盘与屏幕阅读器流程可用。
- 引导清楚区分 embedding retrieval 与 text/completion generation，并保留 keyword-only 的无模型路径。

**完成证据：** Settings 现在按未检查、Ollama 无响应、零模型、缺失模型、能力不兼容、
cloud-backed、embedding-only、待测试、测试失败和已验证分别给出原因与主要动作；按钮统一使用
**Test semantic search**。审核过的 `bge-m3` 保留显式一键安装，其他安全 model ID 只提供可复制的
`ollama pull …`，含 shell 元字符、远程／cloud 暗示或异常长度的 ID 不生成命令。Ask 结果最多展示
当前恢复动作、**Open retrieval settings** 和 keyword-only 退路，避免重复或无后续路径的按钮。状态矩阵、
命令注入边界、缺失 text model 提示、digest freshness、安装后验证路径及既有 keyword fallback 均有自动回归。

### ANSWER-06：Ollama manual endpoint 支持安全的本机自定义端口

**状态：DONE / CLOSED（2026-11-24；跨平台默认安装 smoke 随发布矩阵执行）。优先级：P2。** Automatic
仍为 `http://localhost:11434`；Manual 现在只接受 `localhost`、`127.0.0.1` 或 `[::1]` 加显式有效端口。
合法草稿只在用户点击 **Save endpoint** 后生效；保存会立即清除旧 daemon／model readiness，再由
**Check setup** 验证新端口。初次渲染不显示虚假的“请重新验证”提示，无效草稿在输入时保持可见，
离开字段时才用一次 assertive announcement 提醒辅助技术用户。

**修复前缺口：** endpoint 文本框看起来允许手工配置，实际却只接受两个指向同一本机默认端口的
地址。标准 macOS、Windows 与 Linux Ollama 安装可正常使用，但自定义 `OLLAMA_HOST`、Docker 本机端口
映射、本地反向代理、部分 WSL 转发和 IPv6 loopback 用户无法表达其仍然位于本机的 Ollama endpoint。
例如 `http://localhost:9999` 曾在输入阶段被拒绝，既不能由 **Check setup** 给出准确的连接失败，也无法
用于 daemon fallback 的受控测试。

**改进方向：** Automatic 保持 `http://localhost:11434`。Manual endpoint 继续限制为 loopback，不允许
Vault evidence 被配置发送到局域网或远程主机；同时允许合法的本机自定义端口：

- `http://localhost:<port>`
- `http://127.0.0.1:<port>`
- `http://[::1]:<port>`

拒绝 LAN IP、任意域名、`0.0.0.0`、userinfo、path、query 与 fragment；不得跟随跳转到非 loopback
地址。保存前只执行有界 Ollama identity/capability probe，确认目标确实提供预期的 Ollama API；连接失败
应保留用户输入并由 **Check setup** 显示明确错误，不得自动改回默认端口、改用远程服务或静默发送任何
Vault 内容。`http://localhost:9999` 应能作为合法格式保存，再由 Check setup 报告无法连接。

如果产品最终决定只支持默认端口，则移除可编辑文本框，只显示 Automatic endpoint 与准确的只读说明，
避免制造“可自定义但实际不可配置”的预期。

**验收标准：**

- Automatic 的值和既有安全默认值保持不变；Manual 只接受三种 loopback host 表达与有效端口。
- URL 解析基于结构化 URL 字段而不是字符串前缀；拒绝 credentials、额外 path/query/fragment、混淆
  host、非 loopback 解析结果及向非 loopback 的 redirect。
- 标准端口、自定义 loopback 端口、IPv4、IPv6、Docker/WSL 本机转发分别有自动回归；macOS、Windows、
  Linux 至少完成默认安装 smoke test。
- endpoint 格式有效但 daemon 不可达时，**Check setup** 准确显示连接错误；embedding retrieval 可安全
  降级为 Keyword search，并且不会错误显示 **Install model**。
- 恢复有效 endpoint 后可重新 Check setup 和 Test semantic search；无效或不可达 endpoint 不会清空先前模型
  选择，也不会触发自动下载或远程 fallback。
- `manual-test-plan.md` 同步把 `localhost:9999` 视为格式合法但 daemon 不可达的自定义端口；另用 LAN
  地址验证输入阶段的安全拒绝，不再把 custom port 误写为 unsupported。

**完成证据：** Home 设置、Node Ollama client、enrichment contract 与 Python fallback bridge 对 Home
可配置的 endpoint 共用精确 host／port 契约；拒绝 HTTPS、缺失／越界端口、credentials、path、query、
fragment、混淆 host、LAN／远程地址。连接层禁用代理与 redirect，并在实际连接使用的 DNS lookup 中要求
所有返回地址都是 loopback；Python OMD 接受的本机 endpoint 同样在 connect time 固定为已验证的 loopback
socket address，推理、embedding、catalog 与 UI probe 共用该 transport。
旧版保存值末尾 `/` 会在加载时安全迁移，非法旧值回到 Automatic，模型选择不会被清空。Home 定向回归
与 OMD transport／runtime 定向回归通过；未执行 macOS、Windows、Linux 三平台各自的真实 daemon smoke，
该项保留在最终发布矩阵而非继续作为实现 backlog。


## 首次安装修复候选（0.2.3）

以下保留首次本地实现的现场日志与历史验收记录；它们不等于当前公开候选已完成全部验收。
本候选范围、安装方法和剩余发布门槛以 [首次安装 beta](first-install-beta.md) 为准。

### ANSWER-07：首次安装缺少本地回答模型时，提供明确的安装与复检引导

**状态：已实现，自动回归通过（2026-11-25）；待发布候选的原生首次安装复测。优先级：P1。**

**证据与背景：** 用户首次安装并下载 Ollama 后，界面提示 `qwen3:4b-instruct is not installed`，
但没有说明如何安装这个模型，也没有可执行的安装入口或步骤。用户无法从当前错误继续完成设置。
安装 Ollama 应用不等于已经安装本地回答模型；本项补充 ANSWER-05 的 embedding 引导，单独追踪
text/completion model 缺失时的恢复路径。错误原文来自用户反馈，尚未独立复现。

**改进方向：** 在缺失模型的提示旁直接解释还需下载所选模型，并提供明确的安装步骤或入口；
至少提供可复制的 `ollama pull <model-id>` 命令与终端操作说明，model ID 使用经过校验的当前选择。
完成安装后，引导用户刷新模型列表并重新运行 **Check setup**，形成从错误到可用的连续流程。

**验收标准：**

- 在全新环境中，Ollama 已安装但零模型、或仅缺少当前所选 text/completion model 时，提示同时显示
  缺失模型名称、原因及具体安装操作，不再停留在 `is not installed`。
- 安装引导与实际选择的模型一致；若所选 tag 无效或不可下载，明确说明并提供重新选择路径。
- 插件只复制安装命令，由用户在终端主动下载；复制成功不等于安装完成，不自动下载或换模型。
- 安装完成后可直接刷新列表并重新 **Check setup**；只有检查通过才显示 ready，安装失败时保留恢复操作。
- 文案清楚区分 Ollama 应用、本地回答模型与 embedding model；已完成的 embedding 引导不被误当成本项已解决。
- 首次安装回归覆盖零模型、仅有 embedding model、缺少所选回答模型、下载失败与安装成功后复检；
  在窄设置面板中，安装说明和操作保持可见、可读。

**本轮实现与证据（2026-11-25）：** 本地回答与写作模型复用同一个安全命令生成器，在目录已确认缺失时
显示准确的模型名、终端步骤、**Copy install command** 与 **Check setup**；服务不可达或模型能力不兼容
各自显示对应恢复状态。保留当前 model／provider，不自动下载或切换。`qwen3:4b-instruct` 已在官方
Ollama registry 核实为有效 tag。完整插件检查及新增回归通过；真实模型下载与窄面板原生视觉复测
保留在发布候选验收，不把命令复制成功当成模型安装完成。

## 首次安装与依赖引导

### INSTALL-01：Homebrew 安装被开发工具检查阻断，用户已安装 CLT 仍找不到 omd

**状态：CLI 安装／连接引导已更新（2026-11-29）；Homebrew／CLT 检测根因仍未独立复现，保留待复测。优先级：P1。**

**证据与背景：** 用户最初反馈下载／安装 OMD 时出现 `your command line develper tools is outdated`
提示（按用户转述保留），随后反馈还被要求安装“xcode build”并执行
`sudo xcodebuild -license accept`，认为安装步骤过多。整体安装流程精简另见 INSTALL-02。

**最新现场日志（2026-11-25，用户提供；保留关键内容，省略终端提示符）：**

```text
✔︎ Bottle yt-dlp (2026.10.26) Downloaded 5.5MB/5.5MB
✔︎ Bottle python@3.15 (3.15.2) Downloaded 20.3MB/20.3MB
✔︎ Bottle tesseract-lang (4.1.0) Downloaded 344.9MB/344.9MB

==> Installing omd from omd-local/omd

Error: Xcode alone is not sufficient on Tahoe.

Install the Command Line Tools:

  xcode-select --install

zsh: command not found: omd

zsh: command not found: omd

xcode-select --install
xcode-select: note: install requested for command line developer tools
```

**用户最新补充：** 用户明确说明已安装过 Command Line Developer Tools。因此本项应按“用户已安装
CLT，但当前 Homebrew 安装仍判定工具链不满足要求”追踪，不能直接归因为未安装 CLT。

**当前证据边界：** 安装入口已明确为 Homebrew 的 `omd-local/omd`；若干依赖 bottle 下载完成后，
在安装 OMD 阶段出现工具链错误，随后当前 shell 两次找不到 `omd`。依赖下载完成不代表 OMD 已安装
成功；`install requested` 只表明发出了安装请求，没有提供安装完成或版本验证结果。已安装 CLT 的
实际版本、macOS 具体版本、当前选择的开发者目录、完整安装命令与输出仍待采集；需核实检测失败的
原因，并区分 OMD 未安装成功与可执行文件未加入 PATH。现有日志不足以确认所有分发方式都需要完整 Xcode。

**改进方向：** 在安装前诊断实际使用的工具链，区分 CLT 缺失、版本不满足要求、开发者目录选择
及其他检查失败原因；根据结果提供具体恢复步骤。用户报告已安装时，应继续定位失败原因并验证
恢复结果，避免反复只给出同一个安装命令。完成 OMD 安装后确认当前 shell 能找到命令，再引导后续操作。

**验收标准：**

- 采集实际 Homebrew 安装命令、完整错误与系统／工具链版本，确认失败的具体检查，并建立可重复的复现步骤。
- 覆盖 Tahoe 下只有完整 Xcode、CLT 缺失／过旧，以及用户已安装 CLT 但检查仍失败的路径；依据实际
  检查结果给出恢复说明，不能将接受许可证或返回 `install requested` 视为依赖已全部就绪。
- 工具链恢复后有明确的继续安装／重试入口，并再次验证前置条件与 OMD 安装结果。
- 通过 `command -v omd` 与 `omd --version` 验证命令可发现且可运行；命令缺失时区分安装未完成与 PATH
  配置问题，并给出对应恢复指引，避免要求用户在未就绪时反复运行 `omd`。
- 安装文档与界面指引保持一致；在干净环境及已安装 CLT 的环境记录从依赖失败到安装验证成功的完整结果。

**2026-12-05 安装指引更新：** 当前指南使用已公开的同一 OMD `0.3.0b6` beta 后端，通过 Release／Homebrew 完成基础 Capture 和选装 DeepSeek；[精确源码版本与资产校验信息](first-install-beta.md#engine-release-provenance)另行记录。Home `0.2.3` 仍为插件候选；以下 11 月 29 日内容保留为历史记录。

**历史范围与剩余问题（2026-11-29）：** Home `0.2.3` 候选配合公开 CLI `0.3.0b5`，不提供独立
App／PKG 安装包。缺失引擎时显示 **Copy install steps**、**Install guide** 和 **Check again**；用户按
现有公开 Homebrew 路线在 Obsidian 外安装，再验证版本、`omd doctor` 和 bridge capabilities。
双语指南新增只读的系统／CLT 诊断及 PATH／自定义可执行文件恢复说明；不会自动安装开发工具、接受
许可证，也不把 `install requested` 当成完成。先前的独立分发探索已移出本次 PR，不能据此宣称解决
Homebrew 工具链问题。原日志与上述真实环境验收保留，待取得系统／工具链版本后继续定位。

### INSTALL-02：精简首次安装，减少开发工具与许可证等手动前置步骤

**状态：安装引导已整理（2026-11-29）；减少 Homebrew／开发工具前置步骤仍待后续方案与真实环境验证。优先级：P1。**

**证据与背景：** 用户连续遇到 Ollama 模型缺失、开发工具过旧，以及安装“xcode build”和执行
`sudo xcodebuild -license accept` 等要求，反馈“这里步骤太多了”。除 INSTALL-01 的具体报错恢复外，
还需审视首次安装的总步骤与依赖成本，降低普通用户开始使用 OMD 的门槛。最新日志又要求在
Tahoe 安装独立 Command Line Tools，之后两次找不到 `omd`；用户进一步明确 CLT 已安装过。
Homebrew 在下载 yt-dlp、Python 与 344.9MB 的 tesseract-lang 后才报告工具链问题，需评估将依赖
预检提前，减少无效等待。精简范围须覆盖依赖准备、安装、命令可发现性与首次可用的整个流程，
现场日志与用户说明见 INSTALL-01。

**改进方向：** 梳理当前安装链中哪些环节触发开发工具、源码构建和许可证要求；评估通过预编译
分发或预构建依赖减少本机编译的可行性。目标是尽量让基础使用无需安装完整 Xcode 或手动运行
管理员命令，并将可选功能依赖延后到实际启用时引导安装。

**验收标准：**

- 在没有预装开发工具的干净 macOS 环境记录从下载到首次可用的完整流程，明确每个依赖的来源与必要性。
- 给出最短推荐安装路径，减少独立下载、终端命令与跨应用操作；记录优化前后的手动步骤数量。
- 核实是否确需完整 Xcode、Command Line Tools 或许可证接受；可消除的前置步骤从基础路径中移除。
- 必须保留的前置要求在安装开始前集中说明，并提供完成后继续安装的明确入口，避免逐个失败才暴露依赖。
- 用干净环境验证安装成功、`omd --version` 可运行及基础使用流程；与 INSTALL-01、ANSWER-07 的恢复引导衔接。

**当前路径与剩余验收（2026-11-29）：** “安装插件 → 如需 Capture，按公开路线在终端安装 CLI →
Check again”；本地 AI 按需复制模型命令、在终端安装后 **Check setup**。插件可先测试 Home 与整理流程，
不必等待 CLI 安装成功。Homebrew 仍可能要求当前 Command Line Tools、Python 或转换依赖；本轮仅使步骤、
失败状态与继续入口明确，没有减少这些外部要求。引擎 PR 只整理 CLI 安装／连接文档，独立 App／PKG、
签名公证及专属构建锁不在当前范围，也不是插件提审门槛。保留干净 Mac 的实际安装步骤、CLT 故障恢复
与基础 Capture 验收；插件第三方 notices 和完整 npm audit 仍为发布检查项。
