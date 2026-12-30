// Small pieces every screen uses.
import { $, h } from './dom.js';
import { icons } from './icons.js';
import { S } from './state.js';

export const ui = () => $('#ui');
/** Replaces the screen. */
export function show(name, ...kids) {
  S.screen = name;
  document.body.dataset.screen = name;
  ui().replaceChildren(...kids.flat().filter(Boolean));
}
export const btn = (text, onclick, cls = '', more = {}) =>
  h('button.btn', { type: 'button', class: cls, onclick, ...more }, text);
let timer;
export function toast(text, ms = 3600) {
  clearTimeout(timer);
  $('.toast')?.remove();
  if (!text) return;
  document.body.append(h('div.toast', { role: 'status' }, text));
  timer = setTimeout(() => $('.toast')?.remove(), ms);
}
/** A window in the middle. Returns a function that closes it. */
export function dialog(title, body, { onclose, wide = false } = {}) {
  $('dialog')?.close();
  const d = h('dialog', { class: wide ? 'wide' : '', 'aria-label': title });
  const close = () => d.close();
  d.append(
    h(
      'header',
      null,
      h('h2', null, title),
      h('button.icon', { type: 'button', 'aria-label': 'Close', html: icons.close, onclick: close }),
    ),
    body,
  );
  d.addEventListener('close', () => {
    d.remove();
    onclose?.();
  });
  d.addEventListener('click', (e) => e.target === d && close());
  document.body.append(d);
  d.showModal();
  return close;
}
/** A row of choices where one is on. options: [[value, text]]. */
export function choice(label, options, value, set, { disabled = false } = {}) {
  const box = h('div.choice', { role: 'radiogroup', 'aria-label': label });
  const draw = () => {
    for (const b of box.children) b.setAttribute('aria-checked', String(b.dataset.v === String(value)));
  };
  for (const [v, text] of options)
    box.append(
      h(
        'button',
        { type: 'button', role: 'radio', disabled, 'data-v': String(v), onclick: () => ((value = v), draw(), set(v)) },
        text,
      ),
    );
  draw();
  return h('div.row', null, h('span', null, label), box);
}
export function loading(text) {
  let el = $('.loading');
  if (text === null) {
    el?.classList.add('gone');
    setTimeout(() => el?.remove(), 350);
    return;
  }
  if (!el || el.classList.contains('gone')) {
    el?.remove();
    el = h('div.loading', { role: 'status' }, h('b'), h('div.bar', null, h('i')));
    document.body.append(el);
  }
  if (text !== undefined) el.firstChild.textContent = text;
}
export function progress(v) {
  const i = $('.loading .bar i');
  if (i) i.style.transform = `scaleX(${v})`;
}

/** Your level and how far into the next one. from: where it was before the race. */
export function levelBar(to, from = to) {
  const share = (l) => (l.have / l.need).toFixed(3),
    up = to.level > from.level;
  return h(
    'div.level',
    { style: `--from:${up ? 0 : share(from)};--to:${share(to)}` },
    h('span', null, up ? `Level ${to.level} reached` : `Level ${to.level}`),
    h('i', { role: 'img', 'aria-label': `${to.have} of ${to.need} points to the next level` }),
  );
}
