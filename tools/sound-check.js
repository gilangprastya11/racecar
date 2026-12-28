// Checks the engine loops: the strongest notes must be whole or half multiples of the stated pitch: node tools/sound-check.js
import { SR } from './sound/dsp.js';
import { engines } from './sound/engines.js';

for (const [id, e] of Object.entries(engines()))
  for (const { hz, x } of e.bands) {
    const n = x.length,
      notes = [];
    // exact notes of a loop are whole turns per loop
    for (let k = Math.ceil((60 * n) / SR); k < (900 * n) / SR; k++) {
      let re = 0,
        im = 0;
      for (let i = 0; i < n; i += 8) {
        re += x[i] * Math.cos((2 * Math.PI * k * i) / n);
        im += x[i] * Math.sin((2 * Math.PI * k * i) / n);
      }
      notes.push([(k * SR) / n / hz, Math.hypot(re, im)]);
    }
    const top = notes.sort((a, b) => b[1] - a[1]).slice(0, 7);
    console.log(id.padEnd(9), hz.toFixed(1).padStart(6), top.map(([r, v]) => `${r.toFixed(2)}(${Math.round((v / top[0][1]) * 100)})`).join(' '));
  }
