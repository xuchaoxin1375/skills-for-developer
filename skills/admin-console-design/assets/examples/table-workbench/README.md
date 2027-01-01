# 表格工作台基线 · 组件复用综合案例

- 类型：本 skill 的可运行 React 19 + TypeScript 参考实现，不是归档快照，也不是可直接安装的 npm 包。
- 规则：完整设计、分档、组件边界与交互契约见 [表格工作台基线与组件契约](../../../references/table-baseline.md)；视觉与查找主规范见 [表格](../../../references/tables.md)、[表格能力分层](../../../references/table-capability-layers.md)、[筛选标准套餐](../../../references/filter-presets.md) 与 [列头值筛选弹窗标准](../../../references/filter-option-popover.md)。
- 定位：把表格本体、列偏好、分页与吸底表尾、代理横向滚动条、批量条、右键菜单、显示选项、Cloudflare 条件层、Excel 列头值筛、模态底部抽屉与左滑手势、表格/卡片视图切换、卡片简洁/详细密度与详情面板、工具栏宽度分档与更多操作弹窗放在同一个可运行宿主里，演示“同一套原语按四档裁剪”，而不是一套不可拆的全功能表格。

## 运行

在仓库根目录执行：

```bash
cd skills/admin-console-design/assets/examples/table-workbench
pnpm install
pnpm dev
```

构建与检查：

```bash
pnpm build   # tsc --noEmit && vite build
pnpm test    # vitest run
```

## 文件与职责

