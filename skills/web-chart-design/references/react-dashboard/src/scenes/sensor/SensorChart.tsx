import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { EChart } from '../../components/EChart';
import type {
  ChartAnimationStyle,
  ChartDisplaySettings,
} from '../../lib/chartMotion';
import { CHART_FONT, CHART_FONT_FAMILY } from '../../lib/typography';
import { clamp,
  formatAxisTime,
  formatDecimal,
  formatShortDateTime,
  sameLocalDay,
  type TimeRange,
  type ZoomState,
} from '../../lib/time';
import {
  PROBES,
  SENSOR_SPLIT_ROW_GAP,
  SENSOR_SPLIT_TOP,
  TEMP_MAX,
  TEMP_MIN,
  sensorSplitRowHeight,
  type ProbeId,
  type SensorBucket,
  type SensorEvent,
  type SensorSample,
} from './sensorModel';

type ChartMode = 'live' | 'history';
type ViewMode = 'combined' | 'split';

interface SensorTooltipData {
  value: [number, number | null];
  mean?: number | null;
  min?: number | null;
  max?: number | null;
  count?: number;
  partial?: boolean;
}

interface SensorChartProps {
  mode: ChartMode;
  viewMode: ViewMode;
  samples: SensorSample[];
  buckets: SensorBucket[];
  events: SensorEvent[];
  visibleProbes: ProbeId[];
  xRange: TimeRange;
  bucketSec: number;
  zoom: ZoomState;
  onZoom: (zoom: ZoomState) => void;
  height: number;
  columns: 1 | 2;
  display: ChartDisplaySettings;
  animationEnabled: boolean;
  animationStyle: ChartAnimationStyle;
  replayKey?: string;
  onWheelStep?: (factor: number) => void;
}

const THRESHOLD_COLOR = '#f59e0b';
const GRID_LINE = '#f1f5f9';
const AXIS_TEXT = '#64748b';
const SENSOR_REPLACE_MERGE = ['series', 'xAxis', 'yAxis', 'grid', 'dataZoom'];

function areaGradient(color: string) {
  return {
    type: 'linear' as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: `${color}38` },
      { offset: 1, color: `${color}05` },
    ],
  };
}

function dataForProbe(
  probeId: ProbeId,
  mode: ChartMode,
  samples: SensorSample[],
  buckets: SensorBucket[],
): SensorTooltipData[] {
  if (mode === 'live') {
    return samples
      .filter((sample) => sample.probeId === probeId)
      .map((sample) => ({ value: [sample.t, sample.value] }));
  }
  return buckets
    .filter((bucket) => bucket.probeId === probeId)
    .map((bucket) => ({
      value: [bucket.t, bucket.mean],
      mean: bucket.mean,
      min: bucket.min,
      max: bucket.max,
      count: bucket.count,
      partial: bucket.partial,
    }));
}

function buildMarkArea(
  events: SensorEvent[],
  spanSec: number,
  showLabels: boolean,
) {
  const threshold: Array<Record<string, unknown>> = [
    {
      yAxis: TEMP_MIN,
      itemStyle: { color: 'rgba(16,185,129,0.07)' },
      silent: true,
    },
    {
      yAxis: TEMP_MAX,
    },
  ];

  const areas: Array<Array<Record<string, unknown>>> = [threshold];
  for (const event of events) {
    const widthRatio = spanSec > 0 ? (event.end - event.start) / 1000 / spanSec : 0;
    areas.push([
      {
        xAxis: event.start,
        itemStyle: {
          color:
            event.type === 'door'
              ? 'rgba(245,158,11,0.10)'
              : 'rgba(100,116,139,0.10)',
        },
      },
      {
        xAxis: event.end,
        label: {
          show: showLabels && widthRatio > 0.045,
          position: 'insideTop',
          formatter: event.type === 'door' ? '开门' : '离线',
          color: event.type === 'door' ? '#b45309' : '#475569',
          fontSize: CHART_FONT.annotation,
        },
      },
    ]);
  }

  return {
    silent: true,
    data: areas,
  };
}

function buildMarkLine() {
  return {
    silent: true,
    symbol: 'none',
    lineStyle: { color: THRESHOLD_COLOR, type: 'dashed', width: 1 },
    data: [
      {
        yAxis: TEMP_MAX,
        label: {
          formatter: `${TEMP_MAX}°C`,
          position: 'insideEndTop',
          color: '#b45309',
          fontSize: CHART_FONT.annotation,
        },
      },
      {
        yAxis: TEMP_MIN,
        label: {
          formatter: `${TEMP_MIN}°C`,
          position: 'insideEndBottom',
          color: '#b45309',
          fontSize: CHART_FONT.annotation,
        },
      },
    ],
  };
}

