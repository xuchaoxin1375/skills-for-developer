# Vue 3 真实库嵌入工程（real-demo-vue）

九稿各页「Vue 真实组件」页签的真实依赖来源：同一交互在六个 Vue 3 库里的真实组件、值类型与坑。这里**不再提供独立对照页**；入口在每份草稿页内，与「复刻稿 / React 真实组件」同一张舞台切换。React 侧见 [`../real-demo/README.md`](../real-demo/README.md)。

## 构建

需要 Node ≥ 20（Vite 8 要求）。`package.json` 是依赖清单（版本范围声明），`package-lock.json` 锁定精确版本。在本目录：

```bash
npm install
npm run build
```

产物是 `dist/embed.html` 与共享资源，由九稿页通过 `../assets/real-demo.js` 以 iframe 加载。`node_modules/` 与 `dist/` 已忽略，不入库；`package-lock.json` 入库以锁定版本。

开发调试时：

```bash
npm run dev
```

打开终端打印的 `http://127.0.0.1:<port>/embed.html?lib=element&scene=a`，或在草稿页 URL 追加 `?realDemoVueBase=http://127.0.0.1:<port>/` 让页面直接指向 Vite 服务（默认端口 8792）。页面加载器会给 iframe 发 `dtp-real-demo-size`，按内容与弹层底边自动调整高度；Vant 的底部弹层按其自身高度预留，避免 iframe 被无限撑高。

## 嵌入参数

- `lib`：`element` / `naive` / `antdv` / `vue-datepicker` / `vcalendar` / `vant`
- `scene`：`a` / `b` / `c` / `e` / `f` / `g` / `h` / `i`

九稿页把 Vue 场景库列表写在对应 `.demo` 的 `data-vue-libs` 上；原生稿 D 的 Vue 页签展示原生控件说明（框架无关），不加载 iframe。

`scene=h` 时嵌入页顶部有「分钟步进」设置（任意分钟 / 5 / 10 / 15 / 30 分钟，默认 30），经 `minuteStep` prop 传给 Element、Naive、AntDV、VueDatePicker 四个 Demo 并映射各自的步进 API（`disabled-minutes` / `minutes` 数组 / `minute-step` / `minutesIncrement`），切换时把已选值吸附到新步进。独立开发页仍用默认 30 分钟。

## 页签与草稿的对应

| 页签 | 真实来源 | 对应草稿 | 里面的真实组件 |
|---|---|---|---|
| Element Plus | `element-plus` 2.14.9（MIT） | A B F H I E | `ElDatePicker`（`type="datetime"` / `datetimerange` + `shortcuts` / `month`）、`ElTimePicker is-range`、`ElCalendar`；没有 quarter 视图 |
| Naive UI | `naive-ui` 2.45.3（MIT） | A B F H I E | `NDatePicker`（`datetime` / `datetimerange` + `shortcuts` 对象 / `quarter`）、`NTimePicker`（`minutes` 限制步进）、`NCalendar`；值是时间戳 |
| Ant Design Vue | `ant-design-vue` 4.2.6（MIT） | A B F H I E | `DatePicker showTime`（分钟；时间格式可带秒）、`RangePicker presets`、`TimeRangePicker`、`picker="quarter"`、`Calendar`；值是 Dayjs |
| VueDatePicker | `@vuepic/vue-datepicker` 14.1.0（MIT） | A B F H I E | `enable-time-picker`、`range` + `multi-calendars` + `preset-dates`、`time-picker`、`quarter-picker`、`inline`；输入默认只读 |
| VCalendar | `v-calendar` 3.1.2（MIT，Vue 3 版在 `next` 标签） | C E | `Calendar` + `attributes` 高亮选中日，`@dayclick` 同步业务层；只有日历内核 |
| Vant | `vant` 4.10.2（MIT） | G C | `PickerGroup`（日期/时间两页签）+ `DatePicker` + `TimePicker` 底部弹层；`Calendar`（`poppable=false` 内嵌） |

## 没有放进来的库及原因

- **Reka UI / shadcn-vue**：日期组件仍是 Alpha，且 shadcn-vue 的 Date Picker 是 Popover + Calendar 组合配方，需要另搭 Tailwind 体系；代码路径见 [`../../library-vue-examples.md`](../../library-vue-examples.md) 的附注。
- **Vuetify / Arco Design Vue / TDesign Vue Next / Quasar**：整套框架基建重，只在已用对应生态时顺带核对；不在此重复引入。
- **PrimeVue**：5 起为 PrimeUI 许可，需商业评估。选型结论见 [`../../library-vue-options.md`](../../library-vue-options.md)。
- **原生输入（D 稿）**：无依赖，草稿本身就是真实实现，页内 Vue 页签直接展示原生控件说明。

## 边界

- 这是参照工程，不是生产模板：六个库同包只为对照（其中 VCalendar 的日期对象、Vant 的字符串数组等都由场景壳隔离），正式项目只选一个库，不要把这种拼装带进真实项目（样式与主题会互相污染）。
- 版本是 `package-lock.json` 锁定的快照（2026-12-10 安装核对）；升级前按 [`../../library-vue-options.md`](../../library-vue-options.md) 的复核命令重新核对许可与 Vue peer。注意 VCalendar 必须装 `@3`，直接装默认版本会装到 Vue 2 的 2.4.2。
- 组件 API 以各库官方文档为准；某个库没有的形态（例如 Element Plus 没有 quarter、VCalendar 没有时间列）在场景里已注明，不要在真实项目里硬凑。
- 嵌入页保留各库默认主题，只做容器宽度适配；对照的是组件行为与值，不是最终视觉。