```text
src/
  lib/
    table-geometry.ts          列宽夹取、默认宽度、总宽与表头文案估宽
    table-preferences.ts       显隐/列序/列宽偏好控制器与旧偏好迁移
    pagination.ts              页码项算法与页码夹取
    filter-condition-model.ts  通用条件模型：规范化、摘要、匹配
    filter-conditions.ts       条件草稿行与草稿/生效转换
    filter-option-utils.ts     选项过滤、排序、计数可用性与重复/唯一选择
    filter-selection.ts        可见项批量选择/取消/反选
    selection.ts               选择集合切换/反选/替换与筛选内/外汇总、选择范围动作说明
    bulk-mode.ts               批量模式状态、引导文案、入口回焦与桌面自适应溢出判定
    use-bulk-mode.ts           批量模式 hook：零选中引导、收起与清除后回焦入口
    view-mode.ts               断点默认/显式偏好解析与 localStorage 容错
    use-view-mode.ts           视图切换 hook：断点默认 + 手动选择持久化
    card-display-mode.ts       卡片简洁/详细密度解析与 localStorage 容错
    use-card-display-mode.ts   卡片显示密度 hook：默认简洁 + 显式选择持久化
    toolbar-tier.ts            工具栏容器宽度 → compact/medium/wide 纯函数分档
    use-toolbar-tier.ts        观察工具栏 clientWidth 的分档 hook
    toolbar-overflow.ts        单动作回放 / 空更多隐藏的收纳决策纯函数
    use-media-query.ts         媒体查询 hook（overlays/演示共用）
    filter-export.ts           计数 CSV 转义、BOM/CRLF 与文件名
    filter-values.ts           有序值去重规范化与摘要
    popover-position.ts        锚定气泡水平位置纯计算
    popover-width.ts           气泡宽度夹取与 localStorage 读写
    context-menu.ts            右键菜单视口内翻转夹取
    use-column-widths.ts       最小独立列宽 hook
    use-sticky-footer-height.ts 吸底表尾高度测量
  table/
    TableParts.tsx             ResizableColgroup、填充表头/表体单元格
    TableFooter.tsx           吸底分页表尾：范围统计/每页条数/分页器与可选滚动条槽位
    ColumnResizer.tsx          列宽拖动、键盘、Enter 恢复默认、双击自适应（未传 onAutoFit 回退恢复默认）、取消与 ARIA；可选 onPreview 做 DOM 即时预览
    column-fit.ts              离屏自动布局测量表头与当前页已渲染行自然宽度
    use-column-auto-fit.ts     共享列宽自适应控制器：夹取 min/max 后写入现有宽度偏好
    useColumnOrderDrag.ts      表头整格拖动排序
    DisplayPanel.tsx           显示列/列顺序/列宽三页签气泡；列宽页签每列“最适合”与顶部“全部自适应”、隐藏列/不可用原因；说明默认收起与带图标底栏
    TablePagination.tsx        分页与跳页
    TableScrollbar.tsx         吸底代理横向滚动条
    ViewModeToggle.tsx         表格视图/卡片视图两态切换（fieldset + aria-pressed）
    CardDisplayModeToggle.tsx  卡片简洁/详细密度两态切换
    RowContextMenu.tsx         行/条目右键菜单
    BulkActionBar.tsx          批量入口/浮条/锚定动作菜单：桌面自适应“更多”、窄屏“操作”菜单与引导态
    SelectionScopeMenu.tsx     “选择范围”触发与锚定菜单（本页/筛选内/筛选外动作与禁用原因）
  overlays/
    AnchoredPopover.tsx        非模态锚定气泡三段式外壳（可选 portal/role/键盘与失焦扩展）
    useAnchoredPopover.ts      锚定、夹取、翻转、抽屉避让与重定位
    PopoverResizeHandle.tsx    气泡宽度把手
    FilterBottomSheet.tsx      原生 dialog 模态底部抽屉；closing/onExited 退出保持
    ToolbarMoreSheet.tsx       更多操作底部弹窗（空内容不渲染、showTrigger）与 ToolbarInlineAction 单动作回放按钮
    CardDetailPanel.tsx        卡片详情面板：宽屏推开式抽屉/窄屏模态底部弹窗
    Dialog.tsx                 通用模态弹窗
  filters/
    FilterConditionsPanel.tsx  Cloudflare 完整版条件面板
    FilterConditionChips.tsx   生效条件 chips
    ColumnFilterPopover.tsx    单字段列头气泡/窄屏底部抽屉组合根
    FilterGroupTabsPanel.tsx   窄屏多字段底部抽屉组合根
    FilterOptionList.tsx       搜索、选项排序、批量行、值清单与状态
    FilterOptionRow.tsx        桌面悬停/聚焦与窄屏左滑行模板
    FilterOptionBulkBar.tsx    三态全选、反选、重复项/唯一项、说明入口
    FilterSortBar.tsx          面板内表格排序条
    FilterPopoverFooter.tsx    固定底栏
    FilterExportMenu.tsx       导出计数/导出筛选结果菜单
    FilterHelpPopover.tsx      操作说明浮层
    useFilterPanelOverlays.ts  内层浮层互斥与 Esc/点外分层
    useSwipeRevealRow.ts       左滑方向锁定、指针捕获、吸合与取消
  ui/
    Icon.tsx                   可替换的静态 SVG 图标适配
    Chip.tsx                   筛选摘要 chip
    SplitButton.tsx            导出拆分按钮
  styles/
    table-workbench.css        表格/浮层/筛选/抽屉/菜单组件样式与基础令牌
  demo/
    App.tsx                    宿主示例：查询、条件/列头筛选、选择、导出、右键菜单、视图/卡片密度、工具栏分档、档位切换与列宽自适应接线
    DemoTable.tsx              表格壳示例：列头、排序、筛选漏斗、选择、行与状态；输出 tableRef 与表头 data-column-key 供列宽测量
    DemoCards.tsx              卡片视图示例：简洁摘要/详细固定字段、状态/服务商/优先级/区域、详情面板入口
    card-fields.ts             示例卡片字段构建与简洁详情键派生（演示业务字段，不属共享原语）
    demo-data.ts               中性示例数据、列配置与条件 spec
    demo-export.ts             示例宿主 CSV/JSON 下载
    demo.css                   演示页面布局、示例令牌覆盖与推开抽屉让位
    hooks.ts                   媒体查询 hook（转导出共享实现）
    main.tsx                   入口
tests/
  table-geometry.test.ts
  table-preferences.test.ts
  pagination.test.ts
  table-footer.test.ts
  display-panel.test.ts
  filter-option-utils.test.ts
  filter-export.test.ts
  filter-condition-model.test.ts
  selection.test.ts
  view-mode.test.ts
  card-display-mode.test.ts
  card-fields.test.ts
  toolbar-tier.test.ts
  toolbar-overflow.test.ts
  bulk-action-bar.test.ts
```

## 组件边界与复用方式

