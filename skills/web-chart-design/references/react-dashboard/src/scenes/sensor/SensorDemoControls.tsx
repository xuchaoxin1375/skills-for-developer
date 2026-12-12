import { useEffect, useState } from 'react';
import {
  DemoActionButton,
  DemoConsole,
  DemoSlider,
} from '../../components/DemoConsole';
import { SECOND, formatDecimal, formatDuration } from '../../lib/time';
import type { SensorDemoConfig } from './sensorModel';

const EVENT_SEC = 30;

function remainingSeconds(
  until: number | null,
  now: number,
  durationSec: number,
): number {
  if (until === null) return 0;
  return Math.max(
    0,
    Math.min(durationSec, Math.ceil((until - now) / SECOND)),
  );
}

export function SensorDemoControls({
  mode,
  demo,
  onChange,
  onDoor,
  onOffline,
  onReset,
}: {
  mode: 'live' | 'history';
  demo: SensorDemoConfig;
  onChange: (demo: SensorDemoConfig) => void;
  onDoor: () => void;
  onOffline: () => void;
  onReset: () => void;
}) {
  const activeUntil = Math.max(
    demo.doorUntil ?? 0,
    demo.offlineUntil ?? 0,
  );
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    if (mode !== 'live' || activeUntil <= Date.now()) return;
    const id = window.setInterval(() => {
      const next = Date.now();
      setClock(next);
      if (next >= activeUntil) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, activeUntil]);

  const doorRemaining = remainingSeconds(demo.doorUntil, clock, EVENT_SEC);
  const offlineRemaining = remainingSeconds(
    demo.offlineUntil,
    clock,
    EVENT_SEC,
  );
  const doorActive = doorRemaining > 0;
  const offlineActive = offlineRemaining > 0;
  const hasDemo =
    demo.baselineOffset !== 0 ||
    demo.volatility !== 1 ||
    demo.doorStartedAt !== null ||
    demo.offlineStartedAt !== null;

  return (
    <DemoConsole
      title="传感器演示控制台"
      description="注入开门升温或设备离线，调整基线漂移与波动幅度。只影响后续实时采样，不改写已生成的数据。"
      defaultOpen={false}
      disabled={mode !== 'live'}
      disabledNote="演示控制只在实时模式生效；历史回放由固定的历史事件种子生成。"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <DemoSlider
          label="基线偏移"
          value={demo.baselineOffset}
          min={-2}
          max={2}
          step={0.1}
          valueText={`${demo.baselineOffset > 0 ? '+' : ''}${formatDecimal(
            demo.baselineOffset,
            1,
          )} °C`}
          onChange={(value) =>
            onChange({ ...demo, baselineOffset: value })
          }
          hint="整体抬高/降低三个探头的温度水平。"
        />
        <DemoSlider
          label="波动幅度"
          value={demo.volatility}
          min={0}
          max={2}
          step={0.1}
          valueText={`${formatDecimal(demo.volatility, 1)}×`}
          onChange={(value) =>
            onChange({ ...demo, volatility: value })
          }
          hint="放大或抑制采样噪声；0 表示平滑曲线。"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <DemoActionButton
          icon="trending-up"
          onClick={onDoor}
          disabled={doorActive}
          remainingSec={doorActive ? doorRemaining : null}
        >
          开门升温 {EVENT_SEC} 秒
        </DemoActionButton>
        <DemoActionButton
          icon="wifi-off"
          tone="slate"
          onClick={onOffline}
          disabled={offlineActive}
          remainingSec={offlineActive ? offlineRemaining : null}
        >
          模拟离线 {EVENT_SEC} 秒
        </DemoActionButton>
        <button
          type="button"
          onClick={onReset}
          disabled={!hasDemo}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          重置演示
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
        <span>
          开门：
          {doorActive
            ? `进行中 · 剩 ${doorRemaining} 秒`
            : demo.doorStartedAt !== null
              ? '已结束'
              : '未注入'}
        </span>
        <span>
          离线：
          {offlineActive
            ? `进行中 · 剩 ${offlineRemaining} 秒`
            : demo.offlineStartedAt !== null
              ? '已结束'
              : '未注入'}
        </span>
        {demo.offlineStartedAt !== null &&
        demo.offlineUntil !== null &&
        !offlineActive ? (
          <span>
            上次缺口{' '}
            {formatDuration((demo.offlineUntil - demo.offlineStartedAt) / 1000)}
          </span>
        ) : null}
      </div>
    </DemoConsole>
  );
}
