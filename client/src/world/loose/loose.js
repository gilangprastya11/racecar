// Loose things beside the road: cones, hay, barrels, dominoes. Cars knock them over; some break.
// Every device moves them for itself. They stand up again when nobody looks, so that each lap has some.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clamp } from '../../../../shared/maths.js';
import { ROOT } from '../../app/root.js';
import { Tumble } from './body.js';
import { KINDS } from './kinds.js';
import { layout } from './layout.js';
import { SHAPES } from './shapes.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  files = new Map(),
  AGAIN = 12, // seconds until a thing may stand up again
  FAR = 170; // and how far away the camera must be
const file = (name) => {
  if (!files.has(name)) {
    const wait = loader.loadAsync(`${ROOT}assets/${name}.glb`).then((f) => (f.scene.updateMatrixWorld(true), f.scene));
    wait.catch(() => files.delete(name));
    files.set(name, wait);
  }
  return files.get(name);
};

/** Loads one kind: { size, looks: [[{ geometry, material, inside }]] }. inside: from the file to a thing around its middle. */
async function load(world, id) {
  const kind = KINDS[id];
  let looks;
  if (kind.shape)
    looks = SHAPES[kind.shape](world).map((parts) => parts.map((p) => ({ ...p, matrix: new THREE.Matrix4() })));
  else {
    const scene = await file(`${kind.toy ? 'things' : 'loose'}/${kind.model}`),
      parts = [],
      take = (o) =>
        o.isMesh && parts.push({ geometry: o.geometry, material: o.material.clone(), matrix: o.matrixWorld.clone() });
    for (const top of scene.children) if (!kind.part || kind.part.test(top.name)) top.traverse(take);
    looks = [parts];
  }
  const scale = (kind.toy ? 32 : 1) * (kind.scale ?? 1),
    turn = new THREE.Matrix4().makeScale(scale, scale, scale);
  if (kind.lie) turn.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  const box = new THREE.Box3(),
    one = new THREE.Box3();
  for (const p of looks[0]) {
    p.geometry.computeBoundingBox();
    box.union(one.copy(p.geometry.boundingBox).applyMatrix4(p.matrix).applyMatrix4(turn));
  }
  if (world.look.night && !kind.shape)
    for (const { material: m } of looks[0]) {
      m.emissive.set('#fff'); // the headlights alone leave dark things invisible
      m.emissiveMap = m.map;
      m.emissiveIntensity = 0.16;
    }
  const mid = box.getCenter(new THREE.Vector3()),
    home = new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z).multiply(turn);
  for (const parts of looks) for (const p of parts) p.inside = home.clone().multiply(p.matrix);
  return { id, kind, looks, size: kind.size ?? box.getSize(new THREE.Vector3()).toArray(), own: !!kind.shape };
}

/** For a world that is being built: everything that will stand there, loaded. */
export async function loadLoose(world) {
  const ids = [...new Set(layout(world.track, () => [1, 1, 1]).map((o) => o.kind))],
    kinds = new Map((await Promise.all(ids.map((id) => load(world, id)))).map((k) => [k.id, k]));
  world.onFree(() => {
    for (const k of kinds.values())
      for (const p of k.looks.flat()) {
        if (k.own) p.geometry.dispose();
        p.material.map?.dispose?.();
        p.material.dispose();
      }
  });
  return kinds;
}

const V = new THREE.Vector3(),
  M = new THREE.Matrix4(),
  ONE = new THREE.Vector3(1, 1, 1);

