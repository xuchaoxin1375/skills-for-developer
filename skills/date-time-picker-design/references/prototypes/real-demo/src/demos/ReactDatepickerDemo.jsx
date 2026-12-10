import { useState } from 'react';
import DatePicker from 'react-datepicker';
import { zhCN } from 'date-fns/locale';
import 'react-datepicker/dist/react-datepicker.css';

function iso(date) {
  return date ? date.toISOString() : 'null';
}

function initialSingle() {
  const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
  date.setSeconds(0, 0);
  return date;
}

function initialRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 29);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 0);
  return [start, end];
}

export default function ReactDatepickerDemo({ scene = 'all', embedded = false, context = false }) {
  const [single, setSingle] = useState(initialSingle);
  const [range, setRange] = useState(initialRange);
  const [startDate, endDate] = range;
  const show = (s) => scene === 'all' || scene === s;

  const lines = [];
  if (show('a')) lines.push(`single: ${iso(single)}`);
  if (show('b')) lines.push(`range: ${iso(startDate)} → ${iso(endDate)}`);

  return (
    <section className={embedded ? 'card embed-card' : 'card'} aria-label="react-datepicker 真实组件">
      {!embedded && <h2>react-datepicker — 对应 A / B</h2>}
      {!embedded && (
        <p className="note">
          不引入整套设计系统时的轻量选择：一个输入框搞定时间与范围。默认可访问性偏弱，
          键盘、标签、焦点样式接入前要补测；timeFormat 只改显示，选项步进看 timeIntervals。
        </p>
      )}

      <div className={context ? 'embed-row' : 'row'}>
        {show('a') && (
          <label className={context ? 'embed-field' : 'field'}>
            {!context && 'A · 日期时间'}
            <DatePicker
              locale={zhCN}
              selected={single}
              onChange={setSingle}
              showTimeSelect
              timeFormat="HH:mm"
              timeIntervals={15}
              dateFormat="yyyy-MM-dd HH:mm"
              placeholderText="选择日期和时间"
            />
          </label>
        )}
        {show('b') && (
          <label className={context ? 'embed-field' : 'field'}>
            {!context && 'B · 范围'}
            <DatePicker
              locale={zhCN}
              selected={startDate}
              onChange={(dates) => setRange(dates)}
              selectsRange
              startDate={startDate}
              endDate={endDate}
              dateFormat="yyyy-MM-dd"
              placeholderText="选择起止日期"
            />
          </label>
        )}
      </div>

      {!context && lines.length > 0 && <pre className="output">{lines.join('\n')}</pre>}
    </section>
  );
}
