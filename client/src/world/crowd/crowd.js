// The people beside the road. They cheer louder and jump higher when you come past.
import * as THREE from 'three';
import { clamp, random } from '../../../../shared/maths.js';
import { bodies, clothesFor, MOVES, NAMES, person } from './people.js';
import { seats } from './places.js';
import { Flashes } from './flashes.js';
import { backCloth, clothShape, flagShape, flagSkin, standShape, standSkin } from './stand.js';

const SHIRTS = [
  '#d8342c',
  '#2f62c8',
  '#f0f0ee',
  '#e8a516',
  '#2f9a5b',
  '#7a4fb0',
  '#24272e',
  '#e06a9a',
  '#3fa9c9',
  '#8d2f3c',
];
const NEAR = 42,
  GONE = 300; // metres
/** Which people stand together, each kind with one thing to do. */
const TEAMS = [
  ['cheer', 'clap', 'cheer', 'film', 'wave'],
  ['clap', 'wave', 'cheer', 'cheer', 'film'],
  ['wave', 'cheer', 'film', 'clap', 'cheer'],
];

/** Builds everybody at the places. Returns { spots, update(dt, camera), flashes }. */
export async function makeCrowd(world, places) {
  const { track, land, look, quality } = world,
    { arena } = track,
    low = quality.id === 'low',
    toy = !!arena.toy,
    now = { value: 0 },
    glad = { value: 0.3 };
  const who = low ? NAMES.slice(0, 4) : NAMES,
    people = await Promise.all(who.map(person)),
    clothes = people.map((p) => clothesFor(p, { night: !!look.night, toy, now, glad }));
  world.onFree(() => clothes.forEach(({ m, shade }) => (m.dispose(), shade.dispose())));
  const style = look.gantry ?? {},
    flags = style.flags ?? [style.back && style.back !== '#101216' ? style.back : '#d8342c', '#f2f2f0', '#1f4fa8'];
  const spots = [],
    groups = [],
    heads = [];
  const make = {
    skin: standSkin(toy),
    cloth: new THREE.MeshStandardMaterial({
      map: backCloth(arena.name, style.back ?? '#15181f', style.front ?? '#ffffff'),
      side: THREE.DoubleSide,
      roughness: 0.8,
    }),
    flag: flagSkin(world.time, [flags[0], flags[1] ?? '#ffffff']),
  };
  if (look.night) {
    make.cloth.emissive.set('#fff');
    make.cloth.emissiveMap = make.cloth.map;
    make.cloth.emissiveIntensity = 0.3;
    make.skin.emissive.set('#20242c');
    make.flag.emissive.set('#262626');
  }
  world.onFree(() => (make.cloth.map.dispose(), Object.values(make).forEach((m) => m.dispose())));

  places.forEach((place, n) => {
    const rand = random(n * 31 + arena.id.length),
      road = track.height(place.s, place.side * track.edge),
      home = track.place(place.s, place.side * track.edge),
      { yaw: way } = track.at(place.s),
      ahead = { x: Math.sin(way), z: Math.cos(way) },
      out = { x: ahead.z * place.side, z: -ahead.x * place.side };
    if (place.kind === 'stand') stand(world, place, home, road, make, toy, flags);
    const team = TEAMS[n % TEAMS.length].slice(0, low ? 3 : 5),
      lists = team.map(() => []);
    for (const seat of seats(place, low ? 0.72 : 1)) {
      // a stand is straight, a group follows the road
      const straight = seat.up !== null,
        to = straight
          ? { x: home.x + ahead.x * seat.along, z: home.z + ahead.z * seat.along }
          : track.place(place.s + seat.along, place.side * track.edge),
        p = straight
          ? { x: to.x + out.x * seat.out, z: to.z + out.z * seat.out }
          : track.place(place.s + seat.along, place.side * (track.edge + seat.out)),
        y = seat.up === null ? land.height(p.x, p.z) - 0.02 : road + seat.up,
        yaw = Math.atan2(to.x - p.x, to.z - p.z) + seat.turn;
      lists[Math.floor(rand() * lists.length)].push({ x: p.x, y, z: p.z, yaw });
      heads.push([p.x, y + 1.55, p.z]);
    }
    const mine = { at: new THREE.Vector3(home.x, home.y, home.z), meshes: [], near: null };
    lists.forEach((list, k) => {
      if (!list.length) return;
      const i = (n * 3 + k * 3 + (k >> 1)) % who.length;
      mine.meshes.push(some(people[i], clothes[i], team[k], list, rand, world, low));
    });
    groups.push(mine);
    spots.push({ x: home.x, y: home.y, z: home.z, many: lists.flat().length });
  });
  const flashes = new Flashes(world, heads);
  const at = new THREE.Vector3(),
    was = new THREE.Vector3();
  let fast = 0;
  world.onUpdate((dt, camera) => {
    camera.getWorldPosition(at);
    if (dt > 0) fast += (clamp(at.distanceTo(was) / dt / 40, 0, 1) - fast) * Math.min(1, dt * 3);
    was.copy(at);
    let close = 1e9;
    for (const g of groups) {
      const far = g.at.distanceTo(at),
        near = !low && far < (g.near ? NEAR + 6 : NEAR);
      close = Math.min(close, far);
      const seen = far < GONE;
      for (const m of g.meshes) {
        m.visible = seen;
        if (near !== g.near) {
          m.geometry = near ? m.userData.near : m.userData.far;
          m.castShadow = near && !world.still;
        }
      }
      g.near = near;
    }
    const want = clamp(1.35 - close / 60, 0.25, 1) * (0.55 + 0.45 * fast);
    glad.value += (want - glad.value) * Math.min(1, dt * 2.5);
    now.value += dt * (0.75 + 0.55 * glad.value);
    flashes.update(dt, clamp(1.4 - close / 70, 0, 1));
  });
  return { spots, flashes };
}