export class Loose {
  /** world.loose: from loadLoose. bits and puffs: effects. on(kind, strength, item, own): something was hit. */
  constructor(world, { bits, puffs, on = () => {} }) {
    Object.assign(this, { world, bits, puffs, on });
    const { track, quality } = world,
      kinds = world.loose;
    this.t = 0;
    this.reach = quality.id === 'low' ? 150 : 280;
    this.items = layout(track, (id) => kinds.get(id).size).map((o, n) => this._stand(o, kinds.get(o.kind), n));
    this.groups = new Map();
    for (const o of this.items) (this.groups.get(o.group) ?? this.groups.set(o.group, []).get(o.group)).push(o);
    this.meshes = [];
    for (const k of kinds.values())
      k.looks.forEach((parts, look) => {
        const mine = this.items.filter((o) => o.kind === k && o.look === look);
        if (!mine.length) return;
        for (const p of parts) {
          const mesh = new THREE.InstancedMesh(p.geometry, p.material, mine.length);
          mesh.frustumCulled = false; // only near ones are in it
          mesh.castShadow = quality.id !== 'low';
          mesh.receiveShadow = true;
          mesh.count = 0;
          world.scene.add(mesh);
          this.meshes.push({ mesh, items: mine, inside: p.inside });
        }
      });
  }
  _stand(o, kind, n) {
    const { track } = this.world,
      p = track.place(o.s, o.lat),
      size = kind.size,
      at = new THREE.Vector3(p.x, p.y + o.up + size[1] / 2, p.z),
      way = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw + o.turn, 0));
    return {
      ...o,
      kind,
      look: o.far ? { 150: 0, 100: 1, 50: 2 }[o.far] : (o.group * 3 + n) % kind.looks.length,
      size,
      reach: Math.max(size[0], size[2]) / 2,
      home: { at: at.clone(), way: way.clone() },
      body: new Tumble(size, at, way),
      i: Math.floor(p.s ?? 0),
      hint: -1,
      gone: false, // broken
      down: 0, // since when it no longer stands as it should
      hit: -9,
    };
  }
  /**
   * cars: [{ x, y, z, yaw, vx, vz, size, own }]. Returns { names, slow }: what your own car knocked over for the first time,
   * and which share of its speed that costs.
   */
  update(dt, cars, camera) {
    this.t += dt;
    const out = { names: [], slow: 0 };
    for (const c of cars) if (c.vx * c.vx + c.vz * c.vz > 4) this._car(c, out);
    const { track } = this.world;
    for (const o of this.items) {
      if (!o.body.asleep) {
        const at = track.locate(o.body.at.x, o.body.at.z, o.hint, o.body.at.y);
        o.hint = Math.abs(at.lat) > 30 ? -1 : at.i;
        const floor = track.height(at.s, clamp(at.lat, -track.edge, track.edge));
        o.body.update(
          dt,
          () => floor,
          (p, v) => this._barrier(o, p, v, at, floor),
        );
      }
      if (o.down && this.t - o.down > AGAIN && o.home.at.distanceToSquared(camera.position) > FAR * FAR) this._again(o);
    }
    this._draw(camera);
    return out;
  }
  /** Low things stay between the barriers; what flies high goes over them. */
  _barrier(o, p, v, at, floor) {
    const { track } = this.world,
      deep = Math.abs(at.lat) + o.reach * 0.6 - track.edge;
    if (deep <= 0 || p.y - floor > 1.1 || Math.abs(at.lat) > track.edge + 0.6) return;
    const yaw = track.at(at.s).yaw,
      side = Math.sign(at.lat),
      nx = Math.cos(yaw) * side,
      nz = -Math.sin(yaw) * side,
      out = v.x * nx + v.z * nz;
    if (out > 0) {
      v.x -= nx * out * 1.35;
      v.z -= nz * out * 1.35;
    }
  }
  _car(c, out) {
    const sin = Math.sin(c.yaw),
      cos = Math.cos(c.yaw),
      long = c.size[2] / 2,
      wide = c.size[0] / 2;
    for (const o of this.items) {
      if (o.gone) continue;
      const { at } = o.body,
        dx = at.x - c.x,
        dz = at.z - c.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5 || this.t - o.hit < 0.09) continue;
      const along = dx * sin + dz * cos,
        across = dx * cos - dz * sin,
        r = o.reach * 0.85;
      if (Math.abs(along) > long + r || Math.abs(across) > wide + r || Math.abs(at.y - c.y) > 0.75 + o.size[1] / 2)
        continue;
      this._knock(o, c, across / (wide + r), out);
    }
  }
  /** side: -1 to 1, where on the car's front it was hit. */
  _knock(o, c, side, out) {
    const { kind } = o.kind,
      fast = Math.hypot(c.vx, c.vz),
      first = !o.down,
      light = kind.light ? 1 : 0;
    o.hit = this.t;
    o.down ||= this.t;
    this._wake(o);
    if (c.own) {
      if (first) out.names.push(kind.name);
      out.slow = Math.max(out.slow, kind.slow * (first ? 1 : 0.4));
    }
    this.on(kind, fast, o, !!c.own, first);
    const cos = Math.cos(c.yaw),
      sin = Math.sin(c.yaw),
      floor = o.body.at.y - o.size[1] / 2;
    const go = { x: c.vx * 0.8 + cos * side * fast * 0.12, y: 0, z: c.vz * 0.8 - sin * side * fast * 0.12 };
    if (kind.bits && (first || kind.breaks))
      this.bits.burst(o.body.at, Math.min(1.2, o.reach * 2), go, floor, kind.bits, clamp(fast / 22, 0.35, 1));
    if (kind.dust && first) this._dust(o.body.at, go, kind.dust);
    if (kind.breaks && fast > 7) {
      o.gone = true;
      return;
    }
    const k = 0.72 + Math.random() * 0.3 + light * 0.12,
      push = V.set(
        c.vx * k + cos * side * fast * (0.16 + Math.random() * 0.12) - o.body.v.x,
        fast * (0.05 + 0.1 * Math.random() + light * 0.05) + 0.9,
        c.vz * k - sin * side * fast * (0.16 + Math.random() * 0.12) - o.body.v.z,
      );
    // hit below its middle, so that it turns over
    const at = o.body.at.clone();
    at.y -= o.size[1] * (0.12 + Math.random() * 0.2);
    at.x += cos * (Math.random() - 0.5) * o.size[0] * 0.5;
    at.z -= sin * (Math.random() - 0.5) * o.size[0] * 0.5;
    o.body.push(push.x, push.y, push.z, at);
  }
  _dust(at, v, color) {
    for (let i = 0; i < 9; i++)
      this.puffs.add(
        { x: at.x + (Math.random() - 0.5), y: at.y - 0.1, z: at.z + (Math.random() - 0.5) },
        { x: v.x * 0.3 * Math.random(), y: 0.8 + Math.random(), z: v.z * 0.3 * Math.random() },
        { life: 1.1 + Math.random(), size: [0.5, 2.6], drag: 1.8, color, alpha: 0.32 },
      );
  }
  /** What stood on it falls. */
  _wake(o) {
    for (const q of this.groups.get(o.group))
      if (q !== o && q.up > o.up && !q.gone && q.body.asleep && !q.down) {
        q.down = this.t;
        q.body.push((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6);
      }
  }
  _again(o) {
    o.gone = false;
    o.down = 0;
    o.hint = -1;
    o.body.at.copy(o.home.at);
    o.body.way.copy(o.home.way);
    o.body.v.set(0, 0, 0);
    o.body.spin.set(0, 0, 0);
    o.body.asleep = true;
  }
  /** Time was turned back by some seconds. */
  back(seconds) {
    this.t -= seconds;
    for (const o of this.items) if (o.down > this.t) this._again(o);
  }
  _draw(camera) {
    const most = this.reach * this.reach,
      eye = camera.position;
    for (const { mesh, items, inside } of this.meshes) {
      let n = 0;
      for (const o of items) {
        const far = o.body.at.distanceToSquared(eye);
        // not in front of the lens either
        if (o.gone || far > most || far < (o.reach + 0.9) ** 2) continue;
        mesh.setMatrixAt(n++, M.compose(o.body.at, o.body.way, ONE).multiply(inside));
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() {
    for (const { mesh } of this.meshes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
  }
}
