import { useEffect, useMemo, useReducer, useRef } from 'react';
import {
  FULL_ZOOM,
  SECOND,
  countPoints,
  floorToStep,
  pickAutoBucket,
  rangeDurationSec,
  targetPointsForWidth,
  type BucketMode,
  type TimeRange,
  type ZoomState,
} from '../../lib/time';
import { useInterval } from '../../lib/useInterval';
import {
  DEFAULT_DEMO,
  DEFAULT_HISTORY_SEC,
  DEFAULT_MANUAL_BUCKET_SEC,
  DEFAULT_SAMPLING_SEC,
  DEFAULT_WINDOW_SEC,
  MAX_HISTORY_POINTS,
  PROBES,
  RETENTION_SEC,
  SAMPLING_PRESETS_SEC,
  SOURCE_RESOLUTION_SEC,
  advanceSensorLiveEngine,
  aggregateSensorHistory,
  computeSensorKpis,
  createSensorLiveEngine,
  demoEvents,
  isValidLiveCombination,
  livePointCount,
  sensorEventRange,
  snapshotSensorEngine,
  type ProbeId,
  type SensorDemoConfig,
  type SensorEvent,
  type SensorHistoryResult,
  type SensorKpis,
  type SensorLiveEngine,
  type SensorLiveSnapshot,
  type SensorSample,
} from './sensorModel';

export type SensorMode = 'live' | 'history';
export type SensorViewMode = 'combined' | 'split';

const STORAGE_KEY = 'web-chart-design:sensor:v1';

interface PersistedSensorSettings {
  windowSec: number;
  samplingSec: number;
  bucketMode: BucketMode;
  manualBucketSec: number;
  visibleProbes: ProbeId[];
  viewMode: SensorViewMode;
}

export interface SensorState {
  mode: SensorMode;
  windowSec: number;
  samplingSec: number;
  paused: boolean;
  visibleProbes: ProbeId[];
  viewMode: SensorViewMode;
  zoom: ZoomState;
  historyRange: TimeRange;
  bucketMode: BucketMode;
  manualBucketSec: number;
  history: SensorHistoryResult | null;
  historyLoading: boolean;
  historyError: string | null;
  liveSamples: SensorSample[];
  liveEvents: SensorEvent[];
  now: number;
  liveLastAt: number | null;
  demo: SensorDemoConfig;
}

type SensorAction =
  | { type: 'set-mode'; mode: SensorMode; range?: TimeRange }
  | { type: 'set-window'; windowSec: number }
  | { type: 'set-sampling'; samplingSec: number }
  | { type: 'set-paused'; paused: boolean }
  | { type: 'set-visible-probes'; probes: ProbeId[] }
  | { type: 'toggle-probe'; probeId: ProbeId }
  | { type: 'set-view-mode'; viewMode: SensorViewMode }
  | { type: 'set-zoom'; zoom: ZoomState }
  | { type: 'set-bucket-mode'; bucketMode: BucketMode }
  | { type: 'set-manual-bucket'; bucketSec: number }
  | { type: 'set-history-range'; range: TimeRange }
  | { type: 'history-loading' }
  | { type: 'history-loaded'; result: SensorHistoryResult }
  | { type: 'history-error'; message: string }
  | { type: 'live-engine-reset'; snapshot: SensorLiveSnapshot }
  | { type: 'live-sync'; snapshot: SensorLiveSnapshot }
  | { type: 'set-demo'; demo: SensorDemoConfig }
  | { type: 'reset-demo' }
  | { type: 'clear-history-error' };

function isProbeId(value: unknown): value is ProbeId {
  return PROBES.some((probe) => probe.id === value);
}

function readStoredSettings(): Partial<PersistedSensorSettings> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Partial<PersistedSensorSettings>)
      : {};
  } catch {
    return {};
  }
}

function writeStoredSettings(settings: PersistedSensorSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage 不可用时静默降级。
  }
}

function defaultHistoryRange(now = Date.now()): TimeRange {
  const end = floorToStep(now, SOURCE_RESOLUTION_SEC);
  return { start: end - DEFAULT_HISTORY_SEC * SECOND, end };
}

