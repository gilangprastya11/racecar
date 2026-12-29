// The page sounds.html: every crash of the game on a button, to judge by ear.
import { Matrix4, Vector3 } from 'three';
import { sound } from './sound.js';

const THINGS = [
  ['car', 'Another car'],
  ['concrete', 'Concrete (city, canyon)'],
  ['stone', 'Stone wall (cliffs, backyard)'],
  ['rail', 'Steel rail (mountain)'],
  ['snow', 'Snow bank (alps)'],
  ['plastic', 'Plastic track (living room, workshop)'],
];
const QUICK = 38, // metres a second
  crash = sound.crashes,
  camera = { matrixWorld: new Matrix4(), position: new Vector3(0, 2, -6) },
  wheels = [0, 1, 2, 3].map(() => ({ slide: 0, ground: 'road' })),
  pose = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: QUICK,
    speed: QUICK,
    rpm: 0.62,
    load: 1,
    gas: 1,
    brake: 0,
    shifted: 0,
    air: false,
    wheels,
  };
let scraping = 0;

function button(text, act) {
  const b = document.createElement('button'),
    td = document.createElement('td');
  b.textContent = text;
  b.addEventListener('click', async () => {
    if (!sound.ready) await sound.start('cliffs');
    crash.stop();
    act();
  });
  td.append(b);
  return td;
}
for (const [what, name] of THINGS) {
  const row = document.createElement('tr'),
    th = document.createElement('th'),
    hit = (v) => () => crash.hit(v, { what, side: Math.random() - 0.5 });
  th.scope = 'row';
  th.textContent = name;
  row.append(th, button('Soft', hit(2)), button('Hard', hit(7)), button('Very hard', hit(14)));
  row.append(
    button('Scrape', () => {
      crash.on = what;
      scraping = 1.6;
    }),
  );
  document.querySelector('tbody').append(row);
}

const engine = document.querySelector('#engine');
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  requestAnimationFrame(tick);
  if (!sound.ready) return;
  if ((scraping -= dt) > 0) crash.scrape();
  sound.next = 9; // no birds here
  if (engine.checked) sound.update(dt, { own: pose, camera, cars: [{ id: 'me', car: 'strada', pose, own: true }] });
  else {
    sound.update(dt, { own: null, camera, cars: [] });
    crash.update(dt, QUICK / 85, sound.tyres);
  }
}
requestAnimationFrame(tick);
