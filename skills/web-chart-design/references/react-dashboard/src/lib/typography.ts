/**
 * 字体与排版令牌（见 docs/typography.md）。
 * 数字字号与 src/index.css 的 --text-* 自定义属性一一对应；ECharts 不能直接读取
 * CSS 变量，所以画布内字号只在这里定义，图表配置与 tooltip 统一引用本模块。
 */
export const TYPE_SCALE_PX = {
  caption: 12,
  ui: 14,
  body: 14,
  section: 16,
  input: 16,
  title: 20,
  metric: 24,
} as const;

export const CHART_FONT_FAMILY =
  'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

export const CHART_FONT = {
  axis: TYPE_SCALE_PX.caption,
  axisName: TYPE_SCALE_PX.caption,
  annotation: TYPE_SCALE_PX.caption,
  badge: TYPE_SCALE_PX.caption,
  tooltip: TYPE_SCALE_PX.caption,
  tooltipHeading: TYPE_SCALE_PX.body,
} as const;
