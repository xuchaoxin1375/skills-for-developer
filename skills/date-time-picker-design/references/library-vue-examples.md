# Vue 按库实现示例（日期时间选择器）

这份文档给每个 Vue 3 库一份最小可改造代码，对照 [原型总览](prototypes/index.html) 的九稿。每稿页眉的“实现来源”标记与此对应。能跑的真实版本在 [Vue 真实库嵌入工程](prototypes/real-demo-vue/README.md)（真依赖，九稿每页内切「Vue 真实组件」直接对照），先在那里试再抄片段。React 侧见 [按库实现示例](library-examples.md)。

注意边界：

- HTML 草稿的复刻部分是参照稿，不是这些库的真实渲染（真实渲染在九稿页内真实组件页签）；真正接入项目时以各库官方文档为准。
- 版本与许可是 2026-12-10 的核对快照；复核命令见 [Vue 组件与许可](library-vue-options.md)。
- 时间部分是多数库的短板：只有日期没有时间的库（VCalendar、Vant Calendar），日期时间场景要在日历旁自己拼时/分输入。
- 值类型各库不同：Element Plus / VueDatePicker 返回 `Date`，Naive UI 返回时间戳，Ant Design Vue 返回 Dayjs，Vant 返回字符串数组。抄代码时先对齐口径。

## 草稿与库的对应

| 草稿 | 形态 | 主参照库 | 常见备选 |
|---|---|---|---|
| A | 单日期时间表单 | Element Plus `ElDatePicker`（`type="datetime"`） | Naive UI、Ant Design Vue、VueDatePicker |
| B | 范围筛选（双月） | Element Plus `datetimerange` + `shortcuts` | Naive UI、Ant Design Vue presets、VueDatePicker |
| C | 预约时段 | VCalendar `Calendar` | Vant `Calendar` |
| D | 原生输入兜底 | 浏览器原生 `input` | 无（零依赖） |
| E | 内嵌日历 | VCalendar `Calendar` | Element Plus `ElCalendar`、Naive UI `NCalendar`、Ant Design Vue `Calendar`、VueDatePicker `inline` |
| F | 紧凑筛选 | Element Plus `datetimerange` + `shortcuts` | Naive UI、Ant Design Vue、VueDatePicker（单月） |
| G | 滚轮轮盘 | Vant `PickerGroup` + `DatePicker` + `TimePicker` | 无桌面等价物，桌面端应切回日历弹层 |
| H | 仅时间 | Element Plus `ElTimePicker`（`is-range`） | Naive UI `NTimePicker`、Ant Design Vue `TimeRangePicker`、VueDatePicker `time-picker` |
| I | 月季年粒度 | Naive UI `type="quarter"` / Ant Design Vue `picker="quarter"` | VueDatePicker `quarter-picker`；Element Plus 只有 month |

## Element Plus

A/B/F/H/I/E 都能直接用，适合已用 Element Plus 的中后台。MIT，值是 `Date`。没有 quarter 视图。

```vue
<script setup>
import { ref } from 'vue'
import { ElCalendar, ElConfigProvider, ElDatePicker, ElTimePicker } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'

const single = ref(new Date())
const range = ref([new Date(), new Date()])
const shortcuts = [
  { text: '最近 7 天', value: () => [new Date(Date.now() - 6 * 864e5), new Date()] },
  { text: '最近 30 天', value: () => [new Date(Date.now() - 29 * 864e5), new Date()] },
]
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <!-- A：单日期时间（分钟；format 带秒即出秒列） -->
    <ElDatePicker v-model="single" type="datetime" format="YYYY-MM-DD HH:mm" />
    <!-- B/F：范围 + 快捷项；窄屏用紧凑 format 避免输入被裁切 -->
    <ElDatePicker v-model="range" type="datetimerange" format="MM/DD HH:mm" :shortcuts="shortcuts" />
    <!-- B/F 到秒（日志筛选）：format 带 ss，起止时间编辑器都有秒列；秒列全列，DatePicker 无步进参数 -->
    <ElDatePicker v-model="range" type="datetimerange" format="YYYY-MM-DD HH:mm:ss" :shortcuts="shortcuts" />
    <!-- H：时间范围（要限制 30 分钟步进，用 disabled-minutes 返回不可选分钟，没有 step 参数） -->
    <ElTimePicker is-range format="HH:mm" />
    <!-- I：粒度（只有 month/year，没有 quarter） -->
    <ElDatePicker type="month" format="YYYY-MM" />
    <!-- E：内嵌日历（以展示为主，选择状态自己同步给业务层） -->
    <ElCalendar />
  </ElConfigProvider>
</template>
```

## Naive UI