| 层 | 可独立复用的入口 | 复用边界 |
| --- | --- | --- |
| 表格几何与列宽 | `table-geometry.ts`、`useColumnWidths`、`TableParts.tsx`、`ColumnResizer.tsx` | 传入列规格、当前宽度与回调即可；`ColumnResizer` 可选 `onPreview` 做 DOM 即时预览并在松手时 `onChange` 提交；可选 `onAutoFit` 双击按当前页自适应，未传时回退恢复默认；宽度持久化由 `useColumnWidths`/`useTablePreferences` 或宿主负责 |
| 列宽自适应 | `column-fit.ts`、`use-column-auto-fit.ts` | 基于表格 ref 与列规格测量当前表头及已渲染数据行，夹取 min/max 后调用 `setWidth`；不读写存储、不决定隐藏列/卡片/加载的禁用原因；`ColumnResizer` 与 `DisplayPanel` 共用同一控制器 |
| 表格偏好 | `useTablePreferences.ts` | 管理显隐/列序/列宽与存储键；不包含业务列定义、远端保存或 URL 状态 |
| 列序与显示选项 | `useColumnOrderDrag.ts`、`DisplayPanel.tsx` | 表头属性注入与三页签偏好面板；图标、列配置、偏好控制器与可选 `fit`/`fitUnavailableReason` 由宿主传入 |
| 分页/表尾/横滚 | `TableFooter.tsx`、`TablePagination.tsx`、`TableScrollbar.tsx`、`useStickyFooterHeight.ts` | `TableFooter` 统一吸底表尾结构（范围统计、每页条数、分页器与可选 `scrollbar` 槽位），四档默认复用；其余原语只负责算法、DOM 代理与表尾高度测量；每页条数、分页请求与批量条内容归宿主 |
| 右键菜单 | `RowContextMenu.tsx` + `context-menu.ts` | 只渲染菜单与键盘/定位；动作、权限、禁用原因由宿主与可见行操作同源提供 |
| 浮层外壳 | `AnchoredPopover.tsx`、`useAnchoredPopover.ts`、`PopoverResizeHandle.tsx`、`FilterBottomSheet.tsx`、`ToolbarMoreSheet.tsx`、`CardDetailPanel.tsx`、`Dialog.tsx` | 定位、三段式、关闭原因、宽度把手、模态焦点、退出保持与延迟交接；不决定业务关闭语义与业务字段 |
| 条件筛选 | `FilterConditionsPanel.tsx`、`FilterConditionChips.tsx`、`filter-condition-model.ts`、`filter-conditions.ts` | 字段 spec、草稿、chips 与匹配纯函数；URL/API、查询和业务计数由宿主传入 |
| 列头值筛 | `ColumnFilterPopover.tsx`、`FilterGroupTabsPanel.tsx` 及其子组件 | 选项、选中、排序、加载/错误、导出回调由宿主传入；示例按即时生效实现，导出/真实计数由宿主接线 |
| 视图切换 | `view-mode.ts`、`use-view-mode.ts`、`ViewModeToggle.tsx` | 纯函数解析断点默认与显式持久化偏好（非法值/读写异常回退）；hook 输出 `viewMode/setViewMode/isNarrow`；按钮组只负责语义与当前态，卡片与表格渲染及等价入口由宿主提供 |
| 卡片密度与详情面板 | `card-display-mode.ts`、`use-card-display-mode.ts`、`CardDisplayModeToggle.tsx`、`CardDetailPanel.tsx` | 密度默认简洁、显式持久化与容错；面板只负责宽屏推开式抽屉/窄屏模态底部弹窗、退出交接、让位类（默认 `card-detail-pushed`）与回焦；业务字段构建、摘要键与完整详情由宿主提供 |
| 批量模式与浮条 | `bulk-mode.ts`、`use-bulk-mode.ts`、`BulkActionBar.tsx`、`SelectionScopeMenu.tsx`、`selection.ts` | `resolveBulkModeState`/`shouldOverflowBulkActions` 等纯函数只做状态与宽度决策；`BulkActionBar` 负责桌面自适应收纳（隐藏测量容器 + `inert`/`aria-hidden`）、窄屏 44px“操作”菜单、引导态禁用原因与回焦；`SelectionScopeMenu` 显式提供当前筛选/本页动作并保留原顺序、禁用原因与锚点回焦；对象名词、动作集合、数据与回调由宿主传入 |
| 工具栏分档与更多操作 | `toolbar-tier.ts`、`use-toolbar-tier.ts`、`toolbar-overflow.ts`、`ToolbarMoreSheet.tsx` | 按工具栏 `clientWidth` 解析三档（阈值可配置，示例 740/920）；`planToolbarOverflow` 统一决策无内容不渲染“更多”、单动作且无附加分区时回放行内（`ToolbarInlineAction`）并隐藏更多、多项或带分区才保留弹窗；弹窗只渲染传入的 actions 与 children 分区并处理退出后执行/回焦，`showTrigger=false` 可在隐藏触发按钮时保留退出过渡；内联动作清单、卡片专属裁剪与目标面板接线由宿主负责 |
| 业务宿主 | `src/demo/App.tsx`、`DemoTable.tsx`、`DemoCards.tsx`、`card-fields.ts`、`demo-data.ts` | 展示如何把上述原语接成完整表格页；实际项目替换为自身数据、字段、状态徽标、URL/API 与导出管线 |

