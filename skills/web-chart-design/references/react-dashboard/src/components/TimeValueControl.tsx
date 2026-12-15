import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { clamp, formatDuration } from '../lib/time';
import { Icon } from './Icon';

export interface TimePreset {
  sec: number;
  label: string;
  group?: PresetGroup;
}

type Unit = 'sec' | 'min' | 'hour' | 'day';
type PresetGroup = '秒' | '分钟' | '小时' | '天';

interface MenuPosition {
  left: number;
  top: number;
  width: number;
}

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

function naturalUnit(sec: number, units: Unit[] = UNIT_ORDER): Unit {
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
    .toFixed(unit === 'sec' ? 0 : 2)
    .replace(/\.?0+$/, '');
}

function parseValue(raw: string, unit: Unit): number | null {
  const parsed = Number(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * UNIT_SECONDS[unit]);
}

/** 预设按可见单位分组，避免秒、分、时、天混在一个长列表里。 */
function presetGroup(preset: TimePreset): PresetGroup {
  if (preset.group) return preset.group;
  if (preset.label.includes('天')) return '天';
  if (preset.label.includes('小时')) return '小时';
  if (preset.label.includes('分钟')) return '分钟';
  return '秒';
}

/**
 * 时间值组合控件：数值输入 + 单位切换 + 按尺度分组的预设。
 * 适合窗口、采样、桶宽这类既要有常用档位、又要允许精确输入的参数。
 *
 * 预设只列当前 min/max 内的档位；输入或选择后立即提交，非法值保留原文并就位报错。
 * 打开预设时用 portal 挂到 body，避免被设置面板或卡片裁切。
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
  const [text, setText] = useState(() =>
    formatValue(valueSec, naturalUnit(valueSec)),
  );
  const [unit, setUnit] = useState<Unit>(() =>
    naturalUnit(valueSec, UNIT_ORDER),
  );
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [lastValueSec, setLastValueSec] = useState(valueSec);
  const [menuPosition, setMenuPosition] = useState<MenuPosition>({
    left: -9999,
    top: -9999,
    width: 272,
  });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const allowedUnits = UNIT_ORDER.filter(
    (candidate) => candidate === unit || maxSec >= UNIT_SECONDS[candidate],
  );

  // 外部值变化时同步文本；如果用户当前单位仍能准确表达该值，就保留其选择。
  if (valueSec !== lastValueSec) {
    setLastValueSec(valueSec);
    const displayed = Number(text.replace(',', '.')) * UNIT_SECONDS[unit];
    if (!Number.isFinite(displayed) || Math.abs(displayed - valueSec) > 0.5) {
      const nextUnit = naturalUnit(valueSec, allowedUnits);
      setUnit(nextUnit);
      setText(formatValue(valueSec, nextUnit));
    }
  }

  const visiblePresets = presets.filter(
    (preset) => preset.sec >= minSec && preset.sec <= maxSec,
  );
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: visiblePresets.filter((preset) => presetGroup(preset) === group),
  })).filter((group) => group.items.length > 0);

  const closeMenu = (focusInput = true) => {
    setOpen(false);
    if (focusInput) {
      rootRef.current?.querySelector('input')?.focus();
    }
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    const menu = menuRef.current;
    if (!root || !menu) return;
    const rect = root.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 272), window.innerWidth - 16);
    const height = menu.offsetHeight;
    const left = clamp(rect.left, 8, window.innerWidth - width - 8);
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 6);
    }
    setMenuPosition({ left, top, width });
  }, [open, groups.length]);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (!menu) return;
    const selected = menu.querySelector<HTMLButtonElement>(
      '[role="option"][aria-selected="true"]',
    );
    const first = menu.querySelector<HTMLButtonElement>('[role="option"]');
    (selected ?? first)?.focus({ preventScroll: true });
  }, [open]);

  const commit = (raw: string, nextUnit: Unit): boolean => {
    const sec = parseValue(raw, nextUnit);
    if (sec === null) {
      setError('请输入大于 0 的数值');
      return false;
    }
    if (sec < minSec) {
      setError(`不能小于 ${formatDuration(minSec)}`);
      return false;
    }
    if (sec > maxSec) {
      setError(`不能大于 ${formatDuration(maxSec)}`);
      return false;
    }
    const message = onChange(sec);
    if (message) {
      setError(message);
      return false;
    }
    setError(null);
    setUnit(nextUnit);
    setText(formatValue(sec, nextUnit));
    setOpen(false);
    return true;
  };

  const applyPreset = (preset: TimePreset) => {
    const nextUnit = naturalUnit(preset.sec, allowedUnits);
    setUnit(nextUnit);
    setText(formatValue(preset.sec, nextUnit));
    commit(String(preset.sec / UNIT_SECONDS[nextUnit]), nextUnit);
    closeMenu();
  };

  const handleUnitChange = (nextUnit: Unit) => {
    const currentSec = parseValue(text, unit);
    setUnit(nextUnit);
    if (currentSec === null) {
      setError('请输入大于 0 的数值');
      return;
    }
    const nextText = formatValue(currentSec, nextUnit);
    setText(nextText);
    commit(nextText, nextUnit);
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      return;
    }
    if (
      !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
        event.key,
      )
    ) {
      return;
    }
    event.preventDefault();
    const options = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ??
        [],
    );
    if (options.length === 0) return;
    const current = options.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    let next = current;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      next = current < 0 ? 0 : (current + 1) % options.length;
    } else {
      next = current <= 0 ? options.length - 1 : current - 1;
    }
    options[next]?.focus();
  };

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
            role="combobox"
            value={text}
            disabled={disabled}
            aria-label={ariaLabel ?? label}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={menuId}
            aria-invalid={Boolean(error)}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            onFocus={(event) => event.target.select()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commit(text, unit);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (open) {
                  closeMenu();
                } else {
                  const nextUnit = naturalUnit(valueSec, allowedUnits);
                  setUnit(nextUnit);
                  setText(formatValue(valueSec, nextUnit));
                  setError(null);
                }
              } else if (
                (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
                visiblePresets.length > 0
              ) {
                event.preventDefault();
                setOpen(true);
              }
            }}
            onBlur={(event) => {
              const related = event.relatedTarget as Node | null;
              if (
                rootRef.current?.contains(related) ||
                menuRef.current?.contains(related)
              ) {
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
            onChange={(event) => handleUnitChange(event.target.value as Unit)}
            className="border-l border-slate-200 bg-transparent py-1.5 pl-1 pr-0.5 text-[10px] text-slate-500 outline-none"
          >
            {allowedUnits.map((value) => (
              <option key={value} value={value}>
                {UNIT_LABELS[value]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={`选择${label}预设`}
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={menuId}
            disabled={disabled || visiblePresets.length === 0}
            title={
              visiblePresets.length === 0
                ? '当前范围没有标准档位，可直接输入数值'
                : '按秒/分钟/小时/天分组的常用档位'
            }
            onClick={() => setOpen((current) => !current)}
            className="flex h-7 w-6 items-center justify-center text-slate-400 transition hover:text-indigo-600 disabled:cursor-not-allowed disabled:text-slate-300"
          >
            <Icon name="chevron-down" className="h-3.5 w-3.5" />
          </button>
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

      {open && visiblePresets.length > 0
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="listbox"
              aria-label={`${label}预设`}
              onKeyDown={handleMenuKeyDown}
              style={{
                left: menuPosition.left,
                top: menuPosition.top,
                width: menuPosition.width,
              }}
              className="fixed z-[70] max-h-[min(340px,calc(100dvh-16px))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xl"
            >
              {groups.map(({ group, items }) => (
                <div
                  key={group}
                  role="group"
                  aria-label={group}
                  className="mt-2 first:mt-0"
                >
                  <div className="mb-1 px-0.5 text-[10px] font-medium text-slate-400">
                    {group}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {items.map((preset) => {
                      const active = Math.abs(preset.sec - valueSec) < 0.5;
                      return (
                        <button
                          key={preset.sec}
                          type="button"
                          role="option"
                          tabIndex={-1}
                          aria-selected={active}
                          onClick={() => applyPreset(preset)}
                          className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition ${
                            active
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {preset.label.replace(/\/桶$/, '')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
