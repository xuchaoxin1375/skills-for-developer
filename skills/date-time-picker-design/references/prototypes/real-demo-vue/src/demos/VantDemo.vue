<script setup>
import { computed, ref } from 'vue';
import {
  Calendar as VanCalendar,
  DatePicker as VanDatePicker,
  PickerGroup as VanPickerGroup,
  Popup as VanPopup,
  TimePicker as VanTimePicker
} from 'vant';
import 'vant/lib/index.css';

const props = defineProps({
  scene: { type: String, default: 'all' },
  embedded: { type: Boolean, default: false },
  context: { type: Boolean, default: false }
});

const show = (s) => props.scene === 'all' || props.scene === s;

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [year, month, day];
}

const today = new Date();
const minDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
const maxDate = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
const bookingMax = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 14);

const currentDate = ref(formatDate(today));
const currentTime = ref(['09', '00']);
const showPicker = ref(false);
const selectedBookingDate = ref(today);

const displayValue = computed(() => `${currentDate.value.join('-')} ${currentTime.value.join(':')}`);
const bookingLabel = computed(() => {
  const date = selectedBookingDate.value;
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
});

function onConfirm() {
  showPicker.value = false;
}

function onCalendarConfirm(date) {
  selectedBookingDate.value = date;
}
</script>

<template>
  <section :class="embedded ? 'card embed-card' : 'card'" aria-label="Vant 真实组件">
    <template v-if="!embedded">
      <h2>Vant — 对应 G / C</h2>
      <p class="note">
        Vant 真实移动端组件：G 日期 + 时间滚轮、C 预约日历。桌面端通常切回日历弹层，
        不要把移动端滚轮直接放大到桌面表单里。
      </p>
    </template>

    <div v-if="show('g')" :class="context ? 'embed-row' : 'row'">
      <button type="button" class="vant-trigger" @click="showPicker = true">
        <span>{{ displayValue }}</span>
        <span class="vant-trigger-action">选择</span>
      </button>
      <VanPopup
        v-model:show="showPicker"
        class="vant-sheet"
        position="bottom"
        round
        teleport="body"
      >
        <VanPickerGroup
          :tabs="['选择日期', '选择时间']"
          next-step-text="下一步"
          @confirm="onConfirm"
          @cancel="showPicker = false"
        >
          <VanDatePicker v-model="currentDate" :min-date="minDate" :max-date="maxDate" />
          <VanTimePicker v-model="currentTime" :columns-type="['hour', 'minute']" />
        </VanPickerGroup>
      </VanPopup>
    </div>

    <div v-if="show('c')" :class="context ? 'embed-row' : 'row'">
      <div class="vant-calendar-wrap">
        <VanCalendar
          :poppable="false"
          :show-title="false"
          :show-confirm="false"
          :min-date="minDate"
          :max-date="bookingMax"
          @confirm="onCalendarConfirm"
        />
        <p class="vant-selected">已选：{{ bookingLabel }}</p>
      </div>
    </div>
  </section>
</template>

<style>
.vant-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 40px;
  padding: 0 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.vant-trigger:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.vant-trigger-action {
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
}

.vant-sheet.van-popup--bottom {
  left: 50%;
  right: auto;
  width: min(100%, 420px);
  max-height: 440px;
  transform: translateX(-50%);
}

.vant-calendar-wrap {
  width: 100%;
  max-width: 380px;
}

.vant-calendar-wrap .van-calendar {
  border-radius: 12px;
}

.vant-selected {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 12px;
}
</style>
