import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

export type KpiTone = 'default' | 'teal' | 'indigo' | 'amber' | 'red' | 'emerald';

const TONE_STYLES: Record<KpiTone, string> = {
  default: 'bg-slate-100 text-slate-600',
  teal: 'bg-teal-50 text-teal-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
  emerald: 'bg-emerald-50 text-emerald-700',
};

export function KpiCard({
  label,
  value,
  unit,
  hint,
  tone = 'default',
  icon,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: KpiTone;
  icon?: IconName;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="truncate text-[11px] font-medium text-slate-500">{label}</p>
        {icon ? (
          <span
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              TONE_STYLES[tone],
            )}
          >
            <Icon name={icon} className="h-3.5 w-3.5" />
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex min-w-0 items-baseline gap-1">
        <span className="truncate text-[22px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums">
          {value}
        </span>
        {unit ? (
          <span className="shrink-0 text-xs font-medium text-slate-400">{unit}</span>
        ) : null}
      </div>
      {hint ? <p className="mt-1.5 text-[11px] leading-4 text-slate-500">{hint}</p> : null}
    </div>
  );
}
