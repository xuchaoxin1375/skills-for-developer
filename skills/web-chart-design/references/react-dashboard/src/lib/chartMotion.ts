export type ChartAnimationStyle = 'drop' | 'draw' | 'fade';

export interface ChartDisplaySettings {
  smooth: boolean;
  showSymbol: boolean;
  lineWidth: number;
  animation: boolean;
  animationStyle: ChartAnimationStyle;
  splitShowX: boolean;
  wheelAdjust: boolean;
  wheelStep: number;
}

export const CHART_LINE_WIDTH_MIN = 1;
export const CHART_LINE_WIDTH_MAX = 5;
export const CHART_LINE_WIDTH_STEP = 0.5;
export const CHART_UPDATE_DURATION_MS = 300;
export const WHEEL_STEP_MIN = 0.5;
export const WHEEL_STEP_MAX = 0.95;
export const WHEEL_STEP_STEP = 0.05;
export const WHEEL_STEP_DEFAULT = 0.8;

export const ANIMATION_STYLE_LABELS: Record<ChartAnimationStyle, string> = {
  drop: '落线',
  draw: '绘制',
  fade: '淡入',
};

export const ANIMATION_STYLE_HINTS: Record<ChartAnimationStyle, string> = {
  drop: '落线：曲线从顶部落入；实时更新仍保留平滑过渡',
  draw: '绘制：从左向右展开；实时更新仍保留平滑过渡',
  fade: '淡入：整图渐显；实时更新仍保留平滑过渡',
};

const BASE_DEFAULTS: ChartDisplaySettings = {
  smooth: true,
  showSymbol: true,
  lineWidth: CHART_LINE_WIDTH_MIN,
  animation: true,
  animationStyle: 'drop',
  splitShowX: false,
  wheelAdjust: false,
  wheelStep: WHEEL_STEP_DEFAULT,
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function defaultChartDisplaySettings(
  reducedMotion = false,
): ChartDisplaySettings {
  return {
    ...BASE_DEFAULTS,
    animation: !reducedMotion,
  };
}

export function isChartAnimationStyle(
  value: unknown,
): value is ChartAnimationStyle {
  return value === 'drop' || value === 'draw' || value === 'fade';
}

export function normalizeLineWidth(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return BASE_DEFAULTS.lineWidth;
  }
  const stepped =
    Math.round(value / CHART_LINE_WIDTH_STEP) * CHART_LINE_WIDTH_STEP;
  return Math.min(
    CHART_LINE_WIDTH_MAX,
    Math.max(CHART_LINE_WIDTH_MIN, stepped),
  );
}

export function normalizeWheelStep(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return BASE_DEFAULTS.wheelStep;
  }
  const stepped =
    Math.round(value / WHEEL_STEP_STEP) * WHEEL_STEP_STEP;
  const normalized = Math.round(stepped * 100) / 100;
  return Math.min(WHEEL_STEP_MAX, Math.max(WHEEL_STEP_MIN, normalized));
}

export function normalizeChartDisplaySettings(
  raw: unknown,
  reducedMotion = false,
): ChartDisplaySettings {
  if (!raw || typeof raw !== 'object') {
    return defaultChartDisplaySettings(reducedMotion);
  }
  const value = raw as Partial<ChartDisplaySettings>;
  return {
    smooth:
      typeof value.smooth === 'boolean'
        ? value.smooth
        : BASE_DEFAULTS.smooth,
    showSymbol:
      typeof value.showSymbol === 'boolean'
        ? value.showSymbol
        : BASE_DEFAULTS.showSymbol,
    lineWidth: normalizeLineWidth(value.lineWidth),
    animation:
      typeof value.animation === 'boolean'
        ? value.animation
        : !reducedMotion,
    animationStyle: isChartAnimationStyle(value.animationStyle)
      ? value.animationStyle
      : BASE_DEFAULTS.animationStyle,
    splitShowX:
      typeof value.splitShowX === 'boolean'
        ? value.splitShowX
        : BASE_DEFAULTS.splitShowX,
    wheelAdjust:
      typeof value.wheelAdjust === 'boolean'
        ? value.wheelAdjust
        : BASE_DEFAULTS.wheelAdjust,
    wheelStep: normalizeWheelStep(value.wheelStep),
  };
}

/** 有效动画 = 用户开关 && 未要求减少动态效果。 */
export function isChartMotionActive(
  settings: Pick<ChartDisplaySettings, 'animation'>,
  reducedMotion: boolean,
): boolean {
  return settings.animation && !reducedMotion;
}

function numericValueOf(item: unknown): number | null {
  if (typeof item === 'number' && Number.isFinite(item)) return item;
  if (Array.isArray(item)) {
    if (item.length >= 2) return numericValueOf(item[1]);
    return numericValueOf(item[0]);
  }
  if (item && typeof item === 'object' && 'value' in item) {
    return numericValueOf((item as { value?: unknown }).value);
  }
  return null;
}

/** 找出 ECharts 系列数据中的最大数值，缺失（null）与非法值忽略。 */
export function findSeriesTop(data: unknown): number | null {
  if (!Array.isArray(data)) return null;
  let top: number | null = null;
  for (const item of data) {
    const value = numericValueOf(item);
    if (value === null) continue;
    top = top === null ? value : Math.max(top, value);
  }
  return top;
}

function raiseItem(item: unknown, top: number): unknown {
  if (typeof item === 'number') {
    return Number.isFinite(item) ? top : item;
  }
  if (item === null || item === undefined) return item;
  if (Array.isArray(item)) {
    if (item.length >= 2) {
      const value = item[1];
      if (typeof value === 'number' && Number.isFinite(value)) {
        const copy = item.slice();
        copy[1] = top;
        return copy;
      }
      return item;
    }
    if (item.length === 1) {
      const value = item[0];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return [top];
      }
    }
    return item;
  }
  if (typeof item === 'object' && 'value' in item) {
    const source = item as { value?: unknown };
    const value = source.value;
    if (typeof value === 'number' && Number.isFinite(value)) {
      return { ...source, value: top };
    }
    if (Array.isArray(value) && value.length >= 2) {
      const nextValue = raiseItem(value, top);
      return nextValue === value ? source : { ...source, value: nextValue };
    }
  }
  return item;
}

/**
 * 落线入场用：把系列中的数值点抬到顶部，保持缺失值、时间戳和 itemStyle 不变。
 * 数据里没有可绘制的数值时返回原引用。
 */
export function raiseSeriesData(
  data: unknown,
  top: number | null = findSeriesTop(data),
): unknown {
  if (!Array.isArray(data) || top === null) return data;
  let changed = false;
  const next = data.map((item) => {
    const raised = raiseItem(item, top);
    if (raised !== item) changed = true;
    return raised;
  });
  return changed ? next : data;
}
