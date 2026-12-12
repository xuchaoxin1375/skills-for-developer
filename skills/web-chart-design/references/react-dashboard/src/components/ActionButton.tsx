import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

type Variant = 'default' | 'primary' | 'accent' | 'ghost' | 'danger';
type Size = 'sm' | 'xs';

const VARIANTS: Record<Variant, string> = {
  default:
    'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100',
  primary:
    'border border-slate-900 bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950',
  accent:
    'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 active:bg-indigo-200',
  ghost:
    'border border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-700',
  danger:
    'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 active:bg-red-200',
};

const SIZES: Record<Size, string> = {
  sm: 'gap-1.5 px-3 py-1.5 text-xs',
  xs: 'gap-1.5 px-2.5 py-1 text-[11px]',
};

export function ActionButton({
  variant = 'default',
  size = 'sm',
  icon,
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {icon ? <Icon name={icon} className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}
