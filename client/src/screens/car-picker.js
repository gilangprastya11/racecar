// Choosing a car and its colour. The car itself stands in the garage behind this.
import { CARS, CAR_IDS, ratings } from '../../../shared/cars.js';
import { h } from '../app/dom.js';
import { icons } from '../app/icons.js';
import { paintFor, prefs, rememberPaint } from '../app/state.js';
import { T, showCar } from '../app/theatre.js';

const BARS = [
  ['speed', 'Top speed'],
  ['pull', 'Acceleration'],
  ['grip', 'Grip'],
  ['drift', 'Drift'],
];

/** changed(car, paint) is called for every choice. */
export function carPicker(changed = () => {}) {
  const box = h('section.car', { 'aria-label': 'Your car' });
  const step = (d) => choose(CAR_IDS[(CAR_IDS.indexOf(prefs.car) + d + CAR_IDS.length) % CAR_IDS.length]);
  const choose = (id, paint = paintFor(id)) => {
    prefs.car = id;
    rememberPaint(id, paint);
    showCar(id, paint);
    draw();
    changed(id, paint);
  };
  const draw = () => {
    const c = CARS[prefs.car],
      r = ratings(c),
      now = paintFor(prefs.car);
    box.replaceChildren(
      h(
        'div.car-name',
        null,
        h('button.arrow', { type: 'button', 'aria-label': 'Previous car', html: icons.left, onclick: () => step(-1) }),
        h('div', { 'aria-live': 'polite' }, h('h2', null, c.name), h('p', null, c.engine)),
        h('button.arrow', { type: 'button', 'aria-label': 'Next car', html: icons.right, onclick: () => step(1) }),
      ),
      h(
        'dl.bars',
        null,
        BARS.map(([k, label]) =>
          h(
            'div',
            null,
            h('dt', null, label),
            h('dd', { 'aria-label': `${Math.round(r[k] * 100)} of 100` }, h('i', { style: `--v:${r[k].toFixed(3)}` })),
          ),
        ),
      ),
      h(
        'div.paints',
        { role: 'radiogroup', 'aria-label': 'Colour' },
        c.paints.map((p, i) =>
          h('button', {
            type: 'button',
            role: 'radio',
            'aria-label': `Colour ${i + 1}`,
            'aria-checked': String(i === now),
            style: `--c:${p}`,
            onclick: () => choose(prefs.car, i),
          }),
        ),
      ),
    );
  };
  draw();
  return box;
}
/** Drag anywhere on the picture to turn the car. */
export function dragToTurn(el) {
  let x = null;
  el.addEventListener('pointerdown', (e) => (x = e.clientX));
  addEventListener('pointermove', (e) => {
    if (x === null || T.play) return;
    T.garage.spin(e.clientX - x);
    x = e.clientX;
  });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => (x = null));
}
