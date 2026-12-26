import type { CardDisplayMode } from "../lib/card-display-mode.js";
import { Icon } from "../ui/Icon.js";
import {
  buildDemoCardFields,
  DEMO_CARD_DETAILED_KEYS,
  DEMO_CARD_SUMMARY_KEYS,
  type DemoCardField,
} from "./card-fields.js";
import type { DemoDataState, DemoItem } from "./demo-data.js";
import type { DemoCapabilities } from "./DemoTable.js";

export interface DemoCardsProps {
  cardDisplayMode: CardDisplayMode;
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
  onOpenCardMore: (item: DemoItem) => void;
  onOpenDetail: (item: DemoItem) => void;
  onCopyName: (name: string) => void;
}

function CardFieldValue({ item, field }: { item: DemoItem; field: DemoCardField }) {
  if (field.key === "status") {
    return <span className={`demo-badge demo-status-${item.status}`}>{field.value}</span>;
  }
  if (field.key === "provider") {
    return (
      <span className="demo-provider">
        <span className="demo-provider-mark" aria-hidden="true">
          {field.value.slice(0, 1)}
        </span>
        <span className="truncate">{field.value}</span>
      </span>
    );
  }
  return <span title={field.value}>{field.value}</span>;
}

export function DemoCards({
  cardDisplayMode,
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
  onOpenCardMore,
  onOpenDetail,
  onCopyName,
}: DemoCardsProps) {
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

  const detailed = cardDisplayMode === "detailed";

  return (
    <div
      className="demo-cards"
      data-display-mode={cardDisplayMode}
      aria-label="条目卡片列表"
    >
      {rows.map((item) => {
        const selected = selectedIds.has(item.id);
        const summaryFields = buildDemoCardFields(item, DEMO_CARD_SUMMARY_KEYS);
        const detailFields = detailed ? buildDemoCardFields(item, DEMO_CARD_DETAILED_KEYS) : [];
        return (
          <article
            key={item.id}
            className={`demo-card${selected ? " is-selected" : ""}`}
            data-display-mode={cardDisplayMode}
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
                {detailed ? null : (
                  <dl className="demo-card-pairs demo-card-summary">
                    {summaryFields.map((field) => (
                      <div key={field.key}>
                        <dt>{field.label}</dt>
                        <dd>
                          <CardFieldValue item={item} field={field} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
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
            {detailed ? (
              <div className="demo-card-details">
                <dl className="demo-card-pairs demo-card-detail-pairs">
                  {detailFields.map((field) => (
                    <div key={field.key}>
                      <dt>{field.label}</dt>
                      <dd>
                        <CardFieldValue item={item} field={field} />
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="demo-card-detail-actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    onClick={() => onOpenDetail(item)}
                  >
                    查看详情
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    onClick={() => onCopyName(item.name)}
                  >
                    <Icon name="copy" size={13} /> 复制名称
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="demo-card-expand"
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpenCardMore(item)}
              >
                <span>更多字段与操作</span>
                <Icon name="chevronRight" size={14} />
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}
