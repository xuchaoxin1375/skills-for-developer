# 按库实现示例（日期时间选择器）

这份文档给每个 React 库一份最小可改造代码，对照 [原型总览](prototypes/index.html) 的九稿。每稿页眉的“实现来源”标记与此对应：主参照是交互最接近的库，备选是同类替代。能跑的真实版本在 [React 真实库嵌入工程](prototypes/real-demo/README.md)（真依赖，九稿每页内切「React 真实组件」直接对照），先在那里试再抄片段。Vue 3 侧见 [Vue 按库实现示例](library-vue-examples.md)。

注意边界：

- HTML 草稿的复刻部分是参照稿，不是这些库的真实渲染（真实渲染在九稿页内真实组件页签）；真正接入项目时以各库官方文档为准。
- 版本与许可是 2026-12-10 的核对快照；复核命令见 [React 组件与许可](library-options.md)。
- 时间部分是多数库的短板：只有日期没有时间的库（DayPicker、shadcn/ui、Fluent、Carbon），日期时间场景要在日历旁自己拼时/分输入。

## 草稿与库的对应

| 草稿 | 形态 | 主参照库 | 常见备选 |
|---|---|---|---|
| A | 单日期时间表单 | Ant Design `DatePicker showTime` | MUI X、shadcn/ui 组合、HeroUI、react-datepicker |
| B | 范围筛选（双月） | Ant Design `RangePicker presets` | Mantine range、HeroUI DateRangePicker、shadcn/ui range |
| C | 预约时段 | DayPicker `Calendar` + modifiers | shadcn/ui Calendar、React Aria Calendar |
| D | 原生输入兜底 | 浏览器原生 `input` | 无（零依赖） |
| E | 内嵌日历 | `@daypicker/react` `DayPicker` | MUI X `DateCalendar`、Ant Design `Calendar`、shadcn/ui |
| F | 紧凑筛选 | Ant Design `RangePicker presets` | Mantine range、shadcn/ui Date Picker |
| G | 滚轮轮盘 | MUI X `MobileDateTimePicker` | Ant Design Mobile 滚轮 |
| H | 仅时间 | Ant Design `TimePicker` | MUI X `TimePicker`、Mantine `TimeInput`、HeroUI `TimeField` |
| I | 月季年粒度 | Ant Design `picker=month/quarter/year` | MUI X `views` |

## Ant Design（antd）

A/B/F/H/I 都能直接用 antd，适合已用 antd 的中后台。MIT，React 18+。

```tsx
import { DatePicker, TimePicker } from 'antd';
import dayjs from 'dayjs';

// A：单日期时间，需要秒时 format 与 showTime 同步带秒
<DatePicker
  showTime={{ format: 'HH:mm:ss' }}
  format="YYYY-MM-DD HH:mm:ss"
  placeholder="选择日期和时间"
/>

// B/F：范围 + 预设
<DatePicker.RangePicker
  showTime={{ format: 'HH:mm' }}
  presets={[
    { label: '最近 7 天', value: [dayjs().subtract(6, 'day'), dayjs()] },
    { label: '最近 30 天', value: [dayjs().subtract(29, 'day'), dayjs()] },
  ]}
/>

// B/F 到秒（日志筛选）：showTime 与 format 同步带秒，只改其一会出现面板无秒列或值被截断
<DatePicker.RangePicker
  showTime={{ format: 'HH:mm:ss' }}
  format="YYYY-MM-DD HH:mm:ss"
/>

// H：仅时间 / 时间范围
<TimePicker.RangePicker format="HH:mm" />
<TimePicker format="HH:mm" minuteStep={30} />

// I：粒度选择（week / month / quarter / year）
<DatePicker picker="quarter" />
```

## MUI X Date Pickers

A/E/G/H/I 可用。单值日期时间是 MIT；范围组件在 Pro 包（商业授权），本示例不展开。

```tsx
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { MobileDateTimePicker } from '@mui/x-date-pickers/MobileDateTimePicker';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';

// G：移动端日期时间（小屏渲染为对话框/滚轮式交互）
<LocalizationProvider dateAdapter={AdapterDayjs}>
  <MobileDateTimePicker label="到访时间" />
</LocalizationProvider>

// A：桌面单日期时间；秒级用 views + timeSteps
<DateTimePicker views={['year', 'month', 'day', 'hours', 'minutes', 'seconds']} />

// E：内嵌日历
<DateCalendar />

// I：粒度（年/月两级视图）
<DatePicker views={['year', 'month']} />
```

