import { useMemo, useState, type ReactNode } from 'react';
import { ActionButton } from '../../components/ActionButton';
import { BucketControl } from '../../components/BucketControl';
import { ChartDisplayControls } from '../../components/ChartDisplayControls';
import { DashboardPanel } from '../../components/DashboardPanel';
import { KpiStrip } from '../../components/KpiCard';
import { PauseHint } from '../../components/PauseHint';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SelectControl } from '../../components/SelectControl';
import { SeriesLegend } from '../../components/SeriesLegend';
import { StatusPill } from '../../components/StatusPill';
import {
  TimeRangeControl,
  type RangePreset,
} from '../../components/TimeRangeControl';
import { UsageNotes } from '../../components/UsageNotes';
import {
  SECOND,
  formatDateTime,
  formatDecimal,
  formatDuration,
} from '../../lib/time';
import { isChartMotionActive } from '../../lib/chartMotion';
import { useElementWidth, useMediaQuery } from '../../lib/useElementWidth';
import { useChartDisplaySettings } from '../../lib/useChartDisplaySettings';
import { SensorAlarmList } from './SensorAlarmList';
import { SensorChart } from './SensorChart';
import { SensorDemoControls } from './SensorDemoControls';
import {
  MANUAL_BUCKET_OPTIONS_SEC,
  MAX_HISTORY_POINTS,
  MAX_LIVE_POINTS,
  PROBES,
  RETENTION_SEC,
  SAMPLING_PRESETS_SEC,
  SOURCE_RESOLUTION_SEC,
  TEMP_MAX,
  TEMP_MIN,
  WINDOW_PRESETS_SEC,
  buildSensorAlerts,
  isValidLiveCombination,
  sensorSplitHeight,
} from './sensorModel';
import { useSensorScene } from './useSensorScene';

const RANGE_PRESETS: RangePreset[] = (() => {
  const values = new Set<number>([
    ...WINDOW_PRESETS_SEC,
    10,
    30,
    90,
    3 * 60 * 60,
    6 * 60 * 60,
    24 * 60 * 60,
  ]);
  return [...values]
    .filter((sec) => sec >= 10 && sec <= RETENTION_SEC)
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
            : sec < 86400
              ? ('小时' as const)
              : ('天' as const),
    }));
})();

function durationLabel(sec: number): string {
  return sec > 0 ? formatDuration(sec) : '0 秒';
}