### 四档裁剪

演示宿主顶部提供四档切换（仅用于展示配置，对应 `DemoCapabilities`）；表头排序与列宽基础配置在四档均保留，查找/操作/工作台档在此基础上叠加各自的增强项：

- **基础表**：表格本体、共享表头排序（按列语义配置可排序列、`aria-sort`、两态切换与非默认排序时的显式“重置排序”）、精确列宽（含双击最适合、Enter 恢复默认）、分页与共享吸底 `TableFooter`（范围统计/每页条数/分页器）；不渲染搜索、筛选漏斗、选择列、操作列、批量条、显示选项、右键菜单和导出。
- **查找表**：增加搜索与列头值筛选（气泡内搜索、选项排序、批量查找行），分页表尾沿用同一 `TableFooter`；不渲染选择列、操作列、批量条、显示选项、条件层和导出。
- **操作表**：增加选择与三态全选、粘性操作列、常驻“批量操作”入口与批量模式（复选框默认隐藏但 44px 选择列保留、悬停/聚焦临时显示、批量态常驻）、卡内停靠批量条（停靠在 `TableFooter` 上方，零选中引导态禁用动作并说明“请先选择条目”，含“选择范围”菜单与“收起”；正常态含“清除选择”与“反选当前页（N）”：只反转当前页可选项、保留其他页与筛选外已选；桌面宽度足够时行内展示全部动作，放不下时自适应收进浮条内“更多”菜单，窄屏只保留摘要与 44px“操作”按钮）、代理横向滚动条（通过 `TableFooter` 顶部 `scrollbar` 槽位）、右键菜单、工具栏导出与“表格视图 / 卡片视图”切换及卡片简洁/详细密度、详情面板（无显式偏好时窄屏卡片/桌面表格，手动选择持久化），不渲染显示选项、列序拖动和条件层。
- **工作台表**：增加显示选项三页签（列宽页签含每列“最适合”与顶部“全部自适应”及禁用原因）、列头列序拖动、Cloudflare 条件层、统一 chips/清除/重叠说明、多字段窄屏/卡片视图底部抽屉、筛选气泡导出菜单与计数 CSV；继续提供表格/卡片视图切换与卡片密度/详情面板，表尾继续复用同一 `TableFooter`。

复用时应按真实任务只保留需要的能力组及其状态、DOM、样式和持久化，不保留空壳按钮或禁用占位；不要复制 `App.tsx` 的演示数据、档位开关或示例状态到生产页面。

## 宿主接线要点

