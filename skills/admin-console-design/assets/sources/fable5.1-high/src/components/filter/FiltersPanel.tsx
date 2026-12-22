import { useEffect, useId, useRef } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui/primitives";
import {
  FILTER_FIELDS,
  FILTER_FIELD_MAP,
  MAX_FILTER_CONDITIONS,
  blankCondition,
  conditionSummary,
  normalizeFilterState,
  operatorLabel,
  type FilterCondition,
  type FilterFieldKey,
  type FilterState,
} from "./filterModel";

/**
 * Cloudflare 风格筛选面板与生效 chips。
 *
 * 组件是受控的：页面持有 draft / applied 两份状态；组件只负责草稿编辑、
 * 表单校验提示与可访问名称。关闭不应用草稿、点击外部关闭、焦点归还
 * 等浮层行为由宿主 Popover 提供。
 */
export function FiltersPanel({
  draft,
  appliedCount,
  focusConditionId,
  onChange,
  onApply,
  onClearAll,
  onClose,
}: {
  draft: FilterState;
  appliedCount: number;
  focusConditionId: number | null;
  onChange: (next: FilterState) => void;
  onApply: (next: FilterState) => void;
  onClearAll: () => void;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const limitHintId = useId();
  const normalized = normalizeFilterState(draft);
  const canApply = normalized.conditions.length > 0;
  const atLimit = draft.conditions.length >= MAX_FILTER_CONDITIONS;
  const canClear = appliedCount > 0 || draft.conditions.some((condition) => condition.value.trim() !== "");

  useEffect(() => {
    if (focusConditionId === null) return;
    const frame = requestAnimationFrame(() => {
      const row = formRef.current?.querySelector<HTMLElement>(
        `[data-condition-id="${focusConditionId}"]`,
      );
      row?.querySelector<HTMLElement>("select,input")?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusConditionId]);

  function updateCondition(id: number, patch: Partial<FilterCondition>) {
    onChange({
      ...draft,
      conditions: draft.conditions.map((condition) =>
        condition.id === id ? { ...condition, ...patch } : condition,
      ),
    });
  }

  function changeField(condition: FilterCondition, field: FilterFieldKey) {
    const config = FILTER_FIELD_MAP[field];
    updateCondition(condition.id, { field, op: config.defaultOp, value: "" });
  }

  function addCondition() {
    if (atLimit) return;
    onChange({ ...draft, conditions: [...draft.conditions, blankCondition()] });
  }

  function removeCondition(id: number) {
    if (draft.conditions.length <= 1) return;
    onChange({
      ...draft,
      conditions: draft.conditions.filter((condition) => condition.id !== id),
    });
  }

  function toggleMatch() {
    onChange({ ...draft, match: draft.match === "all" ? "any" : "all" });
  }

  function clearAll() {
    onClearAll();
    requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>("select,input")?.focus();
    });
  }

  return (
    <form
      ref={formRef}
      className="p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canApply) return;
        onApply(normalized);
      }}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-fg">Filters</h3>
          {draft.conditions.length >= 2 && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Filter match mode: ${draft.match === "all" ? "all (AND)" : "any (OR)"}. Click to switch.`}
              onClick={toggleMatch}
            >
              Match {draft.match === "all" ? "all (AND)" : "any (OR)"}
            </Button>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          square
          aria-label="Close filters"
          onClick={onClose}
          icon={<X className="size-4" />}
        />
      </div>

      <div className="space-y-2">
        {draft.conditions.map((condition, index) => {
          const field = FILTER_FIELD_MAP[condition.field];
          const valueClass =
            "col-span-3 col-start-1 row-start-2 min-w-0 sm:col-span-1 sm:col-start-3 sm:row-start-1";
          return (
            <div
              key={condition.id}
              data-condition-id={condition.id}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-center sm:grid-cols-[120px_120px_minmax(160px,1fr)_auto]"
            >
              <Select
                aria-label={`Filter ${index + 1} field`}
                value={condition.field}
                onChange={(event) => changeField(condition, event.target.value as FilterFieldKey)}
                options={FILTER_FIELDS.map((item) => ({ value: item.key, label: item.label }))}
                className="col-start-1 row-start-1 min-w-0"
              />
              <Select
                aria-label={`Filter ${index + 1} operator`}
                value={condition.op}
                disabled={field.operators.length === 1}
                onChange={(event) =>
                  updateCondition(condition.id, { op: event.target.value as FilterCondition["op"] })
                }
                options={field.operators.map((operator) => ({
                  value: operator,
                  label: operatorLabel(operator),
                }))}
                className="col-start-2 row-start-1 min-w-0"
              />
              {field.kind === "enum" ? (
                <Select
                  aria-label={`Filter ${index + 1} value`}
                  value={condition.value}
                  placeholder={field.placeholder}
                  onChange={(event) => updateCondition(condition.id, { value: event.target.value })}
                  options={field.options ?? []}
                  className={valueClass}
                />
              ) : (
                <Input
                  aria-label={`Filter ${index + 1} value`}
                  placeholder={field.placeholder}
                  value={condition.value}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => updateCondition(condition.id, { value: event.target.value })}
                  className={valueClass}
                />
              )}
              <Button
                variant="ghost"
                size="sm"
                square
                aria-label={`Remove filter ${index + 1}`}
                title={draft.conditions.length === 1 ? "At least one condition row is kept" : undefined}
                disabled={draft.conditions.length === 1}
                onClick={() => removeCondition(condition.id)}
                icon={<Trash2 className="size-4" />}
                className="col-start-3 row-start-1 self-center justify-self-end sm:col-start-4 sm:row-start-1"
              />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-line">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={<Plus className="size-4" />}
            disabled={atLimit}
            aria-describedby={atLimit ? limitHintId : undefined}
            onClick={addCondition}
          >
            Add filter
          </Button>
          {atLimit && (
            <span id={limitHintId} className="text-xs text-fg-3">
              Up to {MAX_FILTER_CONDITIONS} conditions
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="hidden sm:inline text-xs text-fg-3">Press Enter to apply</span>
          {canClear && (
            <Button variant="ghost" size="sm" onClick={clearAll}>
              Clear all
            </Button>
          )}
          <Button variant="primary" size="sm" type="submit" disabled={!canApply}>
            Apply
          </Button>
        </div>
      </div>
    </form>
  );
}

export function FilterChips({
  applied,
  onEdit,
  onRemove,
  onClearAll,
}: {
  applied: FilterState;
  onEdit: (id: number) => void;
  onRemove: (id: number) => void;
  onClearAll: () => void;
}) {
  if (applied.conditions.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2 mb-3 text-sm" aria-label="Applied filters">
      {applied.conditions.length > 1 && (
        <li className="text-xs text-fg-3">
          Match {applied.match === "all" ? "all (AND)" : "any (OR)"}
        </li>
      )}
      {applied.conditions.map((condition) => {
        const summary = conditionSummary(condition);
        return (
          <li
            key={condition.id}
            className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-primary-soft text-primary-text"
          >
            <button
              type="button"
              className="rounded-sm hover:underline"
              aria-label={`Edit filter ${summary}`}
              onClick={() => onEdit(condition.id)}
            >
              {summary}
            </button>
            <button
              type="button"
              aria-label={`Remove filter ${summary}`}
              onClick={() => onRemove(condition.id)}
              className="size-5 inline-flex items-center justify-center rounded-full hover:bg-primary/15"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </li>
        );
      })}
      <li>
        <button type="button" className="link" onClick={onClearAll}>
          Clear all
        </button>
      </li>
    </ul>
  );
}
