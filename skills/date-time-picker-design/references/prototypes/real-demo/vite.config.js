import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 8791
  },
  preview: {
    host: '127.0.0.1',
    port: 8791
  },
  build: {
    rollupOptions: {
      input: {
        embed: fileURLToPath(new URL('./embed.html', import.meta.url))
      }
    }
  }
});
