# 表格工作台基线 · 组件复用综合案例

- 类型：本 skill 的可运行 React 19 + TypeScript 参考实现，不是归档快照，也不是可直接安装的 npm 包。
- 规则：完整设计、分档、组件边界与交互契约见 [表格工作台基线与组件契约](../../../references/table-baseline.md)；视觉与查找主规范见 [表格](../../../references/tables.md)、[表格能力分层](../../../references/table-capability-layers.md)、[筛选标准套餐](../../../references/filter-presets.md) 与 [列头值筛选弹窗标准](../../../references/filter-option-popover.md)。
- 定位：把表格本体、列偏好、分页与吸底表尾、代理横向滚动条、批量条、右键菜单、显示选项、Cloudflare 条件层、Excel 列头值筛、模态底部抽屉与左滑手势放在同一个可运行宿主里，演示“同一套原语按四档裁剪”，而不是一套不可拆的全功能表格。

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
    selection.ts               选择集合当前页反选（保留页外已选）
    view-mode.ts               断点默认/显式偏好解析与 localStorage 容错
    use-view-mode.ts           视图切换 hook：断点默认 + 手动选择持久化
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
    ColumnResizer.tsx          列宽拖动、键盘、双击恢复、取消与 ARIA；可选 onPreview 做 DOM 即时预览
    useColumnOrderDrag.ts      表头整格拖动排序
    DisplayPanel.tsx           显示列/列顺序/列宽三页签气泡；说明默认收起与带图标底栏
    TablePagination.tsx        分页与跳页
    TableScrollbar.tsx         吸底代理横向滚动条
    ViewModeToggle.tsx         表格视图/卡片视图两态切换（fieldset + aria-pressed）
    RowContextMenu.tsx         行/条目右键菜单
  overlays/
    AnchoredPopover.tsx        非模态锚定气泡三段式外壳
    useAnchoredPopover.ts      锚定、夹取、翻转、抽屉避让与重定位
    PopoverResizeHandle.tsx    气泡宽度把手
    FilterBottomSheet.tsx      原生 dialog 模态底部抽屉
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
    App.tsx                    宿主示例：查询、条件/列头筛选、选择、导出、右键菜单、视图切换与档位切换
    DemoTable.tsx              表格壳示例：列头、排序、筛选漏斗、选择、行与状态
    DemoCards.tsx              卡片视图示例：键值摘要、状态/服务商/优先级/区域与展开详情
    demo-data.ts               中性示例数据、列配置与条件 spec
    demo-export.ts             示例宿主 CSV/JSON 下载
    demo.css                   演示页面布局与示例令牌覆盖
    hooks.ts                   媒体查询 hook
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
```

## 组件边界与复用方式

| 层 | 可独立复用的入口 | 复用边界 |
| --- | --- | --- |
| 表格几何与列宽 | `table-geometry.ts`、`useColumnWidths`、`TableParts.tsx`、`ColumnResizer.tsx` | 传入列规格、当前宽度与回调即可；`ColumnResizer` 可选 `onPreview` 做 DOM 即时预览并在松手时 `onChange` 提交；宽度持久化由 `useColumnWidths`/`useTablePreferences` 或宿主负责 |
| 表格偏好 | `useTablePreferences.ts` | 管理显隐/列序/列宽与存储键；不包含业务列定义、远端保存或 URL 状态 |
| 列序与显示选项 | `useColumnOrderDrag.ts`、`DisplayPanel.tsx` | 表头属性注入与三页签偏好面板；图标、列配置和偏好控制器由宿主传入 |
| 分页/表尾/横滚 | `TableFooter.tsx`、`TablePagination.tsx`、`TableScrollbar.tsx`、`useStickyFooterHeight.ts` | `TableFooter` 统一吸底表尾结构（范围统计、每页条数、分页器与可选 `scrollbar` 槽位），四档默认复用；其余原语只负责算法、DOM 代理与表尾高度测量；每页条数、分页请求与批量条内容归宿主 |
| 右键菜单 | `RowContextMenu.tsx` + `context-menu.ts` | 只渲染菜单与键盘/定位；动作、权限、禁用原因由宿主与可见行操作同源提供 |
| 浮层外壳 | `AnchoredPopover.tsx`、`useAnchoredPopover.ts`、`PopoverResizeHandle.tsx`、`FilterBottomSheet.tsx`、`Dialog.tsx` | 定位、三段式、关闭原因、宽度把手与模态焦点；不决定业务关闭语义 |
| 条件筛选 | `FilterConditionsPanel.tsx`、`FilterConditionChips.tsx`、`filter-condition-model.ts`、`filter-conditions.ts` | 字段 spec、草稿、chips 与匹配纯函数；URL/API、查询和业务计数由宿主传入 |
| 列头值筛 | `ColumnFilterPopover.tsx`、`FilterGroupTabsPanel.tsx` 及其子组件 | 选项、选中、排序、加载/错误、导出回调由宿主传入；示例按即时生效实现，导出/真实计数由宿主接线 |
| 视图切换 | `view-mode.ts`、`use-view-mode.ts`、`ViewModeToggle.tsx` | 纯函数解析断点默认与显式持久化偏好（非法值/读写异常回退）；hook 输出 `viewMode/setViewMode/isNarrow`；按钮组只负责语义与当前态，卡片与表格渲染及等价入口由宿主提供 |
| 业务宿主 | `src/demo/App.tsx`、`DemoTable.tsx`、`demo-data.ts` | 展示如何把上述原语接成完整表格页；实际项目替换为自身数据、字段、状态徽标、URL/API 与导出管线 |

### 四档裁剪

演示宿主顶部提供四档切换（仅用于展示配置，对应 `DemoCapabilities`）：

- **基础表**：表格本体、精确列宽、分页与共享吸底 `TableFooter`（范围统计/每页条数/分页器）；不渲染搜索、排序、筛选漏斗、选择列、操作列、批量条、显示选项、右键菜单和导出。
- **查找表**：增加排序、搜索与列头值筛选（气泡内搜索、选项排序、批量查找行），分页表尾沿用同一 `TableFooter`；不渲染选择列、操作列、批量条、显示选项、条件层和导出。
- **操作表**：增加选择与三态全选、粘性操作列、卡内停靠批量条（停靠在 `TableFooter` 上方，含“清除选择”与“反选当前页（N）”：只反转当前页可选项、保留其他页与筛选外已选）、代理横向滚动条（通过 `TableFooter` 顶部 `scrollbar` 槽位）、右键菜单、工具栏导出与“表格视图 / 卡片视图”切换（无显式偏好时窄屏卡片/桌面表格，手动选择持久化），不渲染显示选项、列序拖动和条件层。
- **工作台表**：增加显示选项三页签、列头列序拖动、Cloudflare 条件层、统一 chips/清除/重叠说明、多字段窄屏/卡片视图底部抽屉、筛选气泡导出菜单与计数 CSV；继续提供表格/卡片视图切换，表尾继续复用同一 `TableFooter`。

复用时应按真实任务只保留需要的能力组及其状态、DOM、样式和持久化，不保留空壳按钮或禁用占位；不要复制 `App.tsx` 的演示数据、档位开关或示例状态到生产页面。

## 宿主接线要点

- 数据、查询、URL 同步、选择集合、批量目标、分页请求、导出后端和权限留在宿主；通用组件只接收受控值和回调。
- `TableFooter` 默认吸底，宿主只需提供 `summary`、`pageSize`、`pagination` 与可选 `scrollbar`（通常为 `TableScrollbar`）；`footerRef` 交给 `useStickyFooterHeight` 供批量条/提示停靠，表卡片保持 `overflow: clip`。组件以最近纵向滚动容器（如弹窗 `.modal-body`）或页面视口作为吸底判定 root，在表卡片进入可吸底区域（预留表尾与表头高度）前保持流内 `position: relative`，进入后追加 `table-footer-sticky` 才切换为 `position: sticky; bottom: 0`，避免卡片整块位于可视区下方时 `sticky bottom` 被夹到卡片顶部；弹窗 `open` 变化后重算。弹窗/向导默认不强制吸底，长表弹窗需要分页常驻时可复用同一组件在内部滚动容器内吸底；只需流内表尾可传 `sticky={false}`。
- 选择停靠条（批量条）由宿主渲染在 `.table-card` 内、`TableFooter` 之前；存在已选集合时在选择类动作中提供“反选当前页（N）”（`invertSelectionIds` 纯函数 + `swap` 图标，N 为当前页可选项数）。反选只切换当前页可选项，其他页与筛选外已选保持不变；当前页无可选项或操作进行中禁用并说明原因；全部取消且无页外已选时批量条收起，不另建第二套批量条。
- 存储键由 `useTablePreferences`/`ColumnFilterPopover` 的配置传入；示例使用 `table-workbench.*` 演示前缀，生产替换为项目命名空间。
- 计数 CSV 前缀、来源标识与文件名由宿主提供；`downloadFilterCountsCsv` 只保留 BOM、CRLF、转义与原序规则，导出筛选结果只调用宿主回调。
- `demo-data.ts` 的条件字段 spec 与条件模型示例自包含；接入真实业务时替换为业务共享模型/查询契约，不要把业务字段和接口塞进通用组件。
- `Icon.tsx` 是简单图标适配层，可按宿主图标系统替换；`Chip`/`SplitButton` 同样可按项目设计系统替换外壳样式。
- 样式令牌使用 `--c-*`、`--topbar-h` 等 CSS 变量，宿主通过覆盖变量映射到自己的设计系统；`useAnchoredPopover` 用 `[data-popover-drawer="push"]` 标记推开式抽屉边界，示例本身没有抽屉，宿主需要时在对应容器上添加该属性。
- 示例默认实现即时生效模型；`filter-option-popover.md` 中的草稿/确认模式作为可选边界，综合案例不默认启用。
- 示例提供“表格视图 / 卡片视图”切换（操作表/工作台表档）：无显式偏好时 ≤800px 默认卡片单列、>800px 默认表格；手动选择写入 `table-workbench.demo-view-mode.v1`，刷新与跨断点优先于断点；卡片视图宽屏响应式多列网格、窄屏单列，摘要用键值对保留字段名（状态/服务商/优先级/区域）并支持展开更新时间/备注，提供排序下拉、选择当前页全部、列筛选抽屉与编辑等价入口；切换保留筛选/排序/分页/选择且只挂载一种视图；窄屏表格视图保留容器内横滚与底部抽屉；卡片不启用代理横向滚动条与右键菜单。接入宿主时工具栏默认控制在一行内：动作较多时按 `adaptive-responsive-guide` 的 `patterns.md` 决策树收纳（主操作常驻 + 原生 `<dialog>` 底部“更多操作”弹窗承载条件筛选/列筛选/显示选项/视图切换等次要动作，窄屏全宽贴底、桌面居中贴底，摘要/关闭、高度自适应且超限正文内滚；动作带图标/标题/描述/计数徽标，点击先关闭弹窗再打开对应面板/抽屉并回焦“更多”按钮；≤800px 搜索收为带可访问名与激活态的图标按钮 + 底部搜索弹窗，>800px 保留内联搜索；排序/选择当前页可移到卡片顶部控制条）；本示例为集中展示各档位能力保留直接按钮，生产接入按该规范收纳并由宿主按动作数量与宽度验证。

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
- 未覆盖：真实触屏硬件、读屏软件、Firefox/Safari 与深色主题专项回归；样式以示例令牌呈现，接入真实项目需按宿主令牌与浏览器矩阵复核；示例参考实现以单测与构建验证，实际入口浏览器走查在宿主项目同规则实现上完成。
