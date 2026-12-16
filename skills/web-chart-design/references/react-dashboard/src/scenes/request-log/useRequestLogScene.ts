import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  FULL_ZOOM,
  SECOND,
  bucketLabel,
  clamp,
  countPoints,
  floorToStep,
  formatDuration,
  pickAutoBucket,
  targetPointsForWidth,
  type BucketMode,
  type TimeRange,
  type ZoomState,
} from '../../lib/time';
import { useInterval } from '../../lib/useInterval';
import {
  DEFAULT_LOG_DEMO,
  LOG_HISTORY_MIN_BUCKET_SEC,
  LOG_RETENTION_SEC,
  MAX_LOG_BUCKETS,
  MAX_LOG_ENTRIES,
  STATUS_CLASSES,
  STORAGE_KEY,
  advanceRequestLogLiveEngine,
  aggregateRequestLog,
  aggregateRequestLogRange,
  createRequestLogLiveEngine,
  emptyLogWindowResult,
  fitLogBucketSec,
  isValidLogCombination,
  makeLogEntries,
  snapshotRequestLogEngine,
  type LogBucket,
  type LogEntry,
  type LogSecond,
  type LogWindowResult,
  type RequestLogDemoConfig,
  type RequestLogLiveEngine,
  type RequestLogLiveSnapshot,
  type StatusClass,
} from './requestLogModel';

export type RequestLogMode = 'live' | 'history';
export type RequestLogViewMode = 'split' | 'combined' | 'bar';

const LIVE_WINDOW_MIN_SEC = 10;
const LIVE_WINDOW_MAX_SEC = 6 * 60 * 60;
const LIVE_BUCKET_MIN_SEC = 1;

interface PersistedLogSettings {
  windowSec: number;
  bucketSec: number;
  liveBucketMode: BucketMode;
  liveManualBucketSec: number;
  historyBucketMode: BucketMode;
  historyManualBucketSec: number;
  visibleStatuses: StatusClass[];
  showP95: boolean;
  viewMode: RequestLogViewMode;
}

export interface RequestLogState {
  mode: RequestLogMode;
  windowSec: number;
  bucketSec: number;
  liveBucketMode: BucketMode;
  liveManualBucketSec: number;
  historyRange: TimeRange;
  historyBucketSec: number;
  historyBucketMode: BucketMode;
  historyManualBucketSec: number;
  paused: boolean;
  zoom: ZoomState;
  visibleStatuses: StatusClass[];
  showP95: boolean;
  viewMode: RequestLogViewMode;
  slots: LogSecond[];
  entries: LogEntry[];
  now: number;
  lastAt: number | null;
  demo: RequestLogDemoConfig;
}

type RequestLogAction =
  | { type: 'set-mode'; mode: RequestLogMode }
  | { type: 'set-window'; windowSec: number }
  | { type: 'set-bucket'; bucketSec: number }
  | { type: 'set-live-bucket-mode'; mode: BucketMode; bucketSec: number }
  | {
      type: 'set-history-range';
      range: TimeRange;
      bucketSec: number;
    }
  | { type: 'set-history-bucket-mode'; mode: BucketMode; bucketSec: number }
  | { type: 'set-history-manual-bucket'; bucketSec: number }
  | { type: 'set-paused'; paused: boolean }
  | { type: 'set-visible-statuses'; statuses: StatusClass[] }
  | { type: 'set-show-p95'; show: boolean }
  | { type: 'toggle-status'; status: StatusClass }
  | { type: 'toggle-p95' }
  | { type: 'set-view-mode'; viewMode: RequestLogViewMode }
  | { type: 'set-zoom'; zoom: ZoomState }
  | { type: 'live-engine-reset'; snapshot: RequestLogLiveSnapshot }
  | { type: 'live-sync'; snapshot: RequestLogLiveSnapshot }
  | { type: 'set-demo'; demo: RequestLogDemoConfig }
  | { type: 'reset-demo' };

function isStatusClass(value: unknown): value is StatusClass {
  return STATUS_CLASSES.includes(value as StatusClass);
}

