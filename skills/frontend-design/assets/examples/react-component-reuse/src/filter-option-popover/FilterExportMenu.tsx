import { Icon } from "./icons";
import type { FilterLabels } from "./types";
import { formatCount } from "./utils";

export interface FilterExportMenuProps {
  labels: FilterLabels;
  resultCount: number;
  onExportCounts?: () => void;
  onExportResults?: () => void;
}

export function FilterExportMenu({
  labels,
  resultCount,
  onExportCounts,
  onExportResults,
}: FilterExportMenuProps) {
  if (!onExportCounts && !onExportResults) return null;
  return (
    <div className="fop-export-menu" role="menu" aria-label="导出选项">
      <div className="fop-export-heading">{labels.exportHeading}</div>
      {onExportCounts ? (
        <button
          className="fop-export-item"
          role="menuitem"
          type="button"
          data-fop-action="export-counts"
          data-fop-focus="menu-counts"
          onClick={onExportCounts}
        >
          <span className="fop-export-icon">
            <Icon name="listCount" size={15} />
          </span>
          <span className="fop-export-text">
            <strong>{labels.exportCountsMenuTitle}</strong>
            <small>{labels.exportCountsDesc}</small>
          </span>
          <span className="fop-export-badge">CSV</span>
        </button>
      ) : null}
      {onExportResults ? (
        <button
          className="fop-export-item"
          role="menuitem"
          type="button"
          data-fop-action="export-results"
          data-fop-focus="menu-results"
          onClick={onExportResults}
        >
          <span className="fop-export-icon">
            <Icon name="fileDown" size={15} />
          </span>
          <span className="fop-export-text">
            <strong>{labels.exportResultsMenuTitle}</strong>
            <small>{labels.exportResultsDesc}</small>
          </span>
          <span className="fop-export-badge">{formatCount(resultCount)}</span>
        </button>
      ) : null}
    </div>
  );
}
