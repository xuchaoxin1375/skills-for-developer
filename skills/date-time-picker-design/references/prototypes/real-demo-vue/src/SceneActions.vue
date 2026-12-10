<script setup>
import { ref } from 'vue';

defineProps({
  primary: { type: String, default: '保存设置' },
  secondary: { type: String, default: '重置' }
});

const status = ref('');
</script>

<template>
  <div class="scene-actions">
    <button class="scene-btn scene-btn-primary" type="button" @click="status = '已保存（演示）'">{{ primary }}</button>
    <button class="scene-btn scene-btn-ghost" type="button" @click="status = '已重置（演示）'">{{ secondary }}</button>
  </div>
  <p class="scene-status" role="status">{{ status }}</p>
</template>