function readStoredSettings(): Partial<PersistedLogSettings> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Partial<PersistedLogSettings>)
      : {};
  } catch {
    return {};
  }
}

function writeStoredSettings(settings: PersistedLogSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage 不可用时静默降级。
  }
}

function normalizeSettings(): Required<PersistedLogSettings> {
  const saved = readStoredSettings();
  const savedWindowSec =
    typeof saved.windowSec === 'number' &&
    Number.isFinite(saved.windowSec) &&
    saved.windowSec >= LIVE_WINDOW_MIN_SEC &&
    saved.windowSec <= LIVE_WINDOW_MAX_SEC
      ? Math.round(saved.windowSec)
      : 15 * 60;
  const windowSec = savedWindowSec;
  const savedBucket =
    typeof saved.bucketSec === 'number' &&
    Number.isFinite(saved.bucketSec) &&
    saved.bucketSec >= 1
      ? Math.round(saved.bucketSec)
      : 30;
  const requestedBucket = isValidLogCombination(windowSec, savedBucket)
    ? savedBucket
    : 30;
  const liveBucketMode: BucketMode =
    saved.liveBucketMode === 'manual' ? 'manual' : 'auto';
  const rawLiveManual =
    typeof saved.liveManualBucketSec === 'number' &&
    Number.isFinite(saved.liveManualBucketSec) &&
    saved.liveManualBucketSec >= 1
      ? Math.round(saved.liveManualBucketSec)
      : requestedBucket;
  const liveManualBucketSec = fitLogBucketSec(
    windowSec,
    Math.min(windowSec, rawLiveManual),
  );
  const bucketSec =
    liveBucketMode === 'manual'
      ? liveManualBucketSec
      : pickAutoBucket(windowSec, 120, 1, requestedBucket);
  const historyBucketMode: BucketMode =
    saved.historyBucketMode === 'manual' ? 'manual' : 'auto';
  const historyManualBucketSec =
    typeof saved.historyManualBucketSec === 'number' &&
    Number.isFinite(saved.historyManualBucketSec) &&
    saved.historyManualBucketSec >= 1 &&
    saved.historyManualBucketSec <= LOG_RETENTION_SEC
      ? Math.round(saved.historyManualBucketSec)
      : 60;
  const savedStatuses = Array.isArray(saved.visibleStatuses)
    ? saved.visibleStatuses.filter(isStatusClass)
    : [];
  const visibleStatuses =
    savedStatuses.length > 0
      ? STATUS_CLASSES.filter((status) => savedStatuses.includes(status))
      : STATUS_CLASSES;

  return {
    windowSec,
    bucketSec,
    liveBucketMode,
    liveManualBucketSec,
    historyBucketMode,
    historyManualBucketSec,
    visibleStatuses,
    showP95: saved.showP95 !== false,
    viewMode:
      saved.viewMode === 'bar'
        ? 'bar'
        : saved.viewMode === 'combined'
          ? 'combined'
          : 'split',
  };
}

function createInitialHistoryRange(now: number): TimeRange {
  const end = floorToStep(now, 1);
  return { start: end - 60 * 60 * SECOND, end };
}

function alignHistoryRange(range: TimeRange, bucketSec: number): TimeRange {
  return {
    start: floorToStep(range.start, bucketSec),
    end: floorToStep(range.end, bucketSec),
  };
}

function createInitialState(): RequestLogState {
  const settings = normalizeSettings();
  const demo = DEFAULT_LOG_DEMO;
  const engine = createRequestLogLiveEngine(
    Date.now(),
    settings.windowSec,
    demo,
  );
  const historyRange = createInitialHistoryRange(Date.now());
  return {
    mode: 'live',
    ...settings,
    historyRange,
    historyBucketSec: pickAutoBucket(
      60 * 60,
      120,
      LOG_HISTORY_MIN_BUCKET_SEC,
    ),
    paused: false,
    zoom: FULL_ZOOM,
    slots: engine.slots,
    entries: engine.entries,
    now: engine.now,
    lastAt: engine.lastAt,
    demo,
  };
}

