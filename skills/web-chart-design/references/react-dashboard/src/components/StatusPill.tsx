import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type StatusTone =
  | 'live'
  | 'paused'
  | 'history'
  | 'warning'
  | 'error'
  | 'neutral';

const TONE_STYLES: Record<StatusTone, { pill: string; dot: string }> = {
  live: {
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
  },
  paused: {
    pill: 'border-amber-200 bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
  },
  history: {
    pill: 'border-slate-200 bg-slate-50 text-slate-600',
    dot: 'bg-slate-400',
  },
  warning: {
    pill: 'border-amber-200 bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
  },
  error: {
    pill: 'border-red-200 bg-red-50 text-red-700',
    dot: 'bg-red-500',
  },
  neutral: {
    pill: 'border-slate-200 bg-slate-50 text-slate-600',
    dot: 'bg-slate-400',
  },
};

export function StatusPill({
  tone = 'neutral',
  children,
  pulse = false,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  pulse?: boolean;
  className?: string;
}) {
  const style = TONE_STYLES[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-caption font-medium',
        style.pill,
        className,
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          style.dot,
          pulse && 'animate-pulse motion-reduce:animate-none',
        )}
      />
      {children}
    </span>
  );
}
