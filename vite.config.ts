import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // server.host:true → 局域网可访问，平板连 http://<电脑IP>:5173
  server: { host: true, port: 5173, strictPort: true },
  build: { target: 'es2022', sourcemap: true },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
});
