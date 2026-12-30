import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createApi } from './server/api.mjs';

export default defineConfig({
  server: { fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/*.sqlite*", "**/server/**"] } },
  plugins: [
    react(),
    {
      name: 'unimate-local-api',
      configureServer(server) {
        const api = createApi();
        server.middlewares.use('/api', api.handle);
        server.httpServer?.once('close', api.close);
      },
      configurePreviewServer(server) {
        const api = createApi();
        server.middlewares.use('/api', api.handle);
        server.httpServer.once('close', api.close);
      },
    },
  ],
});
