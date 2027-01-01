---
name: table-design
description: >
  使用共享表格套件（table-kit-*）或按 admin-console-design 四档规范设计、实现、评审 React 表格与类表格列表时加载。
  覆盖四档预设选择、精确列宽与填充列、选择作用域与批量模式、批量浮条自适应收纳、筛选回显与单一状态源、
  吸底表尾与停靠、浮层焦点回退、卡片视图、语义令牌与回退；与表格无关的表单、导航或纯后端接口不加载。
---

## 适用范围与优先级

- 本 skill 是共享表格套件（`table-kit-core`、`table-kit-ui`、`table-kit-presets`）的精简操作规则，用于设计、实现与评审 React 表格和类表格列表。
- 完整规范、四档边界与验收矩阵以 `admin-console-design` 的表格参考为准；项目 `AGENTS.md`、`DESIGN.md` 与既有验收记录优先于本 skill。
- 发生冲突时先按项目规则与完整规范处理，并把需要长期保留的差异写回项目文档或对应 skill，不在组件里静默偏离。
- 尚未接入 `table-kit-*` 的项目沿用同一套规则，复用项目内最接近的已验收表格原语与单元格模板。

## 开工顺序

1. 读项目 `AGENTS.md`、`DESIGN.md`、表格规范与最接近的参考实现，确认现有表格原语与样式入口。
2. 按任务选择四档之一，只启用真实需要的能力；显式关闭基础项时在设计说明写明理由。
3. 优先复用 `table-kit-ui` 原语或对应 recipe；数据、统一资源定位符(URL)状态、权限、导出与业务字段留在宿主。
4. 运行项目检查与验收，逐项记录通过、失败与未执行。

| 档位 | 适用任务 | 默认能力 |
| --- | --- | --- |
| `basic` | 只读预览、摘要列表 | 排序、列宽、分页、吸底表尾、状态、横向滚动 |
| `lookup` | 日常查找与浏览 | 基础 + 搜索、列头值筛 |
| `action` | 批量变更、导出、审核 | 查找 + 选择作用域、批量模式、行操作、导出、工具栏分档、卡片视图 |
| `workbench` | 列多、操作密集的宽表 | 操作 + 显示选项、列顺序、条件层、双筛选、独立滚动视口 |

## 规则

### `preset-first` 先选档位，只装配启用能力

先按任务选择四档并读取能力清单，基础表不初始化选择、批量浮条、显示选项等增强能力。

**Good**

```tsx
import { resolveTablePreset } from "table-kit-presets";

const { capabilities } = resolveTablePreset("basic");
// 只挂载排序、列宽、分页、表尾与状态
```

**Avoid**

```tsx
// 基础表同时初始化选择、批量浮条和显示选项
const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
```

### `shared-table-primitives` 复用共享表格原语

表壳、列宽、填充列、表尾、浮层与单元格模板只用套件原语或项目已验收共享原语，不新写近似表格与私有样式。

**Good**

```tsx
import { FillerBodyCell, FillerHeaderCell, ResizableColgroup } from "table-kit-ui/table";
import { tableMinWidth } from "table-kit-core";

<table className="data-table" style={{ minWidth: tableMinWidth(columns, widths, 120) }}>
  <ResizableColgroup columns={columns} widths={widths} leadingWidth={44} trailingWidth={76} />
  <thead>
    <tr>
      <th className="col-check" />
      {columns.map((column) => <th key={column.key}>{column.label}</th>)}
      <FillerHeaderCell />
      <th className="col-actions">操作</th>
    </tr>
  </thead>
</table>
```

**Avoid**

```tsx
<table className="orders-table">
  <col style={{ width: "30%" }} />
</table>
```

### `sorting-and-resize-baseline` 排序与列宽是基础配置

带表头的数据表默认保留表头排序与可拖动列宽；无排序语义的列保持普通表头，不渲染假排序控件。

**Good**

```tsx
const columns = [
  { key: "name", label: "名称", width: 220, min: 160, max: 520, sortKey: "name" },
  { key: "note", label: "备注", width: 240, min: 160, max: 520 },
];
```

**Avoid**

```tsx
<th aria-sort="none">
  <button type="button">备注</button>
</th>
```

### `exact-column-widths` 使用精确列宽与填充列

数据列使用精确像素宽度并由填充列吸收剩余空间；表头文案不得溢出或与列宽把手重叠。

**Good**

```tsx
<ResizableColgroup columns={visibleColumns} widths={widths} leadingWidth={44} />
```

**Avoid**

```tsx
<colgroup>
  <col style={{ width: "35%" }} />
  <col style={{ width: "65%" }} />
</colgroup>
```

### `selection-scope-explicit` 选择作用域必须显式

