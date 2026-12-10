---
name: date-time-picker-design
description: >
  为 Web 界面设计或选型日期时间选择器：先分单日期时间、日期范围、预约时段三类交互模型，
  及内嵌日历、紧凑筛选、滚轮、仅时间、月季年粒度等变体，再按现有设计系统与框架版本选型——
  React 侧在 Ant Design、MUI X、Mantine、shadcn/ui、HeroUI、react-datepicker、
  React Aria 之间，Vue 3 侧在 Element Plus、Naive UI、Ant Design Vue、
  VueDatePicker、VCalendar、Vant 之间，并覆盖清除、键盘焦点、时区、校验、状态与窄屏收纳。
  附九份可切换 HTML 稿（标注来源库，页内可切复刻/React/Vue 真实组件）与按库示例。
  当用户问日期时间选择器、日期选择器、时间范围、预约时段怎么选或怎么设计，
  或问 DateTimePicker / RangePicker 怎么接时使用。
  通用表单与页面视觉系统归 frontend-design；窄屏断点与操作收纳细节归
  adaptive-responsive-guide；图表时间轴归 web-chart-design。
---

# 日期时间选择器设计与选型

目标：把“页面要一个日期时间控件”落到一个明确的交互模型、一个可维护的组件和一个可验收的状态集合，而不是从零写日历。

## 适用范围

- 表单里的单个日期时间字段。
- 报表、日志、监控的日期时间范围筛选（含筛选栏紧凑形态与周期粒度）。
- 会议室、服务、课程等按时段预约。
- 选日期是页面主任务的内嵌日历、日期已定时的仅时间选择、移动端滚轮选择。
- 已选型，需要检查键盘、时区、清除、空/错/冲突和窄屏状态。

不适用：

- 通用表单布局、视觉系统与页面整体设计 → `frontend-design`。
- 断点、操作区收纳、触控目标的实现细节 → `adaptive-responsive-guide`。
- 图表的时间轴、采样间隔与时间窗口 → `web-chart-design`。
- 测试体系与端到端回归 → `web-app-testing`。

## 最短路径

先问清三件事：

1. 选什么：单个日期时间、日期范围，还是按时段预约？
2. 现有 UI 系统与框架版本是什么？React 版本（18/19），还是 Vue 3 及其现有 UI 库？
3. 时区、精度和边界口径是什么：本地时间还是 UTC，分钟、秒还是半小时，截至今天还是允许未来？

然后按顺序处理：

- 预约时段 → 日期条 + 可用时段网格，不用通用 DateTimePicker。
- 日期已定、只选时刻 → 仅时间型（H）；选统计周期 → 粒度型（I）；选日期是页面主任务 → 内嵌型（E）。
- 单个或范围 → 先用项目现有设计系统的组件；没有才选独立库。
- 用 [交互模式与状态](references/patterns.md) 补齐键盘、移动端、校验和状态。
- React 项目用 [React 组件与许可](references/library-options.md) 核对 React 版本、时区能力和许可，用 [React 按库实现示例](references/library-examples.md) 找最小代码；Vue 3 项目对应看 [Vue 组件与许可](references/library-vue-options.md) 与 [Vue 按库实现示例](references/library-vue-examples.md)，先分清值类型（`Date`、时间戳、Dayjs、字符串数组）再抄。

## 三种交互模型

| 任务 | 默认形态 | 关键取舍 |
|---|---|---|
| 单日期时间 | 字段 + 弹层：日历 + 时/分列（可加秒列） | 熟悉、误选易局部修正；日期与时间两步操作 |
| 日期范围 | 触发器 + 快捷预设 + 双月 + 起止时间 | 高频预设省点击；弹层密度高，边界口径要统一 |
| 预约时段 | 日期条 + 上午/下午/晚上时段网格 | 可用性直接可见；依赖库存接口与冲突回退 |
| 内嵌日历 | 常驻日历 + 时间侧栏 | 零触发成本；占版面，只适合选日期是主任务的页面 |
| 仅时间 | 开始/结束时间字段 + 时间网格 | 日期已定时最直接；跨夜与步进口径要定先 |
| 月季年粒度 | 粒度切换（年/季/月/周）+ 周期格 | 一格一整段；财年/ISO 周口径要先定 |

紧凑筛选（F）是范围模式在筛选栏的密度变体，滚轮（G）是单日期时间在移动端的呈现变体，选型时先定任务模型，再定呈现密度。

