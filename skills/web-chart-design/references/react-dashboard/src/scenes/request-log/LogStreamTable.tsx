import { ChartCard } from '../../components/ChartCard';
import { EmptyState } from '../../components/EmptyState';
import { StatusPill } from '../../components/StatusPill';
import { formatDateTime, formatLatency, formatTime } from '../../lib/time';
import {
  STATUS_LABELS,
  type LogEntry,
  type StatusClass,
} from './requestLogModel';

const METHOD_STYLES: Record<string, string> = {
  GET: 'bg-teal-50 text-teal-700',
  POST: 'bg-indigo-50 text-indigo-700',
  PUT: 'bg-amber-50 text-amber-700',
  PATCH: 'bg-amber-50 text-amber-700',
  DELETE: 'bg-red-50 text-red-700',
};

const STATUS_STYLES: Record<StatusClass, string> = {
  '2xx': 'bg-emerald-50 text-emerald-700',
  '3xx': 'bg-sky-50 text-sky-700',
  '4xx': 'bg-amber-50 text-amber-700',
  '5xx': 'bg-red-50 text-red-700',
};

function latencyClass(ms: number): string {
  if (ms >= 1500) return 'text-red-600';
  if (ms >= 800) return 'text-amber-600';
  return 'text-slate-500';
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 text-caption font-semibold ${
        METHOD_STYLES[method] ?? 'bg-slate-100 text-slate-600'
      }`}
    >
      {method}
    </span>
  );
}

function StatusBadge({
  status,
  statusClass,
}: {
  status: number;
  statusClass: StatusClass;
}) {
  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 text-caption font-semibold tabular-nums ${STATUS_STYLES[statusClass]}`}
      title={STATUS_LABELS[statusClass]}
    >
      {status}
    </span>
  );
}

function Latency({ ms }: { ms: number }) {
  return (
    <span className={`whitespace-nowrap text-ui tabular-nums ${latencyClass(ms)}`}>
      {formatLatency(ms)}
    </span>
  );
}

export function LogStreamTable({
  entries,
  paused,
  mode = 'live',
}: {
  entries: LogEntry[];
  paused: boolean;
  mode?: 'live' | 'history';
}) {
  const rows = [...entries].reverse().slice(0, 10);
  const history = mode === 'history';

  return (
    <ChartCard
      title={history ? '历史日志样本' : '实时日志流'}
      subtitle={
        history
          ? '抽样展示区间末段请求；请求计数与分位以聚合图为准。'
          : '抽样展示最新请求；请求计数与分位以聚合图为准。'
      }
      badges={
        history ? (
          <StatusPill tone="history">历史样本</StatusPill>
        ) : (
          <StatusPill tone={paused ? 'paused' : 'live'} pulse={!paused}>
            {paused ? '已暂停展示' : '实时接收'}
          </StatusPill>
        )
      }
      footer={
        <>
          <span>
            {history ? '显示区间末段' : '显示最近'} {rows.length} 条 · 日志流为抽样
          </span>
          <span className="text-slate-300">·</span>
          <span>服务端日志保留 24 小时</span>
        </>
      }
    >
      <div className="px-3 pb-3">
        {rows.length === 0 ? (
          <EmptyState
            compact
            icon="server"
            title="还没有请求日志"
            description={
              history
                ? '该区间没有抽样请求；检查起止时间或扩大范围。'
                : '实时引擎会在下一秒写入新的请求记录。'
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-slate-100 sm:hidden">
              {rows.map((entry) => (
                <li
                  key={entry.id}
                  className={entry.statusClass === '5xx' ? 'bg-red-50/40' : undefined}
                >
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="whitespace-nowrap text-caption text-slate-500 tabular-nums"
                        title={formatDateTime(entry.t)}
                      >
                        {formatTime(entry.t, true)}
                      </span>
                      <MethodBadge method={entry.method} />
                      <StatusBadge
                        status={entry.status}
                        statusClass={entry.statusClass}
                      />
                    </div>
                    <Latency ms={entry.latencyMs} />
                  </div>
                  <p
                    className="truncate pb-2 pt-0.5 font-mono text-ui text-slate-600"
                    title={entry.path}
                  >
                    {entry.path}
                  </p>
                </li>
              ))}
            </ul>

            <div className="hidden sm:block">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">最近请求日志</caption>
                <thead>
                  <tr className="text-caption font-medium text-slate-500">
                    <th scope="col" className="pb-1.5 pr-2 font-medium">
                      时间
                    </th>
                    <th scope="col" className="pb-1.5 pr-2 font-medium">
                      方法
                    </th>
                    <th scope="col" className="pb-1.5 pr-2 font-medium">
                      路径
                    </th>
                    <th scope="col" className="pb-1.5 pr-2 text-right font-medium">
                      状态
                    </th>
                    <th scope="col" className="pb-1.5 text-right font-medium">
                      延迟
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((entry) => (
                    <tr
                      key={entry.id}
                      className={
                        entry.statusClass === '5xx'
                          ? 'bg-red-50/40'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td
                        className="whitespace-nowrap py-2.5 pr-2 text-ui text-slate-500 tabular-nums"
                        title={formatDateTime(entry.t)}
                      >
                        {formatTime(entry.t, true)}
                      </td>
                      <td className="py-2.5 pr-2">
                        <MethodBadge method={entry.method} />
                      </td>
                      <td
                        className="max-w-[260px] truncate py-2.5 pr-2 font-mono text-ui text-slate-600"
                        title={entry.path}
                      >
                        {entry.path}
                      </td>
                      <td className="py-2.5 pr-2 text-right">
                        <StatusBadge
                          status={entry.status}
                          statusClass={entry.statusClass}
                        />
                      </td>
                      <td className="py-2.5 text-right">
                        <Latency ms={entry.latencyMs} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </ChartCard>
  );
}
