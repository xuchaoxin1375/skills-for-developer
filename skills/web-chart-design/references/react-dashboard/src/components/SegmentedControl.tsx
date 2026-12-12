import { cn } from '../lib/cn';

export interface SegmentOption {
  value: string | number;
  label: string;
  disabled?: boolean;
  title?: string;
}

export function SegmentedControl({
  label,
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  label?: string;
  value: string | number;
  options: SegmentOption[];
  onChange: (value: string | number) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {label ? (
        <span className="text-[11px] font-medium text-slate-500">{label}</span>
      ) : null}
      <div
        className="inline-flex max-w-full flex-wrap items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
        role="group"
        aria-label={ariaLabel ?? label ?? '选项'}
      >
        {options.map((option) => {
          const active = String(option.value) === String(value);
          return (
            <button
              key={String(option.value)}
              type="button"
              aria-pressed={active}
              disabled={disabled || option.disabled}
              title={option.title}
              onClick={() => onChange(option.value)}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
                (disabled || option.disabled) &&
                  'cursor-not-allowed opacity-40 hover:text-slate-500',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
