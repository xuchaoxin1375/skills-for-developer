import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import {
  AxisPointerComponent,
  DataZoomComponent,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';
import type { EChartsType } from 'echarts/core';
import {
  findSeriesTop,
  raiseSeriesData,
  type ChartAnimationStyle,
} from '../lib/chartMotion';

echarts.use([
  BarChart,
  LineChart,
  AxisPointerComponent,
  DataZoomComponent,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
]);

export interface EChartProps {
  option: EChartsOption;
  height: number | string;
  className?: string;
  replaceMerge?: string[];
  /** 结构签名：只有签名变化时才应用 replaceMerge，避免实时数据更新重播动画。 */
  replaceMergeKey?: string;
  events?: Record<string, (params: unknown) => void>;
  ariaLabel: string;
  /** 有效动画开关（已经合并用户偏好与 prefers-reduced-motion）。 */
  animationEnabled: boolean;
  /** 入场样式：落线 / 绘制 / 淡入，只作用于一次性入场。 */
  animationStyle: ChartAnimationStyle;
  /** 非结构切换但需要重播入场时改变（例如实时/历史切换）。 */
  replayKey?: string;
  /** 在绘图区拖拽框选后回传缩放百分比（与 dataZoom 的 start/end 一致）。 */
  onBoxZoom?: (zoom: { start: number; end: number }) => void;
  /** 滚轮调节窗口总开关；关闭时滚轮不传入 ECharts，页面可正常滚动。 */
  wheelAdjust?: boolean;
  wheelStep?: number;
  /** 实时模式下按倍率收放窗口；历史区间不传，交给 ECharts 做显示缩放。 */
  onWheelStep?: (factor: number) => void;
}

interface GridRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function findGridRectAt(
  chart: EChartsType,
  px: number,
  py: number,
): GridRect | null {
  try {
    const model = (
      chart as unknown as {
        getModel?: () => {
          getComponent?: (
            type: string,
            index: number,
          ) => {
            coordinateSystem?: { getRect?: () => GridRect };
          } | undefined;
        };
      }
    ).getModel?.();
    for (let index = 0; index < 16; index += 1) {
      const grid = model?.getComponent?.('grid', index);
      if (!grid) break;
      const rect = grid.coordinateSystem?.getRect?.();
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      if (
        px >= rect.x &&
        px <= rect.x + rect.width &&
        py >= rect.y &&
        py <= rect.y + rect.height
      ) {
        return rect;
      }
    }
  } catch {
    // 图表尚未布局完成时没有可用 grid。
  }
  return null;
}

const REVEAL_CLASS = 'chart-reveal';
const ENTER_CLASS = 'layout-enter';
const UPDATE_DURATION_MS = 300;
const DROP_ENTRY_DURATION_MS = 900;
const DROP_ENTRY_DELAY_MS = 50;

function withMotion(
  option: EChartsOption,
  enabled: boolean,
  updateDurationMs: number,
): EChartsOption {
  return {
    ...option,
    animation: enabled,
    animationDuration: 0,
    animationDurationUpdate: enabled ? updateDurationMs : 0,
    animationEasingUpdate: 'cubicOut',
  };
}

function seriesHasType(option: EChartsOption, type: string): boolean {
  return (
    Array.isArray(option.series) &&
    option.series.some(
      (item) =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item as { type?: string }).type === type,
    )
  );
}

function raisedDropOption(option: EChartsOption): EChartsOption {
  const rawSeries = option.series;
  if (!Array.isArray(rawSeries)) return withMotion(option, false, 0);
  const series = rawSeries.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const entry = item as Record<string, unknown>;
    if (entry.type !== 'line') return item;
    const top = findSeriesTop(entry.data);
    if (top === null) return item;
    return { ...entry, data: raiseSeriesData(entry.data, top) };
  });
  return withMotion(
    { ...option, series: series as EChartsOption['series'] },
    false,
    0,
  );
}

