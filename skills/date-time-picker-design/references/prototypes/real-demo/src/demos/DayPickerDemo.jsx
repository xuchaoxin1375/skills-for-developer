import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { format, subDays } from 'date-fns';
import { zhCN } from 'react-day-picker/locale/zh-CN';
import { CalendarDays } from 'lucide-react';

const pickerProps = { locale: zhCN, weekStartsOn: 1 };

function dayLabel(date) {
  return format(date, 'yyyy年M月d日', { locale: zhCN });
}

/**
 * shadcn/ui 官方 Date Picker 的同款组合结构：
 * Popover（Radix）+ Button 触发器 + Calendar（react-day-picker）。
 * 官方生成代码在此基础上给 Button/Calendar 加 Tailwind 类名，
 * 这里用普通 CSS 类，逻辑与依赖完全一致（react-day-picker + date-fns + Radix Popover）。
 */
function SinglePicker({ context = false }) {
  const [date, setDate] = useState(() => new Date());
  const [open, setOpen] = useState(false);
  return (
    <div className="embed-picker">
      {!context && <p className="field" style={{ marginBottom: 8 }}>A · 单日（Popover + Calendar，选完自动关）</p>}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button type="button" className="btn-outline">
            <CalendarDays size={16} aria-hidden="true" />
            {date ? <span>{dayLabel(date)}</span> : <span>{context ? '选择日期' : 'Pick a date'}</span>}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="popover-content scene" align="start" sideOffset={6}>
            <DayPicker
              {...pickerProps}
              mode="single"
              selected={date}
              onSelect={(v) => {
                setDate(v);
                if (v) setOpen(false);
              }}
              autoFocus
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {!context && (
        <p style={{ marginTop: 8, fontSize: 12.5, color: '#5f6b65' }}>
          当前值：{date ? format(date, 'yyyy-MM-dd') : '空'}
        </p>
      )}
    </div>
  );
}

function RangePicker({ context = false, months = 2 }) {
  const [range, setRange] = useState(() => {
    const end = new Date();
    const start = subDays(end, months === 1 ? 6 : 29);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 0);
    return { from: start, to: end };
  });
  const labelText =
    range?.from && range?.to
      ? `${dayLabel(range.from)} – ${dayLabel(range.to)}`
      : range?.from
        ? `${dayLabel(range.from)} – 选择结束日期`
        : (context ? '选择日期范围' : 'Pick a range');
  return (
    <div className="embed-picker">
      {!context && <p className="field" style={{ marginBottom: 8 }}>{months === 1 ? 'F · 范围单月（紧凑外壳自拼）' : 'B · 范围双月（mode="range"）'}</p>}
      <Popover.Root>
        <Popover.Trigger asChild>
          <button type="button" className="btn-outline">
            <CalendarDays size={16} aria-hidden="true" />
            {labelText}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="popover-content scene" align="start" sideOffset={6}>
            <DayPicker
              {...pickerProps}
              mode="range"
              numberOfMonths={months}
              selected={range}
              onSelect={setRange}
              autoFocus
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {!context && (
        <p style={{ marginTop: 8, fontSize: 12.5, color: '#5f6b65' }}>
          当前值：{range?.from ? format(range.from, 'yyyy-MM-dd') : '空'} → {range?.to ? format(range.to, 'yyyy-MM-dd') : '空'}
        </p>
      )}
    </div>
  );
}

function InlinePicker({ context = false, label, disabled }) {
  const [value, setValue] = useState(() => new Date());
  return (
    <div className="embed-picker">
      {!context && <p className="field" style={{ marginBottom: 8 }}>{label}</p>}
      <DayPicker
        {...pickerProps}
        mode="single"
        selected={value}
        onSelect={setValue}
        disabled={disabled}
      />
      {!context && (
        <p style={{ fontSize: 12.5, color: '#5f6b65' }}>选中：{value ? format(value, 'yyyy-MM-dd') : '空'}</p>
      )}
    </div>
  );
}

export default function DayPickerDemo({ scene = 'all', embedded = false, context = false }) {
  const show = (s) => scene === 'all' || scene === s;

  return (
    <section className={embedded ? 'card embed-card' : 'card'} aria-label="react-day-picker 与 shadcn 组合真实组件">
      {!embedded && <h2>react-day-picker + shadcn/ui 组合配方 — 对应 A / B / F / C / E</h2>}
      {!embedded && (
        <p className="note">
          前两个是 shadcn/ui 官方 Date Picker 的同款组合（Radix Popover + react-day-picker，官方版多一层 Tailwind
          类名）；后两个是 DayPicker 本体。注意：组合里只有日期，没有时间——日期时间场景要在 Popover 里自己拼时分输入。
        </p>
      )}

      {show('a') && (
        <div className={context ? 'embed-row' : 'row'}>
          <SinglePicker context={context} />
        </div>
      )}

      {(show('b') || show('f')) && (
        <div className={context ? 'embed-row' : 'row'}>
          <RangePicker context={context} months={scene === 'f' ? 1 : 2} />
        </div>
      )}

      {show('e') && (
        <div className={context ? 'embed-row' : 'row'}>
          <InlinePicker context={context} label="E · 内嵌 DayPicker（单选）" />
        </div>
      )}

      {show('c') && (
        <div className={context ? 'embed-row' : 'row'}>
          <InlinePicker context={context} label="C 思路 · modifiers 禁用周日" disabled={{ dayOfWeek: [0] }} />
        </div>
      )}
    </section>
  );
}
