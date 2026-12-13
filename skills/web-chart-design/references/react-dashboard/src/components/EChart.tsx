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
  events?: Record<string, (params: unknown) => void>;
  ariaLabel: string;
}

/**
 * ECharts 薄封装：
 * - 只 init 一次；option 变化走 setOption，不重建实例
 * - ResizeObserver 处理页签、窗口和折叠变化
 * - 卸载时清理事件与实例，避免 StrictMode 下重复实例
 */
export function EChart({
  option,
  height,
  className,
  replaceMerge,
  events,
  ariaLabel,
}: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const eventsRef = useRef(events);
  const optionRef = useRef(option);
  const replaceMergeRef = useRef(replaceMerge);

  useEffect(() => {
    eventsRef.current = events;
    optionRef.current = option;
    replaceMergeRef.current = replaceMerge;
  }, [events, option, replaceMerge]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const chart = echarts.init(element, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    chart.setOption(optionRef.current, {
      replaceMerge: replaceMergeRef.current ?? [],
    });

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
      observer?.disconnect();
      attached.forEach(({ name, handler }) => chart.off(name, handler));
      chart.dispose();
      chartRef.current = null;
    };
    // ECharts 实例只创建一次；option/事件通过 ref 更新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.setOption(option, { replaceMerge: replaceMerge ?? [] });
  }, [option, replaceMerge]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={{ width: '100%', height: typeof height === 'number' ? `${height}px` : height }}
    />
  );
}
