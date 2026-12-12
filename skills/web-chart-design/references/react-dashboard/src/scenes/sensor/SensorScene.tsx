import { useMemo } from 'react';
import { ActionButton } from '../../components/ActionButton';
import { BucketControl } from '../../components/BucketControl';
import { ChartCard } from '../../components/ChartCard';
import { DateTimeRange } from '../../components/DateTimeRange';
import { EmptyState } from '../../components/EmptyState';
import { KpiCard } from '../../components/KpiCard';
import { PauseHint } from '../../components/PauseHint';
import { SceneHeader } from '../../components/SceneHeader';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SelectControl } from '../../components/SelectControl';
import { SeriesLegend } from '../../components/SeriesLegend';
import { StatusPill } from '../../components/StatusPill';
import { TimeValueControl } from '../../components/TimeValueControl';
import { UsageNotes } from '../../components/UsageNotes';
import {
  SECOND,
  formatDateTime,
  formatDecimal,
  formatDuration,
  formatTime,
  rangeDurationSec,
} from '../../lib/time';
import { useElementWidth, useMediaQuery } from '../../lib/useElementWidth';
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
} from './sensorModel';
import { useSensorScene } from './useSensorScene';

function windowLabel(sec: number): string {
  if (sec >= 3600) return `${formatDecimal(sec / 3600)} 小时`;
  return `${formatDecimal(sec / 60)} 分钟`;
}

function durationLabel(sec: number): string {
  return sec > 0 ? formatDuration(sec) : '0 秒';
}

