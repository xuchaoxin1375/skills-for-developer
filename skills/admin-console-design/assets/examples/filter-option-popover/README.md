# 列头值筛选弹窗参考组件（FilterOptionPopover）

- 类型：本 skill 的可运行参考实现，不是归档快照，也不是可直接安装的 npm 包；规则与组件契约见 [列头值筛选弹窗标准](../../../references/filter-option-popover.md)。纯 React 子组件与 hooks 拆分参考原型见 [React 组件复用参考原型](../../../../frontend-design/assets/examples/react-component-reuse/README.md)。
- 目标：把固定外框筛选气泡里的外壳、字段页签、搜索/排序、批量操作、值清单、行级“仅看此项”、底栏动作和移动端左滑手势，拆成可复制、可替换宿主框架的组件边界。
- 范围：桌面上锚定列头触发按钮；真实窄视口（示例断点 `<=820px`）自动切换全屏底部抽屉；支持即时生效与草稿确认两种模式、加载/错误/空态、导出菜单、宽度拖动/键盘调整。

## 文件

| 文件 | 用途 |
| --- | --- |
| `filter-option-popover-demo.html` | 无依赖演示页：示例数据、触发按钮、宿主筛选/排序/导出回调和演示控制（仅桌面显示模式/状态切换） |
| `filter-option-popover.js` | 框架无关的 `createFilterOptionPopover(config)` 实现：状态、渲染、事件、定位、宽度调整、底部抽屉、左滑手势与焦点管理 |
| `filter-option-popover.css` | 组件样式，限定在 `.fop-layer` 下，令牌通过 `--fop-*` 覆盖；动效支持 `prefers-reduced-motion` |
| `FilterOptionPopover.tsx` | React 19 类型化适配组件：props/回调映射到同一 JS 引擎，portal 到 `document.body`；直接给 React 业务复用，后续可保持 props 契约替换为原生 JSX 实现 |
| `filter-option-popover.d.ts` | 让 TypeScript 接受 `import "./filter-option-popover.js"` 副作用导入 |

直接打开 `filter-option-popover-demo.html`，或在仓库根目录执行：

```bash
python -m http.server 8000 --directory skills/admin-console-design/assets/examples/filter-option-popover
```

再访问 `http://127.0.0.1:8000/filter-option-popover-demo.html`。不要把示例页的 mock 数据与演示控制当成生产组件的一部分。

## 组件拆分

参考实现按职责拆成以下可复用部分；接入 React/Vue 时保留同样的边界，DOM 渲染替换为宿主组件即可：

| 部分 | 职责 | 在示例中的落点 |
| --- | --- | --- |
| 外壳与定位 | 桌面锚定、箭头、视口夹取/上下翻转、固定外框、宽度调整；窄屏遮罩 + 底部抽屉、页签/头部/底栏固定与唯一滚动区 | `renderPopover`、`positionPanel`、桌面 resize 事件 |
| 字段配置与选项模型 | 字段 id/标签/短标签/是否可排序、选项 id/标签/计数；业务查询、URL 与计数口径留在宿主 | `fields` 配置、`optionsFor`、`visibleOptions`、`sortedOptions` |
| 搜索与选项排序 | 搜索过滤、清空回焦、名称/计数排序；搜索变化只回列表顶部 | `renderSearchBox`、`input` 事件、`option-sort` |
| 批量操作 | 作用于当前可见选项的三态全选、反选、可选重复项/唯一项与说明入口 | `renderDynamic` 批量行、`select-all`/`invert`/`duplicates`/`uniques` |
| 值清单与行动作 | 桌面悬停/聚焦展开“仅看此项”并将计数向左推开；移动左滑露出操作；长标签省略保留完整值 | `renderDynamic` 行模板、`only-option`、左滑 pointer 事件 |
| 底栏与导出 | 左清除、右主操作；草稿模式取消/确认；可选导出菜单只调用宿主回调，不内置下载或导出管线 | `renderFooter`、`renderExportMenu`、`onExportCounts`/`onExportResults` |
| 状态区 | 加载、错误重试、空字段、无匹配；固定外框不随状态长高变矮 | `uiState`、`renderDynamic` 状态分支 |
| 焦点与键盘 | 打开/重渲染保持焦点、Esc 先关子菜单再关面板、关闭回触发点、页签方向键/Home/End、桌面宽度把手键盘语义 | `captureFocusKey`/`restoreFocusKey`、document keydown、resize keydown |

## 配置与事件（示意）