function buildTooltip(
  mode: ChartMode,
  crossDay: boolean,
): EChartsOption['tooltip'] {
  return {
    trigger: 'axis',
    confine: true,
    axisPointer: {
      type: 'cross',
      label: { backgroundColor: '#334155', fontSize: CHART_FONT.tooltip },
      lineStyle: { color: '#cbd5e1', type: 'dashed' },
    },
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    padding: [10, 12],
    textStyle: {
      color: '#334155',
      fontSize: CHART_FONT.tooltip,
      fontFamily: CHART_FONT_FAMILY,
    },
    extraCssText:
      'box-shadow: 0 8px 24px rgba(15,23,42,.12); border-radius: 10px; line-height: 1.5; font-variant-numeric: tabular-nums;',
    formatter: (raw: unknown) => {
      const items = (Array.isArray(raw) ? raw : [raw]) as Array<{
        axisValue?: number | string;
        seriesName?: string;
        color?: string;
        value?: [number, number | null];
        data?: SensorTooltipData;
      }>;
      if (items.length === 0) return '';
      const first = items[0];
      const ts =
        typeof first.axisValue === 'number'
          ? first.axisValue
          : first.value?.[0];
      if (typeof ts !== 'number') return '';

      const header = mode === 'history' && !crossDay
        ? formatShortDateTime(ts, false)
        : formatShortDateTime(ts, mode === 'live');

      const rows = items.map((item) => {
        const value = item.value?.[1] ?? null;
        const color =
          typeof item.color === 'string' && item.color.startsWith('#')
            ? item.color
            : '#0d9488';
        const valueText =
          value === null ? '缺失' : `${formatDecimal(value, 1)} °C`;
        const data = item.data;
        const detail =
          mode === 'history' && data?.count
            ? `<div style="margin-top:2px;color:#64748b;font-size:${CHART_FONT.tooltip}px">${formatDecimal(
                data.min ?? 0,
                1,
              )} ~ ${formatDecimal(data.max ?? 0, 1)} °C · ${data.count} 个样本${
                data.partial ? ' · 区间末桶' : ''
              }</div>`
            : '';
        return `<div style="margin-top:6px"><div style="display:flex;align-items:center;justify-content:space-between;gap:16px"><span style="display:flex;align-items:center;gap:6px"><span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:${color}"></span><span style="color:#475569">${
          item.seriesName ?? ''
        }</span></span><span style="font-weight:600;font-variant-numeric:tabular-nums">${valueText}</span></div>${detail}</div>`;
      });

      return `<div style="font-size:${CHART_FONT.tooltipHeading}px;font-weight:600;color:#0f172a">${header}</div>${rows.join('')}`;
    },
  };
}

