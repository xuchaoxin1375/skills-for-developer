import {
  DAY,
  SECOND,
  clamp,
  countPoints,
  floorToStep,
  type TimeRange,
} from '../../lib/time';
import { hashNumber, mulberry32 } from '../../lib/random';

export type StatusClass = '2xx' | '3xx' | '4xx' | '5xx';

export const STATUS_CLASSES: StatusClass[] = ['2xx', '3xx', '4xx', '5xx'];

export const STATUS_LABELS: Record<StatusClass, string> = {
  '2xx': '2xx 成功',
  '3xx': '3xx 跳转',
  '4xx': '4xx 客户端错误',
  '5xx': '5xx 服务端错误',
};

export const STATUS_COLORS: Record<StatusClass, string> = {
  '2xx': '#0d9488',
  '3xx': '#0ea5e9',
  '4xx': '#f59e0b',
  '5xx': '#ef4444',
};

/** 轴名与轴标签用深一档色阶，保证 12px 文字对白底 ≥4.5:1；轴线与系列仍用 STATUS_COLORS。 */
export const STATUS_TEXT_COLORS: Record<StatusClass, string> = {
  '2xx': '#0f766e',
  '3xx': '#0369a1',
  '4xx': '#b45309',
  '5xx': '#b91c1c',
};

export const STORAGE_KEY = 'web-chart-design:request-log:v1';
export const LOG_RETENTION_SEC = 24 * 60 * 60;

export const LOG_WINDOW_PRESETS_SEC = [
  10,
  30,
  90,
  5 * 60,
  15 * 60,
  30 * 60,
  60 * 60,
  6 * 60 * 60,
];
export const LOG_HISTORY_PRESETS_SEC = [
  15 * 60,
  60 * 60,
  6 * 60 * 60,
  24 * 60 * 60,
];
export const LOG_BUCKET_PRESETS_SEC = [5, 10, 30, 60, 300, 900, 1800, 3600];
export const LOG_HISTORY_MIN_BUCKET_SEC = 5;
export const MAX_LOG_BUCKETS = 180;
export const SPLIT_ROW_GAP = 14;
const SPLIT_TOP = 10;
const SPLIT_SLIDER_SPACE = 46;

export function splitRowHeight(columns = 1): number {
  return columns === 2 ? 150 : 110;
}

export function requestLogSplitHeight(
  statusCount: number,
  showP95: boolean,
  columns = 1,
  showX = false,
): number {
  const items = Math.max(1, statusCount) + (showP95 ? 1 : 0);
  const rows = Math.ceil(items / Math.max(1, columns));
  return (
    SPLIT_TOP +
    rows * splitRowHeight(columns) +
    Math.max(0, rows - 1) * SPLIT_ROW_GAP +
    (showX ? 22 : 0) +
    SPLIT_SLIDER_SPACE
  );
}
export const MAX_BUCKET_SEC = LOG_BUCKET_PRESETS_SEC[LOG_BUCKET_PRESETS_SEC.length - 1];
export const DEFAULT_WINDOW_SEC = 15 * 60;
export const DEFAULT_BUCKET_SEC = 30;
export const MAX_LOG_ENTRIES = 60;
export const P95_TARGET_MS = 1500;

/**
 * 延迟直方图边界（毫秒）。分桶比存全量样本更省内存，
 * P95 用桶内线性插值近似；这是监控面板的常用取舍。
 */
export const LATENCY_BOUNDS_MS = [
  50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000,
  8000, 12000, 20000, 30000,
] as const;

export const LATENCY_BIN_COUNT = LATENCY_BOUNDS_MS.length;

export type LatencyHistogram = number[];

export function emptyHistogram(): LatencyHistogram {
  return new Array(LATENCY_BIN_COUNT).fill(0);
}

export function histogramIndex(ms: number): number {
  const value = Math.max(0, ms);
  for (let index = 0; index < LATENCY_BOUNDS_MS.length; index += 1) {
    if (value < LATENCY_BOUNDS_MS[index]) return index;
  }
  return LATENCY_BIN_COUNT - 1;
}

export function addHistogram(
  target: LatencyHistogram,
  source: LatencyHistogram,
): void {
  for (let index = 0; index < LATENCY_BIN_COUNT; index += 1) {
    target[index] += source[index] ?? 0;
  }
}

export function sumHistograms(histograms: LatencyHistogram[]): LatencyHistogram {
  const total = emptyHistogram();
  for (const histogram of histograms) addHistogram(total, histogram);
  return total;
}

/**
 * 直方图分位数：找到目标计数所在的桶，再在桶内线性插值。
 * 输入为空时返回 null，避免 KPI 显示 0 ms。
 */
