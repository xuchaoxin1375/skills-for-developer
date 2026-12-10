# React 真实库嵌入工程（real-demo）

九稿各页「React 真实组件」页签的真实依赖来源：同一交互在六个 React 库里的真实组件、值类型与坑。这里**不再提供独立对照页**；入口在每份草稿页内，同一张卡里切换复刻稿、React 真实组件与 Vue 真实组件。Vue 3 侧见 [`../real-demo-vue/README.md`](../real-demo-vue/README.md)。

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

打开终端打印的 `http://127.0.0.1:<port>/embed.html?lib=antd&scene=a`，或在草稿页 URL 追加 `?realDemoBase=http://127.0.0.1:<port>/` 让页面直接指向 Vite 服务。页面加载器会给 iframe 发 `dtp-real-demo-size`，按内容与弹层底边自动调整高度。

## 嵌入参数

- `lib`：`antd` / `mui` / `mantine` / `daypicker` / `datepicker` / `aria`
- `scene`：`a` / `b` / `c` / `e` / `f` / `g` / `h` / `i`

九稿页把场景和库列表写在对应 `.demo` 的 `data-real-scene` / `data-real-libs` 上；原生稿 D 用 `data-real-native="1"`，不加载 iframe。

## 页签与草稿的对应

| 页签 | 真实来源 | 对应草稿 | 里面的真实组件 |
|---|---|---|---|
| Ant Design | `antd` 6.7.3（MIT） | A B F H I E | `DatePicker showTime`（分钟；时间格式可带秒）、`RangePicker presets`、`TimePicker.RangePicker`、`picker="quarter"`、`Calendar` |
| MUI X | `@mui/x-date-pickers` 9.19.0（MIT；范围组件为商业授权，不展开） | A G H E I | `DateTimePicker`（分钟；秒 views 可选）、`MobileDateTimePicker`、`TimePicker`、`DateCalendar`、`DatePicker views` |
| Mantine | `@mantine/dates` 9.9.0（MIT，需 React 19.2+，本机 React 19.3） | B F H A | `DateTimePicker type="range"`（库内 `presets`）、`TimeInput`；`withSeconds` 可按需开启 |
| DayPicker / shadcn/ui 组合 | `react-day-picker` 10.0.2（MIT）+ `@radix-ui/react-popover` + `date-fns` | A B F C E | shadcn/ui 官方 Date Picker 同款组合（Popover + Button + Calendar，官方版多一层 Tailwind 类名）；`mode="range"` 双月/单月；`disabled` modifiers；内嵌单选 |
| react-datepicker | `react-datepicker` 9.1.0（MIT） | A B | `showTimeSelect`、`selectsRange` |
| React Aria | `react-aria-components` 1.23.0（Apache-2.0） | A C H | `DatePicker` 组合（DateInput/DateSegment/Popover/Dialog/Calendar）、`TimeField`；值是 `@internationalized/date` 对象 |

## 没有放进来的库及原因

- **HeroUI v3**：基于 React Aria Components + Tailwind v4 体系，单独再搭一套样式基建成本高；Aria 页签就是它的底座，代码示例见 [`../../library-examples.md`](../../library-examples.md)。
- **shadcn/ui 本体**：它不是 npm 组件包，是通过 CLI 生成到仓库的组合代码。本工程按官方配方装同款依赖（Radix Popover + react-day-picker）复现其结构；真实项目里用 `npx shadcn@latest add calendar popover button` 生成官方代码。
- **Ant Design Mobile**：G 稿用它作移动端参照，但本工程只装桌面 antd；G 页签用 MUI X Mobile 演示，AntD Mobile 的接入路径见 `library-examples.md`。
- **Fluent UI / Carbon / RSuite**：只在对应生态内有意义；PrimeReact 11 起为 PrimeUI 许可，需商业评估。选型结论见 [`../../library-options.md`](../../library-options.md)，不在此重复引入整套体系。
- **原生输入（D 稿）**：无依赖，草稿本身就是真实实现，页内「React 真实组件 / Vue 真实组件」页签直接展示原生控件说明。
- **FullCalendar**：完整排期视图，不在表单控件对照范围。

## 边界

- 这是参照工程，不是生产模板：六个库同包只为对照，正式项目只选一个库，不要把这种拼装带进真实项目（样式与主题会互相污染）。
- 版本是 `package-lock.json` 锁定的快照（2026-12-10 安装核对）；升级前按 [`../../library-options.md`](../../library-options.md) 的复核命令重新核对许可与 React peer。
- 组件 API 以各库官方文档为准；某个库没有的形态（例如 DayPicker 没有时间列）在场景里已注明，不要在真实项目里硬凑。
- 嵌入页保留各库默认主题，不做统一换肤；对照的是组件行为与值，不是最终视觉。
