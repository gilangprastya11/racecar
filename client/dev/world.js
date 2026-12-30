// Shows an arena from chosen places, for tools/world-photo.js. Not part of the game.
import * as THREE from 'three';
import '@fontsource-variable/saira/wdth-italic.css';
import { CARS, CAR_IDS } from '../../shared/cars.js';
import { Stage } from '../src/render/stage.js';
import { Loose } from '../src/world/loose/loose.js';
import { World } from '../src/world/world.js';
import { CarModel, loadCar } from '../src/cars/model.js';

const q = new URLSearchParams(location.search),
  stage = new Stage(document.querySelector('canvas'), q.get('quality') ?? 'high'),
  id = q.get('arena') ?? 'neon';
await document.fonts.load('italic 800 40px "Saira Variable"');
const t0 = performance.now(),
  world = await new World(stage.renderer, id, stage.quality).build();
const built = performance.now() - t0;
const cars = await Promise.all(
  CAR_IDS.map(async (c, i) => {
    const m = new CarModel(c, await loadCar(c, i > 0 || stage.quality.lowCars), {
      paint: ['#e0201b', '#f2a900', '#1546c0', '#e9e9ec', '#17191d'][i],
      simple: stage.quality.simplePaint,
      plate: ['KIRA', 'MAX', 'LEO', 'YUKI', 'SAM'][i],
    });
    m.position.y = 0;
    world.addCar(m);
    return m;
  }),
);
void CARS;
const loose = new Loose(world, { bits: { burst() {} }, puffs: { add() {} } });
world.onUpdate((dt) => loose.update(dt, [], stage.camera));
/** One of every kind of loose thing: { kind: [eye, to] }. */
window.kinds = () => {
  const out = {};
  for (const o of loose.items) {
    const p = world.track.place(o.s - 4.5, o.lat - Math.sign(o.lat) * 2.2, 1.5);
    out[o.kind.id + o.look] ??= [[p.x, p.y, p.z], o.body.at.toArray()];
  }
  return out;
};
stage.show(world);
const own = { at: new THREE.Vector3(), hide: [cars[0]] };
if (stage.probe) cars[0].materials.paint.envMap = stage.probe.target.texture;

/** s: where the first car is. The camera stands behind it, or where back, side and up say. */
window.shoot = (s, { back = 6.2, side = 0, up = 2.1, look = 6, lat = 0, frames = 14, fov = 62, speed = 0 } = {}) => {
  cars.forEach((c, i) => {
    const a = i ? s + 6 + i * 9 : s,
      l = i ? (i % 2 ? 1 : -1) * world.track.half * 0.42 : lat,
      p = world.track.place(a, l);
    c.position.set(p.x, p.y, p.z);
    c.rotation.set(-Math.atan(p.grade), p.yaw, -p.bank, 'YXZ');
    c.updateMatrixWorld(true);
  });
  const eye = world.track.place(s - back, lat + side, up),
    to = world.track.place(s + look, lat, 0.9);
  stage.camera.fov = fov;
  stage.camera.position.set(eye.x, eye.y, eye.z);
  stage.camera.lookAt(to.x, to.y, to.z);
  stage.camera.updateProjectionMatrix();
  own.at.copy(cars[0].position).y += 0.7;
  stage.speed = speed;
  for (let i = 0; i < frames; i++) stage.render(1 / 60, own);
  return {
    calls: stage.renderer.info.render.calls,
    triangles: stage.renderer.info.render.triangles,
    built: Math.round(built),
  };
};
/** From one place to another, for looking at single things. */
window.gaze = (eye, to, { fov = 45, frames = 14 } = {}) => {
  stage.camera.fov = fov;
  stage.camera.position.set(...eye);
  stage.camera.lookAt(...to);
  stage.camera.updateProjectionMatrix();
  own.at.set(...to);
  for (let i = 0; i < frames; i++) stage.render(1 / 60, own);
  return { calls: stage.renderer.info.render.calls };
};
/** Mean time of a frame, with the graphics card finished. */
window.pace = (n = 90) => {
  const gl = stage.renderer.getContext(),
    px = new Uint8Array(4);
  const t = performance.now();
  for (let i = 0; i < n; i++) {
    stage.render(1 / 60, own);
    stage.renderer.setRenderTarget(null); // the last picture may have been drawn elsewhere
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  return +((performance.now() - t) / n).toFixed(2);
};
/** Things that stand in the road: { name: how many metres into it }. Between the wheels and the roof of a car. */
window.blocked = () => {
  const { track } = world,
    out = {},
    skip = /^(track|floor|rug|arch|outside|ceiling|wall|)$/,
    at = new THREE.Vector3(),
    m = new THREE.Matrix4();
  world.scene.updateMatrixWorld(true);
  world.scene.traverse((o) => {
    if (!o.isMesh || skip.test(o.name) || cars.some((c) => c.getObjectById(o.id))) return;
    const p = o.geometry.attributes.position,
      step = Math.max(1, Math.floor(p.count / 1500));
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      m.copy(o.matrixWorld);
      if (o.isInstancedMesh) {
        const own1 = new THREE.Matrix4();
        o.getMatrixAt(k, own1);
        m.multiply(own1);
      }
      for (let i = 0; i < p.count; i += step) {
        at.fromBufferAttribute(p, i).applyMatrix4(m);
        const q = track.locate(at.x, at.z, -1, at.y),
          up = at.y - track.height(q.s, q.lat),
          deep = track.edge - Math.abs(q.lat);
        if (deep > 0.3 && up > 0.35 && up < 2.6) out[o.name] = Math.max(out[o.name] ?? 0, +deep.toFixed(1));
      }
    }
  });
  return out;
};
window.stage = stage;
window.world = world;
document.title = 'ready';
