import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

export function DemoConsole({
  title,
  description,
  children,
  defaultOpen = false,
  disabled = false,
  disabledNote,
}: {
  title: string;
  description: string;
  children: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  disabledNote?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 p-4">
      <div className="flex flex-wrap items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <Icon name="flask" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-amber-900">{title}</h3>
            <span className="rounded-full border border-amber-200 bg-white/70 px-2 py-0.5 text-[10px] font-medium text-amber-700">
              仅演示
            </span>
          </div>
          <p className="mt-0.5 text-[11px] leading-4 text-amber-800/80">{description}</p>
        </div>
        {!disabled ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((current) => !current)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-200 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            {open ? '收起' : '展开'}
            <Icon
              name={open ? 'chevron-up' : 'chevron-down'}
              className="h-3.5 w-3.5"
            />
          </button>
        ) : null}
      </div>

      {disabled ? (
        <p className="mt-3 border-t border-amber-200/70 pt-3 text-[11px] text-amber-800/80">
          {disabledNote ?? '演示控制仅在实时模式生效。'}
        </p>
      ) : open ? (
        <div className="mt-3 border-t border-amber-200/70 pt-3">{children}</div>
      ) : null}
    </section>
  );
}

export function DemoSlider({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
  hint,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600">
        <span>{label}</span>
        <span className="tabular-nums text-amber-700">{valueText}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full accent-amber-600"
      />
      {hint ? <span className="mt-1 block text-[10px] text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function DemoActionButton({
  icon,
  children,
  onClick,
  tone = 'amber',
  disabled,
  remainingSec,
}: {
  icon: IconName;
  children: ReactNode;
  onClick: () => void;
  tone?: 'amber' | 'red' | 'slate';
  disabled?: boolean;
  remainingSec?: number | null;
}) {
  const tones = {
    amber:
      'border-amber-300 bg-white text-amber-800 hover:bg-amber-50 active:bg-amber-100',
    red: 'border-red-200 bg-white text-red-700 hover:bg-red-50 active:bg-red-100',
    slate:
      'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 active:bg-slate-100',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-40',
        tones[tone],
      )}
    >
      <Icon name={icon} className="h-3.5 w-3.5" />
      <span>{children}</span>
      {remainingSec && remainingSec > 0 ? (
        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-700">
          {remainingSec}s
        </span>
      ) : null}
    </button>
  );
}
