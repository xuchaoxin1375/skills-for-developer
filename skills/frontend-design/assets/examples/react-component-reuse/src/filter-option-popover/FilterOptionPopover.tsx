import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { FilterExportMenu } from "./FilterExportMenu";
import { FilterFieldTabs } from "./FilterFieldTabs";
import { FilterOptionBulkBar } from "./FilterOptionBulkBar";
import { FilterOptionList } from "./FilterOptionList";
import { FilterPopoverFooter } from "./FilterPopoverFooter";
import { FilterPopoverShell } from "./FilterPopoverShell";
import { FilterSearchBar } from "./FilterSearchBar";
import { FilterSortBar } from "./FilterSortBar";
import { Icon } from "./icons";
import { useAnchoredPanel } from "./hooks/useAnchoredPanel";
import { useMediaQuery } from "./hooks/useMediaQuery";
import { usePopoverWidth } from "./hooks/usePopoverWidth";
import { mergeLabels } from "./labels";
import type {
  FilterOptionPopoverProps,
  FilterPopoverUiState,
  FilterSelectionChangeMeta,
  FilterTableSort,
  OptionSortState,
  ResolvedCapabilities,
} from "./types";
import {
  DEFAULT_OPTION_SORT,
  cloneSelectionSets,
  cssEscape,
  exportSelection,
  filterOptions,
  focusElement,
  normalizeSelection,
  optionsForState,
  resolveWidthConfig,
  sameSelectionSets,
  sameSort,
  sortOptions,
  type SelectionSets,
} from "./utils";

const EMPTY_SET = new Set<string>();

