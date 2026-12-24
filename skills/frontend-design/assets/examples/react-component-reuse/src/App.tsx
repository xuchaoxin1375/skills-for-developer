import { useRef, useState } from "react";
import {
  FilterOptionPopover,
  useMediaQuery,
  type FilterExportCountsPayload,
  type FilterField,
  type FilterPopoverMode,
  type FilterPopoverUiState,
  type FilterSelection,
  type FilterSelectionChangeMeta,
  type FilterTableSort,
} from "./filter-option-popover";

const STATUS_LABELS: Record<string, string> = {
  active: "进行中",
  paused: "已暂停",
  done: "已完成",
  blocked: "阻塞",
};
const REGION_LABELS: Record<string, string> = {
  east: "华东",
  north: "华北",
  south: "华南",
  west: "西部",
  intl: "海外",
};
const STATUS_ORDER = ["active", "paused", "done", "blocked"];
const REGION_ORDER = ["east", "north", "south", "west", "intl"];

interface DemoRow {
  id: string;
  name: string;
  owner: string;
  status: string;
  region: string;
}

const SAMPLE_ROWS: DemoRow[] = [
  { id: "p1", name: "官网改版", owner: "李雷", status: "active", region: "east" },
  { id: "p2", name: "移动端重构", owner: "韩梅", status: "active", region: "north" },
  { id: "p3", name: "数据迁移", owner: "王强", status: "paused", region: "east" },
  { id: "p4", name: "权限中心", owner: "赵敏", status: "done", region: "south" },
  { id: "p5", name: "结算流程", owner: "李雷", status: "active", region: "east" },
  { id: "p6", name: "搜索优化", owner: "韩梅", status: "done", region: "north" },
  { id: "p7", name: "报表导出", owner: "王强", status: "active", region: "south" },
  { id: "p8", name: "消息中心", owner: "赵敏", status: "paused", region: "west" },
  { id: "p9", name: "灰度发布", owner: "李雷", status: "blocked", region: "east" },
  { id: "p10", name: "开放平台", owner: "韩梅", status: "active", region: "intl" },
  { id: "p11", name: "账单对账", owner: "王强", status: "done", region: "west" },
  { id: "p12", name: "素材库", owner: "赵敏", status: "active", region: "north" },
  { id: "p13", name: "审计日志", owner: "李雷", status: "paused", region: "south" },
  { id: "p14", name: "帮助中心", owner: "韩梅", status: "active", region: "intl" },
];

function countBy(key: "status" | "region", value: string) {
  return SAMPLE_ROWS.filter((row) => row[key] === value).length;
}

const FIELDS: FilterField[] = [
  {
    id: "status",
    label: "状态",
    shortLabel: "状态",
    sortable: true,
    options: STATUS_ORDER.map((id) => ({
      id,
      label: STATUS_LABELS[id],
      count: countBy("status", id),
    })),
  },
  {
    id: "region",
    label: "地区",
    shortLabel: "地区",
    sortable: true,
    options: REGION_ORDER.map((id) => ({
      id,
      label: REGION_LABELS[id],
      count: countBy("region", id),
    })),
  },
];

const FIELD_LABEL_MAP: Record<string, Record<string, string>> = {
  status: STATUS_LABELS,
  region: REGION_LABELS,
};

function selectedValues(selection: FilterSelection, fieldId: string) {
  return Array.isArray(selection[fieldId]) ? selection[fieldId] : [];
}

function filteredRows(selection: FilterSelection) {
  return SAMPLE_ROWS.filter((row) => {
    for (const field of FIELDS) {
      const selected = selectedValues(selection, field.id);
      const rowValue = field.id === "status" ? row.status : row.region;
      if (selected.length > 0 && !selected.includes(rowValue)) return false;
    }
    return true;
  });
}

function sortedRows(rows: DemoRow[], sort: FilterTableSort | null) {
  if (!sort?.fieldId) return rows;
  const field = FIELDS.find((item) => item.id === sort.fieldId);
  if (!field) return rows;
  const dict = FIELD_LABEL_MAP[field.id] ?? {};
  const direction = sort.order === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => {
    const leftKey = field.id === "status" ? left.status : left.region;
    const rightKey = field.id === "status" ? right.status : right.region;
    const diff = String(dict[leftKey] ?? leftKey).localeCompare(
      String(dict[rightKey] ?? rightKey),
      "zh-CN",
    );
    return diff * direction || left.id.localeCompare(right.id);
  });
}

