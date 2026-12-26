import { describe, expect, it } from "vitest";
import {
  buildDemoCardFields,
  compactCardDetailKeys,
  DEMO_CARD_DETAILED_KEYS,
  DEMO_CARD_SUMMARY_KEYS,
} from "../src/demo/card-fields.js";
import { DEMO_COLUMNS, DEMO_ITEMS, type DemoColumnKey } from "../src/demo/demo-data.js";

const item = DEMO_ITEMS[0]!;
const defaultOrder = DEMO_COLUMNS.map((column) => column.key);

describe("demo card fields", () => {
  it("keeps detailed mode in a fixed full-field order", () => {
    const fields = buildDemoCardFields(item, DEMO_CARD_DETAILED_KEYS);
    expect(fields.map((field) => field.key)).toEqual([
      "status",
      "provider",
      "priority",
      "region",
      "updatedAt",
      "notes",
    ]);
    expect(fields.every((field) => field.label.length > 0 && field.value.length > 0)).toBe(true);
  });

  it("builds compact summaries without the detail-only fields", () => {
    const summary = buildDemoCardFields(item, DEMO_CARD_SUMMARY_KEYS);
    expect(summary.map((field) => field.key)).toEqual(["status", "provider", "priority", "region"]);
  });

  it("derives compact detail keys from visible column preferences", () => {
    expect(compactCardDetailKeys(defaultOrder, { notes: true })).toEqual(["updatedAt", "notes"]);
    expect(compactCardDetailKeys(defaultOrder, { notes: false })).toEqual(["updatedAt"]);
  });

  it("follows column order for compact detail keys and ignores unknown summary keys", () => {
    const reordered: DemoColumnKey[] = [
      "notes",
      "name",
      "status",
      "updatedAt",
      "provider",
      "region",
      "priority",
    ];
    expect(compactCardDetailKeys(reordered, { notes: true })).toEqual(["notes", "updatedAt"]);
  });
});
