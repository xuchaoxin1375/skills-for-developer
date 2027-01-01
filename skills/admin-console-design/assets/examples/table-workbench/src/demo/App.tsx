import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type BulkGuideListState,
  bulkGuideDisabledReason,
  bulkGuideSubText,
} from "../lib/bulk-mode.js";
import type { CardDisplayMode } from "../lib/card-display-mode.js";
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
import {
  invertSelectionIds,
  replaceSelectionIds,
  summarizeSelection,
  toggleSelectionIds,
} from "../lib/selection.js";
import {
  type TablePrefsOptions,
  useTablePreferences,
} from "../lib/table-preferences.js";
import { useBulkMode } from "../lib/use-bulk-mode.js";
import { useCardDisplayMode } from "../lib/use-card-display-mode.js";
import { useStickyFooterHeight } from "../lib/use-sticky-footer-height.js";
import { planToolbarOverflow } from "../lib/toolbar-overflow.js";
import { useToolbarTier } from "../lib/use-toolbar-tier.js";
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
import type { PopoverDismissReason } from "../overlays/AnchoredPopover.js";
import { CardDetailPanel } from "../overlays/CardDetailPanel.js";
import { Dialog } from "../overlays/Dialog.js";
import {
  ToolbarInlineAction,
  ToolbarMoreSheet,
  type ToolbarMoreSheetItem,
} from "../overlays/ToolbarMoreSheet.js";
import { DisplayPanel } from "../table/DisplayPanel.js";
import { CardDisplayModeToggle } from "../table/CardDisplayModeToggle.js";
import {
  BulkActionBar,
  type BulkActionMenuItem,
  BulkActionTrigger,
} from "../table/BulkActionBar.js";
import { RowContextMenu, type RowContextMenuEntry } from "../table/RowContextMenu.js";
import {
  SelectionScopeMenu,
  SelectionScopeTrigger,
} from "../table/SelectionScopeMenu.js";
import { TableFooter } from "../table/TableFooter.js";
import { TablePagination } from "../table/TablePagination.js";
import { TableScrollbar } from "../table/TableScrollbar.js";
import { useColumnAutoFit } from "../table/use-column-auto-fit.js";
import { useColumnOrderDrag } from "../table/useColumnOrderDrag.js";
import { ViewModeToggle } from "../table/ViewModeToggle.js";
import { Chip } from "../ui/Chip.js";
import { Icon } from "../ui/Icon.js";
import { SplitButton } from "../ui/SplitButton.js";
import { buildDemoCardFields, compactCardDetailKeys, DEMO_CARD_DETAILED_KEYS } from "./card-fields.js";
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
  isDemoColumnKey,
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
const DEFAULT_SORT: DemoSort = { key: "updatedAt", order: "desc" };

