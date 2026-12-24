import type { FilterConditionMatch } from "../lib/filter-condition-model.js";

export type DemoStatus = "active" | "pending" | "paused" | "error";
export type DemoFilterKey = "provider" | "status" | "region";
export type DemoConditionField = "name" | "provider" | "status" | "region" | "priority";
export type DemoColumnKey =
  | "name"
  | "provider"
  | "status"
  | "priority"
  | "region"
  | "updatedAt"
  | "notes";
export type DemoOptionalColumnKey = "notes";
export type DemoTier = "basic" | "lookup" | "operations" | "workbench";
export type DemoDataState = "ready" | "loading" | "error" | "empty";

export interface DemoItem {
  id: string;
  name: string;
  provider: string;
  status: DemoStatus;
  region: string;
  priority: number;
  updatedAt: string;
  notes: string;
}

export interface DemoColumnConfig {
  key: DemoColumnKey;
  label: string;
  width: number;
  min: number;
  max: number;
  required: boolean;
  sortKey?: string;
}

export interface DemoSort {
  key: DemoColumnKey;
  order: "asc" | "desc";
}

export interface DemoColumnOptionValue {
  id: string;
  label: string;
}

export const DEMO_COLUMNS: readonly DemoColumnConfig[] = [
  { key: "name", label: "名称", width: 220, min: 160, max: 360, required: true, sortKey: "name" },
  { key: "provider", label: "服务商", width: 160, min: 120, max: 300, required: true, sortKey: "provider" },
  { key: "status", label: "状态", width: 200, min: 188, max: 300, required: true, sortKey: "status" },
  { key: "priority", label: "优先级", width: 112, min: 96, max: 220, required: true, sortKey: "priority" },
  { key: "region", label: "区域", width: 128, min: 104, max: 260, required: true, sortKey: "region" },
  { key: "updatedAt", label: "更新时间", width: 172, min: 150, max: 300, required: true, sortKey: "updatedAt" },
  { key: "notes", label: "备注", width: 240, min: 160, max: 420, required: false },
] as const;

export const DEMO_OPTIONAL_COLUMNS: readonly DemoOptionalColumnKey[] = ["notes"];

export const DEMO_FILTER_KEYS: readonly DemoFilterKey[] = ["provider", "status", "region"];

export const DEMO_FILTER_LABELS: Record<DemoFilterKey, string> = {
  provider: "服务商",
  status: "状态",
  region: "区域",
};

export const DEMO_STATUS_LABELS: Record<DemoStatus, string> = {
  active: "运行中",
  pending: "待处理",
  paused: "已暂停",
  error: "异常",
};

export const DEMO_COLUMN_OPTIONS: Record<DemoFilterKey, readonly DemoColumnOptionValue[]> = {
  provider: [
    { id: "alpha-cloud", label: "Alpha Cloud" },
    { id: "beta-host", label: "Beta Host" },
    { id: "gamma-net", label: "Gamma Net" },
    { id: "delta-labs", label: "Delta Labs" },
  ],
  status: [
    { id: "active", label: "运行中" },
    { id: "pending", label: "待处理" },
    { id: "paused", label: "已暂停" },
    { id: "error", label: "异常" },
  ],
  region: [
    { id: "east", label: "华东" },
    { id: "north", label: "华北" },
    { id: "south", label: "华南" },
    { id: "overseas", label: "海外" },
  ],
};

export const DEMO_EMPTY_CONDITION_STATE = {
  match: "all" as FilterConditionMatch,
  conditions: [],
};

const OPERATOR_LABELS = {
  contains: "包含",
  equals: "等于",
  startsWith: "开头是",
  endsWith: "结尾是",
  is: "是",
  isNot: "不是",
  gt: "大于",
  gte: "大于等于",
  lt: "小于",
  lte: "小于等于",
} as const;

export interface DemoConditionFieldConfig {
  field: DemoConditionField;
  label: string;
  kind: "text" | "enum";
  operators: readonly ("contains" | "equals" | "startsWith" | "endsWith" | "is" | "isNot" | "gt" | "gte" | "lt" | "lte")[];
  defaultOperator: "contains" | "equals" | "startsWith" | "endsWith" | "is" | "isNot" | "gt" | "gte" | "lt" | "lte";
  placeholder: string;
  maxLength?: number;
  options: readonly { value: string; label: string }[];
}

