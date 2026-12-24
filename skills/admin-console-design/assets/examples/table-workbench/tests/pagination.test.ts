import { describe, expect, it } from "vitest";
import { buildPaginationItems, clampPage } from "../src/lib/pagination.js";

describe("pagination", () => {
  it("clamps pages to the valid range", () => {
    expect(clampPage(0, 10)).toBe(1);
    expect(clampPage(-3, 10)).toBe(1);
    expect(clampPage(99, 10)).toBe(10);
    expect(clampPage(Number.NaN, 10)).toBe(1);
    expect(clampPage(2, 0)).toBe(1);
  });

  it("shows every page when there are at most seven pages", () => {
    expect(buildPaginationItems(1, 5)).toEqual([
      { type: "page", page: 1 },
      { type: "page", page: 2 },
      { type: "page", page: 3 },
      { type: "page", page: 4 },
      { type: "page", page: 5 },
    ]);
  });

  it("keeps first and last pages with middle ellipses", () => {
    const items = buildPaginationItems(15, 32);
    expect(items[0]).toEqual({ type: "page", page: 1 });
    expect(items[1]).toEqual({ type: "ellipsis", side: "start" });
    expect(items.slice(2, 5)).toEqual([
      { type: "page", page: 14 },
      { type: "page", page: 15 },
      { type: "page", page: 16 },
    ]);
    expect(items[items.length - 1]).toEqual({ type: "page", page: 32 });
  });

  it("keeps continuous edge pages near the start and end", () => {
    const nearStart = buildPaginationItems(2, 12);
    expect(nearStart).toEqual([
      { type: "page", page: 1 },
      { type: "page", page: 2 },
      { type: "page", page: 3 },
      { type: "page", page: 4 },
      { type: "page", page: 5 },
      { type: "ellipsis", side: "end" },
      { type: "page", page: 12 },
    ]);
    const nearEnd = buildPaginationItems(11, 12);
    expect(nearEnd).toEqual([
      { type: "page", page: 1 },
      { type: "ellipsis", side: "start" },
      { type: "page", page: 8 },
      { type: "page", page: 9 },
      { type: "page", page: 10 },
      { type: "page", page: 11 },
      { type: "page", page: 12 },
    ]);
  });
});
