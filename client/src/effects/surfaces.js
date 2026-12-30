// What the tyres throw up in each arena. Colours are as bright as the light there.
// bits: solid pieces from beside the road. dirt: what stays on the cars, and the most of it.
// trail: always, at speed. slide: when the tyres slide. verge: beside the road. mark: colour of the lines a sliding tyre leaves.
export const SURFACES = {
  neon: {
    trail: { color: [0.2, 0.19, 0.28], alpha: 0.16, size: [0.3, 1.9], life: 0.7, up: 2.1, from: 12 },
    slide: { color: [0.24, 0.23, 0.31], alpha: 0.26, size: [0.4, 2.6], life: 1, up: 1.4 },
    verge: { color: [0.22, 0.21, 0.29], alpha: 0.24, size: [0.4, 2.2], life: 0.8, up: 2 },
    dirt: { color: [0.05, 0.05, 0.065], most: 0.45 },
    mark: [0.004, 0.004, 0.006],
    markPower: 0.35,
  },
  touge: {
    slide: { color: [0.82, 0.66, 0.58], alpha: 0.34, size: [0.45, 3.6], life: 1.7, up: 0.7 },
    verge: { color: [0.4, 0.22, 0.12], alpha: 0.4, size: [0.4, 2.6], life: 1.2, up: 1.6 },
    bits: {
      colors: [
        [0.75, 0.3, 0.05],
        [0.6, 0.12, 0.03],
        [0.24, 0.16, 0.1],
        [0.8, 0.5, 0.08],
      ],
      size: 0.075,
      long: 1.4,
      up: 3.6,
      drag: 1.9,
    },
    dirt: { color: [0.13, 0.075, 0.045], most: 0.8 },
    mark: [0.006, 0.006, 0.007],
    markPower: 0.75,
  },
  cliffs: {
    slide: { color: [0.86, 0.88, 0.9], alpha: 0.36, size: [0.45, 3.8], life: 1.8, up: 0.7 },
    verge: { color: [0.8, 0.66, 0.46], alpha: 0.42, size: [0.4, 3], life: 1.4, up: 1.5 },
    bits: {
      colors: [
        [0.55, 0.45, 0.32],
        [0.4, 0.33, 0.24],
        [0.5, 0.42, 0.16],
      ],
      size: 0.042,
      long: 1.3,
      up: 3.4,
      drag: 0.5,
    },
    dirt: { color: [0.44, 0.35, 0.24], most: 0.75 },
    mark: [0.006, 0.006, 0.007],
    markPower: 0.8,
  },
  canyon: {
    trail: { color: [0.78, 0.48, 0.3], alpha: 0.12, size: [0.4, 3.2], life: 1.3, up: 0.8, from: 20 },
    slide: { color: [0.86, 0.6, 0.42], alpha: 0.38, size: [0.5, 4], life: 1.8, up: 0.8 },
    verge: { color: [0.8, 0.46, 0.27], alpha: 0.34, size: [0.5, 3.6], life: 1.5, up: 1.6 },
    bits: {
      colors: [
        [0.45, 0.2, 0.1],
        [0.55, 0.28, 0.15],
        [0.32, 0.15, 0.08],
      ],
      size: 0.05,
      long: 1.3,
      up: 3.8,
      drag: 0.4,
    },
    dirt: { color: [0.42, 0.2, 0.105], most: 0.85 },
    mark: [0.012, 0.008, 0.006],
    markPower: 0.6,
  },
  alps: {
    trail: { color: [0.3, 0.4, 0.5], alpha: 0.17, size: [0.35, 2.4], life: 0.9, up: 1.3, from: 10 },
    slide: { color: [0.34, 0.45, 0.56], alpha: 0.4, size: [0.4, 3.2], life: 1.3, up: 1.6 },
    verge: { color: [0.4, 0.52, 0.64], alpha: 0.55, size: [0.5, 3.6], life: 1.4, up: 2.4 },
    bits: {
      colors: [
        [0.72, 0.8, 0.9],
        [0.6, 0.7, 0.82],
      ],
      size: 0.085,
      long: 1.2,
      up: 4.2,
      drag: 0.7,
    },
    dirt: { color: [0.55, 0.62, 0.7], most: 0.7 },
    mark: [0.03, 0.04, 0.055],
    markPower: 0.65,
  },
  garden: {
    trail: { color: [0.34, 0.25, 0.15], alpha: 0.13, size: [0.25, 1.7], life: 0.7, up: 1.6, from: 14 },
    slide: { color: [0.36, 0.24, 0.13], alpha: 0.4, size: [0.35, 2.4], life: 0.9, up: 1.7 },
    verge: { color: [0.32, 0.2, 0.1], alpha: 0.5, size: [0.35, 2.6], life: 1, up: 2.2 },
    bits: {
      colors: [
        [0.16, 0.09, 0.045],
        [0.12, 0.07, 0.035],
        [0.14, 0.26, 0.05],
      ],
      size: 0.065,
      long: 1.4,
      up: 3.6,
      drag: 0.6,
    },
    dirt: { color: [0.13, 0.08, 0.04], most: 0.85 },
    mark: [0.02, 0.012, 0.006],
    markPower: 0.7,
  },
  // rubber on smooth plastic: a little smoke and thin lines
  lounge: {
    slide: { color: [0.8, 0.76, 0.7], alpha: 0.2, size: [0.3, 2.2], life: 1, up: 0.6 },
    verge: { color: [0.8, 0.76, 0.7], alpha: 0.14, size: [0.3, 1.8], life: 0.8, up: 0.6 },
    mark: [0.02, 0.012, 0.01],
    markPower: 0.4,
  },
  circuit: {
    slide: { color: [0.55, 0.57, 0.62], alpha: 0.2, size: [0.3, 2.2], life: 1, up: 0.6 },
    verge: { color: [0.55, 0.57, 0.62], alpha: 0.14, size: [0.3, 1.8], life: 0.8, up: 0.6 },
    mark: [0.02, 0.02, 0.024],
    markPower: 0.5,
  },
};
