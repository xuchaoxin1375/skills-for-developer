# 表格设计标准索引

新建、改版或评审带表头数据列表前，用本页定位权威规范、按需参考与跨 skill 分工。本页只做入口、选型与易错点导航，不复制规则正文；阈值、默认值、检查清单与证据要求以所链文件为准。

## 开始前

- 先在项目内读 `DESIGN.md`、表格规范或组件说明，并选定最接近的已验收实现作为模板；项目已确认的约束优先于本 skill 的默认基线，差异写进计划或交付说明。
- 默认完整工作台基线、四档裁剪原则、组件边界与契约见[表格工作台基线与组件契约](table-baseline.md)；完整可运行实现见[表格工作台综合案例](../assets/examples/table-workbench/README.md)。
- 任何表格都先读[表格](tables.md)：复用门禁、默认基线、结构与语义、查找、列宽、列顺序、选择与批量、编辑、窄容器及交付前检查都在这里。
- 再按下表按任务读取；不要求一次加载全部参考。

## 按任务阅读路径

| 任务 | 先读 | 再按需 | 协作 skill |
| --- | --- | --- | --- |
| 新增或改版一张表 | [表格工作台基线与组件契约](table-baseline.md) + [表格能力分层](table-capability-layers.md) 定档 | [表格工作台综合案例](../assets/examples/table-workbench/README.md)；[表格](tables.md) 主规范；[表格组件复用与选型](table-component-selection.md) 定实现层 | [表格操作风格](table-operation-styles.md) 定主查找形态 |
| 视觉几何、密度或模板还原 | [工作台基线](table-baseline.md) 的视觉与分档 | 旧模板替代参考：[Cloudflare 实况基线](cf-live-baseline.md)、[三工程对照](builds-comparison.md)、[DNS 列表与编辑表单功能](feature-dns.md)、[sonnet 与 gpt 的补充功能](feature-supplements.md) | [表格](tables.md) 的视觉与交互基线及交付前检查 |
| 搜索、筛选、排序入口 | [表格操作风格](table-operation-styles.md)（含用户上手、实现成本、参考代码现状与 Agent 推荐） | [表格](tables.md) 的查找形态选型；列头值清单组件与移动底部抽屉读[列头值筛选弹窗标准](filter-option-popover.md)；完整 Cloudflare 字段构建器读[Cloudflare 筛选器标准](cloudflare-filter.md) | [交互](../../frontend-design/references/interaction.md) 的搜索与筛选输入 |
| 分页、长列表承载 | [数据列表](../../frontend-design/references/list-density.md) | [表格](tables.md) 的默认视图上限、分页约束与共享吸底 `TableFooter`；[粘性定位模式](../../sticky-position/references/patterns.md) 的分页表尾吸底；多列分页表需要表内纵横滚动与常驻滚动条时读[表格独立滚动视口与常驻滚动条](table-scroll-viewport.md) | [粘性定位](../../sticky-position/SKILL.md) |
| 选择与批量操作 | [表格选择作用域标准](table-selection-scope.md)；[表格](tables.md) 的表结构与选择、编辑与批量；[批量操作浮条](bulk-action-dock.md)（批量入口、复选框显隐、引导浮条、术语、材质、停靠/内嵌形态与验收） | [浮层与反馈](feature-patterns.md) 的批量模式选择范围菜单与禁用动作原因气泡；[数据列表](../../frontend-design/references/list-density.md) 的跨页范围；[交互](../../frontend-design/references/interaction.md) 的状态门、确认与警告、拆分按钮、操作行一致性；[玻璃材质](../../frontend-design/references/glass-materials.md) 材质选型 | [响应式与验证](responsive-a11y.md) 的表格检查 |
| 行操作列与快捷操作气泡 | [浮层与反馈](feature-patterns.md) 的行快捷操作气泡；[表格](tables.md) 的固定功能列与行操作 | [交互](../../frontend-design/references/interaction.md) 的行与条目快捷操作气泡、行与条目上下文菜单 | [响应式与验证](responsive-a11y.md)、[前端验收](../../frontend-qa/SKILL.md) |
| 列宽与列顺序 | [表格](tables.md) 的列宽调节与列顺序 | [列顺序参考示例](../assets/examples/column-order/README.md) 的可运行实现与迁移规则 | [响应式与验证](responsive-a11y.md) |
| 窄屏、表格转卡片与横滚 | [表格转卡片](../../adaptive-responsive-guide/references/table-to-card.md)（自动响应式、共享切换、断点默认+手动覆盖、卡片简洁/详细与详情面板） | [表格](tables.md) 的窄容器；[页面场景](../../adaptive-responsive-guide/references/page-patterns.md) 的滚动归属；退出交接见[叠层退出与交接](../../web-animation-guide/references/overlay-sequence.md) | [自适应布局](../../adaptive-responsive-guide/SKILL.md) 的操作区收纳 |
| 粘性表头、首列与表尾 | [粘性定位模式](../../sticky-position/references/patterns.md) 的表格粘性写法；分页表尾按[表格](tables.md)复用共享 `TableFooter` | [表格](tables.md) 的粘性列与横滚要求、[table-baseline.md](table-baseline.md) 的 `TableFooter` / `useStickyFooterHeight` 契约；页面级分页表的表内纵横滚动、常驻滚动条与避让读[表格独立滚动视口与常驻滚动条](table-scroll-viewport.md) | [粘性定位兼容与无障碍](../../sticky-position/references/compat-a11y.md) |
| 可访问性与对比度 | [表格](tables.md) 的结构、选择与交付前检查 | [无障碍基线](../../frontend-design/references/a11y.md)、[对比度与可读性](../../frontend-design/references/contrast-readability.md) | [缺陷目录](../../frontend-qa/references/catalog.md) 的 A 类条目 |
| 验收、缺陷定位与截图 | [表格](tables.md) 的交付前检查 | [缺陷目录](../../frontend-qa/references/catalog.md) 的 D-22、L-14、L-16、V-09、V-14；[视觉验收](../../ai-verified-delivery/references/visual-acceptance.md) | [前端验收](../../frontend-qa/SKILL.md)、本 skill 的验证与交付 |
| 行内编辑、导入导出与恢复 | [表格](tables.md) 的编辑与批量、Undo 与真实接口、导入导出 | [表单](forms.md) 的共用校验与草稿；[sonnet 与 gpt 的补充功能](feature-supplements.md) 的撤销与导入预检来源 | [交互](../../frontend-design/references/interaction.md) 的确认与警告 |

