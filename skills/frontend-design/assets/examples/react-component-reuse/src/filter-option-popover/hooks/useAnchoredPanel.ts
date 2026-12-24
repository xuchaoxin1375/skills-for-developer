import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { FilterField } from "../types";
import { cssEscape } from "../utils";

export interface AnchoredPanelPosition {
  left: number;
  top: number;
  arrowX: number;
  placement: "below" | "above";
}

interface UseAnchoredPanelOptions {
  open: boolean;
  narrow: boolean;
  activeFieldId: string | null;
  fields: FilterField[];
  width: number;
  panelRef: RefObject<HTMLDivElement | null>;
  getTrigger?: (fieldId: string) => HTMLElement | null;
}

function samePosition(a: AnchoredPanelPosition | null, b: AnchoredPanelPosition | null) {
  if (!a || !b) return a === b;
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.arrowX === b.arrowX &&
    a.placement === b.placement
  );
}

export function useAnchoredPanel({
  open,
  narrow,
  activeFieldId,
  fields,
  width,
  panelRef,
  getTrigger,
}: UseAnchoredPanelOptions) {
  const [position, setPosition] = useState<AnchoredPanelPosition | null>(null);
  const getTriggerRef = useRef(getTrigger);
  getTriggerRef.current = getTrigger;

  useLayoutEffect(() => {
    if (!open || narrow || !activeFieldId) {
      setPosition(null);
      return;
    }

    const findAnchor = () => {
      const configured = getTriggerRef.current?.(activeFieldId);
      if (configured instanceof Element) return configured;
      return document.querySelector(
        `[data-fop-trigger="${cssEscape(activeFieldId)}"]`,
      );
    };

    const update = () => {
      const panel = panelRef.current;
      const anchor = findAnchor();
      if (!panel || !(anchor instanceof Element)) return;
      const rect = anchor.getBoundingClientRect();
      const panelWidth = panel.offsetWidth;
      const panelHeight = panel.offsetHeight;
      const margin = 12;
      const gap = 10;
      const anchorCenterX = rect.left + rect.width / 2;
      const left = Math.min(
        Math.max(anchorCenterX - Math.min(120, panelWidth * 0.4), margin),
        Math.max(margin, window.innerWidth - panelWidth - margin),
      );
      const below = rect.bottom + gap;
      const above = rect.top - gap - panelHeight;
      let top = below;
      let placement: "below" | "above" = "below";
      if (below + panelHeight > window.innerHeight - margin && above >= margin) {
        top = above;
        placement = "above";
      } else if (below + panelHeight > window.innerHeight - margin) {
        top = Math.max(margin, window.innerHeight - margin - panelHeight);
      }
      const arrowX = Math.min(
        Math.max(anchorCenterX - left, 18),
        panelWidth - 18,
      );
      const next: AnchoredPanelPosition = {
        left: Math.round(left),
        top: Math.round(top),
        arrowX: Math.round(arrowX),
        placement,
      };
      setPosition((previous) => (samePosition(previous, next) ? previous : next));
    };

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, { capture: true, passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && panelRef.current) {
      observer = new ResizeObserver(update);
      observer.observe(panelRef.current);
    }
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, { capture: true });
      observer?.disconnect();
    };
  }, [open, narrow, activeFieldId, fields, width, panelRef]);

  return position;
}
