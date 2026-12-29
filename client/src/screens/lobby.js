// Waiting for everybody: who is here, how to join, and where to race.
import QRCode from 'qrcode';
import { CARS } from '../../../shared/cars.js';
import { MAX_PEOPLE } from '../../../shared/room.js';
import { h } from '../app/dom.js';
import { icons } from '../app/icons.js';
import { ROOT } from '../app/root.js';
import { S, hosting, pinText, prefs } from '../app/state.js';
import { T } from '../app/theatre.js';
import { net, quit } from '../app/session.js';
import { btn, show, toast } from '../app/widgets.js';
import { carPicker } from './car-picker.js';
import { racePicker } from './arena-picker.js';
import { corner } from './home.js';

let info = null;
/** The address other people open. A room on this computer is reached by its address in the home network. */
async function invite(pin) {
  info ??= await fetch(`${ROOT}api/info`)
    .then((r) => r.json())
    .catch(() => ({}));
  const u = new URL(info.publicUrl || ROOT);
  if (!info.publicUrl && info.lan && /^(localhost|127\.|\[::1\])/.test(u.host)) u.hostname = info.lan;
  u.search = `?pin=${pin}`;
  return u.href;
}
let car = null,
  code = null,
  forPin = '';

export function lobby() {
  const r = S.room,
    host = hosting();
  T.garage?.frameFor({ x: innerHeight < 500 ? -0.46 : -0.3, y: 0.16, far: innerHeight < 500 ? 9.6 : 8.4, tall: 0.6 });
  if (forPin !== r.pin || !car) {
    forPin = r.pin;
    car = carPicker((id, paint) => net.send({ k: 'me', car: id, paint }));
    code = h('img.qr', { alt: 'QR code that opens this room', width: 132, height: 132 });
    invite(r.pin).then((url) => {
      code.dataset.url = url;
      QRCode.toDataURL(url, { margin: 1, width: 264, color: { dark: '#0b0c10', light: '#f4f2ec' } }).then(
        (d) => (code.src = d),
      );
    });
  }
  const copy = async () => {
    const url = code.dataset.url ?? location.href;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches)
        await navigator.share({ title: 'Apex Five', url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch (e) {
      if (e.name !== 'AbortError') toast(url, 8000);
    }
  };
  const seat = (i) => {
    const p = r.people[i];
    if (!p) return h('li.free', null, h('i'), h('span', null, r.cfg.bots ? 'Free, or a bot' : 'Free'));
    return h(
      'li',
      { class: p.away ? 'away' : '' },
      h('i', { style: `background:${CARS[p.car].paints[p.paint]}` }),
      h(
        'span',
        null,
        p.name,
        p.id === S.you ? h('em', null, 'you') : null,
        p.id === r.host ? h('em', null, 'host') : null,
        h('small', null, p.away ? 'Connection lost' : CARS[p.car].name),
      ),
      host && p.id !== S.you
        ? h('button.icon', {
            type: 'button',
            'aria-label': `Remove ${p.name}`,
            html: icons.close,
            onclick: () => net.send({ k: 'kick', id: p.id }),
          })
        : null,
    );
  };
  const set = (part) => {
    for (const [k, v] of Object.entries(part)) if (k !== 'bots') prefs[k] = v;
    net.send({ k: 'cfg', ...part });
  };
  const enough = r.cfg.bots || r.people.filter((p) => !p.away).length > 1;
  const scroll = document.querySelector('.panel')?.scrollTop ?? 0;
  const panel = h(
    'section.panel',
    { 'aria-label': 'Room' },
    h(
      'div.invite',
      null,
      code,
      h(
        'div',
        null,
        h('small', null, 'Room PIN'),
        h('strong', null, pinText(r.pin)),
        h('button.link', { type: 'button', onclick: copy }, h('span', { html: icons.copy }), 'Share the link'),
      ),
    ),
    h(
      'ul.people',
      { 'aria-label': `${r.people.length} of ${MAX_PEOPLE} people` },
      Array.from({ length: MAX_PEOPLE }, (_, i) => seat(i)),
    ),
    racePicker(r.cfg, set, { locked: !host }),
    host
      ? btn('Start the race', () => net.send({ k: 'start' }), 'go', { disabled: !enough })
      : h('p.wait', { role: 'status' }, `${r.people.find((p) => p.id === r.host)?.name ?? 'The host'} starts the race`),
  );
  show('lobby', corner({}, h('button.icon.text-key', { type: 'button', onclick: quit }, 'Leave')), car, panel);
  panel.scrollTop = scroll;
}
