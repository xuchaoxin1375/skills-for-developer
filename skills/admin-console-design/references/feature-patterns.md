# 控件、反馈与其他页面功能

本页记录 fable 的共享设计和其他页面，供[功能目录](feature-catalog.md)按需查阅。所有“保存/创建/检测”均需区分演示状态与真实业务；目标规则见[表单](forms.md)、[令牌](tokens.md)和[响应式与验证](responsive-a11y.md)。

## 源码定位

| 代号 | 入口 |
|---|---|
| P1 | [primitives](../assets/sources/fable5.1-high/src/components/ui/primitives.tsx) |
| P2 | [layout](../assets/sources/fable5.1-high/src/components/ui/layout.tsx) |
| P3 | [overlays](../assets/sources/fable5.1-high/src/components/ui/overlays.tsx) |
| P4 | [OverviewPage](../assets/sources/fable5.1-high/src/pages/OverviewPage.tsx) |
| P5 | [SettingsPage](../assets/sources/fable5.1-high/src/pages/SettingsPage.tsx) |
| P6 | [FormPatternsPage](../assets/sources/fable5.1-high/src/pages/forms/FormPatternsPage.tsx) |
| P7 | [DocsPage](../assets/sources/fable5.1-high/src/pages/DocsPage.tsx) |
| P8 | [ResponsiveLabPage](../assets/sources/fable5.1-high/src/pages/ResponsiveLabPage.tsx) |
| P9 | [index.css](../assets/sources/fable5.1-high/src/index.css) / [theme](../assets/sources/fable5.1-high/src/lib/theme.tsx) |

## 共享视觉和基础控件