- 数据、查询、URL 同步、选择集合、批量目标、分页请求、导出后端和权限留在宿主；通用组件只接收受控值和回调。
- `TableFooter` 默认吸底，宿主只需提供 `summary`、`pageSize`、`pagination` 与可选 `scrollbar`（通常为 `TableScrollbar`）；`footerRef` 交给 `useStickyFooterHeight` 供批量条/提示停靠，表卡片保持 `overflow: clip`。组件以最近纵向滚动容器（如弹窗 `.modal-body`）或页面视口作为吸底判定 root，在表卡片进入可吸底区域（预留表尾与表头高度）前保持流内 `position: relative`，进入后追加 `table-footer-sticky` 才切换为 `position: sticky; bottom: 0`，避免卡片整块位于可视区下方时 `sticky bottom` 被夹到卡片顶部；弹窗 `open` 变化后重算。弹窗/向导默认不强制吸底，长表弹窗需要分页常驻时可复用同一组件在内部滚动容器内吸底；只需流内表尾可传 `sticky={false}`。
- 选择停靠条（批量条）由宿主渲染在 `.table-card` 内、`TableFooter` 之前；带批量操作的主表默认使用常驻“批量操作”入口 + 批量模式：`useBulkMode` 管理仅内存的零选中引导态与收起/清除后回焦，表卡片挂 `data-bulk-mode` 配合 CSS 复选框显隐协议（隐藏时保留 44px `.col-check`、行高与 Tab 顺序，精确指针悬停行/表头、`:focus-within`、已选与批量态显示）。存在已选集合时在选择类动作中提供“反选当前页（N）”（`invertSelectionIds` 纯函数 + `swap` 图标，N 为当前页可选项数）。反选只切换当前页可选项，其他页与筛选外已选保持不变；当前页无可选项或操作进行中禁用并说明原因；全部取消且无页外已选时批量条收起，不另建第二套批量条。
- 批量浮条用 `BulkActionBar` 接入：桌面由隐藏测量容器（`inert`/`aria-hidden`）与 `shouldOverflowBulkActions` 比较摘要、选择范围、动作组与收起的总宽，放不下时把宿主动作收进浮条内“更多”菜单并复用锚定 `role="menu"`（保留顺序、禁用原因与 Esc/选择后回焦“更多”），窗口变宽自动恢复行内动作；选择范围与收起不并入动作菜单。窄屏（≤800px）只保留摘要与 44px“操作”按钮，动作菜单首项为“选择范围…”二级菜单。`AnchoredPopover` 的 `portal`/`role`/`onKeyDown`/`onBlur` 为可选扩展，旧调用保持默认非模态 `dialog` 行为。
- 选择范围菜单用 `SelectionScopeMenu` 接入：`selection.ts` 的 `toggleSelectionIds`/`invertSelectionIds`/`replaceSelectionIds` 与 `summarizeSelection`/`describeSelectionScopeEffects` 提供本页与当前筛选结果（跨页）动作、筛选内/外计数与结果副文案；宿主提供筛选/分页数据与回调，不持久化默认作用域。
- 存储键由 `useTablePreferences`/`ColumnFilterPopover` 的配置传入；示例使用 `table-workbench.*` 演示前缀，生产替换为项目命名空间。
- 列宽自适应由宿主接线：表格挂 `ref={tableRef}`、每个可测列表头带 `data-column-key`；`useColumnAutoFit` 按列配置夹取后调用现有 `setWidth`。宿主按当前视图与数据状态提供 `fitUnavailableReason`（如卡片视图、加载中），同一守卫同时用于双击分隔线回调；隐藏列由 `DisplayPanel` 按偏好标注“（隐藏）”并禁用该列按钮，`fitVisible()` 只处理已渲染列。结果写回具体像素宽度，不新增自动模式或存储键。
- 计数 CSV 前缀、来源标识与文件名由宿主提供；`downloadFilterCountsCsv` 只保留 BOM、CRLF、转义与原序规则，导出筛选结果只调用宿主回调。
- `demo-data.ts` 的条件字段 spec 与条件模型示例自包含；接入真实业务时替换为业务共享模型/查询契约，不要把业务字段和接口塞进通用组件。
- `Icon.tsx` 是简单图标适配层，可按宿主图标系统替换；`Chip`/`SplitButton` 同样可按项目设计系统替换外壳样式。
- 样式令牌使用 `--c-*`、`--topbar-h` 等 CSS 变量，宿主通过覆盖变量映射到自己的设计系统；`useAnchoredPopover` 用 `[data-popover-drawer="push"]` 标记推开式抽屉边界，`CardDetailPanel` 在推开形态自动标记；`CardDetailPanel` 还会在 body 挂 `card-detail-pushed`（可通过 `pushBodyClass` 改名），宿主在自己的主内容容器 CSS 中按该类的 `margin-right`/宽度过渡让位，示例见 `demo.css` 的 `.demo-page` 规则。
- 示例默认实现即时生效模型；`filter-option-popover.md` 中的草稿/确认模式作为可选边界，综合案例不默认启用。
- 示例提供“表格视图 / 卡片视图”切换（操作表/工作台表档）：无显式偏好时 ≤800px 默认卡片单列、>800px 默认表格；手动选择写入 `table-workbench.demo-view-mode.v1`，刷新与跨断点优先于断点；卡片显示密度独立存储 `table-workbench.demo-card-display-mode.v1`，默认简洁、显式详细持久化并忽略显示选项列显隐/顺序。卡片视图宽屏响应式多列网格、窄屏单列，字段用键值对保留字段名；简洁卡片不内联展开，点击“更多字段与操作”打开 `CardDetailPanel`（>800px 推开式抽屉、≤800px 模态底部弹窗），面板“查看详情”先退出再打开完整详情弹窗；详细卡片固定顺序展示全部字段并提供查看详情/复制。切换保留筛选/排序/分页/选择且只挂载一种视图；窄屏表格视图保留容器内横滚与底部抽屉；卡片不启用代理横向滚动条与右键菜单。
- 示例演示工具栏按容器实际宽度分档与更多弹窗：`useToolbarTier` 观察工具栏 `clientWidth`，窄屏或紧凑档只保留搜索与“更多”，中档露出条件筛选/显示选项，宽档再露出视图切换（阈值 `740/920` 仅示例，宿主按真实标签与间距实测）；内联动作从更多弹窗项移除，无内容时不渲染“更多”按钮，仅剩一个动作且无附加分区时用 `planToolbarOverflow` + `ToolbarInlineAction` 回放行内并隐藏“更多”（不要打开只含一项的更多弹窗）；卡片视图的排序、选择本页全部、列筛选、显示选项、卡片显示模式、状态说明都在所有宽度收进“更多操作”弹窗，无卡片顶部控制条，表格视图不渲染卡片专属分区/动作；弹窗动作先退出、卸载回焦后再执行目标，排序/显示模式/视图切换立即生效并关闭弹窗；≤800px 内联搜索框在本示例保留为可收缩输入框（宿主可按 `adaptive-responsive-guide` 换成图标按钮 + 底部搜索弹窗），次要导出在紧凑/窄屏下移入更多弹窗为 CSV/JSON 项。

