# 表格工作台基线与组件契约

> 何时读：为后台数据表选标准档位、拆共享表格原语、核对完整工作台参考案例，或评审表格是否过重／过轻时。本页定义默认基线、分档原则、组件边界、状态与交互契约，以及综合参考案例的设计；视觉与查找细则仍按[表格](tables.md)、[表格能力分层](table-capability-layers.md)、[表格操作风格](table-operation-styles.md)、[筛选标准套餐](filter-presets.md)与[列头值筛选弹窗标准](filter-option-popover.md)。

- 状态：Implemented（已完成参考实现、验证与 admin-console-design 默认基线入口迁移；完整运行说明见[表格工作台综合案例](../assets/examples/table-workbench/README.md)）。

## 定位与分档

- **完整形态是高标准参考，不是每张表的必选全集**：本基线描述一套已验证的完整工作台表格及配套交互；页面按真实任务取用其子集，不因基线完整就给每张表装上批量、列偏好、双筛选和导出。
- **同一设计语言下的轻量退化**：轻量场景只省略不需要的能力及其状态、DOM、样式和持久化，不另写一套近似表格、私有单元格样式或“简化版”视觉。表格容器、表头/行高、发丝分隔、固定列宽与填充列、省略与完整值入口、空/载/错状态保持一致。
- **默认基线替换**：新建或改版后台表格默认以本页描述的完整实现作为视觉与交互基线；原 `fable`／`sonnet`／`gpt` 与 Cloudflare 实况表格材料保留为来源、参数对照与替代模板。项目明确选择其他模板时按其取值实现，并在交付说明记录差异。
- **抽象边界**：进入 skill 的规则与参考源码不包含具体项目名、业务字段、接口、状态徽标、权限、导出后端、存储键前缀或品牌令牌；这些由宿主注入或留在项目文档。
- **能力启用即验收**：档位是推荐起点；启用的能力必须满足对应契约和验收项，未启用的能力不渲染假按钮、禁用占位或空壳浮层。

### 四档起点

沿用[表格能力分层](table-capability-layers.md)的档位名称，并明确每档与本基线组件包的关系：

| 档位 | 适用场景 | 本档包含 | 可按任务纳入 | 默认不实例化 |
| --- | --- | --- | --- | --- |
| **基础表** | 只读预览、摘要列表、数据量受控的轻量页 | 语义化原生表格、基线视觉几何、共享表头与表头排序（按列语义配置可排序列、`aria-sort`、默认排序、方向切换与显式重置）、固定布局与基础列宽配置（精确列宽、填充列、`ColumnResizer` 及键盘/持久化协议）、表内横向滚动、空/加载/错误状态；分页时使用共享 `TableFooter` 吸底表尾（范围统计、每页条数、`TablePagination`） | 分页或虚拟化（按数据量；分页即复用共享吸底表尾）、简单搜索、固定只读摘要或固定顺序过程表在说明理由后关闭排序/列宽 | 选择列、批量条、行操作列、列显隐/顺序、筛选浮层、右键菜单、导出、触屏手势 |
| **查找表** | 日常管理列表，以查找和浏览为主 | 基础表 + 分页/结果计数（复用共享 `TableFooter` 吸底表尾）+ 一套主查找入口；按需保留列显隐 | 轻量列头值筛选或固定字段筛选、搜索框清空回焦、URL 查询还原、列显隐（按需） | 复选框与批量条、粘性操作列、完整 Display 面板、列顺序拖动、多字段底部抽屉、导出菜单 |
| **操作表** | 需要选择、批量变更、导出或审核的列表 | 查找表 + 原生选择框与三态全选、44px 粘性选择列、粘性操作列（有行操作时）、共享 `TableFooter` 吸底分页表尾、停靠在表尾上方的批量条（含清除选择与“反选当前页（N）”）、导出与范围说明 | 行右键上下文菜单、代理横向滚动条、跨页选择策略、部分失败与重试、导出拆分菜单 | 完整列顺序/列宽 Display 面板、双筛选入口、多字段窄屏抽屉、左滑手势 |
| **工作台表（完整参考）** | 列多、操作密集、需要列偏好、双筛选与完整导出路径的宽表 | 操作表 + 可调列宽与持久化、显示列/列顺序/列宽三页签 `DisplayPanel`、表头列顺序拖动、同一吸底 `TableFooter`（含可选顶部 `TableScrollbar` 槽位）+ 批量条停靠、行右键菜单、Excel 列头值筛与 Cloudflare 条件层按需组合、统一 chips/清除/重叠说明、计数 CSV 与筛选结果导出、真实窄视口模态底部抽屉与左滑等价入口 | 跨字段重叠说明、fresh／数据过期等业务说明、导出范围弹层、账号作用域条等宿主特性；行内编辑、版本冲突、虚拟化属于更高阶可选能力，按任务另读对应规则 | 没有业务理由的装饰性列、仅凭“完整”堆入未使用的能力、项目专属字段与接口 |

**分档约束**：

- 表头排序、表头字段分隔线与可拖动列宽属于所有带表头数据表的基础配置：基础/紧凑表同样默认复用共享表头/排序原语与基础列宽协议，按列语义配置可排序列，无排序语义的列保持普通表头、不渲染假排序按钮。只有固定只读摘要、以固定流程顺序展示且不可重排的只读过程表等确实不需要时，才在设计说明与交付记录中写明理由后关闭；关闭排序不保留假排序控件，关闭列宽不保留拖动提示。
- 分页表尾（`TableFooter`）是基础表配套组件：只要启用分页就使用同一吸底表尾，不因轻量档位回退为各页手写的普通底栏，也不等到操作表/工作台表才出现；弹窗、向导与内部限高滚动区默认不强制吸底，长表弹窗需要分页常驻时复用 `TableFooter` 以最近的内部纵向滚动容器为吸底判定 root（卡片进入该可视区后才启用、末尾归位、不遮挡表头；弹窗开关后重算），只需流内表尾可传 `sticky={false}`。
- 查找表不因使用列头值筛选就自动升级为工作台表；只需要搜索、计数、全选/反选和清除时，可只装配筛选栈的基础子集。
- 操作表不自动启用完整 Display 面板和双入口筛选；它们是工作台表的增强项。
- 工作台表可以在窄屏退化为同一任务模型的卡片或抽屉，不要求把桌面完整 DOM 压缩到窄屏。

### 宿主接入与适配

- **先落共享层再改页面**：把本页原语按宿主令牌、类名与图标组件落到项目内共享模块，再改业务页；多张表接入时先抽共享表头组装原语（选择列、排序按钮、列宽把手、列序拖动、操作列），页面只提供列配置、排序状态与单元格模板，避免各页重复拼表头。表头排序与列宽把手属于基础配置，即使基础/紧凑表也复用这套共享表头，禁止各页手写近似表头、排序按钮或私有列宽样式。宿主已有正本时先读宿主正本与现有原语，只按缺口读本页及相关 references。
- **令牌与控件映射集中处理**：示例使用 `--c-*`、`.data-table`／`.table-scroll`、按钮与图标适配层；宿主已有令牌与控件时逐项映射到共享表格样式（表头/行高、发丝线、列宽把手、列序拖动状态、显示选项气泡），保留宿主命名，不为套示例改宿主设计系统或复制示例页样式到业务页。
- **宿主兼容层放进共享模块**：旧列宽存储（如平铺 `{列 id: 宽度}`）、同一表按作用域切换列集合时分别保存偏好、`storageKey` 切换时同步重载、表卡 `overflow: hidden` 内锚定气泡改 `portal` 到 `body` 等差异，在共享模块内兼容并配验收，不在单页写私有补丁。
- **几何差异写清边界**：`76px` 操作列按图标操作设计；保留带文字的行操作时按内容定宽并在交付中记录与基线的差异。`44px` 行高是单行默认值；多行或列表字段选择单行省略并保留 `title`，或明确允许该列撑高行高，两种取舍都不能造成表头文案与把手重叠或单元格内容越界。
- **存量项目先试点再推广**：先接一张有代表性的表，在桌面与窄屏量测表头/行高（40/44/14px）、把手 `10px` 热区与 `2×20px` 短线、Esc 取消拖动、列序拖动不误触排序、显示选项关闭回焦、刷新持久化与旧存储迁移；修正共享层后再迁移其余表，避免全部改完才发现共享样式问题。

## 设计盘点

### 视觉与几何

- 表卡使用共享表面、1px 边框、8px 圆角与轻阴影；表体使用原生 `<table>`、`table-layout: fixed` 与 `width: 100%`。
- 表头高 40px、14px/500 字重；表体行高 44px、14px 正文；单元格左右内边距 12px、底边 1px 发丝线；表体默认无纵向网格线，仅表头可调列右缘保留 2×20px 发丝短线作为调宽提示。
- 选择列 44px、粘左；操作列 76px、粘右；两列背景不透明并跟随 hover／selected／active／context-target 状态。数据列与操作列之间用无宽度填充列吸收容器剩余宽度。
- 长 ID、URL、中文与徽标在单元格内容盒内单行省略或换行，完整值通过 `title`、展开或详情取得；单元格子元素不得越过单元格边界，表头文案与列宽把手矩形重叠为 0。
- 数值/时间使用等宽数字；可点击行有明确 hover，纯展示行不伪造浮起；选中态优先于 hover，行右键目标态有左侧强调条和背景。

### 布局与响应式

