import { describe, expect, it } from 'vitest';
import {
  alignRange,
  ceilToStep,
  countPoints,
  floorToStep,
  formatAxisTime,
  formatDuration,
  pickAutoBucket,
  rangeDurationSec,
  targetPointsForWidth,
} from './time';

const at = (
  hour: number,
  minute: number,
  second = 0,
  millisecond = 0,
): number => new Date(2026, 0, 1, hour, minute, second, millisecond).getTime();

describe('时间对齐', () => {
  it('按秒/分钟/小时向下取整', () => {
    expect(floorToStep(at(10, 23, 45, 500), 30)).toBe(at(10, 23, 30));
    expect(floorToStep(at(10, 23, 45, 500), 300)).toBe(at(10, 20));
    expect(floorToStep(at(10, 23, 45, 500), 3600)).toBe(at(10, 0));
  });

  it('ceilToStep 对齐到下一个桶，已对齐时保持不变', () => {
    expect(ceilToStep(at(10, 23, 45, 500), 30)).toBe(at(10, 24));
    expect(ceilToStep(at(10, 24), 30)).toBe(at(10, 24));
  });

  it('alignRange 同时对齐首尾，并按右界不含处理', () => {
    const range = alignRange(
      { start: at(10, 23, 45, 500), end: at(10, 26, 10) },
      60,
    );
    expect(range).toEqual({ start: at(10, 23), end: at(10, 27) });
    expect(rangeDurationSec(range)).toBe(240);
  });

  it('countPoints 至少返回 1，并按上取整', () => {
    expect(countPoints(60, 30)).toBe(2);
    expect(countPoints(61, 30)).toBe(3);
    expect(countPoints(0, 30)).toBe(1);
  });
});

describe('目标点数与自动桶宽', () => {
  it('按宽度估算目标点并在 60–200 之间收敛', () => {
    expect(targetPointsForWidth(1000)).toBe(200);
    expect(targetPointsForWidth(100)).toBe(60);
    expect(targetPointsForWidth(0)).toBe(120);
  });

  it('从标准档位选择覆盖目标的桶宽', () => {
    expect(pickAutoBucket(3600, 120, 5)).toBe(30);
    expect(pickAutoBucket(21600, 120, 5)).toBe(300);
    expect(pickAutoBucket(60, 120, 5)).toBe(5);
  });

  it('滞回会保留仍在目标区间内的旧桶宽', () => {
    expect(pickAutoBucket(3600, 100, 5, 30)).toBe(30);
    expect(pickAutoBucket(3600, 100, 5, 5)).toBe(60);
  });
});

describe('时间格式', () => {
  it('短窗口显示时分，跨天带日期', () => {
    expect(formatAxisTime(at(10, 23, 45), 300, 5, false)).toBe('10:23:45');
    expect(formatAxisTime(at(10, 23, 45), 3600, 60, false)).toBe('10:23');
    expect(formatAxisTime(at(10, 23, 45), 3600, 60, true)).toBe('01-01 10:23');
  });

  it('持续时间使用中文单位', () => {
    expect(formatDuration(5)).toBe('5 秒');
    expect(formatDuration(90)).toBe('1.5 分钟');
    expect(formatDuration(7200)).toBe('2 小时');
  });
});
