import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';

/** Writes a compressed copy next to every script and style; the server sends it to browsers that can read it. */
const compress = {
  name: 'compress',
  apply: 'build',
  closeBundle() {
    for (const f of readdirSync('dist/js'))
      if (/\.(js|css)$/.test(f)) writeFileSync(`dist/js/${f}.gz`, gzipSync(readFileSync(`dist/js/${f}`), { level: 9 }));
  },
};
// base: relative addresses, so the game also works in a folder such as /racing/
export default defineConfig({
  root: 'client',
  base: './',
  plugins: [compress],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsDir: 'js',
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: ['client/index.html', 'client/sounds.html'] },
  },
});
