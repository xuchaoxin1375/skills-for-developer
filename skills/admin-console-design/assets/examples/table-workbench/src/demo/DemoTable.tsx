import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  RefObject,
} from "react";
import { tableMinWidth } from "../lib/table-geometry.js";
import { ColumnResizer } from "../table/ColumnResizer.js";
import { FillerBodyCell, FillerHeaderCell, ResizableColgroup } from "../table/TableParts.js";
import type { ColumnHeaderDragProps } from "../table/useColumnOrderDrag.js";
import { Icon } from "../ui/Icon.js";
import {
  DEMO_STATUS_LABELS,
  type DemoColumnConfig,
  type DemoColumnKey,
  type DemoDataState,
  type DemoFilterKey,
  type DemoItem,
  type DemoSort,
  getDemoColumnOptionLabel,
  isDemoFilterKey,
} from "./demo-data.js";

export interface DemoCapabilities {
  sorting: boolean;
  search: boolean;
  columnFilters: boolean;
  selection: boolean;
  rowActions: boolean;
  rowMenu: boolean;
  export: boolean;
  exportFilterMenu: boolean;
  displayPrefs: boolean;
  columnOrder: boolean;
  conditionFilter: boolean;
  groupColumnFilter: boolean;
  proxyScrollbar: boolean;
  cardView: boolean;
}

export interface DemoTableProps {
  columns: readonly DemoColumnConfig[];
  widths: Record<DemoColumnKey, number>;
  rows: readonly DemoItem[];
  selectedIds: ReadonlySet<string>;
  activeFilterField: DemoFilterKey | null;
  filterValueCounts: Partial<Record<DemoFilterKey, number>>;
  capabilities: DemoCapabilities;
  sort: DemoSort;
  contextTargetId: string | null;
  dataState: DemoDataState;
  error: string | null;
  emptyMessage: string;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRetry: () => void;
  onResizeColumn: (key: DemoColumnKey, value: number) => void;
  onAutoFitColumn?: (key: DemoColumnKey) => void;
  onSort: (key: DemoColumnKey) => void;
  onToggleFilter: (key: DemoFilterKey) => void;
  onFilterButtonRef: (key: DemoFilterKey, element: HTMLButtonElement | null) => void;
  onTogglePageSelection: () => void;
  onToggleRowSelected: (item: DemoItem) => void;
  onEditRow: (item: DemoItem) => void;
  onRowClick: (item: DemoItem) => void;
  onOpenStatusHelp: () => void;
  onRowContextMenu: (event: ReactMouseEvent<HTMLTableRowElement>, item: DemoItem) => void;
  onRowKeyDown: (event: ReactKeyboardEvent<HTMLTableRowElement>, item: DemoItem) => void;
  getHeaderProps: (key: DemoColumnKey) => ColumnHeaderDragProps<DemoColumnKey>;
  dragLiveMessage: string;
  scrollRef: RefObject<HTMLElement | null>;
  tableRef?: RefObject<HTMLTableElement | null>;
}

function renderCell(item: DemoItem, key: DemoColumnKey) {
  switch (key) {
    case "name":
      return (
        <div className="demo-name-cell" title={`${item.name} (${item.id})`}>
          <span className="demo-name">{item.name}</span>
          <span className="demo-id">{item.id}</span>
        </div>
      );
    case "provider":
      return (
        <span className="demo-provider" title={getDemoColumnOptionLabel("provider", item.provider)}>
          <span className="demo-provider-mark" aria-hidden="true">
            {getDemoColumnOptionLabel("provider", item.provider).slice(0, 1)}
          </span>
          <span className="truncate">{getDemoColumnOptionLabel("provider", item.provider)}</span>
        </span>
      );
    case "status":
      return (
        <span className={`demo-badge demo-status-${item.status}`}>
          {DEMO_STATUS_LABELS[item.status]}
        </span>
      );
    case "priority":
      return <span className="demo-num">{item.priority}</span>;
    case "region":
      return <span className="truncate">{getDemoColumnOptionLabel("region", item.region)}</span>;
    case "updatedAt":
      return <span className="demo-mono">{item.updatedAt}</span>;
    case "notes":
      return (
        <span className="demo-notes truncate" title={item.notes}>
          {item.notes}
        </span>
      );
    default:
      return null;
  }
}

