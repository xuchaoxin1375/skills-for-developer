<script setup>
import { computed, ref } from 'vue';
import { Calendar } from 'v-calendar';
import 'v-calendar/style.css';

const props = defineProps({
  scene: { type: String, default: 'all' },
  embedded: { type: Boolean, default: false },
  context: { type: Boolean, default: false }
});

const show = (s) => props.scene === 'all' || props.scene === s;
const selected = ref(new Date());

const attributes = computed(() => [
  {
    key: 'selected-date',
    highlight: { color: 'green', fillMode: 'solid' },
    dates: [selected.value]
  }
]);

function onDayClick(day) {
  selected.value = day.date;
}
</script>

<template>
  <section :class="embedded ? 'card embed-card' : 'card'" aria-label="VCalendar 真实组件">
    <template v-if="!embedded">
      <h2>VCalendar — 对应 C / E</h2>
      <p class="note">
        VCalendar 真实日历内核：C 预约日期、E 内嵌日历。它只负责日期导航与选中态，
        时段、库存、冲突和时间列都要业务层自己组合。
      </p>
    </template>

    <div v-if="show('c') || show('e')" :class="context ? 'embed-row' : 'row'">
      <div class="vcalendar-wrap">
        <Calendar
          :attributes="attributes"
          locale="zh-CN"
          :first-day-of-week="1"
          :is-dark="false"
          @dayclick="onDayClick"
        />
      </div>
    </div>
  </section>
</template>

<style>
.vcalendar-wrap {
  width: 100%;
  max-width: 380px;
}

.vcalendar-wrap .vc-container {
  width: 100%;
  border-radius: 12px;
}
</style>
