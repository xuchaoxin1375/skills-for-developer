import type { ReactNode } from 'react';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        {children}
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-8 text-[11px] leading-5 text-slate-400 sm:px-6">
        参考实现 · 数据为模拟 · 图表规则以 web-chart-design skill 为准
      </footer>
    </div>
  );
}
