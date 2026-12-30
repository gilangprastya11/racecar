// Photo mode, when you race alone: the race stands still, you walk round your car with the camera and keep the picture.
import * as THREE from 'three';
import { clamp } from '../../../shared/maths.js';
import { h } from '../app/dom.js';
import { btn, choice, toast } from '../app/widgets.js';

/** How a look changes the colours the arena has: s, c, e multiply saturation, contrast and light; cold and warm are added. */
const LOOKS = {
  plain: { name: 'Natural' },
  vivid: { name: 'Vivid', s: 1.28, c: 1.25, e: 1.04 },
  warm: { name: 'Warm', s: 1.05, dark: [0.012, 0.004, -0.006], bright: [0.06, 0.02, -0.05] },
  cold: { name: 'Cold', s: 0.82, dark: [-0.004, 0.004, 0.018], bright: [-0.045, 0.0, 0.04] },
  film: { name: 'Old film', s: 0.72, c: 0.7, black: 0.03, bright: [0.03, 0.015, -0.03], grain: 3.2 },
  mono: { name: 'Black and white', s: 0, c: 1.5, grain: 2.2 },
};
const NEAR = 2.4,
  FAR = 26;

export class Photo {
  /** closed(): called when the race goes on. */
  constructor(play, closed) {
    const { stage } = play;
    this.play = play;
    this.closed = closed;
    this.camera = stage.camera;
    this.look = stage.screen.look;
    this.before = Object.fromEntries(
      Object.entries(this.look)
        .filter(([, u]) => typeof u?.value === 'number' || u?.value?.isVector3)
        .map(([k, u]) => [k, u.value.isVector3 ? u.value.clone() : u.value]),
    );
    this.speed = stage.speed;
    this.home = { fov: this.camera.fov, at: this.camera.position.clone(), turn: this.camera.quaternion.clone() };
    const { x, y, z, yaw } = play.pose;
    this.car = new THREE.Vector3(x, y + 0.55, z);
    Object.assign(this, { around: yaw + Math.PI - 0.65, high: 0.16, far: 6.4, zoom: 0.54, tilt: 0, up: 0 });
    this._page();
    document.body.classList.add('photo');
    this.place();
  }
  _page() {
    const slider = (name, key, min, max, step) => {
      const i = h('input', { type: 'range', min, max, step, value: this[key], 'aria-label': name });
      i.addEventListener('input', () => ((this[key] = Number(i.value)), this.place()));
      return h('label', null, h('span', null, name), i);
    };
    const pad = h('div.photo-pad', { 'aria-label': 'Drag to walk round the car' });
    this.el = h(
      'div.photo-page',
      { role: 'dialog', 'aria-label': 'Photo mode' },
      pad,
      h(
        'div.photo-bar',
        null,
        choice(
          'Look',
          Object.entries(LOOKS).map(([k, l]) => [k, l.name]),
          'plain',
          (v) => this.wear(v),
        ),
        h(
          'div.photo-sliders',
          null,
          slider('Zoom', 'zoom', 0, 1, 0.01),
          slider('Tilt', 'tilt', -0.5, 0.5, 0.01),
          slider('Height', 'up', -0.4, 3, 0.02),
        ),
        h(
          'div.two',
          null,
          (this.save = btn('Save photo', () => this.keep(), 'go')),
          btn('Drive on', () => this.close(), 'quiet'),
        ),
      ),
      h('p.photo-help', null, 'Drag to look around. Scroll or pinch to come closer.'),
    );
    document.body.append(this.el);
    this._drag(pad);
    this.key = (e) => e.key === 'Escape' && this.close();
    addEventListener('keydown', this.key);
    this.save.focus({ preventScroll: true });
  }
  /** One finger or the mouse turns, two fingers or the wheel come closer. */
  _drag(pad) {
    const down = new Map();
    let gap = 0;
    const between = () => {
      const [a, b] = [...down.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    pad.addEventListener('pointerdown', (e) => {
      pad.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size === 2) gap = between();
    });
    pad.addEventListener('pointermove', (e) => {
      const was = down.get(e.pointerId);
      if (!was) return;
      const dx = e.clientX - was.x,
        dy = e.clientY - was.y;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size === 2) {
        const now = between();
        this.closer(gap / Math.max(now, 1));
        gap = now;
      } else {
        this.around -= dx * 0.0055;
        this.high = clamp(this.high + dy * 0.004, -0.06, 1.35);
      }
      this.place();
    });
    for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, (e) => down.delete(e.pointerId));
    pad.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.closer(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012));
        this.place();
      },
      { passive: false },
    );
  }
  closer(by) {
    this.far = clamp(this.far * by, NEAR, FAR);
  }
  /** Puts the camera where the numbers say, but never into the ground. */
  place() {
    const { camera, car, play } = this,
      flat = Math.cos(this.high) * this.far,
      { track, land } = play.world,
      to = car.clone();
    to.y += this.up;
    camera.position.set(
      to.x + Math.sin(this.around) * flat,
      to.y + Math.sin(this.high) * this.far,
      to.z + Math.cos(this.around) * flat,
    );
    const { s, lat } = track.locate(camera.position.x, camera.position.z, -1, car.y),
      over = Math.abs(lat) - track.edge,
      floor =
        over < 0.5
          ? track.height(s, clamp(lat, -track.edge, track.edge))
          : land.height(camera.position.x, camera.position.z);
    camera.position.y = Math.max(camera.position.y, floor + 0.28);
    camera.fov = 75 - 61 * this.zoom;
    camera.lookAt(to);
    camera.rotateZ(this.tilt);
    camera.updateProjectionMatrix();
    play.stage.speed = 0;
  }
  wear(name) {
    const l = LOOKS[name],
      { look, before } = this;
    look.saturation.value = before.saturation * (l.s ?? 1);
    look.contrast.value = clamp(before.contrast * (l.c ?? 1), 0, 1);
    look.exposure.value = before.exposure * (l.e ?? 1);
    look.grain.value = before.grain * (l.grain ?? 1);
    look.black.value = before.black + (l.black ?? 0);
    for (const [k, more] of [
      ['shadows', l.dark],
      ['lights', l.bright],
    ])
      look[k].value.copy(before[k]).add(new THREE.Vector3(...(more ?? [0, 0, 0])));
  }
  async keep() {
    if (this.busy) return;
    this.busy = true;
    try {
      const blob = await this.play.picture(),
        file = new File([blob], `apex-five-${this.play.world.id}-${Date.now().toString(36)}.jpg`, {
          type: 'image/jpeg',
        });
      // a phone puts it with the other photos through its own sharing page
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }).catch((e) => {
          if (e.name !== 'AbortError') throw e;
        });
      } else {
        const url = URL.createObjectURL(blob);
        h('a', { href: url, download: file.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        toast('Photo saved to your downloads', 2600);
      }
      this.play.sound.shutter();
    } catch (e) {
      console.error(e);
      toast('The photo could not be saved. Try again.');
    }
    this.busy = false;
  }
  close() {
    if (this.gone) return;
    this.gone = true;
    removeEventListener('keydown', this.key);
    this.el.remove();
    document.body.classList.remove('photo');
    for (const [k, v] of Object.entries(this.before))
      v.isVector3 ? this.look[k].value.copy(v) : (this.look[k].value = v);
    const { camera, home, play } = this;
    camera.fov = home.fov;
    camera.position.copy(home.at);
    camera.quaternion.copy(home.turn);
    camera.updateProjectionMatrix();
    play.stage.speed = this.speed;
    this.closed();
  }
}
