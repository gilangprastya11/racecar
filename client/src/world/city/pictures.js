// Small painted pictures for things in the street.
import * as THREE from 'three';

function picture(world, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  world.onFree(() => t.dispose());
  return t;
}
/** Cloth: white and grey stripes; the instance colour turns the white ones red, blue, ... */
export const stripes = (world) =>
  picture(world, 256, 32, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#8d8d8d';
      g.fillRect((i * w) / 16, 0, w / 16, h);
    }
  });
export const acFront = (world) =>
  picture(world, 128, 128, (g) => {
    g.fillStyle = '#b9bcb8';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#1c1e20';
    g.beginPath();
    g.arc(50, 64, 44, 0, 7);
    g.fill();
    g.strokeStyle = '#8b8f8d';
    g.lineWidth = 2;
    for (let r = 8; r < 46; r += 7) {
      g.beginPath();
      g.arc(50, 64, r, 0, 7);
      g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = '#7d817f';
      g.fillRect(102, 14 + i * 11, 20, 4);
    }
  });
const DRINKS = ['#e8322f', '#2f7de8', '#2fc46b', '#f2b51d', '#ffffff', '#ff7ab5', '#6c4bd8', '#20d3d3'];
/** Front of a machine that sells drinks: lit rows of bottles. */
export const drinks = (world) =>
  picture(world, 256, 448, (g, w, h) => {
    g.fillStyle = '#e9f4ff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#10151c';
    g.fillRect(0, 0, w, 46);
    g.fillStyle = '#7fe9ff';
    g.font = '800 34px "Saira Variable", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('冷たい  COLD', w / 2, 35);
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 7; i++) {
        const x = 16 + i * 33,
          y = 60 + row * 76;
        g.fillStyle = DRINKS[(i * 3 + row * 5) % 8];
        g.fillRect(x + 4, y + 12, 18, 42);
        g.fillRect(x + 9, y + 2, 8, 12);
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.fillRect(x + 4, y + 26, 18, 10);
        g.fillStyle = '#e0452e';
        g.fillRect(x + 3, y + 60, 20, 6);
      }
    g.fillStyle = '#2a3340';
    g.fillRect(18, 306, w - 36, 60);
    g.fillStyle = '#10151c';
    g.fillRect(26, 386, w - 52, 44);
  });
/** A paper lantern: ribs and one letter. */
export const lantern = (world) =>
  picture(world, 256, 128, (g, w, h) => {
    g.fillStyle = '#ff5a35';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,0,0,0.5)';
    for (let y = 6; y < h; y += 13) g.fillRect(0, y, w, 3);
    g.fillStyle = '#2a0602';
    g.fillRect(0, 0, w, 10);
    g.fillRect(0, h - 10, w, 10);
    g.font = '800 70px "Yu Gothic UI", "Noto Sans JP", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const x of [64, 192]) g.fillText('祭', x, h / 2 + 3);
  });