export function percentileFromHistogram(
  histogram: LatencyHistogram,
  percentile: number,
): number | null {
  let total = 0;
  for (const count of histogram) total += count;
  if (total <= 0) return null;

  const p = clamp(percentile, 0, 1);
  const target = Math.max(1e-9, total * p);
  let cumulative = 0;

  for (let index = 0; index < LATENCY_BIN_COUNT; index += 1) {
    const count = histogram[index] ?? 0;
    if (count <= 0) continue;
    if (cumulative + count >= target) {
      const lower = index === 0 ? 0 : LATENCY_BOUNDS_MS[index - 1];
      const upper = LATENCY_BOUNDS_MS[index];
      const fraction = (target - cumulative) / count;
      return lower + (upper - lower) * fraction;
    }
    cumulative += count;
  }

  return LATENCY_BOUNDS_MS[LATENCY_BIN_COUNT - 1];
}

export type StatusCounts = Record<StatusClass, number>;

export function emptyStatusCounts(): StatusCounts {
  return { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
}

export function addStatusCounts(target: StatusCounts, source: StatusCounts): void {
  for (const status of STATUS_CLASSES) target[status] += source[status];
}

export function totalStatusCounts(counts: StatusCounts): number {
  let total = 0;
  for (const status of STATUS_CLASSES) total += counts[status];
  return total;
}

export interface LogSecond {
  t: number;
  counts: StatusCounts;
  histogram: LatencyHistogram;
}

export interface RequestLogDemoConfig {
  trafficMultiplier: number;
  errorStartedAt: number | null;
  errorUntil: number | null;
  latencyStartedAt: number | null;
  latencyUntil: number | null;
}

export const DEFAULT_LOG_DEMO: RequestLogDemoConfig = {
  trafficMultiplier: 1,
  errorStartedAt: null,
  errorUntil: null,
  latencyStartedAt: null,
  latencyUntil: null,
};

function isActive(start: number | null, end: number | null, ts: number): boolean {
  return start !== null && end !== null && ts >= start && ts < end;
}

function statusWeights(
  errorActive: boolean,
  latencyActive: boolean,
): Array<{ value: StatusClass; weight: number }> {
  if (errorActive) {
    return [
      { value: '2xx', weight: 0.73 },
      { value: '3xx', weight: 0.02 },
      { value: '4xx', weight: 0.04 },
      { value: '5xx', weight: 0.21 },
    ];
  }
  if (latencyActive) {
    return [
      { value: '2xx', weight: 0.985 },
      { value: '3xx', weight: 0.005 },
      { value: '4xx', weight: 0.008 },
      { value: '5xx', weight: 0.002 },
    ];
  }
  return [
    { value: '2xx', weight: 0.99 },
    { value: '3xx', weight: 0.004 },
    { value: '4xx', weight: 0.005 },
    { value: '5xx', weight: 0.001 },
  ];
}

function pickStatus(
  roll: number,
  weights: Array<{ value: StatusClass; weight: number }>,
): StatusClass {
  let cursor = roll;
  for (const entry of weights) {
    cursor -= entry.weight;
    if (cursor <= 0) return entry.value;
  }
  return weights[weights.length - 1]?.value ?? '2xx';
}

function baseRps(ts: number): number {
  const t = ts / SECOND;
  const daily = 1 + 0.18 * Math.sin((t / (DAY / SECOND)) * Math.PI * 2 + 0.6);
  const slow = 1 + 0.06 * Math.sin((t / 420) * Math.PI * 2);
  const jitter = 0.94 + (hashNumber(ts, 17) / 4294967296) * 0.12;
  return 34 * daily * slow * jitter;
}

function sampleLatency(
  rng: () => number,
  status: StatusClass,
  errorActive: boolean,
  latencyActive: boolean,
): number {
  const baseMedian =
    status === '5xx' ? 900 : status === '4xx' ? 120 : status === '3xx' ? 55 : 85;
  let median = baseMedian;
  let sigma = status === '5xx' ? 0.85 : 0.55;

  if (latencyActive) {
    median *= 2.8;
    sigma *= 1.2;
  }
  if (errorActive && status === '5xx') median *= 1.35;

  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const normal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(Math.PI * 2 * u2);
  return clamp(median * Math.exp(sigma * normal), 15, 30000);
}

export function generateLogSecond(
  ts: number,
  demo: RequestLogDemoConfig,
): LogSecond {
  const errorActive = isActive(demo.errorStartedAt, demo.errorUntil, ts);
  const latencyActive = isActive(demo.latencyStartedAt, demo.latencyUntil, ts);
  const weights = statusWeights(errorActive, latencyActive);
  const rng = mulberry32(hashNumber(ts, 0x51ed270b));
  const count = Math.max(
    1,
    Math.round(baseRps(ts) * Math.max(0.1, demo.trafficMultiplier)),
  );
  const counts = emptyStatusCounts();
  const histogram = emptyHistogram();

  for (let index = 0; index < count; index += 1) {
    const status = pickStatus(rng(), weights);
    counts[status] += 1;
    const latency = sampleLatency(rng, status, errorActive, latencyActive);
    histogram[histogramIndex(latency)] += 1;
  }

  return { t: ts, counts, histogram };
}

const LOG_PATHS: Array<{ value: string; weight: number }> = [
  { value: '/v1/orders', weight: 0.2 },
  { value: '/v1/orders/:id', weight: 0.17 },
  { value: '/v1/products', weight: 0.16 },
  { value: '/v1/search', weight: 0.12 },
  { value: '/v1/cart', weight: 0.1 },
  { value: '/v1/auth/token', weight: 0.07 },
  { value: '/v1/users/me', weight: 0.06 },
  { value: '/healthz', weight: 0.05 },
  { value: '/v1/payments', weight: 0.04 },
  { value: '/v1/reports/daily', weight: 0.03 },
];

const HTTP_METHODS: Array<{ value: string; weight: number }> = [
  { value: 'GET', weight: 0.63 },
  { value: 'POST', weight: 0.22 },
  { value: 'PUT', weight: 0.07 },
  { value: 'PATCH', weight: 0.03 },
  { value: 'DELETE', weight: 0.05 },
];

function pickWeightedValue<T>(
  rng: () => number,
  entries: Array<{ value: T; weight: number }>,
): T {
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  let cursor = rng() * total;
  for (const entry of entries) {
    cursor -= entry.weight;
    if (cursor <= 0) return entry.value;
  }
  return entries[entries.length - 1]?.value as T;
}

export interface LogEntry {
  id: string;
  t: number;
  method: string;
  path: string;
  status: number;
  statusClass: StatusClass;
  latencyMs: number;
}

function statusCodeFor(
  rng: () => number,
  statusClass: StatusClass,
): number {
  const codes: Record<StatusClass, number[]> = {
    '2xx': [200, 200, 200, 201, 204],
    '3xx': [304, 301, 302, 307],
    '4xx': [400, 401, 404, 404, 429],
    '5xx': [500, 502, 503, 504],
  };
  const list = codes[statusClass];
  return list[Math.floor(rng() * list.length)] ?? list[0] ?? 200;
}

export function makeLogEntries(
  ts: number,
  demo: RequestLogDemoConfig,
  count = 2,
): LogEntry[] {
  const errorActive = isActive(demo.errorStartedAt, demo.errorUntil, ts);
  const latencyActive = isActive(demo.latencyStartedAt, demo.latencyUntil, ts);
  const weights = statusWeights(errorActive, latencyActive);
  const rng = mulberry32(hashNumber(ts, 0xa53c9e1));
  const entries: LogEntry[] = [];

  for (let index = 0; index < count; index += 1) {
    const statusClass = pickStatus(rng(), weights);
    const status = statusCodeFor(rng, statusClass);
    const latencyMs = sampleLatency(rng, statusClass, errorActive, latencyActive);
    entries.push({
      id: `${ts}-${index}`,
      t: ts,
      method: pickWeightedValue(rng, HTTP_METHODS),
      path: pickWeightedValue(rng, LOG_PATHS),
      status,
      statusClass,
      latencyMs,
    });
  }

  return entries;
}

export interface RequestLogLiveEngine {
  slots: LogSecond[];
  entries: LogEntry[];
  now: number;
  lastAt: number;
  windowSec: number;
  demo: RequestLogDemoConfig;
}

export interface RequestLogLiveSnapshot {
  slots: LogSecond[];
  entries: LogEntry[];
  now: number;
  lastAt: number;
}

const EXTRA_HISTORY_SEC = MAX_BUCKET_SEC;

export function createRequestLogLiveEngine(
  now: number,
  windowSec: number,
  demo: RequestLogDemoConfig,
): RequestLogLiveEngine {
  const end = floorToStep(now, 1);
  const start = end - (windowSec + EXTRA_HISTORY_SEC) * SECOND;
  const slots: LogSecond[] = [];

  for (let ts = start; ts <= end; ts += SECOND) {
    slots.push(generateLogSecond(ts, demo));
  }

  const entries: LogEntry[] = [];
  const entryStart = end - 29 * SECOND;
  for (let ts = entryStart; ts <= end; ts += SECOND) {
    entries.push(...makeLogEntries(ts, demo));
  }

  return {
    slots,
    entries: entries.slice(-MAX_LOG_ENTRIES),
    now: end,
    lastAt: end,
    windowSec,
    demo,
  };
}

export function advanceRequestLogLiveEngine(
  engine: RequestLogLiveEngine,
  now: number,
  demo: RequestLogDemoConfig,
): void {
  engine.demo = demo;
  const end = floorToStep(now, 1);
  if (end <= engine.lastAt) return;

  const retentionSec = engine.windowSec + EXTRA_HISTORY_SEC;
  if (end - engine.lastAt > retentionSec * SECOND) {
    const fresh = createRequestLogLiveEngine(end, engine.windowSec, demo);
    engine.slots = fresh.slots;
    engine.entries = fresh.entries;
    engine.now = fresh.now;
    engine.lastAt = fresh.lastAt;
    return;
  }

  for (let ts = engine.lastAt + SECOND; ts <= end; ts += SECOND) {
    engine.slots.push(generateLogSecond(ts, demo));
    engine.entries.push(...makeLogEntries(ts, demo));
  }

  const cutoff = end - retentionSec * SECOND;
  engine.slots = engine.slots.filter((slot) => slot.t > cutoff);
  engine.entries = engine.entries.slice(-MAX_LOG_ENTRIES);
  engine.now = end;
  engine.lastAt = end;
}

export function snapshotRequestLogEngine(
  engine: RequestLogLiveEngine,
): RequestLogLiveSnapshot {
  return {
    slots: engine.slots.slice(),
    entries: engine.entries.slice(),
    now: engine.now,
    lastAt: engine.lastAt,
  };
}

export interface LogBucket {
  t: number;
  /** 实际参与聚合的起点（历史区间首桶可能晚于 t）。 */
  coveredStart: number;
  end: number;
  counts: StatusCounts;
  histogram: LatencyHistogram;
  total: number;
  p50: number | null;
  p95: number | null;
  p99: number | null;
  partial: boolean;
  elapsedSec: number;
  /** 历史区间首/末桶的裁剪原因；实时桶为 null。 */
  edge: 'start' | 'end' | 'both' | null;
}

export interface LogWindowResult {
  buckets: LogBucket[];
  range: { start: number; end: number };
  total: number;
  counts: StatusCounts;
  successCount: number;
  error5xx: number;
  successRate: number;
  p50: number | null;
  p95: number | null;
  p99: number | null;
  rps: number;
}

export function isValidLogCombination(
  windowSec: number,
  bucketSec: number,
): boolean {
  return (
    Number.isFinite(windowSec) &&
    Number.isFinite(bucketSec) &&
    bucketSec > 0 &&
    bucketSec <= windowSec &&
    countPoints(windowSec, bucketSec) <= MAX_LOG_BUCKETS
  );
}

export function fitLogBucketSec(
  windowSec: number,
  bucketSec: number,
): number {
  if (isValidLogCombination(windowSec, bucketSec)) return bucketSec;
  const fallback = LOG_BUCKET_PRESETS_SEC.find((value) =>
    isValidLogCombination(windowSec, value),
  );
  return fallback ?? LOG_BUCKET_PRESETS_SEC[LOG_BUCKET_PRESETS_SEC.length - 1];
}

/**
 * 把秒级槽聚合成展示桶。当前秒未走完的桶标记 partial，
 * 图表用半透明柱和“收集中”提示，不把它当成完整桶。
 */
export function aggregateRequestLog(
  slots: LogSecond[],
  now: number,
  windowSec: number,
  bucketSec: number,
): LogWindowResult {
  const bucketMs = bucketSec * SECOND;
  const end = Math.max(1, now);
  const lastStart = floorToStep(end, bucketSec);
  const count = Math.max(1, Math.ceil(windowSec / bucketSec));
  const firstStart = lastStart - (count - 1) * bucketMs;
  const buckets: LogBucket[] = [];

  for (let index = 0; index < count; index += 1) {
    const t = firstStart + index * bucketMs;
    const bucketEnd = Math.min(t + bucketMs, end);
    buckets.push({
      t,
      coveredStart: t,
      end: bucketEnd,
      counts: emptyStatusCounts(),
      histogram: emptyHistogram(),
      total: 0,
      p50: null,
      p95: null,
      p99: null,
      partial: t + bucketMs > end,
      elapsedSec: Math.min(bucketSec, Math.max(0, (end - t) / SECOND)),
      edge: null,
    });
  }

  for (const slot of slots) {
    if (slot.t < firstStart || slot.t >= end) continue;
    const index = Math.floor((slot.t - firstStart) / bucketMs);
    const bucket = buckets[index];
    if (!bucket) continue;
    addStatusCounts(bucket.counts, slot.counts);
    addHistogram(bucket.histogram, slot.histogram);
    bucket.total += totalStatusCounts(slot.counts);
  }

  const counts = emptyStatusCounts();
  const histogram = emptyHistogram();
  let total = 0;

  for (const bucket of buckets) {
    addStatusCounts(counts, bucket.counts);
    addHistogram(histogram, bucket.histogram);
    total += bucket.total;
    bucket.p50 = percentileFromHistogram(bucket.histogram, 0.5);
    bucket.p95 = percentileFromHistogram(bucket.histogram, 0.95);
    bucket.p99 = percentileFromHistogram(bucket.histogram, 0.99);
  }

  const spanSec = Math.max(1, (end - firstStart) / SECOND);

  return {
    buckets,
    range: { start: firstStart, end },
    total,
    counts,
    successCount: counts['2xx'],
    error5xx: counts['5xx'],
    successRate: total > 0 ? counts['2xx'] / total : 0,
    p50: percentileFromHistogram(histogram, 0.5),
    p95: percentileFromHistogram(histogram, 0.95),
    p99: percentileFromHistogram(histogram, 0.99),
    rps: total / spanSec,
  };
}

export function emptyLogWindowResult(range: TimeRange): LogWindowResult {
  return {
    buckets: [],
    range,
    total: 0,
    counts: emptyStatusCounts(),
    successCount: 0,
    error5xx: 0,
    successRate: 0,
    p50: null,
    p95: null,
    p99: null,
    rps: 0,
  };
}

/**
 * 历史区间聚合：按 1 秒源数据生成并聚合到桶。
 * 区间首/末桶按实际覆盖秒数标记 partial，不把裁剪桶当完整桶。
 */
export function aggregateRequestLogRange(
  range: TimeRange,
  bucketSec: number,
  demo: RequestLogDemoConfig,
): LogWindowResult {  const bucketMs = bucketSec * SECOND;
  const firstStart = floorToStep(range.start, bucketSec);
  const count = Math.max(1, Math.ceil((range.end - firstStart) / bucketMs));
  const buckets: LogBucket[] = [];

  for (let index = 0; index < count; index += 1) {
    const t = firstStart + index * bucketMs;
    const nominalEnd = t + bucketMs;
    const bucketEnd = Math.min(nominalEnd, range.end);
    const coveredStart = Math.max(t, range.start);
    const edgeStart = t < range.start;
    const edgeEnd = bucketEnd < nominalEnd;
    const edge = edgeStart && edgeEnd
      ? 'both'
      : edgeStart
        ? 'start'
        : edgeEnd
          ? 'end'
          : null;
    const bucket: LogBucket = {
      t,
      coveredStart,
      end: bucketEnd,
      counts: emptyStatusCounts(),
      histogram: emptyHistogram(),
      total: 0,
      p50: null,
      p95: null,
      p99: null,
      partial: edge !== null,
      elapsedSec: Math.max(0, (bucketEnd - coveredStart) / SECOND),
      edge,
    };

    for (let ts = coveredStart; ts < bucketEnd; ts += SECOND) {
      const slot = generateLogSecond(ts, demo);
      addStatusCounts(bucket.counts, slot.counts);
      addHistogram(bucket.histogram, slot.histogram);
      bucket.total += totalStatusCounts(slot.counts);
    }

    bucket.p50 = percentileFromHistogram(bucket.histogram, 0.5);
    bucket.p95 = percentileFromHistogram(bucket.histogram, 0.95);
    bucket.p99 = percentileFromHistogram(bucket.histogram, 0.99);
    buckets.push(bucket);
  }

  const counts = emptyStatusCounts();
  const histogram = emptyHistogram();
  let total = 0;

  for (const bucket of buckets) {
    addStatusCounts(counts, bucket.counts);
    addHistogram(histogram, bucket.histogram);
    total += bucket.total;
  }

  const spanSec = Math.max(1, (range.end - range.start) / SECOND);

  return {
    buckets,
    range: { start: range.start, end: range.end },
    total,
    counts,
    successCount: counts['2xx'],
    error5xx: counts['5xx'],
    successRate: total > 0 ? counts['2xx'] / total : 0,
    p50: percentileFromHistogram(histogram, 0.5),
    p95: percentileFromHistogram(histogram, 0.95),
    p99: percentileFromHistogram(histogram, 0.99),
    rps: total / spanSec,
  };
}
