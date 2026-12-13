import { ActionButton } from '../../components/ActionButton';
import { BucketControl } from '../../components/BucketControl';
import { ChartCard } from '../../components/ChartCard';
import { DateTimeRange } from '../../components/DateTimeRange';
import { EmptyState } from '../../components/EmptyState';
import { KpiCard } from '../../components/KpiCard';
import { PauseHint } from '../../components/PauseHint';
import { SceneHeader } from '../../components/SceneHeader';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SeriesLegend } from '../../components/SeriesLegend';
import { StatusPill } from '../../components/StatusPill';
import { TimeValueControl } from '../../components/TimeValueControl';
import { UsageNotes } from '../../components/UsageNotes';
import { useElementWidth } from '../../lib/useElementWidth';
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
  formatTime,
} from '../../lib/time';
import { LogStreamTable } from './LogStreamTable';
import { RequestLogChart } from './RequestLogChart';
import { RequestLogDemoControls } from './RequestLogDemoControls';
import {
  LOG_BUCKET_PRESETS_SEC,
  LOG_HISTORY_PRESETS_SEC,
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

function windowLabel(sec: number): string {
  // 秒级或非整分钟的窗口直接用秒，避免列表里出现 0.2 分钟、1.5 分钟这类换算。
  if (sec < 60 || (sec < 3600 && sec % 60 !== 0)) {
    return `${formatDecimal(sec)} 秒`;
  }
  return formatDuration(sec);
}

function historyPresetLabel(sec: number): string {
  if (sec < 3600) return `最近 ${formatDecimal(sec / 60)} 分钟`;
  return `最近 ${formatDecimal(sec / 3600)} 小时`;
}

export function RequestLogScene() {
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>();
  const model = useRequestLogScene(chartWidth);
  const { state, result, actions } = model;
  const history = state.mode === 'history';
  const zoomed = state.zoom.start > 0.5 || state.zoom.end < 99.5;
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
  const chartHeight =
    state.viewMode === 'split'
      ? requestLogSplitHeight(
          state.visibleStatuses.length,
          state.showP95,
        )
      : state.showP95
        ? 372
        : 300;

  const windowPresets = LOG_WINDOW_PRESETS_SEC.map((sec) => ({
    sec,
    label: windowLabel(sec),
  }));

  const liveBucketPresets = LOG_BUCKET_PRESETS_SEC.map((sec) => ({
    sec,
    label: formatDuration(sec),
  }));

  const historyBucketOptions = LOG_BUCKET_PRESETS_SEC.filter((sec) =>
    isValidLogCombination(historyDurationSec, sec),
  );

  const historyPresets = LOG_HISTORY_PRESETS_SEC.map((sec) => ({
    label: historyPresetLabel(sec),
    sec,
  }));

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

  return (
    <div className="space-y-4">
      <SceneHeader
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
        meta={
          history ? (
            <>
              <div>
                区间 {formatDateTime(state.historyRange.start)} ~{' '}
                {formatDateTime(state.historyRange.end)}
              </div>
              <div>
                桶宽 {formatDuration(model.bucketSec)} · {historyPointCount}{' '}
                个桶 · 右界不含
              </div>
            </>
          ) : (
            <>
              <div>
                窗口 {windowLabel(state.windowSec)} · 桶宽{' '}
                {formatDuration(state.bucketSec)} · {result.buckets.length} 个桶
              </div>
              <div>最近数据 {formatTime(state.now, true)} · 秒级日志流</div>
            </>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          label={history ? '区间总请求' : '窗口总请求'}
          value={formatInt(result.total)}
          hint={`≈ ${formatDecimal(result.rps, 1)} req/s · ${formatDuration(
            spanSec,
          )}${history ? '区间' : '窗口'}`}
          tone="indigo"
          icon="server"
        />
        <KpiCard
          label="成功率"
          value={
            result.total > 0 ? formatPercent(result.successRate, 1) : '—'
          }
          hint="2xx ÷ 总请求 · 3xx/4xx 不计入成功"
          tone={
            result.total === 0
              ? 'default'
              : result.successRate >= 0.985
                ? 'emerald'
                : result.successRate >= 0.96
                  ? 'amber'
                  : 'red'
          }
          icon="check"
        />
        <KpiCard
          label="5xx 错误"
          value={formatInt(result.error5xx)}
          hint={`占 ${formatPercent(errorRate, 1)} · 目标 < 0.5%`}
          tone={
            result.total === 0
              ? 'default'
              : errorRate <= 0.005
                ? 'emerald'
                : 'red'
          }
          icon="alert"
        />
        <KpiCard
          label="P95 延迟"
          value={result.p95 === null ? '—' : formatLatency(result.p95)}
          hint={
            result.p50 === null
              ? '区间内没有延迟样本'
              : `P50 ${formatLatency(result.p50)} · P99 ${formatLatency(
                  result.p99 ?? 0,
                )} · 目标 < ${formatLatency(P95_TARGET_MS)}`
          }
          tone={
            result.p95 !== null && result.p95 > P95_TARGET_MS
              ? 'red'
              : 'indigo'
          }
          icon="clock"
        />
      </div>

      <ChartCard
        title="请求状态与 P95 延迟"
        subtitle={
          history
            ? `${
                state.viewMode === 'split'
                  ? '每个状态一张独立小图，各自纵轴'
                  : state.viewMode === 'combined'
                    ? '每条状态曲线独立纵轴'
                    : '堆叠柱共享请求数纵轴'
              }，下方为 P95；桶宽 ${formatDuration(
                model.bucketSec,
              )}，区间首/末桶按实际覆盖秒数聚合。`
            : `${
                state.viewMode === 'split'
                  ? '每个状态一张独立小图，各自纵轴'
                  : state.viewMode === 'combined'
                    ? '每条状态曲线独立纵轴'
                    : '堆叠柱共享请求数纵轴'
              }，下方为 P95；桶宽 ${formatDuration(
                model.bucketSec,
              )}，当前桶按已到达秒数聚合。`
        }
        badges={
          <>
            {history ? (
              <StatusPill tone="history">历史回放</StatusPill>
            ) : (
              <StatusPill
                tone={state.paused ? 'paused' : 'live'}
                pulse={!state.paused}
              >
                {state.paused ? '已暂停' : '实时'}
              </StatusPill>
            )}
            {!history && model.lastBucket?.partial ? (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 tabular-nums">
                本桶收集中 {model.partialSec}/{model.bucketSec}s
              </span>
            ) : null}
            {history ? (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                右界不含 · 静态区间
              </span>
            ) : null}
            {history && model.historyLoading ? (
              <StatusPill tone="paused">聚合中</StatusPill>
            ) : null}
          </>
        }
        actions={
          <>
            {!history ? (
              <ActionButton
                size="xs"
                variant={state.paused ? 'primary' : 'default'}
                icon={state.paused ? 'play' : 'pause'}
                onClick={actions.togglePaused}
              >
                {state.paused ? '继续' : '暂停'}
              </ActionButton>
            ) : null}
            {zoomed ? (
              <ActionButton
                size="xs"
                icon="rotate"
                onClick={actions.resetZoom}
              >
                重置视角
              </ActionButton>
            ) : null}
          </>
        }
        toolbar={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <SegmentedControl
                label="数据模式"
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
              {history ? (
                <span className="text-[10px] text-slate-500">
                  源分辨率 1 秒 · 最多 24 小时 · 最多 {MAX_LOG_BUCKETS} 个桶
                </span>
              ) : (
                <>
                  <TimeValueControl
                    label="窗口"
                    valueSec={state.windowSec}
                    onChange={actions.setLiveWindow}
                    minSec={10}
                    maxSec={6 * 3600}
                    presets={windowPresets}
                    ariaLabel="实时窗口"
                  />
                  <TimeValueControl
                    label="桶宽"
                    valueSec={state.bucketSec}
                    onChange={actions.setLiveBucket}
                    minSec={1}
                    maxSec={state.windowSec}
                    presets={liveBucketPresets}
                    ariaLabel="聚合桶宽"
                  />
                  <span className="text-[10px] text-slate-500">
                    {result.buckets.length} 个桶 · 最多 {MAX_LOG_BUCKETS} 个
                  </span>
                  {result.buckets.length > 120 ? (
                    <span className="text-[10px] font-medium text-amber-600">
                      桶较密，窄屏可增大桶宽
                    </span>
                  ) : null}
                </>
              )}
            </div>

            {history ? (
              <>
                <DateTimeRange
                  key={`${state.historyRange.start}-${state.historyRange.end}`}
                  value={state.historyRange}
                  onApply={actions.applyHistoryRange}
                  maxRangeSec={LOG_RETENTION_SEC}
                  precisionSec={1}
                  presets={historyPresets}
                />
                <BucketControl
                  mode={state.historyBucketMode}
                  onModeChange={actions.setHistoryBucketMode}
                  bucketSec={model.bucketSec}
                  manualBucketSec={model.bucketSec}
                  onManualChange={actions.setHistoryManualBucket}
                  optionsSec={historyBucketOptions}
                  pointCount={historyPointCount}
                  targetPoints={model.targetPoints}
                  maxPoints={MAX_LOG_BUCKETS}
                  allowCustom
                  minBucketSec={1}
                  maxBucketSec={Math.max(1, Math.floor(historyDurationSec))}
                />
              </>
            ) : null}
          </div>
        }
        legend={
          <SeriesLegend
            items={legendItems}
            onToggle={(id) => {
              if (id === 'p95') actions.toggleP95();
              else actions.toggleStatus(id as StatusClass);
            }}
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
              覆盖 {formatDuration(spanSec)} · {formatInt(result.total)} 请求
            </span>
          </>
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
            <RequestLogChart
              buckets={result.buckets}
              bucketSec={model.bucketSec}
              visibleStatuses={state.visibleStatuses}
              showP95={state.showP95}
              viewMode={state.viewMode}
              zoom={state.zoom}
              onZoom={actions.setZoom}
              height={chartHeight}
            />
          )}
        </div>
      </ChartCard>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <LogStreamTable
          entries={model.displayEntries}
          paused={state.paused}
          mode={state.mode}
        />
        <RequestLogDemoControls
          demo={state.demo}
          paused={state.paused}
          historyMode={history}
          onChange={actions.setDemo}
          onError={actions.injectError}
          onLatency={actions.injectLatency}
          onReset={actions.resetDemo}
        />
      </div>

      <UsageNotes
        sections={[
          {
            title: '时间窗口与区间',
            icon: 'clock',
            points: [
              '实时是滚动窗口，默认 5/15/30/60 分钟；窗口和桶宽都可下拉选择或直接输入。',
              '历史是固定起止区间，按 1 秒源数据聚合，结束时间作为右界（不含）。',
              '历史最多回看 24 小时；桶宽受 180 桶预算限制，超出会拒绝并提示。',
            ],
          },
          {
            title: '视图与分位',
            icon: 'activity',
            points: [
              '分图默认开启：每个状态一张小图，各自纵轴；合图把多条曲线放进一张多轴图。',
              '柱状视图把 2xx/3xx/4xx/5xx 堆叠在同一请求数轴上，适合看构成。',
              'P95 来自桶内延迟直方图，不把每秒 P95 再做平均。',
              '成功率按 2xx ÷ 总请求计算，3xx/4xx 单独列出。',
              '隐藏状态类会改变堆叠总量与分图数量；至少保留一个状态类。',
            ],
          },
          {
            title: '实时、历史与演示边界',
            icon: 'database',
            points: [
              '实时当前桶未走完时半透明显示，tooltip 标注收集中。',
              '历史区间是静态回放，首/末桶按实际覆盖秒数聚合，不显示“收集中”。',
              '暂停与故障注入只在实时模式生效；历史模式切换回实时后继续。',
              '所有日志与故障注入均为确定性模拟，不代表真实服务。',
            ],
          },
        ]}
      />
    </div>
  );
}