export function DemoTable({
  columns,
  widths,
  rows,
  selectedIds,
  activeFilterField,
  filterValueCounts,
  capabilities,
  sort,
  contextTargetId,
  dataState,
  error,
  emptyMessage,
  hasActiveFilters,
  onClearFilters,
  onRetry,
  onResizeColumn,
  onAutoFitColumn,
  onSort,
  onToggleFilter,
  onFilterButtonRef,
  onTogglePageSelection,
  onToggleRowSelected,
  onEditRow,
  onRowClick,
  onOpenStatusHelp,
  onRowContextMenu,
  onRowKeyDown,
  getHeaderProps,
  dragLiveMessage,
  scrollRef,
  tableRef,
}: DemoTableProps) {
  const leadingWidth = capabilities.selection ? 44 : 0;
  const trailingWidth = capabilities.rowActions ? 76 : 0;
  const totalColumns =
    columns.length + (capabilities.selection ? 1 : 0) + 1 + (capabilities.rowActions ? 1 : 0);
  const pageSelectableIds = rows.map((item) => item.id);
  const allPageSelected =
    pageSelectableIds.length > 0 && pageSelectableIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageSelectableIds.some((id) => selectedIds.has(id));

  return (
    <section
      ref={scrollRef}
      className="table-scroll demo-table-scroll"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: horizontally scrollable table region must be keyboard reachable
      tabIndex={0}
      aria-label="条目列表，可横向滚动"
    >
      <span className="sr-only" role="status" aria-live="polite">
        {dragLiveMessage}
      </span>
      <table
        ref={tableRef}
        className="data-table"
        style={{ minWidth: tableMinWidth(columns, widths, leadingWidth + trailingWidth) }}
      >
        <caption className="sr-only">条目列表</caption>
        <ResizableColgroup
          columns={columns}
          widths={widths}
          leadingWidth={capabilities.selection ? 44 : undefined}
          trailingWidth={capabilities.rowActions ? 76 : undefined}
        />
        <thead>
          <tr>
            {capabilities.selection ? (
              <th scope="col" className="col-check">
                <input
                  className="page-check"
                  type="checkbox"
                  aria-label={allPageSelected ? "取消选择当前页全部条目" : "选择当前页全部条目"}
                  checked={allPageSelected}
                  ref={(element) => {
                    if (element) element.indeterminate = somePageSelected && !allPageSelected;
                  }}
                  disabled={rows.length === 0}
                  onChange={onTogglePageSelection}
                />
              </th>
            ) : null}
            {columns.map((column, index) => {
              const sortable = capabilities.sorting && Boolean(column.sortKey);
              const activeSort = sortable && sort.key === column.key;
              const ariaSort =
                activeSort ? (sort.order === "asc" ? "ascending" : "descending") : sortable ? "none" : undefined;
              const nextOrder = activeSort && sort.order === "asc" ? "desc" : "asc";
              const filterable = capabilities.columnFilters && isDemoFilterKey(column.key);
              const filterKey = isDemoFilterKey(column.key) ? column.key : null;
              const filterCount = filterKey ? (filterValueCounts[filterKey] ?? 0) : 0;
              const dragProps = capabilities.columnOrder ? getHeaderProps(column.key) : {};
              return (
                <th
                  key={column.key}
                  scope="col"
                  className="data-col"
                  aria-sort={ariaSort}
                  style={{ width: widths[column.key] }}
                  {...dragProps}
                  data-column-key={column.key}
                >
                  <div className="th-head">
                    {sortable ? (
                      <button
                        className="th-sort"
                        type="button"
                        title={column.label}
                        aria-label={`按${column.label}${nextOrder === "asc" ? "升序" : "降序"}排序`}
                        onClick={() => onSort(column.key)}
                      >
                        <span className="th-sort-label">{column.label}</span>
                        <span className={`sort-icon${activeSort ? " active" : ""}`}>
                          <Icon
                            name={activeSort && sort.order === "asc" ? "chevronUp" : "chevronDown"}
                            size={13}
                          />
                        </span>
                      </button>
                    ) : (
                      <span className="th-label" title={column.label}>
                        {column.label}
                      </span>
                    )}
                    {column.key === "status" && capabilities.sorting ? (
                      <button
                        className="th-info"
                        type="button"
                        aria-label="查看状态判断标准"
                        title="查看状态判断标准"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenStatusHelp();
                        }}
                      >
                        <Icon name="info" size={14} />
                      </button>
                    ) : null}
                    {filterable && filterKey ? (
                      <button
                        ref={(element) => onFilterButtonRef(filterKey, element)}
                        className="th-filter"
                        type="button"
                        aria-label={
                          filterCount > 0
                            ? `筛选${column.label}，已选 ${filterCount} 项`
                            : `筛选${column.label}`
                        }
                        aria-haspopup="dialog"
                        aria-expanded={activeFilterField === filterKey}
                        aria-pressed={filterCount > 0}
                        title={filterCount > 0 ? `筛选${column.label}（已选 ${filterCount} 项）` : `筛选${column.label}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onToggleFilter(filterKey);
                        }}
                      >
                        <Icon name="filter" size={14} />
                      </button>
                    ) : null}
                  </div>
                  <ColumnResizer
                    label={column.label}
                    width={widths[column.key]}
                    min={column.min}
                    max={column.max}
                    defaultWidth={column.width}
                    onChange={(value) => onResizeColumn(column.key, value)}
                    onAutoFit={
                      onAutoFitColumn
                        ? () => onAutoFitColumn(column.key)
                        : undefined
                    }
                    isLast={index === columns.length - 1}
                  />
                </th>
              );
            })}
            <FillerHeaderCell />
            {capabilities.rowActions ? (
              <th scope="col" className="col-actions">
                <span className="sr-only">操作</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {dataState === "loading" ? (
            <tr>
              <td className="demo-table-state" colSpan={totalColumns}>
                <Icon name="loader" size={15} className="spin" /> 正在加载条目…
              </td>
            </tr>
          ) : dataState === "error" ? (
            <tr>
              <td className="demo-table-state" colSpan={totalColumns}>
                <span className="demo-state-error">
                  <Icon name="alertCircle" size={16} /> {error ?? "加载失败，请重试"}
                </span>
                <button className="btn btn-secondary btn-sm" type="button" onClick={onRetry}>
                  <Icon name="refresh" size={13} /> 重试
                </button>
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td className="demo-table-state" colSpan={totalColumns}>
                <span>{emptyMessage}</span>
                {hasActiveFilters ? (
                  <button className="btn btn-secondary btn-sm" type="button" onClick={onClearFilters}>
                    <Icon name="filterX" size={13} /> 清除筛选
                  </button>
                ) : null}
              </td>
            </tr>
          ) : (
            rows.map((item) => {
              const selected = selectedIds.has(item.id);
              const contextTarget = contextTargetId === item.id;
              return (
                <tr
                  key={item.id}
                  className={`${capabilities.rowActions ? "is-clickable " : ""}${
                    selected ? "is-selected " : ""
                  }${contextTarget ? "is-context-target" : ""}`.trim()}
                  tabIndex={capabilities.rowMenu ? 0 : undefined}
                  onContextMenu={(event) => onRowContextMenu(event, item)}
                  onKeyDown={(event) => onRowKeyDown(event, item)}
                  onClick={(event) => {
                    if (!capabilities.rowActions) return;
                    if (
                      (event.target as HTMLElement).closest(
                        "button, a, input, select, textarea, label, summary",
                      )
                    ) {
                      return;
                    }
                    if (window.getSelection()?.toString().trim()) return;
                    onRowClick(item);
                  }}
                >
                  {capabilities.selection ? (
                    <td className="col-check">
                      <input
                        className="row-check"
                        type="checkbox"
                        aria-label={`选择 ${item.name}`}
                        checked={selected}
                        onChange={() => onToggleRowSelected(item)}
                      />
                    </td>
                  ) : null}
                  {columns.map((column) => (
                    <td key={column.key} title={column.key === "name" ? item.name : undefined}>
                      {renderCell(item, column.key)}
                    </td>
                  ))}
                  <FillerBodyCell />
                  {capabilities.rowActions ? (
                    <td className="col-actions">
                      <span className="table-actions">
                        <button
                          className="icon-btn icon-btn-sm"
                          type="button"
                          aria-label={`编辑 ${item.name}`}
                          title="编辑条目"
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditRow(item);
                          }}
                        >
                          <Icon name="pencil" size={15} />
                        </button>
                      </span>
                    </td>
                  ) : null}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </section>
  );
}
