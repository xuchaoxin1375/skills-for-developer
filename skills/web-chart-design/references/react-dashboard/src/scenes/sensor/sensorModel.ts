import {
  HOUR,
  MINUTE,
  SECOND,
  clamp,
  floorToStep,
} from '../../lib/time';
import { hashNumber } from '../../lib/random';

export type ProbeId = 'cold-a' | 'cold-b' | 'return-air';

export interface Probe {
  id: ProbeId;
  name: string;
  shortName: string;
  color: string;
  /** 轴标签等文字用深一档色阶，保证 12px 文字对白底 ≥4.5:1。 */
  textColor: string;
  base: number;
  phase: number;
}

export const PROBES: Probe[] = [
  {
    id: 'cold-a',
    name: '冷藏区 A',
    shortName: 'A',
    color: '#0d9488',
    textColor: '#0f766e',
    base: 4.2,
    phase: 0.2,
  },
  {
    id: 'cold-b',
    name: '冷藏区 B',
    shortName: 'B',
    color: '#0284c7',
    textColor: '#0369a1',
    base: 4.8,
    phase: 1.7,
  },
  {
    id: 'return-air',
    name: '回风口',
    shortName: '回风',
    color: '#7c3aed',
    textColor: '#6d28d9',
    base: 5.6,
    phase: 3.1,
  },
];

export const TEMP_MIN = 2;
export const TEMP_MAX = 8;
export const SOURCE_RESOLUTION_SEC = 5;
export const RETENTION_SEC = 24 * 60 * 60;
export const DEFAULT_HISTORY_SEC = 6 * 60 * 60;
export const DEFAULT_WINDOW_SEC = 5 * 60;
export const DEFAULT_SAMPLING_SEC = 5;
export const DEFAULT_MANUAL_BUCKET_SEC = 60;
export const MAX_LIVE_POINTS = 1200;
export const MAX_HISTORY_POINTS = 2000;

export const WINDOW_PRESETS_SEC = [60, 300, 900, 1800, 3600];
export const SAMPLING_PRESETS_SEC = [1, 5, 10, 30];
export const MANUAL_BUCKET_OPTIONS_SEC = [
  5, 10, 30, 60, 300, 900, 1800, 3600, 21600, 43200, 86400,
];

export const SENSOR_SPLIT_ROW_GAP = 14;
export const SENSOR_SPLIT_TOP = 10;
const SENSOR_SPLIT_SLIDER_SPACE = 46;

export function sensorSplitRowHeight(columns: 1 | 2): number {
  return columns === 2 ? 150 : 110;
}

/** 分屏画布高度：与 grid 的行高、滑条区保持同一套尺寸。 */
export function sensorSplitHeight(
  rows: number,
  columns: 1 | 2,
  showX: boolean,
): number {
  // 打开逐图横轴时给标签留出底部空间；关闭时把空间还给绘图区。
  const labelSpace = showX ? 22 : 0;
  return (
    SENSOR_SPLIT_TOP +
    rows * sensorSplitRowHeight(columns) +
    Math.max(0, rows - 1) * SENSOR_SPLIT_ROW_GAP +
    labelSpace +
    SENSOR_SPLIT_SLIDER_SPACE
  );
}

export function livePointCount(windowSec: number, samplingSec: number): number {
  return Math.max(1, Math.round(windowSec / samplingSec));
}

export function isValidLiveCombination(
  windowSec: number,
  samplingSec: number,
): boolean {
  return (
    Number.isFinite(windowSec) &&
    Number.isFinite(samplingSec) &&
    samplingSec > 0 &&
    windowSec >= samplingSec &&
    livePointCount(windowSec, samplingSec) <= MAX_LIVE_POINTS
  );
}

export function probeById(id: ProbeId): Probe {
  return PROBES.find((probe) => probe.id === id) ?? PROBES[0];
}

export interface SensorSample {
  t: number;
  probeId: ProbeId;
  value: number | null;
}

export interface SensorBucket {
  t: number;
  end: number;
  probeId: ProbeId;
  mean: number | null;
  min: number | null;
  max: number | null;
  count: number;
  outOfRangeCount: number;
  partial: boolean;
}

export interface SensorEvent {
  id: string;
  type: 'door' | 'offline';
  start: number;
  end: number;
  label: string;
}

export interface SensorDemoConfig {
  baselineOffset: number;
  volatility: number;
  doorStartedAt: number | null;
  doorUntil: number | null;
  offlineStartedAt: number | null;
  offlineUntil: number | null;
}

