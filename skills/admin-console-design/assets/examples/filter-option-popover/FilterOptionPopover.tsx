import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "./filter-option-popover.js";

/**
 * React adapter for the framework-neutral FilterOptionPopover reference
 * implementation. It keeps the same DOM/CSS/behavior as the runnable demo and
 * exposes a typed, declarative React API. Hosts keep owning fields/options,
 * queries, URL state, export pipelines and selection semantics.
 *
 * Import `./filter-option-popover.css` once in the host entry or wrap this
 * module in a component file that imports it.
 */

export type FilterPopoverMode = "instant" | "draft";
export type FilterPopoverUiState = "ready" | "loading" | "error" | "empty";
export type FilterClearScope = "auto" | "active-field" | "all-fields";

export interface FilterFieldOption {
  id: string;
  label: string;
  count?: number;
}

export interface FilterField {
  id: string;
  label: string;
  shortLabel?: string;
  sortable?: boolean;
  options: FilterFieldOption[];
}

export type FilterSelection = Record<string, string[]>;

export interface FilterTableSort {
  fieldId: string;
  order: "asc" | "desc";
}

export interface FilterOptionPopoverWidth {
  default?: number;
  min?: number;
  max?: number;
  storageKey?: string | null;
}

export interface FilterOptionPopoverCapabilities {
  tableSort?: boolean;
  optionSort?: boolean;
  bulkInvert?: boolean;
  duplicatesAndUniques?: boolean;
  help?: boolean;
  exportMenu?: boolean;
  resize?: boolean;
}

export interface FilterSelectionChangeMeta {
  fieldId: string;
  draft: boolean;
}

export interface FilterExportCountsPayload {
  field: FilterField;
  options: FilterFieldOption[];
  selection: FilterSelection;
}

export interface FilterExportResultsPayload {
  selection: FilterSelection;
  count: number;
}

export interface FilterOptionPopoverProps {
  /** Whether the popover/drawer is open. Internal close actions call onClose; the host should update this prop. */
  open: boolean;
  /** Current field (single-field desktop popover or initial/selected field in mobile tabs). */
  activeFieldId: string;
  fields: FilterField[];
  selection: FilterSelection;
  /** Defaults to "instant". */
  mode?: FilterPopoverMode;
  /** Defaults to "ready". */
  uiState?: FilterPopoverUiState;
  /** Optional controlled table sort state; sortable fields emit onSortChange. */
  sort?: FilterTableSort | null;
  clearScope?: FilterClearScope;
  width?: FilterOptionPopoverWidth;
  capabilities?: FilterOptionPopoverCapabilities;
  labels?: Record<string, unknown>;
  breakpoint?: number;
  getTrigger?: (fieldId: string) => HTMLElement | null;
  getResultCount: (selection: FilterSelection) => number;
  onSelectionChange?: (selection: FilterSelection, meta: FilterSelectionChangeMeta) => void;
  onApply?: (selection: FilterSelection) => void;
  onOpen?: (fieldId: string) => void;
  onClose?: (reason: string) => void;
  onCancel?: () => void;
  onFieldChange?: (fieldId: string) => void;
  onSortChange?: (sort: FilterTableSort) => void;
  onRetry?: () => void;
  onExportCounts?: (payload: FilterExportCountsPayload) => void;
  onExportResults?: (payload: FilterExportResultsPayload) => void;
}

interface FilterOptionPopoverInstance {
  open: (fieldId?: string) => void;
  close: (reason?: string) => void;
  setMode: (mode: FilterPopoverMode) => void;
  setUiState: (state: FilterPopoverUiState) => void;
  setSelection: (selection: FilterSelection) => void;
  setFields: (fields: FilterField[]) => void;
  setSort: (sort: FilterTableSort | null) => void;
  refresh: () => void;
  getSelection: () => FilterSelection;
  getDraftSelection: () => FilterSelection;
  isOpen: () => boolean;
  getPanel: () => HTMLElement | null;
  destroy: () => void;
}

type CreateFilterOptionPopover = (config: Record<string, unknown>) => FilterOptionPopoverInstance;

function normalizeSelection(fields: FilterField[], selection: FilterSelection): FilterSelection {
  return Object.fromEntries(
    fields.map((field) => [field.id, [...new Set(selection[field.id] ?? [])]]),
  );
}

