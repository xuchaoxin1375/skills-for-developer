import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadTablePrefs,
  type BaseColumnConfig,
} from "../src/lib/table-preferences.js";

const columns: readonly BaseColumnConfig<"name" | "status">[] = [
  { key: "name", label: "名称", width: 220, min: 140, max: 520, required: true },
  { key: "status", label: "状态", width: 100, min: 80, max: 200 },
];
const optionalColumns = ["status"] as const;

function stubStorage(value: string | null) {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => (key === "prefs" ? value : null),
    setItem: () => undefined,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadTablePrefs", () => {
  it("migrates legacy flat column widths and clamps them", () => {
    stubStorage(JSON.stringify({ name: 260, status: 999 }));
    const loaded = loadTablePrefs({
      storageKey: "prefs",
      columns,
      optionalColumns,
    });
    expect(loaded.widths).toEqual({ name: 260, status: 200 });
    expect(loaded.columnOrder).toEqual(["name", "status"]);
    expect(loaded.columns).toEqual({ status: true });
  });

  it("keeps hidden columns, order and widths from the combined structure", () => {
    stubStorage(
      JSON.stringify({
        columns: { status: false },
        columnOrder: ["status", "name"],
        widths: { name: 300, status: 120 },
      }),
    );
    const loaded = loadTablePrefs({
      storageKey: "prefs",
      columns,
      optionalColumns,
    });
    expect(loaded).toEqual({
      columns: { status: false },
      columnOrder: ["status", "name"],
      widths: { name: 300, status: 120 },
    });
  });

  it("falls back to defaults for corrupt or unknown storage", () => {
    stubStorage("{broken");
    expect(
      loadTablePrefs({ storageKey: "prefs", columns, optionalColumns }),
    ).toEqual({
      columns: { status: true },
      columnOrder: ["name", "status"],
      widths: { name: 220, status: 100 },
    });
  });
});
