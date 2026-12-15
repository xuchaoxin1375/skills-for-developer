import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon, type IconName } from './Icon';
import { SettingsPanel } from './SettingsPanel';

const ACCENTS = {
  teal: 'bg-teal-50 text-teal-700 ring-teal-100',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-100',
};

/**
 * 单卡片监控面板：头部（场景/模式/动作）→ KPI → 工具栏 → 设置 → 图例 → 图表 → 说明。
 * 与单文件 HTML 参考稿的“一个面板”结构对齐，避免图表、控制在多个卡片之间跳。
 */
export function DashboardPanel({
  id,
  icon,
  accent,
  title,
  subtitle,
  badges,
  tabs,
  modeControl,
  actions,
  kpis,
  toolbar,
  settingsOpen,
  onSettingsClose,
  settings,
  legend,
  children,
  footer,
  notes,
}: {
  id: string;
  icon: IconName;
  accent: keyof typeof ACCENTS;
  title: string;
  subtitle: ReactNode;
  badges?: ReactNode;
  tabs?: ReactNode;
  modeControl?: ReactNode;
  actions?: ReactNode;
  kpis?: ReactNode;
  toolbar: ReactNode;
  settingsOpen: boolean;
  onSettingsClose: () => void;
  settings: ReactNode;
  legend?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  notes?: ReactNode;
}) {
  return (
    <section
      id={id}
      className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-start gap-x-3 gap-y-3 px-4 pb-3.5 pt-4 sm:px-6 sm:pt-5">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1',
            ACCENTS[accent],
          )}
        >
          <Icon name={icon} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            {badges}
          </div>
          <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
            {subtitle}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto sm:justify-end">
          {tabs}
          {modeControl}
          {actions}
        </div>
      </header>

      {kpis ? <div className="border-t border-slate-100">{kpis}</div> : null}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-t border-slate-100 px-4 py-2.5 sm:px-6">
        {toolbar}
      </div>

      <SettingsPanel
        id={`${id}-settings`}
        open={settingsOpen}
        onClose={onSettingsClose}
      >
        {settings}
      </SettingsPanel>

      {legend ? (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2.5 sm:px-6">
          {legend}
        </div>
      ) : null}

      <div className="min-w-0 px-1 pb-1 sm:px-3">{children}</div>

      {footer ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-[10px] text-slate-500 sm:px-6">
          {footer}
        </div>
      ) : null}

      {notes ? <div className="border-t border-slate-100">{notes}</div> : null}
    </section>
  );
}
