import { useState, type ReactNode } from 'react';
import { ActionButton } from '../../components/ActionButton';
import { BucketControl } from '../../components/BucketControl';
import { ChartDisplayControls } from '../../components/ChartDisplayControls';
import { DashboardPanel } from '../../components/DashboardPanel';
import { EmptyState } from '../../components/EmptyState';
import { KpiStrip } from '../../components/KpiCard';
import { PauseHint } from '../../components/PauseHint';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SeriesLegend } from '../../components/SeriesLegend';
import { StatusPill } from '../../components/StatusPill';
import {
  TimeRangeControl,
  type RangePreset,
} from '../../components/TimeRangeControl';
import { UsageNotes } from '../../components/UsageNotes';
import { isChartMotionActive } from '../../lib/chartMotion';
import { useElementWidth, useMediaQuery } from '../../lib/useElementWidth';
import { useChartDisplaySettings } from '../../lib/useChartDisplaySettings';
import {
  SECOND,
  countPoints,
  formatCompact,
  formatDateTime,
  formatDecimal,
  formatDuration,
  formatInt,
  formatLatency,
  formatPercent,
} from '../../lib/time';
import { cn } from '../../lib/cn';
import { LogStreamTable } from './LogStreamTable';
import { RequestLogChart } from './RequestLogChart';
import { RequestLogDemoControls } from './RequestLogDemoControls';
import {
  LOG_BUCKET_PRESETS_SEC,
  LOG_RETENTION_SEC,
  LOG_WINDOW_PRESETS_SEC,
  MAX_LOG_BUCKETS,
  P95_TARGET_MS,
  STATUS_CLASSES,
  STATUS_COLORS,
  STATUS_LABELS,
  isValidLogCombination,
  requestLogSplitHeight,
  type StatusClass,
} from './requestLogModel';
import {
  useRequestLogScene,
  type RequestLogMode,
} from './useRequestLogScene';

const LIVE_WINDOW_MIN_SEC = 10;
const LIVE_WINDOW_MAX_SEC = 6 * 60 * 60;

const RANGE_PRESETS: RangePreset[] = Array.from(
  new Set([
    ...LOG_WINDOW_PRESETS_SEC,
    3 * 60 * 60,
  ]),
)
  .sort((a, b) => a - b)
  .map((sec) => ({
    sec,
    label:
      sec < 60 || (sec < 3600 && sec % 60 !== 0)
        ? `${sec} 秒`
        : formatDuration(sec),
    group:
      sec < 60 || (sec < 3600 && sec % 60 !== 0)
        ? ('秒' as const)
        : sec < 3600
          ? ('分钟' as const)
          : ('小时' as const),
  }));

