// A race on the screen: puts the world, the cars, the cameras and the display together, once per frame.
import * as THREE from 'three';
import { CARS } from '../../../shared/cars.js';
import { COUNTDOWN, LAST, LATE } from '../../../shared/race.js';
import { scored } from '../app/records.js';
import { loadCar } from '../cars/model.js';
import { Bits } from '../effects/bits.js';
import { Puffs } from '../effects/puffs.js';
import { DrivingLine } from '../effects/driving-line.js';
import { SkidMarks } from '../effects/skid-marks.js';
import { SURFACES } from '../effects/surfaces.js';
import { Loose } from '../world/loose/loose.js';
import { CarView } from './car-view.js';
import { ChaseCamera } from './cameras.js';
import { Clock } from './clock.js';
import { Finish } from './finish.js';
import { Ghost } from './ghost.js';
import { Hud, nth, time } from './hud.js';
import { OwnCar } from './own-car.js';
import { Rewind } from './rewind.js';
import { Rival } from './rival.js';
import { Rumble } from './rumble.js';
import { SkillShow } from './skill-show.js';
import { FILM_ENDS, StartFilm, warmUp } from './start-film.js';
import { Timing } from './timing.js';

const inScene = (o) => {
  while (o.parent) o = o.parent;
  return o.isScene;
};
const paintOf = (c) => CARS[c.car].paints[c.paint] ?? CARS[c.car].paints[0];

export class Play {
  /** o: { stage, world, race (from the server), you, send, controls, sound, act, calm, late(): seconds a message takes, rate, solo (the race on this device, or null), ghost } */
  static async make(o) {
    const { stage, race, you } = o,
      low = stage.quality.lowCars;
    const files = new Map(
      await Promise.all(
        race.cars.map(async (c) => [
          c.id,
          await loadCar(c.car, low && !(c.id === you && stage.quality.id === 'medium')),
        ]),
      ),
    );
    const mine = race.cars.find((c) => c.id === you);
    if (o.solo && o.ghost && mine) files.set('ghost', await loadCar(mine.car, true));
    return new Play(o, files);
  }
  constructor(o, files) {
    Object.assign(this, o);
    const { stage, world, race, you } = o,
      { quality } = stage;
    this.track = world.track;
    this.clock = new Clock(race.t);
    this.laps = race.laps;
    this.entries = new Map(race.cars.map((c) => [c.id, { ...c, color: paintOf(c) }]));
    this.surface = SURFACES[race.arena];
    this.puffs = new Puffs(world, Math.round(1500 * quality.smoke));
    this.sparks = new Puffs(world, 260, true);
    this.bits = new Bits(world, quality.id === 'low' ? 260 : 900);
    this.loose = new Loose(world, {
      bits: this.bits,
      puffs: this.puffs,
      on: (...hit) => this._knocked(...hit),
    });
    this.marks = new SkidMarks(world, quality.id === 'low' ? 900 : 2600, this.surface.mark);
    this.views = new Map();
    this.rivals = new Map();
    for (const c of race.cars) {
      if (c.left) continue;
      const own = c.id === you,
        view = new CarView(c.car, {
          world,
          scene: files.get(c.id),
          paint: paintOf(c),
          plate: c.name,
          own,
          simple: quality.simplePaint || (!own && quality.id !== 'high'),
          puffs: this.puffs,
          sparks: this.sparks,
          bits: this.bits,
          marks: this.marks,
          surface: this.surface,
        });
      view.key = c.id;
      this.views.set(c.id, view);
      if (own) this.own = new OwnCar(c, this.track, o.help, o.brakes);
      else this.rivals.set(c.id, new Rival(c, this.track));
    }
    if (this.own) this.line = new DrivingLine(world, this.own.body, o.lineShown ?? 'full');
    const mine = this.entries.get(you);
    this.lap = mine?.lap ?? 0;
    this.since = mine?.since ?? 0;
    this.best = mine?.best ?? 0;
    this.finished = mine?.done ?? 0;
    this.cam = new ChaseCamera(stage.camera, this.track, { calm: o.calm });
    this.cam.view = o.camera ?? 'chase';
    this.hud = new Hud({
      track: this.track,
      laps: this.laps,
      you,
      cars: race.cars,
      act: o.act,
      electric: mine && CARS[mine.car].electric,
    });
    this.film = new StartFilm(this.cam, this.track, o.calm);
    this.world.crowd.flashes.points.visible = !o.calm;
    const { name, place } = this.track.arena;
    if (race.t < FILM_ENDS) this.hud.title(name, place, this.laps);
    if (this.own) {
      this.skills = new SkillShow(this.track, this.hud.el, (e) => o.sound.skill(e));
      this.rumble = new Rumble();
      this.timing = new Timing({
        track: this.track,
        arena: race.arena,
        car: mine.car,
        paint: mine.paint,
        hud: this.hud,
        sound: o.sound,
        world,
      });
      if (this.lap > 1) this.timing.begin(this.lap, this.since);
      if (o.solo) this.rewind = new Rewind(this, o.solo);
      if (files.has('ghost')) this.ghostCar = new Ghost(world, race.arena, mine.car, files.get('ghost'));
    }
    if (stage.probe && this.own) this.views.get(you).model.materials.paint.envMap = stage.probe.target.texture;
    this.sinceSend = 0;
    this.last = null;
    this.watch = null; // whose car you see when you came in during the race
    this.order = [];
    this._order(race.cars.map((c) => [c.id, 0, c.far]));
    world.startLamps(0);
    this.finish = null; // from the finish on: see finish.js
    if (this.finished || race.show) this._relax();
    if (race.show) this.finish.last();
    stage.show(world);
    this.warm = false;
  }

