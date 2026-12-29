import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DisplayPanel } from "../src/table/DisplayPanel.js";
import type {
  BaseColumnConfig,
  TablePrefsController,
  TablePrefsState,
} from "../src/lib/table-preferences.js";

const columns: readonly BaseColumnConfig<"name" | "status">[] = [
  { key: "name", label: "名称", width: 220, min: 140, max: 520, required: true },
  { key: "status", label: "状态", width: 100, min: 80, max: 200 },
];
const optionalColumns = ["status"] as const;

function makePrefs(): TablePrefsController<
  BaseColumnConfig<"name" | "status">,
  "status"
> {
  const defaults: TablePrefsState<"name" | "status", "status"> = {
    columns: { status: true },
    columnOrder: ["name", "status"],
    widths: { name: 220, status: 100 },
  };
  return {
    prefs: defaults,
    defaults,
    visibleColumns: [...columns],
    setWidth: () => undefined,
    setVisible: () => undefined,
    moveColumn: () => undefined,
    moveColumnTo: () => undefined,
    resetColumns: () => undefined,
    resetWidths: () => undefined,
    resetOrder: () => undefined,
    reset: () => undefined,
  };
}

describe("DisplayPanel", () => {
  it("keeps the operation guide collapsed by default with a header toggle", () => {
    const html = renderToStaticMarkup(
      createElement(DisplayPanel, {
        prefs: makePrefs(),
        columns,
        optionalColumns,
        onClose: () => undefined,
      }),
    );

    expect(html).toContain('class="display-help-toggle"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="展开操作说明"');
    expect(html).toMatch(/class="display-guide"[^>]*hidden=""/);
    expect(html).toContain("恢复默认显示列");
    expect(html).toContain("恢复全部默认");
    expect(html).toContain("完成");
  });

  it("renders icons on all footer actions and disables default resets", () => {
    const html = renderToStaticMarkup(
      createElement(DisplayPanel, {
        prefs: makePrefs(),
        columns,
        optionalColumns,
        onClose: () => undefined,
      }),
    );
    const buttons = [...html.matchAll(/<button\b[^>]*>.*?<\/button>/gs)].map(
      (match) => match[0],
    );

    for (const label of ["恢复默认显示列", "恢复全部默认", "完成"]) {
      const button = buttons.find((markup) => markup.includes(label));
      expect(button, `missing footer button: ${label}`).toBeDefined();
      expect(button).toContain("<svg");
    }
    expect(
      buttons.find((markup) => markup.includes("恢复默认显示列")),
    ).toContain('disabled=""');
    expect(buttons.find((markup) => markup.includes("恢复全部默认"))).toContain(
      'disabled=""',
    );
  });

  it("renders best-fit controls for visible columns and disables hidden columns", () => {
    const prefs = makePrefs();
    prefs.prefs = { ...prefs.prefs, columns: { status: false } };
    const html = renderToStaticMarkup(
      createElement(DisplayPanel, {
        prefs,
        columns,
        optionalColumns,
        fit: { fitColumn: () => 200, fitVisible: () => 1 },
        onClose: () => undefined,
      }),
    );
    const buttons = [...html.matchAll(/<button\b[^>]*>.*?<\/button>/gs)].map(
      (match) => match[0],
    );
    const fitAll = buttons.find((markup) => markup.includes('data-display-fit-all=""'));
    const fitName = buttons.find((markup) =>
      markup.includes('data-display-fit-column="name"'),
    );
    const fitStatus = buttons.find((markup) =>
      markup.includes('data-display-fit-column="status"'),
    );
    expect(fitAll).toBeDefined();
    expect(fitAll).not.toContain('disabled=""');
    expect(fitName).toBeDefined();
    expect(fitName).not.toContain('disabled=""');
    expect(fitStatus).toBeDefined();
    expect(fitStatus).toContain('disabled=""');
    expect(html).toContain("（隐藏）");
    expect(html).toContain("隐藏列不参与自适应");
  });

  it("disables every best-fit entry with a visible reason when unavailable", () => {
    const html = renderToStaticMarkup(
      createElement(DisplayPanel, {
        prefs: makePrefs(),
        columns,
        optionalColumns,
        fit: { fitColumn: () => 200, fitVisible: () => 2 },
        fitUnavailableReason: "当前为卡片视图，切换到表格视图后可用",
        onClose: () => undefined,
      }),
    );
    const buttons = [...html.matchAll(/<button\b[^>]*>.*?<\/button>/gs)].map(
      (match) => match[0],
    );
    const fitButtons = buttons.filter(
      (markup) =>
        markup.includes("data-display-fit-all") ||
        markup.includes("data-display-fit-column"),
    );
    expect(fitButtons).toHaveLength(3);
    for (const button of fitButtons) expect(button).toContain('disabled=""');
    expect(html).toContain("当前为卡片视图，切换到表格视图后可用");
  });
});
