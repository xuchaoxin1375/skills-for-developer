# React 日期时间组件与许可

版本与许可是 2026-12-10 的核对快照，用来判断能力边界和许可风险；接入前用文末命令重新核对。具体 API 与样式以官方文档为准。

## 选型顺序

1. **项目已有 UI 系统**：直接用它自带的日期组件，不引入第二套视觉语言。
2. **自建设计系统**：需要无障碍/国际化能力时选 React Aria；只需要日历内核时选 DayPicker。
3. **独立轻量接入**：react-datepicker，先接受它的可访问性补测成本。
4. **预约/排期**：日历负责日期，后端可用性负责时段；完整资源排期再看 FullCalendar。

## 能力矩阵

| 方案 | 最适合 | 时间 / 范围能力 | 许可与注意 |
|---|---|---|---|
| Ant Design 6.7.3 `DatePicker` / `RangePicker` | 已用 antd 的中后台，想一次拿到范围、预设、时间、分段输入 | 单值 / 范围 / 时间 / 预设；week、month、quarter、year | MIT；React 18+；设计语言与 antd 绑定 |
| MUI X 9.19.0 `@mui/x-date-pickers` | 已用 Material UI，需要单值日期时间和 IANA 时区 | 单值 / 时间 / 时区；范围选择在 Pro 包 | MIT；`DateRangePicker` 需商业授权；需日期适配器（dayjs、date-fns、Luxon 等） |
| Mantine 9.9.0 `@mantine/dates` | 想要功能全、可换主题，能接受 Mantine 样式体系 | 单值 / 范围 / 时间 / 预设 / 多月 | MIT；v9 要求 React 19.2+，React 18 用 v8；值不携带时区 |
| react-datepicker 9.1.0 | 不想引入整套设计系统，只要一个独立的日期时间输入框 | 时间 / 范围 / 时区；`showTimeSelect`、`selectsRange`、`timeZone` | MIT；默认可访问性偏弱，键盘、标签、焦点样式要补测 |
| `@daypicker/react` 10.0.2 | 有自己的设计系统，只需要可靠的日历内核 | 单值 / 范围 / 多选；没有内置时间选择器 | MIT；输入框、弹层、时间列、校验自己组合；旧包名 `react-day-picker` 仍可用 |
| React Aria Components 1.23.0 | 对无障碍、国际化、键盘行为要求高，愿意自己写视觉层 | DatePicker / DateRangePicker / TimeField；组合自由 | Apache-2.0；能力和样式都要自己接 |
| 原生 `<input type="datetime-local">` | 低风险内部表单、原型，或 JS 不可用时的兜底 | 单值；范围和秒级控制有限 | 无依赖；样式、弹层与桌面一致性受浏览器控制 |
| FullCalendar | 多资源、拖拽、冲突检测的完整排期视图 | 资源/事件/日历视图；不是单个表单控件 | 适合排期页，不适合当日期时间字段 |

## 许可与版本陷阱

- **MUI 范围选择**：`DateRangePicker` 在 `@mui/x-date-pickers-pro`，需要商业授权；单值 `DateTimePicker` 才是 MIT。不要只看包名 `@mui/x-date-pickers`。
- **Mantine 9**：peer 要求 React `^19.2.0`。React 18 项目必须用 v8，不要强行升级 React 只为日期组件。
- **DayPicker**：它是日历，不是完整输入框。项目需要时间选择时，额外做时间列或组合 TimeField。
- **react-datepicker**：功能齐但默认可访问性有缺口；公开表单优先测键盘、读屏标签和焦点回归。
- **Ant Design**：能力全，但会把页面带向 antd 设计语言；已有自定义设计系统时先评估主题成本。
- **时区**：库支持 `timeZone` 不等于业务口径已定。先决定存 UTC 还是本地时间，再选格式化与转换方式。

## 复核命令

在项目根或任意有 npm 的环境执行：

```bash
npm view antd version license peerDependencies.react
npm view @mui/x-date-pickers version license
npm view @mantine/dates version license peerDependencies.react
npm view react-datepicker version license
npm view @daypicker/react version license
npm view react-aria-components version license
```

以官方文档确认范围组件的包边界（尤其 MUI Pro）和时区 API。版本变化后，先更新决策再改项目依赖。
