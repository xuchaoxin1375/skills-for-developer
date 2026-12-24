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

export interface OptionSortState {
  field: "name" | "count";
  dir: "asc" | "desc";
}

export interface FilterOptionPopoverWidth {
  default?: number;
  min?: number;
  max?: number;
  storageKey?: string | null;
}

export interface ResolvedWidthConfig {
  default: number;
  min: number;
  max: number;
  storageKey: string | null;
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

export interface ResolvedCapabilities {
  tableSort: boolean;
  optionSort: boolean;
  bulkInvert: boolean;
  duplicatesAndUniques: boolean;
  help: boolean;
  exportMenu: boolean;
  resize: boolean;
}

export interface FilterLabels {
  title: string;
  dialogLabel: (field: FilterField) => string;
  searchPlaceholder: string;
  selectAll: string;
  invert: string;
  duplicates: string;
  uniques: string;
  only: string;
  clear: string;
  exportButton: string;
  done: string;
  cancel: string;
  confirm: string;
  loading: string;
  error: string;
  retry: string;
  emptyField: string;
  noMatch: string;
  swipeHint: string;
  helpTitle: string;
  helpDesktop: string;
  helpMobile: string;
  exportHeading: string;
  exportCountsMenuTitle: string;
  exportCountsDesc: string;
  exportCountsButtonTitle: string;
  exportResultsMenuTitle: string;
  exportResultsDesc: string;
  exportResultsButtonTitle: (count: number) => string;
  closeDrawer: string;
  close: string;
  clearNoSelection: string;
  clearFieldTitle: string;
  clearAllTitle: string;
  exportEmptyTitle: string;
  rowActionLabel: (field: FilterField, option: FilterFieldOption) => string;
  rowActionTitle: (field: FilterField, option: FilterFieldOption) => string;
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
  /** Whether the popover/drawer is open. Close actions call onClose; the host owns this state. */
  open: boolean;
  /** Current field; host may update after onFieldChange or onOpen. */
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
  labels?: Partial<FilterLabels>;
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
