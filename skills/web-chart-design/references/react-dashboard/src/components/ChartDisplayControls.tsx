import {
  ANIMATION_STYLE_HINTS,
  ANIMATION_STYLE_LABELS,
  CHART_LINE_WIDTH_MAX,
  CHART_LINE_WIDTH_MIN,
  CHART_LINE_WIDTH_STEP,
  WHEEL_STEP_MAX,
  WHEEL_STEP_MIN,
  WHEEL_STEP_STEP,
  type ChartAnimationStyle,
  type ChartDisplaySettings,
} from '../lib/chartMotion';
import { cn } from '../lib/cn';

const ANIMATION_STYLES: ChartAnimationStyle[] = ['drop', 'draw', 'fade'];

export function ChartDisplayControls({
  value,
  onChange,
  splitMode,
  reducedMotion = false,
}: {
  value: ChartDisplaySettings;
  onChange: (patch: Partial<ChartDisplaySettings>) => void;
  /** 只在分图模式显示逐图横轴开关；切走时保留偏好。 */
  splitMode: boolean;
  reducedMotion?: boolean;
}) {
  const motionDisabled = !value.animation || reducedMotion;
  const animationHint =
    reducedMotion && value.animation
      ? '系统已开启减少动态效果，图表动画与界面过渡暂不播放'
      : !value.animation
        ? '动画已关闭：图表入场、实时更新与界面过渡立即切换'
        : ANIMATION_STYLE_HINTS[value.animationStyle];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-600">
        <span className="font-medium text-slate-500">显示</span>

        {splitMode ? (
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
        ) : null}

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
            min={CHART_LINE_WIDTH_MIN}
            max={CHART_LINE_WIDTH_MAX}
            step={CHART_LINE_WIDTH_STEP}
            value={value.lineWidth}
            onChange={(event) =>
              onChange({ lineWidth: Number(event.target.value) })
            }
            aria-label="线宽"
            className="h-3.5 w-24 accent-indigo-600"
          />
          <span className="w-5 text-right tabular-nums text-slate-500">
            {value.lineWidth}
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-600">
        <span className="font-semibold text-slate-700">动画</span>
        <label
          className="inline-flex cursor-pointer items-center gap-1.5"
          title={
            reducedMotion
              ? '系统已开启减少动态效果：图表动画与界面过渡暂不播放'
              : '关闭后图表入场、实时更新与界面过渡都不再播放动画'
          }
        >
          <input
            type="checkbox"
            checked={value.animation}
            onChange={(event) =>
              onChange({ animation: event.target.checked })
            }
            className="h-3.5 w-3.5 accent-indigo-600"
          />
          启用
        </label>
        <div
          className={cn(
            'inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5',
            motionDisabled && 'opacity-40',
          )}
          role="group"
          aria-label="动画样式"
          aria-disabled={motionDisabled}
        >
          {ANIMATION_STYLES.map((style) => {
            const active = value.animationStyle === style;
            return (
              <button
                key={style}
                type="button"
                aria-pressed={active}
                aria-disabled={motionDisabled}
                disabled={motionDisabled}
                title={
                  style === 'drop'
                    ? '曲线从顶部落入'
                    : style === 'draw'
                      ? '从左向右展开'
                      : '整图渐显'
                }
                onClick={() => onChange({ animationStyle: style })}
                className={cn(
                  'rounded-md px-2 py-0.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed',
                  active && !motionDisabled
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600',
                )}
              >
                {ANIMATION_STYLE_LABELS[style]}
              </button>
            );
          })}
        </div>
        <span className="text-[10px] text-slate-400" role="status">
          {animationHint}
        </span>
      </div>

      <div className="flex flex-col gap-2 border-t border-slate-200 pt-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="font-semibold text-slate-700">滚轮调节窗口</span>
          <span className="text-[10px] text-slate-400">
            开启后：按当前窗口收放；关闭时滚轮不影响图表，页面正常滚动
          </span>
          <label
            className="relative ml-auto inline-flex shrink-0 cursor-pointer items-center"
            title="开启后滚轮调节窗口；关闭时滚轮不影响图表，页面正常滚动"
          >
            <input
              type="checkbox"
              className="peer sr-only"
              checked={value.wheelAdjust}
              aria-label="滚轮调节窗口"
              onChange={(event) =>
                onChange({ wheelAdjust: event.target.checked })
              }
            />
            <span className="h-5 w-10 rounded-full bg-slate-300 transition-colors peer-checked:bg-indigo-500 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-300 peer-focus-visible:ring-offset-1" />
            <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
          </label>
        </div>
        <div
          className={cn(
            'flex flex-wrap items-center gap-2',
            !value.wheelAdjust && 'opacity-40',
          )}
          aria-disabled={!value.wheelAdjust}
        >
          <span className="w-20 text-slate-600">每格变化</span>
          <input
            type="range"
            min={WHEEL_STEP_MIN}
            max={WHEEL_STEP_MAX}
            step={WHEEL_STEP_STEP}
            value={value.wheelStep}
            disabled={!value.wheelAdjust}
            aria-label="滚轮每格变化"
            onChange={(event) =>
              onChange({ wheelStep: Number(event.target.value) })
            }
            className="h-3.5 w-40 accent-indigo-600 disabled:cursor-not-allowed sm:w-56"
          />
          <span className="w-12 text-slate-500 tabular-nums">
            {Math.round(value.wheelStep * 100)}%
          </span>
          <span className="text-[10px] text-slate-400">
            数值越小，每格变化越剧烈
          </span>
        </div>
      </div>
    </div>
  );
}