/** People of one kind who do the same, each in their own time and shirt. */
function some(p, { m, shade }, move, list, rand, world, low) {
  const near = bodies(p, move, list.length, false),
    far = bodies(p, move, list.length, true);
  far.setAttribute('beat', near.attributes.beat);
  far.setAttribute('cloth', near.attributes.cloth);
  const mesh = new THREE.InstancedMesh(low ? far : near, m, list.length),
    { fast, jump } = MOVES[move],
    at = new THREE.Matrix4(),
    c = new THREE.Color();
  list.forEach((o, i) => {
    mesh.setMatrixAt(i, at.makeRotationY(o.yaw).setPosition(o.x, o.y, o.z));
    near.attributes.beat.setXYZW(
      i,
      rand(),
      fast * (0.85 + rand() * 0.3),
      jump * (rand() < 0.6 ? 1 : 0.15),
      0.95 + rand() * 0.1,
    );
    near.attributes.cloth.setXYZ(i, ...c.set(SHIRTS[Math.floor(rand() * SHIRTS.length)]).toArray());
  });
  mesh.computeBoundingSphere();
  mesh.customDepthMaterial = shade;
  mesh.name = 'crowd';
  mesh.receiveShadow = true;
  mesh.userData = { near, far };
  world.add(mesh);
  world.unseen.push(mesh);
  world.onFree(() => (near.dispose(), far.dispose(), mesh.dispose()));
  return mesh;
}
function stand(world, place, home, road, make, toy, flags) {
  const group = new THREE.Group(),
    { track } = world,
    out = track.place(place.s, place.side * (track.edge + 1));
  group.position.set(home.x, road, home.z);
  group.rotation.y = Math.atan2(out.x - home.x, out.z - home.z); // z away from the road
  const parts = [
    [standShape(place, toy, flags), make.skin],
    [flagShape(place.up, toy), make.flag],
  ];
  if (!toy) parts.push([clothShape(place.up), make.cloth]);
  for (const [g, m] of parts) {
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'stand';
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    world.onFree(() => g.dispose());
  }
  world.add(group);
}