export function FilterOptionPopover({
  open,
  activeFieldId,
  fields,
  selection,
  mode = "instant",
  uiState: uiStateProp = "ready",
  sort: sortProp,
  clearScope = "auto",
  width: widthProp,
  capabilities: capabilitiesProp,
  labels: labelsProp,
  breakpoint = 820,
  getTrigger,
  getResultCount,
  onSelectionChange,
  onApply,
  onOpen,
  onClose,
  onCancel,
  onFieldChange,
  onSortChange,
  onRetry,
  onExportCounts,
  onExportResults,
}: FilterOptionPopoverProps) {
  const reactId = useId().replace(/:/g, "");
  const idPrefix = `fop-${reactId}`;
  const narrow = useMediaQuery(`(max-width: ${breakpoint}px)`);
  const labels = mergeLabels(labelsProp);
  const capabilities: ResolvedCapabilities = {
    tableSort: capabilitiesProp?.tableSort ?? true,
    optionSort: capabilitiesProp?.optionSort ?? true,
    bulkInvert: capabilitiesProp?.bulkInvert ?? true,
    duplicatesAndUniques: capabilitiesProp?.duplicatesAndUniques ?? true,
    help: capabilitiesProp?.help ?? true,
    exportMenu:
      capabilitiesProp?.exportMenu ?? Boolean(onExportCounts || onExportResults),
    resize: capabilitiesProp?.resize ?? true,
  };
  const widthConfig = resolveWidthConfig(widthProp);
  const fieldMap = useMemo(() => new Map(fields.map((field) => [field.id, field])), [fields]);

  const [internalFieldId, setInternalFieldId] = useState(activeFieldId);
  const [applied, setApplied] = useState<SelectionSets>(() =>
    normalizeSelection(fields, selection),
  );
  const appliedRef = useRef(applied);
  appliedRef.current = applied;
  const [draft, setDraft] = useState<SelectionSets>(() => cloneSelectionSets(applied));
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [queries, setQueries] = useState<Record<string, string>>({});
  const [optionSorts, setOptionSorts] = useState<Record<string, OptionSortState>>({});
  const [sortState, setSortState] = useState<FilterTableSort | null>(sortProp ?? null);
  const sortRef = useRef(sortState);
  sortRef.current = sortState;
  const [uiState, setUiState] = useState<FilterPopoverUiState>(uiStateProp);
  const [exportOpen, setExportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [swipedRowId, setSwipedRowId] = useState<string | null>(null);
  const [snapCloseIds, setSnapCloseIds] = useState<Set<string>>(() => new Set());
  const snapTimersRef = useRef<Map<string, number>>(new Map());

  const [focusRequest, setFocusRequest] = useState<{ key: string; seq: number } | null>(null);
  const focusSeqRef = useRef(0);
  const requestFocus = (key: string) => {
    focusSeqRef.current += 1;
    setFocusRequest({ key, seq: focusSeqRef.current });
  };

  const layerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef(false);
  const scrollResetRef = useRef(false);
  const closedInternallyRef = useRef(false);
  const prevOpenForFocusRef = useRef(false);

  const callbacksRef = useRef({
    onSelectionChange,
    onApply,
    onOpen,
    onClose,
    onCancel,
    onFieldChange,
    onSortChange,
    onRetry,
    onExportCounts,
    onExportResults,
  });
  callbacksRef.current = {
    onSelectionChange,
    onApply,
    onOpen,
    onClose,
    onCancel,
    onFieldChange,
    onSortChange,
    onRetry,
    onExportCounts,
    onExportResults,
  };
  const latestHandlersRef = useRef({
    keyDown: (_event: KeyboardEvent) => {},
    click: (_event: MouseEvent) => {},
  });

  const resolvedFieldId = fieldMap.has(internalFieldId)
    ? internalFieldId
    : (fields[0]?.id ?? null);
  const currentField = resolvedFieldId ? (fieldMap.get(resolvedFieldId) ?? null) : null;
  const fieldId = resolvedFieldId ?? "";

  const query = queries[fieldId] ?? "";
  const optionSort = optionSorts[fieldId] ?? DEFAULT_OPTION_SORT;
  const options = optionsForState(currentField, uiState);
  const filtered = filterOptions(options, query);
  const visibleOptions = sortOptions(filtered, optionSort);
  const visibleIds = visibleOptions.map((option) => option.id);
  const activeSelection = mode === "draft" ? draft : applied;
  const selected = activeSelection[fieldId] ?? EMPTY_SET;
  const clearScopeIsAll =
    clearScope === "all-fields"
      ? true
      : clearScope === "active-field"
        ? false
        : narrow;
  const selectedCountFor = (id: string) =>
    (mode === "draft" ? draft[id] : applied[id])?.size ?? 0;
  const clearDisabled = !currentField
    ? true
    : clearScopeIsAll
      ? fields.every((field) => selectedCountFor(field.id) === 0)
      : selected.size === 0;
  const appliedSelection = exportSelection(fields, applied);
  const resultCount =
    typeof getResultCount === "function" ? getResultCount(appliedSelection) : 0;
  const exportDisabled = resultCount <= 0 || !capabilities.exportMenu;
  const clearTitle = clearDisabled
    ? labels.clearNoSelection
    : clearScopeIsAll
      ? labels.clearAllTitle
      : labels.clearFieldTitle;
  const exportTitle = exportDisabled
    ? labels.exportEmptyTitle
    : labels.exportResultsButtonTitle(resultCount);
  const needle = query.trim().toLowerCase();
  const emptyMessage =
    options.length === 0
      ? labels.emptyField
      : needle && filtered.length === 0
        ? labels.noMatch
        : null;

  const setAppliedState = (next: SelectionSets) => {
    appliedRef.current = next;
    setApplied(next);
  };
  const setDraftState = (next: SelectionSets) => {
    draftRef.current = next;
    setDraft(next);
  };

  const clearSnapTimers = () => {
    for (const timer of snapTimersRef.current.values()) {
      window.clearTimeout(timer);
    }
    snapTimersRef.current.clear();
    setSnapCloseIds((previous) => (previous.size > 0 ? new Set() : previous));
  };

  const resetTransient = () => {
    setExportOpen(false);
    setHelpOpen(false);
    setSwipedRowId(null);
    clearSnapTimers();
  };

  const getTriggerElement = (targetFieldId: string | null) => {
    if (!targetFieldId) return null;
    const configured = getTrigger?.(targetFieldId);
    if (configured instanceof Element) return configured;
    return document.querySelector(
      `[data-fop-trigger="${cssEscape(targetFieldId)}"]`,
    );
  };

  const restoreTriggerFocus = () => {
    const trigger = getTriggerElement(resolvedFieldId);
    if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
  };

  const emitSelectionChange = (
    next: SelectionSets,
    changedFieldId: string,
    isDraft: boolean,
  ) => {
    callbacksRef.current.onSelectionChange?.(
      exportSelection(fields, next),
      { fieldId: changedFieldId, draft: isDraft } satisfies FilterSelectionChangeMeta,
    );
  };

  const finishClose = (reason: string, restoreFocus: boolean, cancelDraft: boolean) => {
    resetTransient();
    if (cancelDraft && mode === "draft") {
      setDraftState(cloneSelectionSets(appliedRef.current));
    }
    closedInternallyRef.current = true;
    callbacksRef.current.onClose?.(reason);
    if (cancelDraft && mode === "draft") callbacksRef.current.onCancel?.();
    if (restoreFocus) restoreTriggerFocus();
  };

  const commitSelection = (targetFieldId: string, nextIds: Iterable<string>) => {
    const nextSet = new Set(nextIds);
    setSwipedRowId(null);
    if (mode === "draft") {
      const nextDraft = { ...draftRef.current, [targetFieldId]: nextSet };
      setDraftState(nextDraft);
      emitSelectionChange(nextDraft, targetFieldId, true);
    } else {
      const nextApplied = { ...appliedRef.current, [targetFieldId]: nextSet };
      const nextDraft = {
        ...draftRef.current,
        [targetFieldId]: new Set(nextSet),
      };
      setAppliedState(nextApplied);
      setDraftState(nextDraft);
      emitSelectionChange(nextApplied, targetFieldId, false);
    }
  };

  const clearSelection = () => {
    if (!currentField) return;
    const targetFieldId = currentField.id;
    const scopeFields = clearScopeIsAll ? fields.map((field) => field.id) : [targetFieldId];
    setSwipedRowId(null);
    if (mode === "draft") {
      const nextDraft = { ...draftRef.current };
      for (const id of scopeFields) nextDraft[id] = new Set();
      setDraftState(nextDraft);
      emitSelectionChange(nextDraft, targetFieldId, true);
    } else {
      const nextApplied = { ...appliedRef.current };
      const nextDraft = { ...draftRef.current };
      for (const id of scopeFields) {
        nextApplied[id] = new Set();
        nextDraft[id] = new Set();
      }
      setAppliedState(nextApplied);
      setDraftState(nextDraft);
      emitSelectionChange(nextApplied, targetFieldId, false);
    }
  };

  const applyAndClose = (reason: "done" | "confirm") => {
    if (!currentField) return;
    if (mode === "draft") {
      const nextApplied = cloneSelectionSets(draftRef.current);
      setAppliedState(nextApplied);
      setDraftState(cloneSelectionSets(nextApplied));
      emitSelectionChange(nextApplied, currentField.id, false);
      callbacksRef.current.onApply?.(exportSelection(fields, nextApplied));
      finishClose(reason, true, false);
      return;
    }
    callbacksRef.current.onApply?.(exportSelection(fields, appliedRef.current));
    finishClose(reason, true, false);
  };

  const markSnapClose = (optionId: string) => {
    const existing = snapTimersRef.current.get(optionId);
    if (existing) window.clearTimeout(existing);
    setSnapCloseIds((previous) => {
      if (previous.has(optionId)) return previous;
      const next = new Set(previous);
      next.add(optionId);
      return next;
    });
    const timer = window.setTimeout(() => {
      snapTimersRef.current.delete(optionId);
      setSnapCloseIds((previous) => {
        if (!previous.has(optionId)) return previous;
        const next = new Set(previous);
        next.delete(optionId);
        return next;
      });
    }, 170);
    snapTimersRef.current.set(optionId, timer);
  };

  const clearSnapCloseFor = (optionId: string) => {
    const existing = snapTimersRef.current.get(optionId);
    if (existing) {
      window.clearTimeout(existing);
      snapTimersRef.current.delete(optionId);
    }
    setSnapCloseIds((previous) => {
      if (!previous.has(optionId)) return previous;
      const next = new Set(previous);
      next.delete(optionId);
      return next;
    });
  };

  const handleRowDragStart = (optionId: string) => {
    if (swipedRowId && swipedRowId !== optionId) markSnapClose(swipedRowId);
    setSwipedRowId(null);
    clearSnapCloseFor(optionId);
  };

  const handleRowSettle = (optionId: string, nextOpen: boolean) => {
    if (nextOpen) {
      setSwipedRowId(optionId);
      clearSnapCloseFor(optionId);
    } else {
      setSwipedRowId((previous) => (previous === optionId ? null : previous));
      markSnapClose(optionId);
    }
  };

  const handleSelectTab = (nextFieldId: string) => {
    if (!fieldMap.has(nextFieldId) || nextFieldId === resolvedFieldId) return;
    callbacksRef.current.onFieldChange?.(nextFieldId);
    setInternalFieldId(nextFieldId);
    resetTransient();
    scrollResetRef.current = true;
  };

  const handleSortOrderChange = (order: "asc" | "desc") => {
    if (!currentField || !currentField.sortable) return;
    const nextSort: FilterTableSort = { fieldId: currentField.id, order };
    sortRef.current = nextSort;
    setSortState(nextSort);
    callbacksRef.current.onSortChange?.(nextSort);
  };

  const handleQueryChange = (nextQuery: string) => {
    if (!currentField) return;
    setQueries((previous) => ({ ...previous, [currentField.id]: nextQuery }));
    setSwipedRowId(null);
    scrollResetRef.current = true;
  };

  const handleClearSearch = () => {
    if (!currentField) return;
    setQueries((previous) => ({ ...previous, [currentField.id]: "" }));
    setSwipedRowId(null);
    scrollResetRef.current = true;
    requestFocus("search");
  };

  const handleToggleOptionSort = (target: "name" | "count") => {
    if (!currentField) return;
    let next: OptionSortState;
    if (optionSort.field === target) {
      next = { field: optionSort.field, dir: optionSort.dir === "asc" ? "desc" : "asc" };
    } else {
      next = { field: target, dir: target === "count" ? "desc" : "asc" };
    }
    setOptionSorts((previous) => ({ ...previous, [currentField.id]: next }));
    scrollResetRef.current = true;
  };

  const handleSelectAll = (checked: boolean) => {
    if (!currentField) return;
    const next = new Set(selected);
    for (const id of visibleIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    commitSelection(currentField.id, next);
  };

  const handleInvert = () => {
    if (!currentField) return;
    const next = new Set(selected);
    for (const id of visibleIds) {
      if (next.has(id)) next.delete(id);
      else next.add(id);
    }
    commitSelection(currentField.id, next);
  };

  const handleDuplicates = () => {
    if (!currentField) return;
    const currentOptions = filterOptions(optionsForState(currentField, uiState), query);
    commitSelection(
      currentField.id,
      currentOptions
        .filter((option) => (option.count ?? 0) > 1)
        .map((option) => option.id),
    );
  };

  const handleUniques = () => {
    if (!currentField) return;
    const currentOptions = filterOptions(optionsForState(currentField, uiState), query);
    commitSelection(
      currentField.id,
      currentOptions
        .filter((option) => (option.count ?? 0) === 1)
        .map((option) => option.id),
    );
  };

  const handleOnlyOption = (optionId: string) => {
    if (!currentField) return;
    commitSelection(currentField.id, [optionId]);
    if (narrow) {
      setSwipedRowId(null);
      requestFocus(`opt-${optionId}`);
    }
  };

  const handleExportToggle = () => {
    const next = !exportOpen;
    setExportOpen(next);
    if (next) setHelpOpen(false);
  };

  const handleExportCounts = () => {
    if (!currentField) return;
    setExportOpen(false);
    callbacksRef.current.onExportCounts?.({
      field: currentField,
      options: optionsForState(currentField, uiState),
      selection: exportSelection(fields, appliedRef.current),
    });
  };

  const handleExportResults = () => {
    if (!currentField) return;
    setExportOpen(false);
    callbacksRef.current.onExportResults?.({
      selection: exportSelection(fields, appliedRef.current),
      count: resultCount,
    });
  };

  const handleToggleHelp = () => {
    const next = !helpOpen;
    setHelpOpen(next);
    if (next) setExportOpen(false);
  };

  const handleCloseHelp = () => {
    setHelpOpen(false);
    requestFocus("help");
  };

  const handleRetry = () => {
    if (callbacksRef.current.onRetry) callbacksRef.current.onRetry();
    else setUiState("ready");
  };

  const handleCloseAction = () => {
    finishClose("close", true, mode === "draft");
  };

  const handleLayerClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDocumentKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !open) return;
    if (exportOpen) {
      setExportOpen(false);
      requestFocus("export-toggle");
      return;
    }
    if (helpOpen) {
      setHelpOpen(false);
      requestFocus("help");
      return;
    }
    if (mode === "draft") finishClose("escape", true, true);
    else finishClose("escape", true, false);
  };

  const isConfiguredTrigger = (node: Element) => {
    for (const field of fields) {
      const trigger = getTriggerElement(field.id);
      if (trigger && (trigger === node || trigger.contains(node))) return true;
    }
    return false;
  };

  const handleDocumentClick = (event: MouseEvent) => {
    if (!open) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const layer = layerRef.current;
    const eventPath =
      typeof event.composedPath === "function" ? event.composedPath() : [];
    if (layer && (layer.contains(target) || eventPath.includes(layer))) return;
    if (target.closest("[data-fop-trigger]")) return;
    if (isConfiguredTrigger(target)) return;
    if (target.closest("[data-fop-ignore-outside]")) return;
    if (
      exportOpen &&
      !target.closest(".fop-export-menu") &&
      !target.closest('[data-fop-action="export-toggle"]')
    ) {
      setExportOpen(false);
      return;
    }
    if (
      helpOpen &&
      !target.closest(".fop-help-pop") &&
      !target.closest('[data-fop-action="toggle-help"]')
    ) {
      setHelpOpen(false);
      return;
    }
    if (event.defaultPrevented) return;
    if (mode === "draft") finishClose("outside", false, true);
    else finishClose("outside", false, false);
  };

  latestHandlersRef.current = {
    keyDown: handleDocumentKeyDown,
    click: handleDocumentClick,
  };

  // Sync the controlled active field when the host changes it.
  const prevActiveFieldPropRef = useRef(activeFieldId);
  useLayoutEffect(() => {
    if (prevActiveFieldPropRef.current === activeFieldId) return;
    prevActiveFieldPropRef.current = activeFieldId;
    if (internalFieldId === activeFieldId) return;
    setInternalFieldId(activeFieldId);
    if (open) {
      resetTransient();
      scrollResetRef.current = true;
      callbacksRef.current.onOpen?.(activeFieldId);
    }
  }, [activeFieldId, internalFieldId, open]);

  // Sync fields/selection; keep draft edits when a host re-renders with an equal selection.
  const prevFieldsRef = useRef(fields);
  const prevSelectionRef = useRef(selection);
  useLayoutEffect(() => {
    const fieldsChanged = prevFieldsRef.current !== fields;
    const selectionChanged = prevSelectionRef.current !== selection;
    if (!fieldsChanged && !selectionChanged) return;
    prevFieldsRef.current = fields;
    prevSelectionRef.current = selection;
    if (fieldsChanged) {
      setAppliedState(normalizeSelection(fields, appliedRef.current));
      setDraftState(normalizeSelection(fields, draftRef.current));
      setSwipedRowId(null);
      setInternalFieldId((previous) =>
        fields.some((field) => field.id === previous)
          ? previous
          : (fields[0]?.id ?? ""),
      );
    }
    if (selectionChanged) {
      const normalized = normalizeSelection(fields, selection);
      const current = normalizeSelection(fields, appliedRef.current);
      if (!sameSelectionSets(fields, current, normalized)) {
        setAppliedState(normalized);
        setDraftState(cloneSelectionSets(normalized));
        setSwipedRowId(null);
      }
    }
  }, [fields, selection]);

  // Mode changes restart the draft from the applied selection.
  const prevModeRef = useRef(mode);
  useLayoutEffect(() => {
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;
    setDraftState(cloneSelectionSets(appliedRef.current));
    resetTransient();
  }, [mode]);

  // uiState is controlled, with an internal retry fallback when no onRetry is provided.
  const prevUiStatePropRef = useRef(uiStateProp);
  useLayoutEffect(() => {
    if (prevUiStatePropRef.current === uiStateProp) return;
    prevUiStatePropRef.current = uiStateProp;
    setUiState(uiStateProp);
    setSwipedRowId(null);
  }, [uiStateProp]);

  // Optional controlled table sort.
  useEffect(() => {
    if (sortProp === undefined) return;
    if (sameSort(sortRef.current, sortProp)) return;
    sortRef.current = sortProp ?? null;
    setSortState(sortProp ?? null);
  }, [sortProp]);

  // Reset transient layers when the breakpoint changes.
  const prevNarrowRef = useRef(narrow);
  useLayoutEffect(() => {
    if (prevNarrowRef.current === narrow) return;
    prevNarrowRef.current = narrow;
    resetTransient();
    scrollResetRef.current = true;
  }, [narrow]);

  // Opening/closing lifecycle, focus and draft cleanup.
  useLayoutEffect(() => {
    if (open) {
      if (!prevOpenForFocusRef.current) {
        scrollResetRef.current = true;
        resetTransient();
      }
    } else if (prevOpenForFocusRef.current) {
      resetTransient();
      setDraftState(cloneSelectionSets(appliedRef.current));
      if (!closedInternallyRef.current && mode === "draft") {
        callbacksRef.current.onCancel?.();
      }
    }
    closedInternallyRef.current = false;
    prevOpenForFocusRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  useLayoutEffect(() => {
    if (!focusRequest) return;
    focusElement(layerRef.current, focusRequest.key);
  }, [focusRequest]);

  useLayoutEffect(() => {
    if (scrollResetRef.current && listRef.current) {
      listRef.current.scrollTop = 0;
      scrollResetRef.current = false;
    }
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => latestHandlersRef.current.keyDown(event);
    const onClick = (event: MouseEvent) => latestHandlersRef.current.click(event);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      for (const timer of snapTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      snapTimersRef.current.clear();
    };
  }, []);

  const widthApi = usePopoverWidth({
    config: widthConfig,
    narrow,
    enabled: capabilities.resize,
  });
  const position = useAnchoredPanel({
    open: open && !narrow && Boolean(currentField),
    narrow,
    activeFieldId: resolvedFieldId,
    fields,
    width: widthApi.width,
    panelRef,
    getTrigger,
  });

  if (typeof document === "undefined" || !open || !currentField) return null;

  const dialogLabel = narrow ? labels.title : labels.dialogLabel(currentField);
  const resizeHandle =
    capabilities.resize && !narrow ? (
      <button
        ref={widthApi.handleRef}
        className={`fop-resize-handle ${widthApi.dragging ? "is-dragging" : ""}`}
        type="button"
        role="separator"
        aria-orientation="vertical"
        aria-label="调整筛选面板宽度"
        aria-valuemin={widthConfig.min}
        aria-valuemax={widthConfig.max}
        aria-valuenow={widthApi.width}
        title={`拖动调整宽度；←/→ 调整 8px，Shift 20px；Enter 或双击恢复默认 ${widthConfig.default}px`}
        data-fop-action="resize-handle"
        data-fop-focus="resize-handle"
        {...widthApi.handleProps}
      />
    ) : null;

  return createPortal(
    <div
      className="fop-layer"
      ref={layerRef}
      onClickCapture={handleLayerClickCapture}
    >
      <FilterPopoverShell
        narrow={narrow}
        animateIn={open}
        panelRef={panelRef}
        panelId={`${idPrefix}-panel`}
        ariaLabel={dialogLabel}
        title={labels.title}
        closeLabel={labels.close}
        closeDrawerLabel={labels.closeDrawer}
        width={widthApi.width}
        position={position}
        onBackdropClick={handleCloseAction}
        onCloseClick={handleCloseAction}
        resizeHandle={resizeHandle}
      >
        {narrow && fields.length > 1 ? (
          <FilterFieldTabs
            fields={fields}
            activeFieldId={currentField.id}
            getSelectedCount={selectedCountFor}
            onSelect={handleSelectTab}
            idPrefix={idPrefix}
            dynamicId={`${idPrefix}-dynamic`}
          />
        ) : null}
        <div className="fop-main">
          {capabilities.tableSort && currentField.sortable ? (
            <FilterSortBar
              fieldLabel={currentField.label}
              sort={sortState}
              onSortChange={handleSortOrderChange}
            />
          ) : null}
          <FilterSearchBar
            fieldLabel={currentField.label}
            query={query}
            optionSort={optionSort}
            optionSortEnabled={capabilities.optionSort}
            labels={labels}
            inputRef={searchInputRef}
            onQueryChange={handleQueryChange}
            onClear={handleClearSearch}
            onToggleOptionSort={handleToggleOptionSort}
          />
          <div
            className="fop-dynamic"
            id={`${idPrefix}-dynamic`}
            role={narrow ? "tabpanel" : undefined}
            aria-labelledby={
              narrow
                ? `${idPrefix}-tab-${currentField.id}`
                : undefined
            }
          >
            <FilterOptionBulkBar
              labels={labels}
              visibleOptions={visibleOptions}
              selected={selected}
              loading={uiState === "loading"}
              error={uiState === "error"}
              capabilities={capabilities}
              helpOpen={helpOpen}
              onSelectAll={handleSelectAll}
              onInvert={handleInvert}
              onDuplicates={handleDuplicates}
              onUniques={handleUniques}
              onToggleHelp={handleToggleHelp}
            />
            {narrow ? (
              <div className="fop-swipe-hint" aria-hidden="true">
                <Icon name="arrowLeft" size={12} /> {labels.swipeHint}
              </div>
            ) : null}
            {helpOpen ? (
              <div className="fop-help-pop" role="dialog" aria-label={labels.helpTitle}>
                <strong>{labels.helpTitle}</strong>
                <button
                  className="fop-help-close"
                  type="button"
                  data-fop-action="close-help"
                  data-fop-focus="help-close"
                  aria-label="关闭操作说明"
                  onClick={handleCloseHelp}
                >
                  <Icon name="x" size={12} />
                </button>
                <p>{labels.helpDesktop}</p>
                <p>{labels.helpMobile}</p>
              </div>
            ) : null}
            {uiState === "error" ? (
              <div className="fop-error" role="alert">
                <span>{labels.error}</span>
                <button
                  className="fop-btn fop-btn-secondary"
                  type="button"
                  data-fop-action="retry"
                  data-fop-focus="retry"
                  onClick={handleRetry}
                >
                  {labels.retry}
                </button>
              </div>
            ) : null}
            <FilterOptionList
              field={currentField}
              narrow={narrow}
              listId={`${idPrefix}-list`}
              listRef={listRef}
              loading={uiState === "loading"}
              error={uiState === "error"}
              emptyMessage={emptyMessage}
              visibleOptions={visibleOptions}
              selected={selected}
              swipedRowId={swipedRowId}
              snapCloseIds={snapCloseIds}
              suppressClickRef={suppressClickRef}
              labels={labels}
              onToggleOption={(optionId, checked) => {
                const next = new Set(selected);
                if (checked) next.add(optionId);
                else next.delete(optionId);
                commitSelection(currentField.id, next);
              }}
              onOnlyOption={handleOnlyOption}
              onRowDragStart={handleRowDragStart}
              onRowSettle={handleRowSettle}
            />
          </div>
        </div>
        <FilterPopoverFooter
          labels={labels}
          mode={mode}
          resultCount={resultCount}
          clearDisabled={clearDisabled}
          clearTitle={clearTitle}
          exportDisabled={exportDisabled}
          exportTitle={exportTitle}
          hasExport={capabilities.exportMenu}
          exportOpen={exportOpen}
          onClear={clearSelection}
          onExportToggle={handleExportToggle}
          onDone={() => applyAndClose("done")}
          onCancel={() => finishClose("cancel", true, true)}
          onConfirm={() => applyAndClose("confirm")}
          exportMenu={
            <FilterExportMenu
              labels={labels}
              resultCount={resultCount}
              onExportCounts={onExportCounts ? handleExportCounts : undefined}
              onExportResults={onExportResults ? handleExportResults : undefined}
            />
          }
        />
      </FilterPopoverShell>
    </div>,
    document.body,
  );
}

export default FilterOptionPopover;