function normalizeSettings(): Required<PersistedSensorSettings> {
  const saved = readStoredSettings();
  let windowSec =
    typeof saved.windowSec === 'number' &&
    Number.isFinite(saved.windowSec) &&
    saved.windowSec >= 10 &&
    saved.windowSec <= RETENTION_SEC
      ? Math.round(saved.windowSec)
      : DEFAULT_WINDOW_SEC;
  let samplingSec =
    typeof saved.samplingSec === 'number' &&
    SAMPLING_PRESETS_SEC.includes(saved.samplingSec)
      ? saved.samplingSec
      : DEFAULT_SAMPLING_SEC;

  if (!isValidLiveCombination(windowSec, samplingSec)) {
    const fittedSampling = SAMPLING_PRESETS_SEC.find((preset) =>
      isValidLiveCombination(windowSec, preset),
    );
    if (fittedSampling) {
      samplingSec = fittedSampling;
    } else {
      windowSec = DEFAULT_WINDOW_SEC;
      samplingSec = DEFAULT_SAMPLING_SEC;
    }
  }

  const bucketMode: BucketMode = saved.bucketMode === 'manual' ? 'manual' : 'auto';
  const manualBucketSec =
    typeof saved.manualBucketSec === 'number' &&
    Number.isFinite(saved.manualBucketSec) &&
    saved.manualBucketSec >= SOURCE_RESOLUTION_SEC
      ? saved.manualBucketSec
      : DEFAULT_MANUAL_BUCKET_SEC;
  const savedProbes = Array.isArray(saved.visibleProbes)
    ? saved.visibleProbes.filter(isProbeId)
    : [];
  const visibleProbes = savedProbes.length > 0 ? savedProbes : PROBES.map((probe) => probe.id);
  const viewMode: SensorViewMode =
    saved.viewMode === 'split' && visibleProbes.length >= 2
      ? 'split'
      : 'combined';

  return {
    windowSec,
    samplingSec,
    bucketMode,
    manualBucketSec,
    visibleProbes,
    viewMode,
  };
}

function createInitialState(): SensorState {
  const settings = normalizeSettings();
  const demo = DEFAULT_DEMO;
  const engine = createSensorLiveEngine(
    Date.now(),
    settings.windowSec,
    settings.samplingSec,
    demo,
  );
  return {
    mode: 'live',
    ...settings,
    paused: false,
    zoom: FULL_ZOOM,
    historyRange: defaultHistoryRange(),
    history: null,
    historyLoading: false,
    historyError: null,
    liveSamples: engine.samples,
    liveEvents: engine.events,
    now: engine.now,
    liveLastAt: engine.lastAt,
    demo,
  };
}

