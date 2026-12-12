import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../lib/time';
import { Icon } from './Icon';

export interface TimePreset {
  sec: number;
  label: string;
}

type Unit = 'sec' | 'min' | 'hour';

const UNIT_SECONDS: Record<Unit, number> = {
  sec: 1,
  min: 60,
  hour: 3600,
};

const UNIT_LABELS: Record<Unit, string> = {
  sec: '秒',
  min: '分钟',
  hour: '小时',
};

function formatValue(sec: number, unit: Unit): string {
  const value = sec / UNIT_SECONDS[unit];
  if (Number.isInteger(value)) return String(value);
  return value
    .toFixed(unit === 'hour' ? 2 : 1)
    .replace(/\.?0+$/, '');
}

function naturalUnit(sec: number): Unit {
  if (sec >= 3600 && sec % 3600 === 0) return 'hour';
  if (sec >= 60 && sec % 60 === 0) return 'min';
  return 'sec';
}

/**
 * 时间值组合控件：下拉预设 + 直接输入数值 + 单位切换。
 * 适合窗口、采样、桶宽这类既要有常用档位、又要允许精确输入的参数。
 */
export function TimeValueControl({
  label,
  valueSec,
  onChange,
  minSec,
  maxSec,
  presets,
  ariaLabel,
  hintSuffix = '可直接输入',
  disabled = false,
}: {
  label: string;
  valueSec: number;
  onChange: (sec: number) => string | null;
  minSec: number;
  maxSec: number;
  presets: TimePreset[];
  ariaLabel?: string;
  hintSuffix?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => formatValue(valueSec, naturalUnit(valueSec)));
  const [unit, setUnit] = useState<Unit>(() => naturalUnit(valueSec));
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [lastValueSec, setLastValueSec] = useState(valueSec);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // 外部值变化时同步文本；保留用户当前选择的单位，不强行切换。
  if (valueSec !== lastValueSec) {
    setLastValueSec(valueSec);
    setText(formatValue(valueSec, unit));
  }

  useEffect(() => {
    if (!open) return;
    const onDocument = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocument);
    return () => document.removeEventListener('mousedown', onDocument);
  }, [open]);

  const commit = (raw: string, nextUnit: Unit) => {
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('请输入大于 0 的数值');
      return;
    }
    const sec = Math.round(parsed * UNIT_SECONDS[nextUnit]);
    if (sec < minSec) {
      setError(`不能小于 ${formatDuration(minSec)}`);
      return;
    }
    if (sec > maxSec) {
      setError(`不能大于 ${formatDuration(maxSec)}`);
      return;
    }
    const message = onChange(sec);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setText(formatValue(sec, nextUnit));
    setOpen(false);
  };

  const applyPreset = (preset: TimePreset) => {
    const nextUnit: Unit =
      preset.sec >= 3600 && preset.sec % 3600 === 0
        ? 'hour'
        : preset.sec >= 60 && preset.sec % 60 === 0
          ? 'min'
          : 'sec';
    setUnit(nextUnit);
    setText(formatValue(preset.sec, nextUnit));
    commit(String(preset.sec / UNIT_SECONDS[nextUnit]), nextUnit);
  };

  const visiblePresets = presets.filter(
    (preset) => preset.sec >= minSec && preset.sec <= maxSec,
  );

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="whitespace-nowrap text-[11px] font-medium text-slate-500">
          {label}
        </span>
        <div
          ref={rootRef}
          className="relative flex items-center rounded-lg border border-slate-200 bg-white shadow-sm focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100"
        >
          <input
            type="text"
            inputMode="decimal"
            value={text}
            disabled={disabled}
            aria-label={ariaLabel ?? label}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-invalid={Boolean(error)}
            onChange={(event) => setText(event.target.value)}
            onFocus={(event) => event.target.select()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commit(text, unit);
              } else if (event.key === 'Escape') {
                setOpen(false);
              }
            }}
            onBlur={(event) => {
              if (open) return;
              if (rootRef.current?.contains(event.relatedTarget as Node)) {
                return;
              }
              commit(text, unit);
            }}
            className="w-14 bg-transparent px-2 py-1.5 text-[11px] text-slate-700 outline-none tabular-nums disabled:cursor-not-allowed disabled:text-slate-400"
          />
          <select
            aria-label={`${label}单位`}
            value={unit}
            disabled={disabled}
            onChange={(event) => {
              const nextUnit = event.target.value as Unit;
              const parsed = Number(text.replace(',', '.'));
              if (!Number.isFinite(parsed) || parsed <= 0) {
                setUnit(nextUnit);
                return;
              }
              const sec = Math.round(parsed * UNIT_SECONDS[unit]);
              const nextText = formatValue(sec, nextUnit);
              setUnit(nextUnit);
              setText(nextText);
              commit(nextText, nextUnit);
            }}
            className="border-l border-slate-200 bg-transparent py-1.5 pl-1 pr-0.5 text-[10px] text-slate-500 outline-none"
          >
            {(['sec', 'min', 'hour'] as const).map((value) => (
              <option key={value} value={value}>
                {UNIT_LABELS[value]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={`选择${label}预设`}
            aria-expanded={open}
            disabled={disabled}
            onClick={() => setOpen((current) => !current)}
            className="flex h-7 w-6 items-center justify-center text-slate-400 transition hover:text-indigo-600 disabled:cursor-not-allowed"
          >
            <Icon name="chevron-down" className="h-3.5 w-3.5" />
          </button>

          {open ? (
            <div
              role="listbox"
              aria-label={`${label}预设`}
              className="absolute left-0 top-full z-30 mt-1 max-h-64 w-44 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
            >
              {visiblePresets.map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  role="option"
                  aria-selected={preset.sec === valueSec}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => applyPreset(preset)}
                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11px] text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <span>{preset.label}</span>
                  {preset.sec === valueSec ? (
                    <span className="text-indigo-600">当前</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {error ? (
        <span className="text-[10px] font-medium text-amber-700" role="alert">
          {error}
        </span>
      ) : (
        <span className="text-[10px] text-slate-500">
          {formatDuration(minSec)}–{formatDuration(maxSec)} · {hintSuffix}
        </span>
      )}
    </div>
  );
}