## 预设的典型设计：名称与落点

| 典型设计 | 用途 | 规范落点 |
| --- | --- | --- |
| 默认完整工作台基线 | 当前项目式完整表格作为视觉与交互基线，同一套共享原语按四档裁剪；含表格核心、共享吸底 `TableFooter`、显示选项、列序、分页/吸底横滚/批量条、右键菜单、条件/列头筛选与窄屏抽屉 | [table-baseline.md](table-baseline.md)、[综合案例](../assets/examples/table-workbench/README.md) |
| 旧模板混合基线（替代参考） | 页面层级与编辑反馈取 fable，视觉几何取 Cloudflare 实况，列宽取 sonnet，窄屏增强取 gpt/本地；仅作替代模板与参数对照 | [表格](tables.md)、[三工程对照](builds-comparison.md) |
| 表格独立滚动视口 | 页面级分页表在视口预算内自带纵横滚动、表内吸顶表头、常驻滚动条与吸底表尾协同，适合列多行多且需要滚动条/表尾始终可见的页面 | [表格独立滚动视口与常驻滚动条](table-scroll-viewport.md)、[表格](tables.md) 的吸底表尾与独立视口条款、[表格工作台基线与组件契约](table-baseline.md) 的 `TableOverlayScrollbars` |
| 四档能力分层 | 基础表、查找表、操作表、工作台表；先按任务选起点，再组合选择、列显隐、批量、编辑等增强；表头排序与基础列宽为四档共用基础配置 | [表格能力分层](table-capability-layers.md)、[table-baseline.md](table-baseline.md) |
| 表头基础配置（排序与列宽） | 所有带表头数据表默认具备共享表头排序、字段分隔线与可拖动列宽；按列语义配置可排序列，固定只读摘要或固定顺序过程表等说明理由后可关闭；复用共享表头/排序/列宽原语，不手写近似表头 | [表格](tables.md)的排序、列宽调节与交付前检查，[表格能力分层](table-capability-layers.md)、[工作台基线](table-baseline.md) |
| 筛选标准套餐 | 普通标准默认 → Excel 轻量版；双入口高标准 → Excel 默认层 + Cloudflare 条件层（分层 AND）；仅 CF 完整版；含组件映射与验收 | [筛选标准套餐](filter-presets.md)、[表格操作风格](table-operation-styles.md) |
| 三种主查找形态与轻量变体 | Cloudflare 顶部工具栏（完整版纵向下拉可覆盖屏幕外字段并串联条件）、NewAPI 统一工具栏与 faceted chip、Excel 每列表头值筛选（前几列/可见列直观）；默认选一种主形态，Cloudflare 完整版与 Excel 轻量版可按分工共存但工作流更大、需统一状态；轻量版按入口归属选择 | [表格操作风格](table-operation-styles.md) |
| 筛选上手、实现成本与参考代码 | 各形态的熟悉度、实现难度、参考实现现状与 Agent 默认顺序；默认按需展开（Excel 轻量版列头值筛或 Cloudflare 完整版单一触发），不把筛选字段平铺成常驻下拉排；固定字段轻量面板仅作遗留例外 | [表格操作风格](table-operation-styles.md) 的“用户上手、实现成本与 Agent 推荐”；[筛选标准套餐](filter-presets.md) 的“反平铺与空间控制”；[可复用源码素材](../assets/sources/README.md) |
| Cloudflare 字段筛选器 | 字段／操作符／值构建器的目标标准、状态契约、窄屏重排与验收；fable 归档已抽取可复用组件与模型，sonnet／gpt 仍为页面内嵌参考，接入时补齐 URL／API 同步 | [Cloudflare 筛选器标准](cloudflare-filter.md)、[可复用源码素材](../assets/sources/README.md) |
| 列头值筛选弹窗 | Excel 轻量版列头值清单：固定外框、桌面锚定/悬停推开计数、真实窄屏底部抽屉与左滑手势、底栏/导出与状态、组件拆分和可运行参考实现 | [列头值筛选弹窗标准](filter-option-popover.md)、[参考示例](../assets/examples/filter-option-popover/README.md) |
| 完整表格工作台案例 | 表格核心 + 显示选项 + 列序 + 批量条 + 右键菜单 + 条件/列头筛选 + 窄屏抽屉 + 表格/卡片视图切换、卡片密度、工具栏分档与详情面板的综合 React 参考实现与四档演示 | [table-workbench](../assets/examples/table-workbench/README.md) |
| 参考模板与实况观测 | fable、sonnet、gpt 三套 Cloudflare-inspired 独立样例与 Cloudflare DNS records 实况；用于取用模板、原值与缺口对照 | [三工程对照](builds-comparison.md)、[DNS 列表与编辑表单功能](feature-dns.md)、[sonnet 与 gpt 的补充功能](feature-supplements.md)、[Cloudflare 实况基线](cf-live-baseline.md) |
| 列顺序增强 | 表头整格拖动加 Display options 顺序列表双入口；三套模板和实况都未实现 | [表格](tables.md#列顺序)、[列顺序参考示例](../assets/examples/column-order/README.md) |
| 列宽自适应（最适合列宽） | 显示选项列宽页签逐列“最适合”与顶部“全部自适应”，以及双击列宽分隔线自适应当前列；默认列宽由 Enter/底栏恢复动作还原；隐藏列、卡片视图与加载中禁用并显示原因 | [表格](tables.md#列宽调节)的“列宽概念与术语”“最适合的列宽”、[table-baseline.md](table-baseline.md) 的列宽自适应契约 |
| 表格选择作用域与跨页当前筛选结果 | 表头/卡片本页动作只切换当前页并标注“本页”与数量；默认推荐批量模式：常驻“批量操作”入口、复选框默认隐藏但 44px 选择列保留、悬停行/表头与键盘聚焦临时显示、批量态/已选常驻、零选中引导浮条；桌面批量条优先行内全部动作、空间不足自适应收进浮条内“更多”菜单（选择范围与收起仍可见）；选择范围菜单（桌面批量浮条内触发、窄屏操作菜单首项二级菜单，零选中可用）显式选择全选/取消/反选/全部反选（M-Y，剩余未选数）/仅选当前筛选结果，标签括号默认保持作用域总数并以副文案显示当前已选与操作结果（全部反选显示扣除已选与选中其余数，禁用时显示原因），正常批量浮条显示筛选内外计数与作用于已选动作；选择精确不截断，动作上限只禁用对应动作并按需显示原因，客户端的无依据上限移除 | [表格选择作用域标准](table-selection-scope.md)、[表格](tables.md#表结构与选择)、[批量操作浮条](bulk-action-dock.md)、[浮层与反馈](feature-patterns.md#批量模式选择范围菜单)、[交互](../../frontend-design/references/interaction.md) |
| 行快捷操作气泡 | 主标识悬停/聚焦侧边弹出纵向操作气泡（提示行 + 图标文字动作，仅一条分组分隔线），操作列保留单个“⋯”入口，动作与右键菜单/卡片同源；临时态不固定，右侧→左侧→上下回退并夹取视口 | [浮层与反馈](feature-patterns.md#行快捷操作气泡)、[交互](../../frontend-design/references/interaction.md#行与条目快捷操作气泡should) |
| 窄屏表格形态 | 自动响应式卡片、共享 table/card 视图切换、断点默认+手动持久化覆盖（显式选择优先）、卡片简洁/详细密度与详情面板、单行工具栏按容器宽度分档 + 更多操作底部弹窗 + 搜索弹窗，以及电子表格类保留网格横滚 | [表格转卡片](../../adaptive-responsive-guide/references/table-to-card.md)、[页面场景](../../adaptive-responsive-guide/references/page-patterns.md)、[自适应布局](../../adaptive-responsive-guide/SKILL.md)、[叠层退出与交接](../../web-animation-guide/references/overlay-sequence.md) |
| 实现层选型 | 优先复用项目共享原语；重复出现的通用机制评估 headless；完整数据网格只在高级需求明显超过迁移成本时评估 | [表格组件复用与选型](table-component-selection.md) |
| Kumo 与样式外壳 | Cloudflare 风格项目可用 Kumo Table 外壳，但排序、筛选、分页、批量、列显隐与持久化仍需自接，常驻分隔线或精确列宽需扩展自研宽度层 | [表格组件复用与选型](table-component-selection.md)、[表格](tables.md) |

## 跨 skill 职责边界

| 内容 | 主维护位置 | 使用边界 |
| --- | --- | --- |
| 表格视觉、交互、复用门禁与验收 | 本 skill 的[表格](tables.md)与[技能入口](../SKILL.md) | 主规范；其它文件只补充特定方面 |
| 选择作用域、跨页当前筛选结果与动作上限 | [表格选择作用域标准](table-selection-scope.md)；[批量操作浮条](bulk-action-dock.md) | 集合模型、批量模式入口与复选框显隐、选择范围菜单（桌面浮条内/窄屏操作菜单二级）、服务端选择快照、超限原因气泡与验收；通用作用域与状态门原则见 frontend-design 交互 |
| 能力分层与组合 | [表格能力分层](table-capability-layers.md) | 决定这页需要哪些能力、不需要哪些 |
| 查找入口选型 | [表格操作风格](table-operation-styles.md)、[列头值筛选弹窗标准](filter-option-popover.md)、[Cloudflare 筛选器标准](cloudflare-filter.md) | 三种主形态及轻量变体的适用、上手与实现成本、参考代码现状、默认推荐、反模式与验收用例；列头值筛选的固定外框、组件边界、桌面/移动手势与参考实现；Cloudflare 完整版字段构建器的标准、窄屏重排、与 Excel 列头值筛选的可选分工共存及验收；含 WPS／Cloudflare 截图 |
| 实况与模板来源 | [Cloudflare 实况基线](cf-live-baseline.md)、[三工程对照](builds-comparison.md)、[DNS 列表与编辑表单功能](feature-dns.md)、[sonnet 与 gpt 的补充功能](feature-supplements.md) | 记录观察、参数原值、参考实现与已知缺口；观察不等于目标规范 |
| 实现层选型 | [表格组件复用与选型](table-component-selection.md) | 只在需要自研、引入引擎或完整网格时判断；视觉与查找形态另行决定 |
| 列表密度、分页、查找与跨页范围 | [数据列表](../../frontend-design/references/list-density.md) | 适用于所有可增长列表；带表头数据列表还要遵循[表格](tables.md) |
| 通用交互与可访问性 | [交互](../../frontend-design/references/interaction.md)、[无障碍基线](../../frontend-design/references/a11y.md)、[对比度与可读性](../../frontend-design/references/contrast-readability.md) | 按钮状态门、确认、拆分按钮、操作行一致性、键盘/读屏/对比度基线 |
| 窄屏形态与操作区收纳 | [表格转卡片](../../adaptive-responsive-guide/references/table-to-card.md)、[页面场景](../../adaptive-responsive-guide/references/page-patterns.md)、[自适应布局](../../adaptive-responsive-guide/SKILL.md)、[叠层退出与交接](../../web-animation-guide/references/overlay-sequence.md) | 窄容器下表格转卡片、共享视图、断点默认+手动覆盖、卡片简洁/详细与详情面板、网格横滚、单行工具栏按容器宽度分档 + 更多操作底部弹窗 + 搜索弹窗、行操作收纳、滚动归属、叠层退出交接 |
| 粘性机制 | [粘性定位](../../sticky-position/SKILL.md)与[模式](../../sticky-position/references/patterns.md) | `position: sticky` 写法、包含块、层级、兼容与打印；视觉与交互仍按表格规范 |
| 缺陷编号与验收门禁 | [前端验收](../../frontend-qa/SKILL.md)与[缺陷目录](../../frontend-qa/references/catalog.md) | 已有页面的缺陷归因与验收；表格类问题见对应条目 |
| 视觉证据 | [视觉验收协议](../../ai-verified-delivery/references/visual-acceptance.md) | 取景、分段截图、实际查看与证据分级 |
| 项目内实现约束 | 项目 `DESIGN.md`、表格规范、组件说明与既有共享实现 | 比本 skill 默认基线更具体时优先；改动前按项目门禁列出参考实现与差异 |

## 易错点

- **观察不是规范**：Cloudflare 实况中列宽缺键盘与持久化、移动端 Display 缺失、内联选择条推动行、勾选列不粘左等都在 [Cloudflare 实况基线](cf-live-baseline.md) 标为缺口；目标按[表格](tables.md)实现。
- **参数不混用**：工作台基线以[table-baseline.md](table-baseline.md)的视觉/交互值为默认；fable、sonnet、Cloudflare 等旧模板的表头/行高、列宽键位与切卡阈值只作替代参考，选择旧模板整页时按对应原值实现并说明，不能把不同模板的 Home 键含义或键位混写。列宽还要区分**默认列宽**（列配置基线，由 Enter/底栏恢复动作还原）与**最适合的列宽**（按表头与当前页已渲染行一次性测量并夹取 min/max 的具体像素，不自动跟随，也不写回默认值）；工作台基线双击分隔线为最适合列宽，旧模板的双击恢复默认仅在明确还原旧模板时沿用。
- **先定主入口，再决定是否组合**：单侧需求时只保留一套主查找入口；确有“列多需横滚仍要全量字段/多条件串联”与“可见列/前几列直观值筛”双侧需求时，Cloudflare 完整版与 Excel 轻量版可按[表格操作风格](table-operation-styles.md)“两风格并存”分工共存，但须共享或同步生效状态、清除与 URL，且不能让同一条件在两边不同步。列头轻量值筛选可与顶部全局搜索、表头排序共存，但分工要明确：全局搜索查跨列关键词，列头漏斗只筛该列值。
- **反平铺与渐进披露**：不把筛选字段/条件摊开在工具栏或表头成一排常驻下拉/输入或固定字段条，即使只有 1–2 个字段也不默认平铺；工具栏常驻只保留轻量搜索、至多一个按需展开的筛选触发或列头入口、生效 chips/清除。常驻下拉排会持续挤占横向空间、窄屏换行或溢出，新增字段与作用域/清除控制容易失控；规则见[筛选标准套餐](filter-presets.md)的“反平铺与空间控制”。
- **轻量筛选不照搬电子表格**：yacd 类“列头漏斗 + 锚定弹层（查找、复选值、计数、清空）+ 即时应用”归 Excel 轻量版；顶部单个 Filters 按需展开的固定条件面板仅作 Cloudflare 轻量版遗留兼容。普通后台列表一般不需要完整 Excel 的按颜色、按条件、重复项/唯一项或筛选对所有人可见等能力，但激活状态、清除入口、键盘关闭回焦与触屏命中区不能省略；桌面悬停推开计数、真实窄屏底部抽屉与左滑手势按[列头值筛选弹窗标准](filter-option-popover.md)实现，不把 `hover:none` 桌面按钮改成行行常显。
- **默认按需展开**：枚举列值快筛用 Excel 轻量版，需要动态字段/操作符/多条件或文本操作符时用 Cloudflare 完整版，faceted chip 用于多维计数；固定字段平铺/常驻下拉不作为默认。何时升级及各形态实现难度见[表格操作风格](table-operation-styles.md)的评估与推荐；完整 Cloudflare 字段构建器的标准与现有源码差距见[Cloudflare 筛选器标准](cloudflare-filter.md)。
- **行快捷操作不只靠悬停**：气泡是加速入口，不替代可见操作入口；不要把 3–5 个动作横排塞进操作列或做成 hover-only，操作列保留单个“⋯”/“更多”与共享固定宽度，气泡/右键菜单/卡片动作同源；气泡是 `role="menu"` 的非模态临时浮层，不复用筛选/显示面板的三段式固定头尾与遮罩。
- **桌面批量条不要默认挤成两行或两侧空旷**：宽度足够时单行展示全部批量动作；空间不足时自适应把批量动作收进浮条内“更多”菜单（复用锚定菜单，保留原顺序、禁用原因与回焦），摘要、“选择范围”、“更多”、“收起”保持单行紧凑居中且按钮不压缩；极窄桌面若仍换行则逐行居中兜底，窗口变宽恢复行内动作。
- **选择范围入口不能只藏在选中后的批量条里**：作用域选择是动作前置条件，未选中也必须可发现、可打开。默认推荐并入常驻“批量操作”入口触发的批量模式：桌面在批量浮条内（动作收进浮条内“更多”时选择范围仍保持可见）、窄屏经“操作”菜单首项打开二级菜单，零选中引导浮条中“选择范围”保持可用；采用常驻复选框 + 工具栏独立入口兼容模式时仍须常驻可发现、非 hover-only，同一张表不重复两套入口；表头/卡片本页动作不冒充全库，跨页动作显式提供且不隐式替换已选；选择精确不因单个动作上限截断，原因只在对应动作上按需显示，不常驻摘要也不用原生 `title` 与自定义气泡双提示。
- **复选框默认隐藏不等于 hover-only**：默认隐藏时保留 44px 选择列，精确指针悬停行/表头与键盘聚焦仅作临时显示，触屏/键盘通过常驻“批量操作”入口进入批量态获得等价能力；批量态或已选时复选框常驻，显隐不改变列宽、行高与横向滚动位置。
- **表头排序是基础，不是查找表专属**：基础表、紧凑表、表格式摘要与选择器同样默认具备表头排序和基础列宽配置（固定只读摘要、固定顺序过程表等需在设计说明写明理由），并复用共享表头/排序/列宽原语，不手写近似表头；但不等同于每列都可排——无排序语义的列保持普通表头，不渲染假排序按钮。服务端排序不得只排当前页。详见[表格](tables.md)与[能力分层](table-capability-layers.md)。
- **表格工具栏标签、字号与计数**：搜索框不另起可见字段标签行，使用 `sr-only` label、`aria-label` 与 placeholder 承担名称；同排控件同高同字号且取项目控制档（≥12px），不把按钮、开关或计数压成更小字号；结果总数与筛选计数只在表尾与生效筛选条显示，不在表头工具栏重复 `显示 x/y` 或 `共 N 条` 小字（无分页紧凑表可保留一处同字号结果数）。详见[表格](tables.md)的“页面与工具栏”。
- **排序状态数按用途**：两态与三态都可成立，按用户是否需要把“未排序”作为常用返回态选择，并保留显式恢复默认入口；不默认照抄参考稿三态。
- **窄屏机制先定性**：自动响应式卡片、共享 table/card 视图切换与断点默认+手动覆盖的默认、优先级、持久化和验收不同；先明确谁控制视图，再实现。混合模式中合法显式选择永远优先于断点，非法/不可用存储回退断点默认，不静默把用户选的表格切回卡片。
- **表格转卡片不等于堆叠所有列**：卡片默认是摘要加详情面板；保留排序、列显隐/显示选项、全选或选择当前页全部、列筛选、编辑、分页的等价入口，且只挂载一种视图；卡片视图的列表头等价入口统一进所有宽度“更多操作”弹窗、不保留顶部控制条，表格视图不渲染卡片专属项；卡片密度（简洁/详细）独立持久化，详细模式固定字段顺序展示全部业务字段并忽略显示选项，简洁卡片经推开式抽屉/底部弹窗详情面板查看其余字段；摘要与详情字段保留键名/标签或范围前缀，不能省略 key 只留裸值。规则见[表格转卡片](../../adaptive-responsive-guide/references/table-to-card.md)。
- **非后台表格同样有表格规范**：`frontend-design` 管数据列表的长度、查找与通用主张，带表头数据列表的视觉、列宽、选择、列顺序与验收仍按[表格](tables.md)，不要只读其中一个 skill。
- **项目约束优先**：项目已有 `DESIGN.md`、表格规范、组件说明或已验收共享实现时，先按其复用门禁；本 skill 是默认基线，不覆盖项目已确认的取舍。
- **不要复制可变规则**：阈值、参数矩阵、能力清单和验收条目只在对应主文件维护；发现复述不一致时，回到主文件核对并修正复述。

## 维护

- 新增、更名或删除表格相关 reference 时，同步更新本页与[技能入口](../SKILL.md)的参考入口。
- 规则变更只改主文件；本页保持导航、边界与易错点，不复制规则正文。