export function SensorScene({ tabs }: { tabs?: ReactNode }) {
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>();
  const model = useSensorScene(chartWidth);
  const { state, actions, kpis } = model;
  const { display, update: updateDisplay } = useChartDisplaySettings(
    'web-chart-design:sensor:display:v1',
  );
  const [settingsOpen, setSettingsOpen] = useState(
    () => (typeof window === 'undefined' ? true : window.innerWidth > 767),
  );
  const isNarrow = useMediaQuery('(max-width: 767px)');
  const wide = useMediaQuery('(min-width: 1024px)');
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const animationEnabled = isChartMotionActive(display, reduceMotion);
  const columns: 1 | 2 = wide ? 2 : 1;
  const effectiveViewMode =
    isNarrow || state.visibleProbes.length < 2 ? 'combined' : state.viewMode;
  const visibleProbes = PROBES.filter((probe) =>
    state.visibleProbes.includes(probe.id),
  );
  const splitRows =
    effectiveViewMode === 'split'
      ? Math.ceil(visibleProbes.length / columns)
      : 0;
  const chartHeight =
    effectiveViewMode === 'split'
      ? sensorSplitHeight(splitRows, columns, display.splitShowX)
      : 360;
  const zoomed = state.zoom.start > 0.5 || state.zoom.end < 99.5;
  const history = state.mode === 'history';
  const [baselineWindowSec, setBaselineWindowSec] = useState(
    () => state.windowSec,
  );
  const windowAdjusted = !history && state.windowSec !== baselineWindowSec;

  const alerts = useMemo(() => {
    if (state.mode === 'live') {
      return buildSensorAlerts({
        mode: 'live',
        samples: state.liveSamples,
        samplingSec: state.samplingSec,
        now: state.now,
        events: state.liveEvents,
        range: {
          start: state.now - state.windowSec * SECOND,
          end: state.now,
        },
      });
    }
    if (!state.history) return [];
    return buildSensorAlerts({
      mode: 'history',
      buckets: state.history.buckets,
      bucketSec: state.history.bucketSec,
      events: state.history.events,
      range: state.history.range,
    });
  }, [
    state.mode,
    state.liveSamples,
    state.samplingSec,
    state.now,
    state.windowSec,
    state.liveEvents,
    state.history,
  ]);

  const samplingOptions = SAMPLING_PRESETS_SEC.map((sec) => {
    const disabled = !isValidLiveCombination(state.windowSec, sec);
    return {
      value: sec,
      label: `${sec} 秒`,
      disabled,
      title: disabled
        ? `窗口 / 采样组合超过 ${MAX_LIVE_POINTS} 点渲染预算`
        : undefined,
    };
  });

  const legendItems = PROBES.map((probe) => {
    const current = kpis.current[probe.id];
    return {
      id: probe.id,
      label: probe.name,
      color: probe.color,
      active: state.visibleProbes.includes(probe.id),
      value:
        current.value === null
          ? '缺失'
          : `${formatDecimal(current.value, 1)} °C`,
      shape: 'line' as const,
    };
  });

  const liveRange = model.xRange;
  const displayRange = history ? state.historyRange : liveRange;
  const livePointCount = model.livePoints;
  const bucketCount = history
    ? model.historyPointCount
    : livePointCount;
  const granularity = history ? '桶级' : '采样级';
  const metaText = history
    ? `${formatDuration(model.historyBucketSec)}/桶 · 静态`
    : `${formatDuration(state.samplingSec)}/点 · 实时`;

  const applyLive = (sec: number) => {
    if (!isValidLiveCombination(sec, state.samplingSec)) {
      return `当前采样 ${state.samplingSec} 秒下窗口最多 ${formatDuration(
        MAX_LIVE_POINTS * state.samplingSec,
      )}；请先改小采样间隔`;
    }
    setBaselineWindowSec(sec);
    actions.setWindow(sec);
    actions.setMode('live');
    return null;
  };

  const handleWheelStep = (factor: number) => {
    if (state.mode !== 'live') return;
    const minWindow = Math.max(10, state.samplingSec);
    const maxWindow = Math.min(
      RETENTION_SEC,
      MAX_LIVE_POINTS * state.samplingSec,
    );
    const raw =
      Math.round((state.windowSec * factor) / state.samplingSec) *
      state.samplingSec;
    if (!Number.isFinite(raw)) return;
    const next = Math.min(maxWindow, Math.max(minWindow, raw));
    if (next !== state.windowSec) actions.setWindow(next);
  };

  const handleResetView = () => {
    if (windowAdjusted) {
      actions.setWindow(baselineWindowSec);
    } else {
      actions.resetZoom();
    }
  };

  const applyHistory = (range: { start: number; end: number }) =>
    actions.applyHistoryRange(range);

  const applyAll = (active: boolean) => {
    actions.setVisibleProbes(
      active
        ? PROBES.map((probe) => probe.id)
        : [state.visibleProbes[0] ?? PROBES[0].id],
    );
  };

  const invertAll = () => {
    const visible = new Set(state.visibleProbes);
    const next = PROBES.map((probe) => probe.id).filter(
      (id) => !visible.has(id),
    );
    actions.setVisibleProbes(
      next.length > 0 ? next : [state.visibleProbes[0] ?? PROBES[0].id],
    );
  };

  const kpiItems = [
    {
      label: '窗口最高温度',
      value: kpis.max === null ? '—' : formatDecimal(kpis.max, 1),
      unit: '°C',
      hint:
        kpis.max === null
          ? '窗口内没有有效样本'
          : `阈值上限 ${TEMP_MAX} ℃ · ${
              state.mode === 'live' ? '采样极值' : '桶内极值'
            }`,
      tone:
        kpis.max !== null && kpis.max > TEMP_MAX
          ? ('red' as const)
          : ('amber' as const),
      icon: 'thermometer' as const,
    },
    {
      label: '窗口最低温度',
      value: kpis.min === null ? '—' : formatDecimal(kpis.min, 1),
      unit: '°C',
      hint:
        kpis.min === null
          ? '窗口内没有有效样本'
          : `阈值下限 ${TEMP_MIN} ℃ · ${
              state.mode === 'live' ? '采样极值' : '桶内极值'
            }`,
      tone:
        kpis.min !== null && kpis.min < TEMP_MIN
          ? ('red' as const)
          : ('teal' as const),
      icon: 'thermometer' as const,
    },
    {
      label: '越界时长',
      value: durationLabel(kpis.outOfRangeSec),
      hint: `任一点位越出 ${TEMP_MIN}–${TEMP_MAX} ℃ · ${
        state.mode === 'live' ? '按采样间隔折算' : '按源分辨率折算'
      }`,
      tone: kpis.outOfRangeSec > 0 ? ('red' as const) : ('default' as const),
      icon: 'alert' as const,
    },
    {
      label: state.mode === 'live' ? '在线探头' : '覆盖探头',
      value: `${kpis.onlineCount}/${PROBES.length}`,
      unit: '个',
      hint:
        state.mode === 'live'
          ? '最近两个采样周期有数据'
          : '历史窗口内有有效样本',
      tone:
        kpis.onlineCount === PROBES.length
          ? ('emerald' as const)
          : ('amber' as const),
      icon: 'wifi' as const,
    },
  ];

  return (
    <div className="space-y-4">
      <DashboardPanel
        id="sensor-dashboard"
        icon="thermometer"
        accent="teal"
        title="冷链仓库温度监测"
        subtitle="3 个温度探头，采集间隔 1–30 秒可调；历史数据保留最近 24 小时。"
        badges={
          <>
            <StatusPill tone="warning">模拟数据</StatusPill>
            {state.mode === 'live' ? (
              <StatusPill
                tone={state.paused ? 'paused' : 'live'}
                pulse={!state.paused}
              >
                {state.paused ? '展示已暂停' : '实时采集中'}
              </StatusPill>
            ) : (
              <StatusPill tone="history">历史回放</StatusPill>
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
            onChange={(value) => {
              const mode = value === 'history' ? 'history' : 'live';
              if (mode !== state.mode) actions.setMode(mode);
            }}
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
        kpis={<KpiStrip items={kpiItems} />}
        toolbar={
          <>
            <SegmentedControl
              label="视图"
              value={effectiveViewMode}
              options={[
                { value: 'combined', label: '合并' },
                {
                  value: 'split',
                  label: '分屏',
                  disabled: visibleProbes.length < 2,
                  title:
                    visibleProbes.length < 2
                      ? '至少显示两个探头才能分屏'
                      : undefined,
                },
              ]}
              onChange={(value) =>
                actions.setViewMode(
                  value === 'split' ? 'split' : 'combined',
                )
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
              aria-controls="sensor-dashboard-settings"
              onClick={() => setSettingsOpen((current) => !current)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-100"
            >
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
              {settingsOpen ? '收起设置面板' : '高级参数设置'}
              <svg
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
                className={`h-3 w-3 transition-transform ${
                  settingsOpen ? 'rotate-180' : ''
                }`}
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
              metaText={metaText}
              granularityLabel={granularity}
              minWindowSec={10}
              maxWindowSec={RETENTION_SEC}
              maxHistoryRangeSec={RETENTION_SEC}
              precisionSec={SOURCE_RESOLUTION_SEC}
              presets={RANGE_PRESETS}
              units={['sec', 'min', 'hour', 'day']}
              onApplyLive={applyLive}
              onApplyHistory={applyHistory}
              onReturnLive={() => actions.setMode('live')}
            />

            <ChartDisplayControls
              value={display}
              onChange={updateDisplay}
              splitMode={effectiveViewMode === 'split'}
              reducedMotion={reduceMotion}
            />

            {state.mode === 'live' ? (
              <div className="rounded-lg border border-slate-200 bg-white/70 p-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <SelectControl
                    label="采样"
                    value={state.samplingSec}
                    options={samplingOptions}
                    onChange={actions.setSampling}
                    ariaLabel="采样间隔"
                  />
                  <span className="text-[10px] text-slate-500">
                    窗口 × 采样受 {MAX_LIVE_POINTS} 点预算限制；上限内可直接改窗口。
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white/70 p-2.5">
                <BucketControl
                  mode={state.bucketMode}
                  onModeChange={actions.setBucketMode}
                  bucketSec={model.historyBucketSec}
                  manualBucketSec={state.manualBucketSec}
                  onManualChange={actions.setManualBucket}
                  optionsSec={MANUAL_BUCKET_OPTIONS_SEC}
                  pointCount={model.historyPointCount}
                  targetPoints={model.targetPoints}
                  maxPoints={MAX_HISTORY_POINTS}
                  minBucketSec={SOURCE_RESOLUTION_SEC}
                  sourceSec={SOURCE_RESOLUTION_SEC}
                  durationSec={Math.max(
                    1,
                    (state.historyRange.end - state.historyRange.start) / SECOND,
                  )}
                />
              </div>
            )}

            <SensorDemoControls
              mode={state.mode}
              demo={state.demo}
              onChange={actions.setDemo}
              onDoor={actions.injectDoor}
              onOffline={actions.injectOffline}
              onReset={actions.resetDemo}
            />
          </>
        }
        legend={
          <SeriesLegend
            items={legendItems}
            onToggle={(id) =>
              actions.toggleProbe(id as (typeof PROBES)[number]['id'])
            }
            onAll={applyAll}
            onInvert={invertAll}
            ariaLabel="探头显示开关"
          />
        }
        footer={
          <>
            <span>
              {state.mode === 'live'
                ? '断线保留空值，不补 0；暂停只冻结展示。'
                : '按均值聚合，tooltip 含 min–max 与样本数。'}
            </span>
            <span className="text-slate-300">·</span>
            <span>
              阈值 {TEMP_MIN}–{TEMP_MAX} ℃
            </span>
            <span className="ml-auto tabular-nums">
              覆盖 {kpis.coveredCount}/{PROBES.length} 个探头 ·{' '}
              {history
                ? `${model.historyPointCount} 点/探头`
                : `${livePointCount} 点/探头`}
            </span>
          </>
        }
        notes={
          <UsageNotes
            embedded
            sections={[
              {
                title: '窗口与采样',
                icon: 'clock',
                points: [
                  '实时窗口只改变展示范围，不改变数据采集。',
                  '采样间隔 1/5/10/30 秒；窗口 × 采样受 1200 点渲染预算限制。',
                  '历史范围按 5 秒源数据聚合，右界不含。',
                ],
              },
              {
                title: '缺失、暂停与缩放',
                icon: 'wifi-off',
                points: [
                  '设备离线期间保留 null，折线断开而不是补 0。',
                  '暂停只冻结展示，后台仍按采样间隔推进；继续时追上最新数据。',
                  '拖动缩放会自动暂停实时刷新，避免视角被新数据推走。',
                ],
              },
              {
                title: '聚合与演示边界',
                icon: 'database',
                points: [
                  '历史桶使用均值，tooltip 额外给出 min–max 与样本数。',
                  '当前桶可能未满，按已到达样本聚合，不虚构成完整桶。',
                  '显示设置支持节点、线宽 1–5、分图X轴（仅分图）与落线/绘制/淡入；关闭动画立即落终态。',
                  '所有数据由确定性模型生成，仅用于演示图表交互。',
                ],
              },
            ]}
          />
        }
      >
        {state.mode === 'live' && state.paused ? (
          <div className="px-3 pt-2">
            <PauseHint
              onResume={actions.resume}
              onResetZoom={actions.resetZoom}
            />
          </div>
        ) : null}

        <div ref={chartRef} className="relative">
          {state.mode === 'history' && state.historyError ? (
            <div className="px-3 py-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-4 text-center">
                <p className="text-xs font-semibold text-amber-900">
                  历史数据暂时无法生成
                </p>
                <p className="mt-1 text-[11px] text-amber-800">
                  {state.historyError}
                </p>
              </div>
            </div>
          ) : (
            <SensorChart
              mode={state.mode}
              viewMode={effectiveViewMode}
              samples={state.liveSamples}
              buckets={state.history?.buckets ?? []}
              events={model.events}
              visibleProbes={state.visibleProbes}
              xRange={model.xRange}
              bucketSec={
                state.mode === 'live'
                  ? state.samplingSec
                  : model.historyBucketSec
              }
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
          )}

          {state.mode === 'history' && state.historyLoading ? (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/60 backdrop-blur-[1px]">
              <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-500 shadow-sm">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
                正在聚合历史数据…
              </span>
            </div>
          ) : null}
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

      <SensorAlarmList
        alerts={alerts}
        loading={state.mode === 'history' && state.historyLoading}
      />
    </div>
  );
}
