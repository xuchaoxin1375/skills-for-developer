import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

export function EmptyState({
  icon = 'info',
  title,
  description,
  action,
  compact = false,
}: {
  icon?: IconName;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 text-center',
        compact ? 'px-3 py-6' : 'px-4 py-10',
      )}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm">
        <Icon name={icon} className="h-4 w-4" />
      </span>
      <p className="mt-2 text-xs font-semibold text-slate-700">{title}</p>
      {description ? (
        <p className="mt-1 max-w-md text-[11px] leading-5 text-slate-500">{description}</p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
