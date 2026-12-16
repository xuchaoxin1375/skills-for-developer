# 字体与排版规范

本规范约束 React 参考实现（`references/react-dashboard`）。单文件 HTML 参考稿只保留旧版视觉示例，不在此规范范围内；把参考稿复制到项目时，将这里的令牌映射到项目自己的设计令牌。

## 字体栈

- 无衬线：`system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`；不加载外部字体，断网可用。
- 等宽：`ui-monospace, "Cascadia Code", Consolas, "Liberation Mono", monospace`；只用于日志路径、代码标识等，不用作正文。
- CSS 定义在 `src/index.css` 的 `@theme`。ECharts 画布不能直接读取 CSS 变量，同一字体栈以 `CHART_FONT_FAMILY` 定义在 `src/lib/typography.ts`，两处保持一致。

## 字号阶梯与角色

字号只有 5 个值：**12 / 14 / 16 / 20 / 24px**；按行高和语义拆成 7 个命名令牌。`src/index.css` 通过 `--text-*: initial` 清空 Tailwind 默认字号，只生成下表的工具类。

| 令牌 | 字号 / 行高 | 字重 | 用途 |
| --- | --- | --- | --- |
| `text-caption` | 12 / 18px | 400 / 500 / 600 | 徽标、表格表头、KPI 标签与说明、脚注、工具提示、图注、元信息；ECharts 坐标轴、轴名、标注、tooltip 正文与徽标 |
| `text-ui` | 14 / 20px | 400 / 500 / 600 | 按钮、页签、分段控制、复选框标签、输入框（≥768px）、表格主数据、小标题 |
| `text-body` | 14 / 24px | 400 / 500 | 段落正文、面板/卡片副标题、空态说明、使用说明条目 |
| `text-input` | 16 / 24px | 400 / 500 / 600 | <768px 的文本输入框与下拉（防止 iOS 聚焦放大），≥768px 切到 `text-ui` |
| `text-section` | 16 / 24px | 600 | 卡片/区块/弹窗标题、桶数读数 |
| `text-title` | 20 / 28px | 600 | 场景/面板主标题 |
| `text-metric` | 24 / 30px | 600 | KPI 主数值，配合 `tabular-nums` |

- 同一字号拆成多个角色，是为了固定行高与层级，不是增加档位；新增角色前先确认现有令牌能否覆盖。
- 层级顺序：面板标题 `text-title` → 卡片标题 `text-section` → 控件/表格 `text-ui` → 说明正文 `text-body` → 徽标/脚注 `text-caption`；KPI 数值只用 `text-metric`。
- 画布内字号由 `src/lib/typography.ts` 的 `CHART_FONT` 从阶梯派生：`axis / axisName / annotation / badge / tooltip = caption(12px)`，`tooltipHeading = body(14px)`；`TYPE_SCALE_PX` 与 CSS 令牌一一对应。

## 硬约束

- **只用令牌**：不写 `text-[11px]` 等任意字号，不使用 Tailwind 默认 `text-xs/sm/base/lg` 类，不在组件或 CSS 写死 `font-size` 像素值；画布字号集中在 `CHART_FONT` 定义。
- **最小 12px**：徽标、表头、脚注、坐标轴、tooltip、标注都不低于 12px；旧稿中的 9 / 10 / 10.5 / 11px 统一取消。
- **不靠缩小字号塞内容**：放不下时换行、缩短文案、收进折叠/设置、减少刻度档位、竖排标签或改用可聚焦横向滚动。
- **字重只用 3 档**：400 / 500 / 600；标题与关键数值 600，标签/控件 500，正文 400；不使用 `font-bold` 及 700 以上。
- **行高跟随令牌**：正文 24px、控件 20px、标题 24–28px、辅助 18px；不单独写 `leading-*` 覆盖，中文正文行高不小于 1.6。
- **中文排版**：不使用斜体与两端对齐；数字、时间、计数与百分比使用 `tabular-nums`；日志路径用 `font-mono`。
- **移动端输入 16px**：文本输入框与下拉在 <768px 使用 `text-input`，≥768px 使用 `text-ui`；输入控件不低于 16px，避免 iOS 自动缩放页面。
- **画布文字**：ECharts 配置只引用 `CHART_FONT` / `CHART_FONT_FAMILY`；轴标签与说明文字对实际背景至少 4.5:1。示例中普通轴标签用 `#64748b`，彩色轴标签用系列的深一档文本色（`Probe.textColor` / `STATUS_TEXT_COLORS`），系列线和轴染仍用原色。
- **截断可见全文**：文本截断必须提供 `title` 或等价 tooltip；不用截断隐藏口径与单位。
- **可读性**：次要信息也保持可读；浅色背景上的说明文字至少 `slate-500`，不用 `slate-400` 承载说明文字；状态不只靠颜色或更小的字号区分。

## 实现映射

| 位置 | 职责 |
| --- | --- |
| `src/index.css` `@theme` | 定义 `--font-sans`、`--font-mono`、7 个 `--text-*` 与对应 `--text-*--line-height`；`--text-*: initial` 禁用默认字号档 |
| `src/lib/typography.ts` | `TYPE_SCALE_PX` 与 CSS 令牌同值；`CHART_FONT`、`CHART_FONT_FAMILY` 供 ECharts 与 tooltip HTML 使用 |
| 组件 TSX | 只用 `text-caption` / `text-ui` / `text-body` / `text-input` / `text-section` / `text-title` / `text-metric`；ECharts 只引用 `CHART_FONT` |
| `src/index.css` 组件类 | `.bucket-*` 自定义样式通过 `var(--text-*)` 引用同一令牌，不写像素字号 |
| `scripts/check-typography.mjs` | 守卫：令牌不低于 12px、CSS 与 TS 令牌一致、无任意字号/默认字号类/硬编码 `font-size`/700+ 字重 |

## 验收

- 运行 `pnpm check:typography` 无违规；`pnpm test`、`pnpm lint`、`pnpm build` 通过。
- 浏览器计算样式抽查（1280 与 390）：可见文本字号只出现 12 / 14 / 16 / 20 / 24，无小于 12px 文本，无页面横向溢出。
- 390 视口打开设置抽屉与时间范围弹层：输入框/下拉计算字号为 16px；1280 下为 14px。
- 图表：坐标轴、轴名、阈值/目标标注、tooltip 正文 12px，tooltip 标题 14px；末端标签不裁切，不与刻度或滑条重叠。
- 新增字号或角色时同步更新本文件、`src/index.css`、`src/lib/typography.ts` 与校验脚本。
