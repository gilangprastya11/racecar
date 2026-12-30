// Steering and pedals for fingers. The left thumb steers by sliding, the right one works the pedals.
import { h } from '../app/dom.js';
import { icons } from '../app/icons.js';

const small = (act, name, label, icon) =>
  h('button.small-key', { type: 'button', 'aria-label': label, html: icon, onclick: () => act(name) });

/** The two buttons for somebody who only watches. */
export const watchPad = (act) =>
  h(
    'div.touchpad',
    null,
    h(
      'div.small-keys',
      null,
      small(act, 'camera', 'Change camera', icons.camera),
      small(act, 'reset', 'Watch the next driver', icons.right),
    ),
  );

/** o: { controls, autoGas, buttons (arrows instead of sliding), rewind (whether time can be turned back), act }. Returns the element. */
export function touchPad({ controls, autoGas, buttons, rewind, act }) {
  const t = (controls.touch = { steer: 0, gas: autoGas ? 1 : 0, brake: 0, hand: 0, behind: false, back: false });
  const hold = (name, label, icon, set) => {
    const on = new Set(),
      b = h(name === 'back' ? 'button.small-key' : 'button.pedal', {
        type: 'button',
        class: name,
        'aria-label': label,
        html: icon,
      });
    const change = () => {
      set(on.size > 0);
      b.classList.toggle('held', on.size > 0);
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      on.add(e.pointerId);
      change();
    });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(k, (e) => {
        on.delete(e.pointerId);
        change();
      });
    return b;
  };
  const pedals = h(
    'div.pedals',
    null,
    hold('hand', 'Handbrake, for drifting', icons.drift, (v) => (t.hand = v ? 1 : 0)),
    hold('brake', 'Brake', icons.brake, (v) => {
      t.brake = v ? 1 : 0;
      if (autoGas) t.gas = v ? 0 : 1;
    }),
    autoGas ? null : hold('gas', 'Gas', icons.gas, (v) => (t.gas = v ? 1 : 0)),
  );
  let steer;
  if (buttons) {
    let left = false,
      right = false;
    const set = () => (t.steer = (left ? 1 : 0) - (right ? 1 : 0));
    steer = h(
      'div.arrows',
      null,
      hold('left', 'Steer left', icons.left, (v) => ((left = v), set())),
      hold('right', 'Steer right', icons.right, (v) => ((right = v), set())),
    );
  } else {
    const knob = h('i'),
      ring = h('div.ring', null, knob);
    steer = h('div.slide', { role: 'group', 'aria-label': 'Slide left or right to steer' }, ring);
    let id = null,
      from = 0;
    const move = (x) => {
      const reach = 62,
        d = Math.max(-reach, Math.min(reach, x - from));
      if (Math.abs(x - from) > reach) from = x - d; // the middle follows a thumb that slides too far
      const v = d / reach;
      t.steer = -Math.sign(v) * Math.abs(v) ** 1.25;
      knob.style.transform = `translateX(${d}px)`;
    };
    steer.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      steer.setPointerCapture(id);
      from = e.clientX;
      const box = steer.getBoundingClientRect();
      ring.style.left = `${e.clientX - box.left}px`;
      ring.style.top = `${e.clientY - box.top}px`;
      ring.classList.add('held');
      move(e.clientX);
    });
    steer.addEventListener('pointermove', (e) => e.pointerId === id && move(e.clientX));
    for (const k of ['pointerup', 'pointercancel'])
      steer.addEventListener(k, (e) => {
        if (e.pointerId !== id) return;
        id = null;
        t.steer = 0;
        knob.style.transform = '';
        ring.style.left = ring.style.top = '';
        ring.classList.remove('held');
      });
  }
  return h(
    'div.touchpad',
    { oncontextmenu: (e) => e.preventDefault() },
    steer,
    pedals,
    h(
      'div.small-keys',
      null,
      small(act, 'camera', 'Change camera', icons.camera),
      small(act, 'reset', 'Back on the road', icons.reset),
      rewind ? hold('back', 'Hold to go back in time', icons.rewind, (v) => (t.back = v)) : null,
    ),
  );
}