## 与既有聚焦示例的关系

- 完整工作台案例（本目录）：适合查看表格核心、浮层、条件筛选、列头值筛选和宿主接线如何协作，以及如何按四档裁剪。
- [列顺序参考示例](../column-order/README.md)：聚焦表头列序拖动与显示选项顺序列表的最小实现。
- [列头值筛选弹窗参考示例](../filter-option-popover/README.md)：框架无关原生 JS 实现与 React 适配层，适合单独研究筛选弹窗。
- [React 组件复用参考原型](../../../../frontend-design/assets/examples/react-component-reuse/README.md)：纯 React 子组件拆分的筛选弹窗聚焦示例。
- 旧模板与来源材料（`fable`、`sonnet`、`gpt`、Cloudflare 实况）保留为替代设计与参数对照，不是默认基线的必选组合。

## 验证记录

- 2026-12-24：`pnpm build` 通过（TypeScript 7 严格检查 + Vite 构建）；`pnpm test` 5 个测试文件 17 项全部通过，覆盖列宽几何、分页边界、选项过滤/排序/批量选择、计数 CSV 与条件模型规范化/匹配。
- 2026-12-25：新增共享 `TableFooter`，四档统一使用吸底分页表尾（`demo.css` 中一次性的 `.demo-table-footer` 样式移除，表尾样式迁入共享 CSS）；组件在表卡片进入可吸底区域前保持流内 static，避免卡片整块位于视口下方时 sticky bottom 被夹到卡片顶部；`useStickyFooterHeight` 观察 class 变化重算高度。`pnpm test` 6 个测试文件 19 项全部通过（新增 `tests/table-footer.test.ts`），`pnpm build` 通过；Chromium 预览走查四档均渲染统一 `TableFooter`，计算样式 `position: sticky; bottom: 0`、背景不透明，滚动到中部贴视口底部、到底部归位且末行在表尾上方，操作/工作台档顶部显示代理滚动条行，控制台错误 0。
- 2026-12-26：`ColumnResizer` 补充窗口失焦/页面隐藏恢复起始宽度、捕获阶段 Esc 取消拖动与可选 `onPreview` DOM 即时预览（松手才 `onChange` 提交）；`table-preferences.ts` 增加旧平铺列宽迁移（`migrateFlatWidths`）、`storageKey` 切换重载与缺失列补齐，导出 `loadTablePrefs` 并新增偏好迁移单测；补全被通用 `lib/` 忽略规则漏掉的 `src/lib/` 参考源码与 `.gitignore` 例外；样式补滚动容器焦点环外沿与触屏 `16px` 列宽把手热区。`DisplayPanel` 操作说明默认收起并由标题右侧信息按钮切换，底栏补齐当前页签恢复/恢复全部默认/完成图标与对齐，列宽页签列出当前宽度与范围；`useTablePreferences` 暴露 `defaults` 与 `resetColumns`。修补 `TableFooter` sticky 样式：基础状态 `position: relative`，仅在可吸底区域追加 `table-footer-sticky` 时切换 sticky。`pnpm test` 8 个测试文件 24 项通过，`tsc --noEmit` 与 `pnpm build` 通过。
- 浏览器走查（Chromium 1360×900、393×852、320×720）：桌面四档切换与能力显隐、搜索、排序、列头值筛（选项排序/搜索/无匹配/帮助 Esc 分层/计数 CSV 下载/导出筛选结果）、条件面板（应用/编辑 chip/回焦）、显示选项三页签（隐藏列/恢复默认）、列宽键盘 +16/Enter 还原、列头列序拖动与刷新持久化、批量选择/批量条、右键菜单（指针与 `Shift+F10`）、代理横向滚动条；窄屏多字段抽屉（原生 dialog 底边贴合、页签徽标、Esc 回焦）、单字段底部抽屉（44px 行高、Tab 聚焦自动展开 84px、仅看此项回焦复选框）、条件与显示选项不溢出 393/320；底栏“完成”主按钮图标与文字同色可见且整体居中；加载/错误/重试/空数据状态；控制台错误 0。
- 2026-12-27：操作表/工作台表的选择停靠条（批量条）增加“反选当前页（N）”：`src/lib/selection.ts` 提供 `invertSelectionIds`（只切换当前页可选项，保留其他页与筛选外已选），批量条显示当前页可选项数并带作用范围 `title`，当前页无可选项时禁用；新增 `tests/selection.test.ts` 5 项覆盖空选、部分选、整页反选、页外保留与空页不变。`pnpm test` 9 个测试文件 29 项全部通过；`pnpm build`（`tsc --noEmit` + Vite）通过。参考示例本次以单测与构建验证，实际入口浏览器走查在宿主项目同规则实现上完成（1280/390 的当前页反选、跨页保留与空页禁用原因）。
- 2026-12-27 视图切换：新增 `src/lib/view-mode.ts`、`src/lib/use-view-mode.ts`、`src/table/ViewModeToggle.tsx` 与 `src/demo/DemoCards.tsx`；操作表/工作台表接入“表格视图 / 卡片视图”（断点默认 ≤800px 卡片、>800px 表格；手动选择 localStorage 持久化并优先于断点；卡片宽屏多列/窄屏单列、字段键名结构化展示、排序/选择当前页/列筛选/编辑等价入口）；`tests/view-mode.test.ts` 7 项覆盖断点默认、显式覆盖、非法回退、存储异常与控件语义/回调；`pnpm test` 10 个测试文件 36 项全部通过，`pnpm build`（`tsc --noEmit` + Vite）通过。
- 2026-12-27 卡片密度、详情面板与工具栏分档：新增 `card-display-mode.ts`/`use-card-display-mode.ts`/`CardDisplayModeToggle.tsx`、`toolbar-tier.ts`/`use-toolbar-tier.ts`、`ToolbarMoreSheet.tsx`、`CardDetailPanel.tsx`、`use-media-query.ts` 与 `demo/card-fields.ts`；`FilterBottomSheet` 增加 `closing`/`onExited` 退出保持与 `data-state="closing"`，`App.tsx` 去掉卡片顶部控制条并把卡片专属排序/密度分区与选择本页/判断标准/列筛选/导出等动作收进所有宽度“更多操作”弹窗，表格视图不渲染卡片专属项；`DemoCards` 支持简洁/详细模式与详情面板入口；样式补充进出场/内容错峰/推开抽屉/让位过渡与 `prefers-reduced-motion`。新增 `tests/card-display-mode.test.ts`、`tests/toolbar-tier.test.ts`、`tests/card-fields.test.ts`，`pnpm test` 13 个测试文件 48 项全部通过，`pnpm build`（`tsc --noEmit` + Vite）通过。Chromium 预览走查（1280×900、900×900、390×844）：1280 宽档表格视图行内显示条件筛选/显示选项/视图切换且无空“更多”，900 中档仅隐藏视图切换并在更多弹窗出现“列表视图”分区，390 紧凑档只保留搜索与“更多”且窄屏显式表格视图的更多弹窗仅含列表视图分区与表头等价动作（无卡片专属项、无横向溢出）；卡片视图无顶部控制条，更多弹窗含排序/卡片显示分区与选择本页/查看判断标准/列筛选动作；点击动作时弹窗 `data-state="closing"` 播放 `filter-sheet-down`，退出后卸载回焦并再打开显示选项/状态判断标准弹窗；卡片简洁/详细切换持久化，详细模式固定展示 6 个字段且无展开入口；宽屏详情面板 `dialog.card-detail-panel[data-presentation="push"]` 非模态、宽 360、抽屉左缘与页面右缘均为 920 不重叠、body 维持 `card-detail-pushed`，点击查看详情先 closing（仍挂载）再卸载并打开完整详情弹窗；关闭面板退出期间保留让位类，结束后移除并回焦展开按钮；390 为 `presentation="sheet"` 模态底部弹窗且底栏可见；`prefers-reduced-motion: reduce` 下弹窗/更多交接顺序与焦点保持；控制台错误 0。
- 2027-01-01 批量模式与自适应收纳：新增 `src/lib/bulk-mode.ts`、`src/lib/use-bulk-mode.ts`、`src/table/BulkActionBar.tsx`、`src/table/SelectionScopeMenu.tsx` 与 `tests/bulk-action-bar.test.ts`；`selection.ts` 补充切换/替换/汇总/选择范围结果说明纯函数；`AnchoredPopover` 增加可选 `portal`/`role`/键盘与失焦扩展并保持旧调用兼容；`App.tsx` 接入常驻“批量操作”入口、零选中引导态、选择范围菜单与桌面自适应“更多”，表卡片挂 `data-bulk-mode` 配合复选框显隐协议；样式补充隐藏/悬停/聚焦/批量态复选框显隐、测量容器、窄屏 44px 触发与选择范围/动作菜单样式。`pnpm test` 15 个测试文件 65 项全部通过，`pnpm build`（`tsc --noEmit` + Vite）通过。示例参考实现以单测与构建验证，实际入口 1280/860/801/390/320 浏览器走查在宿主项目同规则实现上完成（引导浮条单行居中、“更多”菜单禁用原因与回焦、窄屏紧凑浮条与选择范围二级菜单）。
- 未覆盖：真实触屏硬件、读屏软件、Firefox/Safari 与深色主题专项回归；样式以示例令牌呈现，接入真实项目需按宿主令牌与浏览器矩阵复核。

