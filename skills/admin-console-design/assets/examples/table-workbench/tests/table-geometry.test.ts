import { describe, expect, it } from "vitest";
import {
  clampColumnWidth,
  defaultColumnWidths,
  headerFitWidth,
  sumColumnWidths,
  tableMinWidth,
  type ColumnWidthSpec,
} from "../src/lib/table-geometry.js";

const columns: Array<ColumnWidthSpec & { key: "name" | "status" }> = [
  { key: "name", width: 220, min: 160, max: 360 },
  { key: "status", width: 140, min: 120, max: 240 },
];

describe("table geometry", () => {
  it("clamps widths to rounded min/max bounds", () => {
    expect(clampColumnWidth(columns[0]!, 100)).toBe(160);
    expect(clampColumnWidth(columns[0]!, 240.6)).toBe(241);
    expect(clampColumnWidth(columns[0]!, 999)).toBe(360);
  });

  it("builds default width maps and totals", () => {
    const widths = defaultColumnWidths(columns);
    expect(widths).toEqual({ name: 220, status: 140 });
    expect(sumColumnWidths(columns, widths)).toBe(360);
    expect(tableMinWidth(columns, widths, 120)).toBe(480);
  });

  it("estimates header fit width with CJK and ASCII text", () => {
    expect(headerFitWidth("名称")).toBeGreaterThanOrEqual(60);
    expect(headerFitWidth("Status")).toBeGreaterThanOrEqual(60);
    expect(headerFitWidth("更新时间")).toBeGreaterThan(headerFitWidth("ID"));
  });
});
