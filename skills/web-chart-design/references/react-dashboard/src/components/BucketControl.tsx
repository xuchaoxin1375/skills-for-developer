import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  bucketLabel,
  countPoints,
  formatInt,
} from '../lib/time';
import { cn } from '../lib/cn';
import { TimeValueControl } from './TimeValueControl';

function BucketLiveProgress({
  elapsedSec,
  totalSec,
}: {
  elapsedSec: number;
  totalSec: number;
}) {
  const total = Math.max(1, Math.round(totalSec));
  const elapsed = Math.max(0, Math.min(total, Math.round(elapsedSec)));
  const pct = Math.min(100, (elapsed / total) * 100);
  const fillRef = useRef<HTMLElement | null>(null);
  const previousRef = useRef(elapsed);

  useLayoutEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;
    const previous = previousRef.current;
    if (elapsed < previous) {
      // 满桶后归零进入下一桶：直接落位，不让进度条倒着扫回去。
      fill.style.transition = 'none';
      fill.style.width = `${pct}%`;
      void fill.offsetWidth;
      fill.style.transition = '';
    } else {
      fill.style.width = `${pct}%`;
    }
    previousRef.current = elapsed;
  }, [elapsed, pct]);

  return (
    <span
      className="bucket-live"
      role="progressbar"
      aria-label="末桶收集进度"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={elapsed}
      aria-valuetext={`${elapsed}/${total} 秒`}
      title="最后一个桶的收集进度；满桶后归零进入下一桶"
    >
      <span className="bucket-live-dot" aria-hidden="true" />
      <span className="bucket-live-label">末桶</span>
      <span className="bucket-live-track" aria-hidden="true">
        <i
          ref={fillRef}
          className="bucket-live-fill"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="bucket-live-text">
        {elapsed}/{total}
      </span>
    </span>
  );
}

