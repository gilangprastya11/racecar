// All browser tests: npm run test:e2e (needs Chrome). One after another, because each one draws several 3D games at once.
import { spawnSync } from 'node:child_process';

for (const name of [
  'screens',
  'touch',
  'solo',
  'keys',
  'crash',
  'drift',
  'finish',
  'photo',
  'watch',
  'music',
  'room',
]) {
  console.log(`\n${name}`);
  const { status } = spawnSync('node', [`test/browser/${name}.js`], { stdio: 'inherit' });
  if (status) process.exit(status);
}
