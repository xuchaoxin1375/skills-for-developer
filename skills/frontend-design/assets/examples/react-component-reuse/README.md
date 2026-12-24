# React 组件复用参考原型（列头值筛选弹窗）

- 类型：本 skill 的可运行 React 参考原型，不是归档快照，也不是可直接安装的 npm 包。
- 目标：把复杂浮层拆成可独立导入的 React 子组件、受控 props/回调和 hooks，用一个完整宿主演示说明“标准组件怎么拆、怎么接、怎么复用”。
- 范围：桌面上锚定列头触发按钮；真实窄视口（示例断点 `<=820px`）自动切换全屏底部抽屉；支持即时生效与草稿确认、加载/错误/空/无匹配、搜索与选项排序、批量选择、行级“仅看此项”、导出菜单、宽度拖动/键盘调整与移动左滑防漏色结构。
- 与规则的关系：行为契约与验收口径见 [列头值筛选弹窗标准](../../../../admin-console-design/references/filter-option-popover.md)。`admin-console-design` 中的 [无依赖原生 JS 示例](../../../../admin-console-design/assets/examples/filter-option-popover/README.md) 继续作为框架无关版本；本目录是 frontend-design 的 **纯 React 拆分参考实现**，不依赖原生 JS 引擎。

## 运行

在仓库根目录执行：

```bash
cd skills/frontend-design/assets/examples/react-component-reuse
pnpm install
pnpm dev
```

打开终端给出的本地地址（默认 Vite `http://127.0.0.1:5173/`）。`pnpm build` 会先执行 TypeScript 严格类型检查再构建。

## 文件

| 文件或目录 | 用途 |
| --- | --- |
| `src/App.tsx` | 业务宿主示例：表格、触发按钮、chips、模式/状态控制、导出回调与 toast；业务数据与导出管线只在这里 |
| `src/main.tsx` | React 入口，注入组件样式与演示样式 |
| `src/demo.css` | 演示宿主样式，不随组件复用 |
| `src/filter-option-popover/FilterOptionPopover.tsx` | 组合根：受控状态同步、草稿、回调、焦点、文档事件与 portal |
| `src/filter-option-popover/FilterPopoverShell.tsx` | 桌面锚定外壳与窄屏底部抽屉外壳（遮罩、头部、固定正文/底栏槽位） |
| `src/filter-option-popover/FilterFieldTabs.tsx` | 移动端字段页签、已选计数、roving tabindex 与方向键/Home/End |
| `src/filter-option-popover/FilterSortBar.tsx` | 可选表格排序快捷按钮 |
| `src/filter-option-popover/FilterSearchBar.tsx` | 搜索框、清空回焦与名称/计数选项排序 |
| `src/filter-option-popover/FilterOptionBulkBar.tsx` | 三态全选、反选、重复项/唯一项与说明入口 |
| `src/filter-option-popover/FilterOptionList.tsx` | 值清单与加载/错误/空/无匹配状态 |
| `src/filter-option-popover/FilterOptionRow.tsx` | 单行复选框、标签省略、计数、桌面快捷操作与左侧内容/右侧揭示裁剪层 |
| `src/filter-option-popover/FilterPopoverFooter.tsx` | 清除、导出、即时模式完成，草稿模式取消/确认 |
| `src/filter-option-popover/FilterExportMenu.tsx` | 导出计数/导出结果菜单，只调用宿主回调 |
| `src/filter-option-popover/hooks/useMediaQuery.ts` | 真实视口断点监听 |
| `src/filter-option-popover/hooks/useAnchoredPanel.ts` | 桌面锚定、视口夹取、上下翻转与箭头位置 |
| `src/filter-option-popover/hooks/usePopoverWidth.ts` | 宽度配置、持久化、拖动与键盘/双击/Esc 语义 |
| `src/filter-option-popover/hooks/useSwipeRevealRow.ts` | 移动行横向意图锁定、指针捕获、速度/距离吸合与点击抑制 |
| `src/filter-option-popover/filter-option-popover.css` | 样式与 `--fop-*` 令牌，统一限定在 `.fop-layer` 下 |
| `src/filter-option-popover/index.ts` | 统一导出组件、hooks 与类型 |
| `src/filter-option-popover/types.ts` | 字段、选择、模式、能力、标签与回调类型 |
| `src/filter-option-popover/labels.ts` | 默认中文文案与可覆盖标签 |
| `src/filter-option-popover/utils.ts` | 选择归一化、搜索/排序、宽度与焦点工具 |

