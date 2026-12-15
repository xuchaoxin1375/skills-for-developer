import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '../lib/useElementWidth';
import { Icon } from './Icon';

/**
 * 图表设置区：
 * - 桌面端内联在面板中，由工具栏的“设置”按钮展开/收起；
 * - 窄屏改为底部抽屉，避免长设置把图表推走。
 */
export function SettingsPanel({
  id,
  open,
  onClose,
  children,
  title = '图表设置',
  description = '修改即时生效，关闭后保留当前设置',
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  description?: string;
}) {
  const mobile = useMediaQuery('(max-width: 767px)');
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || !mobile) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      sheetRef.current
        ?.querySelector<HTMLElement>('button, input, select')
        ?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = originalOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, mobile]);

  useEffect(() => {
    if (!open || !mobile) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, mobile, onClose]);

  if (!open) return null;

  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const nodes = sheetRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href]',
    );
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!mobile) {
    return (
      <div
        id={id}
        className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-6"
      >
        <div className="space-y-3">{children}</div>
      </div>
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-slate-950/25 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onKeyDown={trapFocus}
        className="absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-4 pb-3 pt-2.5">
          <div className="min-w-0">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200" />
            <h2
              id={`${id}-title`}
              className="text-sm font-semibold text-slate-900"
            >
              {title}
            </h2>
            <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
              {description}
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭设置面板"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
          <div className="space-y-3">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
