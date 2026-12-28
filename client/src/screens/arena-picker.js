// Choosing where to race, how long, and against whom.
import { ARENAS, ARENA_IDS } from '../../../shared/arenas.js';
import { h } from '../app/dom.js';
import { ROOT } from '../app/root.js';
import { choice } from '../app/widgets.js';

const LEVELS = [
  ['easy', 'Easy'],
  ['medium', 'Medium'],
  ['hard', 'Hard'],
];
/** cfg: { arena, laps, level, bots }. set(part) is called with what changed. locked: only show it. */
export function racePicker(cfg, set, { locked = false, solo = false } = {}) {
  const cards = h(
    'div.arenas',
    { role: 'radiogroup', 'aria-label': 'Track' },
    ARENA_IDS.map((id) =>
      h(
        'button.arena',
        {
          type: 'button',
          role: 'radio',
          disabled: locked && id !== cfg.arena,
          'aria-checked': String(id === cfg.arena),
          onclick: () => {
            if (locked) return;
            for (const c of cards.children) c.setAttribute('aria-checked', String(c.dataset.id === id));
            set({ arena: id });
          },
          'data-id': id,
        },
        h('img', {
          src: `${ROOT}assets/arenas/${id}.webp`,
          alt: '',
          loading: 'lazy',
          width: 320,
          height: 180,
          draggable: false,
        }),
        h('b', null, ARENAS[id].name),
        h('small', null, ARENAS[id].place),
      ),
    ),
  );
  return h(
    'div.race-picker',
    null,
    cards,
    h(
      'div.rows',
      null,
      choice(
        'Laps',
        [1, 2, 3, 5].map((n) => [n, String(n)]),
        cfg.laps,
        (laps) => set({ laps }),
        { disabled: locked },
      ),
      solo
        ? null
        : choice(
            'Empty places',
            [
              [true, 'Bots'],
              [false, 'Nobody'],
            ],
            cfg.bots,
            (bots) => set({ bots }),
            { disabled: locked },
          ),
      choice('Bots drive', LEVELS, cfg.level, (level) => set({ level }), { disabled: locked }),
    ),
  );
}