function reducer(state: SensorState, action: SensorAction): SensorState {
  switch (action.type) {
    case 'set-mode': {
      if (action.mode === 'history') {
        return {
          ...state,
          mode: 'history',
          paused: false,
          zoom: FULL_ZOOM,
          historyRange: action.range ?? defaultHistoryRange(),
          history: null,
          historyLoading: true,
          historyError: null,
        };
      }
      return {
        ...state,
        mode: 'live',
        paused: false,
        zoom: FULL_ZOOM,
        historyLoading: false,
        historyError: null,
      };
    }
    case 'set-window':
      if (!isValidLiveCombination(action.windowSec, state.samplingSec)) return state;
      return { ...state, windowSec: action.windowSec, zoom: FULL_ZOOM };
    case 'set-sampling':
      if (!isValidLiveCombination(state.windowSec, action.samplingSec)) return state;
      return { ...state, samplingSec: action.samplingSec, zoom: FULL_ZOOM };
    case 'set-paused':
      return { ...state, paused: action.paused };
    case 'set-visible-probes': {
      const probes = PROBES.map((probe) => probe.id).filter((id) =>
        action.probes.includes(id),
      );
      if (probes.length === 0) return state;
      return {
        ...state,
        visibleProbes: probes,
        viewMode: probes.length < 2 ? 'combined' : state.viewMode,
      };
    }
    case 'toggle-probe': {
      const visible = new Set(state.visibleProbes);
      if (visible.has(action.probeId)) {
        if (visible.size <= 1) return state;
        visible.delete(action.probeId);
      } else {
        visible.add(action.probeId);
      }
      const visibleProbes = PROBES.map((probe) => probe.id).filter((id) =>
        visible.has(id),
      );
      return {
        ...state,
        visibleProbes,
        viewMode:
          visibleProbes.length < 2 ? 'combined' : state.viewMode,
      };
    }
    case 'set-view-mode':
      return { ...state, viewMode: action.viewMode, zoom: FULL_ZOOM };
    case 'set-zoom': {
      const zoomed =
        action.zoom.start > 0.5 || action.zoom.end < 99.5;
      return {
        ...state,
        zoom: action.zoom,
        paused: state.mode === 'live' && zoomed ? true : state.paused,
      };
    }
    case 'set-bucket-mode':
      return {
        ...state,
        bucketMode: action.bucketMode,
        manualBucketSec: Math.max(SOURCE_RESOLUTION_SEC, state.manualBucketSec),
      };
    case 'set-manual-bucket':
      return {
        ...state,
        bucketMode: 'manual',
        manualBucketSec: Math.max(SOURCE_RESOLUTION_SEC, action.bucketSec),
      };
    case 'set-history-range':
      return {
        ...state,
        mode: 'history',
        historyRange: action.range,
        historyLoading: true,
        historyError: null,
        paused: false,
        zoom: FULL_ZOOM,
      };
    case 'history-loading':
      return { ...state, historyLoading: true, historyError: null };
    case 'history-loaded':
      return {
        ...state,
        history: action.result,
        historyLoading: false,
        historyError: null,
      };
    case 'history-error':
      return {
        ...state,
        historyLoading: false,
        historyError: action.message,
      };
    case 'live-engine-reset':
    case 'live-sync':
      return {
        ...state,
        liveSamples: action.snapshot.samples,
        liveEvents: action.snapshot.events,
        now: action.snapshot.now,
        liveLastAt: action.snapshot.lastAt,
      };
    case 'set-demo': {
      const demo = action.demo;
      return { ...state, demo, liveEvents: demoEvents(demo) };
    }
    case 'reset-demo':
      return { ...state, demo: DEFAULT_DEMO, liveEvents: [] };
    case 'clear-history-error':
      return { ...state, historyError: null };
    default:
      return state;
  }
}

export interface SensorSceneModel {
  state: SensorState;
  targetPoints: number;
  livePoints: number;
  historyBucketSec: number;
  historyPointCount: number;
  xRange: TimeRange;
  events: SensorEvent[];
  kpis: SensorKpis;
  actions: {
    setMode: (mode: SensorMode) => void;
    setWindow: (windowSec: number) => void;
    setSampling: (samplingSec: number) => void;
    togglePaused: () => void;
    setVisibleProbes: (probeIds: ProbeId[]) => void;
    toggleProbe: (probeId: ProbeId) => void;
    setViewMode: (viewMode: SensorViewMode) => void;
    setZoom: (zoom: ZoomState) => void;
    resume: () => void;
    resetZoom: () => void;
    setBucketMode: (mode: BucketMode) => void;
    setManualBucket: (bucketSec: number) => string | null;
    applyHistoryRange: (range: TimeRange) => string | null;
    injectDoor: () => void;
    injectOffline: () => void;
    setDemo: (demo: SensorDemoConfig) => void;
    resetDemo: () => void;
    clearHistoryError: () => void;
  };
}