需要比较多稿时看 [九份 HTML 交互稿](references/prototypes/index.html)；预览命令与文件说明见 [原型 README](references/prototypes/README.md)。每稿页眉都标注来源库（复刻稿的参照来源；页内 React/Vue 页签才是真库渲染），对应代码见 [React 按库实现示例](references/library-examples.md) 与 [Vue 按库实现示例](references/library-vue-examples.md)。原型顶部只常驻“当前稿”下拉按钮与总览入口，其余稿收进菜单（操作超过 3–4 个时按收纳规则进“更多”，不摊开也不横滚发现），只用于比较多稿，不进入产品实现。

## 选型硬规则

- 不自己写日历引擎。闰年、月首尾、键盘、时区和本地化会一起出错。
- 默认只评估开源免费方案；商业授权组件只在项目已有或明确需要时说明许可边界，不展开、不演示。
- 项目已有 Ant Design、MUI、Mantine（React）或 Element Plus、Naive UI、Ant Design Vue（Vue）等设计系统时，优先用它的日期组件，不引入第二套视觉语言。
- 输入框是触发器时，尾部只保留一个主 affordance（通常是展开箭头）。清除动作放字段标签行或独立动作区，不要和箭头挤在右侧，也不要只在 hover 时出现。
- 时区与精度写在字段旁或提示里；“本地时间”不是默认共识。
- 范围选择先校验再应用；不要用禁用提交按钮代替错误提示。
- 移动端弹层改底部面板；不要把 600px 的桌面弹层塞进窄屏。
- 预约场景不套通用 picker；库存、已约、已过、冲突是另一套状态。
- 不用专用组件时，部分浏览器（如 Chrome）的原生 date/time 输入只有图标能打开选择器；用 `showPicker()` 让整段输入可点，失败时退回原生行为。
- 方案与原型要标明来源库，并区分真库接入与复刻参照；shadcn/ui 是组合配方（`Popover + Calendar`）不是单个组件，复刻时不要冒充真库；Vue 侧 shadcn-vue 的 Date Picker 同理是 Popover + Calendar 组合（底座 Reka UI）。

## 按需入口

| 需要什么 | 读哪里 |
|---|---|
| 三种模式的交互、状态矩阵、键盘、移动端、清除动作细节 | [交互模式与状态](references/patterns.md) |
| React 组件对比、许可、版本、时区与选型路径 | [React 组件与许可](references/library-options.md) |
| Vue 3 组件对比、许可、值类型与选型路径 | [Vue 组件与许可](references/library-vue-options.md) |
| 每个库的最小代码与草稿对应关系 | [React 按库实现示例](references/library-examples.md) / [Vue 按库实现示例](references/library-vue-examples.md) |
| 六个 React 库的真实组件嵌入工程（真依赖，九稿页内切换） | [React 真实库嵌入工程](references/prototypes/real-demo/README.md) |
| 六个 Vue 3 库的真实组件嵌入工程（真依赖，九稿页内切换） | [Vue 真实库嵌入工程](references/prototypes/real-demo-vue/README.md) |
| 可直接打开的九份交互稿（每稿标注来源库，页内可切 React/Vue 真实组件） | [原型总览](references/prototypes/index.html) |

## 自检

- [ ] 已分清单值、范围、预约，没有拿通用 picker 做库存。
- [ ] 有值时的清除动作可见、可点，位置不与展开箭头冲突。
- [ ] 键盘能选日、改时间、关闭并回到触发按钮。
- [ ] 时区、精度、范围边界写清，并和后端口径一致。
- [ ] 空、错误、禁用、加载、成功、冲突状态都有。
- [ ] 需要秒时确认目标浏览器真的提供秒输入，移动端降级有替代方案。
- [ ] 窄屏是底部面板或原生控件，页面不溢出，输入值和按钮文字也不被裁切；长日期范围可换紧凑格式。
- [ ] 原型页和真实组件自身的交互态已做视觉验收：悬停/聚焦文字与背景对比度达标，选中日期背景与数字同心；不能只查横向溢出和控制台。
- [ ] 不用专用组件时，原生输入的清除、校验和时区仍由外壳处理，没有假设浏览器会执行业务规则。
- [ ] 选用的库与框架版本（React/Vue 3）、许可匹配，优先 MIT/Apache 等开源免费组件；MUI 范围组件、PrimeReact、PrimeVue 等付费项只确认许可边界，不在默认方案里展开；HeroUI 许可版本、shadcn/ui 组合的时间部分已核对；Vue 侧已核对值类型口径（Naive UI 时间戳、VCalendar 必须装 `@3`、Element Plus 无 quarter）。
- [ ] 每个采用的方案都标注了来源库，并区分真库接入与复刻参照。
