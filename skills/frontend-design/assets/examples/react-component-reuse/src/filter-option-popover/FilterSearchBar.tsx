import type { RefObject } from "react";
import { Icon } from "./icons";
import type { FilterLabels, OptionSortState } from "./types";

export interface FilterSearchBarProps {
  fieldLabel: string;
  query: string;
  optionSort: OptionSortState;
  optionSortEnabled: boolean;
  labels: FilterLabels;
  inputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (query: string) => void;
  onClear: () => void;
  onToggleOptionSort: (field: "name" | "count") => void;
}

export function FilterSearchBar({
  fieldLabel,
  query,
  optionSort,
  optionSortEnabled,
  labels,
  inputRef,
  onQueryChange,
  onClear,
  onToggleOptionSort,
}: FilterSearchBarProps) {
  const nameActive = optionSort.field === "name";
  const countActive = optionSort.field === "count";
  const nameArrow = nameActive && optionSort.dir === "desc" ? "arrowDown" : "arrowUp";
  const countArrow = countActive && optionSort.dir === "asc" ? "arrowUp" : "arrowDown";
  return (
    <div className="fop-search-box">
      <span className="fop-search-icon">
        <Icon name="search" size={14} />
      </span>
      <input
        ref={inputRef}
        className="fop-search-input"
        type="search"
        placeholder={labels.searchPlaceholder}
        autoComplete="off"
        aria-label={`搜索${fieldLabel}选项`}
        data-fop-action="search"
        data-fop-focus="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      <button
        className="fop-search-clear"
        type="button"
        data-fop-action="search-clear"
        data-fop-focus="search-clear"
        aria-label="清除选项搜索"
        hidden={query.length === 0}
        onClick={onClear}
      >
        <Icon name="x" size={12} />
      </button>
      {optionSortEnabled ? (
        <div className="fop-option-sort" role="group" aria-label="选项排序">
          <button
            className={`fop-option-sort-btn ${nameActive ? "is-active" : ""}`}
            type="button"
            data-fop-action="option-sort"
            data-field="name"
            data-fop-focus="sort-opt-name"
            aria-pressed={nameActive}
            title={`按名称排序${
              nameActive && optionSort.dir === "desc"
                ? "（当前降序，再次点击反转为升序）"
                : nameActive
                  ? "（当前升序，再次点击反转为降序）"
                  : ""
            }`}
            onClick={() => onToggleOptionSort("name")}
          >
            名称
            <Icon name={nameArrow} size={10} />
          </button>
          <button
            className={`fop-option-sort-btn ${countActive ? "is-active" : ""}`}
            type="button"
            data-fop-action="option-sort"
            data-field="count"
            data-fop-focus="sort-opt-count"
            aria-pressed={countActive}
            title={`按出现次数排序${
              countActive && optionSort.dir === "asc"
                ? "（当前升序，再次点击反转为降序）"
                : countActive
                  ? "（当前降序，再次点击反转为升序）"
                  : ""
            }`}
            onClick={() => onToggleOptionSort("count")}
          >
            计数
            <Icon name={countArrow} size={10} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
