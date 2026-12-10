import { useState } from 'react';
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  I18nProvider,
  Label,
  Popover,
  TimeField
} from 'react-aria-components';
import { CalendarDateTime, Time, today, getLocalTimeZone } from '@internationalized/date';

function Chevron({ direction }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={direction === 'previous' ? { transform: 'rotate(90deg)' } : { transform: 'rotate(-90deg)' }}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function nowPlusTwoHours() {
  const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
  return new CalendarDateTime(date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes());
}

export default function AriaDemo({ scene = 'all', embedded = false, context = false }) {
  const [dateValue, setDateValue] = useState(() => (scene === 'c' ? today(getLocalTimeZone()) : nowPlusTwoHours()));
  const [timeValue, setTimeValue] = useState(() => new Time(9, 0));
  const [endTimeValue, setEndTimeValue] = useState(() => new Time(18, 0));
  const show = (s) => scene === 'all' || scene === s;
  const showDate = show('a');
  const showTime = show('h');
  const dateLabel = '发布时间';
  const hideVisibleLabel = context;

  const lines = [];
  if (showDate || show('c')) lines.push(`picker: ${dateValue ? String(dateValue) : 'null'}`);
  if (showTime) lines.push(`timeField: ${timeValue ? String(timeValue) : 'null'}`);
  if (show('h')) lines.push(`endTimeField: ${endTimeValue ? String(endTimeValue) : 'null'}`);

  return (
    <I18nProvider locale="zh-CN">
      <section className={embedded ? 'card embed-card' : 'card'} aria-label="React Aria 组件">
        {!embedded && <h2>React Aria Components — 对应 A / C / H（自建设计系统的底座）</h2>}
        {!embedded && (
          <p className="note">
            无障碍与国际化最完整的一套：DatePicker 的输入、弹层、日历网格都要按组合件自己拼
            （下面是官方组装方式的最小版）。值是 @internationalized/date 的对象，不是 JS Date。
            想要现成皮肤可用其上的 HeroUI（见 library-examples），那是另一套依赖，本页不重复引入。
          </p>
        )}

        <div className={context ? 'embed-row' : 'row'}>
          {showDate && (
            <div className="aria-field">
              <DatePicker value={dateValue} onChange={setDateValue} granularity={scene === 'c' ? 'day' : 'minute'}>
                <Label className={hideVisibleLabel ? 'aria-visually-hidden' : undefined}>{dateLabel}</Label>
                <Group className="aria-group">
                  <DateInput className="aria-input">
                    {(segment) => <DateSegment segment={segment} className="aria-segment" />}
                  </DateInput>
                  <Button className="btn-outline">打开</Button>
                </Group>
                <Popover className={({ isExiting }) => 'aria-popover' + (isExiting ? ' is-exiting' : '')}>
                  <Dialog aria-label="选择日期时间" className="aria-dialog">
                    <Calendar>
                      <div className="aria-cal-header">
                        <Button slot="previous" aria-label="上个月"><Chevron direction="previous" /></Button>
                        <Heading />
                        <Button slot="next" aria-label="下个月"><Chevron direction="next" /></Button>
                      </div>
                      <CalendarGrid>
                        {(date) => <CalendarCell date={date} className="aria-cell" />}
                      </CalendarGrid>
                    </Calendar>
                  </Dialog>
                </Popover>
              </DatePicker>
            </div>
          )}

          {show('c') && (
            <div className="aria-field aria-inline-calendar">
              <Calendar aria-label="预约日期" value={dateValue} onChange={setDateValue}>
                <div className="aria-cal-header">
                  <Button slot="previous" aria-label="上个月"><Chevron direction="previous" /></Button>
                  <Heading />
                  <Button slot="next" aria-label="下个月"><Chevron direction="next" /></Button>
                </div>
                <CalendarGrid>
                  {(date) => <CalendarCell date={date} className="aria-cell" />}
                </CalendarGrid>
              </Calendar>
            </div>
          )}

          {showTime && (
            <div className="aria-field">
              <TimeField value={timeValue} onChange={setTimeValue} granularity="minute">
                <Label>开始时间</Label>
                <DateInput className="aria-input">
                  {(segment) => <DateSegment segment={segment} className="aria-segment" />}
                </DateInput>
              </TimeField>
            </div>
          )}

          {show('h') && (
            <div className="aria-field">
              <TimeField value={endTimeValue} onChange={setEndTimeValue} granularity="minute">
                <Label>结束时间</Label>
                <DateInput className="aria-input">
                  {(segment) => <DateSegment segment={segment} className="aria-segment" />}
                </DateInput>
              </TimeField>
            </div>
          )}
        </div>

        {!context && lines.length > 0 && <pre className="output">{lines.join('\n')}</pre>}
      </section>
    </I18nProvider>
  );
}
