import { useEffect, useRef } from "react";
import { Icon } from "./icons";
import type { FilterFieldOption, FilterLabels, ResolvedCapabilities } from "./types";

export interface FilterOptionBulkBarProps {
  labels: FilterLabels;
  visibleOptions: FilterFieldOption[];
  selected: Set<string>;
  loading: boolean;
  error: boolean;
  capabilities: ResolvedCapabilities;
  helpOpen: boolean;
  onSelectAll: (checked: boolean) => void;
  onInvert: () => void;
  onDuplicates: () => void;
  onUniques: () => void;
  onToggleHelp: () => void;
}

export function FilterOptionBulkBar({
  labels,
  visibleOptions,
  selected,
  loading,
  error,
  capabilities,
  helpOpen,
  onSelectAll,
  onInvert,
  onDuplicates,
  onUniques,
  onToggleHelp,
}: FilterOptionBulkBarProps) {
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const visibleIds = visibleOptions.map((option) => option.id);
  let selectedVisibleCount = 0;
  for (const id of visibleIds) {
    if (selected.has(id)) selectedVisibleCount += 1;
  }
  const allSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someSelected = selectedVisibleCount > 0 && !allSelected;
  const duplicatesCount = visibleOptions.filter((option) => (option.count ?? 0) > 1).length;
  const uniquesCount = visibleOptions.filter((option) => (option.count ?? 0) === 1).length;
  const countsKnown = !loading && !error;
  const bulkDisabled = loading || visibleIds.length === 0;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  return (
    <div className="fop-bulk-row" role="group" aria-label="批量选择">
      <label
        className={`fop-bulk-all ${bulkDisabled ? "is-disabled" : ""}`}
        title={loading ? "正在加载选项" : `全选当前显示的 ${visibleOptions.length} 项`}
      >
        <input
          ref={selectAllRef}
          type="checkbox"
          data-fop-action="select-all"
          data-fop-focus="check-all"
          checked={allSelected}
          disabled={bulkDisabled}
          aria-label={`全选当前显示的 ${visibleOptions.length} 项`}
          onChange={(event) => onSelectAll(event.target.checked)}
        />
        <span>
          {labels.selectAll}({loading ? "…" : visibleOptions.length})
        </span>
      </label>
      {capabilities.bulkInvert ? (
        <>
          <span className="fop-bulk-sep" />
          <button
            className="fop-bulk-link"
            type="button"
            data-fop-action="invert"
            data-fop-focus="invert"
            disabled={bulkDisabled}
            title={loading ? "正在加载选项" : `反选当前显示的 ${visibleOptions.length} 项`}
            onClick={onInvert}
          >
            {labels.invert}
          </button>
        </>
      ) : null}
      {capabilities.duplicatesAndUniques ? (
        <>
          <span className="fop-bulk-sep" />
          <button
            className="fop-bulk-link"
            type="button"
            data-fop-action="duplicates"
            data-fop-focus="duplicates"
            disabled={!countsKnown || duplicatesCount === 0}
            title={
              !countsKnown
                ? "计数不可用"
                : duplicatesCount === 0
                  ? "当前没有出现次数大于 1 的选项"
                  : `选择当前可见项中出现次数大于 1 的 ${duplicatesCount} 项`
            }
            onClick={onDuplicates}
          >
            {labels.duplicates}
          </button>
          <span className="fop-bulk-sep" />
          <button
            className="fop-bulk-link"
            type="button"
            data-fop-action="uniques"
            data-fop-focus="uniques"
            disabled={!countsKnown || uniquesCount === 0}
            title={
              !countsKnown
                ? "计数不可用"
                : uniquesCount === 0
                  ? "当前没有只出现 1 次的选项"
                  : `选择当前可见项中只出现 1 次的 ${uniquesCount} 项`
            }
            onClick={onUniques}
          >
            {labels.uniques}
          </button>
        </>
      ) : null}
      {capabilities.help ? (
        <button
          className={`fop-info-btn ${helpOpen ? "is-active" : ""}`}
          type="button"
          data-fop-action="toggle-help"
          data-fop-focus="help"
          aria-label="行内操作说明"
          aria-expanded={helpOpen}
          title="行内操作说明"
          onClick={onToggleHelp}
        >
          <Icon name="info" size={14} />
        </button>
      ) : null}
    </div>
  );
}
