import { describe, expect, it } from "vitest";
import {
  filterOptionCountsAvailable,
  filterOptionIdsByCount,
  filterVisibleFilterOptions,
  selectableFilterOptions,
  sortFilterOptions,
  type ColumnFilterOption,
} from "../src/lib/filter-option-utils.js";
import { applyFilterSelection } from "../src/lib/filter-selection.js";

const options: ColumnFilterOption[] = [
  { id: "b", label: "Beta", count: 2 },
  { id: "a", label: "Alpha", count: 1 },
  { id: "c", label: "Gamma", count: 2 },
  { id: "d", label: "Disabled", count: 0, disabled: true },
];

describe("filter options", () => {
  it("filters by label or id without changing original order", () => {
    expect(filterVisibleFilterOptions(options, "a")).toEqual([
      options[0],
      options[1],
      options[2],
      options[3],
    ]);
    expect(filterVisibleFilterOptions(options, "beta")).toEqual([options[0]]);
    expect(filterVisibleFilterOptions(options, "  ")).toEqual(options);
  });

  it("sorts by name or count and keeps original order without sort", () => {
    expect(sortFilterOptions(options, null)).toEqual(options);
    expect(sortFilterOptions(options, { field: "name", dir: "asc" }).map((item) => item.id)).toEqual([
      "a",
      "b",
      "d",
      "c",
    ]);
    expect(sortFilterOptions(options, { field: "count", dir: "desc" }).map((item) => item.id)).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
  });

  it("detects count availability, selectable items, duplicates and uniques", () => {
    expect(filterOptionCountsAvailable(options)).toBe(true);
    expect(filterOptionCountsAvailable([{ count: undefined }])).toBe(false);
    expect(selectableFilterOptions(options)).toEqual(options.slice(0, 3));
    expect(filterOptionIdsByCount(options, "duplicates")).toEqual(["b", "c"]);
    expect(filterOptionIdsByCount(options, "uniques")).toEqual(["a"]);
  });

  it("applies select, deselect and invert against visible ids only", () => {
    expect(applyFilterSelection(["x"], ["a", "b"], "select")).toEqual(["x", "a", "b"]);
    expect(applyFilterSelection(["x", "a"], ["a", "b"], "deselect")).toEqual(["x"]);
    expect(applyFilterSelection(["x", "a"], ["a", "b"], "invert")).toEqual(["x", "b"]);
  });
});
