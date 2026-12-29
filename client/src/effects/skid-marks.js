// Dark lines that sliding tyres leave on the road. The oldest ones make room for new ones.
import * as THREE from 'three';

const WIDE = 0.13;

export class SkidMarks {
  constructor(world, many, color) {
    this.track = world.track;
    this.many = many;
    this.next = 0;
    this.last = new Map(); // wheel -> where its line ended
    const g = new THREE.BufferGeometry(),
      index = [];
    for (let i = 0; i < many; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    this.pos = new THREE.BufferAttribute(new Float32Array(many * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.dark = new THREE.BufferAttribute(new Float32Array(many * 4), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('dark', this.dark);
    g.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        new Float32Array(many * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    g.setIndex(index);
    this.material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(...color),
      roughness: 0.75,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float dark; varying float vDark;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDark = dark;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vDark;')
        .replace('#include <color_fragment>', 'diffuseColor.a *= vDark;');
    };
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    world.scene.add(this.mesh);
    world.mirror?.hide.push(this.mesh);
  }
  /** key: which wheel. y: tells a bridge from the road below it. how: 0 to 1. */
  draw(key, x, y, z, how) {
    const old = this.last.get(key);
    if (how < 0.08) {
      if (old) this.last.delete(key);
      return;
    }
    if (!old) {
      this.last.set(key, { x, z, how: 0, a: null });
      return;
    }
    const dx = x - old.x,
      dz = z - old.z,
      d = Math.hypot(dx, dz);
    if (d < 0.35) return;
    if (d > 6) {
      this.last.delete(key);
      return;
    }
    const nx = (dz / d) * WIDE,
      nz = (-dx / d) * WIDE,
      at = (px, pz) => {
        const w = this.track.locate(px, pz, old.i ?? -1, y);
        old.i = w.i;
        return [px, this.track.height(w.s, w.lat) + 0.012, pz];
      };
    const a = old.a ?? [at(old.x + nx, old.z + nz), at(old.x - nx, old.z - nz)],
      b = [at(x + nx, z + nz), at(x - nx, z - nz)],
      i = this.next;
    this.pos.array.set([...a[0], ...a[1], ...b[0], ...b[1]], i * 12);
    this.dark.array.set([old.how, old.how, how, how], i * 4);
    for (const k of [this.pos, this.dark]) {
      k.addUpdateRange(i * 4 * k.itemSize, 4 * k.itemSize);
      k.needsUpdate = true;
    }
    this.next = (i + 1) % this.many;
    this.last.set(key, { x, z, how, a: b, i: old.i });
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
