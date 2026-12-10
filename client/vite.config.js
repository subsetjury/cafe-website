import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // Gọi /api/... từ frontend sẽ được chuyển sang Express (cổng 4000)
      '/api': 'http://localhost:4000',
    },
  },
});
