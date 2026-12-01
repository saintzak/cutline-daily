import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

/**
 * Standalone local preview config for fast UI/Canvas verification outside Reddit.
 * Production Devvit builds always use vite.config.ts with @devvit/start/vite.
 */
export default defineConfig({
  root: path.resolve(import.meta.dirname, 'src/client'),
  plugins: [react(), tailwind()],
  resolve: {
    alias: {
      '@devvit/web/client': path.resolve(import.meta.dirname, 'src/client/lib/devvitMock.ts'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        splash: path.resolve(import.meta.dirname, 'src/client/splash.html'),
        game: path.resolve(import.meta.dirname, 'src/client/game.html'),
      },
    },
  },
});
