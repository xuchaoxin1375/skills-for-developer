import { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { EChart } from '../../components/EChart';
import type {
  ChartAnimationStyle,
  ChartDisplaySettings,
} from '../../lib/chartMotion';
import { useMediaQuery } from '../../lib/useElementWidth';
import { CHART_FONT, CHART_FONT_FAMILY } from '../../lib/typography';
import {
  clamp,
  formatAxisCount,
  formatAxisTime,
  formatInt,
  formatLatency,
  formatPercent,
  formatShortDateTime,
  formatTime,
  sameLocalDay,
  type ZoomState,
} from '../../lib/time';
import {
  P95_TARGET_MS,
  SPLIT_ROW_GAP,
  STATUS_CLASSES,
  STATUS_COLORS,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
  splitRowHeight,
  type LogBucket,
  type StatusClass,
  type StatusCounts,
} from './requestLogModel';

export type RequestLogViewMode = 'split' | 'combined' | 'bar';

interface RequestLogChartProps {
  buckets: LogBucket[];
  bucketSec: number;
  visibleStatuses: StatusClass[];
  showP95: boolean;
  viewMode: RequestLogViewMode;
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

const GRID_LINE = '#f1f5f9';
const P95_COLOR = '#6366f1';
const P95_TEXT = '#4338ca';
const AXIS_TEXT = '#64748b';
const LOG_REPLACE_MERGE = ['series', 'xAxis', 'yAxis', 'grid', 'title'];

function areaGradient(color: string) {
  return {
    type: 'linear' as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: `${color}40` },
      { offset: 1, color: `${color}05` },
    ],
  };
}

function bucketTimeText(bucket: LogBucket): string {
  const start = bucket.coveredStart;
  if (sameLocalDay(start, bucket.end)) {
    return `${formatTime(start, true)} – ${formatTime(bucket.end, true)}`;
  }
  return `${formatShortDateTime(start)} – ${formatShortDateTime(bucket.end)}`;
}

function statusRows(counts: StatusCounts): string {
  return STATUS_CLASSES.map((status) => {
    return `<span style="display:inline-flex;align-items:center;gap:5px;margin-right:10px"><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${
      STATUS_COLORS[status]
    }"></span><span style="color:#64748b">${status}</span><span style="font-weight:600;font-variant-numeric:tabular-nums;color:#334155">${formatInt(
      counts[status],
    )}</span></span>`;
  }).join('');
}

function buildTooltip(
  bucketSec: number,
  buckets: LogBucket[],
): EChartsOption['tooltip'] {
  return {
    trigger: 'axis',
    confine: true,
    axisPointer: {
      type: 'shadow',
      label: { backgroundColor: '#334155', fontSize: CHART_FONT.tooltip },
      shadowStyle: { color: 'rgba(148,163,184,0.10)' },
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
        dataIndex?: number;
      }>;
      const index = items[0]?.dataIndex;
      if (typeof index !== 'number') return '';
      const bucket = buckets[index];
      if (!bucket) return '';

      const successRate =
        bucket.total > 0 ? bucket.counts['2xx'] / bucket.total : 0;
      const edgeLabel = bucket.edge
        ? `<span style="margin-left:6px;border-radius:9999px;background:#e0e7ff;color:#4338ca;padding:1px 6px;font-size:${CHART_FONT.badge}px">${
            bucket.edge === 'start'
              ? '区间首桶'
              : bucket.edge === 'end'
                ? '区间末桶'
                : '区间首末桶'
          } · ${Math.round(bucket.elapsedSec)}s</span>`
        : '';
      const partial = bucket.partial
        ? edgeLabel ||
          `<span style="margin-left:6px;border-radius:9999px;background:#fef3c7;color:#b45309;padding:1px 6px;font-size:${CHART_FONT.badge}px">收集中 ${Math.round(
            bucket.elapsedSec,
          )}/${bucketSec}s</span>`
        : '';
      const latency =
        bucket.p95 === null
          ? '暂无延迟样本'
          : `P50 ${formatLatency(bucket.p50 ?? 0)} · P95 <b>${formatLatency(
              bucket.p95,
            )}</b> · P99 ${formatLatency(bucket.p99 ?? 0)}`;

      return `<div style="font-size:${CHART_FONT.tooltipHeading}px;font-weight:600;color:#0f172a">${bucketTimeText(
        bucket,
      )}${partial}</div>
        <div style="margin-top:4px;color:#64748b">总请求 <b style="color:#0f172a">${formatInt(
          bucket.total,
        )}</b> · 2xx 占比 ${formatPercent(successRate, 1)}</div>
        <div style="margin-top:6px">${statusRows(bucket.counts)}</div>
        <div style="margin-top:6px;border-top:1px solid #e2e8f0;padding-top:6px;color:#64748b">${latency}</div>`;
    },
  } as EChartsOption['tooltip'];
}