- 2026-12-27 工具栏单动作回放：新增 `src/lib/toolbar-overflow.ts`（`planToolbarOverflow`）与 `tests/toolbar-overflow.test.ts`；`ToolbarMoreSheet` 支持空内容不渲染与 `showTrigger=false`（隐藏触发按钮时保留已打开弹窗退出），新增 `ToolbarInlineAction` 行内回放按钮模板；`App.tsx` 用 `morePlan` 决定回放/保留/隐藏更多。pnpm test 14 个测试文件 53 项全部通过，pnpm build（`tsc --noEmit` + Vite）通过。
- 2026-12-29 列宽自适应（最适合列宽）：新增 `src/table/column-fit.ts`、`src/table/use-column-auto-fit.ts`；`ColumnResizer` 支持可选 `onAutoFit` 双击自适应（未传时回退恢复默认），`DisplayPanel` 列宽页签增加每列“最适合”、顶部“全部自适应”、隐藏列标注与禁用、卡片/加载可见原因与 `aria-live` 播报；`App.tsx`/`DemoTable.tsx` 接入 `tableRef`、`data-column-key` 与可用性守卫，样式补充宽度页签按钮与原因文本；`tests/display-panel.test.ts` 新增 2 项覆盖显示选项自适应入口与禁用原因。`pnpm test` 14 个测试文件 55 项全部通过，`pnpm build`（`tsc --noEmit` + Vite）通过。Chromium 预览走查（1280×900、320×720、390×720）：列宽页签单列“最适合”把名称列从 220 夹到最小 160、其余列不变并播报结果，Enter 恢复默认 220，双击分隔线回到 160 且与按钮一致；隐藏“备注”列后其按钮禁用并标注“（隐藏）”，全部自适应保持隐藏列宽度 240 不变；加载中与卡片视图禁用全部自适应入口并显示可见原因，加载中双击分隔线不执行自适应（宽度不变）；320/390 显示选项面板不越出视口且页面无横向溢出；控制台错误 0。
