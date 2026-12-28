// Live reflections for the paint of one car: a small picture of all six directions, one direction per frame.
import * as THREE from 'three';

export class Probe {
  constructor(size) {
    this.target = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.cube = new THREE.CubeCamera(0.3, 1500, this.target);
    this.face = 0;
    this.ready = false;
  }
  /** at: where the car is. hide: things that must not be in the picture, such as the car. */
  step(renderer, scene, at, hide) {
    if (!this.cube.coordinateSystem) {
      this.cube.coordinateSystem = renderer.coordinateSystem;
      this.cube.updateCoordinateSystem();
    }
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    if (this.face === 0 || !this.ready) this.cube.position.copy(at);
    this.cube.updateMatrixWorld(true);
    const todo = this.ready ? [this.face] : [0, 1, 2, 3, 4, 5];
    for (const f of todo) {
      this.target.texture.generateMipmaps = f === 5;
      renderer.setRenderTarget(this.target, f);
      renderer.render(scene, this.cube.children[f]);
    }
    hide.forEach((o, i) => (o.visible = was[i]));
    if (todo.at(-1) === 5) this.target.texture.needsPMREMUpdate = true;
    this.face = (this.face + 1) % 6;
    this.ready = true;
  }
  dispose() {
    this.target.dispose();
  }
}