## Mantine Dates

B/F/H 可用，功能全但样式体系整套跟随。v9 需要 React 19.2+，React 18 项目用 v8。值不携带时区，时区口径要自己写进业务层。

```tsx
import '@mantine/dates/styles.css';
import { DateTimePicker, TimeInput } from '@mantine/dates';

// B/F：范围（库内 presets，不需要另拼按钮组）
const presets = [
  { label: '最近 7 天', value: [subDays(new Date(), 6), new Date()] },
  { label: '最近 30 天', value: [subDays(new Date(), 29), new Date()] },
];

<DateTimePicker type="range" presets={presets} placeholder="选择时间范围" />
// A：带秒（默认分钟，按需开启）
<DateTimePicker withSeconds placeholder="选择日期时间" />
// B/F 到秒：range 时 withSeconds 对起止共用，valueFormat 定显示口径
<DateTimePicker type="range" withSeconds valueFormat="YYYY-MM-DD HH:mm:ss" placeholder="选择时间范围" />
// H：
<TimeInput label="开始时间" />
```

## react-datepicker

A/B 可用，不引入整套设计系统时的轻量选择。MIT。默认可访问性偏弱，键盘、标签、焦点样式要补测；`timeFormat` 只改显示，逐秒可选要实测。

```tsx
import { useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

const [value, setValue] = useState<Date | null>(new Date());
const [range, setRange] = useState<[Date | null, Date | null]>([null, null]);

// A：
<DatePicker
  selected={value}
  onChange={setValue}
  showTimeSelect
  timeFormat="HH:mm"
  dateFormat="yyyy-MM-dd HH:mm"
/>

// B：
<DatePicker
  selected={range[0]}
  onChange={(dates) => setRange(dates)}
  selectsRange
  startDate={range[0]}
  endDate={range[1]}
/>
```

## DayPicker（`@daypicker/react`）

C/E 的日历内核：只管日历，不管输入框和时间。MIT。项目已有设计系统、只要可靠日历时选它；弹层、时间列、校验自己组合。

```tsx
import { useState } from 'react';
import { DayPicker } from '@daypicker/react';
import '@daypicker/react/style.css';
import type { DateRange } from '@daypicker/react';

// E：内嵌单选
const [selected, setSelected] = useState<Date | undefined>(new Date());
<DayPicker mode="single" selected={selected} onSelect={setSelected} />

// B/C 思路：范围、以及用 modifiers 标记已约/禁用日期（时段网格自己写）
const [range, setRange] = useState<DateRange | undefined>();
<DayPicker
  mode="range"
  selected={range}
  onSelect={setRange}
  disabled={{ dayOfWeek: [0] }}
/>
```

## shadcn/ui（组合配方）

shadcn/ui 没有一个 `DatePicker` 组件包：官方做法是 `Popover + Calendar + Button` 组合，Calendar 基于 react-day-picker，代码通过 CLI 拷进你的仓库（MIT，归你维护）。Radix 版用 `asChild`，Base UI 版用 `render`，不要混抄。

```bash
npx shadcn@latest add calendar popover button
npm install date-fns lucide-react
```

```tsx
"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function DatePickerDemo() {
  const [date, setDate] = React.useState<Date>();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          data-empty={!date}
          className={cn(
            "w-[280px] justify-start text-left font-normal",
            !date && "text-muted-foreground"
          )}
        >
          <CalendarIcon />
          {date ? format(date, "PPP") : <span>Pick a date</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar mode="single" selected={date} onSelect={setDate} />
      </PopoverContent>
    </Popover>
  );
}
```

要点：

- 范围：`<Calendar mode="range" numberOfMonths={2} />`，再在触发器上拼起止文案；官方 Date Picker 页也有 range + presets 示例。
- 日期时间：官方组合只有日期。需要时分/秒时，在 Popover 里自己加时间输入并与 `onSelect` 的日期合并，不要指望 Calendar 自带时间列。
- 更新与维护在你手里：CLI 重新生成前先看自己改过什么。

## HeroUI v3

基于 React Aria Components 的现成设计系统（`@heroui/react`，Apache-2.0，v3 需要 React 19）。A/B/H 可用，优势是分段输入和国际化开箱即用，代价是整套样式体系跟随。

