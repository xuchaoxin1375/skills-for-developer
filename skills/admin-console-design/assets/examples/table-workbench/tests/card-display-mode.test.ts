import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  type CardDisplayModeStorage,
  readStoredCardDisplayMode,
  resolveCardDisplayMode,
  writeStoredCardDisplayMode,
} from "../src/lib/card-display-mode.js";
import { CardDisplayModeToggle } from "../src/table/CardDisplayModeToggle.js";

function memoryStorage(initial: Record<string, string> = {}): CardDisplayModeStorage & {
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

describe("resolveCardDisplayMode", () => {
  it("defaults to compact and accepts only explicit compact/detailed values", () => {
    expect(resolveCardDisplayMode(null)).toBe("compact");
    expect(resolveCardDisplayMode(undefined)).toBe("compact");
    expect(resolveCardDisplayMode("")).toBe("compact");
    expect(resolveCardDisplayMode("expanded")).toBe("compact");
    expect(resolveCardDisplayMode("compact")).toBe("compact");
    expect(resolveCardDisplayMode("detailed")).toBe("detailed");
  });
});

describe("card display mode storage helpers", () => {
  it("reads valid values and falls back to compact for missing or invalid values", () => {
    expect(readStoredCardDisplayMode("k", memoryStorage({ k: "detailed" }))).toBe("detailed");
    expect(readStoredCardDisplayMode("k", memoryStorage({ k: "compact" }))).toBe("compact");
    expect(readStoredCardDisplayMode("k", memoryStorage({ k: "full" }))).toBe("compact");
    expect(readStoredCardDisplayMode("k", memoryStorage())).toBe("compact");
    expect(readStoredCardDisplayMode("k", null)).toBe("compact");
  });

  it("writes values without throwing when storage is blocked or unavailable", () => {
    const storage = memoryStorage();
    expect(writeStoredCardDisplayMode("k", "detailed", storage)).toBe(true);
    expect(storage.values.get("k")).toBe("detailed");

    const throwing: CardDisplayModeStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredCardDisplayMode("k", throwing)).toBe("compact");
    expect(writeStoredCardDisplayMode("k", "detailed", throwing)).toBe(false);
    expect(writeStoredCardDisplayMode("k", "compact", null)).toBe(false);
  });
});

describe("CardDisplayModeToggle", () => {
  it("renders a semantic two-state group with the active density pressed", () => {
    const html = renderToStaticMarkup(
      createElement(CardDisplayModeToggle, {
        value: "detailed",
        onChange: () => undefined,
      }),
    );
    expect(html).toContain("<fieldset");
    expect(html).toContain('class="view-switch card-display-switch"');
    expect(html).toContain('aria-label="卡片显示模式"');
    expect(html).toContain("简洁");
    expect(html).toContain("详细");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
  });

  it("reports compact and detailed choices", () => {
    const onChange = vi.fn();
    const tree = CardDisplayModeToggle({
      value: "compact",
      onChange,
    }) as ReactElement<{ children: unknown }>;
    const children = (
      Array.isArray(tree.props.children) ? tree.props.children : [tree.props.children]
    ).flat(Infinity) as ReactElement<{ onClick?: () => void }>[];
    const buttons = children.filter((child) => typeof child.props.onClick === "function");
    expect(buttons).toHaveLength(2);
    buttons[1]?.props.onClick?.();
    expect(onChange).toHaveBeenCalledWith("detailed");
    buttons[0]?.props.onClick?.();
    expect(onChange).toHaveBeenLastCalledWith("compact");
  });
});
