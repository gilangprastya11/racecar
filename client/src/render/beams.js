// Lights that show in the air: cones under lamps and headlights, and the glow round signs.
import * as THREE from 'three';

export const CONES = 8,
  GLOWS = 10;
/** What the shaders read: four numbers for each light. */
export const beamLight = {
  coneAt: new Float32Array(CONES * 4), // place, reach
  coneWay: new Float32Array(CONES * 4), // direction, cosine of the edge
  coneColor: new Float32Array(CONES * 4), // colour, 1 when it lights surfaces and not only the air
  glowAt: new Float32Array(GLOWS * 4), // place, size
  glowColor: new Float32Array(GLOWS * 4),
  beamsOn: new Float32Array(1),
};
export const beamUniforms = () => Object.fromEntries(Object.entries(beamLight).map(([k, value]) => [k, { value }]));
const ahead = new THREE.Vector3(),
  way = new THREE.Vector3();

/** Keeps all of them and hands the ones near the camera to the shaders. */
export class Beams {
  /** surfaces: whether these lights also fall on cars and walls. */
  constructor(surfaces = true) {
    this.surfaces = surfaces;
    this.cones = []; // { at, way, wide (cosine of the edge), color, reach }
    this.glows = []; // { at, color, size }
  }
  /** airOnly: a real light of three.js already shines there. */
  cone(at, dir, { color, angle = 0.6, reach = 14, airOnly = false }) {
    const one = { at, way: dir, wide: Math.cos(angle), color, reach, power: 1, airOnly };
    this.cones.push(one);
    return one;
  }
  glow(at, color, size = 1) {
    this.glows.push({ at, color, size });
  }
  remove(one) {
    this.cones = this.cones.filter((c) => c !== one);
  }
  update(camera) {
    camera.getWorldDirection(way);
    ahead.copy(camera.position).addScaledVector(way, 22);
    const u = beamLight;
    u.beamsOn[0] = this.surfaces && this.cones.length + this.glows.length ? 1 : 0;
    near(this.cones, CONES, 95).forEach(([c, seen], i) => {
      const k = c ? seen * c.power : 0;
      u.coneColor.set([...(c ? c.color.map((v) => v * k) : [0, 0, 0]), c && !c.airOnly ? 1 : 0], i * 4);
      if (!c) return;
      u.coneAt.set([c.at.x, c.at.y, c.at.z, c.reach], i * 4);
      u.coneWay.set([c.way.x, c.way.y, c.way.z, c.wide], i * 4);
    });
    near(this.glows, GLOWS, 75).forEach(([g, seen], i) => {
      u.glowColor.set([...(g ? g.color.map((v) => v * seen) : [0, 0, 0]), 0], i * 4);
      if (g) u.glowAt.set([g.at.x, g.at.y, g.at.z, g.size], i * 4);
    });
  }
}
/** The nearest few. Each fades to nothing before the next one takes its place, so that none pops up. */
function near(all, many, most) {
  const some = [];
  for (const one of all) {
    const d = one.at.distanceTo(ahead);
    if (d < most) some.push([one, d]);
  }
  some.sort((a, b) => a[1] - b[1]);
  const edge = Math.min(most, some[many]?.[1] ?? most);
  return Array.from({ length: many }, (_, i) =>
    some[i] ? [some[i][0], 1 - THREE.MathUtils.smoothstep(some[i][1], edge * 0.6, edge)] : [null, 0],
  );
}
/** For shaders: how strongly the cones light a point. */
export const CONE_GLSL = /* glsl */ `
  uniform vec4 coneAt[${CONES}], coneWay[${CONES}], coneColor[${CONES}];
  vec3 coneLight(vec3 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${CONES}; i++) {
      vec3 d = p - coneAt[i].xyz; float far = length(d);
      float a = smoothstep(coneWay[i].w, mix(coneWay[i].w, 1.0, 0.6), dot(d / max(far, 0.01), coneWay[i].xyz));
      sum += coneColor[i].rgb * a * smoothstep(coneAt[i].w, coneAt[i].w * 0.3, far);
    }
    return sum;
  }`;
