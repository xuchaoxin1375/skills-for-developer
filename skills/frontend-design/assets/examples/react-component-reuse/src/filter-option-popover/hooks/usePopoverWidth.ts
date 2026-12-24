import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { ResolvedWidthConfig } from "../types";
import { clampWidth, loadStoredWidth, saveStoredWidth } from "../utils";

interface UsePopoverWidthOptions {
  config: ResolvedWidthConfig;
  narrow: boolean;
  enabled: boolean;
}

export interface ResizeHandleProps {
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onDoubleClick: () => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}

export interface PopoverWidthApi {
  width: number;
  dragging: boolean;
  handleRef: RefObject<HTMLButtonElement | null>;
  handleProps: ResizeHandleProps;
}

export function usePopoverWidth({
  config,
  narrow,
  enabled,
}: UsePopoverWidthOptions): PopoverWidthApi {
  const [width, setWidthState] = useState(() => loadStoredWidth(config));
  const [dragging, setDragging] = useState(false);
  const widthRef = useRef(width);
  widthRef.current = width;
  const configRef = useRef(config);
  configRef.current = config;
  const narrowRef = useRef(narrow);
  narrowRef.current = narrow;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const handleRef = useRef<HTMLButtonElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const configKeyRef = useRef(
    `${config.min}|${config.max}|${config.default}|${config.storageKey ?? ""}`,
  );

  useEffect(() => {
    const key = `${config.min}|${config.max}|${config.default}|${config.storageKey ?? ""}`;
    if (configKeyRef.current === key) return;
    configKeyRef.current = key;
    const next = loadStoredWidth(config);
    widthRef.current = next;
    setWidthState(next);
  }, [config.min, config.max, config.default, config.storageKey]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const commitWidth = (next: number, persist: boolean) => {
    const clamped = clampWidth(next, configRef.current);
    widthRef.current = clamped;
    setWidthState(clamped);
    if (persist) saveStoredWidth(clamped, configRef.current);
    return clamped;
  };

  const resetToDefault = () => {
    if (!enabledRef.current || narrowRef.current) return;
    commitWidth(configRef.current.default, true);
    handleRef.current?.focus({ preventScroll: true });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!enabledRef.current || narrowRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    cleanupRef.current?.();
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startWidth = widthRef.current;
    let currentWidth = startWidth;
    let captured = false;
    try {
      handle.setPointerCapture(pointerId);
      captured = true;
    } catch {
      // Keep dragging through window listeners when capture is unavailable.
    }
    setDragging(true);

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      currentWidth = clampWidth(
        startWidth + (moveEvent.clientX - startX),
        configRef.current,
      );
      const clamped = commitWidth(currentWidth, false);
      currentWidth = clamped;
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDownCapture, true);
      if (captured) {
        try {
          if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
        } catch {
          // Pointer may already be released.
        }
      }
      cleanupRef.current = null;
    };

    const finish = () => {
      cleanup();
      setDragging(false);
      saveStoredWidth(currentWidth, configRef.current);
      handleRef.current?.focus({ preventScroll: true });
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      finish();
    };

    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      finish();
    };

    const onKeyDownCapture = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return;
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      cleanup();
      setDragging(false);
      widthRef.current = startWidth;
      setWidthState(startWidth);
      saveStoredWidth(startWidth, configRef.current);
      handleRef.current?.focus({ preventScroll: true });
    };

    cleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDownCapture, true);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!enabledRef.current || narrowRef.current) return;
    const current = widthRef.current;
    const bounds = configRef.current;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const step = event.shiftKey ? 20 : 8;
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      commitWidth(current + direction * step, true);
    } else if (event.key === "Home") {
      event.preventDefault();
      commitWidth(bounds.min, true);
    } else if (event.key === "End") {
      event.preventDefault();
      commitWidth(bounds.max, true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      commitWidth(bounds.default, true);
    }
  };

  return {
    width,
    dragging,
    handleRef,
    handleProps: {
      onPointerDown,
      onDoubleClick: resetToDefault,
      onKeyDown,
    },
  };
}
