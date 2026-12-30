// One car as you see it: model, lamps, light and shadow on the road, smoke and marks from its tyres.
import * as THREE from 'three';
import { CARS } from '../../../shared/cars.js';
import { CarModel } from '../cars/model.js';

// exhaust pipes: how far from the middle, how high, how wide the flame
const PIPES = {
  wedge: [0.255, 0.47, 0.34],
  strada: [0.29, 0.43, 0.34],
  granturo: [0.495, 0.5, 0.34],
  titan: [0, 0.5, 0.62],
};
let spot;
/** A soft round spot, for lamps, shadows and flames. */
function softSpot() {
  if (spot) return spot;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [
    [0, 1],
    [0.25, 0.72],
    [0.5, 0.33],
    [0.75, 0.09],
    [1, 0],
  ])
    r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (spot = new THREE.CanvasTexture(c));
}
const flat = (w, l, z, material) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, 0.03, z), material);
  m.renderOrder = 2;
  return m;
};
const glow = (color, strength) =>
  new THREE.MeshBasicMaterial({
    map: softSpot(),
    color: new THREE.Color(...color).multiplyScalar(strength),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

export class CarView {
  /** o: { world, scene (the loaded file), paint, plate, own, simple, puffs, sparks, bits, marks, surface } */
  constructor(id, o) {
    this.o = o;
    this.id = id;
    this.spec = CARS[id];
    const { size, base, front } = this.spec,
      night = !!o.world.look.night;
    this.model = new CarModel(id, o.scene, { paint: o.paint, simple: o.simple, plate: o.plate, driver: o.helmet });
    if (night)
      // at night a car shows by what it reflects
      for (const m of Object.values(this.model.materials))
        if (m.isMeshStandardMaterial) {
          m.envMap ??= o.world.scene.environment;
          m.envMapIntensity = 2.1;
        }
    this.group = new THREE.Group();
    this.ground = new THREE.Group(); // lies on the road
    const shade = new THREE.MeshBasicMaterial({
      map: softSpot(),
      color: '#000',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mid = base * (0.5 - front);
    this.ground.add(flat(size[0] * 1.55, size[2] * 1.4, mid, shade), flat(size[0] * 1.2, size[2] * 1.12, mid, shade));
    this.tail = glow([1, 0.045, 0.02], 0);
    this.ground.add(flat(3.4, 4.4, mid - size[2] / 2 - 1.1, this.tail));
    if (night && !o.own) this.ground.add(flat(5.2, 17, mid + size[2] / 2 + 8.4, glow([0.85, 0.92, 1], 0.17)));
    if (night)
      this.lamp = o.world.beams.cone(new THREE.Vector3(), new THREE.Vector3(0, 0, 1), {
        color: [0.9, 1.0, 1.2].map((v) => v * (o.own ? 1.1 : 1.6)),
        angle: 0.3,
        reach: 26,
        airOnly: true,
      });
    if (night && o.own) {
      const lamp = new THREE.SpotLight('#e6efff', 34, 75, 0.62, 0.85, 1.05);
      lamp.position.set(0, 0.85, size[2] / 2 - 0.3);
      lamp.target.position.set(0, -0.6, 26);
      // not a part of the car: whatever hides the car would change the number of lights, and then every shader is built again
      this.headlight = new THREE.Group().add(lamp, lamp.target);
    }
    this._flames();
    this.group.add(this.model, this.ground);
    o.world.addCar(this.group);
    if (this.headlight) o.world.scene.add(this.headlight);
    if (o.world.mirror) o.world.mirror.hide.push(this.ground);
    this.model.lights(true);
    this.left = 0; // smoke that is still owed
    this.shifted = null;
    this.pop = 0;
    this.blink = 0;
  }
  /** Flames at the exhaust pipes, for when the gear changes at high revs. */
  _flames() {
    this.flames = [];
    const at = PIPES[this.id];
    if (!at) return;
    const box = new THREE.Box3().setFromObject(this.model);
    this.fire = glow([1, 0.5, 0.2], 3.4);
    this.fire.polygonOffset = false;
    for (const side of at[0] < 0.15 ? [0] : [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(at[2], 0.2), this.fire);
      m.position.set(side * at[0], at[1], box.min.z - 0.03);
      m.rotation.y = Math.PI;
      m.visible = false;
      this.model.body.add(m);
      this.flames.push(m);
    }
  }

  /** Where a camera sits on the bonnet, just before the windscreen: { ahead, up } from the ground below the centre. */
  bonnet() {
    if (this.seat) return this.seat;
    const { body, materials } = this.model,
      ray = new THREE.Raycaster(),
      down = new THREE.Vector3(0, -1, 0),
      parts = [];
    body.traverse(
      (m) => m.isMesh && (m.material === materials.paint || m.material === materials.glass) && parts.push(m),
    );
    this.seat = { ahead: 0.9, up: 1.15 };
    this.group.updateMatrixWorld(true);
    let last = null;
    for (let z = this.spec.size[2] * 0.42; z > 0; z -= 0.05) {
      ray.set(body.localToWorld(new THREE.Vector3(0.02, 2.5, z)), down);
      const hit = ray.intersectObjects(parts, false)[0];
      if (!hit) continue;
      if (hit.object.material === materials.glass) break;
      last = { ahead: z, up: 2.5 - hit.distance + 0.3 };
    }
    if (last) this.seat = last;
    return this.seat;
  }
  update(dt, p) {
    const { spec, model, ground } = this;
    this.pose = p;
    this.group.position.set(p.x, p.y - spec.tall, p.z);
    model.rotation.y = p.yaw;
    if (this.headlight) {
      this.headlight.position.copy(this.group.position);
      this.headlight.rotation.y = p.yaw;
    }
    ground.rotation.set(-p.pitch, p.yaw, p.roll, 'YXZ');
    ground.visible = !p.air;
    if (this.lamp) {
      this.lamp.way.set(Math.sin(p.yaw), -0.045, Math.cos(p.yaw)).normalize();
      this.lamp.at.set(p.x, p.y - spec.tall + 0.62, p.z).addScaledVector(this.lamp.way, spec.size[2] * 0.48);
      this.lamp.power = p.ghost ? 0 : 1;
    }
    // the body leans about its centre of mass
    const b = model.body;
    b.rotation.set(-p.pitch, 0, p.roll, 'YXZ');
    b.position.set(
      Math.sin(p.roll) * spec.tall,
      spec.tall * (1 - Math.cos(p.pitch) * Math.cos(p.roll)),
      Math.sin(p.pitch) * spec.tall,
    );
    model.pose({ steer: p.steer, turn: p.turn, drop: p.drop });
    this.brake = (this.brake ?? 0) + ((p.brake > 0.05 ? 1 : 0) - (this.brake ?? 0)) * Math.min(1, dt * 18);
    model.lights(true, this.brake);
    this.tail.color
      .setRGB(1, 0.045, 0.02)
      .multiplyScalar(this.o.world.look.night ? 0.05 + this.brake * 0.2 : this.brake * 0.05);
    this.blink += dt;
    model.visible = !p.ghost || this.blink % 0.16 < 0.1;
    this._pops(dt, p);
    this._tyres(dt, p);
  }
  _pops(dt, p) {
    if (this.shifted === null) this.shifted = p.shifted;
    if (p.shifted !== this.shifted) {
      this.shifted = p.shifted;
      if (p.rpm > 0.6 && p.speed > 10) this.pop = 0.13;
    }
    this.pop -= dt;
    for (const f of this.flames) {
      f.visible = this.pop > 0 && Math.random() > 0.25;
      if (f.visible) f.scale.set(0.6 + Math.random() * 0.8, 0.6 + Math.random() * 0.8, 1);
    }
  }
  /** Where a wheel touches the road. i: 0 front left, 1 front right, 2 rear left, 3 rear right. */
  _foot(p, i) {
    const { base, front, track } = this.spec,
      along = i < 2 ? base * (1 - front) : -base * front,
      across = ((i % 2 ? -1 : 1) * track) / 2,
      s = Math.sin(p.yaw),
      c = Math.cos(p.yaw);
    return { x: p.x + s * along + c * across, y: p.y - this.spec.tall + 0.1, z: p.z + c * along - s * across };
  }
  _tyres(dt, p) {
    const { puffs, marks, surface, world } = this.o,
      quick = Math.hypot(p.vx, p.vz);
    if (p.ghost || p.air) {
      for (let i = 0; i < 4; i++) marks.draw(`${this.key}${i}`, 0, 0, 0, 0);
      return;
    }
    const wild = world.quality.smoke;
    this._dirt(dt, p, quick);
    for (let i = 0; i < 4; i++) {
      const w = p.wheels[i],
        off = w.ground === 'verge',
        foot = this._foot(p, i);
      marks.draw(
        `${this.key}${i}`,
        foot.x,
        foot.y,
        foot.z,
        off ? (quick > 3 ? 0.5 * surface.markPower : 0) : w.slide * surface.markPower,
      );
      const kinds = [];
      if (off && quick > 4) kinds.push([surface.verge, Math.min(1, quick / 25)]);
      if (off && quick > 9 && surface.bits) this._thrown(dt, p, foot, surface.bits, wild);
      else if (w.slide > 0.1) kinds.push([surface.slide, w.slide * Math.min(1, quick / 8)]);
      if (!off && i > 1 && surface.trail && quick > surface.trail.from)
        kinds.push([surface.trail, Math.min(1, (quick - surface.trail.from) / 40)]);
      for (const [kind, how] of kinds) {
        // so many puffs a second, whatever the frame rate
        if (Math.random() > dt * 46 * wild * (0.35 + 0.65 * how) * (this.o.own ? 1 : 0.6)) continue;
        const back = 0.32,
          jump = () => (Math.random() - 0.5) * (0.6 + quick * 0.045);
        puffs.add(
          foot,
          {
            x: p.vx * back + jump(),
            y: kind.up * (0.5 + Math.random() * 0.8) * (0.5 + how * 0.6),
            z: p.vz * back + jump(),
          },
          {
            life: kind.life * (0.7 + Math.random() * 0.6),
            size: [kind.size[0], kind.size[1] * (0.6 + how * 0.6)],
            drag: 1.7,
            color: kind.color,
            alpha: kind.alpha * (0.35 + 0.65 * how),
          },
        );
      }
    }
  }
  /** Stones, leaves or snow that a wheel throws up beside the road. */
  _thrown(dt, p, foot, kind, wild) {
    if (Math.random() > dt * 34 * wild * (this.o.own ? 1 : 0.4)) return;
    const any = (v) => (Math.random() - 0.5) * v;
    this.o.bits.add(
      { x: foot.x + any(0.3), y: foot.y, z: foot.z + any(0.3) },
      { x: p.vx * 0.42 + any(5), y: 1.2 + Math.random() * kind.up, z: p.vz * 0.42 + any(5) },
      foot.y - 0.1,
      { ...kind, color: kind.colors[Math.floor(Math.random() * kind.colors.length)], life: 1.4 + Math.random() * 1.4 },
    );
  }
  /** Driving beside the road makes the car dirty, slowly. */
  _dirt(dt, p, quick) {
    const { surface } = this.o,
      { most = 0.8, color } = surface.dirt ?? { most: 0 },
      { value: d } = this.model.wear.dirt;
    if (!most || quick < 4) return;
    const off = p.wheels.filter((w) => w.ground === 'verge').length / 4;
    d.set(...color, Math.min(most, d.w + dt * (off * 0.075 + (surface.trail ? 0.0035 : 0.0012))));
  }
  /** Scratches where something was hit. at: { x, z }, much: 0 to 1. */
  scratch(at, much) {
    const p = this.pose,
      { value: m } = this.model.wear.marks;
    if (!p) return;
    const dx = at.x - p.x,
      dz = at.z - p.z,
      along = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / (this.spec.size[2] / 2),
      aside = (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / (this.spec.size[0] / 2),
      side = Math.abs(aside) > Math.abs(along) ? (aside > 0 ? 'x' : 'y') : along > 0 ? 'z' : 'w';
    m[side] = Math.min(1, m[side] + much);
  }
  /** For going back in time. */
  get worn() {
    const { dirt, marks } = this.model.wear;
    return [dirt.value.w, ...marks.value.toArray()];
  }
  set worn([dirt, ...marks]) {
    this.model.wear.dirt.value.w = dirt;
    this.model.wear.marks.value.fromArray(marks);
  }
  /** Sparks where something was hit. at: { x, y, z }. many: how many. */
  sparks(at, many) {
    const p = this.pose;
    if (!p) return;
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw),
      some = (v) => (Math.random() - 0.5) * v;
    for (let i = Math.min(60, many); i > 0; i--) {
      const along = some(this.spec.size[2] * 0.85); // anywhere along the side
      this.o.sparks.add(
        { x: at.x + sin * along, y: at.y + some(0.4), z: at.z + cos * along },
        {
          x: p.vx * (0.35 + Math.random() * 0.5) + some(5),
          y: 0.6 + Math.random() * 4.2,
          z: p.vz * (0.35 + Math.random() * 0.5) + some(5),
        },
        {
          life: 0.3 + Math.random() * 0.6,
          size: [0.034, 0],
          drag: 1.1,
          color: [9, 4 + Math.random() * 2, 1],
          alpha: 1,
        },
      );
    }
  }
  dispose() {
    this.group.removeFromParent();
    this.model.dispose();
    this.headlight?.removeFromParent();
    this.headlight?.children[0].dispose();
    this.tail.dispose();
    this.fire?.dispose();
  }
}
