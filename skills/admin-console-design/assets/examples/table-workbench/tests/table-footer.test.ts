import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TableFooter } from "../src/table/TableFooter.js";
import { TablePagination } from "../src/table/TablePagination.js";

describe("TableFooter", () => {
  it("renders the shared sticky footer structure with optional slots", () => {
    const html = renderToStaticMarkup(
      createElement(TableFooter, {
        summary: "第 11–20 条，共 42 条",
        pageSize: { value: 10, options: [5, 10, 20], onChange: () => undefined },
        pagination: createElement(TablePagination, {
          page: 2,
          totalPages: 5,
          label: "条目分页",
          onPageChange: () => undefined,
        }),
        scrollbar: createElement("div", { className: "test-scrollbar" }, "横向滚动条"),
      }),
    );

    expect(html).toContain("table-footer-structured");
    expect(html).toContain("table-footer-sticky");
    expect(html).toContain("test-scrollbar");
    expect(html).toContain("table-footer-summary");
    expect(html).toContain("每页");
    expect(html).toContain('aria-label="条目分页"');
  });

  it("supports an in-flow footer for inner scroll areas", () => {
    const html = renderToStaticMarkup(
      createElement(TableFooter, {
        summary: "共 3 条",
        sticky: false,
      }),
    );

    expect(html).toContain("table-footer-structured");
    expect(html).not.toContain("table-footer-sticky");
    expect(html).not.toContain("page-size");
  });
});