function reducer(
  state: RequestLogState,
  action: RequestLogAction,
): RequestLogState {
  switch (action.type) {
    case 'set-mode':
      if (action.mode === state.mode) return state;
      return {
        ...state,
        mode: action.mode,
        paused: false,
        zoom: FULL_ZOOM,
      };
    case 'set-window': {
      if (action.windowSec === state.windowSec) return state;
      const bucketSec =
        state.liveBucketMode === 'auto'
          ? fitLogBucketSec(action.windowSec, state.bucketSec)
          : state.bucketSec;
      return {
        ...state,
        windowSec: action.windowSec,
        bucketSec,
        zoom: FULL_ZOOM,
      };
    }
    case 'set-bucket':
      if (!isValidLogCombination(state.windowSec, action.bucketSec)) return state;
      return {
        ...state,
        bucketSec: action.bucketSec,
        liveBucketMode: 'manual',
        liveManualBucketSec: action.bucketSec,
        zoom: FULL_ZOOM,
      };
    case 'set-live-bucket-mode':
      return {
        ...state,
        liveBucketMode: action.mode,
        bucketSec: action.bucketSec,
        liveManualBucketSec:
          action.mode === 'manual'
            ? action.bucketSec
            : state.liveManualBucketSec,
        zoom: FULL_ZOOM,
      };
    case 'set-history-range':
      return {
        ...state,
        mode: 'history',
        historyRange: action.range,
        historyBucketSec: action.bucketSec,
        paused: false,
        zoom: FULL_ZOOM,
      };
    case 'set-history-bucket-mode':
      return {
        ...state,
        historyBucketMode: action.mode,
        historyBucketSec: action.bucketSec,
        historyManualBucketSec:
          action.mode === 'manual'
            ? action.bucketSec
            : state.historyManualBucketSec,
        zoom: FULL_ZOOM,
      };
    case 'set-history-manual-bucket':
      return {
        ...state,
        historyBucketMode: 'manual',
        historyManualBucketSec: action.bucketSec,
        historyBucketSec: action.bucketSec,
        zoom: FULL_ZOOM,
      };
    case 'set-paused':
      if (state.mode !== 'live') return state;
      return { ...state, paused: action.paused };
    case 'set-visible-statuses': {
      const visible = STATUS_CLASSES.filter((status) =>
        action.statuses.includes(status),
      );
      if (visible.length === 0) return state;
      return { ...state, visibleStatuses: visible };
    }
    case 'set-show-p95':
      return { ...state, showP95: action.show };
    case 'toggle-status': {
      const visible = new Set(state.visibleStatuses);
      if (visible.has(action.status)) {
        if (visible.size <= 1) return state;
        visible.delete(action.status);
      } else {
        visible.add(action.status);
      }
      return {
        ...state,
        visibleStatuses: STATUS_CLASSES.filter((status) => visible.has(status)),
      };
    }
    case 'toggle-p95':
      return { ...state, showP95: !state.showP95 };
    case 'set-view-mode':
      return { ...state, viewMode: action.viewMode };
    case 'set-zoom': {
      const zoomed = action.zoom.start > 0.5 || action.zoom.end < 99.5;
      return {
        ...state,
        zoom: action.zoom,
        paused:
          state.mode === 'live' && zoomed ? true : state.paused,
      };
    }
    case 'live-engine-reset':
    case 'live-sync':
      return {
        ...state,
        slots: action.snapshot.slots,
        entries: action.snapshot.entries,
        now: action.snapshot.now,
        lastAt: action.snapshot.lastAt,
      };
    case 'set-demo':
      return { ...state, demo: action.demo };
    case 'reset-demo':
      return { ...state, demo: DEFAULT_LOG_DEMO };
    default:
      return state;
  }
}

