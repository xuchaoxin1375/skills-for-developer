# 横向滚动容器里的表头吸顶

用于页面级宽表：页面纵向滚动、表格只在横向滚动包装（如 `.table-scroll`）内横滚，但希望表头跟随页面吸在顶部工具栏或固定顶栏下方。适用于单一原生 `<table>`，不拆表、不克隆表头、不改限高内部纵滚。若目标是表格在视口预算内独立承担纵横滚动、滚动条槽位常驻且横向槽随吸底表尾显示，改用[表格独立滚动视口与常驻滚动条](../../admin-console-design/references/table-scroll-viewport.md)；本文只处理保持页面纵向滚动、表内仅横向滚动的模式。

## 问题：横向滚动包装会劫持纵向 sticky

`overflow-x: auto` 的包装按规范会把另一轴的 `visible` 计算为 `auto`，因此同时成为纵向滚动容器。`thead th { position: sticky; top: 56px; }` 只相对包装自身生效；包装通常与整张表同高、自身不纵向滚动，表头会像没写 sticky 一样滚走。

常见替代方案及代价：

- 克隆表头 / 拆分表头表与表体：复制排序、筛选、列宽、拖动等交互，重复焦点、ARIA 与同步成本高。
- 包装改为 `overflow: visible`：会失去横向滚动，列被裁切或把页面撑出横向滚动。
- 包装限高并启用内部纵向滚动：改变页面滚动归属，影响吸底表尾、批量条、锚定气泡和页面回到顶部语义。

## 首选：单轴滚动容器 + 原生 sticky

Chromium 156+（含基于 Chromium 156 的 Electron 45）支持单轴滚动容器：`overflow-x: auto; overflow-y: clip`。计算值为 `overflow: auto clip`，包装只在横轴是滚动容器，不再成为纵向 sticky 的参照；`th` 的 `top` 相对视口生效，横向粘列（`left`/`right`）仍相对横滚包装生效。

```css
.table-scroll {
  overflow-x: auto;
  overflow-y: visible;
}

.table-scroll[data-sticky-head="native"] {
  overflow-y: clip;
}

.table-scroll[data-sticky-head="native"] .data-table thead th {
  position: sticky;
  top: var(--table-sticky-head-top, 0px);
  transform: none;
}
```

要点：

- **检测必须组合两个条件**：先查 `CSS.supports("named-feature(single-axis-scroll-container)")`，再在页面里探测 `overflow-x: auto; overflow-y: clip` 的计算值确为 `auto`/`clip`。特性未生效的引擎会把 `clip` 计算为 `hidden`，只看其中一个条件会误把包装变成纵向滚动容器。
- **由 JS 写属性门控样式**：检测通过后写 `data-sticky-head="native"`，CSS 以该属性选择器生效；不要只依赖 `@supports named-feature(...)`（部分 CSS 解析/格式化工具不识别该函数，且需要在同一处协调回退路径与清理逻辑）。
- **选择器特异性**：项目里 `.data-table thead th.data-col { position: relative }` 这类规则容易压过单类选择器；用 `[data-sticky-head="native"] .data-table thead th.data-col` 或等价更高特异性覆盖。
- **层级与底色**：普通表头 `z-index: 4`，交叉粘性单元格（同时 `top` + `left`/`right`）`z-index: 5`，表体粘性列 `3`；表头背景必须不透明。外层表卡需要裁剪圆角时用 `overflow: clip`，不要用会创建滚动容器的 `overflow: hidden`。
- **表格仍用 `border-collapse: separate`**，sticky 单元格边框才稳定；不要给 `thead`/`tr` 写 sticky，写在 `th`/`td` 上。

```js
function supportsSingleAxisScrollContainers(css = globalThis.CSS) {
  if (!css?.supports?.("named-feature(single-axis-scroll-container)")) return false;
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:absolute;width:0;height:0;visibility:hidden;" +
    "overflow-x:auto;overflow-y:clip;";
  document.body.appendChild(probe);
  try {
    const s = getComputedStyle(probe);
    return s.overflowX === "auto" && s.overflowY === "clip";
  } finally {
    probe.remove();
  }
}
```

## 不支持环境的回退：缓存几何 + 浮点 translateY

Firefox、Safari 等尚无单轴滚动容器时，保留单一原生表格，用 `th` 的 `translateY` 模拟吸顶；只在检测失败时启用，避免与原生路径叠加。

```css
@media (min-width: 801px) {
  .table-scroll[data-sticky-head="fallback"] thead th {
    transform: translateY(var(--table-sticky-head-offset, 0px));
  }
}
```