function normalizeDemoSelection(next: FilterSelection): FilterSelection {
  return {
    status: selectedValues(next, "status"),
    region: selectedValues(next, "region"),
  };
}

function escapeCsv(value: string) {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function timestampForFile(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

interface ToastItem {
  id: number;
  message: string;
}

export default function App() {
  const [open, setOpen] = useState(true);
  const [activeField, setActiveField] = useState("status");
  const [mode, setMode] = useState<FilterPopoverMode>("instant");
  const [uiState, setUiState] = useState<FilterPopoverUiState>("ready");
  const [sort, setSort] = useState<FilterTableSort | null>({
    fieldId: "status",
    order: "asc",
  });
  const [selection, setSelection] = useState<FilterSelection>({
    status: [],
    region: [],
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeqRef = useRef(0);
  const desktopTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const narrowTriggerRef = useRef<HTMLButtonElement | null>(null);
  const narrow = useMediaQuery("(max-width: 820px)");

  const toast = (message: string) => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    setToasts((previous) => [...previous, { id, message }]);
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((item) => item.id !== id));
    }, 2400);
  };

  const updateApplied = (next: FilterSelection) => {
    setSelection(normalizeDemoSelection(next));
  };

  const toggleField = (fieldId: string) => {
    if (open && activeField === fieldId) {
      setOpen(false);
      return;
    }
    setActiveField(fieldId);
    setOpen(true);
  };

  const toggleNarrow = () => {
    if (open) setOpen(false);
    else setOpen(true);
  };

  const rows = sortedRows(filteredRows(selection), sort);
  const totalSelected = FIELDS.reduce(
    (sum, field) => sum + selectedValues(selection, field.id).length,
    0,
  );

  const getTrigger = (fieldId: string) =>
    narrow
      ? narrowTriggerRef.current
      : (desktopTriggerRefs.current[fieldId] ?? null);

  const downloadCountsCsv = ({ field, options }: FilterExportCountsPayload) => {
    const lines = [
      "value,count",
      ...options.map((option) => `${escapeCsv(option.label)},${option.count ?? 0}`),
    ];
    const blob = new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `filter-demo-${field.id}-counts-${timestampForFile()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast(`已导出「${field.label}」计数 CSV（${options.length} 行，演示）`);
  };

  return (
    <div className="demo-shell">
      <header className="demo-header">
        <div>
          <span className="demo-kicker">frontend-design · React 组件复用参考原型</span>
          <h1>列头值筛选弹窗 · Pure React</h1>
          <p>
            真实 React 子组件与 hooks 实现；桌面锚定气泡，真实窄视口（≤820px）自动切换全屏底部抽屉。
          </p>
        </div>
        <div
          className="demo-controls"
          aria-label="演示控制"
          data-fop-ignore-outside
        >
          <div className="demo-seg" id="demo-mode" role="group" aria-label="应用方式">
            {(["instant", "draft"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={mode === value ? "is-active" : ""}
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {value === "instant" ? "即时生效" : "草稿确认"}
              </button>
            ))}
          </div>
          <div className="demo-seg" id="demo-state" role="group" aria-label="数据状态">
            {(
              [
                ["ready", "正常"],
                ["loading", "加载"],
                ["error", "错误"],
                ["empty", "空"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={uiState === value ? "is-active" : ""}
                aria-pressed={uiState === value}
                onClick={() => setUiState(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="demo-main">
        <section className="demo-toolbar">
          <div className="demo-search" aria-hidden="true">
            搜索项目（占位）
          </div>
          <div className="demo-triggers">
            {FIELDS.map((field) => (
              <button
                key={field.id}
                ref={(node) => {
                  desktopTriggerRefs.current[field.id] = node;
                }}
                className="demo-trigger"
                type="button"
                data-fop-trigger={field.id}
                data-field={field.id}
                aria-haspopup="dialog"
                aria-expanded={open && activeField === field.id}
                aria-pressed={selectedValues(selection, field.id).length > 0}
                onClick={() => toggleField(field.id)}
              >
                {field.label}
              </button>
            ))}
          </div>
          <button
            ref={narrowTriggerRef}
            className="demo-narrow-trigger"
            type="button"
            data-fop-trigger="status"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-pressed={totalSelected > 0}
            onClick={toggleNarrow}
          >
            筛选
            {totalSelected > 0 ? (
              <span className="demo-badge">{totalSelected}</span>
            ) : null}
          </button>
        </section>

        <section className="demo-chips" aria-label="已生效筛选">
          {FIELDS.flatMap((field) => {
            const values = selectedValues(selection, field.id);
            if (values.length === 0) return [];
            const labels = values.map(
              (value) =>
                field.options.find((option) => option.id === value)?.label ?? value,
            );
            const shown =
              labels.length > 2
                ? `${labels.slice(0, 2).join("、")} 等 ${labels.length} 项`
                : labels.join("、");
            return [
              <span
                key={field.id}
                className="demo-chip"
                title={`${field.label}：${labels.join("、")}`}
              >
                <span>{field.label}：</span>
                <strong>{shown}</strong>
                <button
                  type="button"
                  aria-label={`移除${field.label}筛选`}
                  onClick={() => {
                    const next = {
                      ...selection,
                      [field.id]: [],
                    };
                    setSelection(next);
                  }}
                >
                  ×
                </button>
              </span>,
            ];
          })}
          {totalSelected > 0 ? (
            <button
              className="demo-chip-clear"
              type="button"
              onClick={() => setSelection({ status: [], region: [] })}
            >
              清除全部
            </button>
          ) : null}
        </section>

        <section className="demo-table-wrap" aria-label="示例数据">
          <table className="demo-table">
            <colgroup>
              <col className="col-name" />
              <col className="col-owner" />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">项目</th>
                <th scope="col">负责人</th>
                <th scope="col">状态</th>
                <th scope="col">地区</th>
              </tr>
            </thead>
            <tbody>
              {rows.length > 0 ? (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td className="col-name" title={row.name}>
                      {row.name}
                    </td>
                    <td className="col-owner">{row.owner}</td>
                    <td>
                      <span className="demo-tag" data-status={row.status}>
                        {STATUS_LABELS[row.status]}
                      </span>
                    </td>
                    <td>
                      <span className="demo-tag">{REGION_LABELS[row.region]}</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="demo-empty-cell" colSpan={4}>
                    没有符合当前筛选的数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
        <div className="demo-table-foot">
          <span>
            显示 {rows.length} / {SAMPLE_ROWS.length} 行
          </span>
          <span>筛选值由组件回调写入宿主查询</span>
        </div>
      </main>

      <div className="demo-toast-region" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className="demo-toast">
            {item.message}
          </div>
        ))}
      </div>

      <FilterOptionPopover
        open={open}
        activeFieldId={activeField}
        fields={FIELDS}
        selection={selection}
        mode={mode}
        uiState={uiState}
        sort={sort}
        width={{
          default: 320,
          min: 280,
          max: 720,
          storageKey: "frontend-design.react-component-reuse.filter-width",
        }}
        getTrigger={getTrigger}
        getResultCount={(next) => filteredRows(next).length}
        onOpen={(fieldId) => {
          setActiveField(fieldId);
        }}
        onClose={() => {
          setOpen(false);
        }}
        onCancel={() => {
          toast("已取消未确认的筛选更改");
        }}
        onFieldChange={(fieldId) => {
          setActiveField(fieldId);
        }}
        onSelectionChange={(next, meta: FilterSelectionChangeMeta) => {
          if (!meta.draft) updateApplied(next);
        }}
        onApply={(next) => {
          updateApplied(next);
        }}
        onSortChange={(next) => {
          setSort(next);
        }}
        onRetry={() => {
          setUiState("ready");
          toast("已重新加载");
        }}
        onExportCounts={downloadCountsCsv}
        onExportResults={({ count }) => {
          toast(`打开导出弹窗：当前筛选 ${count} 行（演示）`);
        }}
      />
    </div>
  );
}
