// For the test tools only: a driver that steers for you, and numbers to look at. Not in the built game.
import { Bot } from '../../../shared/bots.js';
import { net } from './session.js';
import { S, prefs } from './state.js';
import { T } from './theatre.js';
import { music } from '../sound/music.js';
import { sound } from '../sound/sound.js';

const game = { T, S, net, prefs, sound, music };
/** Lets a bot turn the wheel of your car, through the same way as the keys. */
game.drive = (level = 'medium') => {
  const { play } = T,
    bot = new Bot(play.own.body, level, 7);
  play.own.help.set('off'); // the bot knows how to drive
  play.controls.read = (dt) => {
    bot.drive([], dt);
    return { ...bot.input };
  };
};
let times = [];
let last = 0;
const tick = (now) => {
  if (last) times.push(now - last);
  if (times.length > 300) times.shift();
  last = now;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
game.report = () => {
  const { play, stage } = T,
    b = play?.own?.body,
    sorted = [...times].sort((x, y) => x - y);
  return {
    t: play && +play.clock.t.toFixed(2),
    kmh: b && Math.round(b.speed * 3.6),
    s: b && Math.round(b.s),
    lat: b && +b.lat.toFixed(1),
    lap: play?.lap,
    done: play?.finished,
    order: play?.order.map((c) => `${c.name} ${Math.round(c.gap)}`).join(', '),
    ms: +(sorted[sorted.length >> 1] ?? 0).toFixed(1),
    slow: +(sorted[Math.floor(sorted.length * 0.98)] ?? 0).toFixed(1),
    calls: stage.renderer.info.render.calls,
    quality: stage.quality.id,
  };
};
window.__game = game;
