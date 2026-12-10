<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue';
import SceneShell from './SceneShell.vue';

const DEMOS = {
  element: defineAsyncComponent(() => import('./demos/ElementDemo.vue')),
  naive: defineAsyncComponent(() => import('./demos/NaiveDemo.vue')),
  antdv: defineAsyncComponent(() => import('./demos/AntDesignVueDemo.vue')),
  'vue-datepicker': defineAsyncComponent(() => import('./demos/VueDatePickerDemo.vue')),
  vcalendar: defineAsyncComponent(() => import('./demos/VCalendarDemo.vue')),
  vant: defineAsyncComponent(() => import('./demos/VantDemo.vue'))
};

const SCENES = new Set(['a', 'b', 'c', 'e', 'f', 'g', 'h', 'i']);
const params = new URLSearchParams(window.location.search);
const lib = DEMOS[params.get('lib')] ? params.get('lib') : 'element';
const sceneParam = (params.get('scene') || 'a').toLowerCase();
const scene = SCENES.has(sceneParam) ? sceneParam : 'a';
const Demo = computed(() => DEMOS[lib]);

// H 场景演示步进入口：四个时间范围 Demo 各自把 minuteStep 映射到本库 API
const STEP_LIBS = new Set(['element', 'naive', 'antdv', 'vue-datepicker']);
const showStepSetting = computed(() => scene === 'h' && STEP_LIBS.has(lib));
const minuteStep = ref(30);
const STEP_OPTIONS = [
  { value: 1, label: '任意分钟' },
  { value: 5, label: '5 分钟' },
  { value: 10, label: '10 分钟' },
  { value: 15, label: '15 分钟' },
  { value: 30, label: '30 分钟' }
];

const rootRef = ref(null);
let raf = 0;
let resizeObserver;
let mutationObserver;
let timer = 0;

const POPOVERS = [
  '.el-popper',
  '.el-picker-panel',
  '.el-picker__popper',
  '.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)',
  '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
  '.n-popover',
  '.n-date-panel',
  '.n-time-panel',
  '.dp--menu',
  '.dp--outer-menu-wrap',
  '.van-popup',
  '.van-calendar',
  '.van-picker'
].join(',');

function sendSize() {
  const root = rootRef.value;
  let bottom = root ? root.getBoundingClientRect().height : 0;

  document.querySelectorAll(POPOVERS).forEach((el) => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (rect.height > 0 && rect.width > 0 && style.visibility !== 'hidden' && style.display !== 'none') {
      // Vant 底部弹层是 fixed 定位：按弹层自身高度预留，弹层内部元素不再按底边计算，
      // 否则 iframe 高度会随弹层底边每轮 +8 无限增长
      if (el.classList.contains('van-popup')) {
        bottom = Math.max(bottom, rect.height + 24);
      } else if (!el.closest('.van-popup')) {
        bottom = Math.max(bottom, rect.bottom);
      }
    }
  });

  const height = Math.ceil(Math.max(bottom + 8, 120));
  window.parent.postMessage({ type: 'dtp-real-demo-size', height, eco: 'vue', lib, scene }, '*');
}

function scheduleSize() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(sendSize);
}

onMounted(() => {
  window.parent.postMessage({ type: 'dtp-real-demo-ready', eco: 'vue', lib, scene }, '*');
  scheduleSize();

  resizeObserver = new ResizeObserver(scheduleSize);
  if (rootRef.value) resizeObserver.observe(rootRef.value);

  mutationObserver = new MutationObserver(scheduleSize);
  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true
  });

  window.addEventListener('resize', scheduleSize);
  timer = setTimeout(scheduleSize, 400);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  resizeObserver?.disconnect();
  mutationObserver?.disconnect();
  window.removeEventListener('resize', scheduleSize);
  clearTimeout(timer);
});
</script>

<template>
  <div ref="rootRef" class="embed-root" :data-lib="lib" :data-scene="scene">
    <div v-if="showStepSetting" class="h-step-setting">
      <label for="h-minute-step">分钟步进</label>
      <select id="h-minute-step" v-model.number="minuteStep">
        <option v-for="opt in STEP_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>
    </div>
    <SceneShell :scene="scene" :lib="lib">
      <component :is="Demo" :scene="scene" :embedded="true" :context="true" v-bind="showStepSetting ? { minuteStep } : {}" />
    </SceneShell>
  </div>
</template>

<style scoped>
.h-step-setting {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 2px 10px;
  font-size: 13px;
  color: #5f6b65;
}
.h-step-setting select {
  height: 28px;
  padding: 0 6px;
  border: 1px solid #cfd8d2;
  border-radius: 6px;
  background: #fff;
  color: #24312b;
  font-size: 13px;
}
</style>