```js
const popover = createFilterOptionPopover({
  mount: document.body,
  fields: [
    {
      id: "status",
      label: "状态",
      shortLabel: "状态",
      sortable: true,
      options: [{ id: "active", label: "进行中", count: 7 }],
    },
  ],
  openFieldId: "status",
  mode: "instant", // "instant" | "draft"
  uiState: "ready", // "ready" | "loading" | "error" | "empty"
  selection: { status: ["active"] },
  initialSort: { fieldId: "status", order: "asc" },
  clearScope: "auto", // "auto"（窄屏清全部字段、桌面清当前字段）| "active-field" | "all-fields"
  width: { default: 320, min: 280, max: 720, storageKey: "your-app.filter-width" },
  capabilities: {
    tableSort: true,
    optionSort: true,
    bulkInvert: true,
    duplicatesAndUniques: true,
    help: true,
    exportMenu: true,
    resize: true,
  },
  getTrigger: (fieldId) => document.querySelector(`[data-fop-trigger="${fieldId}"]`),
  getResultCount: (selection) => filteredRows(selection).length,
  onSelectionChange: (selection, { fieldId, draft }) => {},
  onApply: (selection) => {},
  onClose: (reason) => {},
  onCancel: () => {},
  onSortChange: (sort) => {},
  onExportCounts: ({ field, options }) => {},
  onExportResults: ({ selection, count }) => {},
  onRetry: () => {},
  labels: {},
});
```

公开方法：`open(fieldId?)`、`close(reason?)`、`setMode("instant" | "draft")`、`setUiState(state)`、`setSelection(selection)`、`setFields(fields)`、`setSort(sort)`、`refresh()`、`getSelection()`、`getDraftSelection()`、`isOpen()`、`getPanel()`、`destroy()`。回调还支持 `onFieldChange(fieldId)`（页签切换时通知宿主同步当前字段）。

宿主责任：

- `fields` 的选项与计数由宿主查询/分面提供；空计数不要伪造，加载/错误状态由宿主切换 `uiState` 并触发 `onRetry`。
- `instant` 模式勾选即写宿主查询；`draft` 模式只改组件草稿，`确认` 才调用 `onApply`，`取消`/关闭/Esc/点外部/遮罩关闭丢弃草稿。只在组件外部通过 `onSelectionChange(..., { draft })` 更新预览时应区分草稿。
- `clearScope` 默认 `auto` 与参考设计一致：桌面列头气泡清当前字段，窄屏分组抽屉清全部字段并保持面板打开。业务需要不同范围时显式传入，别在组件外复制清理逻辑。
- 导出菜单是可选能力：`onExportCounts` 由宿主生成当前字段计数 CSV；`onExportResults` 打开项目已有导出范围弹层并预选当前筛选，不复制后端导出请求。没有回调时不渲染对应菜单项。
- 排序栏只负责显示状态和发出 `onSortChange`；排序字段/顺序如何驱动表格、是否回第 1 页由宿主决定。
- 把 `--fop-*` 令牌映射到宿主设计令牌；如宿主已有共享锚定气泡/抽屉外壳，优先扩展现有外壳，不要另写第二个近似气泡。示例 CSS 只为独立演示，接入时按宿主 class/组件模板替换。

## React 复用

入口文件注入一次样式与组件：

```tsx
import "./filter-option-popover.css";
import { FilterOptionPopover, type FilterField } from "./filter-option-popover/FilterOptionPopover";

// fields/options 来自业务；建议 useMemo 保持引用稳定，避免每次渲染 setFields。
<FilterOptionPopover
  open={open}
  activeFieldId={activeField}
  fields={fields}
  selection={selection}
  sort={sort}
  mode="instant"
  uiState={uiState}
  getResultCount={(next) => countFilteredRows(next)}
  getTrigger={(fieldId) => triggerRefs.current[fieldId] ?? null}
  onClose={() => setOpen(false)}
  onSelectionChange={(next, { draft }) => {
    if (!draft) setSelection(next);
  }}
  onApply={(next) => setSelection(next)}
  onSortChange={setSort}
  onExportCounts={({ field, options }) => exportCountsCsv(field, options)}
  onExportResults={({ selection, count }) => openExportDialog(selection, count)}
/>;
```

- `open` 受控：打开由宿主调用 `setOpen(true)`；关闭/完成/取消/Esc/点外部由内部触发后经 `onClose(reason)` 通知宿主改回 `false`。草稿确认通过 `onApply` 给出最终选择。
- `selection` 是已生效选择（受控）；草稿模式内部维护草稿，只在确认时经 `onApply` 回写；宿主可在 `onSelectionChange` 按 `meta.draft` 决定是否刷新列表。
- `fields`/`sort`/`mode`/`uiState` 由 props 同步；字段选项引用变化会调用 `setFields` 并保留仍存在字段的选择/搜索/选项排序。`labels`、`width`、`capabilities`、`breakpoint`、`clearScope` 在挂载时读取，运行中改动请更换组件 `key`。
- `getTrigger` 返回的任意宿主触发按钮会被外部点击判定识别；宿主按钮不必带 `data-fop-trigger`。若宿主想点击某些控件时保持面板打开，在控件上加 `data-fop-ignore-outside`。
- 这个适配层复用了上面已实测的 DOM/CSS/手势引擎，因此 React 侧无需重写滚动、定位和左滑状态；以后要改成纯 JSX 实现时保持 `FilterOptionPopoverProps` 契约即可。已通过 TypeScript 7 严格类型检查（`jsx: react-jsx`、`strict`），并用临时 Vite + React 19 构建在桌面与 393×852 视口跑过打开、勾选、排序、完成关闭、草稿底栏、点外部关闭与页签切换。

