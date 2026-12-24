import type { CSSProperties, ReactNode, RefObject } from "react";
import { Icon } from "./icons";
import type { AnchoredPanelPosition } from "./hooks/useAnchoredPanel";

export interface FilterPopoverShellProps {
  narrow: boolean;
  animateIn?: boolean;
  panelRef: RefObject<HTMLDivElement | null>;
  panelId?: string;
  ariaLabel: string;
  title: string;
  closeLabel: string;
  closeDrawerLabel: string;
  width: number;
  position: AnchoredPanelPosition | null;
  onBackdropClick: () => void;
  onCloseClick: () => void;
  resizeHandle?: ReactNode;
  children: ReactNode;
}

type PanelStyle = CSSProperties & { "--fop-arrow-x"?: string };

export function FilterPopoverShell({
  narrow,
  animateIn = false,
  panelRef,
  panelId,
  ariaLabel,
  title,
  closeLabel,
  closeDrawerLabel,
  width,
  position,
  onBackdropClick,
  onCloseClick,
  resizeHandle,
  children,
}: FilterPopoverShellProps) {
  const animateClass = animateIn ? "animate-in" : "";

  if (narrow) {
    return (
      <>
        <button
          className={`fop-backdrop ${animateClass}`}
          type="button"
          tabIndex={-1}
          aria-label={closeDrawerLabel}
          onClick={onBackdropClick}
        />
        <div
          className={`fop-panel is-narrow ${animateClass}`}
          id={panelId}
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          data-placement="drawer"
          tabIndex={-1}
        >
          <div className="fop-handle-wrap">
            <span className="fop-handle" aria-hidden="true" />
          </div>
          <div className="fop-drawer-header">
            <h2>{title}</h2>
            <button
              className="fop-drawer-close"
              type="button"
              data-fop-action="close"
              data-fop-focus="drawer-close"
              aria-label={closeLabel}
              onClick={onCloseClick}
            >
              <Icon name="x" size={17} />
            </button>
          </div>
          {children}
        </div>
      </>
    );
  }

  const arrowX = position?.arrowX ?? Math.min(width - 24, 28);
  const style: PanelStyle = {
    width: `${width}px`,
    left: position?.left,
    top: position?.top,
    "--fop-arrow-x": `${arrowX}px`,
  };

  return (
    <div
      className={`fop-panel ${animateClass}`}
      id={panelId}
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={ariaLabel}
      style={style}
      data-placement={position?.placement ?? "below"}
      tabIndex={-1}
    >
      <span className="fop-arrow" aria-hidden="true" />
      {children}
      {resizeHandle}
    </div>
  );
}