export function SensorScene() {
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>();
  const model = useSensorScene(chartWidth);
  const { state, actions, kpis } = model;
  const isNarrow = useMediaQuery('(max-width: 767px)');
  const effectiveViewMode =
    isNarrow || state.visibleProbes.length < 2 ? 'combined' : state.viewMode;
  const visibleProbes = PROBES.filter((probe) =>
    state.visibleProbes.includes(probe.id),
  );
  const chartHeight =
    effectiveViewMode === 'split'
      ? 42 + visibleProbes.length * 150 + 34
      : 360;
  const zoomed = state.zoom.start > 0.5 || state.zoom.end < 99.5;
  const rangeSec = rangeDurationSec(model.xRange);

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

  const windowPresets = WINDOW_PRESETS_SEC.map((sec) => ({
    sec,
    label: windowLabel(sec),
  }));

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

  const chartSubtitle =
    state.mode === 'live'
      ? `最近 ${windowLabel(rangeSec)} · 每 ${formatDuration(
          state.samplingSec,
        )}采样 · ${model.livePoints} 点/探头`
      : `历史 ${
          rangeSec > 0 ? formatDuration(rangeSec) : '—'
        } · 每桶 ${formatDuration(model.historyBucketSec)} · ${
          model.historyPointCount
        } 点/探头`;

  return (
    <div className="space-y-4">
      <SceneHeader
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
        meta={
          <>
            <div>
              探头：{PROBES.map((probe) => probe.shortName).join(' / ')} ·
              安全区间 {TEMP_MIN}–{TEMP_MAX} ℃
            </div>
            <div>
              {state.mode === 'live'
                ? `最近采样 ${formatTime(state.now, true)}`
                : `区间 ${formatDateTime(
                    model.xRange.start,
                    false,
                  )} ~ ${formatDateTime(model.xRange.end, false)}`}
            </div>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          label="窗口最高温度"
          value={kpis.max === null ? '—' : formatDecimal(kpis.max, 1)}
          unit="°C"
          hint={
            kpis.max === null
              ? '窗口内没有有效样本'
              : `阈值上限 ${TEMP_MAX} ℃ · ${
                  state.mode === 'live' ? '采样极值' : '桶内极值'
                }`
          }
          tone={kpis.max !== null && kpis.max > TEMP_MAX ? 'red' : 'amber'}
          icon="thermometer"
        />
        <KpiCard
          label="窗口最低温度"
          value={kpis.min === null ? '—' : formatDecimal(kpis.min, 1)}
          unit="°C"
          hint={
            kpis.min === null
              ? '窗口内没有有效样本'
              : `阈值下限 ${TEMP_MIN} ℃ · ${
                  state.mode === 'live' ? '采样极值' : '桶内极值'
                }`
          }
          tone={kpis.min !== null && kpis.min < TEMP_MIN ? 'red' : 'teal'}
          icon="thermometer"
        />
        <KpiCard
          label="越界时长"
          value={durationLabel(kpis.outOfRangeSec)}
          hint={`任一点位越出 ${TEMP_MIN}–${TEMP_MAX} ℃ · ${
            state.mode === 'live' ? '按采样间隔折算' : '按源分辨率折算'
          }`}
          tone={kpis.outOfRangeSec > 0 ? 'red' : 'default'}
          icon="alert"
        />
        <KpiCard
          label={state.mode === 'live' ? '在线探头' : '覆盖探头'}
          value={`${kpis.onlineCount}/${PROBES.length}`}
          unit="个"
          hint={
            state.mode === 'live'
              ? '最近两个采样周期有数据'
              : '历史窗口内有有效样本'
          }
          tone={kpis.onlineCount === PROBES.length ? 'emerald' : 'amber'}
          icon="wifi"
        />
      </div>

      <ChartCard
        title="温度趋势"
        subtitle={chartSubtitle}
        badges={
          <StatusPill
            tone={
              state.mode === 'live'
                ? state.paused
                  ? 'paused'
                  : 'live'
                : 'history'
            }
            pulse={state.mode === 'live' && !state.paused}
          >
            {state.mode === 'live'
              ? state.paused
                ? '已暂停'
                : '实时'
              : '历史'}
          </StatusPill>
        }
        actions={
          <>
            {state.mode === 'live' ? (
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
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                label="数据"
                value={state.mode}
                onChange={(value) => {
                  const mode = value === 'history' ? 'history' : 'live';
                  if (mode !== state.mode) actions.setMode(mode);
                }}
                options={[
                  { value: 'live', label: '实时' },
                  { value: 'history', label: '历史' },
                ]}
                ariaLabel="数据模式"
              />
              <span className="ml-auto text-[10px] text-slate-500">
                {state.mode === 'live'
                  ? `${model.livePoints} 点/探头 · 上限 ${MAX_LIVE_POINTS}`
                  : `源分辨率 ${SOURCE_RESOLUTION_SEC} 秒 · 右界不含`}
              </span>
            </div>

            {state.mode === 'live' ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <TimeValueControl
                  label="窗口"
                  valueSec={state.windowSec}
                  onChange={(sec) => {
                    if (!isValidLiveCombination(sec, state.samplingSec)) {
                      return `当前采样 ${state.samplingSec} 秒下窗口最多 ${formatDuration(
                        MAX_LIVE_POINTS * state.samplingSec,
                      )}；请先改小采样间隔`;
                    }
                    actions.setWindow(sec);
                    return null;
                  }}
                  minSec={10}
                  maxSec={RETENTION_SEC}
                  presets={windowPresets}
                  ariaLabel="实时窗口"
                />
                <SelectControl
                  label="采样"
                  value={state.samplingSec}
                  options={samplingOptions}
                  onChange={actions.setSampling}
                  ariaLabel="采样间隔"
                />
                {!isNarrow ? (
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
                ) : null}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
                    allowCustom
                    minBucketSec={SOURCE_RESOLUTION_SEC}
                    maxBucketSec={RETENTION_SEC}
                  />
                  {!isNarrow ? (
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
                  ) : null}
                </div>
                <DateTimeRange
                  key={`${state.historyRange.start}-${state.historyRange.end}`}
                  value={state.historyRange}
                  onApply={actions.applyHistoryRange}
                  error={state.historyError}
                  maxRangeSec={RETENTION_SEC}
                  precisionSec={SOURCE_RESOLUTION_SEC}
                />
              </>
            )}
          </div>
        }
        legend={
          <SeriesLegend
            items={legendItems}
            onToggle={(id) => actions.toggleProbe(id as (typeof PROBES)[number]['id'])}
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
              覆盖 {kpis.coveredCount}/{PROBES.length} 个探头
            </span>
          </>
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
              <EmptyState
                icon="alert"
                title="历史数据暂时无法生成"
                description={state.historyError}
              />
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
      </ChartCard>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <SensorAlarmList
          alerts={alerts}
          loading={state.mode === 'history' && state.historyLoading}
        />
        <SensorDemoControls
          mode={state.mode}
          demo={state.demo}
          onChange={actions.setDemo}
          onDoor={actions.injectDoor}
          onOffline={actions.injectOffline}
          onReset={actions.resetDemo}
        />
      </div>

      <UsageNotes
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
              '所有数据由确定性模型生成，仅用于演示图表交互。',
            ],
          },
        ]}
      />
    </div>
  );
}
