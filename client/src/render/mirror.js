// What a wet or icy road reflects: the world drawn once more from below the road.
import * as THREE from 'three';

const seen = new THREE.Vector3(),
  goal = new THREE.Vector3(),
  flip = new THREE.Matrix4();

export class Mirror {
  /** share: size of the picture against the screen. */
  constructor(share) {
    this.share = share;
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.texture = this.target.texture;
    this.camera = new THREE.PerspectiveCamera();
    this.view = new THREE.Vector2(1, 1);
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.hide = []; // things that must not be seen in the water: the road itself, rain
  }
  /** Where the road is and which way it faces; on a hill it follows the car. */
  lie(at, up) {
    this.plane.setFromNormalAndCoplanarPoint(up, at);
  }
  setSize(w, h) {
    this.view.set(w, h);
    this.target.setSize(Math.max(4, Math.round(w * this.share)), Math.max(4, Math.round(h * this.share)));
  }
  /** The picture comes out turned left to right; the road shader turns it back. */
  render(renderer, scene, camera) {
    const c = this.camera;
    camera.getWorldPosition(seen);
    camera.getWorldDirection(goal).add(seen);
    const { normal: n, constant: k } = this.plane;
    flip.set(
      ...[1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, -2 * n.x * k],
      ...[-2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, -2 * n.y * k],
      ...[-2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, -2 * n.z * k],
      ...[0, 0, 0, 1],
    );
    c.up.set(0, 1, 0).applyQuaternion(camera.quaternion).transformDirection(flip);
    c.position.copy(seen).applyMatrix4(flip);
    c.lookAt(goal.applyMatrix4(flip));
    c.near = camera.near;
    c.far = camera.far;
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    c.updateMatrixWorld();
    const was = this.hide.map((o) => o.visible);
    this.hide.forEach((o) => (o.visible = false));
    renderer.setRenderTarget(this.target);
    renderer.render(scene, c);
    this.hide.forEach((o, i) => (o.visible = was[i]));
  }
  dispose() {
    this.target.dispose();
  }
}
