import {
  DEMO_STATUS_LABELS,
  type DemoColumnKey,
  type DemoItem,
  type DemoOptionalColumnKey,
  getDemoColumnOptionLabel,
} from "./demo-data.js";

export type DemoCardFieldKey = Exclude<DemoColumnKey, "name">;

export const DEMO_CARD_SUMMARY_KEYS: readonly DemoCardFieldKey[] = [
  "status",
  "provider",
  "priority",
  "region",
];

/** 详细模式固定顺序：展示全部业务字段，不随显示选项的列显隐或列顺序变化。 */
export const DEMO_CARD_DETAILED_KEYS: readonly DemoCardFieldKey[] = [
  "status",
  "provider",
  "priority",
  "region",
  "updatedAt",
  "notes",
];

export interface DemoCardField {
  key: DemoCardFieldKey;
  label: string;
  value: string;
}

const FIELD_LABELS: Record<DemoCardFieldKey, string> = {
  provider: "服务商",
  status: "状态",
  priority: "优先级",
  region: "区域",
  updatedAt: "更新时间",
  notes: "备注",
};

export function buildDemoCardField(item: DemoItem, key: DemoCardFieldKey): DemoCardField {
  let value = "";
  if (key === "status") value = DEMO_STATUS_LABELS[item.status];
  else if (key === "provider") value = getDemoColumnOptionLabel("provider", item.provider);
  else if (key === "priority") value = String(item.priority);
  else if (key === "region") value = getDemoColumnOptionLabel("region", item.region);
  else if (key === "updatedAt") value = item.updatedAt;
  else value = item.notes || "—";
  return { key, label: FIELD_LABELS[key], value };
}

export function buildDemoCardFields(
  item: DemoItem,
  keys: readonly DemoCardFieldKey[],
): DemoCardField[] {
  return keys.map((key) => buildDemoCardField(item, key));
}

/** 简洁模式的详情面板：展示摘要之外的可见字段，顺序跟随列偏好。 */
export function compactCardDetailKeys(
  columnOrder: readonly DemoColumnKey[],
  optionalVisible: Readonly<Record<DemoOptionalColumnKey, boolean>>,
): DemoCardFieldKey[] {
  const summaryKeys = new Set<string>(DEMO_CARD_SUMMARY_KEYS);
  const keys: DemoCardFieldKey[] = [];
  for (const key of columnOrder) {
    if (key === "name" || summaryKeys.has(key)) continue;
    if (key === "notes" && !optionalVisible.notes) continue;
    keys.push(key);
  }
  return keys;
}
