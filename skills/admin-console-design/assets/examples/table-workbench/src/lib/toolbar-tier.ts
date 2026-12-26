export type ToolbarTier = "compact" | "medium" | "wide";

export interface ToolbarTierThresholds {
  readonly medium: number;
  readonly wide: number;
}

/** 示例阈值来自实际工具栏宽度量测；接入宿主时按自己的标签、图标与间距重新测量。 */
export const DEFAULT_TOOLBAR_TIER_THRESHOLDS: ToolbarTierThresholds = {
  medium: 740,
  wide: 920,
};

export function resolveToolbarTier(
  width: number | null | undefined,
  thresholds: ToolbarTierThresholds = DEFAULT_TOOLBAR_TIER_THRESHOLDS,
): ToolbarTier {
  if (typeof width !== "number" || !Number.isFinite(width)) return "compact";
  if (width >= thresholds.wide) return "wide";
  if (width >= thresholds.medium) return "medium";
  return "compact";
}
