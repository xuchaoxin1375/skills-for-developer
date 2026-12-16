import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  SECOND,
  clamp,
  formatDuration,
  formatInt,
  formatShortDateTime,
  fromDateTimeInput,
  toDateTimeInput,
  type TimeRange,
} from '../lib/time';
import { useMediaQuery } from '../lib/useElementWidth';
import { useInSettingsSheet } from '../lib/settingsSheet';
import { cn } from '../lib/cn';
import { Icon } from './Icon';

export interface RangePreset {
  sec: number;
  label: string;
  group: '秒' | '分钟' | '小时' | '天';
}

type Unit = 'sec' | 'min' | 'hour' | 'day';
type Tab = 'relative' | 'absolute';

const UNIT_SECONDS: Record<Unit, number> = {
  sec: 1,
  min: 60,
  hour: 3600,
  day: 86400,
};

const UNIT_LABELS: Record<Unit, string> = {
  sec: '秒',
  min: '分钟',
  hour: '小时',
  day: '天',
};

const GROUP_ORDER: RangePreset['group'][] = ['秒', '分钟', '小时', '天'];

function naturalUnit(sec: number, units: Unit[]): Unit {
  if (units.includes('day') && sec >= 86400 && sec % 86400 === 0) {
    return 'day';
  }
  if (units.includes('hour') && sec >= 3600 && sec % 3600 === 0) {
    return 'hour';
  }
  if (units.includes('min') && sec >= 60 && sec % 60 === 0) {
    return 'min';
  }
  return units.includes('sec') ? 'sec' : units[0];
}

function formatValue(sec: number, unit: Unit): string {
  const value = sec / UNIT_SECONDS[unit];
  if (Number.isInteger(value)) return String(value);
  return value
    .toFixed(unit === 'day' ? 2 : 1)
    .replace(/\.?0+$/, '');
}

function parseValue(raw: string, unit: Unit): number | null {
  const parsed = Number(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * UNIT_SECONDS[unit]);
}