- 页面滚动为主，表格只在自身 `.table-scroll` 容器内横向滚动；容器可聚焦并带可访问名称，页面不产生横向溢出。页面级分页的多列宽表需要表头吸顶、纵横滚动条常驻且横向槽不被吸底表尾遮挡时，可选**表格独立滚动视口**（`.table-scroll` 同时承担纵横滚动，滚动条各占独立槽位，表尾位于滚动区外），规则与实现见[表格独立滚动视口与常驻滚动条](table-scroll-viewport.md)；其余表格保持页面纵向滚动 + 表内横向滚动。
- 宽表响应式先选机制：自动响应式卡片、共享 table/card 切换，或断点默认 + 手动持久化覆盖（未选择时窄屏默认卡片、桌面默认表格；用户点击后写入本地存储，显式选择在刷新与跨断点后始终优先于断点；非法值或存储不可用回退断点默认）。提供手动切换时在所有宽度提供可达的“表格视图 / 卡片视图”控件（可按工具栏容器宽度分档放在行内，或收进单行工具栏的“更多操作”底部弹窗；`fieldset`/单选组或 `aria-pressed` 按钮组，带图标与完整文字、当前态可辨、键盘可达，弹窗内选择后关闭并回焦“更多”按钮）；卡片样式不锁死在窄屏媒体查询内，窄屏单列、宽屏用响应式多列网格（如 `repeat(auto-fill, minmax(min(100%, 20rem), 1fr))`）；卡片摘要与展开字段保留可见键名/标签（`dt/dd`、显式键值行或范围前缀徽标），不省略 key 只显示裸值。视图切换与卡片显示密度（简洁/详细）分开存储：默认简洁，非法/受阻存储回退简洁；简洁卡片不内联展开，用详情面板承接更多字段（宽屏 `>800px` 推开式抽屉、窄屏 `≤800px` 模态底部弹窗，查看详情先退出面板再打开完整详情）；详细模式固定字段顺序展示全部业务字段与原始状态，忽略显示选项列显隐/列顺序，无展开入口但保留查看详情/复制。切换前把查询、选择、草稿、筛选/排序/分页与列偏好提升到共同宿主层；只挂载目标视图一套 DOM；切卡片后保留排序、列显隐/显示选项、卡片显示模式、全选或选择当前页全部、列筛选入口、分页与行操作的等价入口，并在所有宽度统一收进“更多操作”弹窗（不保留卡片顶部控制条或状态说明行；表格视图不渲染卡片专属分区/动作）。切换不写 URL、不额外请求、不重置页码或丢跨页选择；依赖卸载表头的锚定气泡随之关闭但保留已生效条件；桌面吸顶表头、代理横向滚动条与行右键菜单仅在表格视图启用。新增视图切换等常驻控件时同步做工具栏收纳：默认控制在一行内（`flex-wrap: nowrap`），按工具栏容器实际宽度分档（阈值实测，非法宽度回退紧凑，视口窄屏强制紧凑），主操作常驻、次要动作按档位决定行内或进“更多操作”浮层（桌面 >断点锚定气泡、窄屏 ≤断点原生 `<dialog>` 全宽底部弹窗，摘要/关闭、高度自适应且超限正文内滚；动作带图标/说明/计数徽标，点击先关闭浮层并回焦“更多”再打开对应面板/抽屉，见 [浮层与反馈](feature-patterns.md)），内联动作与弹窗项同源互斥、无内容时不渲染“更多”；≤800px 搜索可收为图标按钮 + 底部搜索弹窗，>800px 保留内联搜索；不因新增控件把工具栏堆成多行。
- 表卡需要限高内滚（单页受控列表、页内工作区或表格独立滚动视口）时，由滚动容器承担纵向滚动并设 `max-height`，`thead th` 在容器内 `position: sticky; top: 0` 且不透明背景；保持单一原生表头，不克隆表头或逐帧 JS 偏移。表格独立滚动视口按[独立滚动视口规范](table-scroll-viewport.md) 计算 `--table-scroll-max-height`（视口高度扣除固定顶栏、表尾/卡内批量条/边框、卡片下方页脚小尾巴、实际吸顶工具栏与底部留白，最小高度兜底，内容不足按自然高度），不把弹窗子表或无分页子任务列表强制改为独立视口；其余整页长列表仍以页面滚动和吸底分页表尾为主。
- 表尾吸底时保持视口底部：表尾是表格卡片的最后一个直接子元素，表卡用 `overflow: clip` 避免创建滚动容器；表尾 `position: sticky; bottom: 0`、不透明背景与底部安全区，滚到列表末尾后随内容归位。批量条停靠在吸底表尾上方并把高度写入 `--sticky-footer-height`；表尾顶部槽位可容纳代理横向滚动条行，采用独立滚动视口时由 `TableOverlayScrollbars` 把横向槽自动挂到同一槽位（表尾高度包含该槽位，批量条按其完整高度停靠，Toast 同步让位）；纵向滚动条底边按粘性表尾/批量条动态收口。窄屏表尾可换行，须实测不遮挡最后一行、横向槽与分页控件。
- 桌面锚定气泡与窄屏模态底部抽屉是两种明确形态：桌面默认宽 560px（条件面板）、320px（列头筛选，可调 280–720px）、360px（显示选项）；窄屏列筛选为全宽底部抽屉，无宽度把手和窄屏宽度持久化。
- 窄视口在真实视口直接进入移动布局，不依赖预览控制条切换；底部抽屉兼容 `100dvh` 与安全区，320px 无横向溢出。

### 交互与焦点

- 排序放表头并复用共享表头/排序原语，`aria-sort` 标在表头；所有带表头数据表默认启用（仅固定只读摘要或固定顺序过程表等在设计说明中写明理由后关闭）；可排序列由列语义决定，无排序语义的列保持普通表头，不渲染假排序按钮或禁用占位。默认排序、方向切换与显式重置按[表格](tables.md)的排序状态规则；服务端排序作用于全量结果并校验排序参数，不只排当前页；隐藏当前排序列时清除排序或明示“按 X 排序”；加载/错误保留旧结果或给出明确状态与重试。筛选漏斗、状态帮助、排序和列宽把手各有独立命中区，列顺序拖动忽略这些控件，拖动列宽/列顺序不误触排序。
- 列宽拖动实时预览、松手提交；大表可通过 `onPreview` 直接改 `<col>` 宽度与表格 `min-width` 做即时预览，松手再由 `onChange` 提交状态与存储；拖动中不触发整表重渲染或逐帧写存储，取消时用起始宽度恢复预览；未提供 `onPreview` 时允许 `onChange` 即时更新。方向键 8px、Shift 32px、Home 最小、End 最大、Enter 恢复默认、Esc 取消；双击列宽分隔线按表头与当前页已渲染行内容自适应该列（结果夹取到 min/max，保持焦点且不误触排序或列序拖动，双入口与禁用态见下文“列宽自适应”）；指针取消、丢失捕获、窗口失焦或页面隐藏恢复原宽度；触屏把手满足触控目标（`@media (pointer: coarse)` 可将热区扩到 16px 并保持视觉短线居中）或提供等价入口。
- 列顺序支持表头整格拖动与显示选项顺序列表双入口；触屏不启动表头拖动，使用上移/下移与显示选项。
- 非模态锚定气泡：点外和 Esc 关闭，不加遮罩与焦点陷阱；Esc/完成回焦触发按钮，点外关闭不抢焦点；内层菜单/说明先于面板处理 Esc；面板避让推开式抽屉。
- 模态底部抽屉：原生 `<dialog>` 提供背景 inert 与焦点圈定；初始焦点落在容器/标题而非关闭按钮；关闭后恢复先前焦点；Esc 先关内层菜单/说明再关抽屉。
- 更多操作浮层：桌面锚定气泡即时关闭并回焦“更多”后再执行目标动作；窄屏底部抽屉先关闭，退出动画卸载并回焦“更多”后再执行；排序/显示模式/视图切换等当前层内直接生效的控件立即更新状态并关闭浮层，待执行动作在新打开时清空；窄屏退出期间保留挂载、布局与宿主让位类（`data-state="closing"`、`pointer-events: none`），`animationend`+超时兜底后收尾；混合触发与视口分流见 [浮层与反馈](feature-patterns.md)。
- 卡片详情面板：宽屏 `>800px` 推开式非模态右侧抽屉（原生 dialog `.show()`，无遮罩/焦点陷阱，宿主 body 类让主内容让出抽屉宽度且可操作）；窄屏 `≤800px` 模态底部弹窗（`.showModal()`、拖动条、唯一正文滚动、底部操作可达、遮罩/Esc 回焦展开入口）。进入 280ms、退出 160ms，退出完成后再卸载或进入完整详情；减弱动效下回调顺序与终态不变。
- 左滑是增强手势：行内操作按钮始终在 Tab 顺序中，聚焦时自动展开裁剪层并用 Enter/Space 激活，操作后回焦该行复选框；不得仅靠 `tabindex=-1` 隐藏唯一入口。
- `prefers-reduced-motion` 下收敛或关闭过渡；焦点环可见，对比度与触控目标满足可访问性底线。
- 表格滚动容器可聚焦并带可访问名称；焦点环不能被表卡圆角与不透明表头/粘性列裁切或遮盖：优先内缩，支持 `:has` 时把外沿焦点环画在表卡上。

### 状态与反馈

- 空数据、筛选无匹配、加载中、请求失败与重试有各自文案和动作，不把无匹配写成无数据。
- 加载态可用与真实表格同表头、同列宽的结构化骨架行（行高稳定，不渲染可操作把手、复选框或假计数）；窄屏卡片提供同形骨架块，切换时避免布局跳动。
- 加载中禁用计数依赖动作（排序按计数、重复项/唯一项、导出计数），错误态不显示假计数并在恢复后可重试。
- 多处清除范围明确：搜索、条件层、各列头字段、窄屏分组抽屉清除范围不同；清除后保持面板/抽屉打开，按宿主约定回到第 1 页。
- 导出只在具备回调且结果数有效时出现；结果数为 0 或计数不可用时禁用并给出可见原因；禁止假导出、假进度和空壳占位。
- 长任务与写入成功/失败通过固定提示或 toast 反馈，不以整表重拉代替受影响行更新；不隐藏批量条与表尾重叠。

## 组件盘点

参考实现按“表格核心 / 浮层外壳 / 筛选栈 / 纯函数与模型”分层；每层都可独立取用，不为完整案例强行绑定页面业务。

### 表格核心与偏好

