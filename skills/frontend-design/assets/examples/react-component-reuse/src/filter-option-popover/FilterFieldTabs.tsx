import { useRef, type KeyboardEvent } from "react";
import type { FilterField } from "./types";

export interface FilterFieldTabsProps {
  fields: FilterField[];
  activeFieldId: string;
  getSelectedCount: (fieldId: string) => number;
  onSelect: (fieldId: string) => void;
  idPrefix?: string;
  dynamicId?: string;
}

export function FilterFieldTabs({
  fields,
  activeFieldId,
  getSelectedCount,
  onSelect,
  idPrefix = "fop",
  dynamicId = `${idPrefix}-dynamic`,
}: FilterFieldTabsProps) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const tab = target.closest<HTMLButtonElement>(".fop-tab");
    if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = fields.findIndex((field) => field.id === tab.dataset.col);
    if (index < 0) return;
    let nextIndex = index;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + fields.length) % fields.length;
    else if (event.key === "ArrowRight") nextIndex = (index + 1) % fields.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = fields.length - 1;
    const next = fields[nextIndex];
    if (!next) return;
    if (next.id !== activeFieldId) onSelect(next.id);
    tabRefs.current[next.id]?.focus({ preventScroll: true });
  };

  return (
    <div
      className="fop-tabs"
      role="tablist"
      aria-label="筛选字段"
      onKeyDown={handleKeyDown}
    >
      {fields.map((field) => {
        const selected = getSelectedCount(field.id);
        const active = field.id === activeFieldId;
        return (
          <button
            key={field.id}
            ref={(node) => {
              tabRefs.current[field.id] = node;
            }}
            className="fop-tab"
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${field.id}`}
            aria-selected={active}
            aria-controls={dynamicId}
            tabIndex={active ? 0 : -1}
            data-fop-action="switch-tab"
            data-col={field.id}
            data-fop-focus={`tab-${field.id}`}
            onClick={() => {
              if (!active) onSelect(field.id);
            }}
          >
            {field.shortLabel || field.label}
            {selected > 0 ? <span className="fop-tab-count">{selected}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
