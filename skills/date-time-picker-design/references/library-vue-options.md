# Vue 3 日期时间组件与许可

版本与许可是 2026-12-10 的核对快照（npm registry 元数据），用来判断能力边界和许可风险；接入前用文末命令重新核对。具体 API 与样式以官方文档为准。每种库的最小代码与九稿的对应关系见 [Vue 按库实现示例](library-vue-examples.md)；React 侧见 [React 组件与许可](library-options.md)。

选型默认只看开源免费方案；商业授权组件只在项目已有或明确需要时保留一句许可边界，不展开能力与代码。

## 选型顺序

1. **项目已有 UI 系统**：直接用它自带的日期组件，不引入第二套视觉语言（Element Plus、Naive UI、Ant Design Vue 等）。
2. **自建设计系统**：需要无障碍/国际化能力时评估 Reka UI（日期组件仍是 Alpha）；只需要日历内核时选 VCalendar。
3. **独立轻量接入**：VueDatePicker，先接受它的默认只读输入与弹层样式补测成本。
4. **预约/排期**：日历负责日期，后端可用性负责时段；移动端预约页可用 Vant Calendar。
5. **移动端滚轮**：Vant PickerGroup / DatePicker，是移动端形态，不要放大到桌面表单。
6. **完全不想引入组件**：原生 `date` + `time` 输入加自定义外壳，见原型 D；Vue 里同样是原生 input 手动同步值。

## 能力矩阵

| 方案 | 最适合 | 时间 / 范围能力 | 许可与注意 | 对应草稿 |
|---|---|---|---|---|
| Element Plus 2.14.9 `ElDatePicker` / `ElTimePicker` / `ElCalendar` | 已用 Element Plus 的中后台，想一次拿到范围、快捷项、时间范围 | 单值 / 范围（含 `datetimerange` 与 `shortcuts`）/ 时间范围（`is-range`）；month、year | MIT；值是 `Date`；没有 quarter 视图，季度用月份组合或换库 | A / B / F / H / I(month) / E |
| Naive UI 2.45.3 `NDatePicker` / `NTimePicker` / `NCalendar` | 想要功能全、主题自由，能接受 Naive 样式体系 | 单值 / 范围 / 时间 / 快捷项（`shortcuts` 对象）；week、month、quarter、year 及对应 range | MIT；值默认是时间戳（`number` / `[number, number]`），与后端 `Date` 口径要转换；分钟步进用 `minutes` 数组限制可选值 | A / B / F / H / I / E |
| Ant Design Vue 4.2.6 `DatePicker` / `RangePicker` / `TimePicker` | 已用 antd 体系的 Vue 项目，想一次拿到范围、presets、时间 | 单值 / 范围 / 时间范围 / presets；week、month、quarter、year | MIT；值是 Dayjs 对象；`startOf('quarter')` 需要 dayjs 的 quarterOfYear 插件 | A / B / F / H / I / E |
| `@vuepic/vue-datepicker` 14.1.0 `VueDatePicker` | 不想引入整套设计系统，只要一个独立的日期时间输入框 | 时间 / 范围（`range` + `multi-calendars`）/ 预设（`preset-dates`）/ `time-picker` / `quarter-picker` / `inline` | MIT；输入默认只读（可打字需开 text-input）；`time-picker` 返回 `{ hours, minutes }` 对象；locale 传 date-fns 的 Locale 对象 | A / B / F / H / I / E |
| VCalendar 3.1.2 `Calendar` | 有自己的设计系统，只需要可靠的日历内核与日期属性（禁用、标记） | 单选 / 范围（`DatePicker` 组件）；没有独立时间列，时间要自己拼 | MIT；Vue 3 版在 `next` 发行标签（`latest` 仍是 Vue 2 的 2.4.2），需要显式装 `v-calendar@3`，且有 `@popperjs/core` peer；值是 `Date` | C / E |
| Vant 4.10.2 `DatePicker` / `Calendar` / `PickerGroup` | 移动端页面：滚轮选日期时间、移动端预约日历 | 日期+时间滚轮（`PickerGroup` 两页签）；日历可选范围（`min-date` / `max-date`） | MIT；值是字符串数组（`string[]`）；桌面端不要直接用，应切回桌面日历弹层 | G / C |
| Reka UI 2.12.0 `DatePicker` 等日期组件 | 对无障碍/国际化要求高，愿意自己拼装视觉层（shadcn-vue 的底座） | DatePicker / DateRangePicker / TimeField 等组合件齐全 | MIT；日期组件仍是 Alpha；值是 `@internationalized/date` 对象；shadcn-vue 的 Date Picker 是 Popover + Calendar 组合配方，没有现成时间输入；本对照未纳入（需另搭 Tailwind 体系） | —（生态备选） |
| Vuetify 4.4.0 | 已用 Vuetify 的 Material 体系项目 | 以官方日期组件为准，接入前核对 | MIT；整套框架基建重，本对照不单独演示 | —（生态备选） |
| Arco Design Vue 2.59.0 / TDesign Vue Next 1.21.1 / Quasar 2.36.0 | 已用对应生态的项目 | 以各库官方日期组件为准 | 均为 MIT；只在对应生态内顺带核对，不为单个控件引入整套体系 | —（生态备选） |
| PrimeVue 5.0.6 | — | 能力齐，但许可已变 | 5 起为 PrimeUI License，需商业评估，不在本对比展开 | — |
| 原生 `<input type="date">` + `<input type="time">` | 低风险内部表单、原型、兜底；交互稿见 D 原生输入型 | 单值；与框架无关，Vue 里手动同步值 | 无依赖；样式与秒级能力受浏览器控制 | D |

