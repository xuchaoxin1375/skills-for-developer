import { useState } from 'react';
import {
  SECOND,
  floorToStep,
  formatDateTime,
  fromDateTimeInput,
  toDateTimeInput,
  type TimeRange,
} from '../lib/time';
import { ActionButton } from './ActionButton';

const DEFAULT_PRESETS = [
  { label: '最近 1 小时', sec: 60 * 60 },
  { label: '最近 6 小时', sec: 6 * 60 * 60 },
  { label: '最近 24 小时', sec: 24 * 60 * 60 },
];

export function DateTimeRange({
  value,
  onApply,
  error,
  maxRangeSec,
  precisionSec = 1,
  presets = DEFAULT_PRESETS,
}: {
  value: TimeRange;
  onApply: (range: TimeRange) => string | null;
  error?: string | null;
  maxRangeSec: number;
  precisionSec?: number;
  presets?: Array<{ label: string; sec: number }>;
}) {
  const [startText, setStartText] = useState(() => toDateTimeInput(value.start));
  const [endText, setEndText] = useState(() => toDateTimeInput(value.end));
  const [localError, setLocalError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const maxText = toDateTimeInput(now);
  const minText = toDateTimeInput(now - maxRangeSec * SECOND);

  const apply = (range: TimeRange) => {
    const start = fromDateTimeInput(toDateTimeInput(range.start));
    const end = fromDateTimeInput(toDateTimeInput(range.end));
    if (start === null || end === null) {
      setLocalError('请填写完整的开始和结束时间。');
      return;
    }
    if (start >= end) {
      setLocalError('结束时间必须晚于开始时间。');
      return;
    }
    const duration = (end - start) / SECOND;
    if (duration < precisionSec) {
      setLocalError('时间范围太短，至少需要 ' + precisionSec + ' 秒。');
      return;
    }
    if (duration > maxRangeSec) {
      setLocalError('时间范围超过保留期，请缩小范围。');
      return;
    }
    const message = onApply({ start, end });
    if (message) setLocalError(message);
    else setLocalError(null);
  };

  const applyPreset = (sec: number) => {
    const end = floorToStep(Date.now(), precisionSec);
    const start = end - sec * SECOND;
    setStartText(toDateTimeInput(start));
    setEndText(toDateTimeInput(end));
    const message = onApply({ start, end });
    if (message) setLocalError(message);
    else setLocalError(null);
  };

  const message = localError ?? error ?? null;

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-ui font-medium text-slate-500">日期时间区间</span>
        <div className="flex flex-wrap items-center gap-1">
          {presets.map((preset) => (
            <button
              key={preset.sec}
              type="button"
              onClick={() => applyPreset(preset.sec)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-ui font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-700"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <span className="text-caption text-slate-500">
          历史数据保留最近 24 小时；结束时间按右界不含处理
        </span>
      </div>

      <div className="mt-1.5 grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-center">
        <input
          type="datetime-local"
          step={precisionSec}
          value={startText}
          min={minText}
          max={maxText}
          aria-label="开始日期时间"
          onChange={(event) => setStartText(event.target.value)}
          className="h-10 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-input text-slate-700 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
        />
        <span className="hidden text-center text-ui text-slate-500 sm:block">→</span>
        <input
          type="datetime-local"
          step={precisionSec}
          value={endText}
          min={minText}
          max={maxText}
          aria-label="结束日期时间"
          onChange={(event) => setEndText(event.target.value)}
          className="h-10 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-input text-slate-700 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
        />
        <ActionButton
          variant="primary"
          size="xs"
          onClick={() => {
            const start = fromDateTimeInput(startText);
            const end = fromDateTimeInput(endText);
            if (start !== null && end !== null) apply({ start, end });
          }}
        >
          应用区间
        </ActionButton>
      </div>

      {message ? (
        <p className="mt-1 text-caption font-medium text-amber-800" role="alert">
          {message}
        </p>
      ) : null}
      <p className="mt-1 text-caption text-slate-500">
        应用后回显实际首尾时间；当前显示 {formatDateTime(value.start)} ~{' '}
        {formatDateTime(value.end)}
      </p>
    </div>
  );
}
