import { useState } from 'react';
import { MantineProvider } from '@mantine/core';
import { DatesProvider, DateTimePicker, TimeInput } from '@mantine/dates';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import 'dayjs/locale/zh-cn';

const THEME = {
  primaryColor: 'brand',
  primaryShade: 8,
  defaultRadius: 7,
  fontFamily: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  colors: {
    brand: [
      '#f1f8f5',
      '#dcefe7',
      '#b8dfcf',
      '#8fcbb6',
      '#67b79d',
      '#4a9e84',
      '#35866e',
      '#276e5a',
      '#1f6b57',
      '#185746'
    ]
  }
};

function fmtDate(value) {
  if (!value) return 'null';
  if (Array.isArray(value)) return value.map((v) => (v ? v.toISOString() : 'null')).join(' → ');
  return value instanceof Date ? value.toISOString() : String(value);
}

function rangeDaysAgo(days) {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 0);
  return [start, end];
}

function monthRange() {
  const now = new Date();
  return [
    new Date(now.getFullYear(), now.getMonth(), 1),
    new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
  ];
}

function initialA() {
  const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
  date.setSeconds(0, 0);
  return date;
}

export default function MantineDemo({ scene = 'all', embedded = false, context = false }) {
  const [range, setRange] = useState(() => (scene === 'f' ? rangeDaysAgo(7) : rangeDaysAgo(30)));
  const [single, setSingle] = useState(initialA);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const show = (s) => scene === 'all' || scene === s;
  const showRange = show('b') || show('f');

  const lines = [];
  if (showRange) lines.push(`range: ${fmtDate(range)}`);
  if (show('a')) lines.push(`single(withSeconds): ${fmtDate(single)}`);
  if (show('h')) lines.push(`time: ${startTime || 'null'} → ${endTime || 'null'}`);

  return (
    <MantineProvider theme={THEME}>
      <DatesProvider settings={{ locale: 'zh-cn', firstDayOfWeek: 1 }}>
        <section className={embedded ? 'card embed-card' : 'card'} aria-label="Mantine 真实组件">
          {!embedded && <h2>Mantine Dates — 对应 B / F / H / A</h2>}
          {!embedded && (
            <p className="note">
              全部为 Mantine 真实组件。预设按钮组用库自带的 presets；Mantine 值不携带时区，时区口径留在业务层。
            </p>
          )}

          <div className={context ? 'embed-row' : 'row'}>
            {showRange && (
              <DateTimePicker
                type="range"
                numberOfColumns={scene === 'b' ? 2 : 1}
                valueFormat="YYYY-MM-DD HH:mm"
                placeholder="选择时间范围"
                presets={[
                  { label: '最近 7 天', value: rangeDaysAgo(7) },
                  { label: '最近 30 天', value: rangeDaysAgo(30) },
                  { label: '本月', value: monthRange() }
                ]}
                value={range}
                onChange={(v) => setRange(v && v[0] && v[1] ? v : [null, null])}
              />
            )}
            {show('a') && (
              <DateTimePicker
                valueFormat="YYYY-MM-DD HH:mm"
                placeholder="选择日期和时间"
                value={single}
                onChange={setSingle}
              />
            )}
            {show('h') && (
              <>
                <TimeInput
                  label="开始时间"
                  value={startTime}
                  onChange={(e) => setStartTime(e.currentTarget.value)}
                />
                <TimeInput
                  label="结束时间"
                  value={endTime}
                  onChange={(e) => setEndTime(e.currentTarget.value)}
                />
              </>
            )}
          </div>

          {!context && lines.length > 0 && <pre className="output">{lines.join('\n')}</pre>}
        </section>
      </DatesProvider>
    </MantineProvider>
  );
}
