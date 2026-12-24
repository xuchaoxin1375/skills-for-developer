import { describe, expect, it } from "vitest";
import {
  filterConditionSummary,
  matchesFilterConditions,
  normalizeFilterConditionState,
  type FilterConditionSpec,
} from "../src/lib/filter-condition-model.js";

const fields = [
  {
    field: "name",
    label: "名称",
    kind: "text",
    operators: ["contains", "equals"],
    defaultOperator: "contains",
    placeholder: "输入名称",
    options: [],
  },
  {
    field: "status",
    label: "状态",
    kind: "enum",
    operators: ["is", "isNot"],
    defaultOperator: "is",
    placeholder: "选择状态",
    options: [
      { value: "active", label: "运行中" },
      { value: "paused", label: "已暂停" },
    ],
  },
] as const;

const spec: FilterConditionSpec<"name" | "status"> = {
  fields: [...fields],
  fieldMap: {
    name: fields[0],
    status: fields[1],
  },
  maxConditions: 3,
  operatorLabels: {
    contains: "包含",
    equals: "等于",
    startsWith: "开头是",
    endsWith: "结尾是",
    is: "是",
    isNot: "不是",
    gt: "大于",
    gte: "大于等于",
    lt: "小于",
    lte: "小于等于",
  },
};

describe("filter condition model", () => {
  it("normalizes empty, duplicate, invalid and over-limit conditions", () => {
    const normalized = normalizeFilterConditionState(
      {
        match: "any",
        conditions: [
          { field: "name", operator: "contains", value: "  edge  " },
          { field: "name", operator: "contains", value: "edge" },
          { field: "name", operator: "contains", value: "   " },
          { field: "status", operator: "is", value: "unknown" },
          { field: "status", operator: "is", value: "active" },
        ],
      },
      spec,
    );
    expect(normalized).toEqual({
      match: "any",
      conditions: [
        { field: "name", operator: "contains", value: "edge" },
        { field: "status", operator: "is", value: "active" },
      ],
    });
  });

  it("normalizes match to all when fewer than two conditions remain", () => {
    const normalized = normalizeFilterConditionState(
      { match: "any", conditions: [{ field: "status", operator: "is", value: "paused" }] },
      spec,
    );
    expect(normalized.match).toBe("all");
  });

  it("summarizes labels and matches AND/OR states", () => {
    const condition = { field: "status", operator: "is", value: "active" } as const;
    expect(filterConditionSummary(condition, spec)).toBe("状态 是 运行中");
    expect(
      matchesFilterConditions({ name: "edge-gateway", status: "active" }, { match: "all", conditions: [condition] }, spec),
    ).toBe(true);
    expect(
      matchesFilterConditions(
        { name: "edge-gateway", status: "paused" },
        {
          match: "any",
          conditions: [
            { field: "name", operator: "contains", value: "gateway" },
            { field: "status", operator: "is", value: "active" },
          ],
        },
        spec,
      ),
    ).toBe(true);
  });
});