| 模块 | 职责 | 关键输入/输出 | 不承担 |
| --- | --- | --- | --- |
| `table-geometry` | 列宽夹取、默认宽度表、总宽与表头文案估宽 | `ColumnWidthSpec`、宽度值 → 夹取宽度/默认映射/`tableMinWidth`/`headerFitWidth` | 读取存储、React 状态 |
| `useColumnWidths` / `useTablePreferences` | 可独立使用的最小列宽状态；完整偏好控制器管理显隐、列顺序与列宽，含旧偏好迁移、平铺列宽兼容、`storageKey` 切换重载与重置；暴露 `defaults`（用于判断当前页签/全部是否默认）与 `resetColumns` | `storageKey`、列配置、可选列 → `prefs`、`defaults`、`visibleColumns`、set/move/reset 回调 | 业务字段、远端持久化、URL 查询 |
| `ResizableColgroup` / `FillerHeaderCell` / `FillerBodyCell` | 精确列宽 `<colgroup>` 与无宽度填充列成对协议 | 可见数据列、宽度表、前后固定列宽 | 列显隐、排序、筛选 |
| `ColumnResizer` | 列宽分隔线指针拖动、键盘调宽、Enter 恢复默认、双击优先触发列宽自适应（未提供回调时可回退恢复默认）、取消、可选 DOM 即时预览与可访问属性 | label、当前宽、min/max/default、onChange、可选 onPreview/onAutoFit、isLast | 持久化策略、变更其他列 |
| `column-fit` / `useColumnAutoFit` | 列宽自然宽度测量与自适应控制器：按表头与当前页已渲染数据行测量取最大、向上取整、夹取列 min/max 后调用偏好 `setWidth`；只测有渲染的可见列，不修改默认宽度或隐藏列 | 表格 ref、列规格、`setWidth` → `fitColumn(key)` / `fitVisible()`；可选共享测量 helper（如离屏自动布局测量） | 隐藏/卡片/加载禁用原因、业务列语义、持久化结构、表格渲染 |
| `useColumnOrderDrag` | 表头整格拖动排序：阈值进入、命中区排除、落点判断、边缘自动横滚、取消与误触 click 抑制、`aria-live` | `getLabel`、`onMove`、表头属性注入 | 持久化与业务列配置 |
| `ViewModeToggle` + `view-mode` / `useViewMode` | 两态视图切换按钮组（`fieldset` 分组、`aria-pressed`、图标+完整文字“表格视图 / 卡片视图”）与断点默认 + 显式选择持久化 hook：未保存偏好时窄屏卡片、桌面表格；手动选择写入本地存储并优先于断点；非法值与读写异常回退断点默认不阻塞 | `value`/`onChange`/`label`；`storageKey`、可选 `narrowQuery` → `viewMode`、`setViewMode`、`isNarrow` | 表格/卡片渲染、业务等价入口、URL 同步、数据请求 |
| `CardDisplayModeToggle` + `card-display-mode` / `useCardDisplayMode` | 卡片显示密度两态切换（简洁/详细，`fieldset`+`aria-pressed`）与持久化 hook：默认简洁，仅显式 detailed 启用，非法值或读写异常回退简洁，写入失败保留内存态 | `value`/`onChange`/`label`；`storageKey` → `cardDisplayMode`、`setCardDisplayMode` | 卡片业务字段派生、完整字段顺序、列表头等价入口 |
| `useToolbarTier` + `toolbar-tier` | 按工具栏容器 `clientWidth`（ResizeObserver）解析 compact/medium/wide 三档；阈值由宿主传入或按实测配置，非法/非有限宽度回退 compact；晚挂载节点在后续提交中同步 | 工具栏元素 ref、可选阈值 → 档位 | 视口媒体查询、动作清单与目标面板 |
| `planToolbarOverflow` + `toolbar-overflow` | 工具栏收纳决策纯函数：无附加分区且仅剩一个动作 → 回放行内（`inlineItem`）并隐藏“更多”；无动作无分区 → 不渲染“更多”；多个动作或带附加分区 → 保留更多弹窗 | 动作项数组、`hasSections` → `inlineItem` / `moreItems` / `showMore` | 渲染行内按钮（由 `ToolbarInlineAction` 承担）、具体动作实现 |
| `DisplayPanel` | 显示列 / 列顺序 / 列宽三页签非模态面板；页签键盘、恢复范围、焦点与播报；操作说明默认收起，标题右侧信息图标按钮切换展开并随页签切换内容；列宽页签列出当前宽度与范围，并提供每列“最适合”与顶部“全部自适应”：隐藏列标注“（隐藏）”且该列按钮禁用，全部自适应只改可见列，卡片视图/加载中禁用所有自适应入口并显示可见原因、禁用态不测量不改宽；底栏三动作均带图标（当前页签恢复、恢复全部默认、完成），全默认时恢复动作禁用 | 偏好控制器、列配置、可选列、可选 `fit` 控制器与 `fitUnavailableReason`、触发按钮 ref、onClose | 业务数据、表格本体渲染 |
| `TableFooter` | 吸底分页表尾容器：组合顶部可选 `scrollbar` 槽位（`TableScrollbar` 或由 `TableOverlayScrollbars` 自动挂入的横向槽）、范围统计、每页条数选择、额外操作与 `pagination`；基础状态为 `position: relative`，仅当 `sticky` 且卡片进入可吸底区域后追加 `table-footer-sticky` 才切换为 `position: sticky; bottom: 0`；不透明背景、底部安全区与窄屏换行；透传 `footerRef` 供 `useStickyFooterHeight` 测量 | `summary`、`pageSize`、`pagination`、`scrollbar`、`footerRef`、`children`、`sticky` | 分页数据请求、每页条数持久化、业务批量条内容、表格主体 |
| `TablePagination` + `pagination` | 首页/末页常驻、中间省略号、当前页、跳页输入与夹取；通常放进 `TableFooter` 的 `pagination` 槽位 | page、totalPages、onPageChange、label、disabled | 服务端分页请求、每页条数设置、表尾容器布局 |
| `TableScrollbar` | 轻量吸底代理横向滚动条（非独立滚动视口模式）：溢出显隐、与滚动容器双向同步；通过 `TableFooter` 的 `scrollbar` 槽位渲染在表尾顶部 | 表格滚动容器 ref、可访问名称 | 键盘焦点停靠、表格纵向滚动、独立视口的纵向/横向双槽 |
| `TableOverlayScrollbars` | 表格独立滚动视口：测量并渲染 16px 纵向/横向槽、步进箭头、按比例滑块与无溢出满轨淡显；指针拖动/点击/箭头直接写 `scrollLeft`/`scrollTop`，rAF 同步位移；按表头与粘性列写入 inset，横向槽 portal 到同卡片 `TableFooter` 槽位（无表尾回退 frame 行），纵向槽底边按粘性表尾/批量条动态收口，按视口预算写 `--table-scroll-max-height` | 滚动容器 ref、可访问名称（表格标签）、`TableFooter` 槽位、容器/工具栏/表尾尺寸变化 → 槽位与 CSS 变量 | 业务分页、选择、列宽算法、页面级纵向滚动条 |
| `useStickyFooterHeight` | 配合 `TableFooter` 的 `footerRef` 测量 sticky 表尾高度写入 `--sticky-footer-height`，供批量条停靠 | 表尾元素 ref → 高度与 setter | 表尾渲染、批量条内容 |
| `RowContextMenu` + `positionContextMenu` | 行/条目右键上下文菜单：portal、视口翻转夹取、键盘循环、禁用原因、关闭与回焦 | 坐标、目标标签、菜单项/分隔线、focusMode、onClose | 动作实现、权限判断、仅右键可见能力 |
| `SplitButton` / `Chip` / `Dialog` | 导出拆分按钮、可移除筛选摘要 chip、通用模态弹窗外壳 | 动作项、标签/回调、open/title/footer 等 | 具体业务导出、筛选状态、表单数据 |

### 浮层与外壳

| 模块 | 职责 | 关键输入/输出 | 不承担 |
| --- | --- | --- | --- |
| `AnchoredPopover` + `useAnchoredPopover` | 非模态锚定气泡：定位、箭头、水平/垂直夹取、推开式抽屉避让、滚动/resize 重算、Esc/点外关闭、三段式滚动区 | anchor ref、fallback ref、maxWidth、resize、label、onDismiss、blockDismiss、children | 遮罩、焦点陷阱、业务关闭语义 |
| `popover-position` | 锚定气泡水平位置的纯计算 | 视口、容器、锚点、边界、宽度配置 → left/width | DOM 测量 |
| `PopoverResizeHandle` + `popover-width` | 气泡右缘宽度把手与存储配置；拖拽、键盘、双击、Esc 取消、夹取与持久化 | 宽度配置、当前宽、preview/commit/reset 回调 | 业务筛选状态 |
| `FilterBottomSheet` | 原生 `<dialog>` 模态底部抽屉外壳：遮罩、拖动条、标题/关闭、唯一滚动正文、焦点圈定与回焦、Esc 分层请求；`closing`/`onExited` 支持保持挂载播放退出动画（`data-state="closing"`，animationend+超时兜底） | id、title、closeLabel、className、initialFocusRef、footer、onClose(reason)、onEscapeRequest、closing、onExited、children | 字段页签、筛选数据、手势 |
| `ToolbarMoreSheet` / `ToolbarInlineAction` | 工具栏“更多操作”底部弹窗：触发按钮常驻单行工具栏，承载按宽度分档收起的动作与附加控制；动作点击先退出、卸载回焦后再执行 `onSelect`，子分区承载排序/显示模式/视图切换；空内容不渲染触发按钮，`showTrigger=false` 可在隐藏触发按钮时保留已打开弹窗的退出过渡；`ToolbarInlineAction` 是单动作回放的行内按钮模板（图标/标签/计数徽标/可访问名与可选 `buttonRef`） | open、onOpenChange、items、triggerRef、triggerLabel/label/title、summary、triggerBadge、onBeforeOpen、showTrigger、children；item、buttonRef | 具体动作实现、业务分区字段、视口断点、单动作回放决策（由 `planToolbarOverflow` 承担） |
| `CardDetailPanel` | 卡片条目详情面板：宽屏（默认 `(min-width: 801px)`）推开式非模态右侧抽屉、窄屏模态底部弹窗；进入/退出动效、退出中保持 body 让位类、关闭回焦与延迟打开完整详情 | title、children、onClose、onOpenDetail、detailLabel、copyLabel、onCopy、closeLabel、pushQuery、pushBodyClass | 业务字段渲染、完整详情抽屉实现、卡片本体与网格 |

