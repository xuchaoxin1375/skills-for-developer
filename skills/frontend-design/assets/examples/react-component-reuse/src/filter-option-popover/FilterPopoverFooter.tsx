import type { ReactNode } from "react";
import { Icon } from "./icons";
import type { FilterLabels, FilterPopoverMode } from "./types";
import { formatCount } from "./utils";

export interface FilterPopoverFooterProps {
  labels: FilterLabels;
  mode: FilterPopoverMode;
  resultCount: number;
  clearDisabled: boolean;
  clearTitle: string;
  exportDisabled: boolean;
  exportTitle: string;
  hasExport: boolean;
  exportOpen: boolean;
  onClear: () => void;
  onExportToggle: () => void;
  onDone: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  exportMenu?: ReactNode;
}

export function FilterPopoverFooter({
  labels,
  mode,
  resultCount,
  clearDisabled,
  clearTitle,
  exportDisabled,
  exportTitle,
  hasExport,
  exportOpen,
  onClear,
  onExportToggle,
  onDone,
  onCancel,
  onConfirm,
  exportMenu,
}: FilterPopoverFooterProps) {
  return (
    <div className="fop-footer">
      <div className="fop-footer-left">
        <button
          className="fop-btn fop-btn-ghost fop-clear-btn"
          type="button"
          data-fop-action="clear"
          data-fop-focus="clear"
          disabled={clearDisabled}
          title={clearTitle}
          onClick={onClear}
        >
          <Icon name="filterX" size={13} />
          {labels.clear}
        </button>
        {hasExport ? (
          <button
            className="fop-btn fop-btn-secondary fop-export-btn"
            type="button"
            data-fop-action="export-toggle"
            data-fop-focus="export-toggle"
            aria-haspopup="menu"
            aria-expanded={exportOpen}
            disabled={exportDisabled}
            title={exportTitle}
            onClick={onExportToggle}
          >
            <Icon name="fileDown" size={13} />
            {labels.exportButton} {formatCount(resultCount)}
            <Icon name="chevronDown" size={11} className="fop-chevron" />
          </button>
        ) : null}
      </div>
      <div className="fop-footer-right">
        {mode === "draft" ? (
          <>
            <button
              className="fop-btn fop-btn-ghost fop-cancel-btn"
              type="button"
              data-fop-action="cancel"
              data-fop-focus="cancel"
              onClick={onCancel}
            >
              {labels.cancel}
            </button>
            <button
              className="fop-btn fop-btn-primary fop-confirm-btn"
              type="button"
              data-fop-action="confirm"
              data-fop-focus="confirm"
              onClick={onConfirm}
            >
              <Icon name="check" size={13} />
              {labels.confirm}
            </button>
          </>
        ) : (
          <button
            className="fop-btn fop-btn-primary fop-done-btn"
            type="button"
            data-fop-action="done"
            data-fop-focus="done"
            onClick={onDone}
          >
            <Icon name="check" size={13} />
            {labels.done}
          </button>
        )}
      </div>
      {exportOpen && !exportDisabled ? exportMenu : null}
    </div>
  );
}