## 组件拆分与复用方式

| 部分 | 可独立复用的入口 | 复用边界 |
| --- | --- | --- |
| 组合根 | `FilterOptionPopover` | 只需完整筛选弹窗时直接用它；宿主保留字段/计数、查询语义、URL 状态、权限、导出管线与结果数 |
| 外壳与定位 | `FilterPopoverShell` + `useAnchoredPanel` | 可替换宿主已有 shared popover/sheet 外壳；定位 hook 也可单独用于其他锚定气泡 |
| 页签 | `FilterFieldTabs` | 字段列表、当前字段、已选计数函数与切换回调都是 props；不内置筛选状态 |
| 排序与搜索 | `FilterSortBar` / `FilterSearchBar` | 只发事件，不直接改表数据或发请求；搜索词与选项排序由上层控制 |
| 批量与清单 | `FilterOptionBulkBar` / `FilterOptionList` / `FilterOptionRow` | 传入可见选项、选中集合与回调即可独立组合；加载/错误/空态由上层传入 |
| 行级手势 | `useSwipeRevealRow` | 返回行 `ref`、`onPointerDown`、行/按钮样式与 `swiping`；揭示裁剪层宽度统一由 `--fop-swipe-offset` 驱动 |
| 底栏与导出 | `FilterPopoverFooter` / `FilterExportMenu` | 导出只是回调入口；CSV/后端导出范围弹窗留在宿主 |
| 宽度调整 | `usePopoverWidth` | 可单独用于桌面浮层的宽度持久化、拖动、方向键/Home/End/Enter、双击还原与 Esc 取消 |

`FilterOptionPopover` 是这些部分的默认装配示例；需要替换某个区域时，可以直接导入对应子组件与 hook，再按 `index.ts` 的类型接线，而不是复制整份 HTML/CSS。

### 组合根 props

```tsx
<FilterOptionPopover
  open={open}
  activeFieldId={activeField}
  fields={fields}
  selection={selection}
  mode="instant" // 或 "draft"
  uiState="ready" // ready / loading / error / empty
  sort={sort}
  width={{ default: 320, min: 280, max: 720, storageKey: "your-app.filter-width" }}
  capabilities={{ exportMenu: true }}
  getTrigger={(fieldId) => triggerRefs.current[fieldId] ?? null}
  getResultCount={(next) => countFilteredRows(next)}
  onSelectionChange={(next, meta) => {
    if (!meta.draft) setSelection(next);
  }}
  onApply={(next) => setSelection(next)}
  onClose={() => setOpen(false)}
  onFieldChange={setActiveField}
  onSortChange={setSort}
  onExportCounts={({ field, options }) => exportCountsCsv(field, options)}
  onExportResults={({ selection, count }) => openExportDialog(selection, count)}
/>
```

- `open` 是受控的：由宿主打开，内部完成/取消/Esc/点外部后经 `onClose(reason)` 通知宿主改回 `false`。
- `selection` 是生效选择：组件保留本地乐观副本用于即时反馈，并在 prop 值变化时对齐；宿主应在 `onSelectionChange(..., { draft: false })` 与 `onApply` 中回写。
- `mode="draft"` 时草稿只存在组件内部，确认才提交并调用 `onApply`；取消/关闭/Esc/点外部丢弃草稿并调用 `onCancel`。
- `fields`、`selection`、`mode`、`uiState`、`sort`、`labels`、`capabilities`、`breakpoint`、`clearScope` 等可在运行中更新；`width` 配置变化会重新夹取/读取宽度。
- `getTrigger` 返回任意宿主触发按钮都会被外部点击判定识别，不要求 `data-fop-trigger`；若某块控件点击时应保持面板打开，给它加 `data-fop-ignore-outside`。
- 宿主责任：字段与选项计数、结果数计算、URL 状态、查询/分页联动、导出下载或后端请求、权限与审计。组件只负责浮层状态与交互。