function stopChartAnimation(chart: EChartsType): void {
  try {
    const zr = chart.getZr() as unknown as {
      animation?: { stop?: () => void };
      storage?: {
        getDisplayList?: (
          update?: boolean,
          includeIgnore?: boolean,
        ) => Array<{
          stopAnimation?: (scope?: string, forwardToLast?: boolean) => void;
        }>;
      };
      refreshImmediately?: (noAnimationUpdate?: boolean) => void;
    };
    // ZRender 的 animation.stop() 只停主循环；已有元素仍保留 animator。
    // 先让每个元素前推到终帧并移除 animator，再把最终状态静态写入画布。
    const list = zr.storage?.getDisplayList?.(false, true) ?? [];
    for (const element of list) {
      try {
        element.stopAnimation?.(undefined, true);
      } catch {
        // 单个元素没有动画时忽略。
      }
    }
    zr.animation?.stop?.();
    zr.refreshImmediately?.(true);
  } catch {
    // 尚无进行中的动画时忽略。
  }
}

function hideTooltip(chart: EChartsType): void {
  try {
    chart.dispatchAction({ type: 'hideTip' });
  } catch {
    // 实例刚创建时没有 tooltip 可隐藏。
  }
}

function hasCssAnimation(element: HTMLElement | null): boolean {
  return Boolean(
    element &&
      (element.classList.contains(REVEAL_CLASS) ||
        element.classList.contains(ENTER_CLASS)),
  );
}

/**
 * ECharts 薄封装：
 * - 只 init 一次；option 变化走 setOption，不重建实例
 * - ResizeObserver 处理页签、窗口和折叠变化
 * - 统一管理入场动画与实时更新过渡，卸载时清理事件、定时器与实例
 */
