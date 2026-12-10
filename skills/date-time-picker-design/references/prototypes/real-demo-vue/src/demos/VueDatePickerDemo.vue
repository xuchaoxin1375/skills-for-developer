<script setup>
import { ref, watch } from 'vue';
import { VueDatePicker } from '@vuepic/vue-datepicker';
import { zhCN } from 'date-fns/locale';
import '@vuepic/vue-datepicker/dist/main.css';

const props = defineProps({
  scene: { type: String, default: 'all' },
  embedded: { type: Boolean, default: false },
  context: { type: Boolean, default: false },
  minuteStep: { type: Number, default: 30 }
});

function snapTimeValue(timeObj, step) {
  if (!timeObj) return timeObj;
  const snapped = Math.round(timeObj.minutes / step) * step;
  return {
    hours: (timeObj.hours + Math.floor(snapped / 60)) % 24,
    minutes: snapped % 60
  };
}

watch(() => props.minuteStep, (step) => {
  if (step > 1) {
    time.value = snapTimeValue(time.value, step);
    endTime.value = snapTimeValue(endTime.value, step);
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

const single = ref(addHours(2));
const range = ref([startOfDay(daysAgo(29)), endOfDay(new Date())]);
const inlineDate = ref(new Date());
const time = ref({ hours: 9, minutes: 0 });
const endTime = ref({ hours: 18, minutes: 0 });
const quarter = ref(new Date());

const presetDates = [
  { label: '最近 7 天', value: [startOfDay(daysAgo(6)), endOfDay(new Date())] },
  { label: '最近 30 天', value: [startOfDay(daysAgo(29)), endOfDay(new Date())] },
  {
    label: '本月',
    value: (() => {
      const now = new Date();
      return [startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)), endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
    })()
  }
];
</script>

<template>
  <section :class="embedded ? 'card embed-card' : 'card'" aria-label="VueDatePicker 真实组件">
    <template v-if="!embedded">
      <h2>VueDatePicker — 对应 A / B / F / H / I / E</h2>
      <p class="note">
        VueDatePicker 真实组件：A 单日期时间、B/F 范围与预设、H 仅时间、I 季度、E 内联日历。
        它是独立组件，不绑定整套设计系统；locale、时区与格式都要显式配置。
      </p>
    </template>

    <div v-if="show('a')" :class="context ? 'embed-row' : 'row'">
      <VueDatePicker
        v-model="single"
        :enable-time-picker="true"
        :formats="{ input: 'yyyy-MM-dd HH:mm' }"
        :locale="zhCN"
        :week-start="1"
        placeholder="选择日期和时间"
      />
    </div>

    <div v-if="show('b') || show('f')" :class="context ? 'embed-row' : 'row'">
      <VueDatePicker
        v-model="range"
        range
        :enable-time-picker="show('b')"
        :multi-calendars="show('f') ? 1 : 2"
        :preset-dates="presetDates"
        :formats="{ input: show('b') ? 'MM/dd HH:mm' : 'yyyy-MM-dd' }"
        :locale="zhCN"
        :week-start="1"
        :placeholder="show('b') ? '选择日期范围' : '选择起止日期'"
      />
    </div>

    <div v-if="show('h')" :class="context ? 'embed-row' : 'row'">
      <div class="vue-datepicker-time-row">
        <VueDatePicker
          v-model="time"
          time-picker
          :time-config="{ is24: true, minutesIncrement: minuteStep }"
          :formats="{ input: 'HH:mm' }"
          :locale="zhCN"
          placeholder="开始时间"
        />
        <VueDatePicker
          v-model="endTime"
          time-picker
          :time-config="{ is24: true, minutesIncrement: minuteStep }"
          :formats="{ input: 'HH:mm' }"
          :locale="zhCN"
          placeholder="结束时间"
        />
      </div>
    </div>

    <div v-if="show('i')" :class="context ? 'embed-row' : 'row'">
      <VueDatePicker
        v-model="quarter"
        quarter-picker
        :enable-time-picker="false"
        :formats="{ input: 'yyyy-QQQ' }"
        :locale="zhCN"
        placeholder="选择季度"
      />
    </div>

    <div v-if="show('e')" :class="context ? 'embed-row' : 'row'">
      <div class="vue-datepicker-inline">
        <VueDatePicker
          v-model="inlineDate"
          inline
          :enable-time-picker="false"
          :formats="{ input: 'yyyy-MM-dd' }"
          :locale="zhCN"
          :week-start="1"
        />
      </div>
    </div>
  </section>
</template>

<style>
.vue-datepicker-inline {
  width: 100%;
  max-width: 380px;
}

.vue-datepicker-inline .dp--main {
  width: 100%;
}

.vue-datepicker-time-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: flex-start;
  width: 100%;
}

.vue-datepicker-time-row > * {
  flex: 1 1 180px;
  min-width: 0;
}
</style>