区分本页、当前筛选结果与全部已选；摘要、按钮、请求体与确认框显示同一作用域和数量。

**Good**

```tsx
import { summarizeSelection } from "table-kit-core";

const summary = summarizeSelection(selectedIds, filteredIds);
<button type="button">仅对当前筛选结果操作（{summary.inFilter}）</button>
```

**Avoid**

```tsx
<button type="button">批量删除（{selectedIds.size}）</button>
```

筛选后只缩小可见列表却按全部已选提交时，不能只显示筛选结果计数。

### `bulk-mode-checkboxes` 复选框默认隐藏但选择列常驻

默认隐藏复选框但保留 44px 选择列与行高；批量态与已选常驻，零选中引导浮条禁用动作并说明原因。

**Good**

```tsx
<div className="table-card" data-bulk-mode={bulkMode.batchActive ? "true" : "false"}>
  <BulkActionBar guideMode={bulkMode.guideMode} onCollapse={bulkMode.collapse} {...props} />
</div>
```

**Avoid**

```tsx
{showCheckboxes ? <col style={{ width: 44 }} /> : null}
```

隐藏时不得改变列宽、行高、列序或横向滚动位置，也不得只靠悬停才能操作。

### `bulk-dock-adaptive` 批量条放不下时收进“更多”

桌面批量条优先单行展示全部动作；放不下时自适应收进浮条内“更多”菜单，选择范围与收起保持可见；窄屏只保留摘要与 44px“操作”按钮。

**Good**

```tsx
import { BulkActionBar } from "table-kit-ui/table";

<BulkActionBar
  ariaLabel="条目批量操作"
  countText={`已选 ${selectedCount} 个条目`}
  actions={actions}
  desktopActions={desktopActions}
  selectionScope={<SelectionScopeTrigger {...scopeTriggerProps} />}
  onOpenSelectionScope={openSelectionScope}
/>
```

**Avoid**

```tsx
<section className="bulk-bar">
  <div className="bulk-row-1">{summary}</div>
  <div className="bulk-row-2">{actions}</div>
</section>
```

### `sticky-chrome-avoidance` 常驻条按实测高度避让

吸底表尾、批量条、横向滚动条与 Toast 按实测高度避让，不遮挡最后一行或可操作控件。

**Good**

```tsx
const [footerRef, footerHeight] = useStickyFooterHeight();
<div className="page" style={{ "--sticky-footer-height": `${footerHeight}px` }}>
  <TableFooter footerRef={footerRef} summary={summary} pagination={pagination} />
</div>
```

**Avoid**

```css
.bulk-bar {
  bottom: 72px;
}
```

### `table-scrollbar-modes` 滚动条按滚动所有者选型，槽位互斥

默认保持页面纵向滚动与表内原生横向滚动；需要吸底横向代理条时用 `TableScrollbar`；只有页面级分页宽表需要表头吸顶、横向与右侧纵向滚动条常驻时才启用独立滚动视口 `TableOverlayScrollbars`（`workbench` 档）。两种滚动条不与原生横向条并存，每张表横向条最多一条。

**Good**

```tsx
import { TableFooter, TableOverlayScrollbars } from "table-kit-ui";

<div className="table-card table-viewport-card">
  <div className="table-scroll-frame">
    <section ref={scrollRef} className="table-scroll" tabIndex={0} aria-label="条目列表，可横向滚动">
      {/* 表格内容 */}
    </section>
    <TableOverlayScrollbars
      targetRef={scrollRef}
      horizontalLabel="横向滚动条目列表"
      verticalLabel="纵向滚动条目列表"
    />
  </div>
  <TableFooter footerRef={footerRef} summary={summary} pagination={pagination} />
</div>
```

**Avoid**

```tsx
// 独立滚动视口与代理横向条同时挂载，或原生横向条未隐藏
<TableFooter scrollbar={<TableScrollbar targetRef={scrollRef} label="横向滚动条目列表" />} ... />
<TableOverlayScrollbars targetRef={scrollRef} horizontalLabel="横向滚动条目列表" verticalLabel="纵向滚动条目列表" />
```

- 独立滚动视口用 `.table-card.table-viewport-card` > `.table-scroll-frame` > `.table-scroll` 结构：隐藏 `.table-scroll` 原生滚动条但保留 `tabIndex={0}`、可访问名称、方向键与触控滚动；横向槽自动挂入同卡片 `TableFooter` 顶部 `.table-footer-scrollbar` 槽位（无表尾回退 frame 第二行），纵向槽占右侧 16px 独立列。
- 槽位避让吸顶表头、粘性左右列、吸底表尾与批量条；无溢出轴保留槽位，滑块满轨淡显、箭头禁用且不可拖。槽位与箭头 `tabIndex={-1}` 不新增 Tab 停靠；滚动条槽或箭头不得替代 `.table-scroll` 的键盘入口。
- 轻量横向代理条 `TableScrollbar` 只处理横向溢出显隐与 `scrollLeft` 同步，宿主需自行隐藏原生横向滚动条；不要用它实现纵向滚动。卡片视图不挂载表格滚动条槽位，页面本身不产生横向溢出。

