import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOLBAR_TIER_THRESHOLDS,
  resolveToolbarTier,
} from "../src/lib/toolbar-tier.js";

describe("resolveToolbarTier", () => {
  it("maps measured toolbar widths to compact/medium/wide tiers", () => {
    expect(resolveToolbarTier(DEFAULT_TOOLBAR_TIER_THRESHOLDS.medium - 1)).toBe("compact");
    expect(resolveToolbarTier(DEFAULT_TOOLBAR_TIER_THRESHOLDS.medium)).toBe("medium");
    expect(resolveToolbarTier(DEFAULT_TOOLBAR_TIER_THRESHOLDS.wide - 1)).toBe("medium");
    expect(resolveToolbarTier(DEFAULT_TOOLBAR_TIER_THRESHOLDS.wide)).toBe("wide");
  });

  it("treats missing or non-finite widths as compact instead of throwing", () => {
    expect(resolveToolbarTier(null)).toBe("compact");
    expect(resolveToolbarTier(undefined)).toBe("compact");
    expect(resolveToolbarTier(Number.NaN)).toBe("compact");
    expect(resolveToolbarTier(Number.POSITIVE_INFINITY)).toBe("compact");
  });

  it("accepts host-specific thresholds", () => {
    const thresholds = { medium: 300, wide: 500 };
    expect(resolveToolbarTier(299, thresholds)).toBe("compact");
    expect(resolveToolbarTier(300, thresholds)).toBe("medium");
    expect(resolveToolbarTier(499, thresholds)).toBe("medium");
    expect(resolveToolbarTier(500, thresholds)).toBe("wide");
  });
});
