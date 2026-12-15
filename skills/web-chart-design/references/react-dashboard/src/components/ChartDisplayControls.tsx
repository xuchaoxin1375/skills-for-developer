import type { ChartDisplaySettings } from '../lib/useChartDisplaySettings';

export function ChartDisplayControls({
  value,
  onChange,
}: {
  value: ChartDisplaySettings;
  onChange: (patch: Partial<ChartDisplaySettings>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-600">
      <span className="font-medium text-slate-500">显示</span>

      <label className="inline-flex cursor-pointer items-center gap-1.5">
        <input
          type="checkbox"
          checked={value.splitShowX}
          onChange={(event) =>
            onChange({ splitShowX: event.target.checked })
          }
          className="h-3.5 w-3.5 accent-indigo-600"
        />
        分图X轴
      </label>

      <label className="inline-flex cursor-pointer items-center gap-1.5">
        <input
          type="checkbox"
          checked={value.showSymbol}
          onChange={(event) =>
            onChange({ showSymbol: event.target.checked })
          }
          className="h-3.5 w-3.5 accent-indigo-600"
        />
        节点
      </label>

      <label className="inline-flex items-center gap-2">
        <span>线宽</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.5}
          value={value.lineWidth}
          onChange={(event) =>
            onChange({ lineWidth: Number(event.target.value) })
          }
          className="h-3.5 w-16 accent-indigo-600"
        />
        <span className="w-3 text-right tabular-nums text-slate-500">
          {value.lineWidth}
        </span>
      </label>

      <label className="inline-flex cursor-pointer items-center gap-1.5">
        <input
          type="checkbox"
          checked={value.animation}
          onChange={(event) =>
            onChange({ animation: event.target.checked })
          }
          className="h-3.5 w-3.5 accent-indigo-600"
        />
        动画
      </label>
    </div>
  );
}