## 适配到 Vue 或其他框架的要点

- 保留三层：纯筛选状态模型（字段、选项、可见项/选中项、草稿/生效、清空范围）、展示组件（外壳、页签、搜索、清单、行、底栏、菜单）、手势/定位副作用（左滑、宽度拖动、锚点定位、焦点管理）。不要把所有逻辑塞进一个巨型组件，也不要把业务导出/URL 同步放进通用组件。
- 行左滑的交互最快路径是把 `useSwipeRevealRow` 一类 hook 接到行根元素、内容区、揭示裁剪层与右侧操作按钮，渲染仍由框架控制；保持 `touch-action: pan-y`、仅在横向意图确认后捕获指针、按速度/距离吸合。蓝色操作只放在宽度等于当前偏移的裁剪层里，内容区宽度用同一个偏移计算；不要用整行蓝色底层加透明度切换，否则子像素/过渡中间态会在不同条目出现不同漏光。关闭时偏移归 0 且裁剪层立即宽度 0。
- 桌面行“仅看此项”只做视觉展开（宽度/边距/透明度过渡），计数始终可见并随内容左移；不要用 `visibility:hidden` 或 `display:none` 隐藏计数，也不要把按钮嵌进 `<label>`。
- 移动底部的左滑是增强手势，不是可访问性的唯一路径；生产接入需提供键盘/读屏可到达的等价入口（如行菜单或可聚焦操作），并让 `aria-modal` 抽屉具备焦点圈定/背景不可交互。示例页只演示视觉与手势，不包含完整的焦点陷阱与读屏回归。

## 复用判断与已知边界

- 适合复用：固定外框外壳、字段页签、搜索+选项排序、批量行、值清单与行动作、底栏/导出菜单、加载/错误/空/无匹配状态、宽度调整与移动底部抽屉手势。
- 按业务取舍：面板内表格排序快捷按钮、按名称/计数排序选项、重复项/唯一项、导出计数/导出结果、帮助图标；不要默认照搬 WPS 的颜色/条件筛选、协作可见性、导出到新文档等电子表格专用能力。
- 不适合直接复用：业务字段名与数据、筛选查询参数和 URL 序列化、导出文件格式/后端接口、权限与审计策略、全局主题令牌。
- 示例的“计数”来自示例数组；真实业务中若分面计数由服务端返回，加载/刷新时保留上一份计数与清单，避免外框高度和滚动位置跳动（`uiState = "loading"` 的首次加载除外）。

## 已执行的验证（2026-12-24，Chrome 模拟环境）

- 桌面 1280×800：固定 380px 外框；悬停/聚焦展开“仅看此项”`58px` 且计数可见无重叠；搜索回顶与清空回焦；三态全选/反选；清除保持打开；导出菜单与宿主回调；草稿取消丢弃/确认应用；宽度方向键 8px 调节与持久化；Esc/面板外关闭与焦点回归；加载/错误/空态外框高度保持 380px；控制台错误 0。
- 窄视口 393×852 与 320×720：真实视口直接打开自动进入底部抽屉，无桌面版压缩残留或页面横向溢出；底部抽屉高度自适应、底栏按钮单行、行高 44px；左滑露出“仅看此项”时内容收窄而复选框/标签/计数保留；蓝色操作只存在于宽度为 `--fop-swipe-offset` 的裁剪层内，逐行检查拖回、吸合与关闭后无蓝色像素漏出，行与内容背景一致；页签、关闭/遮罩关闭/重开与回焦正常，控制台错误 0。
- React 适配层（`FilterOptionPopover.tsx`）：TypeScript 7 严格类型检查通过；临时 Vite + React 19 构建后验证桌面与 393×852 打开/勾选/排序/完成关闭/草稿底栏/点外部关闭/页签切换及宿主 trigger 回退关闭修复，控制台错误 0。
- 未覆盖：真实触屏设备、读屏软件、完整焦点陷阱与跨浏览器视觉回归；接入生产前按 [列头值筛选弹窗标准](../../../references/filter-option-popover.md) 的验收清单补齐。
