import type { MutableRefObject, RefObject } from "react";
import { FilterOptionRow } from "./FilterOptionRow";
import type { FilterField, FilterFieldOption, FilterLabels } from "./types";

export interface FilterOptionListProps {
  field: FilterField;
  narrow: boolean;
  listId?: string;
  listRef: RefObject<HTMLDivElement | null>;
  loading: boolean;
  error: boolean;
  emptyMessage: string | null;
  visibleOptions: FilterFieldOption[];
  selected: Set<string>;
  swipedRowId: string | null;
  snapCloseIds: Set<string>;
  suppressClickRef: MutableRefObject<boolean>;
  labels: FilterLabels;
  onToggleOption: (optionId: string, checked: boolean) => void;
  onOnlyOption: (optionId: string) => void;
  onRowDragStart: (optionId: string) => void;
  onRowSettle: (optionId: string, open: boolean) => void;
}

export function FilterOptionList({
  field,
  narrow,
  listId,
  listRef,
  loading,
  error,
  emptyMessage,
  visibleOptions,
  selected,
  swipedRowId,
  snapCloseIds,
  suppressClickRef,
  labels,
  onToggleOption,
  onOnlyOption,
  onRowDragStart,
  onRowSettle,
}: FilterOptionListProps) {
  let content;
  if (loading) {
    content = (
      <div className="fop-state" role="status">
        <span className="fop-spinner" aria-hidden="true" />
        {labels.loading}
      </div>
    );
  } else if (visibleOptions.length === 0) {
    content = <div className="fop-state">{emptyMessage || labels.noMatch}</div>;
  } else {
    content = (
      <div className="fop-option-list">
        {visibleOptions.map((option) => {
          const swiped = narrow && swipedRowId === option.id;
          return (
            <FilterOptionRow
              key={option.id}
              field={field}
              option={option}
              checked={selected.has(option.id)}
              narrow={narrow}
              swiped={swiped}
              snapClose={snapCloseIds.has(option.id)}
              showCount={!error && typeof option.count === "number"}
              labels={labels}
              suppressClickRef={suppressClickRef}
              onToggle={(checked) => onToggleOption(option.id, checked)}
              onOnly={() => onOnlyOption(option.id)}
              onDragStart={() => onRowDragStart(option.id)}
              onSettle={(open) => onRowSettle(option.id, open)}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="fop-list"
      id={listId}
      ref={listRef}
      data-fop-focus="filter-list"
    >
      {content}
    </div>
  );
}
