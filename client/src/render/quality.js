// How much a device can draw. Picked once, then the picture size follows the measured speed.
const LEVELS = {
  high: {
    id: 'high',
    pixels: 2560 * 1440,
    ratio: 1.5,
    samples: 4,
    shadow: 2048,
    treeShadows: true,
    probe: 128,
    mirror: 0.6,
    plants: 1,
    lowCars: false,
    simplePaint: false,
    sky: '',
    rain: 1,
    smoke: 1,
    shafts: true,
    volume: true,
  },
  medium: {
    id: 'medium',
    pixels: 1920 * 1080,
    ratio: 1.25,
    samples: 4,
    shadow: 1536,
    treeShadows: true,
    probe: 64,
    mirror: 0.45,
    plants: 0.75,
    lowCars: true,
    simplePaint: false,
    sky: '',
    rain: 0.7,
    smoke: 0.7,
    shafts: true,
    volume: true,
  },
  low: {
    id: 'low',
    pixels: 1100 * 520,
    ratio: 1.6,
    samples: 2,
    shadow: 1024,
    treeShadows: false,
    probe: 0,
    mirror: 0.33,
    plants: 0.5,
    lowCars: true,
    simplePaint: true,
    sky: '-low',
    rain: 0.45,
    smoke: 0.45,
    shafts: false,
    volume: false,
  },
};
export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;

/** want: 'auto', 'high', 'medium' or 'low'. */
export function pickQuality(want, renderer) {
  if (LEVELS[want]) return LEVELS[want];
  if (isPhone()) return LEVELS.low;
  const gl = renderer.getContext(),
    info = gl.getExtension('WEBGL_debug_renderer_info'),
    name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|basic render/i.test(name)) return LEVELS.low;
  return /rtx|radeon rx|geforce gtx 1[6-9]|arc a|apple m\d/i.test(name) ? LEVELS.high : LEVELS.medium;
}

/** Makes the picture smaller when frames take too long, and larger again when there is room. */
export class Pace {
  constructor() {
    this.scale = 1;
    this.sum = 0;
    this.n = 0;
    this.calm = 0;
  }
  /** Returns true when the size has to change. */
  frame(ms) {
    if (ms > 250) return false; // the tab was away
    this.sum += ms;
    if (++this.n < 45) return false;
    const mean = this.sum / this.n;
    this.sum = this.n = 0;
    const old = this.scale;
    if (mean > 21) {
      this.scale = Math.max(0.5, this.scale * (mean > 30 ? 0.8 : 0.9));
      this.calm = 0;
    } else if (mean < 17.5 && ++this.calm > 6) {
      this.scale = Math.min(1, this.scale * 1.06);
      this.calm = 0;
    }
    return Math.abs(old - this.scale) > 0.01;
  }
}