要点：

- **属性分流**：回退写 `data-sticky-head="fallback"`，原生写 `"native"`；原生路径不写偏移变量，回退路径不写原生粘顶定位，两者互不污染。
- **滚动回调不读布局**：用 `ResizeObserver` 观察滚动包装、工具栏 dock、内部 `<table>`、页面容器与根元素，并结合 `window.resize` 缓存 `tableTopDoc`、`tableBottomDoc`、`headerHeight`、`stickyTop`。`window.scroll`（`passive: true`）里只读取 `window.scrollY` 计算偏移并写 CSS 变量，不调用 `getBoundingClientRect()` / `getComputedStyle()`。
- **浮点偏移**：`raw = stickyTop - scrollTop`，`raw <= 0` 返回 0；`max = max(0, scrollBottom - headerHeight - scrollTop)`；返回 `min(raw, max)`。不要 `Math.round`，否则系统缩放或分数滚动偏移下会出现 1px 台阶。
- **末尾归还**：`max` 让表头在表格底边追上时随表格离开，形成流动态 → 粘住态 → 推离态。
- **性能边界**：回退路径由主线程滚动事件驱动，快速滚动仍有轻微拖尾，这是降级代价；不要为了回退去引入 `requestAnimationFrame` 外的布局读取或高频样式抖动。
- **清理**：断点切到卡片视图、无表格或组件卸载时移除 `data-sticky-head` 与两个 CSS 变量并断开监听，防止残留偏移影响普通布局。

## 与粘顶工具栏联动

表头吸顶通常与工具栏吸顶成对出现：工具栏 `position: sticky; top: var(--topbar-h)`，表头粘顶值等于**固定顶栏高度 + 工具栏外侧 dock 高度**（包含 dock 的 padding / 间距，不是内部卡片高度）。

- 工具栏高度会随筛选 chips 出现/清除、窗口缩放换行、窄屏按钮排列变化；用 `ResizeObserver(dock)` 更新 `--table-sticky-head-top` 并在值变化时派发重定位事件，不要监听 `scroll` 去改粘顶值。
- 原生路径只在初始挂载、`window.resize` 与 dock 尺寸变化时写变量；滚动过程中不执行 JS。
- 稳定锚定气泡（下拉筛选、显示选项等）若锚在工具栏或表头按钮上，在表头粘顶值/偏移变化时派发自定义事件，让气泡在下一帧按新位置重算；否则 chips 撑高工具栏后气泡会脱离触发按钮。
- 工具栏 dock 设置不透明背景并吸收底部间距（例如 `padding-bottom: 12px; margin-bottom: 4px`，内部 `.toolbar-card` 去掉 `margin-bottom`），避免滚动行从工具栏与表头之间透出。
- 是否在窄屏启用必须单独决策：窄屏若切卡片视图，直接关闭 hook 并让 CSS 媒体查询保持 `static`；窄屏若仍保留表格，要评估工具栏固定后的占屏高度（例如 390px 宽下工具栏可达 170px），再决定是否启用。

## 验证清单

- 机制：`data-sticky-head="native"`、滚动容器计算 `overflow: auto clip`、`th` 计算 `position: sticky` 且 `transform: none`、无偏移变量。
- 位置：滚动到吸附线后表头 `th` 顶与工具栏 dock 底差 ≤1px；滚动到表格末尾表头随表格归还；逐帧采样吸附后的差值稳定、无主线程 `translateY` 写入痕迹。
- 对齐：横向设置多个 `scrollLeft` 值，表头与表体列的最大 X 偏差为 0；粘左选择列/粘右操作列保持且背景不透明。
- 布局变化：chips 出现/清除、工具栏换行、气泡打开后粘顶值与表头位置更新；锚定气泡与触发按钮间距保持一致（如 12px），关闭后焦点回到触发按钮。
- 断点：越过断点时属性与 CSS 变量被清理，工具栏/表头恢复流内，页面无横向溢出。
- 回退：在不支持环境或用主世界脚本让检测返回 `false` 并重挂载，确认写 `data-sticky-head="fallback"`、偏移变量为浮点值、`th` 计算 `translateY`，吸附差值与横向列对齐仍为 0；恢复后重新启用原生路径。
- 回归：改动共享 hook 或选择器后，所有复用页面（包括未改业务的页面）都要在桌面与窄屏各走查一次；改动文件跑类型检查、单测、构建预算与 Biome，实际入口看控制台与服务端日志。