export function useSensorScene(chartWidth: number): SensorSceneModel {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  const stateRef = useRef(state);
  const pausedRef = useRef(state.paused);
  const demoRef = useRef(state.demo);
  const engineRef = useRef<SensorLiveEngine | null>(null);

  useEffect(() => {
    stateRef.current = state;
    pausedRef.current = state.paused;
    demoRef.current = state.demo;
  }, [state]);

  useEffect(() => {
    if (state.mode !== 'live') return;
    const engine = createSensorLiveEngine(
      Date.now(),
      state.windowSec,
      state.samplingSec,
      demoRef.current,
    );
    engineRef.current = engine;
    dispatch({ type: 'live-engine-reset', snapshot: snapshotSensorEngine(engine) });
  }, [state.mode, state.windowSec, state.samplingSec]);

  useInterval(
    () => {
      const engine = engineRef.current;
      if (!engine || stateRef.current.mode !== 'live') return;
      advanceSensorLiveEngine(engine, Date.now(), demoRef.current);
      if (!pausedRef.current) {
        dispatch({ type: 'live-sync', snapshot: snapshotSensorEngine(engine) });
      }
    },
    state.mode === 'live' ? state.samplingSec * SECOND : null,
  );

  useEffect(() => {
    if (state.mode !== 'live' || state.paused || !engineRef.current) return;
    dispatch({ type: 'live-sync', snapshot: snapshotSensorEngine(engineRef.current) });
  }, [state.mode, state.paused]);

  const targetPoints = useMemo(() => targetPointsForWidth(chartWidth), [chartWidth]);
  const historyDuration = rangeDurationSec(state.historyRange);

  const historyBucketSec = useMemo(() => {
    if (state.mode !== 'history') return state.samplingSec;
    if (state.bucketMode === 'manual') {
      return Math.max(SOURCE_RESOLUTION_SEC, state.manualBucketSec);
    }
    return pickAutoBucket(
      historyDuration,
      targetPoints,
      SOURCE_RESOLUTION_SEC,
    );
  }, [
    state.mode,
    state.bucketMode,
    state.manualBucketSec,
    state.samplingSec,
    historyDuration,
    targetPoints,
  ]);

  const historyPointCount = Math.max(
    1,
    Math.ceil(
      (state.historyRange.end -
        floorToStep(state.historyRange.start, historyBucketSec)) /
        (historyBucketSec * SECOND),
    ),
  );

  useEffect(() => {
    if (state.mode !== 'history') return;
    if (!Number.isFinite(historyDuration) || historyDuration <= 0) {
      dispatch({ type: 'history-error', message: '结束时间必须晚于开始时间' });
      return;
    }
    if (historyDuration > RETENTION_SEC) {
      dispatch({
        type: 'history-error',
        message: '历史数据只保留最近 24 小时，请缩小时间范围',
      });
      return;
    }
    if (historyPointCount > MAX_HISTORY_POINTS) {
      dispatch({
        type: 'history-error',
        message: `当前范围需要 ${historyPointCount} 点，超过渲染预算；请增大聚合桶宽`,
      });
      return;
    }

    let cancelled = false;
    dispatch({ type: 'history-loading' });
    const timer = window.setTimeout(() => {
      try {
        const result = aggregateSensorHistory(
          state.historyRange,
          historyBucketSec,
        );
        if (!cancelled) dispatch({ type: 'history-loaded', result });
      } catch (error) {
        if (!cancelled) {
          dispatch({
            type: 'history-error',
            message: error instanceof Error ? error.message : '历史数据生成失败',
          });
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    state.mode,
    state.historyRange,
    historyBucketSec,
    historyDuration,
    historyPointCount,
  ]);

  useEffect(() => {
    writeStoredSettings({
      windowSec: state.windowSec,
      samplingSec: state.samplingSec,
      bucketMode: state.bucketMode,
      manualBucketSec: state.manualBucketSec,
      visibleProbes: state.visibleProbes,
      viewMode: state.viewMode,
    });
  }, [
    state.windowSec,
    state.samplingSec,
    state.bucketMode,
    state.manualBucketSec,
    state.visibleProbes,
    state.viewMode,
  ]);

  const xRange: TimeRange =
    state.mode === 'live'
      ? { start: state.now - state.windowSec * SECOND, end: state.now }
      : state.history?.range ?? {
          start: floorToStep(state.historyRange.start, historyBucketSec),
          end: state.historyRange.end,
        };

  const events = useMemo(
    () =>
      sensorEventRange(
        state.mode === 'live' ? state.liveEvents : state.history?.events ?? [],
      ),
    [state.mode, state.liveEvents, state.history],
  );

  const kpis = useMemo(
    () =>
      state.mode === 'live'
        ? computeSensorKpis({
            mode: 'live',
            samples: state.liveSamples,
            samplingSec: state.samplingSec,
            now: state.now,
          })
        : computeSensorKpis({
            mode: 'history',
            buckets: state.history?.buckets ?? [],
            bucketSec: historyBucketSec,
          }),
    [state.mode, state.liveSamples, state.samplingSec, state.now, state.history, historyBucketSec],
  );

  const actions = useMemo<SensorSceneModel['actions']>(
    () => ({
      setMode: (mode) => dispatch({ type: 'set-mode', mode }),
      setWindow: (windowSec) => dispatch({ type: 'set-window', windowSec }),
      setSampling: (samplingSec) => dispatch({ type: 'set-sampling', samplingSec }),
      togglePaused: () => dispatch({ type: 'set-paused', paused: !state.paused }),
      setVisibleProbes: (probeIds) =>
        dispatch({ type: 'set-visible-probes', probes: probeIds }),
      toggleProbe: (probeId) => dispatch({ type: 'toggle-probe', probeId }),
      setViewMode: (viewMode) => dispatch({ type: 'set-view-mode', viewMode }),
      setZoom: (zoom) => dispatch({ type: 'set-zoom', zoom }),
      resume: () => dispatch({ type: 'set-paused', paused: false }),
      resetZoom: () => dispatch({ type: 'set-zoom', zoom: FULL_ZOOM }),
      setBucketMode: (mode) => {
        // 自动转手动时以当前自动桶为起点，避免控件值突然跳回旧的手动设置。
        if (mode === 'manual' && state.mode === 'history') {
          dispatch({ type: 'set-manual-bucket', bucketSec: historyBucketSec });
          return;
        }
        dispatch({ type: 'set-bucket-mode', bucketMode: mode });
      },
      setManualBucket: (bucketSec) => {
        if (!Number.isFinite(bucketSec) || bucketSec <= 0) {
          return '请输入大于 0 的桶宽';
        }
        if (bucketSec < SOURCE_RESOLUTION_SEC - 1e-9) {
          return `桶宽不能细于源分辨率 ${SOURCE_RESOLUTION_SEC} 秒；请增大桶宽`;
        }
        if (bucketSec > historyDuration + 1e-9) {
          return '桶宽不能大于当前时间范围；请缩小桶宽或扩大范围';
        }
        const points = countPoints(historyDuration, bucketSec);
        if (points > MAX_HISTORY_POINTS) {
          return `当前区间需要 ${points} 点，超过 ${MAX_HISTORY_POINTS} 点渲染预算；请增大桶宽或缩小范围`;
        }
        dispatch({ type: 'set-manual-bucket', bucketSec });
        return null;
      },
      applyHistoryRange: (range) => {
        const aligned = {
          start: floorToStep(range.start, SOURCE_RESOLUTION_SEC),
          end: floorToStep(range.end, SOURCE_RESOLUTION_SEC),
        };
        if (aligned.start >= aligned.end) {
          return '结束时间必须晚于开始时间';
        }
        if (aligned.end > Date.now()) {
          return '结束时间不能晚于当前时间';
        }
        const duration = rangeDurationSec(aligned);
        if (duration > RETENTION_SEC) {
          return '历史数据只保留最近 24 小时，请缩小时间范围';
        }
        const bucket =
          state.bucketMode === 'manual'
            ? Math.max(SOURCE_RESOLUTION_SEC, state.manualBucketSec)
            : pickAutoBucket(duration, targetPoints, SOURCE_RESOLUTION_SEC);
        const points = Math.max(
          1,
          Math.ceil(
            (aligned.end - floorToStep(aligned.start, bucket)) /
              (bucket * SECOND),
          ),
        );
        if (points > MAX_HISTORY_POINTS) {
          return `当前范围需要 ${points} 点，超过渲染预算；请增大聚合桶宽`;
        }
        dispatch({ type: 'set-history-range', range: aligned });
        return null;
      },
      injectDoor: () => {
        const now = Date.now();
        dispatch({
          type: 'set-demo',
          demo: {
            ...state.demo,
            doorStartedAt: now,
            doorUntil: now + 30 * SECOND,
          },
        });
      },
      injectOffline: () => {
        const now = Date.now();
        dispatch({
          type: 'set-demo',
          demo: {
            ...state.demo,
            offlineStartedAt: now,
            offlineUntil: now + 30 * SECOND,
          },
        });
      },
      setDemo: (demo) => dispatch({ type: 'set-demo', demo }),
      resetDemo: () => dispatch({ type: 'reset-demo' }),
      clearHistoryError: () => dispatch({ type: 'clear-history-error' }),
    }),
    [
      state.paused,
      state.demo,
      state.bucketMode,
      state.manualBucketSec,
      state.mode,
      targetPoints,
      historyDuration,
      historyBucketSec,
    ],
  );

  return {
    state,
    targetPoints,
    livePoints: livePointCount(state.windowSec, state.samplingSec),
    historyBucketSec,
    historyPointCount,
    xRange,
    events,
    kpis,
    actions,
  };
}
