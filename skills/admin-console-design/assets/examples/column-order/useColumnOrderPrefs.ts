import { useEffect, useMemo, useState } from "react";

export interface ColumnOrderColumn<K extends string> {
  key: K;
  label: string;
  width: number;
  min: number;
  max: number;
  required?: boolean;
}

export interface ColumnOrderPrefs<K extends string, O extends K> {
  columns: Record<O, boolean>;
  columnOrder: K[];
  widths: Record<K, number>;
}

export interface ColumnOrderPrefsOptions<K extends string, O extends K> {
  storageKey: string;
  columns: readonly ColumnOrderColumn<K>[];
  optionalKeys: readonly O[];
  defaultVisible?: Partial<Record<O, boolean>>;
}

export interface ColumnOrderPrefsController<K extends string, O extends K> {
  prefs: ColumnOrderPrefs<K, O>;
  visibleColumns: ColumnOrderColumn<K>[];
  setWidth(key: K, value: number): void;
  setVisible(key: O, visible: boolean): void;
  moveColumn(key: K, direction: -1 | 1): void;
  moveColumnTo(key: K, targetKey: K, edge: "before" | "after"): void;
  resetOrder(): void;
  reset(): void;
}

function clampWidth<C extends ColumnOrderColumn<string>>(column: C, value: number): number {
  return Math.min(column.max, Math.max(column.min, Math.round(value)));
}

function dedupe<K extends string>(keys: K[]): K[] {
  const seen = new Set<K>();
  return keys.filter((key) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function defaults<K extends string, O extends K>(
  options: ColumnOrderPrefsOptions<K, O>,
): ColumnOrderPrefs<K, O> {
  const columns = {} as Record<O, boolean>;
  for (const key of options.optionalKeys) columns[key] = options.defaultVisible?.[key] ?? true;
  const widths = Object.fromEntries(
    options.columns.map((column) => [column.key, column.width]),
  ) as Record<K, number>;
  return { columns, columnOrder: options.columns.map((column) => column.key), widths };
}

/** 读取 columnOrder；兼容旧版仅保存可选列顺序的 optionalOrder，保留列宽与显隐。 */
export function loadColumnOrderPrefs<K extends string, O extends K>(
  options: ColumnOrderPrefsOptions<K, O>,
): ColumnOrderPrefs<K, O> {
  const fallback = defaults(options);
  try {
    const parsed = JSON.parse(localStorage.getItem(options.storageKey) ?? "null") as {
      columns?: Partial<Record<O, boolean>>;
      columnOrder?: unknown[];
      optionalOrder?: unknown[];
      widths?: Record<string, number>;
    } | null;
    if (!parsed) return fallback;
    if (parsed.columns) {
      for (const key of options.optionalKeys) {
        if (typeof parsed.columns[key] === "boolean") fallback.columns[key] = parsed.columns[key];
      }
    }
    const allKeys = options.columns.map((column) => column.key);
    const validKeys = new Set<string>(allKeys);
    if (Array.isArray(parsed.columnOrder)) {
      const stored = dedupe(
        parsed.columnOrder.filter(
          (key): key is K => typeof key === "string" && validKeys.has(key),
        ),
      );
      fallback.columnOrder = [...stored, ...allKeys.filter((key) => !stored.includes(key))];
    } else if (Array.isArray(parsed.optionalOrder)) {
      const required = options.columns
        .filter((column) => column.required)
        .map((column) => column.key);
      const validOptional = dedupe(
        parsed.optionalOrder.filter(
          (key): key is K =>
            typeof key === "string" && options.optionalKeys.includes(key as O),
        ),
      );
      const missingOptional = options.optionalKeys
        .map((key) => key as unknown as K)
        .filter((key) => !validOptional.includes(key));
      const migrated = [...required, ...validOptional, ...missingOptional];
      fallback.columnOrder = [...migrated, ...allKeys.filter((key) => !migrated.includes(key))];
    }
    if (parsed.widths) {
      for (const column of options.columns) {
        const value = parsed.widths[column.key];
        if (typeof value === "number" && Number.isFinite(value)) {
          fallback.widths[column.key] = clampWidth(column, value);
        }
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function useColumnOrderPrefs<K extends string, O extends K>(
  options: ColumnOrderPrefsOptions<K, O>,
): ColumnOrderPrefsController<K, O> {
  const { storageKey, columns } = options;
  const [prefs, setPrefs] = useState(() => loadColumnOrderPrefs(options));

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {
      /* 隐私模式仅保存在内存 */
    }
  }, [prefs, storageKey]);

  const visibleColumns = useMemo(
    () =>
      prefs.columnOrder
        .map((key) => columns.find((column) => column.key === key))
        .filter(
          (column): column is ColumnOrderColumn<K> =>
            column !== undefined &&
            (column.required === true || prefs.columns[column.key as O] === true),
        ),
    [prefs, columns],
  );

  return {
    prefs,
    visibleColumns,
    setWidth(key, value) {
      const column = columns.find((item) => item.key === key);
      if (!column) return;
      setPrefs((current) => ({
        ...current,
        widths: { ...current.widths, [key]: clampWidth(column, value) },
      }));
    },
    setVisible(key, visible) {
      setPrefs((current) => ({ ...current, columns: { ...current.columns, [key]: visible } }));
    },
    moveColumn(key, direction) {
      setPrefs((current) => {
        const index = current.columnOrder.indexOf(key);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= current.columnOrder.length) return current;
        const next = [...current.columnOrder];
        const currentKey = next[index];
        const targetKey = next[target];
        if (currentKey === undefined || targetKey === undefined) return current;
        next[index] = targetKey;
        next[target] = currentKey;
        return { ...current, columnOrder: next };
      });
    },
    moveColumnTo(key, targetKey, edge) {
      setPrefs((current) => {
        if (key === targetKey) return current;
        const next = current.columnOrder.filter((item) => item !== key);
        const index = next.indexOf(targetKey);
        if (index < 0) return current;
        next.splice(edge === "before" ? index : index + 1, 0, key);
        const unchanged =
          next.length === current.columnOrder.length &&
          next.every((item, position) => item === current.columnOrder[position]);
        return unchanged ? current : { ...current, columnOrder: next };
      });
    },
    resetOrder() {
      setPrefs((current) => ({ ...current, columnOrder: defaults(options).columnOrder }));
    },
    reset() {
      setPrefs(defaults(options));
    },
  };
}
