// The one canvas: shows the garage or a race, and keeps one arena ready.
import { Stage } from '../render/stage.js';
import { Garage } from '../world/garage.js';
import { World } from '../world/world.js';
import { Play } from '../play/play.js';
import { $ } from './dom.js';
import { S, paintFor, prefs } from './state.js';
import { loading, progress } from './widgets.js';

export const T = { stage: null, garage: null, play: null };
let world = null, // the arena that is ready
  coming = null, // { id, wait }
  last = 0;

export function openTheatre() {
  T.stage = new Stage($('canvas'), prefs.quality);
  T.stage.onLost = () => document.body.classList.add('lost');
  T.garage = new Garage(T.stage.renderer, T.stage.quality);
  T.stage.show(T.garage);
  showCar();
  const fit = () => T.stage.resize();
  new ResizeObserver(fit).observe(T.stage.canvas);
  requestAnimationFrame(frame);
}
export const showCar = (id = prefs.car, paint = paintFor(id), plate = prefs.name) =>
  T.garage.show(id, paint, plate).catch((e) => console.warn('car', e));

function frame(now) {
  requestAnimationFrame(frame);
  const ms = last ? now - last : 16;
  last = now;
  const dt = Math.min(0.1, ms / 1000);
  try {
    if (T.play) T.play.frame(dt);
    else {
      T.stage.speed = 0;
      T.stage.render(dt);
    }
  } catch (e) {
    console.error(e);
  }
  if (!document.hidden && !$('.loading')) T.stage.measure(ms);
}

/** Builds an arena ahead of time. Only one is kept, so that phones have enough memory. */
export function prepare(id, say = () => {}) {
  if (coming?.id === id) {
    coming.says.push(say);
    return coming.wait;
  }
  const says = [say],
    w = new World(T.stage.renderer, id, T.stage.quality),
    before = coming?.wait;
  const wait = (async () => {
    await before?.catch(() => {});
    if (coming?.wait !== wait && coming) throw new Error('another arena was chosen');
    world?.dispose();
    world = null;
    await w.build((v) => says.forEach((f) => f(v)));
    world = w;
    return w;
  })();
  coming = { id, wait, says };
  wait.catch(() => coming?.wait === wait && (coming = null));
  return wait;
}
/** Shows a race. o: what Play needs besides the world. */
export async function startPlay(o) {
  stopPlay();
  const { race } = o;
  loading('Loading the track');
  progress(0.05);
  const w = await prepare(race.arena, (v) => progress(v * 0.9));
  const play = await Play.make({ ...o, stage: T.stage, world: w });
  progress(0.92);
  await T.stage.warm();
  T.play = play;
  $('#ui').replaceChildren(play.hud.el);
  S.screen = 'race';
  document.body.dataset.screen = 'race';
  // the first pictures make the graphics card prepare everything; nobody should see that stutter
  for (let i = 0; i < 3; i++) {
    play.frame(0.004);
    progress(0.93 + i * 0.03);
    await new Promise((ok) => setTimeout(ok, 0));
  }
  loading(null);
  return play;
}
/** Back to the garage. */
export function stopPlay() {
  if (!T.play) return;
  T.play.dispose();
  T.play = null;
  T.stage.show(T.garage);
}
/** Another picture quality: everything is made again. */
export const reload = () => location.reload();