### `filter-single-source` 同一筛选维度只有一个状态源

条件面板、chips、查询参数与计数共享同一状态；生效筛选必须有可移除 chips、结果计数与清除入口。

**Good**

```tsx
<FilterConditionChips state={conditionState} spec={spec} onRemove={removeCondition} onClearAll={clearAll} />
<FilterConditionsPanel state={conditionState} onApply={applyConditions} spec={spec} {...props} />
```

**Avoid**

```tsx
<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
  <option value="active">启用</option>
</select>
```

工具栏或表头不得再放同字段常驻下拉，形成可叠加的同字段条件。

### `overlay-focus-contract` 浮层复用共享外壳并回焦

锚定气泡、菜单、对话框与底部抽屉复用共享外壳，支持 Esc、点外关闭与关闭后回焦触发元素。

**Good**

```tsx
import { AnchoredPopover, Dialog } from "table-kit-ui";

<AnchoredPopover anchorRef={triggerRef} role="menu" portal label="选择范围" onDismiss={handleDismiss}>
  {menuItems}
</AnchoredPopover>
```

**Avoid**

```tsx
<div className="custom-popover" onClick={() => setOpen(false)}>
  {menuItems}
</div>
```

### `card-view-parity` 卡片视图保留等价入口

表格与卡片视图保留同等筛选、选择、分页与行操作入口，只挂载一种视图；断点默认与手动覆盖分开处理。

**Good**

```tsx
import { resolveListViewMode } from "table-kit-core";
import { ViewModeToggle } from "table-kit-ui";

const mode = resolveListViewMode(stored, isNarrow);
<ViewModeToggle value={mode} onChange={handleViewModeChange} />
```

**Avoid**

```tsx
{isNarrow ? <Cards items={items} /> : <Table items={items} />}
```

卡片视图缺少筛选、批量或行操作等价入口时，不因视口变窄而降级任务能力。

### `semantic-tokens-and-fallbacks` 只用语义令牌与共享预设

组件样式使用语义令牌与共享毛玻璃预设，提供无 `backdrop-filter`、减少透明、高对比与减少动效回退。

**Good**

```css
.glass-dock {
  /* 共享预设统一声明表面、边框、阴影与模糊 */
}
```

**Avoid**

```css
.my-popover {
  background: #ffffffcc;
  backdrop-filter: blur(12px);
}
```

### `host-boundary` 业务状态留在宿主

数据、URL 状态、权限、导出后端、对象名词与业务字段留在宿主，组件只接收受控 props、插槽与回调。

**Good**

```tsx
<BulkActionBar
  countText={`已选 ${selectedCount} 个域名`}
  actions={domainBulkActions}
  onOpenSelectionScope={openSelectionScope}
/>
```

**Avoid**

```tsx
function BulkActionBar() {
  const { data } = useQuery({ queryKey: ["domains"], queryFn: fetchDomains });
  return <button type="button">删除</button>;
}
```

## 自检

- [ ] 档位与启用能力匹配任务，没有默认挂载未使用能力。
- [ ] 表格结构与单元格模板复用共享原语，没有私有表格 CSS 或近似列宽实现。
- [ ] 选择作用域在摘要、按钮、请求与确认框中一致，筛选后动作范围明确。
- [ ] 复选框显隐不改变列宽、行高与滚动位置，零选中引导浮条说明禁用原因。
- [ ] 桌面批量条宽度足够时行内展示，放不下时收进“更多”，窄屏保持紧凑摘要。
- [ ] 吸底表尾、批量条、横向滚动条与 Toast 不互相遮挡。
- [ ] 滚动条按场景二选一且每表最多一条横向条：独立滚动视口用 `TableOverlayScrollbars`（含右侧纵向槽、槽位唯一、原生条隐藏），轻量横向代理用 `TableScrollbar`；两者不并存。
- [ ] 独立滚动视口槽位避让表头、粘性列、表尾与批量条；无溢出轴保留槽位且满轨淡显、箭头禁用；卡片视图不挂载滚动条槽位，键盘滚动仍可通过 `.table-scroll` 完成。
- [ ] 筛选、浮层、卡片视图、令牌回退与宿主边界符合上述规则。
- [ ] 已按项目验证入口运行检查并记录未执行项；视觉或交互改动已完成真实页面走查。
