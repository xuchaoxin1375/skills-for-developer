import { useEffect, useState } from 'react';

export interface ChartDisplaySettings {
  smooth: boolean;
  showSymbol: boolean;
  lineWidth: number;
  animation: boolean;
  splitShowX: boolean;
}

const DEFAULTS: ChartDisplaySettings = {
  smooth: true,
  showSymbol: false,
  lineWidth: 2,
  animation: true,
  splitShowX: false,
};

function normalize(raw: unknown): ChartDisplaySettings {
  if (!raw || typeof raw !== 'object') return DEFAULTS;
  const value = raw as Partial<ChartDisplaySettings>;
  const lineWidth =
    typeof value.lineWidth === 'number' && Number.isFinite(value.lineWidth)
      ? Math.min(3, Math.max(1, value.lineWidth))
      : DEFAULTS.lineWidth;
  return {
    smooth: typeof value.smooth === 'boolean' ? value.smooth : DEFAULTS.smooth,
    showSymbol:
      typeof value.showSymbol === 'boolean'
        ? value.showSymbol
        : DEFAULTS.showSymbol,
    lineWidth,
    animation:
      typeof value.animation === 'boolean'
        ? value.animation
        : DEFAULTS.animation,
    splitShowX:
      typeof value.splitShowX === 'boolean'
        ? value.splitShowX
        : DEFAULTS.splitShowX,
  };
}

export function useChartDisplaySettings(storageKey: string) {
  const [display, setDisplay] = useState<ChartDisplaySettings>(() => {
    if (typeof window === 'undefined') return DEFAULTS;
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? normalize(JSON.parse(raw)) : DEFAULTS;
    } catch {
      return DEFAULTS;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(display));
    } catch {
      // localStorage 不可用时只保留当前会话。
    }
  }, [display, storageKey]);

  const update = (patch: Partial<ChartDisplaySettings>) => {
    setDisplay((current) => normalize({ ...current, ...patch }));
  };

  return { display, update };
}
