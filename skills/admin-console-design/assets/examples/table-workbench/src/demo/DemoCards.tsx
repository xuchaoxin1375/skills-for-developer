import {
  DEMO_STATUS_LABELS,
  type DemoColumnConfig,
  type DemoDataState,
  type DemoItem,
  getDemoColumnOptionLabel,
} from "./demo-data.js";
import type { DemoCapabilities } from "./DemoTable.js";
import { Icon } from "../ui/Icon.js";

export interface DemoCardsProps {
  columns: readonly DemoColumnConfig[];
  rows: readonly DemoItem[];
  selectedIds: ReadonlySet<string>;
  capabilities: DemoCapabilities;
  dataState: DemoDataState;
  error: string | null;
  emptyMessage: string;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRetry: () => void;
  onToggleRowSelected: (item: DemoItem) => void;
  onEditRow: (item: DemoItem) => void;
}

export function DemoCards({
  columns,
  rows,
  selectedIds,
  capabilities,
  dataState,
  error,
  emptyMessage,
  hasActiveFilters,
  onClearFilters,
  onRetry,
  onToggleRowSelected,
  onEditRow,
}: DemoCardsProps) {
  const visibleKeys = new Set(columns.map((column) => column.key));

  if (dataState === "loading") {
    return (
      <div className="demo-card-state" role="status">
        <Icon name="loader" size={15} className="spin" /> 正在加载条目…
      </div>
    );
  }

  if (dataState === "error") {
    return (
      <div className="demo-card-state">
        <span className="demo-state-error">
          <Icon name="alertCircle" size={16} /> {error ?? "加载失败，请重试"}
        </span>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onRetry}>
          <Icon name="refresh" size={13} /> 重试
        </button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="demo-card-state">
        <span>{emptyMessage}</span>
        {hasActiveFilters ? (
          <button className="btn btn-secondary btn-sm" type="button" onClick={onClearFilters}>
            <Icon name="filterX" size={13} /> 清除筛选
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="demo-cards" aria-label="条目卡片列表">
      {rows.map((item) => {
        const selected = selectedIds.has(item.id);
        const detailRows: Array<{ label: string; value: string }> = [];
        if (visibleKeys.has("updatedAt")) {
          detailRows.push({ label: "更新时间", value: item.updatedAt });
        }
        if (visibleKeys.has("notes")) {
          detailRows.push({ label: "备注", value: item.notes });
        }
        return (
          <article
            key={item.id}
            className={`demo-card${selected ? " is-selected" : ""}`}
            aria-label={`${item.name} 卡片`}
          >
            <div className="demo-card-head">
              {capabilities.selection ? (
                <input
                  className="row-check"
                  type="checkbox"
                  aria-label={`选择 ${item.name}`}
                  checked={selected}
                  onChange={() => onToggleRowSelected(item)}
                />
              ) : null}
              <div className="demo-card-main">
                <div className="demo-card-title">
                  <h3 className="demo-card-name" title={`${item.name} (${item.id})`}>
                    {item.name}
                  </h3>
                </div>
                <span className="demo-id" title={item.id}>
                  {item.id}
                </span>
                <dl className="demo-card-pairs demo-card-summary">
                  <div>
                    <dt>状态</dt>
                    <dd>
                      <span className={`demo-badge demo-status-${item.status}`}>
                        {DEMO_STATUS_LABELS[item.status]}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>服务商</dt>
                    <dd>
                      <span className="demo-provider">
                        <span className="demo-provider-mark" aria-hidden="true">
                          {getDemoColumnOptionLabel("provider", item.provider).slice(0, 1)}
                        </span>
                        <span className="truncate">
                          {getDemoColumnOptionLabel("provider", item.provider)}
                        </span>
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>优先级</dt>
                    <dd>{item.priority}</dd>
                  </div>
                  <div>
                    <dt>区域</dt>
                    <dd>{getDemoColumnOptionLabel("region", item.region)}</dd>
                  </div>
                </dl>
              </div>
              {capabilities.rowActions ? (
                <span className="table-actions">
                  <button
                    className="icon-btn icon-btn-sm"
                    type="button"
                    aria-label={`编辑 ${item.name}`}
                    title="编辑条目"
                    onClick={() => onEditRow(item)}
                  >
                    <Icon name="pencil" size={15} />
                  </button>
                </span>
              ) : null}
            </div>
            {detailRows.length > 0 ? (
              <details className="demo-card-details">
                <summary>更多字段</summary>
                <dl className="demo-card-pairs">
                  {detailRows.map((detail) => (
                    <div key={detail.label}>
                      <dt>{detail.label}</dt>
                      <dd title={detail.value}>{detail.value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
