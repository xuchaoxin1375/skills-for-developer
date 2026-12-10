<script setup>
import { ref, watch } from 'vue';
import { ElCalendar, ElConfigProvider, ElDatePicker, ElTimePicker } from 'element-plus';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import 'element-plus/dist/index.css';

const props = defineProps({
  scene: { type: String, default: 'all' },
  embedded: { type: Boolean, default: false },
  context: { type: Boolean, default: false },
  minuteStep: { type: Number, default: 30 }
});

const show = (s) => props.scene === 'all' || props.scene === s;

function startOfDay(date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function endOfDay(date) {
  const value = new Date(date);
  value.setHours(23, 59, 59, 0);
  return value;
}

function daysAgo(days) {
  const value = new Date();
  value.setDate(value.getDate() - days);
  return value;
}

function addHours(hours) {
  const value = new Date(Date.now() + hours * 60 * 60 * 1000);
  value.setSeconds(0, 0);
  return value;
}

// Element Plus 的 TimePicker 没有 step 参数（那是 TimeSelect 的）；
// 步进用 disabled-minutes 返回不可选分钟实现，步进由演示设置入口传入
function disabledNonStepMinutes() {
  const step = props.minuteStep || 1;
  if (step <= 1) return [];
  return Array.from({ length: 60 }, (_, m) => m).filter((m) => m % step !== 0);
}

function snapMinutes(date, step) {
  const value = new Date(date);
  value.setMinutes(Math.round(value.getMinutes() / step) * step, 0, 0);
  return value;
}

const single = ref(addHours(2));
const range = ref([startOfDay(daysAgo(29)), endOfDay(new Date())]);
const timeRange = ref([new Date(2026, 11, 10, 9, 0), new Date(2026, 11, 10, 18, 0)]);
watch(() => props.minuteStep, (step) => {
  if (step > 1) timeRange.value = timeRange.value.map((v) => snapMinutes(v, step));
});

const month = ref(new Date());
const calendarDate = ref(new Date());

const rangeShortcuts = [
  { text: '最近 7 天', value: () => [startOfDay(daysAgo(6)), endOfDay(new Date())] },
  { text: '最近 30 天', value: () => [startOfDay(daysAgo(29)), endOfDay(new Date())] },
  {
    text: '本月',
    value: () => {
      const now = new Date();
      return [startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)), endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
    }
  }
];
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <section :class="embedded ? 'card embed-card' : 'card'" aria-label="Element Plus 真实组件">
      <template v-if="!embedded">
        <h2>Element Plus — 对应 A / B / F / H / I / E</h2>
        <p class="note">
          Element Plus 真实组件：A 单日期时间、B/F 范围与快捷项、H 时间范围、I 月粒度、E 内嵌日历。
          Element Plus 没有 quarter 视图，季度用月份组合。
        </p>
      </template>

      <div v-if="show('a')" :class="context ? 'embed-row' : 'row'">
        <ElDatePicker
          v-model="single"
          type="datetime"
          size="large"
          format="YYYY-MM-DD HH:mm"
          placeholder="选择日期和时间"
        />
      </div>

      <div v-if="show('b') || show('f')" :class="context ? 'embed-row' : 'row'">
        <ElDatePicker
          v-model="range"
          type="datetimerange"
          size="large"
          format="MM/DD HH:mm"
          :shortcuts="rangeShortcuts"
          :default-time="[new Date(2000, 0, 1, 0, 0, 0), new Date(2000, 0, 1, 23, 59, 59)]"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
        />
      </div>

      <div v-if="show('h')" :class="context ? 'embed-row' : 'row'">
        <ElTimePicker
          v-model="timeRange"
          is-range
          size="large"
          format="HH:mm"
          :disabled-minutes="disabledNonStepMinutes"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
        />
      </div>

      <div v-if="show('i')" :class="context ? 'embed-row' : 'row'">
        <ElDatePicker
          v-model="month"
          type="month"
          size="large"
          format="YYYY-MM"
          placeholder="选择统计周期"
        />
      </div>

      <div v-if="show('e')" :class="context ? 'embed-row' : 'row'">
        <div class="element-calendar-wrap">
          <ElCalendar v-model="calendarDate" />
        </div>
      </div>
    </section>
  </ElConfigProvider>
</template>

<style>
.element-calendar-wrap {
  width: 100%;
  max-width: 380px;
}
</style>