export function RequestLogChart({
  buckets,
  bucketSec,
  visibleStatuses,
  showP95,
  viewMode,
  zoom,
  onZoom,
  height,
  columns,
  display,
  animationEnabled,
  animationStyle,
  replayKey,
  onWheelStep,
}: RequestLogChartProps) {
  const narrow = useMediaQuery('(max-width: 640px)');
  const splitMode = viewMode === 'split';
  const combinedMode = viewMode === 'combined';
  // 只有系列/grid 数量变化时才重建组件；实时数据更新走 merge，不重播入场动画。
  const structureKey = `${viewMode}|${visibleStatuses.join(',')}|${showP95}|${columns}`;

  const option = useMemo<EChartsOption>(() => {
    const visible = STATUS_CLASSES.filter((status) =>
      visibleStatuses.includes(status),
    );
    const categories = buckets.map((bucket) => String(bucket.t));
    const spanSec =
      buckets.length > 0
        ? (buckets[buckets.length - 1].end - buckets[0].t) / 1000
        : 0;
    const crossDay =
      buckets.length > 0 &&
      !sameLocalDay(buckets[0].t, buckets[buckets.length - 1].end);

    if (splitMode) {
      const itemCount = visible.length + (showP95 ? 1 : 0);
      const xAxisIndices = Array.from({ length: itemCount }, (_, index) => index);
      const rowHeight = splitRowHeight(columns);
      const grid = Array.from({ length: itemCount }, (_, index) => {
        const row = Math.floor(index / columns);
        const col = index % columns;
        const alone =
          columns === 2 && index === itemCount - 1 && itemCount % 2 === 1;
        return {
          left:
            columns === 2
              ? alone
                ? '4%'
                : col === 0
                  ? '4%'
                  : '51%'
              : narrow
                ? 50
                : 56,
          ...(columns === 2
            ? { width: alone ? '92%' : '45%' }
            : { right: narrow ? 22 : 28 }),
          top: 10 + row * (rowHeight + SPLIT_ROW_GAP),
          height: rowHeight - (display.splitShowX ? 30 : 10),
        };
      });
      const xAxis: Array<Record<string, unknown>> = visible.map(
        (_status, index) => ({
          type: 'category',
          gridIndex: index,
          data: categories,
          boundaryGap: false,
          axisLine: { lineStyle: { color: '#e2e8f0' } },
          axisTick: { show: false },
          axisLabel: display.splitShowX
            ? {
                show: true,
                fontSize: CHART_FONT.axis,
                color: AXIS_TEXT,
                hideOverlap: true,
                rotate: crossDay ? 30 : 0,
                formatter: (_value: string, bucketIndex: number) => {
                  const bucket = buckets[bucketIndex];
                  if (!bucket) return '';
                  return formatAxisTime(
                    bucket.t,
                    spanSec,
                    bucketSec,
                    crossDay,
                  );
                },
              }
            : { show: false },
          splitLine: { show: false },
          axisPointer: { show: true, label: { show: false } },
        }),
      );
      const yAxis: Array<Record<string, unknown>> = visible.map(
        (status, index) => ({
          type: 'value',
          gridIndex: index,
          axisLine: {
            show: true,
            lineStyle: { color: STATUS_COLORS[status] },
          },
          axisTick: { show: false },
          axisLabel: {
            color: STATUS_TEXT_COLORS[status],
            fontSize: CHART_FONT.axis,
            formatter: (value: number) => formatAxisCount(value),
          },
          splitNumber: 3,
          splitLine: { lineStyle: { color: GRID_LINE } },
          scale: true,
        }),
      );
      const series: Array<Record<string, unknown>> = visible.map(
        (status, index) => ({
          name: STATUS_LABELS[status],
          type: 'line' as const,
          xAxisIndex: index,
          yAxisIndex: index,
          data: buckets.map((bucket) => bucket.counts[status]),
          symbol: 'circle',
          symbolSize: 4,
          showSymbol: display.showSymbol,
          connectNulls: false,
          smooth: display.smooth,
          lineStyle: {
            width: display.lineWidth,
            color: STATUS_COLORS[status],
          },
          itemStyle: { color: STATUS_COLORS[status] },
          areaStyle: { color: areaGradient(STATUS_COLORS[status]) },
          emphasis: { focus: 'series' as const },
        }),
      );

      if (showP95) {
        const p95Index = visible.length;
        xAxis.push({
          type: 'category',
          gridIndex: p95Index,
          data: categories,
          boundaryGap: false,
          axisLine: { lineStyle: { color: '#e2e8f0' } },
          axisTick: { show: false },
          axisLabel: display.splitShowX
            ? {
                show: true,
                fontSize: CHART_FONT.axis,
                color: AXIS_TEXT,
                hideOverlap: true,
                rotate: crossDay ? 30 : 0,
                formatter: (_value: string, bucketIndex: number) => {
                  const bucket = buckets[bucketIndex];
                  if (!bucket) return '';
                  return formatAxisTime(
                    bucket.t,
                    spanSec,
                    bucketSec,
                    crossDay,
                  );
                },
              }
            : { show: false },
          splitLine: { show: false },
          axisPointer: { show: true, label: { show: false } },
        });
        yAxis.push({
          type: 'value',
          gridIndex: p95Index,
          axisLine: { show: true, lineStyle: { color: P95_COLOR } },
          axisTick: { show: false },
          axisLabel: {
            color: AXIS_TEXT,
            fontSize: CHART_FONT.axis,
            formatter: (value: number) => formatLatency(value),
          },
          splitNumber: 3,
          splitLine: { lineStyle: { color: GRID_LINE } },
          scale: true,
        });
        series.push({
          name: 'P95 延迟',
          type: 'line' as const,
          xAxisIndex: p95Index,
          yAxisIndex: p95Index,
          data: buckets.map((bucket) => bucket.p95),
          symbol: 'circle',
          symbolSize: 4,
          showSymbol: display.showSymbol,
          connectNulls: false,
          smooth: display.smooth,
          lineStyle: { width: display.lineWidth, color: P95_COLOR },
          itemStyle: { color: P95_COLOR },
          areaStyle: { color: areaGradient(P95_COLOR) },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#a5b4fc', type: 'dashed', width: 1 },
            label: {
              formatter: `目标 ${formatLatency(P95_TARGET_MS)}`,
              position: 'insideEndTop',
              color: P95_TEXT,
              fontSize: CHART_FONT.annotation,
            },
            data: [{ yAxis: P95_TARGET_MS }],
          },
        });
      }

      return {
        color: STATUS_CLASSES.map((status) => STATUS_COLORS[status]),
        textStyle: { fontFamily: CHART_FONT_FAMILY },
        grid,
        xAxis,
        yAxis,
        series,
        tooltip: buildTooltip(bucketSec, buckets),
        axisPointer: {
          link: [{ xAxisIndex: xAxisIndices }],
          label: { backgroundColor: '#334155', fontSize: CHART_FONT.tooltip },
        },
        dataZoom: [
          {
            type: 'inside',
            xAxisIndex: xAxisIndices,
            start: zoom.start,
            end: zoom.end,
            filterMode: 'none',
            moveOnMouseMove: false,
            moveOnMouseWheel: false,
            zoomOnMouseWheel: display.wheelAdjust,
          },
          {
            type: 'slider',
            xAxisIndex: xAxisIndices,
            start: zoom.start,
            end: zoom.end,
            left: '4%',
            right: '4%',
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
    }

    const lineMode = combinedMode;
    const axisGap = narrow ? 52 : 58;
    const axisFont = CHART_FONT.axis;
    const leftCount = lineMode ? Math.min(2, visible.length) : 1;
    const rightCount = lineMode ? Math.max(0, visible.length - 2) : 0;
    const gridLeft = lineMode
      ? leftCount * axisGap + (narrow ? 8 : 12)
      : 56;
    const gridRight = lineMode
      ? rightCount * axisGap + (narrow ? 8 : 14)
      : crossDay
        ? 48
        : 26;

    const series: Array<Record<string, unknown>> = [];
    const yAxis: Array<Record<string, unknown>> = lineMode
      ? visible.map((status, index) => {
          const position = index % 2 === 0 ? 'left' : 'right';
          const offset = Math.floor(index / 2) * axisGap;
          return {
            type: 'value',
            gridIndex: 0,
            position,
            offset,
            name: status,
            nameGap: 6,
            nameTextStyle: {
              color: STATUS_TEXT_COLORS[status],
              fontSize: axisFont,
              fontWeight: 600,
            },
            axisLine: {
              show: true,
              lineStyle: { color: STATUS_COLORS[status] },
            },
            axisTick: { show: false },
            axisLabel: {
              color: STATUS_TEXT_COLORS[status],
              fontSize: axisFont,
              formatter: (value: number) => formatAxisCount(value),
            },
            splitNumber: 3,
            splitLine:
              index === 0
                ? { lineStyle: { color: GRID_LINE } }
                : { show: false },
            scale: true,
          };
        })
      : [
          {
            type: 'value',
            gridIndex: 0,
            name: '请求数',
            nameTextStyle: { fontSize: CHART_FONT.axisName, color: AXIS_TEXT },
            axisLabel: {
              fontSize: CHART_FONT.axis,
              color: AXIS_TEXT,
              formatter: (value: number) => formatAxisCount(value),
            },
            splitLine: { lineStyle: { color: GRID_LINE } },
            min: 0,
          },
        ];

    if (lineMode) {
      visible.forEach((status, index) => {
        series.push({
          name: STATUS_LABELS[status],
          type: 'line' as const,
          xAxisIndex: 0,
          yAxisIndex: index,
          data: buckets.map((bucket) => bucket.counts[status]),
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: display.showSymbol,
          connectNulls: false,
          smooth: display.smooth,
          lineStyle: {
            width: display.lineWidth,
            color: STATUS_COLORS[status],
          },
          itemStyle: { color: STATUS_COLORS[status] },
          emphasis: { focus: 'series' as const },
        });
      });
    } else {
      for (const status of visible) {
        series.push({
          name: STATUS_LABELS[status],
          type: 'bar' as const,
          stack: 'status',
          xAxisIndex: 0,
          yAxisIndex: 0,
          barMaxWidth: 26,
          barCategoryGap: '24%',
          data: buckets.map((bucket) => ({
            value: bucket.counts[status],
            itemStyle: bucket.partial ? { opacity: 0.45 } : undefined,
          })),
          itemStyle: { color: STATUS_COLORS[status] },
          emphasis: { focus: 'series' as const },
        });
      }
    }

    if (showP95) {
      const p95AxisIndex = yAxis.length;
      yAxis.push({
        type: 'value',
        gridIndex: 1,
        name: 'P95',
        nameTextStyle: { fontSize: CHART_FONT.axisName, color: AXIS_TEXT },
        axisLabel: {
          fontSize: CHART_FONT.axis,
          color: AXIS_TEXT,
          formatter: (value: number) => formatLatency(value),
        },
        splitNumber: 3,
        splitLine: { lineStyle: { color: GRID_LINE } },
        scale: true,
      });
      series.push({
        name: 'P95 延迟',
        type: 'line' as const,
        xAxisIndex: 1,
        yAxisIndex: p95AxisIndex,
        data: buckets.map((bucket) => bucket.p95),
        symbol: 'circle',
        symbolSize: 4,
        showSymbol: display.showSymbol,
        connectNulls: false,
        smooth: display.smooth,
        lineStyle: { width: display.lineWidth, color: P95_COLOR },
        itemStyle: { color: P95_COLOR },
        areaStyle: { color: areaGradient(P95_COLOR) },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#a5b4fc', type: 'dashed', width: 1 },
          label: {
            formatter: `目标 ${formatLatency(P95_TARGET_MS)}`,
            position: 'insideEndTop',
            color: P95_TEXT,
            fontSize: CHART_FONT.annotation,
          },
          data: [{ yAxis: P95_TARGET_MS }],
        },
      });
    }

    const formatBucketAxis = (_value: string, index: number) => {
      const bucket = buckets[index];
      if (!bucket) return '';
      return formatAxisTime(bucket.t, spanSec, bucketSec, crossDay);
    };

    const topAxisLabel = {
      show: true,
      fontSize: CHART_FONT.axis,
      color: AXIS_TEXT,
      hideOverlap: true,
      rotate: crossDay ? 30 : 0,
      formatter: formatBucketAxis,
    };

    const grids: Array<Record<string, unknown>> = [
      {
        left: gridLeft,
        right: gridRight,
        top: 28,
        height: showP95 ? 184 : Math.max(160, height - 80),
      },
    ];
    const xAxes: Array<Record<string, unknown>> = [
      {
        type: 'category',
        gridIndex: 0,
        data: categories,
        boundaryGap: !lineMode,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: showP95 ? { show: false } : topAxisLabel,
        splitLine: { show: false },
        axisPointer: { show: true, label: { show: false } },
      },
    ];

    if (showP95) {
      grids.push({ left: 56, right: 36, top: 250, height: 68 });
      xAxes.push({
        type: 'category',
        gridIndex: 1,
        data: categories,
        boundaryGap: !lineMode,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: topAxisLabel,
        splitLine: { show: false },
      });
    }

    const xAxisIndex = showP95 ? [0, 1] : [0];

    return {
      color: STATUS_CLASSES.map((status) => STATUS_COLORS[status]),
      textStyle: { fontFamily: CHART_FONT_FAMILY },
      grid: grids,
      xAxis: xAxes,
      yAxis,
      series,
      tooltip: buildTooltip(bucketSec, buckets),
      axisPointer: {
        link: [{ xAxisIndex: 'all' }],
        label: { backgroundColor: '#334155', fontSize: CHART_FONT.tooltip },
      },
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex,
          start: zoom.start,
          end: zoom.end,
          filterMode: 'none',
          moveOnMouseMove: false,
          moveOnMouseWheel: false,
          zoomOnMouseWheel: display.wheelAdjust,
        },
        {
          type: 'slider',
          xAxisIndex,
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
    buckets,
    bucketSec,
    visibleStatuses,
    showP95,
    splitMode,
    combinedMode,
    narrow,
    columns,
    display,
    zoom,
    height,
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

  return (
    <EChart
      key={`${viewMode}-${visibleStatuses.join('')}-${showP95 ? 'p' : 'x'}-${
        narrow ? 'n' : 'w'
      }`}
      option={option}
      height={height}
      replaceMerge={LOG_REPLACE_MERGE}
      replaceMergeKey={structureKey}
      events={{ datazoom: handleZoom }}
      animationEnabled={animationEnabled}
      animationStyle={animationStyle}
      replayKey={replayKey}
      onBoxZoom={onZoom}
      wheelAdjust={display.wheelAdjust}
      wheelStep={display.wheelStep}
      onWheelStep={onWheelStep}
      ariaLabel={`请求状态${
        splitMode ? '分图' : combinedMode ? '多轴曲线' : '堆叠柱'
      }与 P95 延迟图，共 ${buckets.length} 个聚合桶，每桶 ${bucketSec} 秒`}
    />
  );
}
