import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  clamp,
  countPoints,
  formatDuration,
  formatInt,
} from '../lib/time';
import { useMediaQuery } from '../lib/useElementWidth';
import { useInSettingsSheet } from '../lib/settingsSheet';
import { cn } from '../lib/cn';
import { Icon } from './Icon';

export interface TimePreset {
  sec: number;
  label: string;
  group?: PresetGroup;
}

type Unit = 'sec' | 'min' | 'hour' | 'day';
type PresetGroup = '秒' | '分钟' | '小时' | '天';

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

const UNIT_ORDER: Unit[] = ['sec', 'min', 'hour', 'day'];
const GROUP_ORDER: PresetGroup[] = ['秒', '分钟', '小时', '天'];

function allowedUnitsFor(maxSec: number): Unit[] {
  return UNIT_ORDER.filter(
    (unit) => unit === 'sec' || maxSec >= UNIT_SECONDS[unit] - 1e-9,
  );
}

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
  if (!Number.isFinite(value) || value <= 0) return '';
  if (Number.isInteger(value)) return String(value);
  return value
    .toFixed(unit === 'sec' ? 0 : 2)
    .replace(/\.?0+$/, '');
}

function parseValue(raw: string, unit: Unit): number | null {
  const parsed = Number(String(raw).replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * UNIT_SECONDS[unit]);
}

function presetGroup(preset: TimePreset): PresetGroup {
  if (preset.group) return preset.group;
  if (preset.label.includes('天')) return '天';
  if (preset.label.includes('小时')) return '小时';
  if (preset.label.includes('分钟')) return '分钟';
  return '秒';
}

/**
 * 聚合桶宽选择器（与时间范围同构的单触发器 + 弹层）：
 * 触发器常显当前桶宽；弹层内按秒/分钟/小时/天分组列出有效预设，
 * 并提供「自定义桶宽」数值 + 单位 + 应用；手动锁定时弹层底部可恢复自动。
 * 自动/手动模式开关留在 BucketControl 的组头，不在这里重复一份状态。
 */
