import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

export interface UsageSection {
  title: string;
  icon: IconName;
  points: string[];
}

export function UsageNotes({
  sections,
  embedded = false,
}: {
  sections: UsageSection[];
  embedded?: boolean;
}) {
  return (
    <details
      className={cn(
        'group',
        embedded
          ? 'border-0'
          : 'rounded-2xl border border-slate-200 bg-white shadow-sm',
      )}
    >
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center gap-2.5',
          embedded
            ? 'mx-3 my-2.5 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3.5 py-2.5 sm:mx-4'
            : 'px-4 py-3.5 sm:px-5',
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <Icon name="info" className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold text-slate-700">
          {embedded ? '使用说明' : '口径与使用说明'}
        </span>
        <span className="hidden text-[11px] text-slate-400 sm:inline">
          {embedded ? '时间窗口、聚合与交互速览' : '时间窗口、聚合、暂停与演示边界'}
        </span>
        <span className="ml-auto flex items-center gap-1 text-[11px] font-medium text-indigo-600">
          {embedded ? '了解' : '展开'}
          <Icon
            name="chevron-down"
            className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180"
          />
        </span>
      </summary>
      <div
        className={cn(
          embedded
            ? 'border-t border-slate-100 px-4 pb-4 pt-3'
            : 'border-t border-slate-100 px-4 pb-4 pt-3 sm:px-5',
        )}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {sections.map((section) => (
            <div
              key={section.title}
              className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3"
            >
              <div className="flex items-center gap-1.5">
                <Icon name={section.icon} className="h-3.5 w-3.5 text-slate-400" />
                <h3 className="text-[11px] font-semibold text-slate-700">
                  {section.title}
                </h3>
              </div>
              <ul className="mt-1.5 space-y-1">
                {section.points.map((point) => (
                  <li
                    key={point}
                    className="flex gap-1.5 text-[11px] leading-5 text-slate-500"
                  >
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-300" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}

