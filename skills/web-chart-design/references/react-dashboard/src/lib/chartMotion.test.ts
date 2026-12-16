import { describe, expect, it } from 'vitest';
import {
  defaultChartDisplaySettings,
  findSeriesTop,
  isChartMotionActive,
  normalizeChartDisplaySettings,
  normalizeLineWidth,
  raiseSeriesData,
} from './chartMotion';

describe('chart display settings', () => {
  it('默认值与 HTML 参考稿一致，并在减少动态效果时关闭动画', () => {
    expect(defaultChartDisplaySettings()).toEqual({
      smooth: true,
      showSymbol: true,
      lineWidth: 1,
      animation: true,
      animationStyle: 'drop',
      splitShowX: false,
      wheelAdjust: false,
      wheelStep: 0.8,
    });
    expect(defaultChartDisplaySettings(true).animation).toBe(false);
    expect(normalizeChartDisplaySettings(null, true).animation).toBe(false);
  });

  it('规范化线宽到 1–5、0.5 步长并保留有效旧设置', () => {
    expect(normalizeLineWidth(0)).toBe(1);
    expect(normalizeLineWidth(9)).toBe(5);
    expect(normalizeLineWidth(2.26)).toBe(2.5);
    expect(normalizeLineWidth('3')).toBe(1);

    expect(
      normalizeChartDisplaySettings({
        smooth: false,
        showSymbol: false,
        lineWidth: 3.5,
        animation: false,
        animationStyle: 'fade',
        splitShowX: true,
        wheelAdjust: true,
        wheelStep: 0.65,
      }),
    ).toEqual({
      smooth: false,
      showSymbol: false,
      lineWidth: 3.5,
      animation: false,
      animationStyle: 'fade',
      splitShowX: true,
      wheelAdjust: true,
      wheelStep: 0.65,
    });
  });

  it('滚轮步长限制在 0.5–0.95、0.05 步长', () => {
    expect(normalizeChartDisplaySettings({ wheelStep: 0.01 }).wheelStep).toBe(0.5);
    expect(normalizeChartDisplaySettings({ wheelStep: 2 }).wheelStep).toBe(0.95);
    expect(normalizeChartDisplaySettings({ wheelStep: 0.83 }).wheelStep).toBe(0.85);
    expect(normalizeChartDisplaySettings({ wheelStep: 'x' }).wheelStep).toBe(0.8);
  });

  it('旧存档缺少动画样式时回退到落线，非法样式不会写入', () => {
    const normalized = normalizeChartDisplaySettings({
      animation: true,
      animationStyle: 'spin',
    });
    expect(normalized.animationStyle).toBe('drop');
    expect(normalized.animation).toBe(true);
  });

  it('有效动画同时受用户开关与系统 reduce 偏好约束', () => {
    expect(isChartMotionActive({ animation: true }, false)).toBe(true);
    expect(isChartMotionActive({ animation: true }, true)).toBe(false);
    expect(isChartMotionActive({ animation: false }, false)).toBe(false);
  });
});

describe('drop entry data helpers', () => {
  it('识别时间元组、对象值与普通数字中的最大值', () => {
    expect(
      findSeriesTop([
        { value: [1000, 4.2], mean: 4.2 },
        { value: [2000, 5.8], mean: 5.8 },
        { value: [3000, null] },
      ]),
    ).toBe(5.8);
    expect(findSeriesTop([12, null, 30, Number.NaN])).toBe(30);
    expect(
      findSeriesTop([
        { value: 8, itemStyle: { opacity: 0.45 } },
        { value: 15 },
      ]),
    ).toBe(15);
    expect(findSeriesTop([])).toBeNull();
  });

  it('落线只抬升数值，保留缺失值、时间戳与附加字段', () => {
    const source = [
      { value: [1000, 4.2], mean: 4.2, min: 4.1 },
      { value: [2000, 5.8], mean: 5.8, min: 5.5 },
      { value: [3000, null], mean: null, min: null },
    ];
    expect(raiseSeriesData(source, 5.8)).toEqual([
      { value: [1000, 5.8], mean: 4.2, min: 4.1 },
      { value: [2000, 5.8], mean: 5.8, min: 5.5 },
      { value: [3000, null], mean: null, min: null },
    ]);
    expect(raiseSeriesData([12, null, 30], 30)).toEqual([30, null, 30]);
    expect(
      raiseSeriesData(
        [
          { value: 8, itemStyle: { opacity: 0.45 } },
          { value: 15 },
        ],
        15,
      ),
    ).toEqual([
      { value: 15, itemStyle: { opacity: 0.45 } },
      { value: 15 },
    ]);
  });

  it('不可绘制或全为空值时保持原数组引用', () => {
    const empty = [null, null];
    expect(raiseSeriesData(empty)).toBe(empty);
    expect(raiseSeriesData('not-array')).toBe('not-array');
  });
});
