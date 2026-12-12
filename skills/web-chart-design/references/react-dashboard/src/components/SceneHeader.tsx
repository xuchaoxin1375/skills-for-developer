import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

const ACCENTS = {
  teal: 'bg-teal-50 text-teal-700 ring-teal-100',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-100',
};

export function SceneHeader({
  icon,
  accent,
  title,
  subtitle,
  badges,
  meta,
}: {
  icon: IconName;
  accent: keyof typeof ACCENTS;
  title: string;
  subtitle: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1',
            ACCENTS[accent],
          )}
        >
          <Icon name={icon} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            {badges}
          </div>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{subtitle}</p>
        </div>
        {meta ? (
          <div className="w-full text-left text-[11px] leading-5 text-slate-500 sm:ml-auto sm:w-auto sm:text-right">
            {meta}
          </div>
        ) : null}
      </div>
    </section>
  );
}
