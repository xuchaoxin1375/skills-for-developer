import { useRef } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';

export type Scenario = 'sensor' | 'request-log';

interface TabItem {
  id: Scenario;
  label: string;
  description: string;
  icon: IconName;
  accent: string;
}

const TABS: TabItem[] = [
  {
    id: 'sensor',
    label: '传感器采集',
    description: '冷链温度 · 采集频率',
    icon: 'thermometer',
    accent: 'text-teal-700',
  },
  {
    id: 'request-log',
    label: '请求日志',
    description: '网站 API · 聚合桶宽',
    icon: 'server',
    accent: 'text-indigo-700',
  },
];

export function ScenarioTabs({
  value,
  onChange,
}: {
  value: Scenario;
  onChange: (value: Scenario) => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusTab = (index: number) => {
    const nextIndex = (index + TABS.length) % TABS.length;
    const next = TABS[nextIndex];
    refs.current[nextIndex]?.focus();
    onChange(next.id);
  };

  const onKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      focusTab(index + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      focusTab(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(TABS.length - 1);
    }
  };

  return (
    <div
      className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
      role="tablist"
      aria-label="场景"
    >
      {TABS.map((tab, index) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active}
            aria-controls={active ? `panel-${tab.id}` : undefined}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-left transition',
              active
                ? 'border-slate-200 bg-white shadow-sm'
                : 'border-transparent text-slate-500 hover:bg-white/60 hover:text-slate-700',
            )}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                active ? 'bg-slate-900 text-white' : 'bg-slate-200/70 text-slate-500',
              )}
            >
              <Icon name={tab.icon} className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span
                className={cn(
                  'block truncate text-xs font-semibold',
                  active ? tab.accent : 'text-slate-600',
                )}
              >
                {tab.label}
              </span>
              <span className="hidden truncate text-[10px] text-slate-400 sm:block">
                {tab.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
