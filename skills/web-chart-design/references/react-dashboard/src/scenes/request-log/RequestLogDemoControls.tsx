import { useEffect, useState } from 'react';
import {
  DemoActionButton,
  DemoConsole,
  DemoSlider,
} from '../../components/DemoConsole';
import { SECOND, formatDecimal } from '../../lib/time';
import type { RequestLogDemoConfig } from './requestLogModel';

const EVENT_SEC = 90;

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

export function RequestLogDemoControls({
  demo,
  paused,
  historyMode = false,
  onChange,
  onError,
  onLatency,
  onReset,
}: {
  demo: RequestLogDemoConfig;
  paused: boolean;
  historyMode?: boolean;
  onChange: (demo: RequestLogDemoConfig) => void;
  onError: () => void;
  onLatency: () => void;
  onReset: () => void;
}) {
  const activeUntil = Math.max(
    demo.errorUntil ?? 0,
    demo.latencyUntil ?? 0,
  );
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    if (activeUntil <= Date.now()) return;
    const id = window.setInterval(() => {
      const next = Date.now();
      setClock(next);
      if (next >= activeUntil) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeUntil]);

  const errorRemaining = remainingSeconds(demo.errorUntil, clock, EVENT_SEC);
  const latencyRemaining = remainingSeconds(
    demo.latencyUntil,
    clock,
    EVENT_SEC,
  );
  const errorActive = errorRemaining > 0;
  const latencyActive = latencyRemaining > 0;
  const hasDemo =
    demo.trafficMultiplier !== 1 ||
    demo.errorStartedAt !== null ||
    demo.latencyStartedAt !== null;

  return (
    <DemoConsole
      title="请求演示控制台"
      description="调整流量倍率，注入 5xx 故障或延迟抖动。只影响后续秒级日志，不回填已生成的桶。"
      defaultOpen={false}
      disabled={paused || historyMode}
      disabledNote={
        historyMode
          ? '历史区间是静态回放；切回实时后可注入故障。'
          : '先继续实时展示，再注入故障；暂停只冻结图表，日志引擎仍在写入。'
      }
    >
      <DemoSlider
        label="流量倍率"
        value={demo.trafficMultiplier}
        min={0.4}
        max={2}
        step={0.1}
        valueText={`${formatDecimal(demo.trafficMultiplier, 1)}×`}
        onChange={(value) =>
          onChange({ ...demo, trafficMultiplier: value })
        }
        hint="按倍率缩放基准 RPS；窗口内总量与柱高会随之变化。"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <DemoActionButton
          icon="alert"
          tone="red"
          onClick={onError}
          disabled={errorActive}
          remainingSec={errorActive ? errorRemaining : null}
        >
          注入 5xx 故障 {EVENT_SEC} 秒
        </DemoActionButton>
        <DemoActionButton
          icon="trending-up"
          tone="amber"
          onClick={onLatency}
          disabled={latencyActive}
          remainingSec={latencyActive ? latencyRemaining : null}
        >
          延迟抖动 {EVENT_SEC} 秒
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
          5xx 故障：
          {errorActive
            ? `进行中 · 剩 ${errorRemaining} 秒`
            : demo.errorStartedAt !== null
              ? '已结束'
              : '未注入'}
        </span>
        <span>
          延迟抖动：
          {latencyActive
            ? `进行中 · 剩 ${latencyRemaining} 秒`
            : demo.latencyStartedAt !== null
              ? '已结束'
              : '未注入'}
        </span>
      </div>
    </DemoConsole>
  );
}
