import { cn } from '../lib/cn';

export interface LegendItem {
  id: string;
  label: string;
  color: string;
  active: boolean;
  value?: string;
  shape?: 'line' | 'bar' | 'dot';
}

function Swatch({
  color,
  shape,
  active,
}: {
  color: string;
  shape: LegendItem['shape'];
  active: boolean;
}) {
  if (shape === 'bar') {
    return (
      <span
        aria-hidden="true"
        className={cn('h-2.5 w-2.5 shrink-0 rounded-[3px]', !active && 'opacity-40')}
        style={{ backgroundColor: color }}
      />
    );
  }
  if (shape === 'dot') {
    return (
      <span
        aria-hidden="true"
        className={cn('h-2 w-2 shrink-0 rounded-full', !active && 'opacity-40')}
        style={{ backgroundColor: color }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn('h-0.5 w-4 shrink-0 rounded-full', !active && 'opacity-40')}
      style={{ backgroundColor: color }}
    />
  );
}

export function SeriesLegend({
  items,
  onToggle,
  ariaLabel = '系列开关',
}: {
  items: LegendItem[];
  onToggle: (id: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.active}
          title={`${item.label}，点击${item.active ? '隐藏' : '显示'}`}
          onClick={() => onToggle(item.id)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
            item.active
              ? 'border-slate-200 bg-white text-slate-700 shadow-sm'
              : 'border-transparent bg-slate-100 text-slate-400 hover:bg-slate-100/80',
          )}
        >
          <Swatch color={item.color} shape={item.shape ?? 'line'} active={item.active} />
          <span className="whitespace-nowrap">{item.label}</span>
          {item.value ? (
            <span className="whitespace-nowrap text-[10px] font-normal tabular-nums text-slate-500">
              {item.value}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