  // ------------------------------------------------------------- news from the server
  feed(m) {
    this.waiting = !!m.wait; // somebody is still loading
    if (m.wait) this.clock.set(m.t);
    else if (m.t !== undefined) this.clock.hear(m.t, this.late());
    for (const c of m.c ?? []) this.rivals.get(c[0])?.news(c[1], c.slice(3));
    if (m.c) {
      this._order(m.c);
      for (const id of [...this.rivals.keys()]) if (!m.c.some((c) => c[0] === id)) this._gone(id);
    }
    for (const e of m.ev ?? []) this._event(e, m.t);
  }
  _gone(id) {
    this.rivals.delete(id);
    this.views.get(id)?.dispose();
    this.views.delete(id);
    this.hud.untag(id);
  }
  _order(list) {
    const far = new Map(list.map((c) => [c[0], c[2]]));
    const all = [...this.entries.values()].filter((e) => far.has(e.id) || e.done);
    all.sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : far.get(b.id) - far.get(a.id)));
    const lead = Math.max(...all.map((e) => far.get(e.id) ?? 0));
    this.order = all.map((e) => ({
      id: e.id,
      name: e.name,
      color: e.color,
      done: e.done,
      gap: lead - (far.get(e.id) ?? lead),
    }));
  }
  _event(e, t) {
    const { hud, sound, you } = this;
    if (e.e === 'count') {
      hud.shout(String(e.n), 'count');
      sound.beep(false);
    } else if (e.e === 'go') {
      hud.shout('Go', 'go');
      setTimeout(() => hud.shout(''), 900);
      sound.beep(true);
      this.lap = Math.max(1, this.lap);
    } else if (e.e === 'lap') {
      const c = this.entries.get(e.id);
      if (c && (!c.best || e.time < c.best)) c.best = e.time;
      if (e.id !== you) return;
      this.lap = e.lap + 1;
      this.since = e.at ?? t;
      const record = !this.best || e.time < this.best,
        ever = this.timing?.over(e.time, this.since); // against every race before
      this.ghostCar?.begin(this.lap);
      if (record) this.best = e.time;
      if (this.lap === this.laps)
        hud.say(`Final lap. ${ever ? 'New record' : 'Last one'} ${time(e.time)}`, 3200, 'hot');
      else if (this.lap < this.laps)
        hud.say(`${ever ? 'New record' : record && e.lap > 1 ? 'Best lap' : `Lap ${e.lap}`} ${time(e.time)}`, 3000);
      sound.ding();
    } else if (e.e === 'finish') {
      const c = this.entries.get(e.id);
      if (c) c.done = e.time;
      if (e.id === you) {
        this.finished = e.time;
        hud.shout('');
        hud.say('', 1);
        sound.finish(e.place);
        this._relax();
        this._score(e.place);
        this.finish.place(e.place, e.time, this.laps > 1 ? this.best : 0);
      } else if (c && !this.finished) hud.say(`${c.name} finished ${nth(e.place)}`, 2400);
    } else if (e.e === 'show') {
      const late = this.own && !this.finished;
      this._relax();
      if (late) {
        this._score(this.order.findIndex((c) => c.id === you) + 1);
        this.finish.timeUp();
      }
      this.finish.last();
    }
  }
  /** The driving is over: the car goes on by itself. */
  _relax() {
    this.skillPoints ??= this.skills?.close() ?? 0;
    this.own?.relax();
    this.finish ??= new Finish(this);
  }
  /** What this race was worth, for the result page. */
  _score(place) {
    this.gain ??= scored({ arena: this.race.arena, skill: this.skillPoints, place, laps: this.laps });
  }
  /** The result is on the screen. No news comes from now on, so every car drives by itself behind it. */
  roam() {
    this._relax();
    this.roaming = true;
    let seed = 1;
    for (const r of this.rivals.values()) r.letGo(this.clock.t, seed++);
    this.finish.showResult();
  }
  honk(id) {
    this.sound.horn(id, this.views.get(id)?.pose, id === this.you);
  }

  // ------------------------------------------------------------- every frame
  /** Returns the pose of your car. */
  frame(dt) {
    if (this.paused) return this._draw(0);
    const back = !!this.rewind?.run(dt, this.controls.back),
      t = this.waiting ? -COUNTDOWN : this.clock.t,
      held = t < 0,
      { own, stage, controls, hud, sound } = this;
    const cars = [...this.rivals.values()].map((r) => r.body);
    if (this.roaming && own) cars.push(own.body);
    for (const r of this.rivals.values()) r.update(back ? 0 : dt, t, cars);
    const me = own ? own.body : null;
    const input = own ? controls.read(dt, me.speed) : null;
    if (own && t < -1.6) input.throttle = Math.max(input.throttle, warmUp(t, 2, 0));
    if (own && !back) {
      own.update(
        dt,
        input,
        held,
        [...this.rivals.values()].map((r) => r.body),
      );
      this.sinceSend += dt;
      if (this.sinceSend >= 1 / this.rate && !held && !this.roaming) {
        this.sinceSend = Math.min(this.sinceSend - 1 / this.rate, 0.05);
        this.send({ k: 'st', s: own.state() });
      }
    }
    const poses = new Map();
    for (const [id, r] of this.rivals) poses.set(id, r.pose());
    if (own) poses.set(own.id, own.pose());
    for (const [id, p] of poses) this.views.get(id).update(dt, p);
    const chosen = own?.id ?? this.watch ?? this.order[0]?.id,
      id = poses.has(chosen) ? chosen : poses.keys().next().value,
      p = poses.get(id);
    if (!p) return;
    this.pose = p;
    this.seen = id;
    if (!own) this._watching(id);
    if (own?.bump > 0.02 && !back) this._bump(dt, own, p);
    if (own && !this.finish && !held && !back) {
      this.timing.update(dt, t, p);
      this.skills.update(
        dt,
        t,
        own,
        p,
        [...this.rivals.values()].map((r) => r.body),
      );
      this.rewind?.record();
    }
    this.ghostCar?.update(dt, this.finish ? -1 : t - this.since, p);
    if (own) this.rumble.update(dt, p, this.finish || back ? null : controls.pad);
    this._camera(dt, t, p);
    if (held || back) this.loose.update(back ? 0 : dt, [], stage.camera);
    else this._loose(dt, poses);
    this.puffs.update(dt);
    this.bits.update(dt);
    this.sparks.update(dt);
    this._lamps(t);
    // the display
    hud.update({
      speed: p.speed,
      rpm: p.rpm,
      gear: p.gear,
      lap: this.lap,
      laps: this.laps,
      t: this.finished || t,
      best: this.best,
    });
    this.tick = (this.tick ?? 0) + dt;
    if (this.tick > 0.12) {
      this.tick = 0;
      hud.setOrder(this.order);
      const dots = this.order
        .filter((o) => poses.has(o.id))
        .map((o) => ({ id: o.id, color: o.color, x: poses.get(o.id).x, z: poses.get(o.id).z }));
      hud.drawMap(dots.sort((a, b) => (a.id === this.you) - (b.id === this.you)));
    }
    document.body.classList.toggle('film', t < FILM_ENDS);
    hud.ends(own && !this.finish ? this._timeLeft(t) : null);
    if (own && !this.finish) this._warn();
    this.line?.update(!this.finish && t >= FILM_ENDS);
    hud.assist(!!own && !this.finish && !held && own.help.braking > 0.4);
    this._tags(poses, p);
    // the streaks of speed belong to the camera behind the car
    const rush = this.finish && !this.finish.riding ? 0 : this.calm ? 0.25 : 1;
    stage.speed = Math.max(0, (p.speed - 28) / 62) * rush;

    if (!back)
      sound.update(dt, {
        own: own ? p : null,
        camera: stage.camera,
        cars: [...poses].map(([id, q]) => ({ id, car: this.entries.get(id).car, pose: q, own: id === this.you })),
        crowd: this.world.crowd,
        held,
      });
    this._draw(dt);
    return p;
  }
  /** The picture as a file, for photo mode. */
  picture() {
    return this.stage.picture(() => this._draw(0));
  }
  _draw(dt) {
    const view = this.own && this.views.get(this.own.id);
    this.stage.render(
      dt,
      view
        ? { at: view.group.position.clone().setY(view.group.position.y + 0.8), hide: [view.group, this.line.mesh] }
        : null,
    );
  }
  _watching(id) {
    this.watch = id; // stays with this car when somebody overtakes it
    this.hud.watching(this.entries.get(id).name);
    if (this.told || this.waiting) return;
    this.told = true;
    this.hud.say('You drive in the next race', 6000);
  }
  /** Cones, hay bales and other things that cars knock over. */
  _loose(dt, poses) {
    const { own } = this,
      cars = [...poses]
        .filter(([, q]) => !q.ghost)
        .map(([id, q]) => ({ ...q, own: id === own?.id, size: CARS[this.entries.get(id).car].size }));
    const { names, slow } = this.loose.update(dt, cars, this.stage.camera);
    if (!slow || this.finish) return;
    own.body.vx *= 1 - slow;
    own.body.vz *= 1 - slow;
    for (const n of names) this.skills.smash(n);
  }
  _knocked(kind, fast, item, own) {
    this.sound.knock(kind.sound, fast, item.body.at, own);
    if (!own || this.finish) return;
    const heavy = kind.light ? 0.12 : 0.3;
    this.cam.hit(Math.min(4, fast * heavy * 0.4), 0);
    this.rumble.hit(Math.min(5, fast * heavy * 0.4));
  }
  /** Hitting something, or scraping along it. */
  _bump(dt, own, p) {
    const hard = own.bump,
      quick = Math.hypot(p.vx, p.vz),
      view = this.views.get(own.id);
    if (hard > 0.8) {
      view.sparks(own.bumpAt, 10 + hard * 5);
      view.scratch(own.bumpAt, Math.min(0.6, hard * 0.07));
      this.cam.hit(hard, own.bumpSide);
      if (!this.finish) this.rumble.hit(hard);
      this.sound.crash(hard, own.bumpOn, own.bumpSide);
      if (hard > 6) this.rewind?.tell();
    } else if (quick > 10) {
      view.sparks(own.bumpAt, Math.random() < dt * 60 ? Math.ceil(quick / 14) : 0);
      view.scratch(own.bumpAt, dt * 0.25);
      this.sound.scrape(own.bumpOn);
    }
  }
  _camera(dt, t, p) {
    const { cam, own } = this,
      spec = own?.spec ?? this.rivals.values().next().value.spec;
    this.finish?.update(dt, p);
    if (this.finish && !this.finish.riding) this.finish.camera.update(dt, p);
    else if (!this.film.update(dt, t, p))
      cam.update(dt, p, {
        seat: this.cam.view === 'bonnet' ? this.views.get(this.seen).bonnet() : null,
        behind: this.controls.behind && !this.finish,
        top: spec.top / 3.6,
        size: spec.size[2],
      });
  }
  /** When somebody has finished, the others have a while to get home. Returns the seconds left when it gets close. */
  _timeLeft(t) {
    const all = [...this.entries.values()].filter((e) => e.done);
    if (!all.length) return null;
    const people = all.filter((e) => !e.bot).map((e) => e.done + LATE),
      left = Math.min(...people, ...all.map((e) => e.done + LAST)) - t;
    return left < LATE ? left : null;
  }
  _lamps(t) {
    const n = t < 0 ? Math.max(0, Math.min(5, Math.floor((3.2 + t) / 0.58))) : 0,
      go = t >= 0 && t < 4;
    if (this.lamps === `${n}${go}`) return;
    this.lamps = `${n}${go}`;
    this.world.startLamps(n, go);
  }
  _warn() {
    const o = this.own,
      now = o.ghost > 1.6 ? 'back' : o.wrong > 1 ? 'wrong' : '';
    if (now === this.warned) return;
    this.warned = now;
    if (now === 'wrong') this.hud.say('Wrong way. Turn around, or press reset', 0, 'bad');
    else if (now === 'back') this.hud.say('Back on the road', 1500);
    else this.hud.say('', 1);
  }
  /** Names above the other cars. The nearest comes first; a name that would cover it is left out. */
  _tags(poses, me) {
    const { camera, canvas } = this.stage,
      v = new THREE.Vector3(),
      shown = [];
    const others = [...poses]
      .filter(([id]) => id !== this.you)
      .map(([id, p]) => ({ id, p, far: Math.hypot(p.x - me.x, p.z - me.z) }))
      .sort((x, y) => x.far - y.far);
    for (const { id, p, far } of others) {
      v.set(p.x, p.y + 1.15, p.z).project(camera);
      const x = (v.x * 0.5 + 0.5) * canvas.clientWidth,
        y = (0.5 - v.y * 0.5) * canvas.clientHeight,
        free = shown.every((s) => Math.abs(s.x - x) > 56 || Math.abs(s.y - y) > 18),
        seen = v.z < 1 && Math.abs(v.x) < 1.1 && far < 130 && free;
      if (seen) shown.push({ x, y });
      this.hud.tag(id, this.entries.get(id).name, x, y, far, seen);
    }
  }

  /** Puts you back on the road. When you only watch: shows the next driver. */
  reset() {
    if (!this.own) {
      const ids = this.order.map((o) => o.id).filter((id) => this.rivals.has(id));
      this.watch = ids[(ids.indexOf(this.watch) + 1) % ids.length] ?? null;
      this.cam.jump();
      return;
    }
    if (!this.finish && this.clock.t > 0) {
      this.own.reset();
      this.cam.jump();
    }
  }
  dispose() {
    this.rewind?.dispose();
    this.ghostCar?.dispose();
    this.finish?.dispose();
    document.body.classList.remove('film');
    for (const v of this.views.values()) v.dispose();
    this.puffs.dispose();
    this.bits.dispose();
    this.loose.dispose();
    this.sparks.dispose();
    this.marks.dispose();
    this.line?.dispose();
    this.hud.dispose();
    if (this.world.mirror) this.world.mirror.hide = this.world.mirror.hide.filter(inScene);
  }
}
