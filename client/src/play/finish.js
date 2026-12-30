// What happens after the finish line: the race stays on the screen, your place appears over it,
// and the car drives on by itself until the result comes in.
import { h } from '../app/dom.js';
import { Confetti } from '../effects/confetti.js';
import { FinishCamera } from './finish-camera.js';
import { nth, time } from './hud.js';

const RIDE = 1.1, // seconds the race camera goes on after the line
  CARD = 4.6; // seconds the place stays in the picture
const list = new Intl.ListFormat('en', { type: 'conjunction' });

export class Finish {
  /** play: the Play it belongs to. */
  constructor(play) {
    this.play = play;
    this.t = 0;
    this.far = 0;
    this.camera = new FinishCamera(play.cam, play.track, play.calm);
    document.body.classList.add('finished');
  }
  /** You are over the line. */
  place(place, seconds, best) {
    const { hud, world, calm, stage, own } = this.play;
    this.card = h(
      'div.finish-card',
      { role: 'status' },
      h('b', null, place === 1 ? 'You win' : `${nth(place)} place`),
      h('span', null, h('small', null, 'Time'), time(seconds)),
      best ? h('span', null, h('small', null, 'Best lap'), time(best)) : null,
    );
    hud.el.append(this.card);
    if (place === 1 && !calm) this.confetti = new Confetti(world, own.body.s, stage.quality.id === 'low' ? 0.5 : 1);
  }
  /** Nobody waits any longer for people who are still driving. */
  timeUp() {
    this.play.hud.say('Time is up', 3000);
  }
  /** Everybody has finished: from now on you can go to the result. */
  last() {
    this.everybody = true;
  }
  _button() {
    if (this.button) return;
    const { hud, act } = this.play;
    this.button = h('button.btn.skip', { type: 'button', onclick: () => act('skip') }, 'See the result');
    hud.el.append(this.button);
    this.button.focus({ preventScroll: true }); // Enter works at once
  }
  skipped() {
    if (!this.button) return;
    this.button.disabled = true;
    this.button.textContent = 'Waiting for the others';
  }
  /** Who is still driving. */
  _waiting() {
    const { entries, rivals, hud } = this.play,
      names = [...entries.values()].filter((e) => !e.bot && !e.done && rivals.has(e.id)).map((e) => e.name),
      text = names.length ? `Waiting for ${list.format(names)}` : '';
    if (text === this.said) return;
    this.said = text;
    hud.say(text, text ? 0 : 1);
  }
  /** The result is shown: the car makes room for it. */
  showResult() {
    const tall = innerWidth < 760 && innerHeight > innerWidth;
    this.camera.makeRoom(tall ? 0 : 0.19, tall ? 0.29 : 0);
    this.result = true;
  }
  update(dt, p) {
    this.t += dt;
    this.far += Math.hypot(p.vx, p.vz) * dt;
    this.confetti?.update(dt, this.far);
    if (this.card && this.t > CARD) {
      this.card.classList.add('gone');
      this.card = null;
    }
    if (this.result) return;
    if (this.everybody && this.t > 1.6) this._button();
    if (!this.everybody && !this.card) this._waiting();
  }
  /** Returns whether the race camera should still be used. */
  get riding() {
    return this.t < RIDE && !this.result;
  }
  dispose() {
    this.camera.dispose();
    this.confetti?.dispose();
    document.body.classList.remove('finished');
  }
}
