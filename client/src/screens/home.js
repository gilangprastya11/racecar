// The first screen: your car in the garage, your name, and three ways to race.
import { h } from '../app/dom.js';
import { icons } from '../app/icons.js';
import { S, isTouch, paintFor, pinText, prefs } from '../app/state.js';
import { T, showCar } from '../app/theatre.js';
import { net, raceAlone } from '../app/session.js';
import { level } from '../app/records.js';
import { btn, dialog, levelBar, show, toast } from '../app/widgets.js';
import { racePicker } from './arena-picker.js';
import { carPicker } from './car-picker.js';
import { settings } from './menu.js';
import { musicPlayer } from './music-player.js';
import { sound } from '../sound/sound.js';

/** small: without the name of the music. */
export const corner = ({ small = true } = {}, ...more) =>
  h(
    'nav.corner',
    null,
    ...more,
    musicPlayer({ small }),
    h('button.icon', { type: 'button', 'aria-label': 'Settings', html: icons.menu, onclick: () => settings() }),
  );
export const logo = () => h('h1.logo', null, h('span', null, 'Apex'), h('b', null, 'Five'));

/** The name field. Returns the element; .read() gives the name, or null with a hint when it is empty. */
function nameField() {
  const input = h('input.text', {
    value: prefs.name,
    maxLength: 14,
    placeholder: 'Your name',
    'aria-label': 'Your name',
    autocomplete: 'nickname',
    enterKeyHint: 'done',
    spellcheck: false,
  });
  input.addEventListener('input', () => (prefs.name = input.value.trim()));
  input.addEventListener('change', () => showCar());
  input.read = () => {
    const n = input.value.trim();
    if (n) return n;
    input.focus();
    toast('Type your name first. It goes on your number plate.');
    return null;
  };
  return input;
}
export function home(pin = '') {
  T.garage?.frameFor({ x: 0, y: 0.1, far: 7.4 });
  const name = nameField();
  const enter = (first) => {
    const n = name.read();
    if (!n) return;
    sound.unlock();
    if (isTouch()) document.documentElement.requestFullscreen?.().catch(() => {});
    S.solo = false;
    net.enter({ ...first, name: n, car: prefs.car, paint: paintFor(prefs.car) });
  };
  const code = h('input.text.pin', {
    inputMode: 'numeric',
    autocomplete: 'off',
    maxLength: 7,
    placeholder: 'PIN',
    'aria-label': 'Room PIN, six digits',
    value: pinText(pin),
  });
  code.addEventListener('input', () => {
    const d = code.value.replace(/\D/g, '').slice(0, 6);
    code.value = pinText(d);
    join.disabled = d.length !== 6;
  });
  const join = h('button.btn', { type: 'submit', disabled: String(pin).length !== 6 }, 'Join');
  const form = h(
    'form.join',
    { onsubmit: (e) => (e.preventDefault(), enter({ k: 'join', pin: code.value.replace(/\D/g, '') })) },
    code,
    join,
  );
  show(
    'home',
    logo(),
    corner({ small: false }),
    carPicker(),
    h(
      'section.start',
      { 'aria-label': 'Race' },
      name,
      levelBar(level()),
      pin ? form : null,
      btn(
        'Create a room',
        () =>
          enter({ k: 'host', cfg: { arena: prefs.arena, laps: Number(prefs.laps), level: prefs.level, bots: true } }),
        pin ? '' : 'go',
      ),
      pin ? null : form,
      btn('Race alone', () => name.read() && alone(), 'quiet'),
    ),
  );
  if (pin) join.classList.add('go');
}
/** Choosing a race against bots. */
function alone() {
  const cfg = { arena: prefs.arena, laps: Number(prefs.laps), level: prefs.level, bots: true };
  const set = (part) => {
    Object.assign(cfg, part);
    for (const [k, v] of Object.entries(part)) if (k !== 'bots') prefs[k] = v;
  };
  const close = dialog(
    'Race alone',
    h(
      'div.alone',
      null,
      racePicker(cfg, set, { solo: true }),
      btn(
        'Start the race',
        () => {
          sound.unlock();
          if (isTouch()) document.documentElement.requestFullscreen?.().catch(() => {});
          close();
          raceAlone(cfg);
        },
        'go',
      ),
    ),
    { wide: true },
  );
}
