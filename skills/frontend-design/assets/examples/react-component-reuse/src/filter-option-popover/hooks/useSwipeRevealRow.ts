import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { SWIPE_ACTION_WIDTH } from "../utils";

interface UseSwipeRevealRowOptions {
  enabled: boolean;
  open: boolean;
  suppressClickRef: MutableRefObject<boolean>;
  onDragStart: () => void;
  onSettle: (open: boolean) => void;
  actionWidth?: number;
}

export interface SwipeRevealRowApi {
  rowRef: RefObject<HTMLDivElement | null>;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  swiping: boolean;
  rowStyle: CSSProperties | undefined;
  actionLabelStyle: CSSProperties | undefined;
}

type SwipeStyle = CSSProperties & { "--fop-swipe-offset"?: string };

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  base: number;
  current: number;
  moved: boolean;
  rowEl: HTMLDivElement;
  captured: boolean;
}

export function useSwipeRevealRow({
  enabled,
  open,
  suppressClickRef,
  onDragStart,
  onSettle,
  actionWidth = SWIPE_ACTION_WIDTH,
}: UseSwipeRevealRowOptions): SwipeRevealRowApi {
  const [swiping, setSwiping] = useState(false);
  const [offset, setOffset] = useState<number | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const latestRef = useRef({
    enabled,
    open,
    suppressClickRef,
    onDragStart,
    onSettle,
    actionWidth,
  });
  latestRef.current = {
    enabled,
    open,
    suppressClickRef,
    onDragStart,
    onSettle,
    actionWidth,
  };

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const latest = latestRef.current;
    if (!latest.enabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target;
    if (target instanceof Element && target.closest(".fop-option-swipe-action")) {
      return;
    }
    cleanupRef.current?.();

    const rowEl = event.currentTarget;
    const pointerId = event.pointerId;
    const drag: DragState = {
      pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocity: 0,
      base: latest.open ? latest.actionWidth : 0,
      current: latest.open ? latest.actionWidth : 0,
      moved: false,
      rowEl,
      captured: false,
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      if (drag.captured) {
        try {
          if (rowEl.hasPointerCapture(pointerId)) rowEl.releasePointerCapture(pointerId);
        } catch {
          // Pointer capture may already be released.
        }
      }
      cleanupRef.current = null;
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;
      const now = performance.now();
      if (!drag.moved) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          cleanup();
          return;
        }
        if (drag.base === 0 && dx > 0) {
          cleanup();
          return;
        }
        drag.moved = true;
        latestRef.current.onDragStart();
        setSwiping(true);
        try {
          rowEl.setPointerCapture(pointerId);
          drag.captured = true;
        } catch {
          // Window listeners still handle the drag.
        }
      }
      moveEvent.preventDefault();
      const dt = now - drag.lastTime;
      if (dt > 0) {
        const instant = (moveEvent.clientX - drag.lastX) / dt;
        drag.velocity = drag.velocity * 0.55 + instant * 0.45;
        drag.lastX = moveEvent.clientX;
        drag.lastTime = now;
      }
      const current = Math.max(
        0,
        Math.min(latestRef.current.actionWidth, drag.base - dx),
      );
      drag.current = current;
      setOffset(current);
    };

    const finish = (endEvent?: PointerEvent) => {
      if (endEvent && endEvent.pointerId !== pointerId) return;
      if (!drag.moved) {
        cleanup();
        return;
      }
      if (endEvent && typeof endEvent.clientX === "number" && endEvent.type === "pointerup") {
        const dx = endEvent.clientX - drag.startX;
        drag.current = Math.max(
          0,
          Math.min(latestRef.current.actionWidth, drag.base - dx),
        );
      }
      cleanup();
      setSwiping(false);
      setOffset(null);
      const suppress = latestRef.current.suppressClickRef;
      suppress.current = true;
      window.setTimeout(() => {
        suppress.current = false;
      }, 0);
      const cancelled = endEvent?.type === "pointercancel";
      const elapsed = performance.now() - drag.lastTime;
      const flick = !cancelled && elapsed < 100 ? drag.velocity : 0;
      let nextOpen: boolean;
      if (cancelled) nextOpen = drag.base >= latestRef.current.actionWidth;
      else if (Math.abs(flick) >= 0.35) nextOpen = flick < 0;
      else nextOpen = drag.current >= latestRef.current.actionWidth / 2;
      latestRef.current.onSettle(nextOpen);
    };

    const onUp = (upEvent: PointerEvent) => finish(upEvent);
    const onCancel = (cancelEvent: PointerEvent) => finish(cancelEvent);

    cleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const rowStyle: SwipeStyle | undefined =
    offset === null ? undefined : { "--fop-swipe-offset": `${offset}px` };
  const actionLabelStyle: CSSProperties | undefined =
    offset === null
      ? undefined
      : { opacity: Math.max(0, Math.min(1, (offset - 54) / 18)) };

  return {
    rowRef,
    onPointerDown,
    swiping,
    rowStyle,
    actionLabelStyle,
  };
}
