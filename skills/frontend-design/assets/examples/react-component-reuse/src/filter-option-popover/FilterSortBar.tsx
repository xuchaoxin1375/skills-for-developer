import { Icon } from "./icons";
import type { FilterTableSort } from "./types";

export interface FilterSortBarProps {
  fieldLabel: string;
  sort: FilterTableSort | null;
  onSortChange: (order: "asc" | "desc") => void;
}

export function FilterSortBar({ fieldLabel, sort, onSortChange }: FilterSortBarProps) {
  const activeAsc = sort?.fieldId && sort.order === "asc";
  const activeDesc = sort?.fieldId && sort.order === "desc";
  return (
    <div className="fop-sort-bar" role="group" aria-label={`按${fieldLabel}排序`}>
      <button
        className={`fop-sort-btn ${activeAsc ? "is-active" : ""}`}
        type="button"
        data-fop-action="table-sort-order"
        data-order="asc"
        data-fop-focus="sort-asc"
        aria-pressed={Boolean(activeAsc)}
        onClick={() => onSortChange("asc")}
      >
        <Icon name="sortAsc" size={14} />
        升序
      </button>
      <button
        className={`fop-sort-btn ${activeDesc ? "is-active" : ""}`}
        type="button"
        data-fop-action="table-sort-order"
        data-order="desc"
        data-fop-focus="sort-desc"
        aria-pressed={Boolean(activeDesc)}
        onClick={() => onSortChange("desc")}
      >
        <Icon name="sortDesc" size={14} />
        降序
      </button>
    </div>
  );
}
