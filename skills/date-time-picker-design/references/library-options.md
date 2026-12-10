# React 日期时间组件与许可

版本与许可是 2026-12-10 的核对快照，用来判断能力边界和许可风险；接入前用文末命令重新核对。具体 API 与样式以官方文档为准。每种库的最小代码与九稿的对应关系见 [按库实现示例](library-examples.md)。Vue 3 侧见 [Vue 组件与许可](library-vue-options.md)。

选型默认只看开源免费方案；商业授权组件只在项目已有或明确需要时保留一句许可边界，不展开能力与代码。

## 选型顺序

1. **项目已有 UI 系统**：直接用它自带的日期组件，不引入第二套视觉语言（Ant Design、MUI、Mantine、HeroUI 等）。
2. **自建设计系统**：需要无障碍/国际化能力时选 React Aria；只需要日历内核时选 DayPicker；已用 Tailwind + Radix 时选 shadcn/ui 组合配方（代码拷进仓库自己维护）。
3. **独立轻量接入**：react-datepicker，先接受它的可访问性补测成本。
4. **预约/排期**：日历负责日期，后端可用性负责时段；完整资源排期再看 FullCalendar。
5. **完全不想引入组件**：原生 `date` + `time` 输入加自定义外壳，见原型 D；接受浏览器外观与交互差异。

## 能力矩阵

| 方案 | 最适合 | 时间 / 范围能力 | 许可与注意 | 对应草稿 |
|---|---|---|---|---|
| Ant Design 6.7.3 `DatePicker` / `RangePicker` | 已用 antd 的中后台，想一次拿到范围、预设、时间、分段输入 | 单值 / 范围 / 时间 / 预设；week、month、quarter、year | MIT；React 18+；设计语言与 antd 绑定 | A / B / F / H / I |
| MUI X 9.19.0 `@mui/x-date-pickers` | 已用 Material UI，需要单值日期时间和 IANA 时区 | 单值 / 时间 / 时区 | MIT（单值）；范围组件需商业授权，不在本对比展开；需日期适配器（dayjs、date-fns、Luxon 等） | A / E / G / H / I |
| Mantine 9.9.0 `@mantine/dates` | 想要功能全、可换主题，能接受 Mantine 样式体系 | 单值 / 范围 / 时间 / 预设 / 多月 | MIT；v9 要求 React 19.2+，React 18 用 v8；值不携带时区 | B / F / H |
| react-datepicker 9.1.0 | 不想引入整套设计系统，只要一个独立的日期时间输入框 | 时间 / 范围 / 时区；`showTimeSelect`、`selectsRange`、`timeZone` | MIT；默认可访问性偏弱，键盘、标签、焦点样式要补测 | A / B |
| `@daypicker/react` 10.0.2 | 有自己的设计系统，只需要可靠的日历内核 | 单值 / 范围 / 多选；没有内置时间选择器 | MIT；输入框、弹层、时间列、校验自己组合；旧包名 `react-day-picker` 仍可用 | C / E |
| React Aria Components 1.23.0 | 对无障碍、国际化、键盘行为要求高，愿意自己写视觉层 | DatePicker / DateRangePicker / TimeField；组合自由 | Apache-2.0；能力和样式都要自己接 | A / B / C / E / H |
| shadcn/ui `Calendar` + `Popover` 组合 | 已用 Tailwind + Radix（或 Base UI），想把日期组件源码拷进仓库自己改 | 单日 / 范围（react-day-picker）；`timeZone` 等透传 DayPicker；没有现成的时间输入，日期时间要自己拼 | MIT（生成代码归项目维护）；依赖 `react-day-picker`、`date-fns`；官方 Date Picker 是组合配方不是单个组件，Radix 版与 Base UI 版的触发 API 不要混抄 | A / B / C / E / F |
| HeroUI v3 `@heroui/react` | 想要 React Aria 的行为但不想自己搭样式，能接受 Tailwind 体系 | DatePicker / DateRangePicker / TimeField / Calendar；分段输入、`@internationalized/date`、多历法 | Apache-2.0（3.2.7 起由 MIT 改为 Apache）；v3 需要 React 19 | A / B / H |
| Fluent UI `@fluentui/react-datepicker-compat` 0.6.x | 微软 Fluent 生态内的项目 | 只有日期（兼容层）；没有内置时间、范围弱 | MIT；0.6.x compat 包，沿用 v8 API，不是最终 v9 组件；其余项目一般不单独引入 | —（生态备选） |
| Carbon `@carbon/react` | IBM Carbon 设计系统内的表单 | 单日 / 范围；时间为独立 `TimePicker` 组件；内部用 flatpickr，应走 Carbon 官方 API | Apache-2.0；要引入 Carbon Sass 样式体系 | H（时间部分参考） |
| 原生 `<input type="date">` + `<input type="time">`（或 `datetime-local`） | 低风险内部表单、原型，或 JS 不可用时的兜底；交互稿见 D 原生输入型 | 单值；拆分输入可分别校验，单框只有整体值；范围和秒级控制有限 | 无依赖；样式、弹层与桌面一致性受浏览器控制；整段点击需 `showPicker()` 扩展，不适合要求统一品牌体验的页面 | D |
| FullCalendar | 多资源、拖拽、冲突检测的完整排期视图 | 资源/事件/日历视图；不是单个表单控件 | 适合排期页，不适合当日期时间字段 | C（升级形态） |

