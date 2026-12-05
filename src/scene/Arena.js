import * as THREE from 'three';
import { resetSeed } from './textures.js';
import { Ring } from './Ring.js';
import { buildWarehouse, NEON_SIGNS } from './Warehouse.js';
import { Crowd } from './Crowd.js';
import { LOOK } from '../config/look.js';

/**
 * Komplette Umgebung: Lagerhalle + Ring + Publikum + Licht.
 * Licht bewusst sparsam (5 Lichter) für Handy-GPUs.
 */
export class Arena {
  constructor(scene) {
    resetSeed(1337);
    this.group = new THREE.Group();
    scene.add(this.group);
    scene.background = new THREE.Color(0x070505);
    scene.fog = new THREE.Fog(0x0a0606, 9, 22);

    // --- Licht ---
    // Werte: src/config/look.js (LOOK.light)
    const L = LOOK.light;
    this.group.add(new THREE.HemisphereLight(L.ambientSky, L.ambientGround, L.ambientIntensity));
    // Haupt-Spot über dem Ring (warm)
    const spot = new THREE.SpotLight(L.spotColor, L.spotIntensity, 0, 0.62, 0.6, 2);
    spot.position.set(0, 7.5, 0);
    spot.target.position.set(0, 0, 0);
    this.group.add(spot, spot.target);
    // Key-Light von oben vorne + Rim-Light von hinten oben (gleiche Richtungen wie im Cel-Shader)
    const key = new THREE.DirectionalLight(L.keyColor, L.keyIntensity);
    key.position.set(...L.keyDir).normalize().multiplyScalar(10);
    const rim = new THREE.DirectionalLight(L.rimColor, L.rimIntensity);
    rim.position.set(...L.rimDir).normalize().multiplyScalar(10);
    this.group.add(key, rim);
    // rotes Neonlicht links und rechts
    this.neonLights = NEON_SIGNS.slice(0, 2).map((s) => {
      const l = new THREE.PointLight(0xff2020, L.neonIntensity, 14, 2);
      l.position.set(s.pos[0] * 0.85, s.pos[1], s.pos[2]);
      this.group.add(l);
      return l;
    });

    this.group.add(buildWarehouse());
    this.ring = new Ring();
    this.group.add(this.ring.group);
    this.crowd = new Crowd(this.group, { fog: scene.fog });
    this.flicker = 0;
  }

  update(dt) {
    this.crowd.update(dt);
    // Neon flackert ab und zu kurz
    this.flicker -= dt;
    if (this.flicker <= 0) {
      this.flicker = 0.05 + Math.random() * (Math.random() < 0.1 ? 0.1 : 2.5);
      const on = Math.random() > 0.12;
      this.neonLights[0].intensity = on ? LOOK.light.neonIntensity : LOOK.light.neonIntensity * 0.2;
    }
  }

  addBlood(x, z, amount) { this.ring.addBlood(x, z, amount); }
  excite(amount) { this.crowd.excite(amount); }
  /** Grundniveau der Publikums-Aufregung 0..1 (0 = ruhig, 1 = Ekstase) */
  setCrowdExcitement(v) { this.crowd.setExcitement(v); }
  get crowdExcitement() { return this.crowd.excitement; }
}