export function SensorChart({
  mode,
  viewMode,
  samples,
  buckets,
  events,
  visibleProbes,
  xRange,
  bucketSec,
  zoom,
  onZoom,
  height,
  columns,
  display,
  animationEnabled,
  animationStyle,
  replayKey,
  onWheelStep,
}: SensorChartProps) {
  // 只有系列或 grid 数量变化时才重建组件；实时数据更新走 merge，不重播入场动画。
  const structureKey = `${viewMode}|${visibleProbes.join(',')}`;

  const option = useMemo<EChartsOption>(() => {
    const spanSec = (xRange.end - xRange.start) / 1000;
    const crossDay = !sameLocalDay(xRange.start, xRange.end);
    const labelFormatter = (value: number) =>
      formatAxisTime(value, spanSec, bucketSec, crossDay);
    const visible = PROBES.filter((probe) => visibleProbes.includes(probe.id));
    const split = viewMode === 'split' && visible.length > 0;
    const axisIndices = split ? visible.map((_, index) => index) : [0];
    const right = crossDay ? 64 : 36;
    const showEventLabels = spanSec <= 12 * 60 * 60;

    const series = visible.map((probe, index) => {
      const axisIndex = split ? index : 0;
      return {
        name: probe.name,
        type: 'line' as const,
        xAxisIndex: axisIndex,
        yAxisIndex: axisIndex,
        data: dataForProbe(probe.id, mode, samples, buckets),
        symbol: 'circle',
        symbolSize: split ? 4 : 6,
        showSymbol: display.showSymbol,
        connectNulls: false,
        smooth: display.smooth,
        lineStyle: { width: display.lineWidth, color: probe.color },
        itemStyle: { color: probe.color },
        areaStyle: { color: areaGradient(probe.color) },
        emphasis: { focus: 'series' as const },
        markArea:
          split || index === 0
            ? buildMarkArea(events, spanSec, showEventLabels)
            : undefined,
        markLine:
          split || index === 0 ? buildMarkLine() : undefined,
      };
    });

    const colWidth = '45%';
    const rowHeight = sensorSplitRowHeight(columns);
    const grid = split
      ? visible.map((_, index) => {
          const row = Math.floor(index / columns);
          const col = index % columns;
          const alone =
            columns === 2 && index === visible.length - 1 && visible.length % 2 === 1;
          return {
            left:
              columns === 2
                ? alone
                  ? '4%'
                  : col === 0
                    ? '4%'
                    : '51%'
                : 60,
            ...(columns === 2
              ? { width: alone ? '92%' : colWidth }
              : { right }),
            top: SENSOR_SPLIT_TOP + row * (rowHeight + SENSOR_SPLIT_ROW_GAP),
            height: rowHeight - (display.splitShowX ? 30 : 10),
          };
        })
      : [{ left: 60, right, top: 40, bottom: 66 }];

    const xAxis = split
      ? visible.map((_, index) => {
          const showAxis = display.splitShowX;
          return {
            type: 'time' as const,
            gridIndex: index,
            min: xRange.start,
            max: xRange.end,
            axisLine: {
              show: showAxis,
              lineStyle: { color: '#e2e8f0' },
            },
            axisTick: { show: showAxis },
            axisLabel: {
              show: showAxis,
              fontSize: CHART_FONT.axis,
              color: AXIS_TEXT,
              hideOverlap: true,
              rotate: crossDay ? 30 : 0,
              formatter: labelFormatter,
            },
            splitLine: { show: true, lineStyle: { color: GRID_LINE } },
          };
        })
      : [
          {
            type: 'time' as const,
            min: xRange.start,
            max: xRange.end,
            axisLine: { lineStyle: { color: '#e2e8f0' } },
            axisTick: { show: true },
            axisLabel: {
              fontSize: CHART_FONT.axis,
              color: AXIS_TEXT,
              hideOverlap: true,
              rotate: crossDay ? 30 : 0,
              formatter: labelFormatter,
            },
            splitLine: { show: true, lineStyle: { color: GRID_LINE } },
          },
        ];

    const yAxis = split
      ? visible.map((probe, index) => ({
          type: 'value' as const,
          gridIndex: index,
          axisLine: {
            show: true,
            lineStyle: { color: probe.color },
          },
          axisLabel: {
            fontSize: CHART_FONT.axis,
            color: probe.textColor,
            hideOverlap: true,
          },
          splitLine: { lineStyle: { color: GRID_LINE } },
          min: 0,
          max: 12,
        }))
      : [
          {
            type: 'value' as const,
            name: '温度 (°C)',
            nameTextStyle: { fontSize: CHART_FONT.axisName, color: AXIS_TEXT },
            axisLabel: { fontSize: CHART_FONT.axis, color: AXIS_TEXT },
            splitLine: { lineStyle: { color: GRID_LINE } },
            min: 0,
            max: 12,
          },
        ];

    return {
      color: PROBES.map((probe) => probe.color),
      textStyle: { fontFamily: CHART_FONT_FAMILY },
      grid,
      xAxis,
      yAxis,
      series,
      tooltip: buildTooltip(mode, crossDay),
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: axisIndices,
          start: zoom.start,
          end: zoom.end,
          filterMode: 'none',
          moveOnMouseMove: false,
          moveOnMouseWheel: false,
          zoomOnMouseWheel: display.wheelAdjust,
        },
        {
          type: 'slider',
          xAxisIndex: axisIndices,
          start: zoom.start,
          end: zoom.end,
          height: 22,
          bottom: 4,
          showDetail: false,
          borderColor: 'transparent',
          backgroundColor: '#f8fafc',
          fillerColor: 'rgba(99,102,241,0.15)',
          handleStyle: { color: '#6366f1', borderColor: '#ffffff' },
          moveHandleStyle: { color: '#6366f1' },
          brushSelect: false,
          textStyle: { color: AXIS_TEXT, fontSize: CHART_FONT.axis },
          filterMode: 'none',
        },
      ],
    } as EChartsOption;
  }, [
    mode,
    viewMode,
    samples,
    buckets,
    events,
    visibleProbes,
    xRange,
    bucketSec,
    zoom,
    columns,
    display,
  ]);

  const handleZoom = (raw: unknown) => {
    const event = raw as {
      start?: number;
      end?: number;
      batch?: Array<{ start?: number; end?: number }>;
    };
    const batch = event.batch?.[0];
    const start = event.start ?? batch?.start;
    const end = event.end ?? batch?.end;
    if (typeof start !== 'number' || typeof end !== 'number') return;
    if (Math.abs(start - zoom.start) < 0.15 && Math.abs(end - zoom.end) < 0.15) {
      return;
    }
    onZoom({
      start: clamp(start, 0, 100),
      end: clamp(end, 0, 100),
    });
  };

  const names = PROBES.filter((probe) => visibleProbes.includes(probe.id))
    .map((probe) => probe.name)
    .join('、');

  return (
    <EChart
      option={option}
      height={height}
      replaceMerge={SENSOR_REPLACE_MERGE}
      replaceMergeKey={structureKey}
      events={{ datazoom: handleZoom }}
      animationEnabled={animationEnabled}
      animationStyle={animationStyle}
      replayKey={replayKey}
      onBoxZoom={onZoom}
      wheelAdjust={display.wheelAdjust}
      wheelStep={display.wheelStep}
      onWheelStep={onWheelStep}
      ariaLabel={`冷链温度趋势图，显示 ${names || '无系列'}，安全区间 ${TEMP_MIN} 到 ${TEMP_MAX} 摄氏度`}
    />
  );
}