## 许可与版本陷阱

- **MUI 范围组件**：单值 `DateTimePicker` 是 MIT；`DateRangePicker` 在 Pro 包、需商业授权，不在本对比展开。不要只看包名 `@mui/x-date-pickers`。
- **Mantine 9**：peer 要求 React `^19.2.0`。React 18 项目必须用 v8，不要强行升级 React 只为日期组件。
- **DayPicker**：它是日历，不是完整输入框。项目需要时间选择时，额外做时间列或组合 TimeField。
- **react-datepicker**：功能齐但默认可访问性有缺口；公开表单优先测键盘、读屏标签和焦点回归。
- **Ant Design**：能力全，但会把页面带向 antd 设计语言；已有自定义设计系统时先评估主题成本。
- **shadcn/ui**：没有 npm 组件包，日期选择器是 `Popover + Calendar` 组合配方，生成代码归项目维护（更新要自己 merge）；只有日期没有时间，日期时间场景要在弹层里自己拼时分输入。Radix 版（`asChild`）与 Base UI 版（`render`）触发 API 不同，示例不要混抄。
- **HeroUI**：v3 基于 React Aria Components，v3 需要 React 19；`@heroui/react` 许可在 3.2.7 起由 MIT 改为 Apache-2.0，升级时法务口径要跟着更新。
- **PrimeReact**：11 起为 PrimeUI License，需商业评估，不在本对比展开；RSuite、Zag.js（headless）、Chakra UI 等在已用其生态时再核对，不要为单个日期控件引入整套体系。
- **时区**：库支持 `timeZone` 不等于业务口径已定。先决定存 UTC 还是本地时间，再选格式化与转换方式。

## 秒级精度

原生 time input 的秒级能力跨端不一致（见[交互模式与状态](patterns.md)的“时间精度与秒”）。日志、追踪的范围筛选需要用户选秒时，逐库开关如下（2026-12 按本机已装版本源码核对，HeroUI 按官方文档）：

| 库 | 范围到秒 | 开关与注意 |
|---|---|---|
| Ant Design | 支持 | `RangePicker` 的 `showTime.format` 与 `format` 都带秒（如 `HH:mm:ss`），格式含 `s` 或 `LTS` 即出秒列 |
| Mantine | 支持 | `DateTimePicker type="range"` 加 `withSeconds`，起止时间共用；只改结束端可用 `endTimePickerProps` |
| HeroUI / React Aria | 支持 | `granularity="second"` 分段逐段填秒，值是 `CalendarDateTime`/`ZonedDateTime`；日历弹层只选日期，与字段分段输入配合 |
| MUI X | 免费方案不支持范围 | 单值 `DateTimePicker`（MIT）用 `views` 加 `seconds` 并以 `timeSteps` 定步进；范围组件在 Pro 包（商业授权），只确认许可边界 |
| react-datepicker | 不可靠 | `timeFormat` 只改显示，选项按 `timeIntervals` 的分钟步进生成，逐秒选不了，不适合日志筛选 |
| shadcn/ui（DayPicker） | 需自拼 | 只有日期，秒级要在弹层里自加时间输入并自己做校验 |
| 原生 `datetime-local` | 桌面部分可用 | `step="1"` 只在部分桌面浏览器出秒列 |

不要把原生 `step="1"` 当作跨端承诺：iOS 和多数移动端选择器仍只到分钟。自绘同样适用：时间列加秒列，或文本输入 `HH:mm:ss` + 校验。

## 复核命令

在项目根或任意有 npm 的环境执行：

```bash
npm view antd version license peerDependencies.react
npm view @mui/x-date-pickers version license
npm view @mantine/dates version license peerDependencies.react
npm view react-datepicker version license
npm view @daypicker/react version license
npm view react-aria-components version license
npm view @heroui/react version license peerDependencies.react
npm view @fluentui/react-datepicker-compat version license
npm view @carbon/react version license
npm view rsuite version license
```

以官方文档确认范围组件的包边界（尤其 MUI Pro）和时区 API。版本变化后，先更新决策再改项目依赖。