const TIER_INFO: readonly { key: DemoTier; label: string; description: string }[] = [
  {
    key: "basic",
    label: "基础表",
    description: "基础表：语义表格、共享表头排序、基础列宽、分页与状态；不含搜索、选择、列显示偏好与导出。",
  },
  {
    key: "lookup",
    label: "查找表",
    description: "查找表：增加搜索和列头值筛选；不含批量选择、显示选项、条件层和导出。",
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
  const { cardDisplayMode, setCardDisplayMode } = useCardDisplayMode(
    "table-workbench.demo-card-display-mode.v1",
  );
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
  const [sort, setSort] = useState<DemoSort>(DEFAULT_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreItemId, setMoreItemId] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<DemoItem | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const toolbarRef = useRef<HTMLElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const conditionTriggerRef = useRef<HTMLButtonElement>(null);
  const displayTriggerRef = useRef<HTMLButtonElement>(null);
  const bulkInlineTriggerRef = useRef<HTMLButtonElement>(null);
  const scopeTriggerRef = useRef<HTMLButtonElement>(null);
  const bulkBarId = useId();
  const scopeMenuId = useId();
  const [scopeOpen, setScopeOpen] = useState(false);
  const bulkMode = useBulkMode({
    selectedCount: selectedIds.size,
    inlineTriggerRef: bulkInlineTriggerRef,
    moreTriggerRef,
  });
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterButtonRefs = useRef<Partial<Record<DemoFilterKey, HTMLButtonElement | null>>>({});
  const activeColumnAnchorRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [setStickyFooterElement, stickyFooterHeight] = useStickyFooterHeight();
  const toolbarTier = useToolbarTier(toolbarRef);

  const capabilities = useMemo<DemoCapabilities>(
    () => ({
      sorting: true,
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
  const cardView = effectiveViewMode === "card";
  const showInlineToolbarActions = !isNarrow && toolbarTier !== "compact";
  const showInlineViewSwitch = !isNarrow && toolbarTier === "wide";
  const inlineCondition = showInlineToolbarActions && capabilities.conditionFilter;
  const inlineDisplay = showInlineToolbarActions && capabilities.displayPrefs;
  const inlineViewSwitch = showInlineViewSwitch && capabilities.cardView;
  const inlineExport = showInlineToolbarActions && capabilities.export;
  const inlineBulkAction = showInlineToolbarActions && capabilities.selection;
  const showGroupFilterEntry = (isNarrow || cardView) && capabilities.groupColumnFilter;
  const conditionAnchorRef = inlineCondition ? conditionTriggerRef : moreTriggerRef;
  const displayAnchorRef = inlineDisplay ? displayTriggerRef : moreTriggerRef;
  const compactDetailKeys = compactCardDetailKeys(prefs.prefs.columnOrder, prefs.prefs.columns);

  const drag = useColumnOrderDrag<DemoColumnKey>({
    getLabel: (key) => DEMO_COLUMNS.find((column) => column.key === key)?.label ?? key,
    onMove: (key, targetKey, edge) => prefs.moveColumnTo(key, targetKey, edge),
  });
  const fit = useColumnAutoFit<DemoColumnKey>({
    tableRef,
    columns: DEMO_COLUMNS,
    setWidth: prefs.setWidth,
  });
  const columnFitUnavailableReason = cardView
    ? "当前为卡片视图，切换到表格视图后可用"
    : dataState === "loading"
      ? "正在读取条目，加载完成后可用"
      : null;
  function handleAutoFitColumn(key: DemoColumnKey) {
    if (columnFitUnavailableReason) return;
    fit.fitColumn(key);
  }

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
  const filteredIds = useMemo(() => filteredItems.map((item) => item.id), [filteredItems]);
  const pageIds = useMemo(() => pageItems.map((item) => item.id), [pageItems]);
  const selectionSummary = useMemo(
    () => summarizeSelection(selectedIds, filteredIds),
    [selectedIds, filteredIds],
  );
  const selectedOnPage = pageIds.filter((id) => selectedIds.has(id)).length;
  const allPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.id));
  const hiddenSelectedCount = selectedItems.filter(
    (item) => !filteredItems.some((filtered) => filtered.id === item.id),
  ).length;
  const guideListState: BulkGuideListState =
    dataState === "loading"
      ? "loading"
      : dataState === "error"
        ? "error"
        : dataState === "empty" || filteredItems.length === 0
          ? "empty"
          : "ready";
  const guideSubText = bulkGuideSubText({
    state: guideListState,
    objectNoun: "条目",
    cardView,
  });
  const moreItem = moreItemId
    ? (DEMO_ITEMS.find((item) => item.id === moreItemId) ?? null)
    : null;
  const moreItemFields = moreItem ? buildDemoCardFields(moreItem, compactDetailKeys) : [];
  const activeToolbarFilterCount = selectedColumnCount + conditionState.conditions.length;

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
    setScopeOpen(false);
    setContextMenu(null);
  }

  function openSelectionScope(trigger: HTMLButtonElement | null) {
    if (trigger) scopeTriggerRef.current = trigger;
    resetOverlays();
    setMoreOpen(false);
    setScopeOpen(true);
  }

  function toggleSelectionScope() {
    if (scopeOpen) {
      setScopeOpen(false);
      return;
    }
    openSelectionScope(scopeTriggerRef.current);
  }

  function openSelectionScopeFromNarrow(anchor: HTMLButtonElement) {
    scopeTriggerRef.current = anchor;
    openSelectionScope(anchor);
  }

  function handleViewModeChange(next: ListViewMode) {
    setViewMode(next);
    setMoreOpen(false);
    setConditionOpen(false);
    setColumnFilterOpen(null);
    setGroupFilterOpen(false);
    setDisplayOpen(false);
    setScopeOpen(false);
    setContextMenu(null);
  }

  function handleCardSortChange(value: string) {
    const [key, order] = value.split(":");
    if (!key || !isDemoColumnKey(key) || (order !== "asc" && order !== "desc")) return;
    setSort({ key, order });
    setPage(1);
    setMoreOpen(false);
  }

  function handleCardDisplayModeChange(mode: CardDisplayMode) {
    setCardDisplayMode(mode);
    setMoreOpen(false);
  }

  function changeTier(next: DemoTier) {
    resetOverlays();
    setMoreOpen(false);
    setMoreItemId(null);
    setDetailItem(null);
    setTier(next);
    setQuery("");
    setConditionState(EMPTY_CONDITION_STATE);
    setConditionDraft(createFilterConditionDraft(EMPTY_CONDITION_STATE, DEMO_CONDITION_SPEC));
    setColumnFilters(emptyColumnFilters());
    setSelectedIds(new Set());
    bulkMode.reset();
    setSort(DEFAULT_SORT);
    setPage(1);
  }

  function openConditionPanel(focusIndex?: number) {
    setMoreOpen(false);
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
      window.requestAnimationFrame(() => conditionAnchorRef.current?.focus());
    }
  }

  function applyConditions(next: FilterConditionState<DemoConditionField>) {
    setConditionState(next);
    setConditionOpen(false);
    setPage(1);
    window.requestAnimationFrame(() => conditionAnchorRef.current?.focus());
  }

  function openDisplayPanel() {
    setMoreOpen(false);
    setConditionOpen(false);
    setColumnFilterOpen(null);
    setGroupFilterOpen(false);
    setDisplayOpen(true);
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
    setMoreOpen(false);
    setConditionOpen(false);
    setColumnFilterOpen(null);
    setDisplayOpen(false);
    setGroupFilterOpen(true);
  }

  function closeGroupFilter(reason?: PopoverDismissReason) {
    setGroupFilterOpen(false);
    if (reason !== "outside") {
      window.requestAnimationFrame(() => moreTriggerRef.current?.focus());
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
      window.requestAnimationFrame(() => moreTriggerRef.current?.focus());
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
    setSelectedIds((current) => invertSelectionIds(current, pageIds));
  }

  function toggleFilteredSelection() {
    setSelectedIds((current) => toggleSelectionIds(current, filteredIds));
  }

  function invertFilteredSelection() {
    setSelectedIds((current) => invertSelectionIds(current, filteredIds));
  }

  function selectOnlyFiltered() {
    setSelectedIds(replaceSelectionIds(filteredIds));
  }

  function clearSelection() {
    setSelectedIds(new Set());
    bulkMode.resetAfterEmpty();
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

  function handleOpenCardMore(item: DemoItem) {
    setMoreItemId(item.id);
  }

  function handleOpenDetail(item: DemoItem) {
    setDetailItem(item);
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
  const guideReason = bulkGuideDisabledReason("条目");
  const bulkActions: BulkActionMenuItem[] = [
    {
      id: "invert-page",
      label: `反选当前页（${pageItems.length}）`,
      icon: "swap",
      disabled: pageItems.length === 0,
      disabledReason: pageItems.length === 0 ? "当前页没有可选择的条目" : null,
      onSelect: invertPageSelection,
    },
    {
      id: "export-selected",
      label: "导出所选 CSV",
      icon: "fileDown",
      disabled: selectedItems.length === 0,
      disabledReason: selectedItems.length === 0 ? guideReason : null,
      onSelect: handleExportSelectedCsv,
    },
    {
      id: "clear-selection",
      label: "清除选择",
      icon: "x",
      onSelect: clearSelection,
    },
  ];
  const bulkGuideActions: BulkActionMenuItem[] = [
    {
      id: "invert-page",
      label: `反选当前页（${pageItems.length}）`,
      icon: "swap",
      disabled: true,
      disabledReason: guideReason,
      onSelect: () => undefined,
    },
    {
      id: "export-selected",
      label: "导出所选 CSV（0）",
      icon: "fileDown",
      disabled: true,
      disabledReason: guideReason,
      onSelect: () => undefined,
    },
  ];
  const bulkDesktopActions = (
    <>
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
        disabled={selectedItems.length === 0}
        title={selectedItems.length === 0 ? guideReason : "导出全部已勾选条目"}
        onClick={handleExportSelectedCsv}
      >
        <Icon name="fileDown" size={14} /> 导出所选 CSV
      </button>
      <button className="btn btn-secondary btn-sm" type="button" onClick={clearSelection}>
        清除选择
      </button>
    </>
  );
  const bulkGuideDesktopActions = (
    <>
      <button
        className="btn btn-secondary btn-sm"
        type="button"
        disabled
        title={guideReason}
        onClick={() => undefined}
      >
        <Icon name="swap" size={14} /> 反选当前页（{pageItems.length}）
      </button>
      <button
        className="btn btn-secondary btn-sm"
        type="button"
        disabled
        title={guideReason}
        onClick={() => undefined}
      >
        <Icon name="fileDown" size={14} /> 导出所选 CSV（0）
      </button>
    </>
  );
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
  const moreItems: ToolbarMoreSheetItem[] = [];
  if (!inlineCondition && capabilities.conditionFilter) {
    moreItems.push({
      id: "condition-filter",
      label: "条件筛选",
      icon: "filter",
      description: "按字段、操作符和值组合筛选条目，与列筛选同时生效",
      badge: conditionState.conditions.length,
      onSelect: () => openConditionPanel(),
    });
  }
  if (showGroupFilterEntry) {
    moreItems.push({
      id: "column-filter",
      label: "列筛选",
      icon: "filter",
      description: "按状态、服务商、区域快速筛选",
      badge: selectedColumnCount,
      onSelect: openGroupFilter,
    });
  }
  if (!inlineDisplay && capabilities.displayPrefs) {
    moreItems.push({
      id: "display-options",
      label: "显示选项",
      icon: "columns",
      description: "列显隐、列顺序与列宽",
      onSelect: openDisplayPanel,
    });
  }
  if (capabilities.selection && !inlineBulkAction) {
    moreItems.push({
      id: "bulk-action",
      label: "批量操作",
      icon: "sliders",
      description: "进入批量操作并查看可用的批量动作",
      onSelect: () => bulkMode.open("more"),
    });
  }
  if (!inlineExport && capabilities.export) {
    moreItems.push(
      {
        id: "export-csv",
        label: "导出筛选结果 CSV",
        icon: "fileDown",
        description: `共 ${filteredItems.length} 条`,
        onSelect: handleExportFilteredCsv,
      },
      {
        id: "export-json",
        label: "导出筛选结果 JSON",
        icon: "copy",
        description: "保留全部字段",
        onSelect: handleExportFilteredJson,
      },
    );
  }
  if (cardView) {
    if (capabilities.selection && pageItems.length > 0) {
      moreItems.push({
        id: "select-page",
        label: allPageSelected ? "取消本页已选" : "选择本页全部条目",
        icon: allPageSelected ? "checkSquare" : "square",
        description: `当前页 ${pageItems.length} 个条目，不影响其他页已选`,
        onSelect: togglePageSelection,
      });
    }
    if (capabilities.sorting) {
      moreItems.push({
        id: "status-help",
        label: "查看判断标准",
        icon: "info",
        description: "状态判断说明",
        onSelect: () => setStatusHelpOpen(true),
      });
    }
  }
  const hasCardMoreSections = cardView || (!inlineViewSwitch && capabilities.cardView);
  const morePlan = planToolbarOverflow(moreItems, hasCardMoreSections);
  const toolbarSummary = `第 ${total === 0 ? 0 : start + 1}–${Math.min(start + pageSize, total)} 条，共 ${total} 条`;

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

      <section ref={toolbarRef} className="demo-toolbar-card" aria-label="表格工具栏">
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
          {sort.key !== DEFAULT_SORT.key || sort.order !== DEFAULT_SORT.order ? (
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => {
                setSort(DEFAULT_SORT);
                setPage(1);
              }}
            >
              <Icon name="rotate" size={14} /> 重置排序
            </button>
          ) : null}
          {inlineCondition ? (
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
              <Icon name="filter" size={14} /> 条件筛选
              {conditionState.conditions.length > 0 ? (
                <span className="filter-trigger-count" aria-hidden="true">
                  {conditionState.conditions.length}
                </span>
              ) : null}
            </button>
          ) : null}
          {inlineDisplay ? (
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
                openDisplayPanel();
              }}
            >
              <Icon name="columns" size={14} /> 显示选项
            </button>
          ) : null}
          {inlineBulkAction ? (
            <BulkActionTrigger
              buttonRef={bulkInlineTriggerRef}
              controlsId={bulkBarId}
              expanded={bulkMode.batchActive}
              className="btn btn-secondary"
              onClick={() => bulkMode.open("inline")}
            />
          ) : null}
          {inlineViewSwitch ? (
            <ViewModeToggle value={effectiveViewMode} onChange={handleViewModeChange} />
          ) : null}
          {inlineExport ? (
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
          {morePlan.inlineItem ? <ToolbarInlineAction item={morePlan.inlineItem} /> : null}
          <ToolbarMoreSheet
            open={moreOpen}
            onOpenChange={setMoreOpen}
            showTrigger={morePlan.showMore}
            triggerRef={moreTriggerRef}
            triggerBadge={activeToolbarFilterCount}
            label={
              activeToolbarFilterCount > 0
                ? `更多操作，${activeToolbarFilterCount} 项筛选已生效`
                : "更多操作"
            }
            title="更多操作"
            summary={toolbarSummary}
            onBeforeOpen={resetOverlays}
            items={morePlan.moreItems}
          >
              {cardView && capabilities.sorting ? (
                <div className="toolbar-sheet-section">
                  <label className="toolbar-sheet-section-label" htmlFor="demo-card-sort">
                    排序
                  </label>
                  <select
                    id="demo-card-sort"
                    className="select toolbar-sheet-select"
                    aria-label="排序"
                    value={`${sort.key}:${sort.order}`}
                    onChange={(event) => handleCardSortChange(event.target.value)}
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
                </div>
              ) : null}
              {cardView ? (
                <div className="toolbar-sheet-section">
                  <span className="toolbar-sheet-section-label">卡片显示</span>
                  <CardDisplayModeToggle
                    value={cardDisplayMode}
                    onChange={handleCardDisplayModeChange}
                    className="toolbar-sheet-view-switch"
                  />
                </div>
              ) : null}
              {!inlineViewSwitch && capabilities.cardView ? (
                <div className="toolbar-sheet-section">
                  <span className="toolbar-sheet-section-label">列表视图</span>
                  <ViewModeToggle
                    value={effectiveViewMode}
                    onChange={handleViewModeChange}
                    className="toolbar-sheet-view-switch"
                  />
                </div>
              ) : null}
          </ToolbarMoreSheet>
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
          data-bulk-mode={
            capabilities.selection ? (bulkMode.batchActive ? "true" : "false") : undefined
          }
        >
          {cardView ? (
            <DemoCards
              cardDisplayMode={cardDisplayMode}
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
              onOpenCardMore={handleOpenCardMore}
              onOpenDetail={handleOpenDetail}
              onCopyName={(name) => {
                void copyItemName(name);
              }}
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
              onAutoFitColumn={handleAutoFitColumn}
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
              tableRef={tableRef}
            />
          )}
          {capabilities.selection && bulkMode.batchActive ? (
            <BulkActionBar
              id={bulkBarId}
              dockRef={bulkMode.dockRef}
              ariaLabel="条目批量操作"
              countText={`已选 ${selectedIds.size} 个条目`}
              subParts={
                hiddenSelectedCount > 0
                  ? [`其中 ${hiddenSelectedCount} 个不在当前筛选结果`]
                  : []
              }
              actions={bulkActions}
              desktopActions={bulkDesktopActions}
              guideMode={bulkMode.guideMode}
              guideSubText={guideSubText}
              guideActions={bulkGuideActions}
              guideDesktopActions={bulkGuideDesktopActions}
              onCollapse={bulkMode.collapse}
              selectionScope={
                <SelectionScopeTrigger
                  buttonRef={scopeTriggerRef}
                  open={scopeOpen}
                  controlsId={scopeMenuId}
                  onClick={toggleSelectionScope}
                />
              }
              onOpenSelectionScope={openSelectionScopeFromNarrow}
            />
          ) : null}
          <TableFooter
            footerRef={setStickyFooterElement}
            scrollbar={
              capabilities.proxyScrollbar && !cardView ? (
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
          anchorRef={conditionAnchorRef}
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

      {capabilities.groupColumnFilter && groupFilterOpen && (isNarrow || cardView) ? (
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
          fit={fit}
          fitUnavailableReason={columnFitUnavailableReason}
          anchorRef={displayAnchorRef}
          onClose={() => setDisplayOpen(false)}
        />
      ) : null}

      {moreItem ? (
        <CardDetailPanel
          title={`${moreItem.name} · 更多字段`}
          onClose={() => setMoreItemId(null)}
          onOpenDetail={() => {
            setMoreItemId(null);
            setDetailItem(moreItem);
          }}
          onCopy={() => {
            void copyItemName(moreItem.name);
          }}
          copyLabel="复制名称"
          closeLabel="关闭更多字段"
        >
          <p className="demo-card-more-id">
            ID：{moreItem.id} · 状态：{DEMO_STATUS_LABELS[moreItem.status]}
          </p>
          {moreItemFields.length > 0 ? (
            <dl className="demo-card-pairs demo-card-more-fields">
              {moreItemFields.map((field) => (
                <div key={field.key}>
                  <dt>{field.label}</dt>
                  <dd title={field.value}>{field.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="demo-card-more-empty">暂无更多可见字段。</p>
          )}
        </CardDetailPanel>
      ) : null}

      {detailItem ? (
        <Dialog
          open
          onClose={() => setDetailItem(null)}
          title={detailItem.name}
          subtitle={`${detailItem.id} · 条目详情`}
          width={520}
          footer={
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setDetailItem(null)}
            >
              关闭
            </button>
          }
        >
          <dl className="demo-card-pairs demo-card-detail-dialog">
            {buildDemoCardFields(detailItem, DEMO_CARD_DETAILED_KEYS).map((field) => (
              <div key={field.key}>
                <dt>{field.label}</dt>
                <dd title={field.value}>{field.value}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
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

      <SelectionScopeMenu
        id={scopeMenuId}
        open={scopeOpen}
        anchorRef={scopeTriggerRef}
        onOpenChange={setScopeOpen}
        selectedCount={selectedIds.size}
        filteredCount={filteredItems.length}
        selectedInFilter={selectionSummary.inFilter}
        selectedOutside={selectionSummary.outside}
        allFilteredSelected={selectionSummary.allFilteredSelected}
        pageCount={pageItems.length}
        selectedOnPage={selectedOnPage}
        busy={dataState === "loading" || dataState === "error"}
        busyReason={
          dataState === "loading"
            ? "正在读取条目，请稍候"
            : dataState === "error"
              ? "条目加载失败，请重试"
              : undefined
        }
        pageEmptyReason="当前页没有可选择的条目"
        filteredEmptyReason="当前筛选没有可选择的条目"
        onToggleFiltered={toggleFilteredSelection}
        onInvertPage={invertPageSelection}
        onInvertFiltered={invertFilteredSelection}
        onSelectOnlyFiltered={selectOnlyFiltered}
      />
    </main>
  );
}
