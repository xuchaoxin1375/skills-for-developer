import { RECORD_TYPES, type DnsRecord } from "@/data/records";

/**
 * Cloudflare 风格筛选器的数据模型。
 *
 * - 生效状态只保存归一化后的条件，草稿由页面从生效状态克隆。
 * - 字段类型、操作符集合与值域都集中在 FILTER_FIELDS；新增业务字段只改这里。
 * - 本地匹配与未来服务端查询必须使用同一套语义。
 */

export type FilterFieldKey = "name" | "type" | "content" | "proxy" | "comment";
export type FilterOperator = "contains" | "equals" | "startsWith" | "endsWith";
export type FilterMatch = "all" | "any";

export interface FilterCondition {
  /** 仅用于 React key、草稿定位与聚焦；不进入 URL/API。 */
  id: number;
  field: FilterFieldKey;
  op: FilterOperator;
  value: string;
}

export interface FilterState {
  match: FilterMatch;
  conditions: FilterCondition[];
}

export interface FilterFieldOption {
  value: string;
  label: string;
}

export interface FilterFieldConfig {
  key: FilterFieldKey;
  label: string;
  kind: "text" | "enum";
  defaultOp: FilterOperator;
  operators: FilterOperator[];
  placeholder: string;
  options?: FilterFieldOption[];
}

export const OPERATOR_LABELS: Record<FilterOperator, string> = {
  contains: "contains",
  equals: "equals",
  startsWith: "starts with",
  endsWith: "ends with",
};

export const FILTER_FIELDS: FilterFieldConfig[] = [
  {
    key: "name",
    label: "Name",
    kind: "text",
    defaultOp: "contains",
    operators: ["contains", "equals", "startsWith", "endsWith"],
    placeholder: "hostname",
  },
  {
    key: "type",
    label: "Type",
    kind: "enum",
    defaultOp: "equals",
    operators: ["equals"],
    placeholder: "Select type…",
    options: RECORD_TYPES.map((type) => ({ value: type.value, label: type.label })),
  },
  {
    key: "content",
    label: "Content",
    kind: "text",
    defaultOp: "contains",
    operators: ["contains", "equals", "startsWith", "endsWith"],
    placeholder: "value",
  },
  {
    key: "proxy",
    label: "Proxy status",
    kind: "enum",
    defaultOp: "equals",
    operators: ["equals"],
    placeholder: "Select status…",
    options: [
      { value: "true", label: "Proxied" },
      { value: "false", label: "DNS only" },
    ],
  },
  {
    key: "comment",
    label: "Comment",
    kind: "text",
    defaultOp: "contains",
    operators: ["contains", "equals", "startsWith", "endsWith"],
    placeholder: "value",
  },
];

export const FILTER_FIELD_MAP = Object.fromEntries(
  FILTER_FIELDS.map((field) => [field.key, field]),
) as Record<FilterFieldKey, FilterFieldConfig>;

export const MAX_FILTER_CONDITIONS = 5;

let nextConditionId = 0;

export function newConditionId(): number {
  nextConditionId += 1;
  return nextConditionId;
}

export function blankCondition(): FilterCondition {
  return { id: newConditionId(), field: "name", op: "contains", value: "" };
}

export function emptyFilterState(): FilterState {
  return { match: "all", conditions: [] };
}

export function createDraft(applied: FilterState): FilterState {
  if (applied.conditions.length === 0) {
    return { match: "all", conditions: [blankCondition()] };
  }
  return {
    match: applied.match,
    conditions: applied.conditions.map((condition) => ({ ...condition })),
  };
}

export function cloneFilterState(state: FilterState): FilterState {
  return {
    match: state.match,
    conditions: state.conditions.map((condition) => ({ ...condition })),
  };
}

export function isConditionComplete(condition: FilterCondition): boolean {
  const field = FILTER_FIELD_MAP[condition.field];
  const value = condition.value.trim();
  if (!field || !value) return false;
  if (field.kind === "enum") {
    return field.options?.some((option) => option.value === value) ?? false;
  }
  return field.operators.includes(condition.op);
}

function normalizeCondition(condition: FilterCondition): FilterCondition | null {
  const field = FILTER_FIELD_MAP[condition.field];
  if (!field) return null;
  const value = condition.value.trim();
  if (!value) return null;
  if (field.kind === "enum") {
    if (!field.options?.some((option) => option.value === value)) return null;
    return { id: condition.id, field: condition.field, op: "equals", value };
  }
  const op = field.operators.includes(condition.op) ? condition.op : field.defaultOp;
  return { id: condition.id, field: condition.field, op, value };
}

export function normalizeFilterState(state: FilterState): FilterState {
  const conditions = state.conditions
    .map(normalizeCondition)
    .filter((condition): condition is FilterCondition => condition !== null);
  return {
    match: conditions.length > 1 ? state.match : "all",
    conditions,
  };
}

function filterValue(record: DnsRecord, field: FilterFieldKey): string {
  switch (field) {
    case "name":
      return record.name;
    case "type":
      return record.type;
    case "content":
      return record.content;
    case "proxy":
      return record.proxied ? "true" : "false";
    case "comment":
      return record.comment ?? "";
  }
}

export function matchesCondition(record: DnsRecord, condition: FilterCondition): boolean {
  const field = FILTER_FIELD_MAP[condition.field];
  const value = condition.value.trim().toLowerCase();
  if (!field || !value) return true;
  if (!field.operators.includes(condition.op)) return true;
  const haystack = filterValue(record, condition.field).toLowerCase();
  switch (condition.op) {
    case "equals":
      return haystack === value;
    case "startsWith":
      return haystack.startsWith(value);
    case "endsWith":
      return haystack.endsWith(value);
    case "contains":
      return haystack.includes(value);
  }
}

export function matchesFilterState(record: DnsRecord, state: FilterState): boolean {
  const conditions = state.conditions.filter(isConditionComplete);
  if (conditions.length === 0) return true;
  const test = (condition: FilterCondition) => matchesCondition(record, condition);
  return state.match === "any" && conditions.length > 1
    ? conditions.some(test)
    : conditions.every(test);
}

export function fieldLabel(field: FilterFieldKey): string {
  return FILTER_FIELD_MAP[field]?.label ?? field;
}

export function operatorLabel(operator: FilterOperator): string {
  return OPERATOR_LABELS[operator] ?? operator;
}

export function conditionSummary(condition: FilterCondition): string {
  const field = FILTER_FIELD_MAP[condition.field];
  const value =
    field?.kind === "enum"
      ? field.options?.find((option) => option.value === condition.value)?.label ?? condition.value
      : condition.value;
  return `${fieldLabel(condition.field)} ${operatorLabel(condition.op)} “${value}”`;
}
