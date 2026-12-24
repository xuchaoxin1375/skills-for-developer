import { describe, expect, it } from "vitest";
import {
  buildFilterCountsCsv,
  escapeCsvCell,
  filterCountsFilename,
  formatFilterExportStamp,
} from "../src/lib/filter-export.js";

describe("filter export", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
  });

  it("builds a BOM + CRLF CSV in the original option order", () => {
    const csv = buildFilterCountsCsv([
      { label: "运行中", count: 12 },
      { label: '含,逗号"与引号', count: 1 },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe('\uFEFFvalue,count\r\n运行中,12\r\n"含,逗号""与引号",1\r\n');
  });

  it("formats filenames with prefix, source, safe field key and timestamp", () => {
    const date = new Date(2026, 11, 24, 9, 5, 7);
    expect(formatFilterExportStamp(date)).toBe("20261224-090507");
    expect(filterCountsFilename("demo-app", "items", "provider key", date)).toBe(
      "demo-app_items_counts_provider-key_20261224-090507.csv",
    );
  });
});