export function TimeRangeControl({
  mode,
  liveWindowSec,
  liveRange,
  historyRange,
  bucketCount,
  metaText,
  granularityLabel,
  minWindowSec,
  maxWindowSec,
  maxHistoryRangeSec,
  precisionSec,
  presets,
  units = ['sec', 'min', 'hour'],
  onApplyLive,
  onApplyHistory,
  onReturnLive,
  className,
}: {
  mode: 'live' | 'history';
  liveWindowSec: number;
  liveRange: TimeRange;
  historyRange: TimeRange;
  bucketCount: number;
  metaText: string;
  granularityLabel: string;
  minWindowSec: number;
  maxWindowSec: number;
  maxHistoryRangeSec: number;
  precisionSec: number;
  presets: RangePreset[];
  units?: Unit[];
  onApplyLive: (sec: number) => string | null;
  onApplyHistory: (range: TimeRange) => string | null;
  onReturnLive: () => void;
  className?: string;
}) {
  const mobile = useMediaQuery('(max-width: 767px)');
  const nestedInSheet = useInSettingsSheet();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(mode === 'history' ? 'absolute' : 'relative');
  const [customText, setCustomText] = useState(() =>
    formatValue(liveWindowSec, naturalUnit(liveWindowSec, units)),
  );
  const [customUnit, setCustomUnit] = useState<Unit>(() =>
    naturalUnit(liveWindowSec, units),
  );
  const [startText, setStartText] = useState(() =>
    toDateTimeInput(historyRange.start),
  );
  const [endText, setEndText] = useState(() =>
    toDateTimeInput(historyRange.end),
  );
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [position, setPosition] = useState({ left: 16, top: 16, width: 380 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const close = () => {
    setOpen(false);
    setError(null);
    triggerRef.current?.focus();
  };

  const openPopover = () => {
    setTab(mode === 'history' ? 'absolute' : 'relative');
    setCustomUnit(naturalUnit(liveWindowSec, units));
    setCustomText(formatValue(liveWindowSec, naturalUnit(liveWindowSec, units)));
    setStartText(toDateTimeInput(historyRange.start));
    setEndText(toDateTimeInput(historyRange.end));
    setNow(Date.now());
    setError(null);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setError(null);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || (mobile && !nestedInSheet)) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(nestedInSheet ? 360 : 388, window.innerWidth - 24);
    const left = clamp(rect.left, 12, Math.max(12, window.innerWidth - width - 12));
    const height =
      popoverRef.current?.offsetHeight ??
      Math.min(460, window.innerHeight - 24);
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 12) {
      const above = rect.top - height - 8;
      top =
        above >= 12
          ? above
          : Math.max(12, window.innerHeight - height - 12);
    }
    setPosition({ left, top, width });
  }, [open, mobile, nestedInSheet]);

  useEffect(() => {
    if (!open) return;
    const focusable = popoverRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled])',
    );
    focusable?.focus();
  }, [open]);

  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const nodes = popoverRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href]',
    );
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const switchTab = (next: Tab) => {
    setTab(next);
    setError(null);
    if (next === 'relative') {
      const unit = naturalUnit(liveWindowSec, units);
      setCustomUnit(unit);
      setCustomText(formatValue(liveWindowSec, unit));
    } else {
      setStartText(toDateTimeInput(historyRange.start));
      setEndText(toDateTimeInput(historyRange.end));
    }
  };

  const applyLive = (sec?: number) => {
    const nextSec = sec ?? parseValue(customText, customUnit);
    if (nextSec === null) {
      setError('请输入大于 0 的时长。');
      return;
    }
    if (nextSec < minWindowSec) {
      setError(`不能小于 ${formatDuration(minWindowSec)}。`);
      return;
    }
    if (nextSec > maxWindowSec) {
      setError(`不能大于 ${formatDuration(maxWindowSec)}。`);
      return;
    }
    const message = onApplyLive(nextSec);
    if (message) {
      setError(message);
      return;
    }
    close();
  };

  const applyAbsolute = () => {
    const start = fromDateTimeInput(startText);
    const end = fromDateTimeInput(endText);
    if (start === null || end === null) {
      setError('请填写完整的开始和结束时间。');
      return;
    }
    if (start >= end) {
      setError('结束时间必须晚于开始时间。');
      return;
    }
    if (end > now + SECOND) {
      setError('结束时间不能晚于当前时间。');
      return;
    }
    const duration = (end - start) / SECOND;
    if (duration < precisionSec) {
      setError(`时间范围至少需要 ${precisionSec} 秒。`);
      return;
    }
    if (duration > maxHistoryRangeSec) {
      setError(`历史范围不能超过 ${formatDuration(maxHistoryRangeSec)}。`);
      return;
    }
    const message = onApplyHistory({ start, end });
    if (message) {
      setError(message);
      return;
    }
    close();
  };

  const quickAbsolute = (sec: number) => {
    const end = Math.floor(now / (precisionSec * SECOND)) * precisionSec * SECOND;
    const start = end - sec * SECOND;
    setStartText(toDateTimeInput(start));
    setEndText(toDateTimeInput(end));
    setError(null);
  };

  const displayRange = mode === 'history' ? historyRange : liveRange;
  const mainLabel =
    mode === 'history' ? '固定区间' : `最近 ${formatDuration(liveWindowSec)}`;
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: presets.filter((preset) => preset.group === group),
  })).filter((group) => group.items.length > 0);

  const popover = (
    <div className="fixed inset-0 z-[60]">
      <div
        className={cn(
          'absolute inset-0',
          mobile && !nestedInSheet
            ? 'bg-slate-950/25 backdrop-blur-[1px]'
            : 'bg-transparent',
        )}
        onMouseDown={() => {
          setOpen(false);
          setError(null);
        }}
      />
      <div
        ref={popoverRef}
        data-range-popover="true"
        role="dialog"
        aria-modal={mobile && !nestedInSheet}
        aria-labelledby="timeRangeTitle"
        onKeyDown={trapFocus}
        className={cn(
          'range-popover-enter flex flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl',
          mobile && !nestedInSheet
            ? 'absolute inset-x-3 bottom-3 max-h-[86dvh] rounded-2xl'
            : mobile
              ? 'fixed max-h-[62dvh] rounded-xl'
              : 'fixed max-h-[calc(100dvh-24px)] rounded-xl',
        )}
        style={
          mobile && !nestedInSheet
            ? undefined
            : {
                left: position.left,
                top: position.top,
                width: position.width,
              }
        }
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <h3 id="timeRangeTitle" className="text-section font-semibold text-slate-900">
              时间范围
            </h3>
            <p className="mt-0.5 text-caption text-slate-500">
              相对窗口与固定区间互斥，切换页签不会自动应用
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭时间范围"
            onClick={close}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 pt-3">
          <div
            className="grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            role="tablist"
            aria-label="时间范围模式"
          >
            {(
              [
                ['relative', '最近'],
                ['absolute', '精确区间'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => switchTab(value)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                    event.preventDefault();
                    switchTab(value === 'relative' ? 'absolute' : 'relative');
                  }
                }}
                className={cn(
                  'rounded-md px-3 py-1.5 text-ui font-medium transition',
                  tab === value
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {tab === 'relative' ? (
            <div role="tabpanel" aria-label="最近">
              {groups.map(({ group, items }) => (
                <section key={group} className="mb-3">
                  <div className="mb-1 text-caption font-medium text-slate-500">
                    {group}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {items.map((preset) => {
                      const active =
                        mode === 'live' && liveWindowSec === preset.sec;
                      return (
                        <button
                          key={preset.sec}
                          type="button"
                          aria-pressed={active}
                          onClick={() => applyLive(preset.sec)}
                          className={cn(
                            'rounded-lg border px-2 py-2 text-ui font-medium transition',
                            active
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="mb-1.5 text-caption font-medium text-slate-600">
                  自定义时长
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={customText}
                    onChange={(event) => setCustomText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        applyLive();
                      }
                    }}
                    aria-label="自定义时长数值"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-input text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
                  />
                  <select
                    value={customUnit}
                    onChange={(event) => {
                      const next = event.target.value as Unit;
                      const sec = parseValue(customText, customUnit);
                      setCustomUnit(next);
                      if (sec !== null) setCustomText(formatValue(sec, next));
                    }}
                    aria-label="自定义时长单位"
                    className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-input text-slate-600 outline-none focus:border-indigo-400 md:h-8 md:text-ui"
                  >
                    {units.map((unit) => (
                      <option key={unit} value={unit}>
                        {UNIT_LABELS[unit]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => applyLive()}
                    className="h-10 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-ui font-medium text-indigo-700 transition hover:bg-indigo-100 md:h-8"
                  >
                    应用
                  </button>
                </div>
                <p className="mt-1.5 text-caption text-slate-500">
                  {(() => {
                    const sec = parseValue(customText, customUnit);
                    return sec === null
                      ? `范围 ${formatDuration(minWindowSec)}–${formatDuration(maxWindowSec)}`
                      : `≈ ${formatDuration(sec)} · 应用后按当前聚合粒度重新计算`;
                  })()}
                </p>
              </div>

              <p className="mt-2 text-caption text-slate-500">
                相对窗口以“现在”为终点，自动刷新时会持续向前滚动。
              </p>
            </div>
          ) : (
            <div role="tabpanel" aria-label="精确区间">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {[15 * 60, 60 * 60, 6 * 60 * 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => quickAbsolute(sec)}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-ui font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-700"
                  >
                    最近 {formatDuration(sec)}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1 block text-caption font-medium text-slate-600">
                    开始时间
                  </span>
                  <input
                    type="datetime-local"
                    step={precisionSec}
                    value={startText}
                    max={endText || undefined}
                    onChange={(event) => setStartText(event.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-input text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-caption font-medium text-slate-600">
                    结束时间（右界不含）
                  </span>
                  <input
                    type="datetime-local"
                    step={precisionSec}
                    value={endText}
                    min={startText || undefined}
                    max={toDateTimeInput(now)}
                    onChange={(event) => setEndText(event.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-input text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
                  />
                </label>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={applyAbsolute}
                  className="h-10 rounded-lg border border-slate-900 bg-slate-900 px-3 text-ui font-medium text-white transition hover:bg-slate-800 md:h-8"
                >
                  应用区间
                </button>
                {mode === 'history' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onReturnLive();
                      close();
                    }}
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-ui font-medium text-slate-600 transition hover:bg-slate-50 md:h-8"
                  >
                    返回最近
                  </button>
                ) : null}
              </div>

              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-caption text-slate-500">
                <div>
                  当前生效：
                  {formatShortDateTime(historyRange.start)} →{' '}
                  {formatShortDateTime(historyRange.end)}
                </div>
                <div className="mt-0.5">
                  历史最多回看 {formatDuration(maxHistoryRangeSec)}；结束时间不能是未来。
                </div>
              </div>

              <p className="mt-2 text-caption text-slate-500">
                固定区间不随刷新移动；应用后会暂停自动推进，点「返回最近」恢复滚动窗口。
              </p>
            </div>
          )}

          {error ? (
            <p
              className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-ui font-medium text-amber-800"
              role="alert"
            >
              {error}
            </p>
          ) : null}
        </div>

        <div className="border-t border-slate-100 px-4 py-2.5 text-caption text-slate-500">
          触发器始终显示当前范围与实际起止；面板关闭后状态回到触发器。
        </div>
      </div>
    </div>
  );

  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`时间范围：${mainLabel}，${formatShortDateTime(
          displayRange.start,
        )} 至 ${formatShortDateTime(displayRange.end)}；点击调整`}
        onClick={() => (open ? close() : openPopover())}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-ui font-medium text-slate-700 shadow-sm transition hover:border-indigo-200 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
      >
        <Icon name="clock" className="h-4 w-4 text-indigo-500" />
        <span className="whitespace-nowrap">{mainLabel}</span>
        <Icon name="chevron-down" className="h-3.5 w-3.5 text-slate-500" />
      </button>

      <span className="text-caption text-slate-500 tabular-nums">
        {formatShortDateTime(displayRange.start)} →{' '}
        {formatShortDateTime(displayRange.end)}
      </span>
      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-caption font-medium text-slate-600">
        {granularityLabel}
      </span>
      <span className="text-caption text-slate-500">
        {formatInt(bucketCount)} 个桶 · {metaText}
      </span>

      {open ? createPortal(popover, document.body) : null}
    </div>
  );
}
