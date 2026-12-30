// Settings, and the menu during a race.
import { h } from '../app/dom.js';
import { S, hosting, isTouch, prefs } from '../app/state.js';
import { T, reload } from '../app/theatre.js';
import { net, quit, raceAlone } from '../app/session.js';
import { btn, choice, dialog } from '../app/widgets.js';
import { music } from '../sound/music.js';
import { sound } from '../sound/sound.js';

const onOff = [
  ['1', 'On'],
  ['', 'Off'],
];
const KEYS = [
  ['Gas and brake', 'W S or up down'],
  ['Steer', 'A D or left right'],
  ['Handbrake', 'Space'],
  ['Camera', 'C'],
  ['Look back', 'Q'],
  ['Back on the road', 'R'],
  ['Go back in time', 'Hold T (racing alone)'],
  ['Horn', 'H'],
];
function rows() {
  const racing = !!T.play;
  const volume = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: prefs.volume, 'aria-label': 'Volume' });
  volume.addEventListener('input', () => {
    prefs.volume = volume.value;
    sound.unlock();
    sound.volume(Number(volume.value));
    music.level();
  });
  const tune = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: prefs.music, 'aria-label': 'Music' });
  tune.addEventListener('input', () => music.set(tune.value));
  return h(
    'div.rows.settings',
    null,
    h('div.row', null, h('span', null, 'Volume'), volume),
    racing ? null : h('div.row', null, h('span', null, 'Music'), tune),
    racing
      ? null
      : choice(
          'Graphics',
          [
            ['auto', 'Automatic'],
            ['high', 'High'],
            ['medium', 'Medium'],
            ['low', 'Low'],
          ],
          prefs.quality,
          (v) => {
            prefs.quality = v;
            reload();
          },
        ),
    choice(
      'Steering help',
      [
        ['easy', 'Easy'],
        ['normal', 'Normal'],
        ['off', 'Off'],
      ],
      prefs.help,
      (v) => {
        prefs.help = v;
        T.play?.own?.help.set(v, !!prefs.brakes);
      },
    ),
    choice(
      'Brake for corners',
      [
        ['1', 'Automatic'],
        ['', 'Myself'],
      ],
      prefs.brakes,
      (v) => {
        prefs.brakes = v;
        T.play?.own?.help.set(prefs.help, !!v);
      },
    ),
    choice(
      'Driving line',
      [
        ['full', 'On'],
        ['brake', 'Braking only'],
        ['off', 'Little'],
      ],
      prefs.line,
      (v) => {
        prefs.line = v;
        T.play?.line?.set(v);
      },
    ),
    choice('Less camera motion', onOff, prefs.calm, (v) => {
      prefs.calm = v;
      if (T.play) T.play.calm = T.play.cam.calm = !!v;
    }),
    racing ? null : choice('Ghost of your best lap', onOff, prefs.ghost, (v) => (prefs.ghost = v)),
    choice('Vibration', onOff, prefs.shake, (v) => (prefs.shake = v)),
    isTouch() && !racing
      ? choice(
          'Gas',
          [
            ['1', 'Automatic'],
            ['', 'With a pedal'],
          ],
          prefs.autoGas,
          (v) => (prefs.autoGas = v),
        )
      : null,
    isTouch() && !racing
      ? choice(
          'Steering',
          [
            ['', 'Slide'],
            ['1', 'Arrows'],
          ],
          prefs.arrows,
          (v) => (prefs.arrows = v),
        )
      : null,
    isTouch()
      ? null
      : h(
          'dl.keys',
          null,
          KEYS.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))),
        ),
  );
}
export const settings = () => dialog('Settings', rows());

/** closed() is called when the race goes on. photo(): opens photo mode, or null. */
export function raceMenu(closed, photo) {
  let gone = false;
  const close = dialog(
    S.solo ? 'Paused' : 'Menu',
    h(
      'div',
      null,
      rows(),
      h(
        'div.two',
        null,
        btn('Drive on', () => close(), 'go'),
        photo
          ? btn('Take a photo', () => {
              gone = true;
              close();
              photo();
            })
          : null,
        S.solo
          ? btn('Start again', () => {
              gone = true;
              close();
              raceAlone({ arena: S.room.cfg.arena, laps: S.room.cfg.laps, level: S.room.cfg.level });
            })
          : hosting()
            ? btn('End race for all', () => {
                close();
                net.send({ k: 'lobby' });
              })
            : null,
        btn(
          S.solo ? 'To the garage' : 'Leave the room',
          () => {
            gone = true;
            close();
            quit();
          },
          'quiet',
        ),
      ),
    ),
    { onclose: () => !gone && closed() },
  );
}