export function RequestLogScene({ tabs }: { tabs?: ReactNode }) {
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>();
  const model = useRequestLogScene(chartWidth);
  const { state, result, actions } = model;
  const { display, update: updateDisplay } = useChartDisplaySettings(
    'web-chart-design:request-log:display:v1',
  );
  const [settingsOpen, setSettingsOpen] = useState(
    () => (typeof window === 'undefined' ? true : window.innerWidth > 767),
  );
  const history = state.mode === 'history';
  const wide = useMediaQuery('(min-width: 1024px)');
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const animationEnabled = isChartMotionActive(display, reduceMotion);
  const columns: 1 | 2 = wide ? 2 : 1;
  const zoomed = state.zoom.start > 0.5 || state.zoom.end < 99.5;
  const [baselineWindowSec, setBaselineWindowSec] = useState(
    () => state.windowSec,
  );
  const windowAdjusted = !history && state.windowSec !== baselineWindowSec;
  const spanSec = Math.max(
    1,
    (result.range.end - result.range.start) / 1000,
  );
  const errorRate = result.total > 0 ? result.error5xx / result.total : 0;
  const historyDurationSec = Math.max(
    1,
    (state.historyRange.end - state.historyRange.start) / SECOND,
  );
  const historyPointCount = countPoints(historyDurationSec, model.bucketSec);
  const liveRange = {
    start: state.now - state.windowSec * SECOND,
    end: state.now,
  };
  const displayRange = history ? state.historyRange : liveRange;
  const bucketCount = history
    ? model.historyLoading
      ? historyPointCount
      : result.buckets.length || historyPointCount
    : result.buckets.length;
  const chartHeight =
    state.viewMode === 'split'
      ? requestLogSplitHeight(
          state.visibleStatuses.length,
          state.showP95,
          columns,
          display.splitShowX,
        )
      : state.showP95
        ? 372
        : 300;

  const legendItems = [
    ...STATUS_CLASSES.map((status) => ({
      id: status,
      label: STATUS_LABELS[status],
      color: STATUS_COLORS[status],
      active: state.visibleStatuses.includes(status),
      value: formatCompact(result.counts[status]),
      shape: 'bar' as const,
    })),
    {
      id: 'p95',
      label: 'P95 延迟',
      color: '#6366f1',
      active: state.showP95,
      value: result.p95 === null ? '—' : formatLatency(result.p95),
      shape: 'dot' as const,
    },
  ];

  const applyLive = (sec: number) => {
    const message = actions.setLiveWindow(sec);
    if (message) return message;
    setBaselineWindowSec(sec);
    actions.setMode('live');
    return null;
  };

  const handleWheelStep = (factor: number) => {
    if (state.mode !== 'live') return;
    const raw = Math.round(state.windowSec * factor);
    if (!Number.isFinite(raw)) return;
    const next = Math.max(
      LIVE_WINDOW_MIN_SEC,
      Math.min(LIVE_WINDOW_MAX_SEC, raw),
    );
    if (next !== state.windowSec) actions.setLiveWindow(next);
  };

  const handleResetView = () => {
    if (windowAdjusted) {
      actions.setLiveWindow(baselineWindowSec);
    } else {
      actions.resetZoom();
    }
  };

  const applyHistory = (range: { start: number; end: number }) =>
    actions.applyHistoryRange(range);

  const applyAll = (active: boolean) => {
    actions.setVisibleStatuses(
      active
        ? STATUS_CLASSES
        : [state.visibleStatuses[0] ?? STATUS_CLASSES[0]],
    );
    actions.setShowP95(active);
  };

  const invertAll = () => {
    const visible = new Set(state.visibleStatuses);
    const next = STATUS_CLASSES.filter((status) => !visible.has(status));
    actions.setVisibleStatuses(
      next.length > 0 ? next : [state.visibleStatuses[0] ?? STATUS_CLASSES[0]],
    );
    actions.setShowP95(!state.showP95);
  };

  const kpis = [
    {
      label: history ? '区间总请求' : '窗口总请求',
      value: formatInt(result.total),
      hint: `≈ ${formatDecimal(result.rps, 1)} req/s · ${formatDuration(
        spanSec,
      )}${history ? '区间' : '窗口'}`,
      tone: 'indigo' as const,
      icon: 'server' as const,
    },
    {
      label: '成功率',
      value: result.total > 0 ? formatPercent(result.successRate, 1) : '—',
      hint: '2xx ÷ 总请求 · 3xx/4xx 不计入成功',
      tone:
        result.total === 0
          ? ('default' as const)
          : result.successRate >= 0.985
            ? ('emerald' as const)
            : result.successRate >= 0.96
              ? ('amber' as const)
              : ('red' as const),
      icon: 'check' as const,
    },
    {
      label: '5xx 错误',
      value: formatInt(result.error5xx),
      hint: `占 ${formatPercent(errorRate, 1)} · 目标 < 0.5%`,
      tone:
        result.total === 0
          ? ('default' as const)
          : errorRate <= 0.005
            ? ('emerald' as const)
            : ('red' as const),
      icon: 'alert' as const,
    },
    {
      label: 'P95 延迟',
      value: result.p95 === null ? '—' : formatLatency(result.p95),
      hint:
        result.p50 === null
          ? '区间内没有延迟样本'
          : `P50 ${formatLatency(result.p50)} · P99 ${formatLatency(
              result.p99 ?? 0,
            )} · 目标 < ${formatLatency(P95_TARGET_MS)}`,
      tone:
        result.p95 !== null && result.p95 > P95_TARGET_MS
          ? ('red' as const)
          : ('indigo' as const),
      icon: 'clock' as const,
    },
  ];

  const rangeMeta = history
    ? `${formatDuration(model.bucketSec)}/桶 · 静态区间`
    : `本桶 ${model.partialSec}s/${model.bucketSec}s`;
  const granularity = history ? '桶级' : '秒级';
  const scrollableCombined =
    state.viewMode === 'combined' && chartWidth > 0 && chartWidth < 900;
  const showChart = !(history && model.historyLoading) && result.total > 0;

  return (
    <div className="space-y-4">
      <DashboardPanel
        id="request-log-dashboard"
        icon="server"
        accent="indigo"
        title="网站请求日志"
        subtitle="api.example.com 生产访问日志，按 1 秒源数据聚合；服务端保留最近 24 小时。"
        badges={
          <>
            <StatusPill tone="warning">模拟数据</StatusPill>
            {history ? (
              <StatusPill tone="history">历史回放</StatusPill>
            ) : (
              <StatusPill
                tone={state.paused ? 'paused' : 'live'}
                pulse={!state.paused}
              >
                {state.paused ? '展示已暂停' : '实时接收中'}
              </StatusPill>
            )}
          </>
        }
        tabs={tabs}
        modeControl={
          <SegmentedControl
            value={state.mode}
            options={[
              { value: 'live', label: '实时' },
              { value: 'history', label: '历史' },
            ]}
            onChange={(value) =>
              actions.setMode(value as RequestLogMode)
            }
            ariaLabel="数据模式"
          />
        }
        actions={
          <>
            <ActionButton
              size="xs"
              icon="rotate"
              onClick={handleResetView}
              disabled={!zoomed && !windowAdjusted}
            >
              重置视角
            </ActionButton>
            {!history ? (
              <ActionButton
                size="xs"
                variant={state.paused ? 'primary' : 'default'}
                icon={state.paused ? 'play' : 'pause'}
                onClick={actions.togglePaused}
              >
                {state.paused ? '继续' : '暂停推进'}
              </ActionButton>
            ) : null}
          </>
        }
        kpis={<KpiStrip items={kpis} />}
        toolbar={
          <>
            <SegmentedControl
              label="视图"
              value={state.viewMode}
              options={[
                { value: 'split', label: '分图' },
                { value: 'combined', label: '合图' },
                { value: 'bar', label: '柱状' },
              ]}
              onChange={(value) =>
                actions.setViewMode(value as 'split' | 'combined' | 'bar')
              }
              ariaLabel="图表视图"
            />
            <SegmentedControl
              label="线型"
              value={display.smooth ? 'curve' : 'line'}
              options={[
                { value: 'line', label: '折线' },
                { value: 'curve', label: '曲线' },
              ]}
              onChange={(value) =>
                updateDisplay({ smooth: value === 'curve' })
              }
              ariaLabel="曲线样式"
            />
            <button
              type="button"
              aria-expanded={settingsOpen}
              aria-controls="request-log-dashboard-settings"
              onClick={() => setSettingsOpen((current) => !current)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-100"
            >
              <span className="flex h-3.5 w-3.5 items-center justify-center">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
                >
                  <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
                </svg>
              </span>
              {settingsOpen ? '收起设置面板' : '高级参数设置'}
              <svg
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
                className={cn(
                  'h-3 w-3 transition-transform',
                  settingsOpen && 'rotate-180',
                )}
              >
                <path
                  d="M2.5 4.5L6 8l3.5-3.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <span className="ml-auto hidden text-[10px] text-slate-400 md:inline">
              提示：拖拽图表框选可放大细节；暂停后不会自动推进。
            </span>
          </>
        }
        settingsOpen={settingsOpen}
        onSettingsClose={() => setSettingsOpen(false)}
        settings={
          <>
            <TimeRangeControl
              mode={state.mode}
              liveWindowSec={state.windowSec}
              liveRange={liveRange}
              historyRange={state.historyRange}
              bucketCount={bucketCount}
              metaText={rangeMeta}
              granularityLabel={granularity}
              minWindowSec={LIVE_WINDOW_MIN_SEC}
              maxWindowSec={LIVE_WINDOW_MAX_SEC}
              maxHistoryRangeSec={LOG_RETENTION_SEC}
              precisionSec={1}
              presets={RANGE_PRESETS}
              onApplyLive={applyLive}
              onApplyHistory={applyHistory}
              onReturnLive={() => actions.setMode('live')}
            />

            <ChartDisplayControls
              value={display}
              onChange={updateDisplay}
              splitMode={state.viewMode === 'split'}
              reducedMotion={reduceMotion}
            />

            {history ? (
              <div className="rounded-lg border border-slate-200 bg-white/70 p-2.5">
                <BucketControl
                  mode={state.historyBucketMode}
                  onModeChange={actions.setHistoryBucketMode}
                  bucketSec={model.bucketSec}
                  manualBucketSec={state.historyManualBucketSec}
                  onManualChange={actions.setHistoryManualBucket}
                  optionsSec={LOG_BUCKET_PRESETS_SEC.filter((sec) =>
                    isValidLogCombination(historyDurationSec, sec),
                  )}
                  pointCount={historyPointCount}
                  targetPoints={model.targetPoints}
                  maxPoints={MAX_LOG_BUCKETS}
                  minBucketSec={1}
                  sourceSec={1}
                  durationSec={historyDurationSec}
                />
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white/70 p-2.5">
                <BucketControl
                  mode={state.liveBucketMode}
                  onModeChange={actions.setLiveBucketMode}
                  bucketSec={model.bucketSec}
                  manualBucketSec={state.liveManualBucketSec}
                  onManualChange={actions.setLiveBucket}
                  optionsSec={LOG_BUCKET_PRESETS_SEC}
                  pointCount={result.buckets.length}
                  targetPoints={model.targetPoints}
                  maxPoints={MAX_LOG_BUCKETS}
                  minBucketSec={1}
                  sourceSec={1}
                  durationSec={state.windowSec}
                  liveProgress={{
                    elapsedSec: model.partialSec,
                    totalSec: model.bucketSec,
                  }}
                />
              </div>
            )}

            <RequestLogDemoControls
              demo={state.demo}
              paused={state.paused}
              historyMode={history}
              onChange={actions.setDemo}
              onError={actions.injectError}
              onLatency={actions.injectLatency}
              onReset={actions.resetDemo}
            />
          </>
        }
        legend={
          <SeriesLegend
            items={legendItems}
            onToggle={(id) => {
              if (id === 'p95') actions.toggleP95();
              else actions.toggleStatus(id as StatusClass);
            }}
            onAll={applyAll}
            onInvert={invertAll}
            ariaLabel="请求状态与延迟系列开关"
          />
        }
        footer={
          <>
            <span>P95 由桶内延迟直方图聚合，不做分位平均。</span>
            <span className="text-slate-300">·</span>
            <span>
              {state.viewMode === 'bar'
                ? history
                  ? '半透明柱表示区间首/末桶。'
                  : '半透明柱表示当前未满桶。'
                : history
                  ? '区间首/末桶按实际覆盖秒数聚合。'
                  : '当前桶按已到达秒数聚合。'}
            </span>
            <span className="ml-auto tabular-nums">
              覆盖 {formatDuration(spanSec)} · {formatInt(result.total)} 请求 ·{' '}
              {history ? historyPointCount : result.buckets.length} 个桶
            </span>
          </>
        }
        notes={
          <UsageNotes
            embedded
            sections={[
              {
                title: '时间窗口与区间',
                icon: 'clock',
                points: [
                  '实时是滚动窗口；窗口和桶宽都可预设或直接输入。',
                  '历史是固定起止区间，按 1 秒源数据聚合，结束时间作为右界（不含）。',
                  '历史最多回看 24 小时；桶宽受 180 桶预算限制，超出会拒绝并提示。',
                ],
              },
              {
                title: '视图与分位',
                icon: 'activity',
                points: [
                  '分图默认 2 列小图，每个状态一张、各自纵轴；合图把多条曲线放进一张多轴图。',
                  '柱状视图把 2xx/3xx/4xx/5xx 堆叠在同一请求数轴上，适合看构成。',
                  'P95 来自桶内延迟直方图；成功率按 2xx ÷ 总请求计算。',
                ],
              },
              {
                title: '交互与演示边界',
                icon: 'database',
                points: [
                  '拖拽图表或滑条会暂停自动推进，重置视角恢复全窗口。',
                  '暂停与故障注入只在实时模式生效；历史区间是静态回放。',
                  '显示设置支持节点、线宽 1–5、分图X轴（仅分图）与落线/绘制/淡入；实时更新只做平滑过渡，关闭动画立即落终态。',
                  '所有日志与故障注入均为确定性模拟，不代表真实服务。',
                ],
              },
            ]}
          />
        }
      >
        {!history && state.paused ? (
          <div className="px-3 pt-2">
            <PauseHint
              onResume={actions.resume}
              onResetZoom={actions.resetZoom}
              message="已暂停展示 · 日志仍在写入，继续后追上最新数据"
            />
          </div>
        ) : null}

        <div ref={chartRef} className="relative">
          {showChart && scrollableCombined ? (
            <div className="mb-1 flex items-center gap-1 px-2 text-[11px] text-slate-500">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0"
              >
                <path d="M8 7l-4 5 4 5M16 7l4 5-4 5" />
              </svg>
              <span>左右拖动查看完整图表</span>
            </div>
          ) : null}
          {history && model.historyLoading ? (
            <div className="px-3 py-4">
              <EmptyState
                icon="clock"
                title="正在聚合历史区间"
                description="按 1 秒源数据生成并聚合；24 小时区间首次生成可能需要 1–2 秒。"
              />
            </div>
          ) : result.total === 0 ? (
            <div className="px-3 py-4">
              <EmptyState
                icon="server"
                title={history ? '该区间没有请求' : '窗口内还没有请求'}
                description={
                  history
                    ? '检查起止时间或扩大范围；模拟数据按整秒生成。'
                    : '模拟引擎每秒写入日志；稍等片刻或检查窗口设置。'
                }
              />
            </div>
          ) : (
            <div
              className={cn(
                scrollableCombined &&
                  'overflow-x-auto overscroll-x-contain rounded-lg pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
              )}
              tabIndex={scrollableCombined ? 0 : undefined}
              role={scrollableCombined ? 'region' : undefined}
              aria-label={
                scrollableCombined
                  ? '时间序列图表，可左右滚动查看完整图表'
                  : undefined
              }
              onKeyDown={(event) => {
                if (!scrollableCombined) return;
                const element = event.currentTarget;
                const step = Math.max(
                  80,
                  Math.round(element.clientWidth * 0.8),
                );
                if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  element.scrollLeft += step;
                } else if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  element.scrollLeft -= step;
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  element.scrollLeft = 0;
                } else if (event.key === 'End') {
                  event.preventDefault();
                  element.scrollLeft = element.scrollWidth;
                }
              }}
            >
              <div
                style={
                  scrollableCombined
                    ? { width: 900, minWidth: 900 }
                    : undefined
                }
              >
                <RequestLogChart
                  buckets={result.buckets}
                  bucketSec={model.bucketSec}
                  visibleStatuses={state.visibleStatuses}
                  showP95={state.showP95}
                  viewMode={state.viewMode}
                  zoom={state.zoom}
                  onZoom={actions.setZoom}
                  height={chartHeight}
                  columns={columns}
                  display={display}
                  animationEnabled={animationEnabled}
                  animationStyle={display.animationStyle}
                  replayKey={state.mode}
                  onWheelStep={history ? undefined : handleWheelStep}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-3 pb-2 text-[11px] text-slate-500 tabular-nums sm:px-12">
          <span className="font-medium text-indigo-600">
            {formatDateTime(
              displayRange.start +
                (displayRange.end - displayRange.start) *
                  (state.zoom.start / 100),
              false,
            )}
          </span>
          <span className="hidden text-slate-400 sm:inline">
            滑条两端为当前可见首尾；缩放只改显示，不改查询窗口
          </span>
          <span className="font-medium text-indigo-600">
            {formatDateTime(
              displayRange.start +
                (displayRange.end - displayRange.start) *
                  (state.zoom.end / 100),
              false,
            )}
          </span>
        </div>
      </DashboardPanel>

      <LogStreamTable
        entries={model.displayEntries}
        paused={state.paused}
        mode={state.mode}
      />
    </div>
  );
}
