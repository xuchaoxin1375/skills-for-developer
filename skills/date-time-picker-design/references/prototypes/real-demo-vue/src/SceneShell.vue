<script setup>
import SceneActions from './SceneActions.vue';

defineProps({
  scene: { type: String, default: 'a' },
  lib: { type: String, default: '' }
});
</script>

<template>
  <div v-if="scene === 'a'" class="scene scene-form scene-a">
    <div class="scene-row">
      <label class="scene-label" for="scene-title">标题</label>
      <input id="scene-title" class="scene-input" value="冬季产品发布说明" />
    </div>
    <div class="scene-row">
      <span class="scene-label">发布时间</span>
      <div class="scene-control">
        <slot />
      </div>
      <p class="scene-hint">按本地时区显示，可精确到分钟。不能早于当前时间。</p>
      <p v-if="lib === 'vue-datepicker'" class="scene-note">VueDatePicker 的值是 Date；时区口径留在业务层。</p>
    </div>
    <SceneActions />
  </div>

  <div v-else-if="scene === 'b'" class="scene scene-filter scene-b">
    <div class="scene-toolbar">
      <div class="scene-toolbar-title">
        <strong>访问概览</strong>
        <span>当前范围 · 真实组件值</span>
      </div>
      <div class="scene-control scene-control-range">
        <slot />
      </div>
    </div>
    <div class="scene-metrics">
      <div v-for="[label, value, delta] in [['请求数', '2.84M', '↑ 12.4%'], ['错误率', '0.42%', '↓ 0.08pp'], ['P95 延迟', '318ms', '↑ 14ms'], ['活跃用户', '18,206', '↑ 3.1%']]" :key="label" class="scene-metric">
        <span>{{ label }}</span>
        <strong>{{ value }}</strong>
        <em>{{ delta }}</em>
      </div>
    </div>
    <div class="scene-chart" aria-hidden="true">
      <span v-for="(height, index) in [38, 54, 46, 68, 58, 74, 66, 88, 62, 70, 84, 76]" :key="index" :style="{ height: height + '%' }" :class="index === 7 ? 'is-highlight' : undefined" />
    </div>
    <div class="scene-chart-caption">
      <span>共 30 天 · 按天聚合</span>
      <span>演示数据</span>
    </div>
  </div>

  <div v-else-if="scene === 'c'" class="scene scene-booking scene-c">
    <div class="scene-booking-head">
      <div class="scene-room-mark" aria-hidden="true">海</div>
      <div>
        <strong>海棠会议室</strong>
        <p>8 人 · 3 层东侧 · Asia/Shanghai (UTC+8)</p>
      </div>
      <span class="scene-badge">可预约</span>
    </div>
    <div class="scene-booking-body">
      <div class="scene-booking-title">
        <strong>选择日期</strong>
        <span>未来 14 天</span>
      </div>
      <div class="scene-booking-grid">
        <div class="scene-control scene-control-calendar">
          <slot />
        </div>
        <aside class="scene-slot-panel">
          <span class="scene-slot-label">可预约时段 · 示例</span>
          <strong>2026年12月10日 周四</strong>
          <div class="scene-slot-chips" aria-hidden="true">
            <span v-for="(time, index) in ['10:00', '10:30', '11:00', '11:30', '13:00', '13:30']" :key="time" :class="index === 2 ? 'is-selected' : undefined">{{ time }}</span>
          </div>
          <p>时段与库存由业务层提供；真实库只负责日期导航。</p>
        </aside>
      </div>
      <p v-if="lib === 'vcalendar'" class="scene-note">VCalendar 只负责日期；时段与库存由业务层提供。</p>
      <p v-if="lib === 'vant'" class="scene-note">Vant Calendar 是移动端形态；时段与库存由业务层提供。</p>
    </div>
  </div>

  <div v-else-if="scene === 'e'" class="scene scene-inline scene-e">
    <div class="scene-card-head">
      <div>
        <span class="scene-eyebrow">SCHEDULE</span>
        <strong>排期概览 · 选择开始时间</strong>
      </div>
      <span class="scene-badge">INLINE CONTEXT</span>
    </div>
    <div class="scene-inline-body">
      <div class="scene-control scene-control-calendar">
        <slot />
      </div>
      <aside class="scene-side">
        <span class="scene-side-label">当前选择</span>
        <strong>—</strong>
        <p>时间列与选中状态由业务层组合。</p>
      </aside>
    </div>
    <p v-if="lib === 'vcalendar'" class="scene-note">VCalendar 是日历内核；时间列需业务层组合。</p>
    <p v-if="lib === 'element'" class="scene-note">Element Plus Calendar 以展示为主；选择与时间列需业务层确认。</p>
    <p v-if="lib === 'vue-datepicker'" class="scene-note">VueDatePicker inline 只显示日历；时间列由业务层组合。</p>
    <p v-if="lib === 'naive'" class="scene-note">Naive UI Calendar 可选择日期；时间列需业务层组合。</p>
  </div>

  <div v-else-if="scene === 'f'" class="scene scene-compact scene-f">
    <div class="scene-toolbar scene-toolbar-compact">
      <input class="scene-search" type="search" placeholder="搜索关键字" aria-label="搜索关键字" />
      <div class="scene-control scene-control-range">
        <slot />
      </div>
    </div>
    <div class="scene-log">
      <div v-for="[text, time] in [['订单同步完成 · batch-1042', '2026-12-10 09:14'], ['库存对账完成 · batch-1041', '2026-12-10 08:02'], ['夜间任务失败 · batch-1038', '2026-12-09 23:47']]" :key="text" class="scene-log-row">
        <span>{{ text }}</span>
        <em>{{ time }}</em>
      </div>
    </div>
    <p class="scene-log-note">共 42 条结果 · 演示数据</p>
  </div>

  <div v-else-if="scene === 'g'" class="scene scene-form scene-g">
    <div class="scene-row">
      <span class="scene-label">到访日期和时间</span>
      <div class="scene-control">
        <slot />
      </div>
      <p class="scene-hint">按本地时区显示。滚轮是移动端形态，桌面端会切回日历。</p>
      <p v-if="lib === 'vant'" class="scene-note">Vant PickerGroup 是移动端形态；桌面端通常切回日历弹层。</p>
    </div>
    <SceneActions primary="保存登记" secondary="重置" />
  </div>

  <div v-else-if="scene === 'h'" class="scene scene-form scene-h">
    <div class="scene-row">
      <span class="scene-label">营业时间</span>
      <div class="scene-control scene-control-times">
        <slot />
      </div>
      <p class="scene-hint">开始与结束时间不能相同；按门店时区保存。</p>
      <p v-if="lib === 'vue-datepicker'" class="scene-note">VueDatePicker 的 time-picker 返回 { hours, minutes } 对象。</p>
    </div>
    <SceneActions />
  </div>

  <div v-else-if="scene === 'i'" class="scene scene-form scene-i">
    <div class="scene-row">
      <span class="scene-label">统计周期</span>
      <div class="scene-control">
        <slot />
      </div>
      <p class="scene-hint">按所选粒度统计，周期含头含尾。</p>
      <p v-if="lib === 'element'" class="scene-note">Element Plus 没有 quarter 视图；季度用月份组合。</p>
      <p v-if="lib === 'vue-datepicker'" class="scene-note">VueDatePicker 有 quarter-picker；周粒度需业务层组合。</p>
      <p v-if="lib === 'naive' || lib === 'antdv'" class="scene-note">该库直接支持 quarter 视图。</p>
    </div>
    <SceneActions primary="查看报表" secondary="重置" />
  </div>
</template>