export function EChart({
  option,
  height,
  className,
  replaceMerge,
  replaceMergeKey,
  events,
  ariaLabel,
  animationEnabled,
  animationStyle,
  replayKey,
  onBoxZoom,
  wheelAdjust = false,
  wheelStep = 0.8,
  onWheelStep,
}: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const eventsRef = useRef(events);
  const optionRef = useRef(option);
  const boxZoomRef = useRef(onBoxZoom);
  const wheelRef = useRef({
    adjust: wheelAdjust,
    step: wheelStep,
    onStep: onWheelStep,
  });
  const appliedRef = useRef<{
    structureKey?: string;
    enabled: boolean;
    style: ChartAnimationStyle;
    replayKey?: string;
  } | null>(null);
  const dropTimerRef = useRef<number | null>(null);
  const cssCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    eventsRef.current = events;
    optionRef.current = option;
    boxZoomRef.current = onBoxZoom;
    wheelRef.current = {
      adjust: wheelAdjust,
      step: wheelStep,
      onStep: onWheelStep,
    };
  }, [events, option, onBoxZoom, wheelAdjust, wheelStep, onWheelStep]);

  const clearPendingDrop = () => {
    if (dropTimerRef.current !== null) {
      window.clearTimeout(dropTimerRef.current);
      dropTimerRef.current = null;
    }
  };

  const clearCssAnimation = () => {
    cssCleanupRef.current?.();
    cssCleanupRef.current = null;
    const element = containerRef.current;
    if (element) {
      element.classList.remove(REVEAL_CLASS, ENTER_CLASS);
    }
  };

  const playCssAnimation = (className: string) => {
    const element = containerRef.current;
    if (!element) return;
    clearCssAnimation();
    // 先移除再强制回流，保证连续切换入场样式时关键帧会重新播放。
    void element.offsetWidth;
    element.classList.add(className);
    const onEnd = (event: AnimationEvent) => {
      if (event.target !== element) return;
      element.removeEventListener('animationend', onEnd);
      cssCleanupRef.current = null;
      element.classList.remove(className);
    };
    element.addEventListener('animationend', onEnd);
    cssCleanupRef.current = () => {
      element.removeEventListener('animationend', onEnd);
      element.classList.remove(className);
    };
  };

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const chart = echarts.init(element, undefined, { renderer: 'canvas' });
    chartRef.current = chart;

    const resize = () => {
      if (element.clientWidth > 0 && element.clientHeight > 0) {
        chart.resize();
      }
    };
    resize();

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => resize());
    observer?.observe(element);

    // 框选缩放遮罩：与参考稿一致，在绘图区内拖拽划出区间后放大。
    const overlay = document.createElement('div');
    overlay.className = 'chart-box-zoom-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    element.appendChild(overlay);
    let dragging = false;
    let dragged = false;
    let dragStartX = 0;
    let dragRect: GridRect | null = null;

    const finishDrag = () => {
      dragging = false;
      dragged = false;
      dragRect = null;
      overlay.style.display = 'none';
      document.removeEventListener('mousemove', onMouseMove, true);
      document.removeEventListener('mouseup', onMouseUp, true);
    };

    const onMouseMove = (event: MouseEvent) => {
      if (!dragging || !dragRect) return;
      const hostRect = element.getBoundingClientRect();
      const localX = clampNumber(
        event.clientX - hostRect.left,
        dragRect.x,
        dragRect.x + dragRect.width,
      );
      if (Math.abs(localX - dragStartX) > 5) dragged = true;
      if (!dragged) return;
      overlay.style.display = 'block';
      overlay.style.left = `${Math.min(dragStartX, localX)}px`;
      overlay.style.width = `${Math.max(1, Math.abs(localX - dragStartX))}px`;
      overlay.style.top = `${dragRect.y}px`;
      overlay.style.height = `${dragRect.height}px`;
    };

    const onMouseUp = (event: MouseEvent) => {
      if (!dragging) return;
      if (dragged && dragRect) {
        const hostRect = element.getBoundingClientRect();
        const localX = clampNumber(
          event.clientX - hostRect.left,
          dragRect.x,
          dragRect.x + dragRect.width,
        );
        const toPercent = (x: number) =>
          clampNumber(((x - dragRect!.x) / dragRect!.width) * 100, 0, 100);
        const start = toPercent(Math.min(dragStartX, localX));
        const end = toPercent(Math.max(dragStartX, localX));
        if (end - start > 2) {
          hideTooltip(chart);
          boxZoomRef.current?.({ start, end });
        }
      }
      finishDrag();
    };

    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0 || !boxZoomRef.current) return;
      const hostRect = element.getBoundingClientRect();
      const px = event.clientX - hostRect.left;
      const py = event.clientY - hostRect.top;
      const gridRect = findGridRectAt(chart, px, py);
      if (!gridRect) return;
      dragging = true;
      dragged = false;
      dragStartX = clampNumber(px, gridRect.x, gridRect.x + gridRect.width);
      dragRect = gridRect;
      overlay.style.display = 'none';
      // 用捕获阶段监听，避免被 ECharts 的光标拖拽 handler 截断。
      document.addEventListener('mousemove', onMouseMove, true);
      document.addEventListener('mouseup', onMouseUp, true);
    };
    element.addEventListener('mousedown', onMouseDown);

    // 滚轮调节：关闭时拦截事件，滚轮只滚动页面；实时模式收放窗口，历史模式交还 ECharts 缩放。
    const onWheel = (event: WheelEvent) => {
      const config = wheelRef.current;
      if (!config.adjust) {
        event.stopPropagation();
        return;
      }
      if (!config.onStep) return;
      event.preventDefault();
      event.stopPropagation();
      const step = clampNumber(config.step, 0.5, 0.95);
      config.onStep(event.deltaY > 0 ? 1 / step : step);
    };
    element.addEventListener('wheel', onWheel, {
      capture: true,
      passive: false,
    });

    const attached: Array<{
      name: string;
      handler: (params: unknown) => void;
    }> = [];
    for (const name of Object.keys(eventsRef.current ?? {})) {
      const handler = (params: unknown) => {
        eventsRef.current?.[name]?.(params);
      };
      chart.on(name, handler);
      attached.push({ name, handler });
    }

    return () => {
      clearPendingDrop();
      clearCssAnimation();
      finishDrag();
      element.removeEventListener('mousedown', onMouseDown);
      element.removeEventListener('wheel', onWheel, true);
      overlay.remove();
      observer?.disconnect();
      attached.forEach(({ name, handler }) => chart.off(name, handler));
      hideTooltip(chart);
      chart.dispose();
      chartRef.current = null;
      appliedRef.current = null;
    };
    // ECharts 实例只创建一次；option、事件与动画状态通过后续 effect/ref 更新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    clearPendingDrop();

    const previous = appliedRef.current;
    const first = previous === null;
    const structureChanged =
      !first && previous.structureKey !== replaceMergeKey;
    const enabledChanged = !first && previous.enabled !== animationEnabled;
    const styleChanged = !first && previous.style !== animationStyle;
    const replayKeyChanged = !first && previous.replayKey !== replayKey;
    const replace =
      first || structureChanged ? (replaceMerge ?? []) : [];

    appliedRef.current = {
      structureKey: replaceMergeKey,
      enabled: animationEnabled,
      style: animationStyle,
      replayKey,
    };

    const applyStatic = (nextOption: EChartsOption) => {
      if (replace.length > 0) hideTooltip(chart);
      chart.setOption(withMotion(nextOption, false, 0), {
        replaceMerge: replace,
      });
    };

    if (!animationEnabled) {
      if (
        previous?.enabled ||
        hasCssAnimation(containerRef.current)
      ) {
        clearCssAnimation();
        stopChartAnimation(chart);
      }
      applyStatic(option);
      return;
    }

    const shouldReplayEntry =
      first ||
      structureChanged ||
      enabledChanged ||
      styleChanged ||
      replayKeyChanged;

    if (shouldReplayEntry) {
      const hasLine = seriesHasType(option, 'line');
      const hasBar = seriesHasType(option, 'bar');

      if (animationStyle === 'draw') {
        clearCssAnimation();
        stopChartAnimation(chart);
        applyStatic(option);
        playCssAnimation(REVEAL_CLASS);
        return;
      }

      // 柱状视图（含 P95 折线）的落线回退为整图淡入，避免只动其中一类系列。
      if (animationStyle === 'fade' || !hasLine || hasBar) {
        clearCssAnimation();
        stopChartAnimation(chart);
        applyStatic(option);
        playCssAnimation(ENTER_CLASS);
        return;
      }

      // 落线：先瞬时渲染顶部平线，再以 900ms cubicOut 落回真实数值。
      clearCssAnimation();
      stopChartAnimation(chart);
      if (replace.length > 0) hideTooltip(chart);
      chart.setOption(raisedDropOption(option), {
        replaceMerge: replace,
      });

      dropTimerRef.current = window.setTimeout(() => {
        dropTimerRef.current = null;
        const current = chartRef.current;
        if (!current) return;
        current.setOption(
          withMotion(optionRef.current, true, DROP_ENTRY_DURATION_MS),
          { replaceMerge: [] },
        );
      }, DROP_ENTRY_DELAY_MS);
      return;
    }

    // 常规数据/样式更新：合并且不替换系列，只走 300ms 平滑过渡，不重播入场动画。
    chart.setOption(withMotion(option, true, UPDATE_DURATION_MS), {
      replaceMerge: replace,
    });
  }, [
    option,
    replaceMerge,
    replaceMergeKey,
    animationEnabled,
    animationStyle,
    replayKey,
  ]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={{ width: '100%', height: typeof height === 'number' ? `${height}px` : height, position: 'relative' }}
    />
  );
}
