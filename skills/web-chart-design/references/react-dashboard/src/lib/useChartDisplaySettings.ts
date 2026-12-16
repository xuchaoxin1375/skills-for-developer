import { useEffect, useLayoutEffect, useState } from 'react';
import {
  defaultChartDisplaySettings,
  normalizeChartDisplaySettings,
  prefersReducedMotion,
  type ChartDisplaySettings,
} from './chartMotion';

export type { ChartAnimationStyle, ChartDisplaySettings } from './chartMotion';

export function useChartDisplaySettings(storageKey: string) {
  const [display, setDisplay] = useState<ChartDisplaySettings>(() => {
    const reducedMotion = prefersReducedMotion();
    if (typeof window === 'undefined') {
      return defaultChartDisplaySettings(reducedMotion);
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw
        ? normalizeChartDisplaySettings(JSON.parse(raw), reducedMotion)
        : defaultChartDisplaySettings(reducedMotion);
    } catch {
      return defaultChartDisplaySettings(reducedMotion);
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(display));
    } catch {
      // localStorage 不可用时只保留当前会话。
    }
  }, [display, storageKey]);

  // 全局“动画”开关关闭时，连同界面过渡一起停用，与参考稿的 no-animation 行为一致。
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('no-animation', !display.animation);
    return () => {
      document.body.classList.remove('no-animation');
    };
  }, [display.animation]);

  const update = (patch: Partial<ChartDisplaySettings>) => {
    setDisplay((current) =>
      normalizeChartDisplaySettings({ ...current, ...patch }),
    );
  };

  return { display, update };
}
