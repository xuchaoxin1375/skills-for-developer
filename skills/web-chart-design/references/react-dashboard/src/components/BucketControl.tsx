import { useId, useMemo } from 'react';
import { bucketLabel, formatInt, type BucketMode } from '../lib/time';
import { SegmentedControl } from './SegmentedControl';
import { TimeValueControl } from './TimeValueControl';

export function BucketControl({
  mode,
  onModeChange,
  bucketSec,
  manualBucketSec,
  onManualChange,
  optionsSec,
  pointCount,
  targetPoints,
  maxPoints,
  disabled = false,
  allowCustom = false,
  minBucketSec,
  maxBucketSec,
}: {
  mode: BucketMode;
  onModeChange: (mode: BucketMode) => void;
  bucketSec: number;
  manualBucketSec: number;
  onManualChange: (sec: number) => void | string | null;
  optionsSec: number[];
  pointCount: number;
  targetPoints: number;
  maxPoints: number;
  disabled?: boolean;
  allowCustom?: boolean;
  minBucketSec?: number;
  maxBucketSec?: number;
}) {
  const options = useMemo(() => {
    const values = new Set([...optionsSec, manualBucketSec]);
    return [...values]
      .filter((value) => Number.isFinite(value) && value > 0)
      .sort((a, b) => a - b);
  }, [optionsSec, manualBucketSec]);

  const autoHintId = useId();
  const tooMany = pointCount > 300;
  const overBudget = pointCount > maxPoints;

  return (
    <div className={disabled ? 'opacity-50' : undefined}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <SegmentedControl
          label="聚合粒度"
          value={mode}
          options={[
            {
              value: 'auto',
              label: '自动',
              title: '按选中范围与图表宽度自动匹配桶宽',
            },
            {
              value: 'manual',
              label: '手动',
              title: '锁定桶宽；范围变化时只提示桶数，不自动改桶',
            },
          ]}
          onChange={(value) =>
            onModeChange(value === 'manual' ? 'manual' : 'auto')
          }
          ariaLabel="聚合粒度模式"
          disabled={disabled}
        />

        {mode === 'manual' ? (
          allowCustom ? (
            <TimeValueControl
              label="桶宽"
              valueSec={manualBucketSec}
              onChange={(sec) => {
                const message = onManualChange(sec);
                return typeof message === 'string' ? message : null;
              }}
              minSec={minBucketSec ?? Math.min(...optionsSec, manualBucketSec)}
              maxSec={maxBucketSec ?? Math.max(...optionsSec, manualBucketSec)}
              presets={options.map((value) => ({
                sec: value,
                label: bucketLabel(value),
              }))}
              ariaLabel="聚合桶宽"
              hintSuffix="手动锁定"
              disabled={disabled}
            />
          ) : (
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="whitespace-nowrap text-[11px] font-medium text-slate-500">
                  桶宽
                </span>
                <select
                  aria-label="聚合桶宽"
                  value={manualBucketSec}
                  disabled={disabled}
                  onChange={(event) =>
                    onManualChange(Number(event.target.value))
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] text-slate-700 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed"
                >
                  {options.map((value) => (
                    <option key={value} value={value}>
                      {bucketLabel(value)}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[10px] text-slate-500">
                手动锁定，不随区间变化
              </span>
            </div>
          )
        ) : (
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="whitespace-nowrap text-[11px] font-medium text-slate-500">
                桶宽
              </span>
              <output
                aria-live="polite"
                aria-atomic="true"
                aria-describedby={autoHintId}
                title="自动模式按选中区间与图表宽度选择标准桶宽"
                className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-dashed border-indigo-200 bg-indigo-50/60 px-2.5"
              >
                <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                  {bucketLabel(bucketSec)}
                </span>
                <span className="text-[10px] font-medium text-indigo-600">
                  自动
                </span>
              </output>
            </div>
            <span id={autoHintId} className="text-[10px] text-slate-500">
              随选中范围自动调整
            </span>
          </div>
        )}

        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-baseline gap-1.5">
            <span className="whitespace-nowrap text-[11px] font-medium text-slate-500">
              桶数
            </span>
            <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
              {formatInt(pointCount)}
            </span>
          </div>
          <span className="text-[10px] text-slate-500">
            目标约 {formatInt(targetPoints)} 桶
          </span>
        </div>
      </div>

      {overBudget ? (
        <p className="mt-1.5 text-[10px] font-medium text-red-600" role="alert">
          当前 {formatInt(pointCount)} 个桶，超过 {formatInt(maxPoints)}{' '}
          个桶的渲染上限；请增大桶宽或缩小范围。
        </p>
      ) : tooMany ? (
        <p className="mt-1.5 text-[10px] font-medium text-amber-600" role="status">
          当前 {formatInt(pointCount)} 个桶，超过 300 个桶的交互预警；
          {mode === 'manual'
            ? '可增大桶宽或切回自动。'
            : '可缩小范围或增大桶宽。'}
        </p>
      ) : null}
    </div>
  );
}
