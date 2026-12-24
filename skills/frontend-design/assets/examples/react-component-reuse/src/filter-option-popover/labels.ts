import type { FilterLabels } from "./types";
import { formatCount } from "./utils";

const BASE_LABELS: FilterLabels = {
  title: "筛选",
  dialogLabel: (field) => `筛选${field.label}`,
  searchPlaceholder: "搜索选项",
  selectAll: "全选",
  invert: "反选",
  duplicates: "重复项",
  uniques: "唯一项",
  only: "仅看此项",
  clear: "清除筛选",
  exportButton: "导出",
  done: "完成",
  cancel: "取消",
  confirm: "确认",
  loading: "正在加载出现次数…",
  error: "出现次数加载失败，仍可勾选值",
  retry: "重试",
  emptyField: "当前范围内没有可选值",
  noMatch: "没有匹配的选项",
  swipeHint: "向左滑动条目显示「仅看此项」",
  helpTitle: "行内操作说明",
  helpDesktop:
    "桌面端：悬停或 Tab 聚焦某行时显示「仅看此项」，并带动画将计数向左推开；点击后只保留该值。",
  helpMobile:
    "手机端：在底部抽屉中操作，向左滑动某行显示「仅看此项」；选项过长会以省略号截断，悬停可查看完整名称。",
  exportHeading: "选项",
  exportCountsMenuTitle: "导出计数",
  exportCountsDesc: "下载当前字段各值出现次数",
  exportCountsButtonTitle: "导出当前字段各值出现次数（CSV）",
  exportResultsMenuTitle: "导出筛选结果",
  exportResultsDesc: "打开导出弹窗 · XLSX / CSV",
  exportResultsButtonTitle: (count) => `导出当前筛选结果（${formatCount(count)} 条）`,
  closeDrawer: "关闭筛选抽屉",
  close: "关闭筛选",
  clearNoSelection: "没有可清除的筛选条件",
  clearFieldTitle: "清除当前字段筛选条件（保持面板打开）",
  clearAllTitle: "清除所有字段筛选条件（保持面板打开）",
  exportEmptyTitle: "当前筛选结果没有可导出的内容",
  rowActionLabel: (field, option) => `仅筛选此项：${field.label} · ${option.label}`,
  rowActionTitle: (field, option) =>
    `仅筛选“${option.label}”，清除${field.label}的其他已选值`,
};

export function mergeLabels(custom?: Partial<FilterLabels>): FilterLabels {
  const title = custom?.title ?? BASE_LABELS.title;
  return {
    ...BASE_LABELS,
    dialogLabel: (field) => `${title}${field.label}`,
    ...custom,
    title,
  };
}
