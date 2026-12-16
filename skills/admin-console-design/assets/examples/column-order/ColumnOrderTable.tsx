import { useMemo, useState } from "react";
import { useColumnOrderDrag } from "./useColumnOrderDrag.js";
import {
  type ColumnOrderColumn,
  type ColumnOrderPrefsController,
  useColumnOrderPrefs,
} from "./useColumnOrderPrefs.js";

export type ColumnKey = "name" | "status" | "owner" | "expires" | "notes";
export type OptionalKey = "notes";
type SortableKey = "name" | "status";

export interface ColumnOrderRow {
  id: string;
  name: string;
  status: string;
  owner: string;
  expires: string;
  notes: string;
}

export const EXAMPLE_COLUMNS: ColumnOrderColumn<ColumnKey>[] = [
  { key: "name", label: "名称", width: 200, min: 140, max: 360, required: true },
  { key: "status", label: "状态", width: 120, min: 100, max: 180, required: true },
  { key: "owner", label: "负责人", width: 140, min: 110, max: 280, required: true },
  { key: "expires", label: "到期", width: 120, min: 100, max: 180, required: true },
  { key: "notes", label: "备注", width: 220, min: 140, max: 360 },
];

const SELECT_WIDTH = 44;
const ACTIONS_WIDTH = 76;

/**
 * 参考组件：表头整格拖动 + 显示选项顺序列表双入口。
 * 视觉 class 与 column-order-demo.html / 项目令牌一致；列宽把手请接项目已有 ColumnResizer（hook 会跳过 .col-resizer）。
 */