export function TimeValueControl({
  label,
  mode,
  valueSec,
  onChange,
  onRestoreAuto,
  minSec,
  maxSec,
  durationSec,
  presets,
  ariaLabel,
  describedBy,
  disabled = false,
}: {
  label: string;
  mode: 'auto' | 'manual';
  valueSec: number;
  onChange: (sec: number) => string | null;
  onRestoreAuto: () => void;
  minSec: number;
  maxSec: number;
  durationSec: number;
  presets: TimePreset[];
  ariaLabel?: string;
  describedBy?: string;
  disabled?: boolean;
}) {
  const mobile = useMediaQuery('(max-width: 767px)');
  const nestedInSheet = useInSettingsSheet();
  const sheetMode = mobile && !nestedInSheet;
  const allowedUnits = allowedUnitsFor(Math.max(maxSec, minSec));
  const allowedSignature = allowedUnits.join(',');
  const initialUnit = naturalUnit(valueSec, allowedUnits);
  const [text, setText] = useState(() => formatValue(valueSec, initialUnit));
  const [unit, setUnit] = useState<Unit>(initialUnit);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState({
    left: 16,
    top: 16,
    width: 360,
    maxHeight: 420,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuId = useId();
  const titleId = useId();
  const previewId = useId();
  const errorId = useId();
  const [syncedValue, setSyncedValue] = useState(valueSec);
  const [syncedSignature, setSyncedSignature] = useState(allowedSignature);

  const effectiveUnit = allowedUnits.includes(unit) ? unit : allowedUnits[0];

  // 外部值或允许单位变化时同步草稿；用户正在弹层里编辑时不会被父级刷新打断。
  if (valueSec !== syncedValue || allowedSignature !== syncedSignature) {
    setSyncedValue(valueSec);
    setSyncedSignature(allowedSignature);
    const nextUnit = naturalUnit(valueSec, allowedUnits);
    setUnit(nextUnit);
    setText(formatValue(valueSec, nextUnit));
  }

  const visiblePresets = presets.filter(
    (preset) => preset.sec >= minSec && preset.sec <= maxSec,
  );
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: visiblePresets.filter((preset) => presetGroup(preset) === group),
  })).filter((group) => group.items.length > 0);
  const groupsSignature = groups
    .map((group) => `${group.group}:${group.items.map((item) => item.sec).join(',')}`)
    .join('|');

  const parsedDraftSec = parseValue(text, effectiveUnit);
  const preview =
    parsedDraftSec === null
      ? `可填范围 ${formatDuration(minSec)}–${formatDuration(maxSec)}`
      : `≈ ${formatDuration(parsedDraftSec)} · 当前范围约 ${formatInt(
          countPoints(durationSec, parsedDraftSec),
        )} 个桶`;

  const positionPopover = () => {
    if (sheetMode) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(nestedInSheet ? 340 : 360, window.innerWidth - 24);
    const left = clamp(rect.left, 12, Math.max(12, window.innerWidth - width - 12));
    const margin = 12;
    const gap = 8;
    const cap = mobile
      ? Math.min(window.innerHeight * 0.62, 520)
      : window.innerHeight - 24;
    const bottomSpace = Math.max(0, window.innerHeight - rect.bottom - gap - margin);
    const topSpace = Math.max(0, rect.top - gap - margin);
    const needed = Math.min(popoverRef.current?.scrollHeight ?? 400, cap);
    let top: number;
    let maxHeight: number;
    if (bottomSpace >= needed) {
      top = rect.bottom + gap;
      maxHeight = Math.min(cap, bottomSpace);
    } else if (topSpace >= needed) {
      top = rect.top - needed - gap;
      maxHeight = Math.min(cap, topSpace);
    } else if (bottomSpace >= topSpace) {
      // 两侧都放不下完整内容时优先留在触发器下方，内部滚动，不盖住触发器。
      top = rect.bottom + gap;
      maxHeight = Math.max(160, Math.min(cap, bottomSpace));
    } else {
      maxHeight = Math.max(160, Math.min(cap, topSpace));
      top = Math.max(margin, rect.top - maxHeight - gap);
    }
    setPosition({ left, top, width, maxHeight });
  };

  const close = (returnFocus: boolean) => {
    setOpen(false);
    setError(null);
    if (returnFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  const openPicker = () => {
    const nextUnit = naturalUnit(valueSec, allowedUnits);
    setUnit(nextUnit);
    setText(formatValue(valueSec, nextUnit));
    setError(null);
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    positionPopover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sheetMode, nestedInSheet, error, groupsSignature]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const popover = popoverRef.current;
      if (!popover) return;
      const active = popover.querySelector<HTMLElement>(
        'button[data-bucket-preset][aria-pressed="true"]:not([disabled])',
      );
      const firstPreset = popover.querySelector<HTMLElement>(
        'button[data-bucket-preset]:not([disabled])',
      );
      const input = popover.querySelector<HTMLElement>('input');
      (active ?? firstPreset ?? input)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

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
      close(true);
    };
    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    };
    const onReposition = () => positionPopover();
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onDocumentKeyDown, true);
    window.addEventListener('resize', onReposition);
    document.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onDocumentKeyDown, true);
      window.removeEventListener('resize', onReposition);
      document.removeEventListener('scroll', onReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sheetMode, nestedInSheet]);

  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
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

  const commitSec = (sec: number): boolean => {
    if (sec < minSec) {
      setError(`桶宽不能细于 ${formatDuration(minSec)}；请增大桶宽`);
      return false;
    }
    if (sec > maxSec) {
      setError(`桶宽不能大于当前范围 ${formatDuration(maxSec)}；请缩小桶宽或扩大范围`);
      return false;
    }
    const message = onChange(sec);
    if (typeof message === 'string' && message) {
      setError(message);
      return false;
    }
    setError(null);
    const nextUnit = naturalUnit(sec, allowedUnits);
    setSyncedValue(sec);
    setSyncedSignature(allowedSignature);
    setUnit(nextUnit);
    setText(formatValue(sec, nextUnit));
    return true;
  };

  const applyPreset = (sec: number) => {
    if (commitSec(sec)) {
      close(true);
    }
  };

  const applyCustom = () => {
    const sec = parseValue(text, effectiveUnit);
    if (sec === null) {
      setError('请输入大于 0 的桶宽');
      return;
    }
    if (commitSec(sec)) {
      close(true);
    }
  };

  const handleUnitChange = (nextUnit: Unit) => {
    const currentSec = parseValue(text, effectiveUnit);
    setUnit(nextUnit);
    if (currentSec !== null) {
      setText(formatValue(currentSec, nextUnit));
    }
    setError(null);
  };

  const popover = (
    <div className="fixed inset-0 z-[60]">
      <div
        className={cn(
          'absolute inset-0',
          sheetMode ? 'bg-slate-950/25 backdrop-blur-[1px]' : 'bg-transparent',
        )}
        onMouseDown={() => close(true)}
      />
      <div
        ref={popoverRef}
        id={menuId}
        data-bucket-popover="true"
        role="dialog"
        aria-modal={sheetMode}
        aria-labelledby={titleId}
        onKeyDown={trapFocus}
        className={cn(
          'range-popover-enter flex flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl',
          sheetMode
            ? 'absolute inset-x-3 bottom-3 max-h-[86dvh] rounded-2xl'
            : 'fixed rounded-xl',
        )}
        style={
          sheetMode
            ? undefined
            : {
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
              }
        }
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
          <div className="min-w-0">
            <h3 id={titleId} className="text-section font-semibold text-slate-900">
              聚合桶宽
            </h3>
            <p className="mt-0.5 text-caption text-slate-500">
              只改变每个点覆盖的时长与桶数，不改变时间范围
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭聚合桶宽"
            onClick={() => close(true)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2.5">
          {groups.length > 0 ? (
            groups.map(({ group, items }) => (
              <section key={group} className="mb-2.5">
                <div className="mb-1 text-caption font-medium text-slate-500">
                  {group}
                </div>
                <div className="bucket-preset-grid">
                  {items.map((preset) => {
                    const active = Math.abs(preset.sec - valueSec) < 0.5;
                    return (
                      <button
                        key={preset.sec}
                        type="button"
                        data-bucket-preset="true"
                        aria-pressed={active}
                        onClick={() => applyPreset(preset.sec)}
                        className={cn(
                          'rounded-lg border px-2 py-2 text-ui font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
                          active
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {formatDuration(preset.sec)}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-caption text-slate-500">
              当前范围没有标准档位，可直接输入自定义桶宽。
            </p>
          )}

          <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50/70 p-2">
            <div className="mb-1.5 text-caption font-medium text-slate-600">
              自定义桶宽
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={inputRef}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyCustom();
                  }
                }}
                aria-label="自定义桶宽数值"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${previewId} ${errorId}` : previewId}
                className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-input text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
              />
              <select
                value={effectiveUnit}
                onChange={(event) =>
                  handleUnitChange(event.target.value as Unit)
                }
                aria-label="自定义桶宽单位"
                className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-input text-slate-600 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 md:h-8 md:text-ui"
              >
                {allowedUnits.map((value) => (
                  <option key={value} value={value}>
                    {UNIT_LABELS[value]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={applyCustom}
                className="h-10 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-ui font-medium text-indigo-700 transition hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 md:h-8"
              >
                应用
              </button>
            </div>
            <p id={previewId} className="mt-1.5 text-caption text-slate-500">
              {preview}
            </p>
          </div>

          {error ? (
            <p
              id={errorId}
              className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-ui font-medium text-amber-800"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <p className="mt-2 text-caption text-slate-500">
            预设仅列有效档位；切单位会换算数值并保持时长。
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2">
          <span className="text-caption text-slate-500">
            点选或应用后立即生效并转为手动锁定。
          </span>
          {mode === 'manual' ? (
            <button
              type="button"
              onClick={() => {
                onRestoreAuto();
                close(true);
              }}
              className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-ui font-medium text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
            >
              恢复自动
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="bucket-item">
      <span className="bucket-label">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${ariaLabel ?? label}：${formatDuration(valueSec)}；点击调整`}
        aria-describedby={describedBy}
        onClick={() => (open ? close(true) : openPicker())}
        className="bucket-trigger"
        title="点击选择聚合桶宽预设或输入自定义数值"
      >
        <span className="bucket-trigger-value">{formatDuration(valueSec)}</span>
        <Icon name="chevron-down" className="h-3.5 w-3.5" />
      </button>

      {open ? createPortal(popover, document.body) : null}
    </div>
  );
}
