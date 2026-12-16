# 列顺序参考示例（表头拖动 + 显示选项）

- 类型：本 skill 推荐增强项的可运行参考源码，**不是归档快照**；不写入 `assets/sources/`，也不登记到归档 manifest。
- 规则：见 [表格列顺序](../../../references/tables.md#列顺序) 与 [实况基线的列顺序要求](../../../references/cf-live-baseline.md#列顺序调整的落地要求)。
- 环境：浏览器直接打开 `column-order-demo.html` 即可运行（无依赖、无需构建）；React 项目参考同目录的 `.ts` / `.tsx` 源码。

## 文件

| 文件 | 用途 |
| --- | --- |
| `column-order-demo.html` | 可运行单文件示例：表头整格拖动、点击排序、列宽把手、状态说明按钮、显示选项顺序列表、隐藏列、恢复默认列顺序、`aria-live`、`localStorage` 持久化与旧 `optionalOrder` 迁移 |
| `useColumnOrderDrag.ts` | 可复制到 React 19 项目的表头拖动 hook（阈值 5px、命中区隔离、误触 click 抑制、Esc/blur/pointercancel 取消、before/after 落点、无变化不提交、滚动容器边缘横滚、触屏不启用） |
| `useColumnOrderPrefs.ts` | `columnOrder` 全部数据列顺序 + `columns` 显隐 + `widths` 列宽偏好与旧 `optionalOrder` 迁移；提供 `moveColumn` / `moveColumnTo` / `resetOrder` |
| `ColumnOrderTable.tsx` | React 参考组件：表头 `getHeaderProps(key)` 接线、可排序表头、显示选项顺序列表、隐藏列标注、重置默认顺序、`aria-live`；视觉 class 与 demo 的 `.data-table` / `.display-panel` 一致 |

## 使用说明

- 直接打开 `column-order-demo.html`，或在仓库根目录执行 `python -m http.server 8000 --directory skills/admin-console-design/assets/examples/column-order` 后访问 `http://127.0.0.1:8000/column-order-demo.html`（其他静态服务器同理）。
- React 项目：复制 `useColumnOrderDrag.ts` 与 `useColumnOrderPrefs.ts` 后，把现有表头 `<th>` 接上 `{...drag.getHeaderProps(column.key)}`，并保留项目已有的列宽原语（如 sonnet `ui/columns.tsx` 的 `ResizeHandle`/`ColumnResizer`，hook 会跳过 `.col-resizer` 命中区）；样式按宿主设计令牌适配，不要照抄 demo 的全部 CSS。
- 列宽偏好按列 id 存储，顺序变化不带走宽度；显示选项顺序列表是键盘、触屏与读屏等价入口，不要把表头拖动当作唯一入口。
- 旧偏好迁移规则：读取到 `optionalOrder` 时按“必显列配置顺序 + 旧可选列顺序 + 缺失可选列 + 其余新列”生成 `columnOrder`，保留已有 `columns` 与 `widths`。

## 验证记录（2026-12-16）

- 浏览器（1280 视口、本地 HTTP 入口）实测：
  - 表头拖动「到期」到「名称」前：列顺序与表体同步变化，宽度仍跟随列 key（200 / 120 / 140 / 120 / 220），URL/排序状态不变；拖动结束产生一次 `aria-live` 播报。
  - 点击排序按钮正常切换升/降序与 `aria-sort`；拖动列宽分隔线只改目标列宽度、不改变顺序；点击状态说明按钮只播报说明、不启动拖动。
  - 拖动超过阈值后抑制一次 click，未误触排序；`Escape` 与 `pointercancel` 取消且不改变顺序；触屏 pointer 不启动拖动。
  - 显示选项列出全部数据列并标注隐藏列；隐藏「备注」后保留相对位置；上移/下移后焦点留在原按钮；恢复默认列顺序在默认时禁用、点击后恢复默认并播报；点击列宽把手拖动只改宽度不触发排序或列顺序。
  - 刷新后列顺序、显隐与列宽保持；预置旧 `optionalOrder` 偏好后刷新可迁移为 `columnOrder` 并回写新结构，同时保留原有宽度与显隐；页面无横向溢出。
- `ColumnOrderTable.tsx` 与两个 hook 已按 React 19 + TypeScript strict 类型检查通过；demo 控制台错误 0。
