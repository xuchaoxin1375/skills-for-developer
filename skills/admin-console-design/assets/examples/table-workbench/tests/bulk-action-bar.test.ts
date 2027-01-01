import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  bulkGuideDisabledReason,
  bulkGuideSubText,
  resolveBulkEntryFocusTarget,
  resolveBulkModeState,
  shouldOverflowBulkActions,
} from "../src/lib/bulk-mode.js";
import {
  BulkActionBar,
  BulkActionMenuTrigger,
  BulkActionTrigger,
  buildBulkMenuActions,
} from "../src/table/BulkActionBar.js";

describe("bulk mode state", () => {
  it("switches between default, guide and normal bulk states", () => {
    expect(resolveBulkModeState({ guideOpen: false, selectedCount: 0 })).toEqual({
      active: false,
      guide: false,
    });
    expect(resolveBulkModeState({ guideOpen: true, selectedCount: 0 })).toEqual({
      active: true,
      guide: true,
    });
    expect(resolveBulkModeState({ guideOpen: true, selectedCount: 1 })).toEqual({
      active: true,
      guide: false,
    });
  });

  it("builds guide copy and disabled reasons for the object noun", () => {
    expect(bulkGuideSubText({ state: "ready", objectNoun: "条目" })).toBe(
      "勾选行，或使用“选择范围”选择要操作的条目",
    );
    expect(bulkGuideSubText({ state: "ready", objectNoun: "条目", cardView: true })).toBe(
      "勾选卡片，或使用“选择范围”选择要操作的条目",
    );
    expect(bulkGuideSubText({ state: "loading", objectNoun: "条目" })).toBe(
      "正在读取列表，加载完成并选择条目后可用",
    );
    expect(bulkGuideSubText({ state: "error", objectNoun: "条目" })).toBe(
      "列表加载失败，重试并选择条目后可用",
    );
    expect(bulkGuideSubText({ state: "empty", objectNoun: "条目" })).toBe(
      "当前没有可选择的条目，调整或清除筛选后再选择",
    );
    expect(bulkGuideDisabledReason("条目")).toBe("请先选择条目");
  });

  it("resolves focus return target across inline/more triggers", () => {
    expect(
      resolveBulkEntryFocusTarget({ origin: "inline", inlineConnected: true, moreConnected: true }),
    ).toBe("inline");
    expect(
      resolveBulkEntryFocusTarget({ origin: "more", inlineConnected: true, moreConnected: true }),
    ).toBe("more");
    expect(
      resolveBulkEntryFocusTarget({ origin: "inline", inlineConnected: false, moreConnected: true }),
    ).toBe("more");
    expect(
      resolveBulkEntryFocusTarget({ origin: "more", inlineConnected: true, moreConnected: false }),
    ).toBe("inline");
    expect(
      resolveBulkEntryFocusTarget({ origin: null, inlineConnected: false, moreConnected: false }),
    ).toBeNull();
  });
});

describe("desktop adaptive bulk overflow", () => {
  it("keeps inline actions when the whole dock fits", () => {
    expect(
      shouldOverflowBulkActions({
        availableWidth: 1264,
        summaryWidth: 330,
        scopeWidth: 89,
        actionsWidth: 489,
        collapseWidth: 70,
        gap: 14,
        padding: 26,
        border: 2,
      }),
    ).toBe(false);
  });

  it("moves actions into More when the inline dock would wrap", () => {
    expect(
      shouldOverflowBulkActions({
        availableWidth: 950,
        summaryWidth: 330,
        scopeWidth: 89,
        actionsWidth: 489,
        collapseWidth: 70,
        gap: 14,
        padding: 26,
        border: 2,
      }),
    ).toBe(true);
  });
});

describe("BulkActionBar components", () => {
  it("renders the bulk action trigger with expanded/controls semantics", () => {
    const html = renderToStaticMarkup(
      createElement(BulkActionTrigger, {
        controlsId: "bulk-dock",
        expanded: true,
        onClick: vi.fn(),
      }),
    );
    expect(html).toContain('aria-label="批量操作"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-controls="bulk-dock"');
    expect(html).toContain("批量操作");
  });

  it("renders guide dock with scope trigger, disabled actions and collapse", () => {
    const html = renderToStaticMarkup(
      createElement(BulkActionBar, {
        id: "bulk-dock",
        ariaLabel: "条目批量操作",
        countText: "已选 0 个条目",
        narrow: false,
        guideMode: true,
        guideSubText: "勾选行，或使用“选择范围”选择要操作的条目",
        actions: [],
        guideActions: [
          {
            id: "export",
            label: "导出所选 CSV（0）",
            disabled: true,
            disabledReason: "请先选择条目",
            onSelect: vi.fn(),
          },
        ],
        desktopActions: createElement("button", { type: "button" }, "正常动作"),
        guideDesktopActions: createElement(
          "button",
          { type: "button", disabled: true, title: "请先选择条目" },
          "导出所选 CSV（0）",
        ),
        selectionScope: createElement("button", { type: "button" }, "选择范围"),
        onOpenSelectionScope: vi.fn(),
        onCollapse: vi.fn(),
      }),
    );
    expect(html).toContain('data-guide="true"');
    expect(html).toContain("已选 0 个条目");
    expect(html).toContain("勾选行，或使用“选择范围”选择要操作的条目");
    expect(html).toContain("选择范围");
    expect(html).toContain("导出所选 CSV（0）");
    expect(html).toContain("bulk-collapse-trigger");
    expect(html).toContain('aria-label="收起批量操作浮条"');
    expect(html).not.toContain("正常动作");
    expect(html).toContain("bulk-actions-measure");
  });

  it("renders compact narrow bar without desktop actions", () => {
    const html = renderToStaticMarkup(
      createElement(BulkActionBar, {
        id: "bulk-dock",
        ariaLabel: "条目批量操作",
        countText: "已选 0 个条目",
        narrow: true,
        guideMode: true,
        guideSubText: "勾选卡片，或使用“选择范围”选择要操作的条目",
        actions: [],
        guideActions: [],
        desktopActions: createElement("button", { type: "button" }, "桌面动作"),
        onOpenSelectionScope: vi.fn(),
        onCollapse: vi.fn(),
      }),
    );
    expect(html).toContain("bulk-menu-trigger");
    expect(html).toContain("bulk-collapse-trigger");
    expect(html).not.toContain("bulk-actions-measure");
    expect(html).not.toContain("桌面动作");
  });

  it("prepends selection scope as the first narrow menu action", () => {
    const anchor = {} as HTMLButtonElement;
    const onOpen = vi.fn();
    const menu = buildBulkMenuActions(
      [{ id: "export", label: "导出所选 CSV（0）", onSelect: vi.fn() }],
      onOpen,
      () => anchor,
    );
    expect(menu.map((item) => item.id)).toEqual(["selection-scope", "export"]);
    expect(menu[0]?.label).toBe("选择范围…");
    menu[0]?.onSelect();
    expect(onOpen).toHaveBeenCalledWith(anchor);
  });

  it("supports More trigger text for desktop adaptive overflow", () => {
    const html = renderToStaticMarkup(
      createElement(BulkActionMenuTrigger, {
        open: false,
        controlsId: "more-menu",
        onClick: vi.fn(),
        label: "更多批量操作",
        text: "更多",
      }),
    );
    expect(html).toContain("更多");
    expect(html).toContain('aria-label="更多批量操作"');
  });
});