### 筛选栈

| 模块 | 职责 | 关键输入/输出 | 不承担 |
| --- | --- | --- | --- |
| `FilterConditionsPanel` + `FilterConditionChips` + `filter-conditions` | Cloudflare 完整版条件层：固定标题/AND-OR 切换、唯一滚动条件区、固定底栏、草稿/应用、chips 编辑/移除/清除 | 通用字段 spec、草稿、已应用数、focusConditionId、notice、change/apply/clear/close 回调 | URL 写入、查询接口、分页、业务摘要拼接 |
| 通用条件模型 | 字段配置、操作符枚举、草稿/生效规范化、摘要、键、重叠检测、URL/API 适配的宿主挂点 | 字段类型 text/enum、操作符集合、默认操作符、枚举选项、最大条数 | 具体业务查询实现 |
| `ColumnFilterPopover` / `FilterGroupTabsPanel` | 单字段列头气泡与多字段窄屏底部抽屉组合根；切换桌面锚定/窄屏模态、外层关闭与回焦 | 字段/组配置、选项、选中、排序/导出/加载/错误回调、窄屏标记 | 计数计算、URL 写回、真实导出 |
| `FilterSortBar` / `FilterOptionList` / `FilterOptionRow` / `FilterOptionBulkBar` | 表格排序条、搜索+选项排序、全选/反选/重复项/唯一项、说明入口、唯一滚动值清单、桌面悬停/聚焦“仅看此项”、窄屏左滑裁剪揭示 | 选项、选中、可见集合、加载/错误、窄屏、帮助/浮层状态、行事件 | 直接改表数据、发请求、修改其他字段 |
| `FilterPopoverFooter` / `FilterExportMenu` / `FilterHelpPopover` / `useFilterPanelOverlays` | 固定底栏、导出菜单、操作说明、内层浮层互斥与 Esc/点外分层、`aria-live` 摘要 | 清除范围、结果数、导出回调、计数可用性、禁用原因 | 后端导出管线、下载文件实现、其他字段清理副本 |
| `useSwipeRevealRow` | 窄屏左滑方向锁定、指针捕获、距离/速度吸合、`pointercancel` 恢复与一次 click 抑制 | enabled/open、actionWidth、onDragStart/onSettle、suppressClickRef | 行内容渲染、桌面隐藏操作、业务动作 |
| `filter-option-utils` / `filter-selection` / `filter-export` / `filter-values` | 过滤、原序/名称/计数排序、计数可用性、可选项、重复/唯一选择、批量选择、CSV 转义/BOM/CRLF/文件名、值序规范化与摘要 | 选项、查询、选中、计数、导出 payload | DOM、React 状态、网络请求 |

### 宿主页面职责

宿主页面负责数据与业务语义，不塞进通用组件：

- 列定义、业务字段渲染、单元格模板、行操作与权限、状态帮助内容。
- 数据源、分页/排序/筛选参数、URL/API 解析与序列化、计数口径（客户端内存或服务端 faceted 响应）、查询防抖与中文输入法保护。
- 选择策略（本页/全部匹配/跨页保留）、批量目标快照、确认与部分失败/重试、导出后端调用与 toast。
- 表格转卡片、工具栏布局、筛选 chips 行、页面文案与设计令牌映射。

### 组件关系

```mermaid
flowchart TB
  Host["宿主页面<br/>数据、列配置、查询/URL、选择、导出"] --> Prefs["useTablePreferences / useColumnWidths<br/>宽度、显隐、列序偏好"]
  Host --> Table["表格壳<br/>ResizableColgroup + Filler + ColumnResizer + 表头/行模板"]
  Prefs --> Table
  Host --> Display["DisplayPanel<br/>显示列 / 列顺序 / 列宽"]
  Host --> Fit["column-fit / useColumnAutoFit<br/>当前页自然宽度测量与夹取"]
  Display --> Fit
  Fit --> Prefs
  Display --> Shell["AnchoredPopover<br/>useAnchoredPopover + PopoverResizeHandle"]
  Pagination["TablePagination<br/>pagination 纯函数"] --> Footer["TableFooter 吸底表尾<br/>范围统计 / 每页条数 / 分页器<br/>顶部滚动条槽位（代理条或视口横向槽）"]
  Sticky["useStickyFooterHeight<br/>测量表尾高度"] --> Footer
  Host --> Footer
  Footer --> Bulk["批量条<br/>bottom = 表尾高度 + 12px"]
  Host --> Menu["RowContextMenu<br/>positionContextMenu"]
  Host --> FilterHost["筛选状态与 chips"]
  FilterHost --> Cond["FilterConditionsPanel<br/>FilterConditionChips<br/>filter-conditions"]
  FilterHost --> Excel["ColumnFilterPopover / FilterGroupTabsPanel"]
  Cond --> Shell
  Excel --> Shell
  Excel --> Sheet["FilterBottomSheet<br/>原生 dialog 模态"]
  Excel --> Options["FilterOptionList / FilterOptionRow / FilterOptionBulkBar<br/>FilterSortBar / FilterPopoverFooter / FilterExportMenu"]
  Options --> Swipe["useSwipeRevealRow"]
  Options --> Utils["filter-option-utils / filter-selection / filter-export"]
  FilterHost --> Utils
```

## 契约盘点

### 列模型与偏好

最小列规格：

```ts
interface ColumnWidthSpec<K extends string = string> {
  key: K;
  label: string;
  width: number;
  min: number;
  max: number;
  required?: boolean;
  sortKey?: string;
}
```

- 默认宽度按最终渲染表头文案（含动态后缀）使用 `headerFitWidth` 估算并留出内边距与把手安全区；最小宽度不得小于表头安全区。默认列宽是列配置基线，只由列定义和恢复默认动作决定；最适合列宽是按表头与当前页已渲染行测量、夹取 min/max 的一次性结果，通过现有 `setWidth` 写成具体像素，不新增“自动宽度”模式或持久化字段，也不覆盖 `width/min/max` 规格。完整概念见[表格](tables.md)的“列宽概念与术语”。
- 完整偏好对象按列 id 保存：`columns: Record<optionalKey, boolean>`、`columnOrder: allKeys[]`、`widths: Record<key, number>`；列序变化不让宽度跟随位置，隐藏列保留相对顺序。
- 读取损坏、未知或过期存储时回退默认并夹取宽度；旧偏好迁移有明确规则（如旧可选列顺序迁移到完整列序），不覆盖已有显隐与宽度。
- 控制器只暴露 `setWidth`、`setVisible`、`moveColumn`、`moveColumnTo`、`resetColumns`、`resetWidths`、`resetOrder`、`reset`、`defaults` 与 `visibleColumns`；所有重置范围在 UI 上有明确 title/说明。
- 列配置和默认/最小宽度由宿主集中维护，不在多个页面各写一套；存储键由宿主传入，不写死业务前缀。

### 状态归属

| 状态 | 归属 | 生命周期与持久化 | 变更入口 |
| --- | --- | --- | --- |
| 数据、分页、排序、查询/筛选参数 | 宿主页面/数据层 | 由宿主决定 URL/内存还原；查询变化按约定回第 1 页 | 宿主回调 |
| 选择集合、跨页策略、批量目标 | 宿主页面 | 查询变化按策略清空或保留并显示隐藏已选数；确认前冻结目标；启用当前标签页持久化时仅以版本化键把稳定 ID 写入 `sessionStorage`，恢复经批量校验裁剪、失败保留重试，不持久化仅看已选/筛选/视图，详见[表格选择作用域标准](table-selection-scope.md) | 原生 checkbox / 宿主回调 |
| 列宽、显隐、列顺序 | 偏好控制器 | 按表存储键持久化；损坏回退；重置分范围；最适合列宽写回具体像素值，不新增自动模式 | 列宽把手、显示选项每列/全部最适合与列头拖动、`DisplayPanel` |
| 条件层生效状态与草稿 | 宿主与条件面板 | 生效状态可写 URL；草稿深拷贝、确认提交、取消/点外/Esc 丢弃 | `FilterConditionsPanel` 回调 |
| 列头值筛选择 | 宿主页面 | 即时生效；关闭不回滚已生效选择；窄屏分组按配置清全部字段 | `ColumnFilterPopover` / `FilterGroupTabsPanel` 回调 |
| 选项搜索词、选项排序、当前页签、展开行、内层菜单 | 组件本地 | 面板打开期间保留；关闭重开重置默认；切换字段可保留搜索/选项排序 | 组件内部 |
| 列宽拖动、列序拖动、左滑偏移 | 组件本地瞬时状态 | 取消/失焦/`pointercancel`/页面隐藏恢复；不写入持久化直到提交 | 指针/键盘事件 |
| 导出结果与 toast | 宿主页面 | 导出中防重入；失败保留原筛选与重试入口；CSV 下载后释放对象 URL | 宿主回调 |

### 表格交互