export const DEFAULT_DEMO: SensorDemoConfig = {
  baselineOffset: 0,
  volatility: 1,
  doorStartedAt: null,
  doorUntil: null,
  offlineStartedAt: null,
  offlineUntil: null,
};

export function demoEvents(demo: SensorDemoConfig): SensorEvent[] {
  const events: SensorEvent[] = [];
  if (
    demo.doorStartedAt !== null &&
    demo.doorUntil !== null &&
    demo.doorUntil > demo.doorStartedAt
  ) {
    events.push({
      id: `door-${demo.doorStartedAt}`,
      type: 'door',
      start: demo.doorStartedAt,
      end: demo.doorUntil,
      label: '开门升温',
    });
  }
  if (
    demo.offlineStartedAt !== null &&
    demo.offlineUntil !== null &&
    demo.offlineUntil > demo.offlineStartedAt
  ) {
    events.push({
      id: `offline-${demo.offlineStartedAt}`,
      type: 'offline',
      start: demo.offlineStartedAt,
      end: demo.offlineUntil,
      label: '设备离线',
    });
  }
  return events;
}

interface HistoricalEventSeed {
  type: 'door' | 'offline';
  hour: number;
  minute: number;
  durationMin: number;
  label: string;
}

const HISTORICAL_EVENT_SEEDS: HistoricalEventSeed[] = [
  { type: 'offline', hour: 3, minute: 15, durationMin: 12, label: '设备离线 12 分钟' },
  { type: 'door', hour: 9, minute: 30, durationMin: 10, label: '开门升温 10 分钟' },
  { type: 'door', hour: 15, minute: 45, durationMin: 8, label: '开门升温 8 分钟' },
];