```tsx
"use client";

import { Calendar, DateField, DatePicker, Label } from "@heroui/react";

export function Basic() {
  return (
    <DatePicker className="w-72" name="date">
      <Label>Date</Label>
      <DateField.Group fullWidth>
        <DateField.Input>
          {(segment) => <DateField.Segment segment={segment} />}
        </DateField.Input>
        <DateField.Suffix>
          <DatePicker.Trigger>
            <DatePicker.TriggerIndicator />
          </DatePicker.Trigger>
        </DateField.Suffix>
      </DateField.Group>
      <DatePicker.Popover>
        <Calendar aria-label="Event date">
          {/* Header 与 Grid 组装照官方文档补齐 */}
        </Calendar>
      </DatePicker.Popover>
    </DatePicker>
  );
}
```

需要日期时间/秒时用 `granularity` 等属性控制（见官方文档 format options）；范围用同库的 `DateRangePicker`，仅时间用 `TimeField`。范围到秒时给 `DateRangePicker` 加 `granularity="second"`，起止两个分段输入都带秒段，值用 `CalendarDateTime`/`ZonedDateTime`；粒度不匹配的值会被截断到粒度边界，日志筛选的预设值要按秒造。

## React Aria Components

A/B/C/E/H 的无障碍底座：能力最完整，样式、弹层、时间列都要自己接（是组合件，不是成套皮肤）。

```tsx
import {
  Button,
  Calendar,
  DateInput,
  DatePicker,
  DateRangePicker,
  DateSegment,
  Dialog,
  Group,
  Label,
  Popover,
} from "react-aria-components";

// A 的骨架（Calendar 网格组装略，照官方 Calendar 示例补齐）
<DatePicker>
  <Label>发布时间</Label>
  <Group>
    <DateInput>
      {(segment) => <DateSegment segment={segment} />}
    </DateInput>
    <Button>打开</Button>
  </Group>
  <Popover>
    <Dialog>{/* Calendar 放在这里，选中后关闭并回焦 */}</Dialog>
  </Popover>
</DatePicker>
```

## Fluent UI（适配层）

只在 Fluent 生态内考虑：`@fluentui/react-datepicker-compat`（MIT，0.6.x）是 v8 API 的 compat 层，只有日期、没有时间部分，不是最终 v9 组件。其余项目不单独引入。

## Carbon

`@carbon/react`（Apache-2.0）内的 `DatePicker` 是单日/范围，内部用 flatpickr 渲染，但应通过 Carbon 的官方 API 配置面（`datePickerType`、`minDate` 等）使用；时间为独立的 `TimePicker` 组件，没有日期时间一体选择器。引入成本是整套 Carbon Sass 样式，只适合已用 Carbon 的项目。

## 原生输入（D 稿）

零依赖兜底。拆分输入 + `showPicker()` 让整段可点；分钟/秒用 `step`，且移动端可能只到分钟。

```html
<input type="date" id="d" min="2026-12-10">
<input type="time" id="t" step="60">
<script>
  // 点击整段输入打开对应选择器，失败退回原生聚焦
  field.addEventListener('click', () => {
    try { input.showPicker(); } catch { input.focus(); }
  });
</script>
```

## 其他流行库（附注）

按生态顺带核对，不单独展开：

- **RSuite** `rsuite` 的 `DatePicker`：完整度不错，带 `ranges` 快捷区间、`format`、窄屏 Drawer；中文生态项目可考虑。MIT。
- **PrimeReact**：11 起为 PrimeUI 许可，需商业评估；不在默认方案里展开。
- **Chakra UI v3**：已有 Chakra 的项目可顺带核对官方日期组件现状，不要为单个日期控件引入整套体系。
- **Zag.js**（`@zag-js/date-picker`，MIT）：headless 状态机，交互逻辑完整、UI 全自己画，适合要完全自定义外观时与 React Aria 二选一评估。
- **react-calendar**：只做日历网格（MIT），页面里常驻型场景可配，但没有输入框与时间部分。
- **FullCalendar**：完整排期/资源视图（C 稿的升级形态），不要拿它当表单字段。

## 复核

```bash
npm view @heroui/react version license peerDependencies.react
npm view @fluentui/react-datepicker-compat version license
npm view @carbon/react version license
npm view rsuite version license
npm view react-day-picker version license
```

shadcn/ui 没有 npm 包（CLI 代码生成），复核对象是生成的 `components/ui/calendar.tsx` 所依赖的 `react-day-picker` 与 `date-fns`。
