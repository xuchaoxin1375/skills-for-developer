import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOG_DEMO,
  aggregateRequestLog,
  aggregateRequestLogRange,
  emptyHistogram,
  emptyStatusCounts,
  fitLogBucketSec,
  generateLogSecond,
  histogramIndex,
  isValidLogCombination,
  makeLogEntries,
  percentileFromHistogram,
  type LogSecond,
} from './requestLogModel';

const at = (
  hour: number,
  minute: number,
  second = 0,
): number => new Date(2026, 0, 1, hour, minute, second).getTime();

function histogramOf(values: number[]): number[] {
  const histogram = emptyHistogram();
  for (const value of values) histogram[histogramIndex(value)] += 1;
  return histogram;
}

describe('延迟直方图分位', () => {
  it('空直方图返回 null', () => {
    expect(percentileFromHistogram(emptyHistogram(), 0.95)).toBeNull();
  });

  it('同一桶内按目标计数线性插值', () => {
    const histogram = histogramOf(new Array(100).fill(120));
    expect(percentileFromHistogram(histogram, 0.5)).toBeCloseTo(125, 5);
    expect(percentileFromHistogram(histogram, 0.95)).toBeCloseTo(147.5, 5);
  });

  it('跨桶时分位落在目标计数所在桶', () => {
    const values = [
      ...new Array(949).fill(120),
      ...new Array(51).fill(900),
    ];
    const p95 = percentileFromHistogram(histogramOf(values), 0.95);
    expect(p95).not.toBeNull();
    expect(p95 ?? 0).toBeGreaterThan(750);
    expect(p95 ?? 0).toBeLessThan(1000);
  });
});

function makeSlot(
  t: number,
  shape: {
    success: number;
    clientError: number;
    serverError: number;
    latencyMs: number;
  },
): LogSecond {
  const counts = emptyStatusCounts();
  counts['2xx'] = shape.success;
  counts['4xx'] = shape.clientError;
  counts['5xx'] = shape.serverError;
  const total = shape.success + shape.clientError + shape.serverError;
  return {
    t,
    counts,
    histogram: histogramOf(new Array(total).fill(shape.latencyMs)),
  };
}

describe('请求日志窗口聚合', () => {
  it('聚合计数、当前桶和 P95', () => {
    const now = at(12, 0, 45);
    const slots: LogSecond[] = [];

    for (let second = 0; second < 30; second += 1) {
      slots.push(
        makeSlot(at(12, 0, second), {
          success: 10,
          clientError: 1,
          serverError: 0,
          latencyMs: 120,
        }),
      );
    }
    for (let second = 30; second < 45; second += 1) {
      slots.push(
        makeSlot(at(12, 0, second), {
          success: 8,
          clientError: 1,
          serverError: 2,
          latencyMs: 120,
        }),
      );
    }

    const result = aggregateRequestLog(slots, now, 60, 30);

    expect(result.range).toEqual({ start: at(12, 0), end: now });
    expect(result.buckets).toHaveLength(2);
    expect(result.buckets[0]?.total).toBe(330);
    expect(result.buckets[1]?.total).toBe(165);
    expect(result.buckets[1]?.partial).toBe(true);
    expect(result.buckets[1]?.elapsedSec).toBe(15);
    expect(result.total).toBe(495);
    expect(result.counts['2xx']).toBe(420);
    expect(result.counts['4xx']).toBe(45);
    expect(result.counts['5xx']).toBe(30);
    expect(result.successRate).toBeCloseTo(420 / 495, 5);
    expect(result.p95).toBeCloseTo(147.5, 5);
    expect(result.rps).toBeCloseTo(11, 5);
  });

  it('当前桶正好落在边界时标记为未满', () => {
    const now = at(12, 0, 30);
    const slots = Array.from({ length: 30 }, (_, index) =>
      makeSlot(at(12, 0, index), {
        success: 1,
        clientError: 0,
        serverError: 0,
        latencyMs: 120,
      }),
    );
    const result = aggregateRequestLog(slots, now, 60, 30);
    expect(result.buckets).toHaveLength(2);
    expect(result.buckets[1]?.partial).toBe(true);
    expect(result.buckets[1]?.elapsedSec).toBe(0);
  });
});

