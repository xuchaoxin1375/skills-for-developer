import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  readStoredListViewMode,
  resolveListViewMode,
  type ViewModeStorage,
  writeStoredListViewMode,
} from "../src/lib/view-mode.js";
import { ViewModeToggle } from "../src/table/ViewModeToggle.js";

function memoryStorage(initial: Record<string, string> = {}): ViewModeStorage & {
  values: Map<string, string>;
} {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe("resolveListViewMode", () => {
  it("defaults to card on narrow viewports and table on wide viewports", () => {
    expect(resolveListViewMode(null, true)).toBe("card");
    expect(resolveListViewMode(null, false)).toBe("table");
  });

  it("lets a valid explicit preference override the breakpoint in both directions", () => {
    expect(resolveListViewMode("table", true)).toBe("table");
    expect(resolveListViewMode("card", false)).toBe("card");
  });

  it("falls back to the breakpoint for invalid stored values", () => {
    expect(resolveListViewMode("grid", true)).toBe("card");
    expect(resolveListViewMode("", false)).toBe("table");
  });
});

describe("view mode storage helpers", () => {
  it("reads valid values and ignores missing or invalid values", () => {
    expect(readStoredListViewMode("k", memoryStorage({ k: "card" }))).toBe("card");
    expect(readStoredListViewMode("k", memoryStorage({ k: "list" }))).toBeNull();
    expect(readStoredListViewMode("k", memoryStorage())).toBeNull();
    expect(readStoredListViewMode("k", null)).toBeNull();
  });

  it("writes valid values and returns false without throwing when storage is unavailable", () => {
    const storage = memoryStorage();
    expect(writeStoredListViewMode("k", "table", storage)).toBe(true);
    expect(storage.values.get("k")).toBe("table");

    const throwing: ViewModeStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredListViewMode("k", throwing)).toBeNull();
    expect(writeStoredListViewMode("k", "card", throwing)).toBe(false);
    expect(writeStoredListViewMode("k", "card", null)).toBe(false);
  });
});

describe("ViewModeToggle", () => {
  it("renders a semantic two-state group with the active view pressed", () => {
    const html = renderToStaticMarkup(
      createElement(ViewModeToggle, { value: "card", onChange: () => undefined }),
    );
    expect(html).toContain("<fieldset");
    expect(html).toContain('class="view-switch"');
    expect(html).toContain('aria-label="列表视图"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("表格视图");
    expect(html).toContain("卡片视图");
  });

  it("reports the clicked view mode", () => {
    const onChange = vi.fn();
    const tree = ViewModeToggle({ value: "table", onChange }) as ReactElement<{
      children: unknown;
    }>;
    const children = (
      Array.isArray(tree.props.children) ? tree.props.children : [tree.props.children]
    ).flat(Infinity) as ReactElement<{ onClick?: () => void }>[];
    const buttons = children.filter((child) => typeof child.props.onClick === "function");
    expect(buttons).toHaveLength(2);
    buttons[1]?.props.onClick?.();
    expect(onChange).toHaveBeenCalledWith("card");
    buttons[0]?.props.onClick?.();
    expect(onChange).toHaveBeenLastCalledWith("table");
  });
});
