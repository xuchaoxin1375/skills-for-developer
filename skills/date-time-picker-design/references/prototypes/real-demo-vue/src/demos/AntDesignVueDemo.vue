<script setup>
import { ref, watch } from 'vue';
import { Calendar, ConfigProvider, DatePicker, TimePicker } from 'ant-design-vue';
import zhCN from 'ant-design-vue/es/locale/zh_CN';
import dayjs from 'dayjs';
import quarterOfYear from 'dayjs/plugin/quarterOfYear';
import 'dayjs/locale/zh-cn';

dayjs.extend(quarterOfYear);
dayjs.locale('zh-cn');

const { RangePicker } = DatePicker;
const { TimeRangePicker } = TimePicker;

const props = defineProps({
  scene: { type: String, default: 'all' },
  embedded: { type: Boolean, default: false },
  context: { type: Boolean, default: false },
  minuteStep: { type: Number, default: 30 }
});

function snapDayjs(value, step) {
  const snapped = Math.round(value.minute() / step) * step;
  let result = value.minute(snapped % 60).second(0);
  if (snapped >= 60) result = result.add(1, 'hour');
  return result;
}

watch(() => props.minuteStep, (step) => {
  if (step > 1) timeRange.value = timeRange.value.map((v) => snapDayjs(v, step));
});

const show = (s) => props.scene === 'all' || props.scene === s;

const theme = {
  token: {
    colorPrimary: '#1f6b57',
    borderRadius: 7,
    fontFamily: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
  }
};

const single = ref(dayjs().add(2, 'hour').startOf('minute'));
const range = ref([dayjs().subtract(29, 'day').startOf('day'), dayjs().endOf('day')]);
const timeRange = ref([dayjs().hour(9).minute(0).second(0), dayjs().hour(18).minute(0).second(0)]);
const quarter = ref(dayjs().startOf('quarter'));
const calendarDate = ref(dayjs());

const presets = [
  { label: '最近 7 天', value: [dayjs().subtract(6, 'day').startOf('day'), dayjs().endOf('day')] },
  { label: '最近 30 天', value: [dayjs().subtract(29, 'day').startOf('day'), dayjs().endOf('day')] },
  { label: '本月', value: [dayjs().startOf('month'), dayjs().endOf('month')] }
];
</script>

<template>
  <ConfigProvider :locale="zhCN" :theme="theme">
    <section :class="embedded ? 'card embed-card' : 'card'" aria-label="Ant Design Vue 真实组件">
      <template v-if="!embedded">
        <h2>Ant Design Vue — 对应 A / B / F / H / I / E</h2>
        <p class="note">
          Ant Design Vue 真实组件：A 单日期时间、B/F 范围与 presets、H 时间范围、I 季度视图、E 内嵌 Calendar。
          已用 antd 体系的 Vue 项目直接复用，不要再拼第二套。
        </p>
      </template>

      <div v-if="show('a')" :class="context ? 'embed-row' : 'row'">
        <DatePicker
          v-model:value="single"
          size="large"
          :show-time="{ format: 'HH:mm' }"
          format="YYYY-MM-DD HH:mm"
          placeholder="选择日期和时间"
          style="width: 100%"
        />
      </div>

      <div v-if="show('b') || show('f')" :class="context ? 'embed-row' : 'row'">
        <RangePicker
          v-model:value="range"
          size="large"
          :show-time="{ format: 'HH:mm' }"
          :presets="presets"
          format="MM/DD HH:mm"
          :placeholder="['开始日期', '结束日期']"
          style="width: 100%"
        />
      </div>

      <div v-if="show('h')" :class="context ? 'embed-row' : 'row'">
        <TimeRangePicker
          v-model:value="timeRange"
          size="large"
          format="HH:mm"
          :minute-step="minuteStep"
          :placeholder="['开始时间', '结束时间']"
          style="width: 100%"
        />
      </div>

      <div v-if="show('i')" :class="context ? 'embed-row' : 'row'">
        <DatePicker
          v-model:value="quarter"
          size="large"
          picker="quarter"
          format="YYYY-[Q]Q"
          placeholder="选择季度"
          style="width: 100%"
        />
      </div>

      <div v-if="show('e')" :class="context ? 'embed-row' : 'row'">
        <div class="antdv-calendar-wrap">
          <Calendar v-model:value="calendarDate" :fullscreen="false" />
        </div>
      </div>
    </section>
  </ConfigProvider>
</template>

<style>
.antdv-calendar-wrap {
  width: 100%;
  max-width: 380px;
}
</style>
