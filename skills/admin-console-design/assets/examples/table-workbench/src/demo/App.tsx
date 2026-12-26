import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FilterConditionState } from "../lib/filter-condition-model.js";
import { matchesFilterConditions } from "../lib/filter-condition-model.js";
import {
  createFilterConditionDraft,
  filterConditionStateTouchesField,
  removeFilterConditionAt,
} from "../lib/filter-conditions.js";
import { downloadFilterCountsCsv, type FilterCountsExportPayload } from "../lib/filter-export.js";
import type { ColumnFilterOption } from "../lib/filter-option-utils.js";
import { normalizeOrderedFilterValues, summarizeFilterValues } from "../lib/filter-values.js";
import { clampPage } from "../lib/pagination.js";
import { invertSelectionIds } from "../lib/selection.js";
import type { PopoverDismissReason } from "../overlays/AnchoredPopover.js";
import {
  type TablePrefsOptions,
  useTablePreferences,
} from "../lib/table-preferences.js";
import { useStickyFooterHeight } from "../lib/use-sticky-footer-height.js";
import { useViewMode } from "../lib/use-view-mode.js";
import type { ListViewMode } from "../lib/view-mode.js";
import { ColumnFilterPopover } from "../filters/ColumnFilterPopover.js";
import { FilterConditionChips } from "../filters/FilterConditionChips.js";
import {
  FilterConditionsPanel,
  type FilterConditionsPanelCloseReason,
} from "../filters/FilterConditionsPanel.js";
import {
  FilterGroupTabsPanel,
  type FilterGroupTab,
} from "../filters/FilterGroupTabsPanel.js";
import { Dialog } from "../overlays/Dialog.js";
import { DisplayPanel } from "../table/DisplayPanel.js";
import { RowContextMenu, type RowContextMenuEntry } from "../table/RowContextMenu.js";
import { TableFooter } from "../table/TableFooter.js";
import { TablePagination } from "../table/TablePagination.js";
import { TableScrollbar } from "../table/TableScrollbar.js";
import { useColumnOrderDrag } from "../table/useColumnOrderDrag.js";
import { ViewModeToggle } from "../table/ViewModeToggle.js";
import { Chip } from "../ui/Chip.js";
import { Icon } from "../ui/Icon.js";
import { SplitButton } from "../ui/SplitButton.js";
import { DemoCards } from "./DemoCards.js";
import { DemoTable, type DemoCapabilities } from "./DemoTable.js";
import {
  DEMO_COLUMN_OPTIONS,
  DEMO_CONDITION_SPEC,
  DEMO_COLUMNS,
  DEMO_EMPTY_CONDITION_STATE,
  DEMO_FILTER_KEYS,
  DEMO_FILTER_LABELS,
  DEMO_ITEMS,
  DEMO_OPTIONAL_COLUMNS,
  DEMO_STATUS_LABELS,
  type DemoColumnConfig,
  type DemoColumnKey,
  type DemoConditionField,
  type DemoDataState,
  type DemoFilterKey,
  type DemoItem,
  type DemoOptionalColumnKey,
  type DemoSort,
  type DemoTier,
  getDemoColumnOptionLabel,
  itemConditionValues,
} from "./demo-data.js";
import { downloadItemsCsv, downloadItemsJson } from "./demo-export.js";

type ColumnFilters = Record<DemoFilterKey, string[]>;

const VIEW_MODE_STORAGE_KEY = "table-workbench.demo-view-mode.v1";

interface ContextMenuState {
  item: DemoItem;
  x: number;
  y: number;
  focusMode: "pointer" | "keyboard";
  returnFocus: HTMLElement | null;
}

const DEMO_PREFS_OPTIONS: TablePrefsOptions<DemoColumnConfig, DemoOptionalColumnKey> = {
  storageKey: "table-workbench.demo-table-prefs.v1",
  columns: DEMO_COLUMNS,
  optionalColumns: DEMO_OPTIONAL_COLUMNS,
  defaultVisible: { notes: true },
};

const EMPTY_CONDITION_STATE = DEMO_EMPTY_CONDITION_STATE as FilterConditionState<DemoConditionField>;
const EMPTY_COLUMN_FILTERS: ColumnFilters = { provider: [], status: [], region: [] };
const EMPTY_ITEMS: readonly DemoItem[] = [];

const TIER_INFO: readonly { key: DemoTier; label: string; description: string }[] = [
  {
    key: "basic",
    label: "基础表",
    description: "基础表：语义表格、精确列宽、分页与状态；不含查找、选择、列偏好与导出。",
  },
  {
    key: "lookup",
    label: "查找表",
    description: "查找表：增加排序、搜索和列头值筛选；不含批量选择、显示选项、条件层和导出。",
  },
  {
    key: "operations",
    label: "操作表",
    description: "操作表：增加选择与批量条、粘性操作列、右键菜单、导出和代理横向滚动条。",
  },
  {
    key: "workbench",
    label: "工作台表",
    description:
      "工作台表：增加显示选项三页签、列头列序拖动、Cloudflare 条件层、多字段窄屏抽屉与筛选导出菜单。",
  },
];

