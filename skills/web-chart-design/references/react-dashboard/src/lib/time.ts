export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** 标准聚合桶档位（秒）。与 skill 的 time-series 参考保持一致。 */
export const BUCKET_TIERS_SEC = [
  1, 5, 10, 30, 60, 300, 900, 1800, 3600, 7200, 10800, 21600, 43200,
  86400, 172800, 604800, 2592000, 7776000, 31536000,
] as const;

export type BucketMode = 'auto' | 'manual';

export interface TimeRange {
  start: number;
  end: number;
}

export interface ZoomState {
  start: number;
  end: number;
}

export const FULL_ZOOM: ZoomState = { start: 0, end: 100 };

const compactNumber = new Intl.NumberFormat('zh-CN', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const integerNumber = new Intl.NumberFormat('zh-CN');

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatInt(value: number): string {
  return integerNumber.format(Math.round(value));
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) < 10000) return integerNumber.format(Math.round(value));
  return compactNumber.format(value);
}

export function formatDecimal(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits).replace(/\.0+$/, '');
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '—';
  if (sec >= DAY / SECOND) return `${formatDecimal(sec / (DAY / SECOND))} 天`;
  if (sec >= HOUR / SECOND) return `${formatDecimal(sec / (HOUR / SECOND))} 小时`;
  if (sec >= MINUTE / SECOND) return `${formatDecimal(sec / (MINUTE / SECOND))} 分钟`;
  return `${formatDecimal(sec)} 秒`;
}

export function bucketLabel(sec: number): string {
  return `${formatDuration(sec)}/桶`;
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(digits)}%`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatTime(ts: number, withSeconds = false): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}${withSeconds ? `:${pad2(d.getSeconds())}` : ''}`;
}

export function formatMonthDay(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatDateTime(ts: number, withSeconds = true): string {
  return `${formatDate(ts)} ${formatTime(ts, withSeconds)}`;
}

export function formatShortDateTime(ts: number, withSeconds = true): string {
  return `${formatMonthDay(ts)} ${formatTime(ts, withSeconds)}`;
}

export function toDateTimeInput(ts: number): string {
  return `${formatDate(ts)}T${formatTime(ts, true)}`;
}

export function fromDateTimeInput(value: string): number | null {
  if (!value) return null;
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) ? ts : null;
}

export function sameLocalDay(a: number, b: number): boolean {
  return formatDate(a) === formatDate(b);
}

/**
 * 标签格式：短窗口显示时分秒，跨天或长窗口带日期。
 * 长跨度显示 MM-DD，避免同一屏里只有时分导致跨天误读。
 */
export function formatAxisTime(ts: number, spanSec: number, bucketSec: number, crossDay = false): string {
  const dayThreshold = DAY / SECOND;
  if (spanSec >= 2 * dayThreshold) return formatMonthDay(ts);
  if (spanSec >= dayThreshold || crossDay) {
    return `${formatMonthDay(ts)} ${formatTime(ts, false)}`;
  }
  if (bucketSec < 60) return formatTime(ts, true);
  return formatTime(ts, false);
}

export function formatTooltipTime(ts: number, withSeconds = true): string {
  return formatShortDateTime(ts, withSeconds);
}

export function floorToStep(ts: number, stepSec: number): number {
  const stepMs = Math.max(1, stepSec) * SECOND;
  if (stepSec >= 60) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    const midnight = d.getTime();
    return midnight + Math.floor((ts - midnight) / stepMs) * stepMs;
  }
  return Math.floor(ts / stepMs) * stepMs;
}

export function ceilToStep(ts: number, stepSec: number): number {
  const floored = floorToStep(ts, stepSec);
  return floored === ts ? ts : floored + stepSec * SECOND;
}

export function alignRange(range: TimeRange, bucketSec: number): TimeRange {
  const step = Math.max(1, bucketSec);
  const start = floorToStep(range.start, step);
  let end = ceilToStep(range.end, step);
  if (end <= start) end = start + step * SECOND;
  return { start, end };
}

export function rangeDurationSec(range: TimeRange): number {
  return Math.max(0, (range.end - range.start) / SECOND);
}

export function countPoints(durationSec: number, bucketSec: number): number {
  if (!Number.isFinite(durationSec) || !Number.isFinite(bucketSec) || bucketSec <= 0) return 0;
  return Math.max(1, Math.ceil(durationSec / bucketSec));
}

export function targetPointsForWidth(widthPx: number): number {
  if (!Number.isFinite(widthPx) || widthPx <= 0) return 120;
  return clamp(Math.round(widthPx / 5), 60, 200);
}

/**
 * 自动桶宽：按目标点数从标准档位里选，并带上滞回。
 * 手动覆盖和显示裁剪不在这里处理。
 */
export function pickAutoBucket(
  durationSec: number,
  targetPoints: number,
  minBucketSec: number,
  previousBucketSec?: number | null,
): number {
  const safeDuration = Math.max(minBucketSec, durationSec);
  const target = Math.max(20, targetPoints);
  const min = Math.max(1, minBucketSec);
  const raw = Math.max(min, safeDuration / target);
  let index = BUCKET_TIERS_SEC.findIndex((tier) => tier >= raw);
  if (index < 0) index = BUCKET_TIERS_SEC.length - 1;
  let chosen = Math.max(min, BUCKET_TIERS_SEC[index]);

  if (previousBucketSec && previousBucketSec >= min) {
    const points = safeDuration / previousBucketSec;
    if (points >= target * 0.8 && points <= target * 1.25 && points <= 300) {
      chosen = previousBucketSec;
    }
  }

  while (safeDuration / chosen > 300 && index < BUCKET_TIERS_SEC.length - 1) {
    index += 1;
    chosen = Math.max(min, BUCKET_TIERS_SEC[index]);
  }

  if (safeDuration / chosen < 20 && index > 0) {
    const finer = Math.max(min, BUCKET_TIERS_SEC[index - 1]);
    if (safeDuration / finer <= 300) chosen = finer;
  }

  return Math.max(min, chosen);
}

export function formatAxisCount(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (Math.abs(value) >= 10000) return `${formatDecimal(value / 10000)}万`;
  if (Math.abs(value) >= 1000) return `${formatDecimal(value / 1000)}k`;
  return String(Math.round(value));
}

export function formatLatency(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}