const CONDITION_FIELDS: readonly DemoConditionFieldConfig[] = [
  {
    field: "name",
    label: "名称",
    kind: "text",
    operators: ["contains", "equals", "startsWith", "endsWith"],
    defaultOperator: "contains",
    placeholder: "输入名称关键词",
    maxLength: 80,
    options: [],
  },
  {
    field: "provider",
    label: "服务商",
    kind: "enum",
    operators: ["is", "isNot"],
    defaultOperator: "is",
    placeholder: "选择服务商",
    options: DEMO_COLUMN_OPTIONS.provider.map((option) => ({ value: option.id, label: option.label })),
  },
  {
    field: "status",
    label: "状态",
    kind: "enum",
    operators: ["is", "isNot"],
    defaultOperator: "is",
    placeholder: "选择状态",
    options: DEMO_COLUMN_OPTIONS.status.map((option) => ({ value: option.id, label: option.label })),
  },
  {
    field: "region",
    label: "区域",
    kind: "enum",
    operators: ["is", "isNot"],
    defaultOperator: "is",
    placeholder: "选择区域",
    options: DEMO_COLUMN_OPTIONS.region.map((option) => ({ value: option.id, label: option.label })),
  },
  {
    field: "priority",
    label: "优先级",
    kind: "text",
    operators: ["gte", "gt", "lte", "lt", "equals"],
    defaultOperator: "gte",
    placeholder: "输入数值，例如 3",
    maxLength: 4,
    options: [],
  },
];

export const DEMO_CONDITION_SPEC = {
  fields: CONDITION_FIELDS,
  fieldMap: Object.fromEntries(
    CONDITION_FIELDS.map((field) => [field.field, field]),
  ) as Record<DemoConditionField, DemoConditionFieldConfig>,
  maxConditions: 5,
  operatorLabels: OPERATOR_LABELS,
};

const NAMES = [
  "edge-gateway-01",
  "edge-gateway-02",
  "edge-proxy-01",
  "edge-proxy-02",
  "data-relay-01",
  "data-relay-02",
  "sync-worker-01",
  "sync-worker-02",
  "audit-node-01",
  "audit-node-02",
  "storage-box-01",
  "storage-box-02",
  "mail-bridge-01",
  "mail-bridge-02",
  "media-cache-01",
  "media-cache-02",
  "task-runner-01",
  "task-runner-02",
  "queue-node-01",
  "queue-node-02",
  "metric-sink-01",
  "metric-sink-02",
  "log-shipper-01",
  "log-shipper-02",
  "backup-agent-01",
  "backup-agent-02",
];

const PROVIDERS = ["alpha-cloud", "beta-host", "gamma-net", "delta-labs"];
const STATUSES: DemoStatus[] = ["active", "active", "pending", "paused", "error", "active"];
const REGIONS = ["east", "north", "south", "east", "overseas"];
const NOTES = ["常规巡检", "等待维护窗口", "需要复核配置", "历史归档", "常规巡检"];

export const DEMO_ITEMS: readonly DemoItem[] = NAMES.map((name, index) => {
  const provider = PROVIDERS[index % PROVIDERS.length] ?? PROVIDERS[0]!;
  const status = STATUSES[index % STATUSES.length] ?? "active";
  const region = REGIONS[index % REGIONS.length] ?? "east";
  const priority = (index % 5) + 1;
  const day = String(24 - (index % 10)).padStart(2, "0");
  const hour = String(8 + (index % 6)).padStart(2, "0");
  return {
    id: `item-${String(index + 1).padStart(3, "0")}`,
    name,
    provider,
    status,
    region,
    priority,
    updatedAt: `2026-12-${day} ${hour}:30`,
    notes: NOTES[index % NOTES.length] ?? "",
  };
});

export function isDemoFilterKey(key: string): key is DemoFilterKey {
  return key === "provider" || key === "status" || key === "region";
}

export function isDemoStatusKey(key: string): key is DemoStatus {
  return key === "active" || key === "pending" || key === "paused" || key === "error";
}

export function isDemoColumnKey(key: string): key is DemoColumnKey {
  return DEMO_COLUMNS.some((column) => column.key === key);
}

export function getDemoColumnOptionLabel(field: DemoFilterKey, value: string): string {
  return DEMO_COLUMN_OPTIONS[field].find((option) => option.id === value)?.label ?? value;
}

export function itemConditionValues(item: DemoItem): Record<DemoConditionField, string> {
  return {
    name: item.name,
    provider: item.provider,
    status: item.status,
    region: item.region,
    priority: String(item.priority),
  };
}