function emptyColumnFilters(): ColumnFilters {
  return { provider: [], status: [], region: [] };
}

function fieldValue(item: DemoItem, field: DemoFilterKey): string {
  if (field === "provider") return item.provider;
  if (field === "status") return item.status;
  return item.region;
}

function itemMatchesQuery(item: DemoItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    item.id,
    item.name,
    item.provider,
    getDemoColumnOptionLabel("provider", item.provider),
    item.status,
    DEMO_STATUS_LABELS[item.status],
    item.region,
    getDemoColumnOptionLabel("region", item.region),
    item.notes,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

function filterDemoItems(
  items: readonly DemoItem[],
  query: string,
  conditionState: FilterConditionState<DemoConditionField>,
  columnFilters: ColumnFilters,
  excludeColumnFilter?: DemoFilterKey,
): DemoItem[] {
  return items.filter((item) => {
    if (!itemMatchesQuery(item, query)) return false;
    if (!matchesFilterConditions(itemConditionValues(item), conditionState, DEMO_CONDITION_SPEC)) {
      return false;
    }
    for (const field of DEMO_FILTER_KEYS) {
      if (excludeColumnFilter === field) continue;
      const selected = columnFilters[field];
      if (selected.length > 0 && !selected.includes(fieldValue(item, field))) return false;
    }
    return true;
  });
}

function buildFieldOptions(field: DemoFilterKey, base: readonly DemoItem[]): ColumnFilterOption[] {
  return DEMO_COLUMN_OPTIONS[field].map((option) => ({
    id: option.id,
    label: option.label,
    count: base.filter((item) => fieldValue(item, field) === option.id).length,
  }));
}

function sortDemoItems(items: readonly DemoItem[], sort: DemoSort): DemoItem[] {
  const direction = sort.order === "asc" ? 1 : -1;
  return [...items].sort((left, right) => {
    if (sort.key === "priority") {
      if (left.priority !== right.priority) return (left.priority - right.priority) * direction;
    } else {
      const diff = String(left[sort.key]).localeCompare(String(right[sort.key]), "zh-CN");
      if (diff !== 0) return diff * direction;
    }
    return left.id.localeCompare(right.id);
  });
}

export function App() {
  const prefs = useTablePreferences(DEMO_PREFS_OPTIONS);
  const { viewMode, setViewMode, isNarrow } = useViewMode(VIEW_MODE_STORAGE_KEY);
  const [tier, setTier] = useState<DemoTier>("workbench");
  const [dataState, setDataState] = useState<DemoDataState>("ready");
  const [query, setQuery] = useState("");
  const [conditionState, setConditionState] =
    useState<FilterConditionState<DemoConditionField>>(EMPTY_CONDITION_STATE);
  const [conditionDraft, setConditionDraft] = useState(() =>
    createFilterConditionDraft(EMPTY_CONDITION_STATE, DEMO_CONDITION_SPEC),
  );
  const [conditionOpen, setConditionOpen] = useState(false);
  const [conditionFocusId, setConditionFocusId] = useState<number | null>(null);
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>(emptyColumnFilters);
  const [columnFilterOpen, setColumnFilterOpen] = useState<DemoFilterKey | null>(null);
  const [groupFilterOpen, setGroupFilterOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [statusHelpOpen, setStatusHelpOpen] = useState(false);
  const [sort, setSort] = useState<DemoSort>({ key: "updatedAt", order: "desc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const conditionTriggerRef = useRef<HTMLButtonElement>(null);
  const displayTriggerRef = useRef<HTMLButtonElement>(null);
  const groupTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterButtonRefs = useRef<Partial<Record<DemoFilterKey, HTMLButtonElement | null>>>({});
  const activeColumnAnchorRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [setStickyFooterElement, stickyFooterHeight] = useStickyFooterHeight();

  const capabilities = useMemo<DemoCapabilities>(
    () => ({
      sorting: tier !== "basic",
      search: tier !== "basic",
      columnFilters: tier !== "basic",
      selection: tier === "operations" || tier === "workbench",
      rowActions: tier === "operations" || tier === "workbench",
      rowMenu: tier === "operations" || tier === "workbench",
      export: tier === "operations" || tier === "workbench",
      exportFilterMenu: tier === "workbench",
      displayPrefs: tier === "workbench",
      columnOrder: tier === "workbench",
      conditionFilter: tier === "workbench",
      groupColumnFilter: tier === "workbench",
      proxyScrollbar: tier === "operations" || tier === "workbench",
      cardView: tier === "operations" || tier === "workbench",
    }),
    [tier],
  );
  const effectiveViewMode: ListViewMode = capabilities.cardView ? viewMode : "table";

  const drag = useColumnOrderDrag<DemoColumnKey>({
    getLabel: (key) => DEMO_COLUMNS.find((column) => column.key === key)?.label ?? key,
    onMove: (key, targetKey, edge) => prefs.moveColumnTo(key, targetKey, edge),
  });

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showToast(message: string) {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }

  const baseItems = dataState === "empty" ? EMPTY_ITEMS : DEMO_ITEMS;
  const effectiveQuery = capabilities.search ? query : "";
  const effectiveConditionState = capabilities.conditionFilter ? conditionState : EMPTY_CONDITION_STATE;
  const effectiveColumnFilters = capabilities.columnFilters ? columnFilters : EMPTY_COLUMN_FILTERS;

  const filteredItems = useMemo(
    () =>
      sortDemoItems(
        filterDemoItems(baseItems, effectiveQuery, effectiveConditionState, effectiveColumnFilters),
        sort,
      ),
    [baseItems, effectiveQuery, effectiveConditionState, effectiveColumnFilters, sort],
  );

  const columnOptions = useMemo<Record<DemoFilterKey, ColumnFilterOption[]>>(
    () => ({
      provider: buildFieldOptions("provider", filterDemoItems(baseItems, effectiveQuery, effectiveConditionState, effectiveColumnFilters, "provider")),
      status: buildFieldOptions("status", filterDemoItems(baseItems, effectiveQuery, effectiveConditionState, effectiveColumnFilters, "status")),
      region: buildFieldOptions("region", filterDemoItems(baseItems, effectiveQuery, effectiveConditionState, effectiveColumnFilters, "region")),
    }),
    [baseItems, effectiveQuery, effectiveConditionState, effectiveColumnFilters],
  );

  const readyItems = dataState === "ready" ? filteredItems : [];
  const total = readyItems.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = clampPage(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageItems = readyItems.slice(start, start + pageSize);
  const resultCount = dataState === "ready" ? filteredItems.length : 0;
  const canExport = dataState === "ready" && filteredItems.length > 0;

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const activeColumnFilter = columnFilterOpen;
  const visibleColumns = capabilities.displayPrefs ? prefs.visibleColumns : DEMO_COLUMNS;
  const filterValueCounts = useMemo<Partial<Record<DemoFilterKey, number>>>(
    () => ({
      provider: columnFilters.provider.length,
      status: columnFilters.status.length,
      region: columnFilters.region.length,
    }),
    [columnFilters],
  );
  const selectedColumnCount = DEMO_FILTER_KEYS.reduce(
    (sum, field) => sum + columnFilters[field].length,
    0,
  );
  const hasActiveFilters =
    (capabilities.search && query.trim() !== "") ||
    (capabilities.columnFilters && selectedColumnCount > 0) ||
    (capabilities.conditionFilter && conditionState.conditions.length > 0);
  const emptyMessage = dataState === "empty"
    ? "当前没有条目。"
    : hasActiveFilters
      ? "没有匹配的条目。"
      : "当前没有条目。";

  const selectedItems = useMemo(
    () => DEMO_ITEMS.filter((item) => selectedIds.has(item.id)),
    [selectedIds],
  );
  const allPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));
  const hiddenSelectedCount = selectedItems.filter(
    (item) => !filteredItems.some((filtered) => filtered.id === item.id),
  ).length;

  const conditionOverlapNotice = DEMO_FILTER_KEYS.some(
    (field) =>
      columnFilters[field].length > 0 &&
      filterConditionStateTouchesField(conditionState, field, DEMO_CONDITION_SPEC),
  )
    ? "列头筛选中已有同字段条件，结果需同时满足条件层与列头层。"
    : undefined;

  function overlapNote(field: DemoFilterKey) {
    return filterConditionStateTouchesField(conditionState, field, DEMO_CONDITION_SPEC)
      ? "同字段已设置条件筛选，结果需同时满足两层。"
      : undefined;
  }

  function resetOverlays() {
    setConditionOpen(false);
    setColumnFilterOpen(null);
    setGroupFilterOpen(false);
    setDisplayOpen(false);
    setContextMenu(null);
  }

  function handleViewModeChange(next: ListViewMode) {
    setViewMode(next);
    if (next === "card") {
      setColumnFilterOpen(null);
      setContextMenu(null);
    } else if (!isNarrow) {
      setGroupFilterOpen(false);
    }
  }

  function changeTier(next: DemoTier) {
    resetOverlays();
    setTier(next);
    setQuery("");
    setConditionState(EMPTY_CONDITION_STATE);
    setConditionDraft(createFilterConditionDraft(EMPTY_CONDITION_STATE, DEMO_CONDITION_SPEC));
    setColumnFilters(emptyColumnFilters());
    setSelectedIds(new Set());
    setSort({ key: "updatedAt", order: "desc" });
    setPage(1);
  }

  function openConditionPanel(focusIndex?: number) {
    setColumnFilterOpen(null);
    setGroupFilterOpen(false);
    setDisplayOpen(false);
    const draft = createFilterConditionDraft(conditionState, DEMO_CONDITION_SPEC);
    setConditionDraft(draft);
    setConditionFocusId(focusIndex !== undefined ? (draft.conditions[focusIndex]?.id ?? null) : null);
    setConditionOpen(true);
  }

  function closeConditionPanel(reason?: FilterConditionsPanelCloseReason) {
    setConditionOpen(false);
    if (reason !== "outside") {
      window.requestAnimationFrame(() => conditionTriggerRef.current?.focus());
    }
  }

  function applyConditions(next: FilterConditionState<DemoConditionField>) {
    setConditionState(next);
    setConditionOpen(false);
    setPage(1);
    window.requestAnimationFrame(() => conditionTriggerRef.current?.focus());
  }

  function clearConditionLayer() {
    setConditionState(EMPTY_CONDITION_STATE);
    setConditionDraft(createFilterConditionDraft(EMPTY_CONDITION_STATE, DEMO_CONDITION_SPEC));
    setPage(1);
  }

  function removeCondition(index: number) {
    setConditionState((current) => removeFilterConditionAt(current, index, DEMO_CONDITION_SPEC));
    setPage(1);
  }

  function openColumnFilter(field: DemoFilterKey) {
    if (columnFilterOpen === field) {
      setColumnFilterOpen(null);
      return;
    }
    setConditionOpen(false);
    setGroupFilterOpen(false);
    setDisplayOpen(false);
    activeColumnAnchorRef.current = filterButtonRefs.current[field] ?? null;
    setColumnFilterOpen(field);
  }

  function closeColumnFilter(field: DemoFilterKey, reason?: PopoverDismissReason) {
    setColumnFilterOpen(null);
    if (reason !== "outside") {
      window.requestAnimationFrame(() => filterButtonRefs.current[field]?.focus());
    }
  }

  function onFilterButtonRef(field: DemoFilterKey, element: HTMLButtonElement | null) {
    filterButtonRefs.current[field] = element;
    if (columnFilterOpen === field) activeColumnAnchorRef.current = element;
  }

  function setFieldSelection(field: DemoFilterKey, ids: readonly string[]) {
    const order = DEMO_COLUMN_OPTIONS[field].map((option) => option.id);
    const normalized = normalizeOrderedFilterValues(ids, order) ?? [];
    setColumnFilters((current) => ({ ...current, [field]: normalized }));
    setPage(1);
  }

  function toggleColumnOption(field: DemoFilterKey, id: string) {
    setColumnFilters((current) => {
      const values = new Set(current[field]);
      if (values.has(id)) values.delete(id);
      else values.add(id);
      const order = DEMO_COLUMN_OPTIONS[field].map((option) => option.id);
      return { ...current, [field]: normalizeOrderedFilterValues([...values], order) ?? [] };
    });
    setPage(1);
  }

  function openGroupFilter() {
    if (groupFilterOpen) {
      setGroupFilterOpen(false);
      return;
    }
    setConditionOpen(false);
    setColumnFilterOpen(null);
    setDisplayOpen(false);
    setGroupFilterOpen(true);
  }

  function closeGroupFilter(reason?: PopoverDismissReason) {
    setGroupFilterOpen(false);
    if (reason !== "outside") {
      window.requestAnimationFrame(() => groupTriggerRef.current?.focus());
    }
  }

  function clearAllFilters(focusSearch = false) {
    setQuery("");
    setConditionState(EMPTY_CONDITION_STATE);
    setConditionDraft(createFilterConditionDraft(EMPTY_CONDITION_STATE, DEMO_CONDITION_SPEC));
    setColumnFilters(emptyColumnFilters());
    setConditionOpen(false);
    setPage(1);
    if (focusSearch) window.requestAnimationFrame(() => searchInputRef.current?.focus());
  }

  function handleExportCounts(payload: FilterCountsExportPayload) {
    const result = downloadFilterCountsCsv({
      prefix: "table-workbench",
      source: "items",
      ...payload,
    });
    showToast(`已导出「${payload.fieldLabel}」计数 CSV（${result.rowCount} 行）`);
  }

  function handleExportResults() {
    if (!canExport) return;
    const filename = downloadItemsCsv(filteredItems);
    showToast(`已导出筛选结果 ${filteredItems.length} 条：${filename}`);
    if (groupFilterOpen) {
      setGroupFilterOpen(false);
      window.requestAnimationFrame(() => groupTriggerRef.current?.focus());
    } else if (columnFilterOpen) {
      const field = columnFilterOpen;
      setColumnFilterOpen(null);
      window.requestAnimationFrame(() => filterButtonRefs.current[field]?.focus());
    }
  }

  function handleExportFilteredCsv() {
    if (!canExport) return;
    const filename = downloadItemsCsv(filteredItems);
    showToast(`已导出筛选结果 ${filteredItems.length} 条：${filename}`);
  }

  function handleExportFilteredJson() {
    if (!canExport) return;
    const filename = downloadItemsJson(filteredItems);
    showToast(`已导出筛选结果 JSON（${filteredItems.length} 条）：${filename}`);
  }

  function handleExportSelectedCsv() {
    if (selectedItems.length === 0) return;
    const filename = downloadItemsCsv(selectedItems);
    showToast(`已导出所选 ${selectedItems.length} 条：${filename}`);
  }

  function togglePageSelection() {
    setSelectedIds((current) => {
      const next = new Set(current);
      const allSelected = pageItems.length > 0 && pageItems.every((item) => next.has(item.id));
      for (const item of pageItems) {
        if (allSelected) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  }

  function invertPageSelection() {
    if (pageItems.length === 0) return;
    setSelectedIds((current) =>
      invertSelectionIds(
        current,
        pageItems.map((item) => item.id),
      ),
    );
  }

  function toggleRowSelected(item: DemoItem) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  function handleSort(key: DemoColumnKey) {
    setSort((current) =>
      current.key === key
        ? { key, order: current.order === "asc" ? "desc" : "asc" }
        : { key, order: "asc" },
    );
    setPage(1);
  }

  function handleEditRow(item: DemoItem) {
    showToast(`编辑 ${item.name}（示例宿主回调）`);
  }

  async function copyItemName(name: string) {
    try {
      await navigator.clipboard.writeText(name);
      showToast(`已复制 ${name}`);
    } catch {
      showToast(`复制失败：${name}`);
    }
  }

  function openRowContextMenu(
    event: ReactMouseEvent<HTMLTableRowElement>,
    item: DemoItem,
  ) {
    if (!capabilities.rowMenu) return;
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest("input, textarea, select, a[href], [contenteditable='true']")
    ) {
      return;
    }
    if (window.getSelection()?.toString().trim()) return;
    event.preventDefault();
    setContextMenu({
      item,
      x: event.clientX,
      y: event.clientY,
      focusMode: "pointer",
      returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    });
  }

  function handleRowKeyDown(event: ReactKeyboardEvent<HTMLTableRowElement>, item: DemoItem) {
    if (!capabilities.rowMenu) return;
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    setContextMenu({
      item,
      x: Math.min(window.innerWidth - 270, rect.left + 320),
      y: rect.bottom - 4,
      focusMode: "keyboard",
      returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    });
  }

  function closeRowContextMenu(restoreFocus: boolean) {
    const current = contextMenu;
    setContextMenu(null);
    if (restoreFocus && current?.returnFocus?.isConnected) {
      current.returnFocus.focus({ preventScroll: true });
    }
  }

  function contextMenuItems(item: DemoItem): RowContextMenuEntry[] {
    return [
      {
        kind: "item",
        id: "open",
        label: "查看详情",
        icon: "eye",
        onSelect: () => showToast(`查看 ${item.name} 详情（示例宿主回调）`),
      },
      {
        kind: "item",
        id: "copy",
        label: "复制名称",
        icon: "copy",
        onSelect: () => {
          void copyItemName(item.name);
        },
      },
      {
        kind: "item",
        id: "edit",
        label: "编辑条目",
        icon: "pencil",
        onSelect: () => handleEditRow(item),
      },
      { kind: "separator", id: "separator" },
      {
        kind: "item",
        id: "archive",
        label: "归档",
        icon: "trash",
        disabled: true,
        disabledReason: "示例中不可用",
        onSelect: () => showToast("归档"),
      },
    ];
  }

  const activeTier = TIER_INFO.find((item) => item.key === tier) ?? TIER_INFO[TIER_INFO.length - 1]!;
  const pageStyle = { "--sticky-footer-height": `${stickyFooterHeight}px` } as CSSProperties;
  const groups: FilterGroupTab[] = DEMO_FILTER_KEYS.map((field) => ({
    key: field,
    label: DEMO_FILTER_LABELS[field],
    options: columnOptions[field],
    selected: columnFilters[field],
    onToggle: (id) => toggleColumnOption(field, id),
    onSelectionChange: (ids) => setFieldSelection(field, ids),
    loading: dataState === "loading",
    error: dataState === "error" ? "选项加载失败，请重试" : null,
    onRetry: () => setDataState("ready"),
    notice: overlapNote(field),
    sortable: capabilities.sorting,
    sortOrder: sort.key === field ? sort.order : null,
    onSortChange: capabilities.sorting
      ? (order) => {
          setSort({ key: field, order });
          setPage(1);
        }
      : undefined,
  }));

  return (
    <main className="demo-page" style={pageStyle}>
      <header className="demo-header">
        <div>
          <h1>表格工作台基线 · 组件复用综合案例</h1>
          <p className="demo-subtitle">
            同一套共享原语演示从基础表到完整工作台的四档裁剪；切换档位只装配所需能力，不创建另一套近似组件。
          </p>
        </div>
        <div className="demo-controls">
          <div className="demo-tier-switch" role="group" aria-label="能力档位">
            {TIER_INFO.map((item) => (
              <button
                key={item.key}
                className={`demo-tier-btn${tier === item.key ? " is-active" : ""}`}
                type="button"
                aria-pressed={tier === item.key}
                onClick={() => changeTier(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="demo-state-select">
            <span>数据状态</span>
            <select
              className="select"
              value={dataState}
              onChange={(event) => setDataState(event.target.value as DemoDataState)}
            >
              <option value="ready">就绪</option>
              <option value="loading">加载中</option>
              <option value="error">错误</option>
              <option value="empty">空数据</option>
            </select>
          </label>
        </div>
        <p className="demo-tier-desc">{activeTier.description}</p>
      </header>

      <section className="demo-toolbar-card" aria-label="表格工具栏">
        {capabilities.search ? (
          <div className="demo-search-field">
            <Icon name="search" size={15} />
            <label className="sr-only" htmlFor="demo-table-search">
              搜索条目
            </label>
            <input
              id="demo-table-search"
              ref={searchInputRef}
              type="search"
              className="demo-search-input"
              placeholder="搜索名称、ID、服务商、区域或备注"
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
            {query ? (
              <button
                className="demo-search-clear"
                type="button"
                aria-label="清除搜索"
                title="清除搜索"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  window.requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
              >
                <Icon name="x" size={13} />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="demo-toolbar-actions">
          {capabilities.cardView ? (
            <ViewModeToggle value={effectiveViewMode} onChange={handleViewModeChange} />
          ) : null}
          {capabilities.conditionFilter ? (
            <button
              ref={conditionTriggerRef}
              className="btn btn-secondary"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={conditionOpen}
              onClick={() => {
                if (conditionOpen) closeConditionPanel("close");
                else openConditionPanel();
              }}
            >
              <Icon name="filter" size={15} /> 条件筛选
              {conditionState.conditions.length > 0 ? (
                <span className="demo-count-badge">{conditionState.conditions.length}</span>
              ) : null}
            </button>
          ) : null}
          {(isNarrow || effectiveViewMode === "card") && capabilities.groupColumnFilter ? (
            <button
              ref={groupTriggerRef}
              className="btn btn-secondary"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={groupFilterOpen}
              onClick={openGroupFilter}
            >
              <Icon name="filter" size={15} /> 列筛选
              {selectedColumnCount > 0 ? (
                <span className="demo-count-badge">{selectedColumnCount}</span>
              ) : null}
            </button>
          ) : null}
          {capabilities.displayPrefs ? (
            <button
              ref={displayTriggerRef}
              className="btn btn-secondary"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={displayOpen}
              onClick={() => {
                if (displayOpen) {
                  setDisplayOpen(false);
                  return;
                }
                setConditionOpen(false);
                setColumnFilterOpen(null);
                setGroupFilterOpen(false);
                setDisplayOpen(true);
              }}
            >
              <Icon name="columns" size={15} /> 显示选项
            </button>
          ) : null}
          {capabilities.export ? (
            <SplitButton
              label="导出筛选结果 CSV"
              icon="fileDown"
              onPrimary={handleExportFilteredCsv}
              items={[
                {
                  id: "csv",
                  label: "导出当前筛选 CSV",
                  description: `共 ${filteredItems.length} 条`,
                  icon: "fileDown",
                  onSelect: handleExportFilteredCsv,
                },
                {
                  id: "json",
                  label: "导出当前筛选 JSON",
                  description: "保留全部字段",
                  icon: "copy",
                  onSelect: handleExportFilteredJson,
                },
              ]}
              menuLabel="更多导出选项"
              disabled={!canExport}
            />
          ) : null}
        </div>
      </section>

      {hasActiveFilters ? (
        <div className="chips-row demo-chips-row" aria-label="生效筛选">
          {capabilities.search && query.trim() ? (
            <Chip
              label="搜索"
              value={query.trim()}
              onRemove={() => {
                setQuery("");
                setPage(1);
                window.requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
            />
          ) : null}
          {capabilities.conditionFilter && conditionState.conditions.length > 0 ? (
            <FilterConditionChips
              state={conditionState}
              spec={DEMO_CONDITION_SPEC}
              onEdit={openConditionPanel}
              onRemove={removeCondition}
              onClearAll={clearConditionLayer}
              showClearAll={false}
            />
          ) : null}
          {capabilities.columnFilters
            ? DEMO_FILTER_KEYS.map((field) => {
                const values = columnFilters[field];
                if (values.length === 0) return null;
                const summary = summarizeFilterValues(
                  values.map((value) => getDemoColumnOptionLabel(field, value)),
                );
                return (
                  <Chip
                    key={field}
                    label={DEMO_FILTER_LABELS[field]}
                    value={summary.text}
                    title={`${DEMO_FILTER_LABELS[field]}：${summary.title}`}
                    onRemove={() => setFieldSelection(field, [])}
                  />
                );
              })
            : null}
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => clearAllFilters(capabilities.search)}
          >
            <Icon name="filterX" size={13} /> 清除全部
          </button>
        </div>
      ) : null}

      <section className="demo-table-section" aria-label="条目表格">
        <div
          className={`table-card demo-table-card${
            capabilities.proxyScrollbar ? " has-proxy-scrollbar" : ""
          }`}
        >
          {effectiveViewMode === "card" ? (
            <div className="demo-card-controls" aria-label="卡片视图选项">
              {capabilities.sorting ? (
                <label className="demo-state-select">
                  <span>排序</span>
                  <select
                    className="select"
                    aria-label="排序"
                    value={`${sort.key}:${sort.order}`}
                    onChange={(event) => {
                      const [key, order] = event.target.value.split(":");
                      setSort({ key: key as DemoColumnKey, order: order === "asc" ? "asc" : "desc" });
                      setPage(1);
                    }}
                  >
                    {DEMO_COLUMNS.filter((column) => column.sortKey).flatMap((column) => [
                      <option key={`${column.key}:asc`} value={`${column.key}:asc`}>
                        {column.label}（升序）
                      </option>,
                      <option key={`${column.key}:desc`} value={`${column.key}:desc`}>
                        {column.label}（降序）
                      </option>,
                    ])}
                  </select>
                </label>
              ) : null}
              {capabilities.selection ? (
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  disabled={pageItems.length === 0}
                  onClick={togglePageSelection}
                >
                  {allPageSelected ? "取消选择当前页全部条目" : "选择当前页全部条目"}
                </button>
              ) : null}
              {capabilities.sorting ? (
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={() => setStatusHelpOpen(true)}
                >
                  <Icon name="info" size={14} /> 状态标准
                </button>
              ) : null}
            </div>
          ) : null}
          {effectiveViewMode === "card" ? (
            <DemoCards
              columns={visibleColumns}
              rows={pageItems}
              selectedIds={selectedIds}
              capabilities={capabilities}
              dataState={dataState}
              error={dataState === "error" ? "条目加载失败，请重试。" : null}
              emptyMessage={emptyMessage}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={() => clearAllFilters(capabilities.search)}
              onRetry={() => setDataState("ready")}
              onToggleRowSelected={toggleRowSelected}
              onEditRow={handleEditRow}
            />
          ) : (
            <DemoTable
              columns={visibleColumns}
              widths={prefs.prefs.widths}
              rows={pageItems}
              selectedIds={selectedIds}
              activeFilterField={activeColumnFilter}
              filterValueCounts={filterValueCounts}
              capabilities={capabilities}
              sort={sort}
              contextTargetId={contextMenu?.item.id ?? null}
              dataState={dataState}
              error={dataState === "error" ? "条目加载失败，请重试。" : null}
              emptyMessage={emptyMessage}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={() => clearAllFilters(capabilities.search)}
              onRetry={() => setDataState("ready")}
              onResizeColumn={(key, value) => prefs.setWidth(key, value)}
              onSort={handleSort}
              onToggleFilter={openColumnFilter}
              onFilterButtonRef={onFilterButtonRef}
              onTogglePageSelection={togglePageSelection}
              onToggleRowSelected={toggleRowSelected}
              onEditRow={handleEditRow}
              onRowClick={handleEditRow}
              onOpenStatusHelp={() => setStatusHelpOpen(true)}
              onRowContextMenu={openRowContextMenu}
              onRowKeyDown={handleRowKeyDown}
              getHeaderProps={drag.getHeaderProps}
              dragLiveMessage={capabilities.columnOrder ? drag.liveMessage : ""}
              scrollRef={scrollRef}
            />
          )}
          {capabilities.selection && selectedItems.length > 0 ? (
            <section className="bulk-bar" aria-label="条目批量操作">
              <span className="bulk-count">
                已选 {selectedItems.length} 个条目
                {hiddenSelectedCount > 0 ? `，其中 ${hiddenSelectedCount} 个不在当前筛选结果` : ""}
              </span>
              <div className="bulk-actions">
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  disabled={pageItems.length === 0}
                  title={
                    pageItems.length === 0
                      ? "当前页没有可选择的条目"
                      : `切换当前页 ${pageItems.length} 个条目的勾选状态，其他页与筛选外已选保持不变`
                  }
                  onClick={invertPageSelection}
                >
                  <Icon name="swap" size={14} /> 反选当前页（{pageItems.length}）
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={handleExportSelectedCsv}
                >
                  <Icon name="fileDown" size={14} /> 导出所选 CSV
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                >
                  清除选择
                </button>
              </div>
            </section>
          ) : null}
          <TableFooter
            footerRef={setStickyFooterElement}
            scrollbar={
              capabilities.proxyScrollbar && effectiveViewMode === "table" ? (
                <TableScrollbar targetRef={scrollRef} label="横向滚动条目列表" />
              ) : null
            }
            summary={
              <>
                第 {total === 0 ? 0 : start + 1}–{Math.min(start + pageSize, total)} 条，共 {total} 条
              </>
            }
            pageSize={{
              value: pageSize,
              options: [5, 10, 20],
              onChange: (next) => {
                setPageSize(next);
                setPage(1);
              },
            }}
            pagination={
              <TablePagination
                page={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
                label="条目分页"
              />
            }
          />
        </div>
      </section>

      {capabilities.conditionFilter && conditionOpen ? (
        <FilterConditionsPanel
          anchorRef={conditionTriggerRef}
          spec={DEMO_CONDITION_SPEC}
          title="条件筛选"
          draft={conditionDraft}
          appliedCount={conditionState.conditions.length}
          focusConditionId={conditionFocusId}
          notice={conditionOverlapNotice}
          onChange={setConditionDraft}
          onApply={applyConditions}
          onClearAll={clearConditionLayer}
          onClose={closeConditionPanel}
        />
      ) : null}

      {capabilities.columnFilters && activeColumnFilter ? (
        <ColumnFilterPopover
          key={activeColumnFilter}
          columnLabel={DEMO_FILTER_LABELS[activeColumnFilter]}
          fieldKey={activeColumnFilter}
          anchorRef={activeColumnAnchorRef}
          narrow={isNarrow}
          options={columnOptions[activeColumnFilter]}
          selected={columnFilters[activeColumnFilter]}
          onToggle={(id) => toggleColumnOption(activeColumnFilter, id)}
          onSelectionChange={(ids) => setFieldSelection(activeColumnFilter, ids)}
          onClear={() => setFieldSelection(activeColumnFilter, [])}
          onClose={(reason) => closeColumnFilter(activeColumnFilter, reason)}
          exportCount={resultCount}
          onExportCounts={capabilities.exportFilterMenu ? handleExportCounts : undefined}
          onExportResults={capabilities.exportFilterMenu ? handleExportResults : undefined}
          entityNoun="条目"
          loading={dataState === "loading"}
          error={dataState === "error" ? "选项加载失败，请重试" : null}
          onRetry={() => setDataState("ready")}
          notice={overlapNote(activeColumnFilter)}
          sortable={capabilities.sorting}
          sortOrder={sort.key === activeColumnFilter ? sort.order : null}
          onSortChange={
            capabilities.sorting
              ? (order) => {
                  setSort({ key: activeColumnFilter, order });
                  setPage(1);
                }
              : undefined
          }
        />
      ) : null}

      {capabilities.groupColumnFilter &&
      groupFilterOpen &&
      (isNarrow || effectiveViewMode === "card") ? (
        <FilterGroupTabsPanel
          label="筛选条目"
          tabsLabel="筛选字段"
          groups={groups}
          onClose={closeGroupFilter}
          onClearAll={() => {
            setColumnFilters(emptyColumnFilters());
            setPage(1);
          }}
          exportCount={resultCount}
          onExportCounts={capabilities.exportFilterMenu ? handleExportCounts : undefined}
          onExportResults={capabilities.exportFilterMenu ? handleExportResults : undefined}
          entityNoun="条目"
        />
      ) : null}

      {capabilities.displayPrefs && displayOpen ? (
        <DisplayPanel
          prefs={prefs}
          columns={DEMO_COLUMNS}
          optionalColumns={DEMO_OPTIONAL_COLUMNS}
          anchorRef={displayTriggerRef}
          onClose={() => setDisplayOpen(false)}
        />
      ) : null}

      {contextMenu ? (
        <RowContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          targetLabel={contextMenu.item.name}
          ariaLabel={`${contextMenu.item.name} 操作`}
          items={contextMenuItems(contextMenu.item)}
          focusMode={contextMenu.focusMode}
          onClose={closeRowContextMenu}
        />
      ) : null}

      <Dialog
        open={statusHelpOpen}
        onClose={() => setStatusHelpOpen(false)}
        title="状态判断标准"
        subtitle="示例宿主提供的状态说明；实际判断规则由业务数据定义。"
        width={560}
        footer={
          <button className="btn btn-primary" type="button" onClick={() => setStatusHelpOpen(false)}>
            知道了
          </button>
        }
      >
        <div className="demo-status-help">
          <p>运行中：最近同步成功，且未处于待处理或暂停状态。</p>
          <p>待处理：等待首次处理或人工确认。</p>
          <p>已暂停：由管理员主动暂停。</p>
          <p>异常：最近一次同步或校验失败，可查看错误详情后重试。</p>
        </div>
      </Dialog>

      {toast ? (
        <div className="demo-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </main>
  );
}
