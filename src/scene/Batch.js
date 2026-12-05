import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Sammelt viele statische Teile (Boxen, Zylinder …) und fasst sie pro Material
 * zu EINEM Mesh zusammen -> wenige Draw Calls -> flüssig auf dem Handy.
 */
export class Batch {
  constructor() {
    this.parts = new Map(); // material -> geometries[]
  }

  add(geometry, material, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
    return this;
  }

  box(w, h, d, material, x, y, z, ry = 0, rx = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), material, x, y, z, ry, rx, rz);
  }

  /** Box, deren Textur sich in Weltgröße wiederholt (uvScale = Kacheln pro Meter) */
  tiledBox(w, h, d, material, x, y, z, uvScale = 1, ry = 0) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
      const px = pos.getX(i) + x, py = pos.getY(i) + y, pz = pos.getZ(i) + z;
      if (nx > 0.5) uv.setXY(i, pz * uvScale, py * uvScale);
      else if (ny > 0.5) uv.setXY(i, px * uvScale, pz * uvScale);
      else uv.setXY(i, px * uvScale, py * uvScale);
    }
    return this.add(geo, material, x, y, z, ry);
  }

  build(parent) {
    for (const [material, geos] of this.parts) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, material);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      parent.add(mesh);
    }
    this.parts.clear();
    return parent;
  }
}