## 许可与版本陷阱

- **VCalendar 发行标签**：`npm view v-calendar dist-tags` 里 `latest` 是 2.4.2（Vue 2）、`next` 才是 3.1.2（Vue 3）。直接 `npm i v-calendar` 会装错大版本，必须显式指定 `@3` 或 `next`。
- **Naive UI 值类型**：默认是毫秒时间戳不是 `Date`。与后端交互、跨组件复用时先定口径，不要在页面里到处 `new Date(ts)` 兜底。
- **Element Plus 没有 quarter**：`type` 只有 year/month/date/datetime/week/daterange 等，没有 quarter。I 稿（季度粒度）在 Element Plus 项目里只能用 month 视图组合。
- **VueDatePicker 输入只读**：v14 默认输入框只读，只能从弹层选；需要键盘打字录入时开 text-input，并补校验。`locale` 传的是 date-fns Locale 对象（`zhCN`），不是字符串。
- **Ant Design Vue 与 React antd 不是同一个包**：API 形状接近但事件是 Vue 的 `v-model:value` / `@change`，Dayjs 季度计算要先挂 quarterOfYear 插件。
- **Vant 是移动端形态**：DatePicker/PickerGroup 在桌面宽度下是底部弹层，直接塞进桌面表单观感和操作都错位；桌面端应换桌面库的弹层。
- **PrimeVue**：5 起为 PrimeUI License，需商业评估；已用 PrimeVue 生态时先核对许可再谈选型。
- **时区**：库支持 `timezone` 之类的参数不等于业务口径已定。先决定存 UTC 还是本地时间，再选格式化与转换方式。

## 秒级精度

原生 time input 的秒级能力跨端不一致（见[交互模式与状态](patterns.md)的“时间精度与秒”）。日志、追踪的范围筛选需要用户选秒时，逐库开关如下（2026-12 按本机已装版本源码核对，Naive UI 面板行为另经真实面板实测）：

| 库 | 范围到秒 | 开关与注意 |
|---|---|---|
| Ant Design Vue | 支持 | `RangePicker` 的 `show-time.format` 与 `format` 都带秒（如 `HH:mm:ss`），与 React Ant Design 同核 |
| Element Plus | 支持 | `type="datetimerange"` 的 `format` 含 `ss` 时起止时间编辑器出秒列；秒列 0 至 59 全列，DatePicker 没有步进参数（`step` 是 TimeSelect 的，TimePicker 也不接受） |
| Naive UI | 支持 | 范围面板的时间输入默认就是 `HH:mm:ss`，触发器 `format` 不带 `ss` 时值带秒但界面看不见，显示要同步带秒；秒列全列，步进限制未向 DatePicker 暴露 |
| VueDatePicker | 支持 | `time-config` 开 `enableSeconds` 并以 `secondsIncrement` 定步进，`formats.input` 带 `ss` 才显示秒 |
| VCalendar | 需自拼 | 只有日期，秒级要在日历旁自加时间输入并自己做校验 |
| Vant | 无范围组件 | `DatePicker` 的 `columns-type` 可加 `second`，但只有单选；范围要自己拼两个单选，不适合桌面日志筛选 |

自绘时间列加秒列，或文本输入 `HH:mm:ss` + 校验。原生 `step="1"` 只在部分桌面浏览器出秒列，不作跨端承诺。

## 复核命令

在项目根或任意有 npm 的环境执行：

```bash
npm view element-plus version license peerDependencies.vue
npm view naive-ui version license peerDependencies.vue
npm view ant-design-vue version license peerDependencies.vue
npm view @vuepic/vue-datepicker version license peerDependencies.vue
npm view v-calendar dist-tags license peerDependencies
npm view v-calendar@3 version license
npm view vant version license peerDependencies.vue
npm view reka-ui version license peerDependencies.vue
npm view vuetify version license
npm view @arco-design/web-vue version license
npm view tdesign-vue-next version license
npm view quasar version license
```

以官方文档确认日期组件的包边界和时区 API。版本变化后，先更新决策再改项目依赖。
