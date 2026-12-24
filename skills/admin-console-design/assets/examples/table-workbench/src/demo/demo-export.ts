import { escapeCsvCell, formatFilterExportStamp } from "../lib/filter-export.js";
import type { DemoItem } from "./demo-data.js";

function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

const CSV_HEADERS = ["id", "name", "provider", "status", "region", "priority", "updatedAt", "notes"];

export function downloadItemsCsv(items: readonly DemoItem[]): string {
  const lines = [
    CSV_HEADERS.join(","),
    ...items.map((item) =>
      CSV_HEADERS.map((key) => escapeCsvCell(String(item[key as keyof DemoItem]))).join(","),
    ),
  ];
  const filename = `table-workbench_items_${formatFilterExportStamp()}.csv`;
  downloadText(filename, `\uFEFF${lines.join("\r\n")}\r\n`, "text/csv;charset=utf-8");
  return filename;
}

export function downloadItemsJson(items: readonly DemoItem[]): string {
  const filename = `table-workbench_items_${formatFilterExportStamp()}.json`;
  downloadText(filename, JSON.stringify(items, null, 2), "application/json;charset=utf-8");
  return filename;
}
