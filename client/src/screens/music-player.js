// Music on or off, the name of the track, and the next one.
import { h } from '../app/dom.js';
import { icons } from '../app/icons.js';
import { music } from '../sound/music.js';

/** small: only the button for on and off. */
export function musicPlayer({ small = false } = {}) {
  const key = h('button.icon', { type: 'button', onclick: () => music.toggle() }),
    name = small ? null : h('span.track', { 'aria-live': 'off' }),
    next = small
      ? null
      : h('button.icon', {
          type: 'button',
          'aria-label': 'Next track',
          title: 'Next track',
          html: icons.next,
          onclick: () => music.next(),
        }),
    el = h('div.music', { role: 'group', 'aria-label': 'Music' }, name, next, key);
  const draw = () => {
    if (drawn && !el.isConnected) return void music.changed.delete(draw);
    // before the first press the music is on, but the browser keeps it quiet
    const on = music.on && (music.playing || !music.pressed);
    key.innerHTML = on ? icons.sound : icons.mute;
    key.setAttribute('aria-label', on ? 'Music off' : 'Music on');
    key.title = on ? 'Music off' : 'Music on';
    el.classList.toggle('playing', music.playing);
    if (name) name.replaceChildren(h('b', null, music.track.name), ` ${music.track.by}`);
  };
  let drawn = false;
  draw();
  drawn = true;
  music.changed.add(draw);
  return el;
}
