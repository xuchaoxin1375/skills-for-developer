import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function AppShell({
  tabs,
  children,
}: {
  tabs: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <Icon name="activity" className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Web Chart Design
              </p>
              <h1 className="truncate text-[15px] font-semibold text-slate-900">
                监控图表参考实现
              </h1>
            </div>
            <div className="ml-auto hidden items-center gap-1.5 sm:flex">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                React 19
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                ECharts 6
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Tailwind 4
              </span>
            </div>
          </div>
          <div className="pb-3 pt-3">{tabs}</div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">
        {children}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 text-[11px] leading-5 text-slate-400 sm:px-6">
        参考实现 · 数据为模拟 · 图表规则以 web-chart-design skill 为准
      </footer>
    </div>
  );
}
