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

export interface KpiItem {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: KpiTone;
  icon?: IconName;
}

export function KpiCard({
  label,
  value,
  unit,
  hint,
  tone = 'default',
  icon,
  variant = 'card',
  className,
}: KpiItem & {
  variant?: 'card' | 'cell';
  className?: string;
}) {
  const cell = variant === 'cell';
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col',
        cell
          ? 'min-w-0'
          : 'rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="truncate text-caption font-medium text-slate-500" title={label}>
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              'flex shrink-0 items-center justify-center rounded-lg',
              cell ? 'h-6 w-6' : 'h-7 w-7',
              TONE_STYLES[tone],
            )}
          >
            <Icon name={icon} className={cell ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          </span>
        ) : null}
      </div>
      <div className={cn('flex min-w-0 items-baseline gap-1', cell ? 'mt-1' : 'mt-2')}>
        <span
          className="truncate text-metric font-semibold tracking-tight text-slate-900 tabular-nums"
          title={
            typeof value === 'string' || typeof value === 'number'
              ? `${value}${unit ? ` ${unit}` : ''}`
              : undefined
          }
        >
          {value}
        </span>
        {unit ? (
          <span className="shrink-0 text-caption font-medium text-slate-500">{unit}</span>
        ) : null}
      </div>
      {hint ? (
        <p
          className={cn(
            'text-caption text-slate-500',
            cell ? 'mt-1 line-clamp-1' : 'mt-1.5',
          )}
          title={typeof hint === 'string' ? hint : undefined}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** 面板内的紧凑 KPI 条，保留单个 KPI 的 tone/icon，但不再各占一张浮卡。 */
export function KpiStrip({ items }: { items: KpiItem[] }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className="border-b border-r border-slate-100 px-3 py-3 last:border-r-0 sm:px-5 xl:border-b-0"
        >
          <KpiCard {...item} variant="cell" />
        </div>
      ))}
    </div>
  );
}