export interface RequestLogSceneModel {
  state: RequestLogState;
  result: LogWindowResult;
  historyLoading: boolean;
  bucketSec: number;
  targetPoints: number;
  displayEntries: LogEntry[];
  lastBucket: LogBucket | null;
  partialSec: number;
  actions: {
    setMode: (mode: RequestLogMode) => void;
    setLiveWindow: (windowSec: number) => string | null;
    setLiveBucket: (bucketSec: number) => string | null;
    setLiveBucketMode: (mode: BucketMode) => void;
    applyHistoryRange: (range: TimeRange) => string | null;
    setHistoryBucketMode: (mode: BucketMode) => void;
    setHistoryManualBucket: (bucketSec: number) => string | null;
    togglePaused: () => void;
    resume: () => void;
    setVisibleStatuses: (statuses: StatusClass[]) => void;
    setShowP95: (show: boolean) => void;
    toggleStatus: (status: StatusClass) => void;
    toggleP95: () => void;
    setViewMode: (viewMode: RequestLogViewMode) => void;
    setZoom: (zoom: ZoomState) => void;
    resetZoom: () => void;
    setTrafficMultiplier: (value: number) => void;
    injectError: () => void;
    injectLatency: () => void;
    setDemo: (demo: RequestLogDemoConfig) => void;
    resetDemo: () => void;
  };
}

