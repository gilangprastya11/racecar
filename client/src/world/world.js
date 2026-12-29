// One arena, ready to be drawn.
import * as THREE from 'three';
import { ARENAS } from '../../../shared/arenas.js';
import { random } from '../../../shared/maths.js';
import { buildTrack } from '../../../shared/track.js';
import { setAir } from '../render/fog.js';
import { Beams } from '../render/beams.js';
import { Mirror } from '../render/mirror.js';
import { Sky } from '../render/sky.js';
import { groundReady } from './ground-textures.js';
import { Land } from './land.js';
import { makeGantry } from './gantry.js';
import { plantTextures } from './plants.js';
import { makeRoad } from './road.js';
import { makeTerrain } from './terrain.js';

const PLACES = {
  neon: () => import('./places/neon.js'),
  touge: () => import('./places/touge.js'),
  cliffs: () => import('./places/cliffs.js'),
  canyon: () => import('./places/canyon.js'),
  alps: () => import('./places/alps.js'),
};
const breathe = () => new Promise((ok) => setTimeout(ok, 0)); // lets the loading bar move

export class World {
  constructor(renderer, id, quality) {
    this.id = id;
    this.renderer = renderer;
    this.quality = quality;
    this.scene = new THREE.Scene();
    this.track = buildTrack(ARENAS[id]);
    this.time = { value: 0 };
    this.rand = random(id.length * 977 + id.charCodeAt(0));
    this.unseen = []; // left out of reflections
    this._updates = [];
    this._frees = [];
    this.focus = new THREE.Vector3();
    this.beams = new Beams(quality.id !== 'low');
    this.ground = 0; // height of the road where the camera is
  }
  add(o) {
    o.updateMatrixWorld(true);
    if (!o.userData.moves) o.traverse((k) => (k.matrixAutoUpdate = false));
    this.scene.add(o);
    return o;
  }
  onUpdate(f) {
    this._updates.push(f);
  }
  onFree(f) {
    this._frees.push(f);
  }

  /** say(0 to 1) is called while it builds. */
  async build(say = () => {}) {
    const place = await PLACES[this.id](),
      { look, shape } = place;
    this.look = look;
    say(0.08);
    this.sky = new Sky(this.renderer, this.id, this.quality.sky, look.sky);
    this.scene.add(this.sky.mesh);
    this.sky.material.uniforms.time = this.time;
    setAir(this.scene, { ...look.air, sun: this.sky.sun, color: new THREE.Color(...look.air.color) });
    this._lights();
    await breathe();
    this.land = new Land(this.track, (p) => shape(p, this));
    say(0.3);
    await breathe();
    // on a phone only the flat city can pay for real reflections
    if (look.mirror && (this.quality.id !== 'low' || look.mirror === 'flat'))
      this.mirror = new Mirror(this.quality.mirror);
    const road = this.add(
      makeRoad(this.track, this.land, look.road, {
        mirror: this.mirror,
        time: this.time,
        lamps: look.lamps ? { ...look.lamps, gap: this.lampGap() } : null,
      }),
    );
    this.onFree(road.userData.free);
    if (this.mirror) this.mirror.hide = [road, ...this.unseen];
    say(0.42);
    await breathe();
    const land = this.add(
      makeTerrain(this.land, look.land, { simple: this.quality.id === 'low', far: look.land.far ?? 3800 }),
    );
    this.onFree(land.userData.free);
    say(0.55);
    await breathe();
    await place.build(this);
    makeGantry(this);
    if (this.mirror) this.mirror.hide = [road, ...this.unseen];
    say(0.75);
    await Promise.all([groundReady(), this.sky.ready(), ...plantTextures().map(loaded)]);
    say(0.9);
    this.scene.environment = this.sky.light();
    this.scene.environmentIntensity = look.light.sky ?? 1;
    return this;
  }
  lampGap() {
    return this.track.length / Math.round(this.track.length / 40 / 2) / 2;
  }
  _lights() {
    const { light } = this.look,
      size = this.quality.id === 'low' ? 38 : 62;
    const sun = new THREE.DirectionalLight(new THREE.Color(...light.color), light.power);
    sun.castShadow = light.shadow !== false;
    sun.shadow.mapSize.setScalar(this.quality.shadow);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 700 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 2;
    this.sun = sun;
    this.shadowSize = size;
    this.scene.add(sun, sun.target);
  }
  /** at: what the shadows are drawn around. */
  update(dt, camera, at) {
    this.time.value += dt;
    this._road(dt, camera, at);
    this.beams.update(camera);
    // a little ahead of the car, in whole shadow pixels so that edges do not swim
    const way = camera.getWorldDirection(new THREE.Vector3());
    way.y = 0;
    this.focus.copy(at).addScaledVector(way.normalize(), this.shadowSize * 0.55);
    const s = this.sky.sun,
      right = new THREE.Vector3(s.z, 0, -s.x).normalize(),
      up = new THREE.Vector3().crossVectors(s, right),
      px = (this.shadowSize * 2) / this.quality.shadow;
    const a = Math.round(this.focus.dot(right) / px) * px,
      b = Math.round(this.focus.dot(up) / px) * px,
      c = this.focus.dot(s);
    this.sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(s, c);
    this.sun.position.copy(this.sun.target.position).addScaledVector(s, 350);
    this.sun.updateMatrixWorld();
    this.sun.target.updateMatrixWorld();
    for (const f of this._updates) f(dt, camera);
  }
  /** The piece of road in front of the camera: what mist and reflections go by. */
  _road(dt, camera, at) {
    const t = this.track,
      { s } = t.locate(at.x, at.z),
      back = t.at(s - 4),
      front = t.at(s + 26);
    this.ground = front.y;
    if (!this.mirror || this.look.mirror === 'flat') return;
    const along = new THREE.Vector3(front.x - back.x, front.y - back.y, front.z - back.z),
      left = t.place(s + 8, 4),
      right = t.place(s + 8, -4),
      across = new THREE.Vector3(left.x - right.x, left.y - right.y, left.z - right.z);
    const up = along.cross(across).normalize();
    this.mirror.lie(new THREE.Vector3(back.x, back.y, back.z), up);
  }
  dispose() {
    for (const f of this._frees) f();
    this.mirror?.dispose();
    this.sky?.dispose();
    this.sun?.shadow.dispose();
    this.scene.clear();
  }
}
const loaded = (t) =>
  new Promise((ok) => {
    const until = Date.now() + 20000,
      look = () => (t.image?.width || Date.now() > until ? ok() : setTimeout(look, 30));
    look();
  });
