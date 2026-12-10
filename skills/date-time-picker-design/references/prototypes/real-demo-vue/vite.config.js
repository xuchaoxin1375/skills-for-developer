import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 8792
  },
  preview: {
    host: '127.0.0.1',
    port: 8792
  },
  build: {
    rollupOptions: {
      input: {
        embed: fileURLToPath(new URL('./embed.html', import.meta.url))
      }
    }
  }
});