| 能力 | 触发与结果 | 边界与失败处理 | 可访问与持久化 |
| --- | --- | --- | --- |
| 表头排序 | 所有带表头数据表默认复用共享表头/排序原语；可排序列由列语义决定并配置默认排序，点击切换方向，非默认排序提供显式重置；无排序语义列保持普通表头，不渲染假控件 | 服务端排序覆盖全量结果并校验字段/方向，不只排当前页；隐藏当前排序列时清除或明示“按 X 排序”；加载/错误保留旧结果或给出明确状态；拖列宽/列序不误触排序 | 列头 `aria-sort`；按钮/整格命中区 ≥24px 且可键盘操作；默认排序/方向/重置与界面、请求和结果一致；查询变化回第 1 页 |
| 精确列宽 | 拖动只改目标列；填充列吸收剩余宽度或总宽增加；大表可选 `onPreview` 直接预览 DOM，松手 `onChange` 提交；Enter 或底栏恢复默认，双击分隔线按当前页内容自适应 | min/max 夹取；指针取消/丢失捕获/窗口失焦/页面隐藏恢复起始宽度；`table-layout: fixed` | 把手 `role=separator`、方向键 8/32、Home/End、Enter 恢复默认与双击自适应、Esc 取消；按列 id 持久化 |
| 列宽自适应（最适合） | 显示选项列宽页签每列“最适合”与顶部“全部自适应”；双击表头列宽分隔线自适应当前列，结果与同列按钮一致，焦点留在分隔线且不误触排序/列序拖动；按表头与当前页已渲染数据行自然宽度取最大、向上取整并夹取到列 min/max 后通过 `setWidth` 即时提交 | 隐藏列标注“（隐藏）”且该列按钮禁用，全部自适应只处理可见列并保持隐藏列原宽度；卡片视图与加载中禁用自适应入口并显示可见原因，不测量不改宽（卡片视图不挂载表格分隔线，加载中双击分隔线共用同一可用性判断）；不随内容/筛选/分页自动重算；无可见表格或测量失败不写宽度 | 按钮可访问名含列名；结果更新当前宽度、表头/列组/表格 min-width 与 `aria-live`；320/390 面板内不越界；写入现有 `widths` 偏好，不新增存储键与默认值语义 |
| 列顺序 | 表头整格横向移动 ≥5px 进入拖动，显示落点并提交列序 | 忽略把手、帮助、筛选、链接、表单控件；拖动结束抑制一次 click；Esc/blur/pointercancel 取消；靠近滚动容器边缘自动横滚；触屏不启用 | before/after 视觉与 `aria-live` 播报；显示选项上移/下移为键盘/触屏等价入口 |
- **展示选项**：三页签：显示列、列顺序、列宽；默认显示列；即时生效；操作说明默认收起，标题右侧信息按钮切换展开/收起并随页签切换；列宽页签含当前宽度/范围、每列“最适合”与“全部自适应”（定义与禁用态见[表格](tables.md)）；底栏当前页签恢复（含恢复默认显示列）、恢复全部默认与完成均带图标 | 非模态点外/Esc 关闭，点外不抢焦点，Esc/完成回焦；页签专属恢复与全局恢复分开；全默认时恢复动作禁用；隐藏列保留相对位置；隐藏列“最适合”禁用、卡片/加载显示原因且不改宽度 | roving tabIndex + 左右/Home/End；信息按钮 `aria-expanded`/`aria-controls`；`aria-live` 播报（含最适合单列/全部结果）；恢复后焦点合理落点；`title` 写明恢复范围 |
| 分页 | 首页/末页始终存在，中间缺口用省略号，当前页 `aria-current=page` | 跳页只接受整数；非法/空恢复当前页不导航；越界夹取首尾；单页不显示跳页表单；`disabled` 统一禁翻页与跳转 | 输入有可访问名称与总页数提示；不把当前页当全量结果 |
| 吸底分页表尾与批量条 | 基础表起只要分页就复用共享 `TableFooter`（表卡内最后一个直接子元素）：`position: sticky; bottom: 0`、不透明背景、阴影与底部安全区，内含范围统计、每页条数与 `TablePagination`，表尾顶部 `scrollbar` 槽位可放轻量代理条 `TableScrollbar` 或由 `TableOverlayScrollbars` 挂入的独立视口横向槽；表卡片用 `overflow: clip`；卡片整块位于可视区下方时表尾保持流内 static，进入可吸底区域（最近纵向滚动容器或页面视口底部预留表尾与表头高度）后再启用 sticky，避免 `sticky bottom` 被夹到卡片顶部；内部滚动容器作为 `IntersectionObserver` root，弹窗开关后重算；批量条位于表卡片内表尾之前，`bottom: calc(var(--sticky-footer-height) + 12px)` | 无分页不渲染假表尾；弹窗/向导默认不强制吸底，长表弹窗需要分页常驻时复用同一 `TableFooter` 在内部滚动容器内吸底（末尾归位、可视区外保持流内、不遮挡表头/底栏），只需流内表尾可传 `sticky={false}`；滚动到底部/短表/窄屏均不遮最后一行或表尾；页面无横向溢出；采用独立滚动视口时另按[其验收清单](table-scroll-viewport.md#验收清单)验槽位唯一/避让与纵向收口 | `useStickyFooterHeight` 从真实 sticky 表尾测量（含 class 切换后重算，高度含槽位内横向槽）；翻页与每页条数可键盘操作；批量条有可访问名称与操作说明 |
| 吸底横向滚动条 | 仅 `scrollWidth - clientWidth > 1` 时显示，放在表尾顶部 | 双向同步 `scrollLeft`，差值 <1px 不写回避免回环；无溢出/切换卡片时隐藏且不占高；不改变原滚动容器的键盘与触控横滚 | 代理轨 `tabIndex=-1` 不新增 Tab 停靠，表格滚动容器保留焦点与可访问名；表尾高度变化自动计入批量条偏移 |
| 行右键菜单 | 右键行或 `ContextMenu`/`Shift+F10` 打开，作用于当前行 | 输入框、链接、表单控件与选中文本保留原生菜单；无可见入口的动作不进菜单；动作权限/禁用原因与可见操作同源；外部点击/滚动/resize/Esc 关闭并回焦（指针模式不抢焦点） | `role=menu/menuitem/separator`；方向键/Home/End/Enter/Space；视口内翻转夹取；不改行高/列宽/滚动/勾选 |
| 选择与批量 | 本页选择、当前筛选结果、已选集合分别明确；原生 checkbox 与 indeterminate；表头/卡片本页动作只切换当前页，文案与可访问名含“本页”与数量；确认前冻结目标；默认推荐批量模式：工具栏/更多操作常驻“批量操作”入口，复选框默认隐藏但 44px 选择列保留，精确指针悬停行/表头与键盘聚焦临时显示，批量态或已选常驻；零选中引导浮条；桌面批量条优先单行展示全部动作，空间不足自适应收进浮条内“更多”菜单（选择范围与收起仍可见）；跨页选择在批量模式内经“选择范围”菜单显式操作（桌面浮条内、窄屏操作菜单首项二级菜单；兼容模式可保留工具栏常驻入口） | 只读/无权限行禁用并说明；查询变化按策略清空或保留并显示已选总数/筛选内外/隐藏数；当前页无可选项或操作进行中禁用反选并说明原因；部分成功/失败/跳过可区分与重试；跨页快照失败或筛选变化保留原选择、丢弃过期响应并可重试 | 表头全选只作用于当前页可选行；反选只切换当前页可选项并保留其他页/筛选外已选；摘要显示 `已选 X（筛选内 Y · 筛选外 Z）`；不把当前页 ID 或“不在当前页”冒充全库/不在结果；复选框显隐不改变列宽/行高/横向位置；集合语义见[表格选择作用域标准](table-selection-scope.md) |
| 选择范围入口与菜单 | 默认推荐并入批量模式：工具栏/更多操作常驻“批量操作”入口，桌面在批量浮条内提供“选择范围”触发（动作收进浮条内“更多”时仍保持可见），窄屏在“操作”菜单首项进入二级菜单（零选中引导态可用、不持久化默认作用域）；兼容模式保留工具栏常驻按钮（与显示选项同档；中/宽档行内，紧凑/窄屏经“更多操作”且退出后锚定“更多”打开同一菜单）。受控锚定 `role="menu"` 菜单提供全选/取消当前筛选结果（同一动作两态）、反选本页/反选当前筛选结果、全部反选（M-Y，剩余未选数，行为同反选当前筛选结果；副说明扣除已选 Y 条并选中其余 M-Y 条）、仅筛选外已选时在全部反选之后的一步“仅选当前筛选结果（M）”；标签括号默认保持作用域总数（全部反选显示剩余未选数），副文案显示当前已选与操作结果 | 空结果/加载/失败/忙态对应项禁用；禁用时副文案位置显示内联可读原因，禁用项 `aria-disabled` 保留可聚焦；请求中防重复；打开其他面板/筛选或视图变化关闭菜单；窄屏动作菜单与二级菜单不同时存在 | 触发按钮 `aria-haspopup="menu"`/`aria-expanded`/`aria-controls`；打开聚焦首项，方向键/Home/End（含可读原因的禁用项），`Esc`/动作回焦触发按钮（批量浮条内回该按钮；窄屏二级菜单回“操作”；兼容模式从更多打开回焦“更多”），点外/Tab 失焦关闭不抢焦点；菜单 portal 翻转夹取不裁剪；同一张表不重复两套入口 |
| 批量操作浮条（选择停靠条/批量条） | 存在已选集合时停靠在表尾上方；选择类动作固定包含“反选当前页（N）”与“清除选择”，再放宿主批量动作；反选按钮使用 `swap` 类图标并带当前页可选项数；批量模式下桌面浮条内提供“选择范围”触发，宽度足够时行内展示全部动作，空间不足时自适应把动作收进浮条内“更多”菜单并保持摘要/选择范围/更多/收起单行紧凑居中，引导态保留“选择范围”并隐藏“清除选择/仅看已选/异常恢复重试”，动作按原顺序禁用并说明“请先选择对象”，附可访问“收起”；不常驻动作上限原因；术语、复选框显隐、主题化磨砂材质、回退与内嵌形态见[批量操作浮条](bulk-action-dock.md) | 当前页无可选项或操作进行中禁用并说明原因；反选不得清除其他页或筛选外已选；整页取消且无页外已选时批量条收起（手动取消全部勾选按是否经入口开启回到引导或隐藏，清空/成功清空复位引导）；失败/部分成功保留原选择策略；超限原因只在对应动作悬停/聚焦/点击时以锚定气泡显示；不静默依赖系统透明效果 | 按钮文案/`title` 明示范围；批量计数与筛选内外摘要同步；入口 `aria-controls`/`aria-expanded` 关联浮条，收起/清空回焦入口或“更多”；不另建第二套批量条或一次性样式；回退主题实色与独立 Toast 令牌同样验收 |

### 浮层、筛选与导出

| 区域 | 契约 |
| --- | --- |
| 非模态锚定气泡 | 触发按钮提供 ref、`aria-haspopup="dialog"`、`aria-expanded`；面板 `role="dialog"` + 可访问名；默认下方 12px，下方不足且上方更宽时翻转；水平夹取视口与推开式抽屉左缘 12px；`<=640px` 相对工具栏卡片两侧 8px；通过定位祖先绝对定位或视口固定定位降级；捕获滚动、resize、`ResizeObserver` 观察锚点/容器/文档；Esc 对 `defaultPrevented`、输入法组合、其他已打开 dialog 让行；内部控件 Esc 优先由 `blockDismiss`/内层处理。 |
| 禁用动作原因气泡 | 单项动作因单次上限/前置不满足而禁用且不影响其他操作时，按钮保留 `aria-disabled` 可聚焦与防误触发；悬停/聚焦/点击显示共享锚定 `role="tooltip"` 气泡（含限制值、对象、下一步），仅一个且可被 `Esc`/移出/失焦/点外关闭，不执行原动作；自定义气泡存在时移除同内容原生 `title`；portal、翻转夹取、优先不遮触发控件与批量条/表尾/最后一行/Toast，换行批量条可锚定稳定容器；不常驻批量条摘要或全局通知 | 原因/辅助文字保持可读对比度，不靠整项 `opacity` 压暗；其他未超限动作仍可用；细则见[浮层与反馈](feature-patterns.md#禁用动作原因气泡)与[表格选择作用域标准](table-selection-scope.md) |
| 模态底部抽屉 | 原生 `<dialog>` `showModal()`；`aria-modal` 与标题关联；背景 inert；初始焦点容器/标题；关闭/遮罩/Esc 回焦先前触发元素；遮罩点击按视口外坐标判定；`onEscapeRequest` 供内层菜单/说明先消费 Esc；全宽贴底、`height: min(660px, calc(100dvh - 24px))`（可按宿主令牌调整）；不保留窄屏宽度持久化。 |
| 气泡宽度把手 | 右缘 `role=separator`；拖动预览、松手提交、方向键 8/32、Home/End、Enter/双击恢复、Esc 取消；拖动期间不触发外部点击关闭；`<=640px` 隐藏把手；按存储键保存，读取非法值回退默认并夹取。 |
| Cloudflare 条件层 | 字段配置驱动 `text`/`enum`；字段切换重置操作符与值；枚举显式选择；最多 5 条至少 1 行；空值行忽略；无有效条件 Apply 禁用并说明；只显示一条时不显示 AND/OR 切换；草稿修改不写生效状态；Apply 或非 composition Enter 提交；关闭/取消/点外/Esc 丢弃草稿；chips 文本编辑与独立移除为两个可聚焦控件；清除全部只清条件层不清搜索。 |
| Excel 列头值筛 | 选项 `{ id, label, count?, disabled?, disabledReason? }`；搜索匹配 label/id 忽略大小写并回到顶部；选项排序为原序（严格保持传入顺序）、名称、计数三态，再次点击反转，计数不可用禁用；可见未禁用项才参与全选/反选/重复项/唯一项；搜索外已选保留；重复项为计数 >1、唯一项为计数 =1；行级“仅看此项”只保留该字段该值；桌面悬停/键盘聚焦行内展开并推开计数保持可见；窄屏行高 44px，左滑裁剪揭示蓝层不向内容下方透色；清除按配置范围（列头当前字段、窄屏分组全部字段）并保持打开；即时生效，关闭不回滚。 |
| 双入口组合（启用时） | 搜索 `q` AND Excel 列头层 AND Cloudflare 条件层 AND 其他视图条件；同字段两层约束取交集；统一 chips 与清除范围，各层清除只清自身；同字段重叠显示 `role=note` 说明；URL/API 同时表达两层，严格校验非法参数；分面计数只排除当前列头字段自身选择，条件层始终参与；窄屏提供互斥可达的“条件筛选/列筛选”入口并各自回焦。 |
| 筛选状态与禁用原因 | 首次加载显示加载文案并禁用批量/计数动作；错误显示重试并保留可勾选兜底清单，不伪造计数；空字段与搜索无匹配文案分开；加载/错误/空/无匹配时外框高度、头部、搜索、底栏位置稳定，只有值清单滚动；导出菜单项在无回调、结果数为 0、计数不可用时禁用并说明原因。 |
| 导出 | 计数 CSV：UTF-8 BOM + CRLF + `value,count` 表头，按传入选项原顺序，正确转义逗号/引号/换行，文件名包含来源/字段/运行时间戳且由宿主配置前缀；导出计数保持面板打开。导出筛选结果只调用宿主回调（直接导出或打开范围弹层并预选当前筛选），不新建后端接口，不复制导出列/格式规则。 |
| 左滑与等价入口 | `touch-action: pan-y`；横向移动 >6px 且横向为主才进入拖动并对行捕获指针；左拖最大操作宽（示例 84px），右拖可关闭；松手按半程或速度（示例 ≥0.35px/ms）吸开；`pointercancel` 按拖动前状态恢复并抑制一次 click；一次只展开一行；关闭时裁剪层宽度立即归 0；按钮常驻 Tab 顺序，聚焦自动展开，Enter/Space 激活后回焦复选框。 |

### 焦点回焦矩阵

| 场景 | 结果 | 焦点落点 |
| --- | --- | --- |
| 非模态气泡 → Esc / 完成 / 明确应用或取消 | 关闭或提交；筛选草稿按模型处理 | 回触发按钮 |
| 非模态气泡 → 点击外部 | 关闭；已生效偏好/选择保留，草稿丢弃 | 不抢焦点，留在实际点击目标 |
| 选择范围菜单 → Esc / 选择动作 | 关闭并执行动作（禁用项不执行） | 回触发按钮（批量浮条内触发回该按钮；窄屏二级菜单回“操作”按钮；兼容模式从“更多操作”打开回“更多”按钮） |
| 选择范围菜单 → 点外 / Tab 或焦点移出 | 关闭；已选按动作结果保留 | 不抢焦点，保留自然焦点 |
| 禁用动作原因气泡 → Esc / 失焦 / 移出 | 仅关闭气泡，不执行动作 | 焦点留在或回到触发按钮（点外不抢） |
| 气泡内层菜单/说明 → Esc 或点外 | 只关内层 | Esc 回对应内层触发按钮；点外不抢 |
| 模态底部抽屉 → 完成 / 关闭按钮 / Esc / 遮罩 | 关闭；即时选择已生效 | 回打开它的触发按钮（表头漏斗或“列筛选”） |
| 模态底部抽屉 → Esc 且内层菜单/说明打开 | 只关最内层 | 回对应内层触发按钮，抽屉保持打开 |
| `DisplayPanel` 页签恢复后按钮禁用 | 偏好重置完成 | 焦点转到当前激活页签 |
| 右键菜单 → Esc / 选择动作 / 点外 | 关闭菜单 | Esc/动作回打开前焦点或菜单调用方约定；点外不抢 |
| 列宽/列序拖动中 Esc/取消 | 恢复拖动前状态 | 保留在当前把手/表头 |

### 响应式与降级

- 关键断点、抽屉高度、列宽默认/边界、行高与触控尺寸均可通过宿主配置或令牌覆盖；示例默认值仅作参考。
- 页面无 JavaScript 或布局 API 不可用时：`AnchoredPopover` 回退固定布局，`TableScrollbar`/`TableOverlayScrollbars`/`useStickyFooterHeight` 安静降级（保持原生滚动与分页可用），筛选与表格主数据仍可操作。
- 深色主题、缩放 200%/400%、窄视口 320px 与 `prefers-reduced-motion` 纳入交付前检查；无浏览器实测时明确标记未验证，不写成通过。

## 综合参考案例设计

已落地：[表格工作台综合案例](../assets/examples/table-workbench/README.md)（`../assets/examples/table-workbench/`）。案例是完整可运行、可复制拆分的 React 19 + TypeScript 综合参考，不是归档快照，也不是发布 npm 包。

### 目录规划

```text
table-workbench/
  package.json
  tsconfig.json
  vite.config.ts
  index.html
  README.md
  src/
    lib/
      table-geometry.ts
      table-preferences.ts
      pagination.ts
      filter-condition-model.ts
      filter-conditions.ts
      filter-option-utils.ts
      filter-selection.ts
      filter-export.ts
      filter-values.ts
      popover-position.ts
      popover-width.ts
      context-menu.ts
      use-column-widths.ts
      use-sticky-footer-height.ts
    table/
      TableParts.tsx
      TableFooter.tsx
      ColumnResizer.tsx
      column-fit.ts
      use-column-auto-fit.ts
      useColumnOrderDrag.ts
      DisplayPanel.tsx
      TablePagination.tsx
      TableScrollbar.tsx
      RowContextMenu.tsx
    overlays/
      AnchoredPopover.tsx
      useAnchoredPopover.ts
      PopoverResizeHandle.tsx
      FilterBottomSheet.tsx
      Dialog.tsx
    filters/
      FilterConditionsPanel.tsx
      FilterConditionChips.tsx
      ColumnFilterPopover.tsx
      FilterGroupTabsPanel.tsx
      FilterOptionList.tsx
      FilterOptionRow.tsx
      FilterOptionBulkBar.tsx
      FilterSortBar.tsx
      FilterPopoverFooter.tsx
      FilterExportMenu.tsx
      FilterHelpPopover.tsx
      useFilterPanelOverlays.ts
      useSwipeRevealRow.ts
    ui/
      Icon.tsx
      Chip.tsx
      SplitButton.tsx
    styles/
      table-workbench.css
    demo/
      App.tsx
      DemoTable.tsx
      main.tsx
      demo-data.ts
      demo-export.ts
      demo.css
      hooks.ts
  tests/
    table-geometry.test.ts
    pagination.test.ts
    filter-option-utils.test.ts
    filter-export.test.ts
    filter-condition-model.test.ts
```

### 源码抽象映射

| 生产实现模块 | 案例模块 | 抽象调整 |
| --- | --- | --- |
| 表格几何、列宽 hook、偏好控制器 | `src/lib/table-geometry.ts`、`table-preferences.ts`、`src/table/TableParts.tsx`、`ColumnResizer.tsx` | 保留纯函数与控制器 API；移除业务列配置、固定存储键与旧业务迁移；旧偏好迁移（`optionalOrder`、可选平铺列宽 `migrateFlatWidths`、`storageKey` 切换重载）作为可选参数/示例。 |
| 视图切换与卡片密度 | `src/lib/view-mode.ts`、`src/lib/use-view-mode.ts`、`src/table/ViewModeToggle.tsx`、`src/lib/card-display-mode.ts`、`src/lib/use-card-display-mode.ts`、`src/table/CardDisplayModeToggle.tsx` | 纯函数解析断点默认与显式偏好、localStorage 读写容错；hook 输出 `viewMode/setViewMode/isNarrow` 与 `cardDisplayMode/setCardDisplayMode`；控件只负责按钮语义与当前态，不绑定业务卡片/表格渲染与字段派生。 |
| 工具栏分档与更多弹窗 | `src/lib/toolbar-tier.ts`、`src/lib/use-toolbar-tier.ts`、`src/lib/toolbar-overflow.ts`、`src/overlays/ToolbarMoreSheet.tsx`、`src/overlays/FilterBottomSheet.tsx` | 容器宽度只驱动档位解析；`planToolbarOverflow` 决定单动作回放/空更多隐藏/保留更多；内联动作与弹窗项由宿主同源组装、互斥且按视图裁剪；`ToolbarMoreSheet` 支持空内容不渲染与 `showTrigger=false` 退出保持；`FilterBottomSheet` 支持 `closing`/`onExited` 退出时序；不内置业务动作列表或断点值。 |
| 卡片详情面板 | `src/overlays/CardDetailPanel.tsx`、`src/demo/card-fields.ts`、`src/demo/DemoCards.tsx` | 通用面板只负责宽屏推开/窄屏底部弹窗、退出交接、让位类与回焦；业务字段顺序、摘要字段与完整详情回调留在宿主；示例用中性条目字段演示简洁/详细差异。 |
| 列顺序拖动、显示选项 | `src/table/useColumnOrderDrag.ts`、`DisplayPanel.tsx` | 去掉业务图标默认值、固定文案与业务偏好类型；图标与文案用 props/默认中文文案注入；列宽页签的 `fit`/`fitUnavailableReason` 由宿主传入。 |
| 列宽自适应 | `src/table/column-fit.ts`、`use-column-auto-fit.ts` | 离屏自动布局测量当前表头与已渲染数据行自然宽度，按列规格夹取 min/max 后调用 `setWidth`；不读取存储、不决定隐藏/卡片/加载禁用原因；`ColumnResizer` 的 `onAutoFit` 与 `DisplayPanel` 共用同一控制器。 |
| 分页、吸底表尾、代理滚动条、表尾高度与右键菜单 | `src/table/TableFooter.tsx`、`TablePagination.tsx`、`TableScrollbar.tsx`、`RowContextMenu.tsx`、`src/lib/use-sticky-footer-height.ts`、`src/lib/context-menu.ts` | 统一吸底表尾容器、分页、可选滚动条槽位、表尾高度与右键菜单；菜单项、坐标、标签由宿主传入；不绑定业务行操作。表格独立滚动视口与双槽常驻滚动条另按 [表格独立滚动视口与常驻滚动条](table-scroll-viewport.md) 扩展共享层。 |
| 批量模式与浮条 | `src/lib/bulk-mode.ts`、`src/lib/use-bulk-mode.ts`、`src/lib/selection.ts`、`src/table/BulkActionBar.tsx`、`src/table/SelectionScopeMenu.tsx` | 批量态/引导态、入口回焦与桌面自适应溢出决策为纯函数；`BulkActionBar` 用隐藏测量容器（`inert`/`aria-hidden`）在放不下时把宿主动作收进浮条内“更多”菜单，窄屏只保留摘要与 44px“操作”按钮；`SelectionScopeMenu` 提供本页/当前筛选结果动作与禁用原因，对象名词、动作、数据与回调由宿主传入。 |
| 锚定气泡与抽屉 | `src/overlays/AnchoredPopover.tsx`、`useAnchoredPopover.ts`、`PopoverResizeHandle.tsx`、`FilterBottomSheet.tsx`、`Dialog.tsx` | 把 `--topbar-h`、推开式抽屉选择器等宿主约定改为可配置参数/CSS 变量；保留三段式、定位、焦点与关闭契约。 |
| 条件筛选面板与 chips | `src/filters/FilterConditionsPanel.tsx`、`FilterConditionChips.tsx`、`src/lib/filter-condition-*.ts` | 增加自包含的通用条件模型与草稿辅助函数，不依赖具体业务共享包；字段/操作符/选项/文案由 spec 注入。 |
| 列头值筛气泡与底部抽屉 | `src/filters/ColumnFilterPopover.tsx`、`FilterGroupTabsPanel.tsx`、`FilterOptionList.tsx` 等 | 保留即时生效与全部交互；`entityNoun`、标题、导出回调、宽度配置由宿主注入；示例默认即时模式，草稿模式按标准作为可选扩展不默认启用。 |
| 筛选导出纯函数 | `src/lib/filter-export.ts` | 来源从业务联合类型改为字符串；文件名前缀/时间戳格式由宿主提供，保留 BOM/CRLF/转义/原序规则。 |
| 业务页面/组件 | `src/demo/App.tsx`、`DemoTable.tsx`、`demo-data.ts`、`demo-export.ts`、`demo.css`、`hooks.ts` | 使用中性示例数据（如条目名称/状态/分组/配置项）演示工具栏、表格、筛选、显示选项、批量、右键菜单、导出与窄屏；不复制业务状态徽标规则、API、URL schema、权限或 toast 实现。 |
| 图标与支持控件 | `src/ui/Icon.tsx`、`Chip.tsx`、`SplitButton.tsx` | 提供轻量图标适配、可移除筛选 chip 与导出拆分按钮；宿主可替换为自身图标库与按钮体系。 |
| 样式 | `src/styles/table-workbench.css` | 提取表格、浮层、筛选、抽屉、菜单所需规则并映射为可覆盖的 `--tw-*` 或现有令牌桥接；不复制业务页面整份 CSS、品牌图形或具名状态颜色体系。 |

### 演示宿主必须覆盖的主任务

- 桌面宽表：四档均提供表头排序（按列语义配置可排序列、默认排序、方向切换与显式“重置排序”）、列宽拖动/键盘/Enter 恢复默认/双击最适合/持久化、显示选项列宽页签每列与全部最适合及隐藏列/卡片/加载禁用原因、表头列顺序拖动、显示选项三页签、选择与三态全选、常驻“批量操作”入口与批量模式（复选框默认隐藏但 44px 选择列保留、悬停/聚焦临时显示、批量态常驻、零选中引导浮条禁用动作并说明原因、选择范围菜单桌面在浮条内/窄屏为“操作”菜单首项二级菜单）、批量条停靠与“反选当前页（N）”（只反转当前页可选项、保留页外已选）及桌面自适应“更多”收纳（宽容器行内全部动作、放不下收进浮条内“更多”菜单且选择范围/收起保持可见）、四档均复用 `TableFooter` 的吸底分页表尾（范围统计/每页条数/跳页）、代理横向滚动条、行右键菜单、导出拆分菜单；表格/卡片视图切换（断点默认 + 显式选择持久化，宽屏卡片多列网格）。
- 筛选：搜索 + 条件层（字段/操作符/值、AND/OR、草稿/应用、chips 编辑/移除/清除）+ Excel 列头层（搜索、原序/名称/计数排序、全选/反选/重复项/唯一项/说明、仅看此项、清除、导出菜单）；两层交集与同字段重叠说明；加载/错误/空/无匹配。
- 窄屏：真实窄视口直接进入底部抽屉（字段页签、44px 行高、左滑裁剪揭示、Tab 聚焦自动展开与激活、底栏换行、遮罩/Esc/回焦）；示例内置表格/卡片视图切换：无显式偏好时窄屏默认卡片单列（可手动选表格，仅在容器内横滚）、桌面默认表格（可手动切卡片多列）；卡片默认简洁、可切详细（固定顺序展示全部字段并忽略显示选项），简洁卡片经“更多字段与操作”打开详情面板（桌面推开式抽屉/窄屏底部弹窗，查看详情先退出再打开完整详情弹窗）；卡片视图的排序、选择本页全部、列筛选、显示选项、卡片显示模式与状态说明统一放在所有宽度“更多操作”弹窗，无卡片顶部控制条，表格视图不渲染卡片专属分区/动作；工具栏按容器宽度分档，内联动作与弹窗项互斥；窄屏表格继续提供单字段/多字段底部抽屉。
- 分档演示：在演示宿主提供基础表/查找表/操作表/工作台四档能力切换（仅作为展示配置），验证同屏只装配所选能力时无残留按钮、空壳或无效查询参数；README 用组件清单说明每档如何裁剪与复用；视图切换仅装配在需要行操作/选择等价入口的操作表与工作台表。

### 案例验收（已完成）

- `pnpm build`（含 `tsc --noEmit`）通过；`pnpm test` 13 个测试文件 48 项通过，覆盖几何夹取、分页边界、`TableFooter` 渲染、选项排序/过滤/批量、当前页选择反选与页外保留、视图切换断点默认/显式持久化/非法与存储异常回退与控件语义、卡片显示密度默认简洁/持久化/非法与存储异常回退及控件语义、工具栏宽度分档阈值与非法宽度回退、示例卡片字段固定顺序与简洁详情键派生、CSV 转义与 BOM/CRLF、条件模型规范化/摘要/匹配、旧平铺列宽迁移与损坏存储回退、`DisplayPanel` 说明默认收起与底栏按钮图标/禁用状态。
- 2027-01-01 批量模式与自适应收纳修补：新增 `src/lib/bulk-mode.ts`、`src/lib/use-bulk-mode.ts`、`src/table/BulkActionBar.tsx`、`src/table/SelectionScopeMenu.tsx` 与 `tests/bulk-action-bar.test.ts`；`selection.ts` 补充切换/替换/筛选内外汇总与选择范围结果说明，`AnchoredPopover` 增加可选 `portal`/`role`/键盘与失焦扩展，`App.tsx` 接入常驻“批量操作”入口、零选中引导浮条、选择范围菜单、桌面自适应“更多”与 `data-bulk-mode` 复选框显隐协议；`pnpm test` 15 个测试文件 65 项通过、`pnpm build` 通过；同步 `bulk-action-dock.md`、`table-selection-scope.md`、`feature-patterns.md`、`tables.md`、`table-capability-layers.md`、`table-standards-map.md`、`anti-patterns.md`、`adaptive-responsive-guide` 与案例 README。
- 2026-12-30 基础配置修补：明确表头排序、表头字段分隔线与可拖动列宽属于所有带表头数据表的基础配置，并同步 `SKILL.md`、`tables.md`、`table-capability-layers.md`、`table-standards-map.md`、`README.md` 与 `frontend-qa` 的复用/缺陷门禁；综合案例四档均启用表头排序（基础表也渲染可排序列、`aria-sort`，非默认排序显示“重置排序”），`pnpm test` 14 个测试文件 55 项通过、`pnpm build` 通过。
- 2026-12-27 视图切换修补：新增 `ViewModeToggle` + `useViewMode`/`view-mode` 与 `DemoCards`，操作表/工作台表档提供表格/卡片视图切换（断点默认 + 手动选择持久化优先于断点；宽屏多列/窄屏单列；卡片键值字段保留字段名，排序/选择当前页/列筛选/编辑等价入口）；同步 `adaptive-responsive-guide` 的三机制规范（自动响应式 / 共享切换 / 断点默认+手动覆盖）与 `admin-console-design` 的表格/基线/能力分层/标准索引，`tests/view-mode.test.ts` 7 项通过。
- 2026-12-27 卡片显示与收纳修补：新增 `CardDisplayModeToggle` + `card-display-mode`/`useCardDisplayMode`、`toolbar-tier`/`useToolbarTier`、`ToolbarMoreSheet`、`CardDetailPanel` 与 `card-fields`；`FilterBottomSheet` 增加 `closing`/`onExited` 退出保持与 `data-state="closing"`，工具栏按容器宽度分档并把卡片专属分区/动作移入所有宽度“更多操作”弹窗（表格视图不渲染、内联动作与弹窗项互斥、无内容隐藏“更多”），卡片简洁/详细模式与宽屏推开/窄屏底部详情面板及退出后打开完整详情完成接线；新增 `card-display-mode.test.ts`、`toolbar-tier.test.ts`、`card-fields.test.ts`，合计 13 个测试文件 48 项通过；Chromium 预览 1280×900/900×900/390×844 走查分档工具栏、更多弹窗退出交接、卡片密度持久化、宽屏推开抽屉（宽 360、与页面右缘 920 对齐不重叠）与窄屏模态底部弹窗、查看详情先退出后打开、关闭回焦及 reduced-motion，控制台错误 0；同步 `adaptive-responsive-guide`、`admin-console-design`、`frontend-design`、`web-animation-guide`（新增 `references/overlay-sequence.md`）与 README 索引。
- 2026-12-27 选择停靠条修补：批量条增加“反选当前页（N）”（`src/lib/selection.ts` `invertSelectionIds`，只切换当前页可选项并保留其他页与筛选外已选；当前页无可选项或操作进行中禁用并说明原因）；同步规范 `SKILL.md`、`tables.md`、`table-baseline.md`、`table-capability-layers.md` 与案例 README，新增 `tests/selection.test.ts` 5 项。
- 2026-12-29 列宽自适应修补：新增 `column-fit.ts`/`use-column-auto-fit.ts`，`ColumnResizer` 支持可选 `onAutoFit` 双击自适应（未传回退恢复默认），`DisplayPanel` 列宽页签增加每列“最适合”、顶部“全部自适应”、隐藏列标注与禁用、卡片/加载可见原因与 `aria-live` 播报；`App.tsx`/`DemoTable.tsx` 接入 `tableRef`、`data-column-key` 与可用性守卫；`tests/display-panel.test.ts` 新增 2 项，合计 14 个测试文件 55 项通过，`pnpm build` 通过；Chromium 预览走查（1280×900、320×720、390×720）验证单列最适合夹取 min、Enter 恢复默认、双击与按钮一致、隐藏列禁用且全部自适应不改隐藏列、加载与卡片禁用原因、320/390 面板不越界，控制台错误 0；同步 `tables.md` 列宽概念与最适合列宽规则、`SKILL.md`、`table-baseline.md`、`table-capability-layers.md`、`feature-patterns.md`、`responsive-a11y.md`、`table-standards-map.md`、`cf-live-baseline.md`、`feature-supplements.md` 与仓库 README 索引。
- 2026-12-26 修补：`TableFooter` 此前缺少按 `table-footer-sticky` 切换定位的样式（基础状态已为 sticky，卡片在视口下方时会贴到卡片顶部）；现基础为 `position: relative`，仅在进入可吸底区域后由 `.table-footer.table-footer-sticky { position: sticky; bottom: 0 }` 启用，与 `useStickyFooterHeight` 测量一致。`DisplayPanel` 操作说明默认收起并移到标题右侧信息图标，底栏补全当前页签恢复/全部恢复/完成图标与对齐，列宽页签列出当前宽度与范围；`useTablePreferences` 暴露 `defaults` 与 `resetColumns`。
- 浏览器走查（Chromium 1360×900、393×852、320×720）通过：四档能力显隐、搜索、排序、列头值筛（选项排序/搜索无匹配/帮助 Esc 分层/计数 CSV 下载/导出筛选结果）、条件面板应用与 chip 编辑回焦、显示选项三页签与恢复默认、列宽键盘与恢复、列头列序拖动与刷新持久化、批量选择/批量条、右键菜单指针与 `Shift+F10`、代理横向滚动条、加载/错误/重试/空状态、窄屏原生 dialog 抽屉（底边贴合、页签徽标、Esc 回焦）、单字段底部抽屉（44px 行高、Tab 聚焦自动展开 84px、仅看此项回焦复选框）、393/320 无页面横向溢出；控制台错误 0。
- 2026-12-25 增量走查：Chromium 预览下四档（基础表/查找表/操作表/工作台表）均渲染统一 `TableFooter`，进入可吸底区域后计算样式 `position: sticky`、`bottom: 0`、背景不透明；滚动到列表中部时表尾贴视口底部，滚动到卡片底部后归位且最后一行位于表尾上方；操作表/工作台表顶部显示代理滚动条行；控制台错误 0。
- 未覆盖：真实触屏硬件、读屏软件、Firefox/Safari 与深色主题专项回归；样式按示例令牌呈现，真实项目需按宿主令牌与浏览器矩阵复核。
- README 已说明组件边界、复用方式、宿主职责、与既有聚焦示例的关系及不可直接复制的业务部分。

### 不纳入通用案例的内容

业务数据与列语义、状态归一化规则与徽标、状态帮助正文、API 客户端与查询 hooks、URL 查询 schema、认证/权限/审计、真实导出后端与文件列格式、侧栏/路由/页面外壳、项目存储键与导出前缀。这些留在项目文档与宿主实现。

## 现有 skill 文档迁移记录

已执行“默认基线替换、旧模板保留为替代参考、规则不重复维护”：

- `SKILL.md`：默认表格基线改为本页完整基线与分档说明；参考入口加入综合案例；保留旧模板作为替代/来源参考。
- `tables.md`：开头默认基线与视觉/交互基线改为本页口径，组件细节与契约引用本页；保留查找形态、列宽/选择/窄屏等现有主规范。
- `table-capability-layers.md`：四档与本页组件包、默认不实例化能力、案例裁剪方式对齐；保留“按任务选档”原则。
- `table-standards-map.md`：默认基线条目、阅读路径与综合案例入口已更新，旧模板标为替代参考。
- `table-operation-styles.md`／`filter-presets.md`／`filter-option-popover.md`：综合案例已加入参考实现入口，保留现有聚焦示例；已说明完整工作台案例与单独筛选示例的分工。
- `table-component-selection.md`：默认自研基线引用已改为本页与综合案例；Kumo／headless／完整网格的选型条件保留。
- 既有 `assets/examples/column-order/`、`assets/examples/filter-option-popover/` 与 `frontend-design` 下的 React 组件复用原型保留为聚焦参考；综合案例作为完整工作台实现与跨组件协作入口，案例 README 已说明关系与取舍。
- 2026-12-27 工具栏单动作回放：新增 `toolbar-overflow.ts`（`planToolbarOverflow`）与 `ToolbarInlineAction`；`ToolbarMoreSheet` 空内容不渲染触发按钮并支持 `showTrigger=false` 保留退出过渡；无附加分区且仅剩一个动作时回放行内并隐藏“更多”（多动作或带附加分区才保留弹窗）。table-workbench `App.tsx` 接入该决策，新增 `tests/toolbar-overflow.test.ts`（14 个测试文件/53 项通过，`pnpm build` 通过）；同步 `adaptive-responsive-guide`/`admin-console-design` 规则与示例 README。