describe('请求日志历史区间聚合', () => {
  it('按起止区间生成桶，并标记区间首桶', () => {
    const result = aggregateRequestLogRange(
      { start: at(12, 0, 30), end: at(12, 2) },
      60,
      DEFAULT_LOG_DEMO,
    );

    expect(result.range).toEqual({
      start: at(12, 0, 30),
      end: at(12, 2),
    });
    expect(result.buckets).toHaveLength(2);
    expect(result.buckets[0]?.edge).toBe('start');
    expect(result.buckets[0]?.coveredStart).toBe(at(12, 0, 30));
    expect(result.buckets[0]?.elapsedSec).toBe(30);
    expect(result.buckets[1]?.edge).toBeNull();
    expect(result.buckets[1]?.elapsedSec).toBe(60);
    expect(result.total).toBeGreaterThan(0);
    expect(result.successRate).toBeGreaterThan(0.9);
    expect(result.p95).not.toBeNull();
  });

  it('区间末桶按实际覆盖秒数裁剪', () => {
    const result = aggregateRequestLogRange(
      { start: at(12, 0), end: at(12, 1, 30) },
      60,
      DEFAULT_LOG_DEMO,
    );

    expect(result.buckets).toHaveLength(2);
    expect(result.buckets[1]?.edge).toBe('end');
    expect(result.buckets[1]?.elapsedSec).toBe(30);
    expect(result.buckets[1]?.partial).toBe(true);
  });

  it('同一区间重复生成结果一致', () => {
    const range = { start: at(12, 0), end: at(12, 5) };
    const a = aggregateRequestLogRange(range, 30, DEFAULT_LOG_DEMO);
    const b = aggregateRequestLogRange(range, 30, DEFAULT_LOG_DEMO);
    expect(a).toEqual(b);
  });

  it('24 小时区间需要更粗的桶宽才能进入预算', () => {
    const day = 24 * 60 * 60;
    expect(isValidLogCombination(day, 300)).toBe(false);
    expect(isValidLogCombination(day, 900)).toBe(true);
  });
});

describe('日志模型', () => {
  it('相同秒生成相同的计数与直方图', () => {
    const a = generateLogSecond(at(12, 0, 0), DEFAULT_LOG_DEMO);
    const b = generateLogSecond(at(12, 0, 0), DEFAULT_LOG_DEMO);
    expect(a.counts).toEqual(b.counts);
    expect(a.histogram).toEqual(b.histogram);
    const total = Object.values(a.counts).reduce((sum, value) => sum + value, 0);
    expect(total).toBeGreaterThan(0);
    expect(a.histogram.reduce((sum, value) => sum + value, 0)).toBe(total);
  });

  it('抽样日志包含合法状态类与延迟', () => {
    const entries = makeLogEntries(at(12, 0, 0), DEFAULT_LOG_DEMO, 4);
    expect(entries).toHaveLength(4);
    for (const entry of entries) {
      expect(entry.latencyMs).toBeGreaterThan(0);
      expect(entry.status).toBeGreaterThanOrEqual(200);
      expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).toContain(entry.method);
    }
  });

  it('窗口/桶宽组合超过预算时自动降级桶宽', () => {
    expect(isValidLogCombination(900, 5)).toBe(true);
    expect(isValidLogCombination(3600, 5)).toBe(false);
    expect(isValidLogCombination(900, 3600)).toBe(false);
    expect(fitLogBucketSec(3600, 5)).toBe(30);
    expect(fitLogBucketSec(900, 5)).toBe(5);
  });
});
