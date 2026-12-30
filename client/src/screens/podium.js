// The result. It comes in over the race, where the cars drive on.
import { ARENAS } from '../../../shared/arenas.js';
import { CARS } from '../../../shared/cars.js';
import { h } from '../app/dom.js';
import { S, hosting, prefs } from '../app/state.js';
import { T, showCar } from '../app/theatre.js';
import { net, quit, raceAlone } from '../app/session.js';
import { btn, levelBar, show } from '../app/widgets.js';
import { nth, time } from '../play/hud.js';
import { corner } from './home.js';

const number = (n) => n.toLocaleString('en');
/** What the race was worth: points for skills and the place, and the level. */
const gained = ({ skill, record, points, from, to }) =>
  h(
    'div.gain',
    null,
    h('span', null, 'Skill points'),
    h('b', { class: record ? 'new' : '' }, record ? h('span.long', null, 'Your best here: ') : null, number(skill)),
    h('span', null, 'Experience'),
    h('b', null, `+${number(points)}`),
    levelBar(to, from),
  );

export function podium() {
  const { result: r } = S,
    win = r.rows[0],
    mine = r.rows.find((x) => x.id === S.you),
    fastest = Math.min(...r.rows.map((x) => x.best ?? Infinity));
  // somebody who comes in now has no race behind it: they see the winner's car in the garage
  if (!T.play) {
    T.garage?.frameFor({ x: -0.34, y: 0.02, far: 7.6, tall: 0.62 });
    showCar(win.car, win.paint, win.name);
  }
  const back = () => {
    showCar();
    if (S.solo) quit();
    else net.send({ k: 'lobby' });
  };
  const again = () => {
    showCar();
    if (S.solo) raceAlone({ arena: r.arena, laps: r.laps, level: prefs.level });
    else net.send({ k: 'start' });
  };
  const host = S.solo || hosting();
  show(
    'podium',
    corner(),
    h(
      'header.winner',
      null,
      h('small', null, `${ARENAS[r.arena].name}, ${r.laps} ${r.laps === 1 ? 'lap' : 'laps'}`),
      h('h2', null, !mine ? `${win.name} wins` : mine.place === 1 ? 'You win' : `${nth(mine.place)} place`),
      h('p', null, mine && mine.place > 1 ? `${win.name} wins` : CARS[win.car].name),
    ),
    h(
      'section.panel.results',
      null,
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', null, h('span.hidden', null, 'Place')),
            h('th', null, 'Driver'),
            h('th', null, 'Time'),
            h('th', null, 'Best lap'),
          ),
        ),
        h(
          'tbody',
          null,
          r.rows.map((x, i) =>
            h(
              'tr',
              { class: x.id === S.you ? 'me' : '', style: `--n:${i}` },
              h('td.nr', null, String(x.place)),
              h(
                'td',
                null,
                h('i', { style: `background:${CARS[x.car].paints[x.paint]}` }),
                h('span', null, x.name, h('small', null, CARS[x.car].name)),
              ),
              h('td', null, x.time ? (x.place === 1 ? time(x.time) : `+${x.behind.toFixed(2)}`) : 'Not finished'),
              h('td', { class: x.best && x.best === fastest ? 'fast' : '' }, x.best ? time(x.best) : '–'),
            ),
          ),
        ),
      ),
      T.play?.gain ? gained(T.play.gain) : null,
      host
        ? h(
            'div.two',
            null,
            btn('Race again', again, 'go'),
            btn(S.solo ? 'To the garage' : 'Back to the room', back, 'quiet'),
          )
        : h('p.wait', { role: 'status' }, 'The host chooses what comes next'),
    ),
  );
}
