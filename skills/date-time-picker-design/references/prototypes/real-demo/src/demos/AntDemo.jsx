import { useState } from 'react';
import { Calendar, ConfigProvider, DatePicker, TimePicker } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import quarterOfYear from 'dayjs/plugin/quarterOfYear';

dayjs.extend(quarterOfYear);

const THEME = {
  token: {
    colorPrimary: '#1f6b57',
    borderRadius: 7,
    fontFamily: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
  }
};

const initialA = () => dayjs().add(2, 'hour').startOf('minute');
const initialRange = () => [dayjs().subtract(29, 'day').startOf('day'), dayjs().endOf('day')];
const initialTimeRange = () => [dayjs().hour(9).minute(0).second(0), dayjs().hour(18).minute(0).second(0)];

function fmt(value) {
  if (!value) return 'null';
  if (Array.isArray(value)) return value.map((v) => (v ? v.format('YYYY-MM-DD HH:mm:ss') : 'null')).join(' → ');
  return typeof value.format === 'function' ? value.format('YYYY-MM-DD HH:mm:ss') : String(value);
}

export default function AntDemo({ scene = 'all', embedded = false, context = false }) {
  const [single, setSingle] = useState(initialA);
  const [range, setRange] = useState(initialRange);
  const [timeRange, setTimeRange] = useState(initialTimeRange);
  const [quarter, setQuarter] = useState(() => dayjs().startOf('quarter'));
  const [calendarDate, setCalendarDate] = useState(() => dayjs());
  const show = (s) => scene === 'all' || scene === s;

  const singlePicker = (
    <DatePicker
      size="large"
      value={single}
      showTime={{ format: 'HH:mm' }}
      format="YYYY-MM-DD HH:mm"
      placeholder="选择日期和时间"
      onChange={(v) => setSingle(v)}
    />
  );

  const rangePicker = (
    <DatePicker.RangePicker
      size="large"
      value={range}
      showTime={{ format: 'HH:mm' }}
      format="MM/DD HH:mm"
      placeholder={['开始日期', '结束日期']}
      presets={[
        { label: '最近 7 天', value: [dayjs().subtract(6, 'day').startOf('day'), dayjs().endOf('day')] },
        { label: '最近 30 天', value: [dayjs().subtract(29, 'day').startOf('day'), dayjs().endOf('day')] },
        { label: '本月', value: [dayjs().startOf('month'), dayjs().endOf('month')] }
      ]}
      onChange={(v) => setRange(v)}
    />
  );

  const timePicker = (
    <TimePicker.RangePicker
      size="large"
      value={timeRange}
      format="HH:mm"
      minuteStep={30}
      placeholder={['开始时间', '结束时间']}
      onChange={(v) => setTimeRange(v)}
    />
  );

  const quarterPicker = (
    <DatePicker
      size="large"
      picker="quarter"
      value={quarter}
      format="YYYY-[Q]Q"
      placeholder="选择季度"
      onChange={(v) => setQuarter(v)}
    />
  );

  const calendar = (
    <Calendar
      fullscreen={false}
      value={calendarDate || undefined}
      onSelect={(v) => setCalendarDate(v)}
    />
  );

  const lines = [];
  if (show('a')) lines.push(`single: ${fmt(single)}`);
  if (show('b') || show('f')) lines.push(`range: ${fmt(range)}`);
  if (show('h')) lines.push(`timeRange: ${timeRange ? timeRange.map((v) => (v ? v.format('HH:mm') : 'null')).join(' → ') : 'null'}`);
  if (show('i')) lines.push(`quarter: ${quarter ? quarter.format('YYYY-[Q]Q') : 'null'}${quarter ? ` (${quarter.startOf('quarter').format('YYYY-MM-DD')} 至 ${quarter.endOf('quarter').format('YYYY-MM-DD')})` : ''}`);
  if (show('e')) lines.push(`calendar: ${fmt(calendarDate)}`);

  const body = (
    <section className={embedded ? 'card embed-card' : 'card'} aria-label="Ant Design 真实组件">
      {!embedded && <h2>Ant Design（antd）— 对应 A / B / F / H / I / E</h2>}
      {!embedded && (
        <p className="note">
          全部为 antd 真实组件：A 单日期时间、B/F 范围预设、H 时间范围、I 季度粒度、E 内嵌 Calendar。
          已用 antd 的项目直接用这些，不要再拼第二套。
        </p>
      )}

      {show('a') && (context ? singlePicker : (
        <div className="row">
          <label className="field">A · 单日期时间（可带秒）{singlePicker}</label>
        </div>
      ))}

      {(show('b') || show('f')) && (context ? rangePicker : (
        <div className="row">
          <label className="field">{scene === 'f' ? 'F · 范围 + 预设（紧凑外壳自拼）' : 'B · 范围 + 预设'}{rangePicker}</label>
        </div>
      ))}

      {(show('h') || show('i')) && (
        <div className={context ? 'embed-row' : 'row'}>
          {show('h') && (context ? timePicker : <label className="field">H · 时间范围（30 分钟步进）{timePicker}</label>)}
          {show('i') && (context ? quarterPicker : <label className="field">I · 季度粒度{quarterPicker}</label>)}
        </div>
      )}

      {show('e') && (context ? calendar : (
        <div className="row">
          <div>
            <p className="field" style={{ marginBottom: 8 }}>E · 内嵌 Calendar（fullscreen=false）</p>
            {calendar}
          </div>
        </div>
      ))}

      {!context && lines.length > 0 && <pre className="output">{lines.join('\n')}</pre>}
    </section>
  );

  return <ConfigProvider theme={THEME} locale={zhCN}>{body}</ConfigProvider>;
}