function sameSelection(fields: FilterField[], left: FilterSelection, right: FilterSelection): boolean {
  const normalizedLeft = normalizeSelection(fields, left);
  const normalizedRight = normalizeSelection(fields, right);
  return fields.every((field) => {
    const a = normalizedLeft[field.id] ?? [];
    const b = normalizedRight[field.id] ?? [];
    if (a.length !== b.length) return false;
    const setB = new Set(b);
    return a.every((id) => setB.has(id));
  });
}

function sameSort(left: FilterTableSort | null | undefined, right: FilterTableSort | null | undefined): boolean {
  if (!left || !right) return left === right;
  return left.fieldId === right.fieldId && left.order === right.order;
}

export function FilterOptionPopover(props: FilterOptionPopoverProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<FilterOptionPopoverInstance | null>(null);
  const lastFieldRef = useRef<string | null>(props.open ? props.activeFieldId : null);
  const lastFieldsRef = useRef(props.fields);
  const lastModeRef = useRef(props.mode);
  const lastUiStateRef = useRef(props.uiState);
  const lastSortRef = useRef(props.sort);

  useEffect(() => {
    const mount = mountRef.current;
    const create = (
      window as unknown as { createFilterOptionPopover?: CreateFilterOptionPopover }
    ).createFilterOptionPopover;
    if (!mount || typeof create !== "function") return;
    const initial = propsRef.current;
    const instance = create({
      mount,
      fields: initial.fields,
      openFieldId: initial.open ? initial.activeFieldId : null,
      mode: initial.mode,
      uiState: initial.uiState,
      selection: initial.selection,
      initialSort: initial.sort ?? null,
      clearScope: initial.clearScope,
      width: initial.width,
      capabilities: initial.capabilities,
      labels: initial.labels,
      breakpoint: initial.breakpoint,
      getTrigger: (fieldId: string) => propsRef.current.getTrigger?.(fieldId) ?? null,
      getResultCount: (selection: FilterSelection) =>
        propsRef.current.getResultCount(selection),
      onOpen: (fieldId: string) => {
        lastFieldRef.current = fieldId;
        propsRef.current.onOpen?.(fieldId);
      },
      onFieldChange: (fieldId: string) => {
        lastFieldRef.current = fieldId;
        propsRef.current.onFieldChange?.(fieldId);
      },
      onSelectionChange: (selection: FilterSelection, meta: FilterSelectionChangeMeta) =>
        propsRef.current.onSelectionChange?.(selection, meta),
      onApply: (selection: FilterSelection) => propsRef.current.onApply?.(selection),
      onClose: (reason: string) => {
        lastFieldRef.current = null;
        propsRef.current.onClose?.(reason);
      },
      onCancel: () => propsRef.current.onCancel?.(),
      onSortChange: (sort: FilterTableSort) => propsRef.current.onSortChange?.(sort),
      onRetry: () => propsRef.current.onRetry?.(),
      onExportCounts: (payload: FilterExportCountsPayload) =>
        propsRef.current.onExportCounts?.(payload),
      onExportResults: (payload: FilterExportResultsPayload) =>
        propsRef.current.onExportResults?.(payload),
    });
    instanceRef.current = instance;
    return () => {
      instance.destroy();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    if (props.open) {
      const fieldChanged = lastFieldRef.current !== props.activeFieldId;
      if (!instance.isOpen() || fieldChanged) {
        lastFieldRef.current = props.activeFieldId;
        instance.open(props.activeFieldId);
      }
    } else if (instance.isOpen()) {
      instance.close("prop");
      lastFieldRef.current = null;
    }
  }, [props.open, props.activeFieldId]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || lastFieldsRef.current === props.fields) return;
    lastFieldsRef.current = props.fields;
    instance.setFields(props.fields);
  }, [props.fields]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    if (!sameSelection(props.fields, instance.getSelection(), props.selection)) {
      instance.setSelection(props.selection);
    }
  }, [props.fields, props.selection]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || lastModeRef.current === props.mode) return;
    lastModeRef.current = props.mode;
    if (props.mode) instance.setMode(props.mode);
  }, [props.mode]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || lastUiStateRef.current === props.uiState) return;
    lastUiStateRef.current = props.uiState;
    if (props.uiState) instance.setUiState(props.uiState);
  }, [props.uiState]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || props.sort === undefined) return;
    if (sameSort(lastSortRef.current, props.sort)) return;
    lastSortRef.current = props.sort;
    instance.setSort(props.sort);
  }, [props.sort]);

  if (typeof document === "undefined") return null;
  return createPortal(<div ref={mountRef} className="fop-react-mount" />, document.body);
}

export default FilterOptionPopover;
