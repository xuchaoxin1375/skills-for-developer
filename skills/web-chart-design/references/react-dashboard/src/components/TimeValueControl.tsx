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
 * 聚合桶宽组合框（复刻单文件 HTML 参考稿）：
 * 数值输入 + 单位切换 + 按秒/分钟/小时/天分组的预设弹层。
 * 标签与组合框横排，错误交给 BucketControl 的共享脚注前提示统一展示。
 */
export function TimeValueControl({
  label,
  valueSec,
  onChange,
  minSec,
  maxSec,
  presets,
  ariaLabel,
  describedBy,
  invalid = false,
  onError,
}: {
  label: string;
  valueSec: number;
  onChange: (sec: number) => string | null;
  minSec: number;
  maxSec: number;
  presets: TimePreset[];
  ariaLabel?: string;
  describedBy?: string;
  invalid?: boolean;
  onError?: (message: string | null) => void;
}) {
  const allowedUnits = allowedUnitsFor(maxSec);
  const allowedSignature = allowedUnits.join(',');
  const initialUnit = naturalUnit(valueSec, allowedUnits);
  const [text, setText] = useState(() => formatValue(valueSec, initialUnit));
  const [unit, setUnit] = useState<Unit>(initialUnit);
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<MenuPosition>({
    left: -9999,
    top: -9999,
    width: 272,
  });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const unitRef = useRef<HTMLSelectElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  const [syncedValue, setSyncedValue] = useState(valueSec);
  const [syncedSignature, setSyncedSignature] = useState(allowedSignature);

  const effectiveUnit = allowedUnits.includes(unit) ? unit : allowedUnits[0];

  // 外部值变化时同步显示；用户只改草稿不改父级值时不会被同步打断。
  // 采用渲染期派生状态同步，避免未聚焦时的额外一帧旧值闪现。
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
  const menuSignature = groups
    .map((group) => `${group.group}:${group.items.map((item) => item.sec).join(',')}`)
    .join('|');

  const emitError = (message: string | null) => {
    onError?.(message);
  };

  const positionMenu = () => {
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
  };

  useLayoutEffect(() => {
    if (!open) return;
    positionMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, menuSignature]);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    if (menu) {
      const selected = menu.querySelector<HTMLButtonElement>(
        '[role="option"][aria-selected="true"]',
      );
      const first = menu.querySelector<HTMLButtonElement>('[role="option"]');
      const frame = window.requestAnimationFrame(() => {
        (selected ?? first)?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [open]);

  const closeMenu = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) {
      inputRef.current?.focus({ preventScroll: true });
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
    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      inputRef.current?.focus({ preventScroll: true });
    };
    const onReposition = () => positionMenu();
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('keydown', onDocumentKeyDown, true);
    window.addEventListener('resize', onReposition);
    document.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('keydown', onDocumentKeyDown, true);
      window.removeEventListener('resize', onReposition);
      document.removeEventListener('scroll', onReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const commitValue = (raw: string, nextUnit: Unit): boolean => {
    const sec = parseValue(raw, nextUnit);
    if (sec === null) {
      emitError('请输入大于 0 的桶宽');
      return false;
    }
    if (sec < minSec) {
      emitError(
        `桶宽不能细于源分辨率 ${formatDuration(minSec)}；请增大桶宽`,
      );
      return false;
    }
    const message = onChange(sec);
    if (typeof message === 'string' && message) {
      emitError(message);
      return false;
    }
    setSyncedValue(sec);
    setSyncedSignature(allowedSignature);
    emitError(null);
    setUnit(nextUnit);
    setText(formatValue(sec, nextUnit));
    return true;
  };

  const commitCurrent = () => commitValue(text, effectiveUnit);

  const revertDraft = () => {
    const nextUnit = naturalUnit(valueSec, allowedUnits);
    setUnit(nextUnit);
    setText(formatValue(valueSec, nextUnit));
    emitError(null);
  };

  const handleUnitChange = (nextUnit: Unit) => {
    const currentSec = parseValue(text, effectiveUnit);
    if (currentSec === null) {
      emitError('请输入大于 0 的桶宽');
      return;
    }
    const nextText = formatValue(currentSec, nextUnit);
    commitValue(nextText, nextUnit);
  };

  const applyPreset = (preset: TimePreset) => {
    const nextUnit = naturalUnit(preset.sec, allowedUnits);
    const message = onChange(preset.sec);
    setOpen(false);
    if (typeof message === 'string' && message) {
      emitError(message);
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    setSyncedValue(preset.sec);
    setSyncedSignature(allowedSignature);
    emitError(null);
    setUnit(nextUnit);
    setText(formatValue(preset.sec, nextUnit));
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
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
    const current = options.indexOf(document.activeElement as HTMLButtonElement);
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
    <div className="bucket-item">
      <span className="bucket-label">{label}</span>
      <div
        ref={rootRef}
        className="bucket-combo"
        title="可直接输入数值，或展开右侧预设按尺度选择"
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="none"
          aria-label={ariaLabel ?? label}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={menuId}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          value={text}
          onFocus={(event) => {
            emitError(null);
            event.target.select();
          }}
          onChange={(event) => {
            setText(event.target.value);
            if (invalid) emitError(null);
          }}
          onBlur={(event) => {
            const related = event.relatedTarget as Node | null;
            if (
              rootRef.current?.contains(related) ||
              menuRef.current?.contains(related)
            ) {
              return;
            }
            commitCurrent();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitCurrent();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              if (open) {
                closeMenu(true);
              } else {
                revertDraft();
              }
            } else if (
              (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
              visiblePresets.length > 0
            ) {
              event.preventDefault();
              setOpen(true);
            }
          }}
        />
        <select
          ref={unitRef}
          aria-label={`${label}单位`}
          value={effectiveUnit}
          onChange={(event) =>
            handleUnitChange(event.target.value as Unit)
          }
        >
          {allowedUnits.map((value) => (
            <option key={value} value={value}>
              {UNIT_LABELS[value]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="bucket-preset-btn"
          aria-label={`选择${label}预设`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={menuId}
          disabled={visiblePresets.length === 0}
          title={
            visiblePresets.length === 0
              ? '当前范围没有标准档位，可直接输入数值'
              : '按秒/分钟/小时/天分组的常用档位'
          }
          onClick={() => {
            if (open) closeMenu(true);
            else setOpen(true);
          }}
        >
          <Icon name="chevron-down" className="h-3 w-3" />
        </button>
      </div>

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
              className="bucket-preset-menu range-popover-enter"
            >
              {groups.map(({ group, items }) => (
                <div key={group}>
                  <div className="range-group-label">{group}</div>
                  <div className="range-preset-grid">
                    {items.map((preset) => {
                      const active = Math.abs(preset.sec - valueSec) < 0.5;
                      return (
                        <button
                          key={preset.sec}
                          type="button"
                          role="option"
                          tabIndex={-1}
                          aria-selected={active}
                          className="range-preset"
                          onClick={() => applyPreset(preset)}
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
