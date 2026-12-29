// A huge flat field without barriers, for measuring cars.
export const flatTrack = (grip = 1) => ({
  arena: { id: 'flat', grip: { road: grip, verge: grip }, drag: 0, bumps: 0 },
  half: 1e5,
  edge: 1e6,
  length: 1e6,
  step: 2,
  count: 5e5,
  at: () => ({ x: 0, y: 0, z: 0, yaw: 0, grade: 0, bank: 0, curve: 0 }),
  locate: (x, z) => ({ s: z, lat: x, i: 0 }),
  height: () => 0,
  ground: () => 'road',
  boost: () => false,
  gridSlot: () => ({ x: 0, z: 0, yaw: 0, s: 0, lat: 0 }),
});
