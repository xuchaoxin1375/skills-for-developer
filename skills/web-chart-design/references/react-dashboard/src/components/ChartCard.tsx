import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export function ChartCard({
  title,
  subtitle,
  badges,
  actions,
  toolbar,
  legend,
  children,
  footer,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  legend?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {badges}
          </div>
          {subtitle ? (
            <p className="mt-1 text-[11px] leading-4 text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      {toolbar ? (
        <div className="border-t border-slate-100 px-4 py-3 sm:px-5">{toolbar}</div>
      ) : null}

      {legend ? <div className="px-4 pb-2 sm:px-5">{legend}</div> : null}

      <div className="min-w-0 px-1 pb-1 sm:px-2">{children}</div>

      {footer ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500 sm:px-5">
          {footer}
        </div>
      ) : null}
    </section>
  );
}
