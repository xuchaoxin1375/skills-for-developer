import type {
  FilterField,
  FilterFieldOption,
  FilterOptionPopoverWidth,
  FilterSelection,
  OptionSortState,
  ResolvedWidthConfig,
} from "./types";

export type SelectionSets = Record<string, Set<string>>;

export const SWIPE_ACTION_WIDTH = 84;
export const DEFAULT_OPTION_SORT: OptionSortState = { field: "name", dir: "asc" };

export function formatCount(value: number) {
  return Number(value).toLocaleString("zh-CN");
}

export function normalizeSelection(
  fields: FilterField[],
  source?: FilterSelection | Record<string, Iterable<string>> | null,
): SelectionSets {
  const result: SelectionSets = {};
  for (const field of fields) {
    const raw = source?.[field.id];
    if (raw instanceof Set) result[field.id] = new Set(raw);
    else if (Array.isArray(raw)) result[field.id] = new Set(raw);
    else if (raw && typeof (raw as Iterable<string>)[Symbol.iterator] === "function") {
      result[field.id] = new Set(raw as Iterable<string>);
    } else result[field.id] = new Set();
  }
  return result;
}

export function cloneSelectionSets(selection: SelectionSets): SelectionSets {
  return Object.fromEntries(
    Object.entries(selection).map(([fieldId, values]) => [fieldId, new Set(values)]),
  );
}

export function selectionSetsToRecord(selection: SelectionSets): FilterSelection {
  return Object.fromEntries(
    Object.entries(selection).map(([fieldId, values]) => [fieldId, [...values]]),
  );
}

export function exportSelection(
  fields: FilterField[],
  source: SelectionSets,
): FilterSelection {
  return Object.fromEntries(
    fields.map((field) => [field.id, [...(source[field.id] ?? [])]]),
  );
}

export function sameSelectionSets(
  fields: FilterField[],
  left: SelectionSets,
  right: SelectionSets,
) {
  return fields.every((field) => {
    const a = left[field.id] ?? new Set<string>();
    const b = right[field.id] ?? new Set<string>();
    if (a.size !== b.size) return false;
    for (const value of a) {
      if (!b.has(value)) return false;
    }
    return true;
  });
}

export function sameSort(
  left: { fieldId: string; order: "asc" | "desc" } | null | undefined,
  right: { fieldId: string; order: "asc" | "desc" } | null | undefined,
) {
  if (!left || !right) return left === right;
  return left.fieldId === right.fieldId && left.order === right.order;
}

export function resolveWidthConfig(config?: FilterOptionPopoverWidth): ResolvedWidthConfig {
  const fallback = Number(config?.default) || 320;
  const min = Number(config?.min) || 280;
  const max = Number(config?.max) || 720;
  return {
    default: Math.min(max, Math.max(min, Math.round(fallback))),
    min,
    max,
    storageKey: config?.storageKey ?? null,
  };
}

export function clampWidth(value: number, config: ResolvedWidthConfig) {
  const numeric = Number(value);
  const next = Number.isFinite(numeric) ? numeric : config.default;
  return Math.min(config.max, Math.max(config.min, Math.round(next)));
}

export function loadStoredWidth(config: ResolvedWidthConfig) {
  if (!config.storageKey || typeof window === "undefined") {
    return clampWidth(config.default, config);
  }
  try {
    const raw = window.localStorage.getItem(config.storageKey);
    return raw ? clampWidth(Number(raw), config) : clampWidth(config.default, config);
  } catch {
    return clampWidth(config.default, config);
  }
}

export function saveStoredWidth(width: number, config: ResolvedWidthConfig) {
  if (!config.storageKey || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(config.storageKey, String(clampWidth(width, config)));
  } catch {
    // Storage may be disabled; keep the in-memory width for this session.
  }
}

export function optionsForState(
  field: FilterField | null | undefined,
  uiState: string,
): FilterFieldOption[] {
  if (!field || uiState === "empty") return [];
  return Array.isArray(field.options) ? field.options : [];
}

export function filterOptions(options: FilterFieldOption[], query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return options;
  return options.filter(
    (option) =>
      String(option.label).toLowerCase().includes(needle) ||
      String(option.id).toLowerCase().includes(needle),
  );
}

export function sortOptions(options: FilterFieldOption[], mode: OptionSortState) {
  const list = [...options];
  list.sort((left, right) => {
    if (mode.field === "count") {
      const diff = (left.count ?? 0) - (right.count ?? 0);
      if (diff !== 0) return mode.dir === "asc" ? diff : -diff;
      return String(left.label).localeCompare(String(right.label), "zh-CN");
    }
    const diff = String(left.label).localeCompare(String(right.label), "zh-CN");
    return mode.dir === "asc" ? diff : -diff;
  });
  return list;
}

export function cssEscape(value: string) {
  if (typeof window !== "undefined" && window.CSS?.escape) return window.CSS.escape(value);
  return value.replace(/["\\]/g, "\\$&");
}

export function focusElement(container: HTMLElement | null, key: string | null) {
  if (!container || !key) return;
  const element = container.querySelector<HTMLElement>(
    `[data-fop-focus="${cssEscape(key)}"]`,
  );
  if (!element || (element as HTMLButtonElement).disabled) return;
  element.focus({ preventScroll: true });
  if (element instanceof HTMLInputElement && element.type === "search") {
    element.setSelectionRange(element.value.length, element.value.length);
  }
}
