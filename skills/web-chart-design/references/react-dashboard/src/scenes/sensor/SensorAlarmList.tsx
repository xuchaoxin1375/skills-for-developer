import { ChartCard } from '../../components/ChartCard';
import { EmptyState } from '../../components/EmptyState';
import { Icon, type IconName } from '../../components/Icon';
import {
  formatDuration,
  formatShortDateTime,
  formatTime,
  sameLocalDay,
} from '../../lib/time';
import type { SensorAlert, SensorAlertKind } from './sensorModel';

const ALERT_META: Record<
  SensorAlertKind,
  { icon: IconName; iconClass: string; label: string }
> = {
  door: {
    icon: 'trending-up',
    iconClass: 'bg-amber-50 text-amber-700 ring-amber-100',
    label: '开门',
  },
  offline: {
    icon: 'wifi-off',
    iconClass: 'bg-slate-100 text-slate-600 ring-slate-200',
    label: '离线',
  },
  'out-of-range': {
    icon: 'alert',
    iconClass: 'bg-red-50 text-red-700 ring-red-100',
    label: '越界',
  },
};

function alertTimeText(alert: SensorAlert): string {
  if (alert.end <= alert.start + 1000) {
    return formatShortDateTime(alert.start);
  }
  const end = sameLocalDay(alert.start, alert.end)
    ? formatTime(alert.end, false)
    : formatShortDateTime(alert.end, false);
  return `${formatShortDateTime(alert.start, false)} – ${end}`;
}

function alertDuration(alert: SensorAlert): string | null {
  // 越界的 time span 是桶范围，真实越界样本数在 detail 里；不把桶范围写成“持续”。
  if (alert.kind === 'out-of-range') return null;
  const sec = (alert.end - alert.start) / 1000;
  if (sec < 1) return null;
  return formatDuration(sec);
}

export function SensorAlarmList({
  alerts,
  loading = false,
}: {
  alerts: SensorAlert[];
  loading?: boolean;
}) {
  const visible = alerts.slice(0, 12);

  return (
    <ChartCard
      title="事件与告警"
      subtitle="开门、离线与温度越界共用一条时间线；越界按连续样本合并。"
      badges={
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
          {alerts.length} 条
        </span>
      }
      footer={
        alerts.length > visible.length ? (
          <span>仅显示最近 {visible.length} 条，共有 {alerts.length} 条记录。</span>
        ) : (
          <span>告警为演示规则：任一点位越出 2–8 ℃ 即记录。</span>
        )
      }
    >
      <div className="max-h-[320px] overflow-auto px-3 pb-3">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[11px] text-slate-500">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
            正在整理事件…
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            compact
            icon="check"
            title="当前窗口没有事件"
            description="实时模式里注入开门或离线事件后，这里会出现记录。"
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((alert) => {
              const meta = ALERT_META[alert.kind];
              const duration = alertDuration(alert);
              return (
                <li
                  key={alert.id}
                  className="flex items-start gap-2.5 py-2.5 first:pt-1 last:pb-1"
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ${meta.iconClass}`}
                  >
                    <Icon name={meta.icon} className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-800">
                        {alert.title}
                      </span>
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
                        {meta.label}
                      </span>
                      {alert.ongoing ? (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">
                          进行中
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
                      {alert.detail}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-4 text-slate-400 tabular-nums">
                      {alertTimeText(alert)}
                      {duration ? ` · 持续 ${duration}` : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ChartCard>
  );
}
