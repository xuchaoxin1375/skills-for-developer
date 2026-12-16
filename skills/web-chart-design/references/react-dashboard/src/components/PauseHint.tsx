import { Icon } from './Icon';

export function PauseHint({
  onResume,
  onResetZoom,
  message = '已暂停展示 · 数据仍在采集',
}: {
  onResume: () => void;
  onResetZoom: () => void;
  message?: string;
}) {
  return (
    <div
      className="hint-enter flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-ui text-amber-800"
      role="status"
    >
      <Icon name="pause" className="h-4 w-4 shrink-0" />
      <span className="min-w-0">{message}</span>
      <span className="ml-auto flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onResume}
          className="rounded-md bg-amber-600 px-2.5 py-1 text-ui font-medium text-white transition hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          继续
        </button>
        <button
          type="button"
          onClick={onResetZoom}
          className="rounded-md border border-amber-300 bg-white/70 px-2.5 py-1 text-ui font-medium text-amber-800 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          重置视角
        </button>
      </span>
    </div>
  );
}