A/B/F/H/I/E 可用，值默认是时间戳。MIT。`NDatePicker` 直接支持 quarter，`shortcuts` 是对象形式。

```vue
<script setup>
import { ref } from 'vue'
import { NCalendar, NConfigProvider, NDatePicker, NTimePicker, dateZhCN, zhCN } from 'naive-ui'

const single = ref(Date.now())
const range = ref([Date.now() - 29 * 864e5, Date.now()])
const shortcuts = {
  '最近 7 天': () => [Date.now() - 6 * 864e5, Date.now()],
  '最近 30 天': () => [Date.now() - 29 * 864e5, Date.now()],
}
</script>

<template>
  <NConfigProvider :locale="zhCN" :date-locale="dateZhCN">
    <!-- A：单日期时间（带秒改 format="yyyy-MM-dd HH:mm:ss"） -->
    <NDatePicker v-model:value="single" type="datetime" format="yyyy-MM-dd HH:mm" />
    <!-- B/F：范围 + 快捷项 -->
    <NDatePicker v-model:value="range" type="datetimerange" format="MM/dd HH:mm" :shortcuts="shortcuts" />
    <!-- B/F 到秒：触发器 format 同步带 ss 才看得见秒（面板时间输入默认就带秒，不带 ss 会出现值带秒但显示不出来） -->
    <NDatePicker v-model:value="range" type="datetimerange" format="yyyy-MM-dd HH:mm:ss" :shortcuts="shortcuts" />
    <!-- H：两个单个时间字段，minutes 数组限制 30 分钟步进 -->
    <NTimePicker :minutes="[0, 30]" format="HH:mm" placeholder="开始时间" />
    <!-- I：季度粒度 -->
    <NDatePicker type="quarter" format="yyyy-qqq" />
    <!-- E：内嵌日历（值同样是时间戳） -->
    <NCalendar />
  </NConfigProvider>
</template>
```

## Ant Design Vue

A/B/F/H/I/E 可用，适合已用 antd 体系的 Vue 项目。MIT，值是 Dayjs。季度计算需要 dayjs 的 quarterOfYear 插件。

```vue
<script setup>
import { ref } from 'vue'
import { Calendar, ConfigProvider, DatePicker, TimePicker } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import dayjs from 'dayjs'
import quarterOfYear from 'dayjs/plugin/quarterOfYear'

dayjs.extend(quarterOfYear)

const single = ref(dayjs())
const range = ref([dayjs().subtract(29, 'day'), dayjs()])
const presets = [
  { label: '最近 7 天', value: [dayjs().subtract(6, 'day'), dayjs()] },
  { label: '最近 30 天', value: [dayjs().subtract(29, 'day'), dayjs()] },
]
const { RangePicker } = DatePicker
const { TimeRangePicker } = TimePicker
</script>

<template>
  <ConfigProvider :locale="zhCN">
    <!-- A：单日期时间（需要秒时 show-time 与 format 同步带秒） -->
    <DatePicker v-model:value="single" :show-time="{ format: 'HH:mm' }" format="YYYY-MM-DD HH:mm" />
    <!-- B/F：范围 + presets；窄屏用紧凑 format -->
    <RangePicker v-model:value="range" :presets="presets" :show-time="{ format: 'HH:mm' }" format="MM/DD HH:mm" />
    <!-- B/F 到秒（日志筛选）：show-time 与 format 同步带秒 -->
    <RangePicker v-model:value="range" :presets="presets" :show-time="{ format: 'HH:mm:ss' }" format="YYYY-MM-DD HH:mm:ss" />
    <!-- H：时间范围，30 分钟步进 -->
    <TimeRangePicker :minute-step="30" format="HH:mm" />
    <!-- I：季度粒度 -->
    <DatePicker picker="quarter" format="YYYY-[Q]Q" />
    <!-- E：内嵌日历 -->
    <Calendar :fullscreen="false" />
  </ConfigProvider>
</template>
```

## VueDatePicker（@vuepic/vue-datepicker）

A/B/F/H/I/E 可用，不引入整套设计系统时的独立选择。MIT，值是 `Date`（`time-picker` 返回时间对象）。v14 输入默认只读，需要打字录入时开 text-input 并补校验。