| 功能 | 设计和交互 | 实现边界 / 入口 |
|---|---|---|
| 字体、层级、密度 | Inter 优先字体栈；正文与技术值分用 sans/mono；字号 11/12/13/14/16/20/28；圆角 4/6/8/12；页面/卡片/分隔层有语义映射 | 数字是原稿值；未证明 bundled 字体实际加载，缺字体会改变观感；原色对仍有缺口，P9 |
| 深浅主题 | light/dark 独立变量；system 跟随系统；颜色承担层级、品牌、动作、危险/成功含义 | 实际前景/背景须测，不能只看有 dark class；见令牌中修正起点，P9 |
| Button | primary/secondary/ghost/danger/danger-outline/link；32/36/44 三档；图标与文本一致间距 | loading spinner + aria-busy 并禁用；目标的按钮禁用语义和权限需接线，P1 |
| Badge / Toggle / Checkbox | 状态有文字及语义色；切换控件有当前态；选择支持部分态 | 组件外观不替代可访问名称及业务状态，P1 |
| Field | 可见 label、必填/optional、labelAside 计数、帮助或错误；错误文字与图标 | Input/Select/Textarea 按 id 推导描述 ID，但元素未必存在，关联需核对，P1 |
| 输入框 | 默认高 36，等宽选项、前后图标、禁用态、focus ring；TXT 等长文本用 textarea | 保留控件边框/密度/焦点视觉；原输入边框对比需修，P1/P9 |
| 页面区块 | PageHeader、Card、Alert、EmptyState、InfoTip、CollapsibleCard | 标题和状态概括在折叠后仍可见；错误/空态不能只复制静态文字，P2 |
| 重要动作说明 | 批量、外部请求、删除/覆盖等动作在按钮旁写清范围、请求量、耗时和副作用；InfoTip 用真实按钮，可聚焦、可点击固定，触摸屏可用 | 不用 `title` 作唯一入口；触摸目标与浮层避让按[交互规范](../../frontend-design/references/interaction.md#重要动作的信息入口infohint)，实体在 P2 |

## 浮层与反馈

| 功能 | 设计 | 触发、关闭和焦点 | 源码边界 / 入口 |
|---|---|---|---|
| Popover | portal、锚点下方 6px、左右至少 8px、宽不超 viewport−16、最大高度 | resize/scroll 重定位；点击外部关闭；Esc 回锚点；尝试自动聚焦首输入 | 首次 focus effect 可能先于 portal 挂载；定位未说明完整翻转避让，需验证，P3 |
| Menu | Popover 内 role=menu，选中/禁用态与分组 | 箭头循环 enabled items，Home/End；选择调用回调并关闭 | 没回调的菜单项不因此有业务功能，P3 |
| Dialog | 桌面居中，手机 bottom sheet；sm/md/lg 420/560/760；最高 92vh | portal、锁 body、捕获/恢复焦点、Tab 端点循环、Esc/遮罩关闭 | 无 background inert；嵌套浮层/滚动锁非统一管理。单个 querySelector 中 data-autofocus 并非优先级保证；危险动作初始焦点需修，P3 |
| Dialog footer | 宽屏右对齐，窄屏堆叠动作 | 同一操作的窄屏入口 | flex-col-reverse 的视觉/Tab 顺序问题需修，P3 |
| Toast | 桌面右下最大宽 380，手机左右留 16；图标、标题、描述、可选 Undo、关闭；最多显示 4 条 | error 为 alert、其他 status；error 8s、其他 5s | 无 hover 暂停/完整卸载计时器清理；Undo 必须真实恢复，P3 |
| reduced-motion | CSS 过渡时长降级 | 不应妨碍操作完成 | JS smooth scroll/自动宽度扫动并不会自动受 CSS 规则限制，P7/P8/P9 |

### 锚定气泡面板（工具栏筛选 / 显示选项）

工具栏筛选、显示选项等轻量非模态面板统一锚定触发按钮，复用共享外壳/定位逻辑，不各自实现一套绝对定位与箭头。

- **结构**：固定头部（标题、页签条或图标化操作栏）+ 唯一正文滚动区（`flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain`）+ 固定底栏动作；面板自身 `overflow: visible` 只用于箭头溢出，不形成纵向滚动；列表/字段区不嵌套滚动；窄屏底栏可折行、按钮保持在面板内。筛选值清单气泡采用项目统一固定高度（如 380px 示例，视口不足由锚定可用高度夹取），同页所有字段与加载/错误/无匹配状态保持同高；锚点与箭头已表明字段时头部不放重复标题，改为图标化分段操作（三态 `全选(N)`、反选、清空当前字段）或窄屏字段页签。搜索、操作栏、页签、底栏都在滚动区外固定，只有值清单滚动（`scrollbar-gutter: stable`），不得让搜索或全选/反选滚出视野；清单刷新、搜索变化（回顶）与清除回焦保持外框和滚动位置稳定。
- **几何**：触发按钮 `ref` + `aria-haspopup="dialog"` + `aria-expanded`，面板 `role="dialog"` + 可访问名称；桌面宽度上限按内容配置（显示选项 360px、固定字段筛选 520px、完整多条件筛选 560px），左缘优先对齐按钮并夹取在视口左右 12px；`<=640px` 相对工具栏卡片两侧 8px；按钮下方间隔 12px，空间不足且上方更大时翻到上方；12×12px 箭头指向按钮中心并夹取在气泡左右 18px 内、位于面板沿外；高度受按钮与视口/顶栏空间约束；`resize`/触发按钮或容器尺寸变化用 `ResizeObserver` 重算（rAF 合并），上方弹出固定下缘避免内容高度变化漂移。页面有推开式抽屉或并列侧栏压缩主内容时，可用右边界取抽屉/侧栏左缘并保持 12px 间距，必要时左移或收缩宽度，不提升 `z-index` 覆盖抽屉、不藏在抽屉下；抽屉/主内容宽度变化时同步重算。完整几何规范见 frontend-design 的 [弹窗与浮窗结构](../../frontend-design/references/modal-window.md)「锚定气泡面板」。
- **页签与底栏**：并列任务可用页签（显示列/列顺序/列宽）：默认首个、固定页签条、当前页签单滚动；`tablist`/`tab`/`tabpanel` + roving tabindex + 方向键/Home/End；页签专属恢复在底栏左侧、全局恢复与完成在右侧，说明用信息卡分点与键帽，320px 可折行且按钮不越界。
- **刷新稳定**：气泡内即时生效的勾选/切换若触发后台查询刷新，新结果到达前保留上一份数据；刷新中不得把候选清单回退为全量默认值、改变搜索框或操作栏的位置/数量，或把加载提示插入选项行之间；仅首次无数据的加载态可显示占位并禁用作用于候选的批量动作（以 `全选(…)` 等占位保留布局），错误态保留可勾选回退清单与重试，无匹配禁用全选/反选并显示明确文案，行位置、外框与焦点在刷新前后保持稳定。验收用延迟接口逐帧采样连续勾选、反选与快速多选，不以单次快网点击或稳定态截图替代。
- **行级快捷筛选与触屏**：值清单行在悬停或键盘 `:focus-visible` 时显示高亮“仅看此项/仅筛选项”快捷按钮并暂时隐藏计数，点击只保留该字段该值且一次写入；按钮不与 `<label>` 嵌套，鼠标点击后不靠 `:focus-within` 让它常驻；`hover: none` 的触屏提供常显或等价入口。
- **关闭与焦点**：非模态气泡默认支持点击面板外与按 Esc 关闭，不默认加遮罩或焦点陷阱；筛选（草稿/应用）点外/Esc 等同取消并丢弃草稿、不改生效状态/URL，取消/应用/Esc 回焦触发按钮；显示选项（即时生效）点外/Esc/完成/再次点击关闭并保留偏好，完成/Esc 回焦触发按钮；点外关闭不抢焦点；内部控件已处理的 Esc（如拖动取消，`defaultPrevented`）或焦点在其他已打开 `dialog`/抽屉内时不重复关闭；触发按钮自身点击只切换一次开合；打开另一气泡收起当前气泡。
- **布局位移与验收**：页面出现/收起筛选 chips、提示条、账号作用域条等导致锚点位移时，共享定位需观察触发按钮、容器及文档/正文尺寸变化（如 `documentElement`/`body` 的 `ResizeObserver`）并在下一帧重算翻转与视口夹取，不能等下一次滚动才修正；不得让面板超出视口或用提升 `z-index` 覆盖推开式抽屉。验收量测同页字段/状态的外框等高、长列表滚动前后操作栏/搜索/页签/底栏位置不变、加载/错误/无匹配不跳高、320/390 无横向溢出（字段页签在极窄宽度可转 2×2 网格）、桌面/窄屏/320px/矮视口宽度与箭头/上下翻转/水平夹取/视口内、正文唯一滚动与头尾固定、底栏边界、键盘与回焦；推开式抽屉打开时面板不越过其左缘且两者完整可见/可命中；点外与 Esc 关闭语义、焦点落点、内部 Esc 与触发按钮切换通过；可参考 `domain-dashboard` 的共享 AnchoredPopover/FilterPanel/DisplayPanel 与筛选面板实现。

### 行快捷操作气泡

表格行或卡片有多个单条快捷动作、且主标识（名称/域名/标题等）点击另有主操作时，用贴在主标识侧边的纵向操作气泡承接快捷动作；操作列保持可见的单个“⋯”按钮，不把多个图标横排撑宽操作列，也不让悬停成为唯一入口。通用触发、键盘与动作同源规则见 [交互规范](../../frontend-design/references/interaction.md#行与条目快捷操作气泡should)，表格按以下契约落地：

- **操作列**：保持共享固定宽度与粘右（沿用表格基线，示例 76px 宽、32px 按钮）、表头可见“操作”，每行仅一个“⋯”按钮（`aria-label="操作 {对象}"`、`title="操作"`、`aria-haspopup="menu"`、`aria-expanded`、`aria-controls`）。鼠标悬停按钮不自动展开；点击切换开合，`:focus-visible` 聚焦、`Enter`/`Space`、`↑`/`↓` 或触屏点按临时展开同一气泡；不改为多图标宽操作列，操作列不纳入列宽持久化。
- **气泡结构**：纵向列表（示例宽 248px、动作行高 36px、白底、1px 边框、8px 圆角、项目浮层阴影）；顶部提示行（如“点击打开详情，编辑名称”）+ 固定顺序的图标+文字动作，仅在提示行与动作列表之间保留一条 1px 分组分隔线，动作行之间不画分隔线、动作按钮不加边框。内容超出可用高度时只让内容区滚动；这是 `role="menu"` 的非模态临时浮层，不复用工具栏筛选/显示面板的三段式固定头尾与遮罩。
- **触发与关闭**：主标识悬停延迟打开（示例 150ms），移出后宽限（示例 180ms）供指针跨间隙移入气泡，移入保持；移出/失焦（示例 160ms）/点外/`Esc`/选择动作后关闭，纯临时态，不提供 pin 或持久化偏好。触屏不触发悬停；单击主标识先关闭气泡再执行原主操作（如打开详情抽屉）；已有 `dialog[open]` 时不弹出新气泡。气泡打开时对应行/卡片高亮，触发元素 `aria-controls` 指向气泡。
- **定位与回退**：复用共享锚定气泡外壳的 portal、关闭与重定位逻辑，扩展侧边放置：优先在触发元素右侧间隔约 12px 弹出（左侧箭头指向触发元素中心），右侧不足翻到左侧（右侧箭头），两侧都不足回退下方/上方并水平夹取视口；垂直居中并夹取在顶栏下方至视口底部，限制 `maxHeight` 仅内容滚动。气泡 portal 到 `body` 用视口坐标，不被 `.table-scroll` 裁剪；滚动/resize/触发或内容尺寸变化/布局位移时重算；推开式抽屉或侧栏打开时气泡右缘停在抽屉左缘约 12px，不覆盖也不被遮挡。320/390 窄屏回退上/下方且完整位于视口内。
- **动作同源与互斥**：气泡、行右键菜单、可见操作按钮、卡片入口与详情入口共用同一动作构造器、顺序、文案、图标、权限、禁用原因与处理函数；动态文案（如勾选态变化）实时同步。气泡与右键菜单互斥（打开右键菜单前关闭气泡）；禁用项显示原因并从键盘循环跳过，没有可用动作时不打开空气泡。气泡与右键菜单共用同一菜单渲染/键盘层，按形态分别定位：气泡复用共享 portal、视口夹取与推开抽屉右边界并扩展侧边/上下回退；右键菜单按指针位置翻转夹取且无箭头；不把工具栏筛选/显示选项的三段式 `dialog` 外壳套给 `role="menu"`，也不各写一套动作列表。右键菜单实现可参考 [表格工作台右键菜单](../assets/examples/table-workbench/src/table/RowContextMenu.tsx) 与 [指针定位](../assets/examples/table-workbench/src/lib/context-menu.ts)；主标识双语义与程序化回焦抑制见 [交互规范](../../frontend-design/references/interaction.md#行与条目快捷操作气泡should)。
- **验收**：桌面宽屏/窄屏、首末行与横滚后逐项验证：悬停延迟与宽限跨间隙、移入保持、移出/失焦/点外/`Esc` 关闭、点外不抢焦点、`Esc`/`Tab` 回焦触发且不重开；按钮悬停不展开、点击切换、键盘/触屏展开与禁用跳过；选择动作后关闭并执行正确；气泡不裁剪/不越出视口/不遮推开式抽屉，320/390 无页面横向溢出；打开前后行高、列宽、滚动位置与勾选/批量范围不变；气泡/右键菜单/卡片入口动作与禁用原因一致；提示行与动作列表之间仅一条分隔线，动作行无分隔线、按钮无边框。

## 概览与设置

| 页面功能 | 设计与操作 | 实际结果及边界 / 入口 |
|---|---|---|
| Nameserver setup | 主要设置卡、两个 NS 值和复制按钮、检查/注册商说明入口 | copy 未 await optional clipboard，仍总报成功；Check 只有 Toast，注册商按钮无处理；目标需真实读写/检测，P4 |
| Checklist / Traffic / Quick actions | 完成/待办清单，四个静态统计和四个快捷操作；主次分区 | 部分链接可导航；数据静态，Analytics 按钮无动作；不是监控系统，P4 |
| TLS / CNAME flattening | 每个卡片说明、选项与自己的保存区，dirty/saved 文案 | React state；无变化禁用 Save，保存更新本卡基线；不持久化/无 API，P5 |
| DNSSEC / Email obfuscation | 状态文字、开关与帮助，区别于分区 Save | DNSSEC 即时切换加 Toast；Email 为本地切换；不是真实安全配置，P5 |
| Danger zone | 页末危险卡；Pause/Remove 有后果说明和独立确认 | Pause→Toast 的 Resume 再给 Toast；无持久暂停；Remove 要精确输入 ZONE，完成提示明确 mock；不实际移除资源，P5 |
| 未实现的产品页 | 复用页头与 PlaceholderPage 说明 | DNS Analytics 和多数产品分组仅占位；不能从导航存在推断功能完备，见 App 路由，P4/P5 |

## 长表单与向导

| 功能 | 设计与流程 | 实现边界 / 入口 |
|---|---|---|
| Create 分区 | Basics → Origin → Performance → Security，再 Review；名称/域名、环境选择卡、tags、Origin 类型卡/条件字段、端口、TLS/cache/rate limit/WAF/bot fight/notes/同意 | 原说明“14 fields/4 sections”不宜当硬计数；按条件实际显隐，P6 |
| Tags / Notes | tags Enter/逗号/blur 加入、小写去重、最多 8；空输入 Backspace 删除末项；notes 500 字计数 | 输入机制与限制一同迁移，不只抄输入框样式，P6 |
| 右侧目录 | lg 右侧 240px sticky outline；分区错误徽章；IntersectionObserver 标当前节；点目录滚到分区 | sticky 容器和标题偏移一起移植；JS smooth scroll 需尊重 reduced-motion，P6 |
| 校验和 Review | blur touched、提交摘要、点击错误定位；最终确认信息与同意项 | IPv4 正则只匹配形状，未检查 octet 范围；首次错误聚焦同步时机需核对，P6 |
| 未保存条与创建 | 窄屏底部 sticky dirty bar；模拟 600ms 创建成功后清表单、滚顶部 | 无草稿持久化/beforeunload/站内 guard；clean 时 aria-hidden/移出视觉仍有可聚焦控件，需修；成功非真实创建，P6 |
| 三步向导 | Domain → Plan → Confirm；序号/连线/完成勾选；窄屏隐藏步骤文字；当前步可操作、未来步禁用、可回以前步骤；Back 保留域名/计划，换步 rAF 聚焦标题 | 最终摘要、说明和确认；无 API/忙碌/失败态；演示价非真实报价，P6 |
| 向导结束 | Add 提示成功并回起点；step/domain/touched 重置，plan 保留 | 不能宣称全部清空或草稿存储；资源未真实创建，P6 |

## 文档与开发预览工具

| 工具 | 设计与交互 | 使用边界 / 入口 |
|---|---|---|
| Design Guide | 内置 Markdown/GFM，文章卡片、文档名、前后篇；xl 右侧 240px 目录，窄屏顶端可折叠目录 | h2/h3 slug、滚动高亮、点击 smooth scroll；未知 slug 回首篇。原文属于来源，不能把旧自述验收当证据，P7 |
| Responsive Lab | 五条路由预览；single 或 390/768/1440 triple；宽度 280–1600 步长 1，320/390/768/1024/1440 预设；高度 560/720/900 | 真实 iframe CSS 宽度，transform 仅缩放显示；主题同步、hash 导航；`frame` 避免递归 Lab 入口，P8 |
| 自动扫宽与 dock | 260px/s 往返、速度 .5/1/2；Space 非输入区启停；宽屏可选 sticky dock | 注释说预设会暂停，但未见对应暂停逻辑；不能当自动验收或生产控制台功能；原稿 stored pinned 可覆盖“tablet Rail”标注，P8 |

共享控件应随所选单元按实际 import 取依赖；开发舞台和文档不必搬到生产。通用控件可靠性、真实资源设置与未保存保护是接线时的工作，不能从一套精致外观推断已经完成。