export function historicalEvents(range: { start: number; end: number }): SensorEvent[] {
  const events: SensorEvent[] = [];
  const cursor = new Date(range.start);
  cursor.setHours(0, 0, 0, 0);

  while (cursor.getTime() < range.end) {
    const dayStart = cursor.getTime();
    for (const seed of HISTORICAL_EVENT_SEEDS) {
      const start = dayStart + seed.hour * HOUR + seed.minute * MINUTE;
      const end = start + seed.durationMin * MINUTE;
      if (end > range.start && start < range.end) {
        events.push({
          id: `${seed.type}-${start}`,
          type: seed.type,
          start,
          end,
          label: seed.label,
        });
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return events;
}

/**
 * 传感器数值模型：确定性低频波动 + 可注入的开门/离线事件。
 * 历史与实时共用同一个值函数，保证同口径。
 */
export function valueAt(
  ts: number,
  probe: Probe,
  demo: SensorDemoConfig,
  events: SensorEvent[],
): number | null {
  const offline = events.some(
    (event) => event.type === 'offline' && ts >= event.start && ts < event.end,
  );
  if (offline) return null;

  const t = ts / SECOND;
  const daily = Math.sin((t / 86400) * Math.PI * 2 + probe.phase) * 0.32;
  const slow = Math.sin((t / 2100) * Math.PI * 2 + probe.phase * 1.7) * 0.22;
  const fast =
    (hashNumber(ts, probe.phase * 1000) / 4294967296 - 0.5) *
    0.16 *
    demo.volatility;

  let value = probe.base + demo.baselineOffset + daily + slow + fast;

  for (const event of events) {
    if (event.type !== 'door' || ts < event.start) continue;
    const ramp = Math.min(1, (ts - event.start) / (30 * SECOND));
    const open = ts <= event.end;
    const decay = open ? 1 : Math.exp(-(ts - event.end) / (3 * MINUTE));
    value += 3.9 * ramp * decay;
  }

  return Math.round(clamp(value, -10, 20) * 10) / 10;
}

export function generateLiveBackfill(
  now: number,
  windowSec: number,
  samplingSec: number,
  demo: SensorDemoConfig,
  events: SensorEvent[],
): SensorSample[] {
  const end = floorToStep(now, samplingSec);
  const stepMs = samplingSec * SECOND;
  const start = end - windowSec * SECOND + stepMs;
  const samples: SensorSample[] = [];

  for (let t = start; t <= end; t += stepMs) {
    for (const probe of PROBES) {
      samples.push({
        t,
        probeId: probe.id,
        value: valueAt(t, probe, demo, events),
      });
    }
  }

  return samples;
}

export interface SensorLiveEngine {
  samples: SensorSample[];
  events: SensorEvent[];
  now: number;
  lastAt: number;
  windowSec: number;
  samplingSec: number;
  demo: SensorDemoConfig;
}

export interface SensorLiveSnapshot {
  samples: SensorSample[];
  events: SensorEvent[];
  now: number;
  lastAt: number;
}

export function createSensorLiveEngine(
  now: number,
  windowSec: number,
  samplingSec: number,
  demo: SensorDemoConfig,
): SensorLiveEngine {
  const events = demoEvents(demo);
  const end = floorToStep(now, samplingSec);
  return {
    samples: generateLiveBackfill(end, windowSec, samplingSec, demo, events),
    events,
    now: end,
    lastAt: end,
    windowSec,
    samplingSec,
    demo,
  };
}

export function advanceSensorLiveEngine(
  engine: SensorLiveEngine,
  now: number,
  demo: SensorDemoConfig,
): void {
  engine.demo = demo;
  engine.events = demoEvents(demo);

  const stepMs = engine.samplingSec * SECOND;
  const end = floorToStep(now, engine.samplingSec);
  if (end <= engine.lastAt) return;

  const cutoff = end - engine.windowSec * SECOND;

  if (end - engine.lastAt > engine.windowSec * SECOND) {
    engine.samples = generateLiveBackfill(
      end,
      engine.windowSec,
      engine.samplingSec,
      demo,
      engine.events,
    );
    engine.now = end;
    engine.lastAt = end;
    return;
  }

  for (let t = engine.lastAt + stepMs; t <= end; t += stepMs) {
    for (const probe of PROBES) {
      engine.samples.push({
        t,
        probeId: probe.id,
        value: valueAt(t, probe, demo, engine.events),
      });
    }
  }

  engine.samples = engine.samples.filter((sample) => sample.t > cutoff);
  engine.now = end;
  engine.lastAt = end;
}

export function snapshotSensorEngine(engine: SensorLiveEngine): SensorLiveSnapshot {
  return {
    samples: engine.samples.slice(),
    events: engine.events.slice(),
    now: engine.now,
    lastAt: engine.lastAt,
  };
}

export interface SensorHistoryResult {
  buckets: SensorBucket[];
  events: SensorEvent[];
  bucketSec: number;
  range: { start: number; end: number };
}

export function aggregateSensorHistory(
  range: { start: number; end: number },
  bucketSec: number,
  demo: SensorDemoConfig = DEFAULT_DEMO,
): SensorHistoryResult {
  const start = floorToStep(range.start, bucketSec);
  const end = Math.max(start + SECOND, range.end);
  const events = historicalEvents({ start, end });
  const bucketMs = bucketSec * SECOND;
  const sourceMs = SOURCE_RESOLUTION_SEC * SECOND;
  const buckets: SensorBucket[] = [];

  for (let bucketStart = start; bucketStart < end; bucketStart += bucketMs) {
    const bucketEnd = Math.min(bucketStart + bucketMs, end);
    const partial = bucketEnd - bucketStart < bucketMs;

    for (const probe of PROBES) {
      let sum = 0;
      let count = 0;
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      let outOfRangeCount = 0;

      for (let t = bucketStart; t < bucketEnd; t += sourceMs) {
        const value = valueAt(t, probe, demo, events);
        if (value === null) continue;
        sum += value;
        count += 1;
        min = Math.min(min, value);
        max = Math.max(max, value);
        if (value < TEMP_MIN || value > TEMP_MAX) outOfRangeCount += 1;
      }

      const mean = count > 0 ? Math.round((sum / count) * 10) / 10 : null;
      buckets.push({
        t: bucketStart,
        end: bucketEnd,
        probeId: probe.id,
        mean,
        min: count > 0 ? Math.round(min * 10) / 10 : null,
        max: count > 0 ? Math.round(max * 10) / 10 : null,
        count,
        outOfRangeCount,
        partial,
      });
    }
  }

  return {
    buckets,
    events,
    bucketSec,
    range: { start, end },
  };
}

export interface SensorKpiCurrent {
  value: number | null;
  at: number | null;
}

export interface SensorKpis {
  current: Record<ProbeId, SensorKpiCurrent>;
  max: number | null;
  min: number | null;
  outOfRangeSec: number;
  onlineCount: number;
  coveredCount: number;
}

function emptyCurrent(): Record<ProbeId, SensorKpiCurrent> {
  return {
    'cold-a': { value: null, at: null },
    'cold-b': { value: null, at: null },
    'return-air': { value: null, at: null },
  };
}

export function computeSensorKpis(
  input:
    | {
        mode: 'live';
        samples: SensorSample[];
        samplingSec: number;
        now: number;
      }
    | {
        mode: 'history';
        buckets: SensorBucket[];
        bucketSec: number;
      },
): SensorKpis {
  const current = emptyCurrent();
  let max: number | null = null;
  let min: number | null = null;
  let outOfRangeSec = 0;
  let onlineCount = 0;
  let coveredCount = 0;

  if (input.mode === 'live') {
    const outMap = new Map<number, boolean>();
    for (const sample of input.samples) {
      const slot = current[sample.probeId];
      if (slot.at === null || sample.t > slot.at) {
        slot.at = sample.t;
        slot.value = sample.value;
      }
      if (sample.value === null) continue;
      max = max === null ? sample.value : Math.max(max, sample.value);
      min = min === null ? sample.value : Math.min(min, sample.value);
      if (sample.value < TEMP_MIN || sample.value > TEMP_MAX) {
        outMap.set(sample.t, true);
      }
    }
    outOfRangeSec = outMap.size * input.samplingSec;

    for (const probe of PROBES) {
      const slot = current[probe.id];
      if (
        slot.value !== null &&
        slot.at !== null &&
        slot.at >= input.now - input.samplingSec * 2 * SECOND
      ) {
        onlineCount += 1;
      }
    }
    coveredCount = onlineCount;
  } else {
    const covered = new Set<ProbeId>();
    for (const bucket of input.buckets) {
      const slot = current[bucket.probeId];
      if (slot.at === null || bucket.t >= slot.at) {
        slot.at = bucket.t;
        slot.value = bucket.mean;
      }
      if (bucket.mean !== null) covered.add(bucket.probeId);
      if (bucket.max !== null) {
        max = max === null ? bucket.max : Math.max(max, bucket.max);
      }
      if (bucket.min !== null) {
        min = min === null ? bucket.min : Math.min(min, bucket.min);
      }
    }

    const outByBucket = new Map<number, number>();
    for (const bucket of input.buckets) {
      outByBucket.set(
        bucket.t,
        Math.max(outByBucket.get(bucket.t) ?? 0, bucket.outOfRangeCount),
      );
    }
    for (const count of outByBucket.values()) {
      outOfRangeSec += count * SOURCE_RESOLUTION_SEC;
    }
    coveredCount = covered.size;
    onlineCount = coveredCount;
  }

  return {
    current,
    max,
    min,
    outOfRangeSec,
    onlineCount,
    coveredCount,
  };
}

export function sensorEventRange(events: SensorEvent[]): SensorEvent[] {
  return [...events].sort((a, b) => b.start - a.start);
}

export type SensorAlertKind = 'door' | 'offline' | 'out-of-range';

export interface SensorAlert {
  id: string;
  kind: SensorAlertKind;
  start: number;
  end: number;
  title: string;
  detail: string;
  ongoing: boolean;
}

interface OutOfRangeAccumulator {
  start: number;
  last: number;
  end: number;
  probeIds: Set<ProbeId>;
  count: number;
  min: number;
  max: number;
}

function outOfRangeText(min: number, max: number): string {
  if (max > TEMP_MAX && min < TEMP_MIN) {
    return `${formatAlertNumber(min)}–${formatAlertNumber(max)} °C`;
  }
  if (max > TEMP_MAX) return `峰值 ${formatAlertNumber(max)} °C`;
  return `低至 ${formatAlertNumber(min)} °C`;
}

function formatAlertNumber(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}

function mergeOutOfRange(
  current: OutOfRangeAccumulator,
  next: {
    end: number;
    probeIds: Set<ProbeId>;
    count: number;
    min: number;
    max: number;
  },
): void {
  current.last = Math.max(current.last, next.end);
  current.end = Math.max(current.end, next.end);
  current.count += next.count;
  current.min = Math.min(current.min, next.min);
  current.max = Math.max(current.max, next.max);
  for (const probeId of next.probeIds) current.probeIds.add(probeId);
}

function finishOutOfRange(
  current: OutOfRangeAccumulator,
  alerts: SensorAlert[],
): void {
  const names = [...current.probeIds]
    .map((id) => probeById(id).name)
    .join('、');
  alerts.push({
    id: `out-of-range-${current.start}`,
    kind: 'out-of-range',
    start: current.start,
    end: current.end,
    title: '温度越界',
    detail: `${names} · ${outOfRangeText(current.min, current.max)} · ${current.count} 个样本`,
    ongoing: false,
  });
}

/**
 * 事件与告警共用一条时间线：开门/离线来自事件，越界来自实际样本。
 * 历史区间会把事件裁剪到显示范围内，避免出现窗口外的时间。
 */
export function buildSensorAlerts(
  input:
    | {
        mode: 'live';
        samples: SensorSample[];
        samplingSec: number;
        now: number;
        events: SensorEvent[];
        range: { start: number; end: number };
      }
    | {
        mode: 'history';
        buckets: SensorBucket[];
        bucketSec: number;
        events: SensorEvent[];
        range: { start: number; end: number };
      },
): SensorAlert[] {
  const alerts: SensorAlert[] = [];

  if (input.mode === 'live') {
    const stepMs = input.samplingSec * SECOND;
    const byTime = new Map<
      number,
      { probeIds: Set<ProbeId>; count: number; min: number; max: number }
    >();

    for (const sample of input.samples) {
      if (sample.value === null) continue;
      if (sample.value >= TEMP_MIN && sample.value <= TEMP_MAX) continue;
      const entry = byTime.get(sample.t) ?? {
        probeIds: new Set<ProbeId>(),
        count: 0,
        min: Number.POSITIVE_INFINITY,
        max: Number.NEGATIVE_INFINITY,
      };
      entry.probeIds.add(sample.probeId);
      entry.count += 1;
      entry.min = Math.min(entry.min, sample.value);
      entry.max = Math.max(entry.max, sample.value);
      byTime.set(sample.t, entry);
    }

    const times = [...byTime.keys()].sort((a, b) => a - b);
    let current: OutOfRangeAccumulator | null = null;

    for (const t of times) {
      const entry = byTime.get(t);
      if (!entry) continue;
      if (current && t - current.last <= stepMs * 1.5) {
        mergeOutOfRange(current, { end: t, ...entry });
      } else {
        if (current) finishOutOfRange(current, alerts);
        current = {
          start: t,
          last: t,
          end: t,
          probeIds: new Set(entry.probeIds),
          count: entry.count,
          min: entry.min,
          max: entry.max,
        };
      }
    }
    if (current) {
      finishOutOfRange(current, alerts);
      const latest = alerts[alerts.length - 1];
      latest.ongoing = input.now - current.last <= stepMs * 2;
    }
  } else {
    const bucketMs = input.bucketSec * SECOND;
    const byStart = new Map<
      number,
      {
        end: number;
        probeIds: Set<ProbeId>;
        count: number;
        min: number;
        max: number;
      }
    >();

    for (const bucket of input.buckets) {
      if (bucket.outOfRangeCount <= 0) continue;
      const entry = byStart.get(bucket.t) ?? {
        end: bucket.end,
        probeIds: new Set<ProbeId>(),
        count: 0,
        min: Number.POSITIVE_INFINITY,
        max: Number.NEGATIVE_INFINITY,
      };
      entry.end = Math.max(entry.end, bucket.end);
      entry.probeIds.add(bucket.probeId);
      entry.count += bucket.outOfRangeCount;
      if (bucket.min !== null) entry.min = Math.min(entry.min, bucket.min);
      if (bucket.max !== null) entry.max = Math.max(entry.max, bucket.max);
      byStart.set(bucket.t, entry);
    }

    const times = [...byStart.keys()].sort((a, b) => a - b);
    let current: OutOfRangeAccumulator | null = null;

    for (const t of times) {
      const entry = byStart.get(t);
      if (!entry) continue;
      if (current && t - current.last <= bucketMs * 1.5) {
        mergeOutOfRange(current, entry);
      } else {
        if (current) finishOutOfRange(current, alerts);
        current = {
          start: t,
          last: t,
          end: entry.end,
          probeIds: new Set(entry.probeIds),
          count: entry.count,
          min: entry.min,
          max: entry.max,
        };
      }
    }
    if (current) finishOutOfRange(current, alerts);
  }

  for (const event of input.events) {
    const start = Math.max(event.start, input.range.start);
    const end = Math.min(event.end, input.range.end);
    if (end <= start) continue;
    alerts.push({
      id: `event-${event.id}-${input.mode}`,
      kind: event.type,
      start,
      end,
      title: event.type === 'door' ? '开门升温' : '设备离线',
      detail:
        event.type === 'door'
          ? '冷门开启 · 回温后按 3 分钟时间常数回落'
          : '数据缺口 · 折线断点，不补 0',
      ongoing:
        input.mode === 'live' &&
        input.now >= start &&
        input.now < end,
    });
  }

  return alerts.sort((a, b) => {
    if (a.ongoing !== b.ongoing) return a.ongoing ? -1 : 1;
    return b.start - a.start;
  });
}
