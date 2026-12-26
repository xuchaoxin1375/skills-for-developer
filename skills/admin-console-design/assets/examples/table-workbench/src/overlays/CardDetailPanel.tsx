import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { useMediaQuery } from "../lib/use-media-query.js";
import { Icon } from "../ui/Icon.js";

const PUSH_QUERY = "(min-width: 801px)";

/**
 * 卡片条目详情面板：宽屏为推开式右侧抽屉（原生 dialog.show()，无遮罩、不抢主内容焦点），
 * 窄屏为模态底部弹窗（showModal）。退出动画期间保持挂载与宿主让位类名，结束后再回调关闭或打开完整详情。
 * 打开完整详情的回调由宿主负责切换面板状态，从而保证两层不叠加。
 */
export function CardDetailPanel({
  title,
  children,
  onClose,
  onOpenDetail,
  detailLabel = "查看详情",
  copyLabel = "复制",
  onCopy,
  closeLabel = "关闭详情面板",
  pushQuery = PUSH_QUERY,
  pushBodyClass = "card-detail-pushed",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onOpenDetail?: () => void;
  detailLabel?: string;
  copyLabel?: string;
  onCopy?: () => void;
  closeLabel?: string;
  pushQuery?: string;
  pushBodyClass?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const isPush = useMediaQuery(pushQuery);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const pendingActionRef = useRef<"close" | "open" | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onOpenDetailRef = useRef(onOpenDetail);
  onOpenDetailRef.current = onOpenDetail;

  function requestClose(action: "close" | "open" = "close") {
    if (closingRef.current) return;
    closingRef.current = true;
    pendingActionRef.current = action;
    setClosing(true);
  }

  useLayoutEffect(() => {
    if (!closing) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      const action = pendingActionRef.current;
      pendingActionRef.current = null;
      if (action === "open" && onOpenDetailRef.current) onOpenDetailRef.current();
      else onCloseRef.current();
    };
    const handleAnimationEnd = (event: AnimationEvent) => {
      if (event.target !== dialog) return;
      if (event.animationName === "filter-sheet-down" || event.animationName === "card-detail-push-out") {
        finish();
      }
    };
    dialog.addEventListener("animationend", handleAnimationEnd);
    const timer = window.setTimeout(finish, 240);
    return () => {
      window.clearTimeout(timer);
      dialog.removeEventListener("animationend", handleAnimationEnd);
    };
  }, [closing]);

  useLayoutEffect(() => {
    if (!isPush) return;
    document.body.classList.add(pushBodyClass);
    return () => document.body.classList.remove(pushBodyClass);
  }, [isPush, pushBodyClass]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;
    if (!dialog.open) {
      if (isPush) dialog.show();
      else dialog.showModal();
    }
    dialog.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [isPush]);

  return (
    <dialog
      ref={dialogRef}
      className={`filter-sheet card-detail-panel${isPush ? " card-detail-push" : ""}`}
      data-presentation={isPush ? "push" : "sheet"}
      data-popover-drawer={isPush ? "push" : undefined}
      data-state={closing ? "closing" : "open"}
      aria-labelledby={titleId}
      aria-modal={isPush ? undefined : "true"}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (isPush || closingRef.current || event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        ) {
          requestClose();
        }
      }}
    >
      {isPush ? null : (
        <div className="filter-sheet-handle-wrap" aria-hidden="true">
          <span className="filter-sheet-handle" />
        </div>
      )}
      <div className="filter-sheet-header">
        <h2 id={titleId}>{title}</h2>
        <button
          className="filter-sheet-close"
          type="button"
          aria-label={closeLabel}
          title={closeLabel}
          onClick={() => requestClose()}
        >
          <Icon name="x" size={17} />
        </button>
      </div>
      <div className="filter-sheet-body">{children}</div>
      {onCopy || onOpenDetail ? (
        <div className="filter-sheet-footer">
          {onCopy ? (
            <button className="btn btn-secondary btn-sm" type="button" onClick={onCopy}>
              <Icon name="copy" size={13} /> {copyLabel}
            </button>
          ) : null}
          {onOpenDetail ? (
            <button
              className="btn btn-primary btn-sm"
              type="button"
              onClick={() => requestClose("open")}
            >
              {detailLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
