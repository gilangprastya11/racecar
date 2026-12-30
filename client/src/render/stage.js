// The canvas: owns the renderer and draws a world in the right order.
import * as THREE from 'three';
import './fog.js';
import './lamplight.js';
import { Lens } from './lens.js';
import { Pace, pickQuality } from './quality.js';
import { Probe } from './probe.js';
import { Screen } from './screen.js';

export class Stage {
  constructor(canvas, want = 'auto') {
    const r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass makes the colours of the screen
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;
    this.renderer = r;
    this.canvas = canvas;
    this.quality = pickQuality(want, r);
    this.screen = new Screen(r, this.quality);
    this.pace = new Pace();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.25, 5200);
    this.world = null;
    this.probe = this.quality.probe ? new Probe(this.quality.probe) : null;
    this.lens = null;
    this.speed = 0; // 0 to 1, for blur and drops
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.onLost?.();
    });
    this._size();
  }
  /** A new size empties the picture, so it waits for the moment just before the next one is drawn. */
  resize() {
    this.stale = true;
  }
  _size() {
    this.stale = false;
    const w = Math.max(2, this.canvas.clientWidth || innerWidth),
      h = Math.max(2, this.canvas.clientHeight || innerHeight);
    const most = Math.sqrt(this.quality.pixels / (w * h)),
      ratio = Math.min(devicePixelRatio || 1, this.quality.ratio, most) * this.pace.scale;
    this.renderer.setPixelRatio(ratio);
    this._sized(w, h);
  }
  _sized(w, h) {
    this.renderer.setSize(w, h, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.width = size.x;
    this.height = size.y;
    this.screen.setSize(size.x, size.y);
    this.world?.mirror?.setSize(size.x, size.y);
    this.lens?.setSize(size.x, size.y);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  /** Shows a world, or nothing. The old one is not thrown away. */
  show(world) {
    this.world = world;
    if (this.probe) this.probe.ready = false;
    this.lens?.dispose();
    this.lens = null;
    if (world) {
      const { grade = {}, wet } = world.look,
        u = this.screen.look;
      const plain = {
        exposure: 1,
        saturation: 1.08,
        contrast: 0.3,
        vignette: 0.4,
        grain: 0.028,
        glowPower: 0.12,
        shadows: [0, 0, 0],
        lights: [0, 0, 0],
        black: 0,
      };
      // where a phone leaves out light in the air, the picture must be brighter
      const own = this.quality.id === 'low' ? grade.low : null;
      for (const [k, v] of Object.entries({ ...plain, ...grade, ...own }))
        if (u[k]) Array.isArray(v) ? u[k].value.set(...v) : (u[k].value = v);
      this.screen.sun = grade.shafts ? world.sky.sun : null;
      this.screen.shaft = grade.shafts ?? 0;
      if (wet) this.lens = new Lens();
      this.resize();
    }
    this.screen.show(world);
    this.screen.setDrops(this.lens ? this.lens.target.texture : null);
  }
  /** Builds all shaders of the world side by side. Without this the first picture freezes the page for seconds. */
  async warm() {
    const { renderer: r, world, camera, screen } = this;
    if (!world || this.lost) return;
    this.warming = true;
    try {
      r.setRenderTarget(screen.main); // shaders depend on where they draw
      const built = r.compileAsync(world.scene, camera);
      r.setRenderTarget(null);
      await Promise.race([built, new Promise((ok) => setTimeout(ok, 25000))]);
    } finally {
      this.warming = false;
    }
  }
  /** own: the car that gets live reflections: { at: Vector3, hide: [objects] }. */
  render(dt, own = null) {
    const { renderer: r, world, camera, screen } = this;
    if (!world || this.lost || this.warming) return;
    if (this.stale) this._size();
    r.info.reset();
    camera.updateMatrixWorld();
    world.update(dt, camera, own?.at ?? camera.position);
    r.shadowMap.needsUpdate = true;
    const reflect = () => own && this.probe && this.probe.step(r, world.scene, own.at, [...own.hide, ...world.unseen]);
    if (own && this.probe && !this.probe.ready) {
      reflect();
      r.shadowMap.needsUpdate = true; // that picture left the car out, so its shadow is missing too
    }
    if (world.mirror) world.mirror.render(r, world.scene, camera);
    const u = screen.look;
    u.time.value = (u.time.value + dt) % 100;
    u.speed.value = this.speed;
    if (this.lens) {
      this.lens.render(r, dt, world.look.wet * (this.dry ? 0 : 1), this.speed);
      u.wet.value = 1;
    }
    screen.render(world.scene, camera);
    reflect(); // for the next frame
  }
  /** The picture as a JPEG file, sharper than on the screen. draw(): draws it once. */
  async picture(draw) {
    const { renderer: r, canvas } = this,
      w = canvas.clientWidth,
      wide = Math.max(this.width, this.quality.id === 'low' ? 1920 : 2560);
    this.stale = false;
    r.setPixelRatio(wide / w);
    this._sized(w, canvas.clientHeight);
    draw();
    // the file is made from what was drawn just now, before the browser empties the canvas
    const file = new Promise((ok, no) =>
      canvas.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.93),
    );
    this.resize();
    return file;
  }
  /** Call once per frame with the time it took. */
  measure(ms) {
    if (this.pace.frame(ms)) this.resize();
  }
  dispose() {
    this.screen.dispose();
    this.probe?.dispose();
    this.lens?.dispose();
    this.renderer.dispose();
  }
}
