import { defineConfig } from 'vite';
// base: relative addresses, so the game also works in a folder such as /racing/
export default defineConfig({
  root: 'client',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true, assetsDir: 'js', chunkSizeWarningLimit: 1500 },
});
