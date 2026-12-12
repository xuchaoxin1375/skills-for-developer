import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    // ECharts 6 按需构建约 885 kB min / 290 kB gzip；单页仪表盘首屏就需要图表。
    // 这里是参考实现的提示阈值，不把体积当作发布包预算。
    chunkSizeWarningLimit: 1000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
