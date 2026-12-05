import * as THREE from 'three';
import { Batch } from './Batch.js';
import { ringCanvas, rustTexture, woodTexture, rnd, paintRingLogo, apronTexture } from './textures.js';
import { GAME_NAME, GAME_NAME_LINES } from '../config/game.js';

export const RING_HALF = 2.6; // begehbare Fläche: -2.6 .. 2.6 (x und z)
const SIZE = 6.4;             // Ringplattform
export const RING_ROPES = SIZE / 2 - 0.12; // Seile/Pfosten: so weit darf niemand hinausragen
const lambert = (opts) => new THREE.MeshLambertMaterial(opts);

/**
 * Underground-Ring: rostige Pfosten, dunkle Seile, abgenutzte Plane.
 * addBlood() malt neue Blutflecken direkt in die Bodentextur.
 */
export class Ring {
  constructor() {
    this.group = new THREE.Group();
    const b = new Batch();

    // --- Boden (eigene Textur, damit Blut dazugemalt werden kann) ---
    const [c, g, tex] = ringCanvas(256);
    paintRingLogo(g, c.width, GAME_NAME_LINES); // Spielname mitten auf der Plane
    tex.needsUpdate = true;
    this.floorCanvas = c;
    this.floorCtx = g;
    this.floorTex = tex;
    this.floorBase = g.getImageData(0, 0, c.width, c.height);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), lambert({ map: tex }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.001;
    this.group.add(floor);

    // Plattform: Holz-Seiten, Metallrahmen
    const wood = lambert({ map: woodTexture() });
    const rust = lambert({ map: rustTexture(0x2e2420) });
    const dark = lambert({ color: 0x141010 });
    b.box(SIZE, 0.7, SIZE, wood, 0, -0.35, 0);
    b.box(SIZE + 0.1, 0.08, SIZE + 0.1, rust, 0, -0.045, 0); // Oberkante knapp unter der Plane (verdeckte sie vorher)
    // Ringschürze mit Schriftzug auf allen vier Seiten
    const apron = lambert({ map: apronTexture(GAME_NAME) });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(SIZE - 0.4, 0.42), apron);
      m.position.set(Math.sin(a) * (SIZE / 2 + 0.01), -0.33, Math.cos(a) * (SIZE / 2 + 0.01));
      m.rotation.y = a;
      this.group.add(m);
    }
    // Stützen & Treppe
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.3, 0.7, 0.3, dark, x * (SIZE / 2 + 0.1), -0.35, z * (SIZE / 2 + 0.1));
    for (let i = 0; i < 3; i++) b.box(1.2, 0.18, 0.4, wood, 1.6, -0.6 + i * 0.2, -SIZE / 2 - 0.9 + i * 0.4);

    // --- Pfosten (rostige Stahlrohre) mit abgewetzten Polstern ---
    const pad = lambert({ color: 0x5a1612 });
    const post = lambert({ map: rustTexture(0x3a2a22) });
    const cc = SIZE / 2 - 0.12;
    for (const [x, z] of [[-cc, -cc], [cc, cc], [cc, -cc], [-cc, cc]]) {
      b.add(new THREE.CylinderGeometry(0.11, 0.13, 1.7, 6), post, x, 0.85, z);
      b.box(0.26, 0.8, 0.26, pad, x, 0.95, z);
    }

    // --- Seile (leicht durchhängend: 2 Segmente je Seite) ---
    const ropeMats = [lambert({ color: 0x6a1a16 }), lambert({ color: 0x5a5452 }), lambert({ color: 0x6a1a16 })];
    [0.55, 0.92, 1.29].forEach((y, i) => {
      const m = ropeMats[i];
      const sag = 0.05;
      const len = SIZE - 0.24;
      const half = len / 2;
      const tilt = Math.atan2(sag, half / 1);
      for (const s of [-1, 1]) {
        // vorne/hinten (entlang x)
        for (const zz of [-cc, cc]) b.box(half, 0.05, 0.05, m, s * half / 2, y - sag / 2, zz, 0, 0, s * tilt);
        // links/rechts (entlang z)
        for (const xx of [-cc, cc]) b.box(0.05, 0.05, half, m, xx, y - sag / 2, s * half / 2, 0, -s * tilt, 0);
      }
    });
    b.build(this.group);
  }

  /** Boden wieder sauber machen (neuer Kampf) */
  clearBlood() {
    this.floorCtx.putImageData(this.floorBase, 0, 0);
    this.floorTex.needsUpdate = true;
  }

  /** Blutfleck an Weltposition (x,z) in die Bodentextur malen */
  addBlood(x, z, amount = 1) {
    const s = this.floorCanvas.width;
    const u = ((x + SIZE / 2) / SIZE) * s;
    const v = ((z + SIZE / 2) / SIZE) * s;
    const g = this.floorCtx;
    const n = Math.round(2 + amount * 3);
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.5 + rnd() * 0.4;
      g.fillStyle = rnd() < 0.5 ? '#6a0c08' : '#8a1410';
      const k = s / 64; // Texturauflösung ausgleichen
      const r = Math.max(1, Math.floor((1 + rnd() * (1 + amount)) * k));
      g.fillRect(Math.floor(u + (rnd() - 0.5) * 6 * amount * k), Math.floor(v + (rnd() - 0.5) * 6 * amount * k), r, r);
    }
    g.globalAlpha = 1;
    this.floorTex.needsUpdate = true;
  }
}
