import { useState } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { MobileDateTimePicker } from '@mui/x-date-pickers/MobileDateTimePicker';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { zhCN } from '@mui/x-date-pickers/locales';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';

const THEME = createTheme({
  palette: { primary: { main: '#1f6b57' } },
  shape: { borderRadius: 7 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
  }
});

const initialA = () => dayjs().add(2, 'hour').startOf('minute');

function fmt(value) {
  return value ? value.format('YYYY-MM-DD HH:mm:ss') : 'null';
}

export default function MuiDemo({ scene = 'all', embedded = false, context = false }) {
  const [single, setSingle] = useState(initialA);
  const [mobile, setMobile] = useState(initialA);
  const [time, setTime] = useState(() => dayjs().hour(9).minute(0));
  const [endTime, setEndTime] = useState(() => dayjs().hour(18).minute(0));
  const [calendar, setCalendar] = useState(() => dayjs());
  const [period, setPeriod] = useState(() => dayjs().startOf('month'));
  const show = (s) => scene === 'all' || scene === s;
  const showTopRow = show('a') || show('g') || show('h') || show('i');

  const lines = [];
  if (show('a')) lines.push(`single: ${fmt(single)}`);
  if (show('g')) lines.push(`mobile: ${fmt(mobile)}`);
  if (show('h')) lines.push(`time: ${time ? time.format('HH:mm:ss') : 'null'} → ${endTime ? endTime.format('HH:mm:ss') : 'null'}`);
  if (show('e')) lines.push(`calendar: ${fmt(calendar)}`);
  if (show('i')) lines.push(`period: ${period ? period.format('YYYY-MM') : 'null'}`);

  return (
    <ThemeProvider theme={THEME}>
      <LocalizationProvider
        dateAdapter={AdapterDayjs}
        adapterLocale="zh-cn"
        localeText={zhCN.components.MuiLocalizationProvider.defaultProps.localeText}
      >
        <section className={embedded ? 'card embed-card' : 'card'} aria-label="MUI X 真实组件">
          {!embedded && <h2>MUI X Date Pickers — 对应 A / G / H / E / I</h2>}
          {!embedded && (
            <p className="note">
              全部为 MUI X 真实组件：A 桌面日期时间、G 移动端选择器、H 时钟盘、E 内嵌日历、I 年/月视图。
              本页只演示单值日期时间；需日期适配器（此处用 dayjs）。
            </p>
          )}

          {showTopRow && (
            <div className={context ? 'embed-row' : 'row'}>
              {show('a') && (
                <DateTimePicker
                  slotProps={{ textField: { size: 'small' } }}
                  format="YYYY-MM-DD HH:mm"
                  ampm={false}
                  value={single}
                  onChange={setSingle}
                />
              )}
              {show('g') && (
                <MobileDateTimePicker
                  slotProps={{ textField: { size: 'small', placeholder: '选择日期和时间' } }}
                  format="YYYY-MM-DD HH:mm"
                  ampm={false}
                  value={mobile}
                  onChange={setMobile}
                />
              )}
              {show('h') && (
                <>
                  <TimePicker
                    label="开始时间"
                    slotProps={{ textField: { size: 'small' } }}
                    format="HH:mm"
                    ampm={false}
                    value={time}
                    onChange={setTime}
                  />
                  <TimePicker
                    label="结束时间"
                    slotProps={{ textField: { size: 'small' } }}
                    format="HH:mm"
                    ampm={false}
                    value={endTime}
                    onChange={setEndTime}
                  />
                </>
              )}
              {show('i') && (
                <DatePicker
                  slotProps={{ textField: { size: 'small', placeholder: '选择统计周期' } }}
                  views={['year', 'month']}
                  format="YYYY-MM"
                  value={period}
                  onChange={setPeriod}
                />
              )}
            </div>
          )}

          {show('e') && (
            <div className={context ? 'embed-row' : 'row'}>
              <div>
                {!context && <p className="field" style={{ marginBottom: 8 }}>E · 内嵌 DateCalendar</p>}
                <DateCalendar value={calendar} onChange={setCalendar} />
              </div>
            </div>
          )}

          {!context && lines.length > 0 && <pre className="output">{lines.join('\n')}</pre>}
        </section>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
