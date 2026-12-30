// One arena, ready to be drawn.
import * as THREE from 'three';
import { ARENAS } from '../../../shared/arenas.js';
import { random } from '../../../shared/maths.js';
import { buildTrack } from '../../../shared/track.js';
import { setAir } from '../render/fog.js';
import { featherFlags } from './crowd/banners.js';
import { makeCrowd } from './crowd/crowd.js';
import { crowdPlaces } from './crowd/places.js';
import { Beams } from '../render/beams.js';
import { Mirror } from '../render/mirror.js';
import { Sky } from '../render/sky.js';
import { groundReady } from './ground-textures.js';
import { Floor, Land } from './land.js';
import { makeGantry } from './gantry.js';
import { loadLoose } from './loose/loose.js';
import { makeTrap } from './trap.js';
import { plantTextures } from './plants.js';
import { makeRoad } from './road.js';
import { makeTerrain } from './terrain.js';

const PLACES = {
  neon: () => import('./places/neon.js'),
  touge: () => import('./places/touge.js'),
  cliffs: () => import('./places/cliffs.js'),
  canyon: () => import('./places/canyon.js'),
  alps: () => import('./places/alps.js'),
  garden: () => import('./places/garden.js'),
  lounge: () => import('./places/lounge.js'),
  circuit: () => import('./places/circuit.js'),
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
  /** Cars on a raised track are not seen in the floor below it, and leaving them out saves time. */
  addCar(model) {
    this.scene.add(model);
    if (this.track.arena.toy) model.add(this._under());
    if (this.still) this.mirror?.hide.push(model);
  }
  /** A soft dark patch below a car, for places where no sun comes. */
  _under() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2).translate(0, 0.05, 0),
      new THREE.ShaderMaterial({
        vertexShader:
          'varying vec2 u; void main() { u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec2 u; void main() { vec2 d = max(abs(u) - vec2(0.42, 0.55), 0.0) / vec2(0.58, 0.45); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * smoothstep(1.0, 0.0, length(d))); }',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    m.renderOrder = 2;
    return m;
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
    // a room has a floor instead of hills
    this.land = place.room ? new Floor(this.track) : new Land(this.track, (p) => shape(p, this));
    this.people = crowdPlaces(this.track, this.land, { groups: this.quality.id === 'low' ? 6 : 10 });
    this.kept = [...this.people]; // no trees there
    say(0.3);
    await breathe();
    // on a phone only the flat city can pay for real reflections
    if (look.mirror && (this.quality.id !== 'low' || look.mirror === 'flat'))
      this.mirror = new Mirror(this.quality.mirror * (place.room ? 0.7 : 1));
    if (place.room) {
      await place.build(this);
      if (this.mirror) this.mirror.hide = [...this.unseen];
    } else await this._outside(place, say);
    (place.gate ?? makeGantry)(this);
    this.trap = makeTrap(this);
    [this.loose, this.crowd] = await Promise.all([loadLoose(this), makeCrowd(this, this.people)]);
    say(0.75);
    await Promise.all([groundReady(), this.sky.ready(), ...plantTextures().map(loaded)]);
    say(0.9);
    this.scene.environment = this.sky.light();
    this.scene.environmentIntensity = look.light.sky ?? 1;
    return this;
  }
  /** Road, land and what stands on it. */
  async _outside(place, say) {
    const { look } = place;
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
    const { back, front } = look.gantry ?? {};
    if (!this.track.arena.toy) featherFlags(this, [back ?? '#c8261d', front ?? '#ffffff']);
    await place.build(this);
    if (this.mirror) this.mirror.hide = [road, ...this.unseen];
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
    if (light.room) this._roomShadow(sun, light.room);
  }
  /** In a room the walls have to throw shadows too, so one picture holds the whole room and stays where it is. */
  _roomShadow(sun, [x, y, z, reach]) {
    this.still = true;
    sun.shadow.mapSize.setScalar(this.quality.shadow * 2);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    sun.shadow.normalBias = 0.28;
    sun.shadow.bias = -0.0012;
    sun.target.position.set(x, y, z);
    sun.position.copy(sun.target.position).addScaledVector(this.sky.sun, 350);
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
  }
  /** at: what the shadows are drawn around. */
  update(dt, camera, at) {
    this.time.value += dt;
    this.watched?.copy(at); // what a cat looks at
    this._road(dt, camera, at);
    this.beams.update(camera);
    if (!this.still) this._follow(camera, at);
    for (const f of this._updates) f(dt, camera);
  }
  _follow(camera, at) {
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
  }
  /** The piece of road in front of the camera: what mist and reflections go by. */
  _road(dt, camera, at) {
    const t = this.track,
      { s } = t.locate(at.x, at.z, -1, at.y),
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
