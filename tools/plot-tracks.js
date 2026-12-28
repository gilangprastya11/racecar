// Draws the five roads from above, to check their shape: node tools/plot-tracks.js [out.png]
import sharp from 'sharp';
import { ARENAS } from '../shared/arenas.js';
import { buildTrack } from '../shared/track.js';

const SIZE = 520;
const maps = Object.values(ARENAS).map((arena, k) => {
  const t = buildTrack(arena),
    xs = [...t.x],
    zs = [...t.z];
  const x0 = Math.min(...xs),
    z0 = Math.min(...zs),
    f = (SIZE - 90) / Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0);
  const p = (i) => [SIZE - 45 - (xs[i] - x0) * f + k * SIZE, SIZE - 40 - (zs[i] - z0) * f];
  const line = xs.map((_, i) => p(i).map((v) => v.toFixed(1)).join(',')).join(' ');
  const marks = [];
  for (let s = 0; s < t.length; s += 200) {
    const [x, y] = p(Math.floor(s / t.step));
    marks.push(`<circle cx="${x}" cy="${y}" r="3" fill="${s ? '#fa0' : '#0f8'}"/><text x="${x + 6}" y="${y}" fill="#aaa" font-size="12">${s}</text>`);
  }
  return `<polygon points="${line}" fill="none" stroke="#eee" stroke-width="${arena.width * f}" stroke-linejoin="round"/>${marks.join('')}
    <text x="${k * SIZE + 14}" y="24" fill="#fff" font-size="18">${arena.name} ${t.length | 0} m</text>`;
});
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE * maps.length}" height="${SIZE}"><rect width="100%" height="100%" fill="#223"/>${maps.join('')}</svg>`))
  .png()
  .toFile(process.argv[2] ?? 'shots/tracks.png');