export function ColumnOrderTable({
  rows,
  storageKey = "admin-console-design.column-order-example.v1",
}: {
  rows: ColumnOrderRow[];
  storageKey?: string;
}) {
  const prefs: ColumnOrderPrefsController<ColumnKey, OptionalKey> = useColumnOrderPrefs<
    ColumnKey,
    OptionalKey
  >({
    storageKey,
    columns: EXAMPLE_COLUMNS,
    optionalKeys: ["notes"],
    defaultVisible: {},
  });
  const [sort, setSort] = useState<{ key: SortableKey; order: "asc" | "desc" }>({
    key: "name",
    order: "asc",
  });
  const [orderAnnouncement, setOrderAnnouncement] = useState("");
  const drag = useColumnOrderDrag<ColumnKey>({
    getLabel: (key) => EXAMPLE_COLUMNS.find((column) => column.key === key)?.label ?? key,
    onMove: prefs.moveColumnTo,
  });
  const columns = prefs.visibleColumns;
  const orderIsDefault =
    prefs.prefs.columnOrder.length === EXAMPLE_COLUMNS.length &&
    EXAMPLE_COLUMNS.every((column, index) => prefs.prefs.columnOrder[index] === column.key);
  const sortedRows = useMemo(() => {
    const direction = sort.order === "asc" ? 1 : -1;
    return [...rows].sort(
      (left, right) =>
        left[sort.key].localeCompare(right[sort.key], "zh-CN") * direction ||
        left.id.localeCompare(right.id),
    );
  }, [rows, sort]);

  function toggleSort(key: SortableKey) {
    setSort((current) =>
      current.key === key
        ? { key, order: current.order === "asc" ? "desc" : "asc" }
        : { key, order: "asc" },
    );
  }

  function moveColumn(key: ColumnKey, direction: -1 | 1) {
    const index = prefs.prefs.columnOrder.indexOf(key);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= prefs.prefs.columnOrder.length) return;
    const column = EXAMPLE_COLUMNS.find((item) => item.key === key);
    prefs.moveColumn(key, direction);
    setOrderAnnouncement(
      `已将“${column?.label ?? key}”移动到第 ${target + 1} 列，共 ${EXAMPLE_COLUMNS.length} 列`,
    );
  }

  return (
    <div className="column-order-example">
      <div className="table-card">
        <span className="sr-only" role="status" aria-live="polite">
          {drag.liveMessage}
        </span>
        <div className="table-scroll">
          <table
            className="data-table"
            style={{
              minWidth:
                SELECT_WIDTH +
                ACTIONS_WIDTH +
                columns.reduce((total, column) => total + prefs.prefs.widths[column.key], 0),
            }}
          >
            <caption className="sr-only">列顺序参考示例</caption>
            <colgroup>
              <col style={{ width: SELECT_WIDTH }} />
              {columns.map((column) => (
                <col key={column.key} style={{ width: prefs.prefs.widths[column.key] }} />
              ))}
              <col />
              <col style={{ width: ACTIONS_WIDTH }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="col-check">
                  <span className="sr-only">选择</span>
                </th>
                {columns.map((column) => {
                  const sortable = column.key === "name" || column.key === "status";
                  const active = sortable && sort.key === column.key;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      className="data-col"
                      style={{ width: prefs.prefs.widths[column.key] }}
                      aria-sort={
                        active ? (sort.order === "asc" ? "ascending" : "descending") : "none"
                      }
                      {...drag.getHeaderProps(column.key)}
                    >
                      <div className="th-head">
                        {sortable ? (
                          <button
                            type="button"
                            className="th-sort"
                            onClick={() => toggleSort(column.key as SortableKey)}
                            aria-label={`按${column.label}排序`}
                          >
                            <span className="th-label">{column.label}</span>
                            <span aria-hidden="true">{active && sort.order === "asc" ? "↑" : "↓"}</span>
                          </button>
                        ) : (
                          <span className="th-label">{column.label}</span>
                        )}
                        {column.key === "status" ? (
                          <button
                            type="button"
                            className="th-info"
                            aria-label="查看状态说明"
                            onClick={() => setOrderAnnouncement("状态说明：正常 / 停用")}
                          >
                            i
                          </button>
                        ) : null}
                      </div>
                    </th>
                  );
                })}
                <th scope="col" className="col-filler" />
                <th scope="col" className="col-actions">
                  <span className="sr-only">操作</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => (
                <tr key={row.id}>
                  <td className="col-check">
                    <input type="checkbox" aria-label={`选择 ${row.name}`} />
                  </td>
                  {columns.map((column) => (
                    <td key={column.key}>{row[column.key]}</td>
                  ))}
                  <td className="col-filler" />
                  <td className="col-actions">
                    <button type="button" className="btn btn-secondary btn-sm">
                      编辑
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="display-panel" role="dialog" aria-label="显示选项">
        <span className="sr-only" role="status" aria-live="polite">
          {orderAnnouncement}
        </span>
        <div className="display-section-label">可见列</div>
        <label className="display-item">
          <input
            type="checkbox"
            checked={prefs.prefs.columns.notes}
            onChange={(event) => prefs.setVisible("notes", event.target.checked)}
          />
          <span>备注</span>
        </label>
        <div className="display-section-label">顺序</div>
        <div className="order-list">
          {prefs.prefs.columnOrder.map((key, index) => {
            const column = EXAMPLE_COLUMNS.find((item) => item.key === key);
            if (!column) return null;
            const hidden = !column.required && !prefs.prefs.columns.notes;
            return (
              <div className="order-row" key={key}>
                <span className="order-name">
                  {column.label}
                  {hidden ? "（隐藏）" : ""}
                </span>
                <span className="order-actions">
                  <button
                    type="button"
                    className="icon-btn icon-btn-xs"
                    aria-label={`上移${column.label}`}
                    disabled={index === 0}
                    onClick={() => moveColumn(key, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-xs"
                    aria-label={`下移${column.label}`}
                    disabled={index === prefs.prefs.columnOrder.length - 1}
                    onClick={() => moveColumn(key, 1)}
                  >
                    ↓
                  </button>
                </span>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={orderIsDefault}
          onClick={() => {
            prefs.resetOrder();
            setOrderAnnouncement("已恢复默认列顺序");
          }}
        >
          恢复默认列顺序
        </button>
        <p className="field-help">
          拖动表头整格或使用上方列表调整数据列顺序；选择列与操作列固定。
        </p>
      </div>
    </div>
  );
}
