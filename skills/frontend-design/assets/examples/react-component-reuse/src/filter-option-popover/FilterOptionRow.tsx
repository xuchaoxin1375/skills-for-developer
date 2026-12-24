import type { MutableRefObject } from "react";
import { useSwipeRevealRow } from "./hooks/useSwipeRevealRow";
import type { FilterField, FilterFieldOption, FilterLabels } from "./types";
import { formatCount } from "./utils";

export interface FilterOptionRowProps {
  field: FilterField;
  option: FilterFieldOption;
  checked: boolean;
  narrow: boolean;
  swiped: boolean;
  snapClose: boolean;
  showCount: boolean;
  labels: FilterLabels;
  suppressClickRef: MutableRefObject<boolean>;
  onToggle: (checked: boolean) => void;
  onOnly: () => void;
  onDragStart: () => void;
  onSettle: (open: boolean) => void;
}

export function FilterOptionRow({
  field,
  option,
  checked,
  narrow,
  swiped,
  snapClose,
  showCount,
  labels,
  suppressClickRef,
  onToggle,
  onOnly,
  onDragStart,
  onSettle,
}: FilterOptionRowProps) {
  const swipe = useSwipeRevealRow({
    enabled: narrow,
    open: swiped,
    suppressClickRef,
    onDragStart,
    onSettle,
  });
  const actionLabel = labels.rowActionLabel(field, option);
  const actionTitle = labels.rowActionTitle(field, option);
  const rowClassName = [
    "fop-option-row",
    swiped && !swipe.swiping ? "is-swiped" : "",
    swipe.swiping ? "is-swiping" : "",
    snapClose && !swipe.swiping ? "is-snap-close" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={swipe.rowRef}
      className={rowClassName}
      data-row-id={option.id}
      style={swipe.rowStyle}
      onPointerDown={swipe.onPointerDown}
    >
      <div className="fop-option-content">
        <label className="fop-option-main" title={option.label}>
          <input
            type="checkbox"
            data-fop-action="toggle-option"
            data-id={option.id}
            data-fop-focus={`opt-${option.id}`}
            checked={checked}
            aria-label={option.label}
            onChange={(event) => onToggle(event.target.checked)}
          />
          <span className="fop-option-label">{option.label}</span>
        </label>
        <span className="fop-option-count">
          {showCount && typeof option.count === "number" ? formatCount(option.count) : ""}
        </span>
        <button
          className="fop-option-only"
          type="button"
          data-fop-action="only-option"
          data-id={option.id}
          data-fop-focus={`only-${option.id}`}
          aria-label={actionLabel}
          title={actionTitle}
          onClick={onOnly}
        >
          {labels.only}
        </button>
      </div>
      <div className="fop-option-swipe-clip">
        <button
          className="fop-option-swipe-action"
          type="button"
          data-fop-action="only-option"
          data-id={option.id}
          data-fop-focus={`swipe-only-${option.id}`}
          tabIndex={swiped ? 0 : -1}
          aria-label={actionLabel}
          onClick={onOnly}
        >
          <span className="fop-option-swipe-label" style={swipe.actionLabelStyle}>
            {labels.only}
          </span>
        </button>
      </div>
    </div>
  );
}
