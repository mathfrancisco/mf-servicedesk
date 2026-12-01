import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const DEV_ORIGIN = 'http://localhost:5173';
const target = `http://localhost:${process.env.PORT ?? '3000'}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target,
        configure: (proxy) => {
          // A API rejeita escritas cujo Origin difere de APP_ORIGIN. Só em dev,
          // reescreve exatamente o Origin do Vite; qualquer outro Origin passa intacto.
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers.origin === DEV_ORIGIN) {
              proxyReq.setHeader('Origin', new URL(target).origin);
            }
          });
        },
      },
    },
  },
});