```vue
<script setup>
import { ref } from 'vue'
import { VueDatePicker } from '@vuepic/vue-datepicker'
import { zhCN } from 'date-fns/locale'
import '@vuepic/vue-datepicker/dist/main.css'

const single = ref(new Date())
const range = ref([new Date(), new Date()])
const presetDates = [
  { label: '最近 7 天', value: [new Date(Date.now() - 6 * 864e5), new Date()] },
]
</script>

<template>
  <!-- A：enable-time-picker="true" 开时间列；formats.input 定显示格式 -->
  <VueDatePicker v-model="single" :enable-time-picker="true" :formats="{ input: 'yyyy-MM-dd HH:mm' }" :locale="zhCN" :week-start="1" />
  <!-- B：range + multi-calendars="2" 双月；F 稿改成 1 -->
  <VueDatePicker v-model="range" range :multi-calendars="2" :preset-dates="presetDates" :locale="zhCN" :week-start="1" />
  <!-- B 到秒（日志筛选）：enableSeconds 开秒列，secondsIncrement 定步进，formats.input 带 ss -->
  <VueDatePicker v-model="range" range :enable-time-picker="true" :time-config="{ is24: true, enableSeconds: true, secondsIncrement: 1 }" :multi-calendars="2" :preset-dates="presetDates" :formats="{ input: 'yyyy-MM-dd HH:mm:ss' }" :locale="zhCN" :week-start="1" />
  <!-- H：time-picker 返回 { hours, minutes }，起止要两个字段 -->
  <VueDatePicker time-picker :time-config="{ is24: true, minutesIncrement: 30 }" :formats="{ input: 'HH:mm' }" :locale="zhCN" />
  <!-- I：季度 -->
  <VueDatePicker quarter-picker :locale="zhCN" />
  <!-- E：inline 内联显示 -->
  <VueDatePicker inline :locale="zhCN" :week-start="1" />
</template>
```

## VCalendar

C/E 可用，只有日历内核。MIT。Vue 3 版要显式装 `v-calendar@3`（`latest` 是 Vue 2 的 2.4.2），并装 peer `@popperjs/core`。

```vue
<script setup>
import { computed, ref } from 'vue'
import { Calendar } from 'v-calendar'
import 'v-calendar/style.css'

const selected = ref(new Date())
// attributes 给日期打标记：高亮当前选中日
const attributes = computed(() => [
  { key: 'selected', highlight: { color: 'green', fillMode: 'solid' }, dates: [selected.value] },
])
// 禁用不可预约日期用 disabled-dates 或属性配置，具体写法以官方文档为准
function onDayClick(day) {
  selected.value = day.date
}
</script>

<template>
  <!-- C/E：内嵌日历；时段与库存由后端可用性提供，自己拼时段网格 -->
  <Calendar :attributes="attributes" locale="zh-CN" :first-day-of-week="1" @dayclick="onDayClick" />
</template>
```

## Vant

G/C 可用，移动端形态。MIT，值是字符串数组。桌面端不要直接用。

```vue
<script setup>
import { ref } from 'vue'
import { Calendar, DatePicker, PickerGroup, Popup, TimePicker } from 'vant'
import 'vant/lib/index.css'

const show = ref(false)
const date = ref(['2026', '12', '10'])
const time = ref(['09', '00'])
</script>

<template>
  <Popup v-model:show="show" position="bottom" round>
    <!-- G：日期页 + 时间页，next-step-text 控制两步文案 -->
    <PickerGroup :tabs="['选择日期', '选择时间']" next-step-text="下一步" @confirm="show = false">
      <DatePicker v-model="date" :min-date="new Date()" :max-date="new Date(2027, 11, 31)" />
      <TimePicker v-model="time" :columns-type="['hour', 'minute']" />
    </PickerGroup>
  </Popup>
  <!-- C：移动端预约日历；poppable=false 时内嵌显示 -->
  <Calendar :poppable="false" :min-date="new Date()" :max-date="new Date(Date.now() + 14 * 864e5)" />
</template>
```

## 其他流行库（附注）

按生态顺带核对，不单独展开：

- **Reka UI**：日期组件（DatePicker / DateRangePicker / TimeField 等）仍是 Alpha，值是 `@internationalized/date` 对象；shadcn-vue 的 Date Picker 就是 Popover + Calendar 组合配方、没有现成时间输入。自建设计系统且接受 Alpha 状态时评估。
- **Vuetify**：已用 Vuetify 的项目看其官方日期组件；为单个日期控件引入整套 Material 框架不划算。
- **Arco Design Vue / TDesign Vue Next / Quasar**：已用对应生态时顺带核对官方日期组件现状，不要为单个日期控件引入整套体系。
- **PrimeVue**：5 起为 PrimeUI 许可，需商业评估；不在默认方案里展开。

## 原生输入（D 稿，框架无关）

```vue
<script setup>
import { ref } from 'vue'

const date = ref('')
const time = ref('09:00')
</script>

<template>
  <label>日期 <input v-model="date" type="date" /></label>
  <label>时间 <input v-model="time" type="time" step="60" /></label>
</template>
```

Vue 里原生输入与 React 里没有区别：值手动同步，清除、校验、时区口径由字段外壳处理；整段输入可点需要 `showPicker()` 扩展。