### 样式与令牌

- 所有选择器都限定在 `.fop-layer` 下，不污染宿主页面；令牌通过 `--fop-*` 覆盖，例如 `--fop-primary`、`--fop-surface`、`--fop-border`、`--fop-elev-2`。
- 移动左滑的防漏色是结构性的：右侧揭示裁剪层 `overflow: hidden`，宽度等于 `--fop-swipe-offset`，蓝色操作按钮固定在其内部；内容区宽度用同一个偏移计算。不要改回“整行蓝色底层 + 透明度淡入”。
- 宿主已有共享锚定气泡/抽屉外壳时，优先复用宿主外壳；把本目录当作结构与行为参考，不照抄演示页配色与 mock 数据。

## 复用取舍与已知边界

- **核心必保留**：固定外框与唯一滚动区、搜索、计数、多选/全选/反选、行级“仅看此项”、清除、关闭/应用语义、加载/错误/空/无匹配、键盘与回焦、桌面锚定与窄屏底部抽屉。
- **可选增强**：表格排序快捷按钮、名称/计数选项排序、重复项/唯一项、导出计数/导出结果、宽度调整持久化、说明浮层；通过 `capabilities` 开关。
- **不放进通用组件**：示例数据、`App.tsx` 的 chips/toast/表格、CSV 文件名与下载实现、真实 API/URL 同步。
- **已知边界**：尚未做真实触屏设备、读屏软件与跨浏览器视觉回归；窄屏左滑是增强手势，生产接入需提供键盘/读屏可达的等价入口（例如行菜单或可聚焦操作），模态抽屉还需补齐完整焦点圈定/背景不可交互；样式使用演示令牌，接入时映射到宿主设计令牌。

## 已执行的验证（2026-12-24，Chrome 模拟环境）

- TypeScript 7 严格检查（`strict`、`noUnusedLocals`、`noUnusedParameters`）通过；Vite 生产构建通过。
- 桌面 1280×800：初始打开锚定在触发按钮下方并夹取在视口内；勾选、计数、chips 与表格结果同步；三态全选/反选/重复项正确；选项搜索与清空回焦；名称/计数排序；帮助浮层；导出计数/结果回调与 toast；草稿模式取消丢弃、确认提交；宽度方向键 +8/Enter 还原、拖动、Esc 取消拖动与持久化；点外部/Esc 关闭与回焦；加载/错误/空态外框保持 380px；控制台错误 0。
- 窄屏 393×852 与 320×720：真实窄视口直接进入底部抽屉，无页面横向溢出，底栏按钮单行可点，行高 44px；页签点击与方向键切换；左滑展开行时裁剪层宽度 84px、内容宽 282px，拖回/切行关闭时裁剪层立即归 0、行背景一致；移动“仅看此项”后选择生效并回焦复选框；“清除筛选”按窄屏全字段范围生效且保持面板打开；Esc 先关帮助再关面板，点遮罩关闭回焦窄屏触发入口；关闭后刷新/重开正常；控制台错误 0。
- 像素检查：393×852 左滑展开行的内容区域内未检出蓝色操作层像素；蓝色只出现在右侧揭示裁剪层内。
- 未覆盖：真实触屏设备、读屏软件、完整焦点陷阱、Firefox/Safari 与深色主题；接入生产前按 [列头值筛选弹窗标准](../../../../admin-console-design/references/filter-option-popover.md) 的验收清单补齐。