export function useRequestLogScene(chartWidth: number): RequestLogSceneModel {
  const [state, dispatch] = useReducer(
    reducer,
    undefined,
    createInitialState,
  );
  const targetPoints = useMemo(
    () => Math.min(targetPointsForWidth(chartWidth), MAX_LOG_BUCKETS),
    [chartWidth],
  );

  const liveBucketSec = useMemo(
    () =>
      state.liveBucketMode === 'manual'
        ? Math.max(1, state.liveManualBucketSec)
        : pickAutoBucket(state.windowSec, targetPoints, 1, state.bucketSec),
    [
      state.liveBucketMode,
      state.liveManualBucketSec,
      state.windowSec,
      state.bucketSec,
      targetPoints,
    ],
  );

  const pausedRef = useRef(state.paused);
  const modeRef = useRef(state.mode);
  const demoRef = useRef(state.demo);
  const engineRef = useRef<RequestLogLiveEngine | null>(null);

  useEffect(() => {
    pausedRef.current = state.paused;
    modeRef.current = state.mode;
    demoRef.current = state.demo;
  }, [state.paused, state.mode, state.demo]);

  useEffect(() => {
    const engine = createRequestLogLiveEngine(
      Date.now(),
      state.windowSec,
      demoRef.current,
    );
    engineRef.current = engine;
    dispatch({
      type: 'live-engine-reset',
      snapshot: snapshotRequestLogEngine(engine),
    });
  }, [state.windowSec]);

  useInterval(() => {
    const engine = engineRef.current;
    if (!engine) return;
    advanceRequestLogLiveEngine(engine, Date.now(), demoRef.current);
    if (!pausedRef.current && modeRef.current === 'live') {
      dispatch({
        type: 'live-sync',
        snapshot: snapshotRequestLogEngine(engine),
      });
    }
  }, SECOND);

  useEffect(() => {
    if (state.mode !== 'live' || state.paused || !engineRef.current) return;
    dispatch({
      type: 'live-sync',
      snapshot: snapshotRequestLogEngine(engineRef.current),
    });
  }, [state.mode, state.paused]);

  const historyDurationSec = Math.max(
    1,
    (state.historyRange.end - state.historyRange.start) / SECOND,
  );

  const effectiveHistoryBucketSec = useMemo(() => {
    if (state.historyBucketMode === 'manual') {
      return Math.max(LOG_HISTORY_MIN_BUCKET_SEC, state.historyBucketSec);
    }
    return pickAutoBucket(
      historyDurationSec,
      targetPoints,
      LOG_HISTORY_MIN_BUCKET_SEC,
      state.historyBucketSec,
    );
  }, [
    state.historyBucketMode,
    state.historyBucketSec,
    historyDurationSec,
    targetPoints,
  ]);

  const bucketSec =
    state.mode === 'history' ? effectiveHistoryBucketSec : liveBucketSec;

  const [historyResult, setHistoryResult] = useState<{
    key: string;
    result: LogWindowResult;
  } | null>(null);
  const historyTokenRef = useRef(0);
  const historyKey = `${
    state.historyRange.start
  }-${state.historyRange.end}-${bucketSec}-${
    state.demo.trafficMultiplier
  }-${state.demo.errorStartedAt}-${state.demo.latencyStartedAt}`;
  const historyReady = historyResult?.key === historyKey;

  useEffect(() => {
    if (state.mode !== 'history' || historyReady) return;
    const token = historyTokenRef.current + 1;
    historyTokenRef.current = token;
    const id = window.setTimeout(() => {
      const next = aggregateRequestLogRange(
        state.historyRange,
        bucketSec,
        state.demo,
      );
      if (historyTokenRef.current !== token) return;
      setHistoryResult({ key: historyKey, result: next });
    }, 50);
    return () => window.clearTimeout(id);
  }, [
    state.mode,
    historyReady,
    historyKey,
    state.historyRange,
    bucketSec,
    state.demo,
  ]);

  const liveResult = useMemo(
    () =>
      aggregateRequestLog(
        state.slots,
        state.now,
        state.windowSec,
        liveBucketSec,
      ),
    [state.slots, state.now, state.windowSec, liveBucketSec],
  );

  const result =
    state.mode === 'history'
      ? (historyResult?.result ?? emptyLogWindowResult(state.historyRange))
      : liveResult;

  const historyEntries = useMemo(() => {
    if (state.mode !== 'history') return [];
    const end = floorToStep(state.historyRange.end, 1);
    const start = Math.max(
      state.historyRange.start,
      end - 15 * SECOND,
    );
    const entries: LogEntry[] = [];
    for (let ts = start; ts < end; ts += SECOND) {
      entries.push(...makeLogEntries(ts, state.demo));
    }
    return entries.slice(-MAX_LOG_ENTRIES);
  }, [state.mode, state.historyRange.start, state.historyRange.end, state.demo]);

  const displayEntries =
    state.mode === 'history' ? historyEntries : state.entries;

  useEffect(() => {
    writeStoredSettings({
      windowSec: state.windowSec,
      bucketSec: state.bucketSec,
      liveBucketMode: state.liveBucketMode,
      liveManualBucketSec: state.liveManualBucketSec,
      historyBucketMode: state.historyBucketMode,
      historyManualBucketSec: state.historyManualBucketSec,
      visibleStatuses: state.visibleStatuses,
      showP95: state.showP95,
      viewMode: state.viewMode,
    });
  }, [
    state.windowSec,
    state.bucketSec,
    state.liveBucketMode,
    state.liveManualBucketSec,
    state.historyBucketMode,
    state.historyManualBucketSec,
    state.visibleStatuses,
    state.showP95,
    state.viewMode,
  ]);

  const actions = useMemo<RequestLogSceneModel['actions']>(
    () => ({
      setMode: (mode) => {
        if (mode === 'history' && state.mode !== 'history') {
          const rawDuration = Math.max(
            1,
            (state.historyRange.end - state.historyRange.start) / SECOND,
          );
          const bucket =
            state.historyBucketMode === 'manual'
              ? fitLogBucketSec(
                  rawDuration,
                  state.historyManualBucketSec,
                )
              : pickAutoBucket(
                  rawDuration,
                  targetPoints,
                  LOG_HISTORY_MIN_BUCKET_SEC,
                  state.historyBucketSec,
                );
          const start = floorToStep(state.historyRange.start, bucket);
          const end = floorToStep(state.historyRange.end, bucket);
          if (start < end) {
            dispatch({
              type: 'set-history-range',
              range: { start, end },
              bucketSec: bucket,
            });
          }
        }
        dispatch({ type: 'set-mode', mode });
      },
      setLiveWindow: (windowSec) => {
        if (windowSec < LIVE_WINDOW_MIN_SEC) {
          return `窗口不能小于 ${LIVE_WINDOW_MIN_SEC} 秒`;
        }
        if (windowSec > LIVE_WINDOW_MAX_SEC) {
          return '实时窗口最大 6 小时；更长区间请用历史模式';
        }
        if (state.liveBucketMode === 'manual') {
          const points = countPoints(windowSec, liveBucketSec);
          if (points > MAX_LOG_BUCKETS) {
            return `当前手动桶宽 ${formatDuration(
              liveBucketSec,
            )} 在 ${formatDuration(windowSec)} 窗口下需要 ${points} 个桶，超过 ${MAX_LOG_BUCKETS} 个预算；请切回自动或增大桶宽`;
          }
        }
        dispatch({ type: 'set-window', windowSec });
        return null;
      },
      setLiveBucket: (bucketSec) => {
        if (!Number.isFinite(bucketSec) || bucketSec <= 0) {
          return '请输入大于 0 的桶宽';
        }
        if (bucketSec < LIVE_BUCKET_MIN_SEC) {
          return '桶宽不能细于源分辨率 1 秒；请增大桶宽';
        }
        if (bucketSec > state.windowSec) {
          return `聚合桶宽不能大于实时窗口 ${formatDuration(state.windowSec)}；请缩小桶宽或增大窗口`;
        }
        const points = countPoints(state.windowSec, bucketSec);
        if (points > MAX_LOG_BUCKETS) {
          return `当前窗口按 ${bucketLabel(bucketSec)}需要 ${points} 个桶，超出演示上限 ${MAX_LOG_BUCKETS}；请增大桶宽`;
        }
        dispatch({ type: 'set-bucket', bucketSec });
        return null;
      },
      setLiveBucketMode: (mode) => {
        const bucket =
          mode === 'auto'
            ? pickAutoBucket(
                state.windowSec,
                targetPoints,
                1,
                liveBucketSec,
              )
            : liveBucketSec;
        dispatch({ type: 'set-live-bucket-mode', mode, bucketSec: bucket });
      },
      applyHistoryRange: (range) => {
        const rawStart = floorToStep(range.start, 1);
        const rawEnd = floorToStep(range.end, 1);
        if (rawStart >= rawEnd) {
          return '结束时间必须晚于开始时间';
        }
        if (rawEnd > Date.now() + SECOND) {
          return '结束时间不能晚于当前时间';
        }
        const rawDuration = (rawEnd - rawStart) / SECOND;
        if (rawDuration > LOG_RETENTION_SEC) {
          return '历史数据只保留最近 24 小时，请缩小时间范围';
        }
        const bucket =
          state.historyBucketMode === 'manual'
            ? fitLogBucketSec(rawDuration, state.historyManualBucketSec)
            : pickAutoBucket(
                rawDuration,
                targetPoints,
                LOG_HISTORY_MIN_BUCKET_SEC,
                state.historyBucketSec,
              );
        const start = floorToStep(rawStart, bucket);
        const end = floorToStep(rawEnd, bucket);
        if (start >= end) {
          return `时间范围至少需要一个完整桶（${bucket} 秒）`;
        }
        const duration = (end - start) / SECOND;
        const points = countPoints(duration, bucket);
        if (points > MAX_LOG_BUCKETS) {
          return `当前范围需要 ${points} 个桶，超过 ${MAX_LOG_BUCKETS} 个的渲染预算；请增大桶宽或缩小范围`;
        }
        dispatch({
          type: 'set-history-range',
          range: { start, end },
          bucketSec: bucket,
        });
        return null;
      },
      setHistoryBucketMode: (mode) => {
        // 自动转手动时沿用当前显示桶，避免输入框跳回旧的手动值。
        const bucket =
          mode === 'auto'
            ? pickAutoBucket(
                historyDurationSec,
                targetPoints,
                LOG_HISTORY_MIN_BUCKET_SEC,
                state.historyBucketSec,
              )
            : effectiveHistoryBucketSec;
        const aligned = alignHistoryRange(state.historyRange, bucket);
        dispatch({
          type: 'set-history-bucket-mode',
          mode,
          bucketSec: bucket,
        });
        if (aligned.start < aligned.end) {
          dispatch({
            type: 'set-history-range',
            range: aligned,
            bucketSec: bucket,
          });
        }
      },
      setHistoryManualBucket: (bucketSec) => {
        if (!Number.isFinite(bucketSec) || bucketSec <= 0) {
          return '请输入大于 0 的桶宽';
        }
        if (bucketSec < LIVE_BUCKET_MIN_SEC) {
          return '桶宽不能细于源分辨率 1 秒；请增大桶宽';
        }
        if (bucketSec > historyDurationSec + 1e-9) {
          return '桶宽不能大于当前时间范围；请缩小桶宽或扩大范围';
        }
        const aligned = alignHistoryRange(state.historyRange, bucketSec);
        if (aligned.start >= aligned.end) {
          return `当前区间不足一个完整桶（${formatDuration(bucketSec)}）；请缩小桶宽`;
        }
        const points = countPoints(
          (aligned.end - aligned.start) / SECOND,
          bucketSec,
        );
        if (points > MAX_LOG_BUCKETS) {
          return `当前范围按 ${bucketLabel(bucketSec)}需要 ${points} 个桶，超出演示上限 ${MAX_LOG_BUCKETS}；请选择更粗的桶宽`;
        }
        dispatch({ type: 'set-history-manual-bucket', bucketSec });
        dispatch({
          type: 'set-history-range',
          range: aligned,
          bucketSec,
        });
        return null;
      },
      togglePaused: () =>
        dispatch({ type: 'set-paused', paused: !state.paused }),
      resume: () => dispatch({ type: 'set-paused', paused: false }),
      setVisibleStatuses: (statuses) =>
        dispatch({ type: 'set-visible-statuses', statuses }),
      setShowP95: (show) => dispatch({ type: 'set-show-p95', show }),
      toggleStatus: (status) => dispatch({ type: 'toggle-status', status }),
      toggleP95: () => dispatch({ type: 'toggle-p95' }),
      setViewMode: (viewMode) =>
        dispatch({ type: 'set-view-mode', viewMode }),
      setZoom: (zoom) =>
        dispatch({
          type: 'set-zoom',
          zoom: {
            start: clamp(zoom.start, 0, 100),
            end: clamp(zoom.end, 0, 100),
          },
        }),
      resetZoom: () => dispatch({ type: 'set-zoom', zoom: FULL_ZOOM }),
      setTrafficMultiplier: (value) =>
        dispatch({
          type: 'set-demo',
          demo: { ...state.demo, trafficMultiplier: value },
        }),
      injectError: () => {
        const now = Date.now();
        dispatch({
          type: 'set-demo',
          demo: {
            ...state.demo,
            errorStartedAt: now,
            errorUntil: now + 90 * SECOND,
          },
        });
      },
      injectLatency: () => {
        const now = Date.now();
        dispatch({
          type: 'set-demo',
          demo: {
            ...state.demo,
            latencyStartedAt: now,
            latencyUntil: now + 90 * SECOND,
          },
        });
      },
      setDemo: (demo) => dispatch({ type: 'set-demo', demo }),
      resetDemo: () => dispatch({ type: 'reset-demo' }),
    }),
    [
      state.paused,
      state.demo,
      state.mode,
      state.windowSec,
      state.liveBucketMode,
      state.historyRange,
      state.historyBucketMode,
      state.historyBucketSec,
      state.historyManualBucketSec,
      historyDurationSec,
      targetPoints,
      liveBucketSec,
      effectiveHistoryBucketSec,
    ],
  );

  const lastBucket = result.buckets[result.buckets.length - 1] ?? null;

  return {
    state,
    result,
    historyLoading:
      state.mode === 'history' && !historyReady,
    bucketSec,
    targetPoints,
    displayEntries,
    lastBucket,
    partialSec:
      state.mode === 'live' && lastBucket?.partial
        ? Math.round(lastBucket.elapsedSec)
        : 0,
    actions,
  };
}