/**
 * 聚合粒度控件：复刻单文件 HTML 参考稿的分组结构
 * 组头（聚合粒度 + 自动/手动）｜桶宽（数值 + 单位 + 分组预设）｜桶数（N / 目标约 N 桶）
 * 共享脚注放自动/手动说明与每桶样本数；实时末桶进度用独立胶囊常驻显示。
 */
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
  minBucketSec = 1,
  sourceSec = 1,
  durationSec,
  liveProgress = null,
}: {
  mode: 'auto' | 'manual';
  onModeChange: (mode: 'auto' | 'manual') => void;
  bucketSec: number;
  manualBucketSec: number;
  onManualChange: (sec: number) => void | string | null;
  optionsSec: number[];
  pointCount: number;
  targetPoints: number;
  maxPoints: number;
  disabled?: boolean;
  minBucketSec?: number;
  sourceSec?: number;
  durationSec?: number;
  liveProgress?: { elapsedSec: number; totalSec: number } | null;
}) {
  const hintId = useId();
  const warnId = useId();
  const [inputError, setInputError] = useState<string | null>(null);
  const [comboResetKey, setComboResetKey] = useState(0);
  const currentBucketSec = mode === 'manual' ? manualBucketSec : bucketSec;
  const duration =
    typeof durationSec === 'number' &&
    Number.isFinite(durationSec) &&
    durationSec > 0
      ? durationSec
      : Math.max(currentBucketSec, bucketSec * Math.max(1, pointCount));

  const selectableOptions = useMemo(() => {
    const values = new Set<number>();
    const lowerBound = Math.max(minBucketSec, sourceSec);
    for (const value of [
      ...optionsSec,
      bucketSec,
      manualBucketSec,
      currentBucketSec,
    ]) {
      if (!Number.isFinite(value) || value <= 0) continue;
      if (value < lowerBound - 1e-9) continue;
      if (value > duration + 1e-9) continue;
      if (countPoints(duration, value) > maxPoints) continue;
      values.add(value);
    }
    return [...values].sort((a, b) => a - b);
  }, [
    bucketSec,
    currentBucketSec,
    duration,
    manualBucketSec,
    maxPoints,
    minBucketSec,
    optionsSec,
    sourceSec,
  ]);

  const samples = Math.max(1, Math.round(bucketSec / sourceSec));
  const manualSamples = Math.max(1, Math.round(manualBucketSec / sourceSec));
  const sampleText = (count: number) =>
    sourceSec === 1
      ? `每桶 ${count} 个 1 秒样本`
      : `每桶 ${count} 个 ${sourceSec} 秒样本的均值`;

  let hint: string;
  if (mode === 'auto') {
    hint = '随选中范围自动调整 · 改桶宽即转手动';
    if (samples > 1) hint += ` · ${sampleText(samples)}`;
    if (
      pointCount < targetPoints * 0.8 &&
      Math.abs(bucketSec - sourceSec) < 1e-9
    ) {
      hint += ` · 受 ${sourceSec} 秒源分辨率限制`;
    }
  } else {
    hint = '手动锁定';
    if (manualSamples > 1) hint += ` · ${sampleText(manualSamples)}`;
  }

  const overBudget = pointCount > maxPoints;
  const budgetWarning = overBudget
    ? `当前 ${formatInt(pointCount)} 个桶，超过 ${formatInt(maxPoints)} 个桶的渲染上限；请增大桶宽或缩小范围。`
    : pointCount > 300
      ? `当前 ${formatInt(pointCount)} 个桶，超过 300 个桶的交互预警；${
          mode === 'manual'
            ? '可增大桶宽或切回自动。'
            : '可缩小范围或增大桶宽。'
        }`
      : pointCount <= 1
        ? '当前范围不足 2 个桶，仅 1 个桶；请缩小桶宽或增大窗口'
        : '';
  const warning = inputError || budgetWarning;

  const handleManualChange = (sec: number): string | null => {
    // 自动模式下改成当前同值不切手动（只切单位时尤其重要）。
    if (mode === 'auto' && sec === bucketSec) return null;
    const message = onManualChange(sec);
    return typeof message === 'string' && message ? message : null;
  };

  return (
    <div className={cn('bucket-group', disabled && 'opacity-50')}>
      <div className="bucket-row">
        <div className="bucket-item bucket-item-head">
          <span className="text-ui font-semibold text-slate-700">
            聚合粒度
          </span>
          <div
            className="bucket-mode-group"
            role="group"
            aria-label="聚合粒度模式"
            aria-describedby={hintId}
          >
            {(
              [
                ['auto', '自动'],
                ['manual', '手动'],
              ] as const
            ).map(([value, label]) => {
              const active = mode === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled}
                  title={
                    value === 'auto'
                      ? '按选中范围与图表宽度自动匹配桶宽'
                      : '锁定桶宽；范围变化时只提示桶数，不自动改桶'
                  }
                  onClick={() => {
                    setInputError(null);
                    setComboResetKey((current) => current + 1);
                    onModeChange(value);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <span className="bucket-divider" aria-hidden="true" />

        <TimeValueControl
          key={comboResetKey}
          label="桶宽"
          valueSec={currentBucketSec}
          onChange={handleManualChange}
          invalid={Boolean(inputError)}
          onError={setInputError}
          minSec={Math.max(minBucketSec, sourceSec)}
          maxSec={Math.max(duration, currentBucketSec)}
          presets={selectableOptions.map((value) => ({
            sec: value,
            label: bucketLabel(value),
          }))}
          ariaLabel="聚合桶宽"
          describedBy={`${hintId} ${warnId}`}
        />

        <span className="bucket-divider" aria-hidden="true" />

        <div className="bucket-item">
          <span className="bucket-label">桶数</span>
          <span className="bucket-readout">
            <span className="bucket-count">{formatInt(pointCount)}</span>
            <span className="bucket-readout-sep" aria-hidden="true">
              /
            </span>
            <span className="bucket-target">
              目标约 {formatInt(targetPoints)} 桶
            </span>
          </span>
        </div>
      </div>

      <div className="bucket-foot">
        {liveProgress ? (
          <BucketLiveProgress
            elapsedSec={liveProgress.elapsedSec}
            totalSec={liveProgress.totalSec}
          />
        ) : null}
        <p className="bucket-note" id={hintId}>
          {hint}
        </p>
      </div>
      <p className="bucket-warn" id={warnId} role="status">
        {warning}
      </p>
    </div>
  );
}
