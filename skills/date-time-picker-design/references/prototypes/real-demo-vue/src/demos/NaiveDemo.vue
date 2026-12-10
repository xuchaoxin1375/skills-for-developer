<script setup>
import { computed, ref, watch } from 'vue';
import { NCalendar, NConfigProvider, NDatePicker, NTimePicker, dateZhCN, zhCN } from 'naive-ui';

const props = defineProps({
  scene: { type: String, default: 'all' },
  embedded: { type: Boolean, default: false },
  context: { type: Boolean, default: false },
  minuteStep: { type: Number, default: 30 }
});

// 步进由演示设置入口传入：1 表示任意分钟，传 undefined 不限制可选分钟
const minuteOptions = computed(() => {
  const step = props.minuteStep || 1;
  if (step <= 1) return undefined;
  return Array.from({ length: 60 }, (_, m) => m).filter((m) => m % step === 0);
});

function snapTimestamp(ts, step) {
  const value = new Date(ts);
  value.setMinutes(Math.round(value.getMinutes() / step) * step, 0, 0);
  return value.getTime();
}

watch(() => props.minuteStep, (step) => {
  if (step > 1) {
    startTime.value = snapTimestamp(startTime.value, step);
    endTime.value = snapTimestamp(endTime.value, step);
  }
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

const single = ref(addHours(2).getTime());
const range = ref([startOfDay(daysAgo(29)).getTime(), endOfDay(new Date()).getTime()]);
const startTime = ref(new Date(2026, 11, 10, 9, 0).getTime());
const endTime = ref(new Date(2026, 11, 10, 18, 0).getTime());
const quarter = ref(Date.now());
const calendarValue = ref(Date.now());

const rangeShortcuts = {
  '最近 7 天': () => [startOfDay(daysAgo(6)).getTime(), endOfDay(new Date()).getTime()],
  '最近 30 天': () => [startOfDay(daysAgo(29)).getTime(), endOfDay(new Date()).getTime()],
  '本月': () => {
    const now = new Date();
    return [
      startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)).getTime(),
      endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)).getTime()
    ];
  }
};
</script>

<template>
  <NConfigProvider :locale="zhCN" :date-locale="dateZhCN">
    <section :class="embedded ? 'card embed-card' : 'card'" aria-label="Naive UI 真实组件">
      <template v-if="!embedded">
        <h2>Naive UI — 对应 A / B / F / H / I / E</h2>
        <p class="note">
          Naive UI 真实组件：A 单日期时间、B/F 范围与快捷项、H 时间范围、I 季度视图、E 内嵌 Calendar。
          值默认是时间戳，范围是 [number, number]。
        </p>
      </template>

      <div v-if="show('a')" :class="context ? 'embed-row' : 'row'">
        <NDatePicker
          v-model:value="single"
          type="datetime"
          format="yyyy-MM-dd HH:mm"
          placeholder="选择日期和时间"
          style="width: 100%"
        />
      </div>

      <div v-if="show('b') || show('f')" :class="context ? 'embed-row' : 'row'">
        <NDatePicker
          v-model:value="range"
          type="datetimerange"
          format="MM/dd HH:mm"
          :shortcuts="rangeShortcuts"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 100%"
        />
      </div>

      <div v-if="show('h')" :class="context ? 'embed-row' : 'row'">
        <div class="naive-time-row">
          <NTimePicker v-model:value="startTime" format="HH:mm" :minutes="minuteOptions" placeholder="开始时间" style="width: 100%" />
          <NTimePicker v-model:value="endTime" format="HH:mm" :minutes="minuteOptions" placeholder="结束时间" style="width: 100%" />
        </div>
      </div>

      <div v-if="show('i')" :class="context ? 'embed-row' : 'row'">
        <NDatePicker
          v-model:value="quarter"
          type="quarter"
          format="yyyy-qqq"
          placeholder="选择季度"
          style="width: 100%"
        />
      </div>

      <div v-if="show('e')" :class="context ? 'embed-row' : 'row'">
        <div class="naive-calendar-wrap">
          <NCalendar v-model:value="calendarValue" />
        </div>
      </div>
    </section>
  </NConfigProvider>
</template>

<style>
.naive-time-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: flex-start;
  width: 100%;
}

.naive-time-row > * {
  flex: 1 1 180px;
  min-width: 0;
}

.naive-calendar-wrap {
  width: 100%;
  max-width: 380px;
}
</style>
