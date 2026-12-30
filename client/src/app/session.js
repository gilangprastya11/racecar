// Every message from the room arrives here and changes what you see.
import { Net } from './net.js';
import { $, h } from './dom.js';
import { played } from './played.js';
import { S, isTouch, prefs } from './state.js';
import { T, prepare, startPlay, stopPlay } from './theatre.js';
import { loading, toast } from './widgets.js';
import { Controls } from '../play/controls.js';
import { touchPad, watchPad } from '../play/touch-pad.js';
import { music } from '../sound/music.js';
import { sound } from '../sound/sound.js';
import { home } from '../screens/home.js';
import { lobby } from '../screens/lobby.js';
import { podium } from '../screens/podium.js';
import { Photo } from '../play/photo.js';
import { raceMenu } from '../screens/menu.js';

const ERRORS = {
  'no-room': 'No room has that PIN. Check it and try again.',
  'slow-down': 'Too many tries. Wait a minute, then enter the PIN again.',
  full: 'That room is full. It holds 5 people.',
  busy: 'Too many rooms right now. Try again in a minute.',
};
let early = null, // messages that arrive while the race is loading
  controls = null,
  round = 0,
  photo = null; // photo mode, while it is open

export const net = new Net((m) => {
  switch (m.k) {
    case 'welcome':
      Object.assign(S, { you: m.you, pin: m.pin, room: m.room, result: m.result });
      $('.offline')?.remove();
      if (!S.solo) history.replaceState(null, '', `?pin=${m.pin}`);
      if (m.race) enterRace(m.race);
      else if (!S.solo) route();
      stayAwake();
      break;
    case 'room': {
      const was = S.room?.stage;
      S.room = m.room;
      if (m.room.stage === 'race') break; // the race message follows
      if (m.room.stage !== was || S.screen === 'lobby' || S.screen === 'podium') route();
      break;
    }
    case 'race':
      S.result = null;
      enterRace(m.race);
      break;
    case 's':
      if (early) early.push(m);
      else T.play?.feed(m);
      break;
    case 'result':
      S.result = m.result;
      break;
    case 'honk':
      T.play?.honk(m.id);
      break;
    case 'notice':
      toast(m.text, 6000);
      break;
    case 'offline':
      if (!$('.offline'))
        document.body.append(
          h('div.offline', { role: 'alert' }, 'Connection lost. Reconnecting, your place is saved.'),
        );
      break;
    case 'kicked':
      quit();
      toast('The host removed you from the room.');
      break;
    case 'replaced':
      quit();
      toast('This place is now open in another tab.');
      break;
    case 'error':
      quit();
      toast(ERRORS[m.code] ?? 'Something went wrong. Try again.', 5000);
      break;
    default:
  }
});

async function enterRace(race) {
  const mine = ++round;
  early = [];
  $('dialog')?.close();
  music.rest();
  try {
    const play = await startPlay({
      race,
      you: S.you,
      send: (m) => net.send(m),
      late: () => net.late,
      rate: S.solo ? 30 : 20,
      controls: (controls ??= new Controls(act)),
      sound,
      act,
      calm: !!prefs.calm,
      help: prefs.help,
      brakes: !!prefs.brakes,
      lineShown: prefs.line,
      camera: prefs.camera,
      solo: net.solo,
      ghost: !!prefs.ghost,
    });
    if (mine !== round) return;
    controls.touch = null;
    controls.off = false;
    if (isTouch())
      play.hud.el.append(
        play.own
          ? touchPad({ controls, autoGas: !!prefs.autoGas, buttons: !!prefs.arrows, rewind: !!net.solo, act })
          : watchPad(act),
      );
    document.body.classList.toggle('touch', isTouch());
    const waiting = early ?? [];
    early = null;
    sound.start(race.arena, T.stage.quality.id === 'low');
    for (const m of waiting) play.feed(m);
    net.send({ k: 'ready' });
    if (play.own) played();
  } catch (e) {
    if (mine !== round) return;
    console.error(e);
    loading(null);
    early = null;
    toast('The track could not be loaded. Check your connection and try again.', 6000);
    quit();
  }
}
/** Alone, the menu stops the race. With others it goes on. */
function hold(on) {
  if (!net.solo || !T.play) return;
  net.solo.paused = T.play.paused = on;
  T.play.clock.hold(on);
  sound.hold(on);
}
/** Things you do with one key or button during a race. */
function act(name) {
  const { play } = T;
  if (!play || photo || S.screen !== 'race') return;
  if (name === 'camera') prefs.camera = play.cam.next();
  else if (name === 'skip') {
    if (!play.finish?.everybody) return;
    net.send({ k: 'skip' });
    play.finish.skipped();
  } else if (name === 'reset') play.reset();
  else if (name === 'honk') net.send({ k: 'honk' });
  else if (name === 'menu' && !$('dialog')) {
    controls.off = true;
    hold(true);
    const on = () => {
      controls.off = S.screen !== 'race';
      hold(false);
    };
    raceMenu(on, play.own && net.solo ? () => (photo = new Photo(play, () => ((photo = null), on()))) : null);
  }
}
function route() {
  if (!S.room) return home();
  if (S.room.stage === 'race') return;
  round++;
  early = null;
  loading(null);
  $('dialog')?.close();
  if (controls) controls.off = true; // the keys belong to the page now
  music.back();
  if (S.room.stage === 'podium' && S.result) {
    // the race goes on behind the result
    T.play?.roam();
    sound.far(true);
    return podium();
  }
  stopPlay();
  sound.stop();
  if (S.solo) return quit();
  prepare(S.room.cfg.arena).catch(() => {}); // be ready before the host starts
  return lobby();
}
/** Leaves the room and goes home. */
export function quit() {
  round++;
  early = null;
  photo?.close();
  net.leave();
  loading(null);
  $('dialog')?.close();
  $('.offline')?.remove();
  stopPlay();
  if (controls) controls.off = true;
  sound.stop();
  music.back();
  Object.assign(S, { room: null, you: null, pin: '', result: null, solo: false });
  history.replaceState(null, '', location.pathname);
  lock?.release?.();
  lock = null;
  home();
}
export function raceAlone(cfg) {
  S.solo = true;
  S.screen = 'race'; // the result is left behind; its page would take the new room for the way home
  net.alone({ name: prefs.name || 'You', car: prefs.car, paint: JSON.parse(prefs.paints)[prefs.car] ?? 0, cfg });
}

let lock = null;
async function stayAwake() {
  try {
    lock ??= await navigator.wakeLock?.request('screen');
    lock?.addEventListener('release', () => (lock = null));
  } catch {
    /* not everywhere */
  }
}
document.addEventListener('visibilitychange', () => !document.hidden && S.room && stayAwake());
