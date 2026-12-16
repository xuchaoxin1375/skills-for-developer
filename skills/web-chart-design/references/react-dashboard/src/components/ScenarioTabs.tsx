import { useRef } from 'react';
import { cn } from '../lib/cn';

export type Scenario = 'sensor' | 'request-log';

interface TabItem {
  id: Scenario;
  label: string;
}

const TABS: TabItem[] = [
  { id: 'sensor', label: '传感器采集' },
  { id: 'request-log', label: '请求日志' },
];

export function ScenarioTabs({
  value,
  onChange,
  className,
}: {
  value: Scenario;
  onChange: (value: Scenario) => void;
  className?: string;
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
      className={cn(
        'inline-flex min-w-0 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5',
        className,
      )}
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
              'whitespace-nowrap rounded-md px-3 py-1.5 text-ui font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300',
              active
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-800',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
