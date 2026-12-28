// Small sound tools: reading, filtering, looping. Everything is mono Float32Array at 44100.
import { execFileSync } from 'node:child_process';
import { CACHE } from '../sounds-get.js';

export const SR = 44100;
const read = new Map();
/** A recording from the cache. hp, lp: filters in Hz. */
export function load(name, { hp = 0, lp = 0 } = {}) {
  const key = `${name}|${hp}|${lp}`;
  if (!read.has(key)) {
    const f = [hp ? `highpass=f=${hp}` : '', lp ? `lowpass=f=${lp}` : ''].filter(Boolean).join(',') || 'anull';
    const b = execFileSync('ffmpeg', ['-v', 'error', '-i', `${CACHE}${name}.mp3`, '-af', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
    read.set(key, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  }
  return read.get(key);
}
export const rms = (x, a = 0, b = x.length) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};
export const db = (v) => 20 * Math.log10(v + 1e-9);
/** Same loudness for all loops; peaks stay below 1. */
export function level(x, want = 0.16) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = Math.min(want / rms(x), 0.94 / peak);
  return x.map((v) => v * g);
}
/** Sample between samples. */
export function at(x, p) {
  const i = Math.floor(p),
    f = p - i,
    a = x[i - 1] ?? 0,
    b = x[i] ?? 0,
    c = x[i + 1] ?? 0,
    d = x[i + 2] ?? 0;
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}
/** Makes the end run into the beginning. x must be fade samples longer than the loop. */
export function loop(x, fade) {
  const n = x.length - fade,
    y = x.slice(0, n);
  for (let i = 0; i < fade; i++) {
    const k = (i / fade) * (Math.PI / 2);
    y[i] = x[i] * Math.sin(k) + x[n + i] * Math.cos(k);
  }
  return y;
}
/** The most even passage of a recording. */
export function steady(x, seconds, from = 0, to = x.length / SR) {
  const hop = SR >> 2,
    n = Math.round(seconds * 4),
    e = [];
  for (let i = Math.round(from * SR); i + hop <= Math.min(x.length, to * SR); i += hop) e.push(db(rms(x, i, i + hop)));
  const max = Math.max(...e);
  let best = [Infinity, 0];
  for (let i = 0; i + n <= e.length; i++) {
    const w = e.slice(i, i + n),
      m = w.reduce((a, b) => a + b) / n,
      spread = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n),
      bad = spread + (max - m) * 0.25;
    if (bad < best[0]) best = [bad, i];
  }
  return from + best[1] / 4;
}
