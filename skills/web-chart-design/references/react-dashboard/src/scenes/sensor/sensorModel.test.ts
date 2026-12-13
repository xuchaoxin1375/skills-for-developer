import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO,
  PROBES,
  SOURCE_RESOLUTION_SEC,
  aggregateSensorHistory,
  buildSensorAlerts,
  computeSensorKpis,
  demoEvents,
  valueAt,
  type SensorBucket,
  type SensorSample,
} from './sensorModel';

const at = (
  hour: number,
  minute: number,
  second = 0,
): number => new Date(2026, 0, 1, hour, minute, second).getTime();

describe('传感器历史聚合', () => {
  it('按桶宽生成完整桶，并保持每个探头的样本数', () => {
    const range = { start: at(10, 0), end: at(10, 5) };
    const result = aggregateSensorHistory(range, 60);

    expect(result.range).toEqual(range);
    expect(result.buckets).toHaveLength(5 * PROBES.length);
    expect(result.buckets.every((bucket) => bucket.count === 12)).toBe(true);
    expect(result.buckets.every((bucket) => bucket.partial === false)).toBe(
      true,
    );

    for (const probe of PROBES) {
      const rows = result.buckets.filter(
        (bucket) => bucket.probeId === probe.id,
      );
      expect(rows).toHaveLength(5);
      expect(
        rows.reduce((sum, bucket) => sum + bucket.count, 0),
      ).toBe((5 * 60) / SOURCE_RESOLUTION_SEC);
      for (const bucket of rows) {
        expect(bucket.mean).not.toBeNull();
        expect(bucket.mean ?? 0).toBeGreaterThan(0);
        expect(bucket.mean ?? 0).toBeLessThan(12);
      }
    }
  });

  it('区间末桶标记为 partial，样本数按实际覆盖计算', () => {
    const result = aggregateSensorHistory(
      { start: at(10, 0), end: at(10, 1, 30) },
      60,
    );
    const last = result.buckets.filter(
      (bucket) => bucket.t === at(10, 1),
    );
    expect(last).toHaveLength(PROBES.length);
    expect(last.every((bucket) => bucket.partial === true)).toBe(true);
    expect(last.every((bucket) => bucket.count === 6)).toBe(true);
  });
});

describe('传感器数值与 KPI', () => {
  it('离线事件返回 null，不补 0', () => {
    const demo = {
      ...DEFAULT_DEMO,
      offlineStartedAt: at(10, 0),
      offlineUntil: at(10, 1),
    };
    const events = demoEvents(demo);
    expect(
      valueAt(at(10, 0, 30), PROBES[0], demo, events),
    ).toBeNull();
    expect(
      valueAt(at(10, 1, 30), PROBES[0], demo, events),
    ).not.toBeNull();
  });

  it('实时 KPI 按唯一样本时间折算越界时长', () => {
    const samples: SensorSample[] = [];
    const timestamps = [at(10, 0, 0), at(10, 0, 5)];
    for (const t of timestamps) {
      samples.push({ t, probeId: 'cold-a', value: 9.1 });
      samples.push({ t, probeId: 'cold-b', value: 4.5 });
      samples.push({ t, probeId: 'return-air', value: 5.2 });
    }

    const kpis = computeSensorKpis({
      mode: 'live',
      samples,
      samplingSec: 5,
      now: at(10, 0, 5),
    });

    expect(kpis.max).toBe(9.1);
    expect(kpis.min).toBe(4.5);
    expect(kpis.outOfRangeSec).toBe(10);
    expect(kpis.onlineCount).toBe(3);
    expect(kpis.current['cold-a'].value).toBe(9.1);
  });
});

describe('事件与告警', () => {
  it('合并连续越界样本，并与开门事件共用时间线', () => {
    const now = at(10, 0, 10);
    const samples: SensorSample[] = [
      { t: at(10, 0, 0), probeId: 'cold-a', value: 8.8 },
      { t: at(10, 0, 0), probeId: 'cold-b', value: 4.2 },
      { t: at(10, 0, 0), probeId: 'return-air', value: 5.1 },
      { t: at(10, 0, 5), probeId: 'cold-a', value: 9.4 },
      { t: at(10, 0, 5), probeId: 'cold-b', value: 4.3 },
      { t: at(10, 0, 5), probeId: 'return-air', value: 5.2 },
    ];
    const demo = {
      ...DEFAULT_DEMO,
      doorStartedAt: at(10, 0),
      doorUntil: at(10, 0, 20),
    };
    const alerts = buildSensorAlerts({
      mode: 'live',
      samples,
      samplingSec: 5,
      now,
      events: demoEvents(demo),
      range: { start: at(9, 59), end: now },
    });

    const outOfRange = alerts.find((alert) => alert.kind === 'out-of-range');
    expect(outOfRange).toBeDefined();
    expect(outOfRange?.detail).toContain('冷藏区 A');
    expect(outOfRange?.detail).toContain('9.4');
    expect(outOfRange?.ongoing).toBe(true);

    const door = alerts.find((alert) => alert.kind === 'door');
    expect(door).toBeDefined();
    expect(door?.start).toBe(at(10, 0));
    // 实时窗口的右界就是 now，事件超过窗口的部分会被裁剪。
    expect(door?.end).toBe(at(10, 0, 10));
  });

  it('历史桶越界按连续桶合并，并在窗口边界裁剪事件', () => {
    const bucket = (
      t: number,
      outOfRangeCount: number,
      min: number,
      max: number,
    ): SensorBucket => ({
      t,
      end: t + 60_000,
      probeId: 'cold-a',
      mean: max,
      min,
      max,
      count: 12,
      outOfRangeCount,
      partial: false,
    });

    const alerts = buildSensorAlerts({
      mode: 'history',
      buckets: [
        bucket(at(10, 0), 2, 7.8, 8.4),
        bucket(at(10, 1), 1, 7.9, 8.2),
        bucket(at(10, 5), 0, 4.1, 5.0),
      ],
      bucketSec: 60,
      events: [],
      range: { start: at(9, 30), end: at(11, 0) },
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('out-of-range');
    expect(alerts[0].start).toBe(at(10, 0));
    expect(alerts[0].end).toBe(at(10, 2));
    expect(alerts[0].detail).toContain('3 个样本');
  });
});
