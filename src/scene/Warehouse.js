import * as THREE from 'three';
import { Batch } from './Batch.js';
import {
  brickTexture, concreteTexture, windowWallTexture, rustTexture, fenceTexture,
  barrelTexture, neonTexture, bannerTexture,
} from './textures.js';
import { GAME_NAME_LINES } from '../config/game.js';

const lambert = (opts) => new THREE.MeshLambertMaterial(opts);
const tile = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

export const HALL = { half: 11, height: 9 };
export const BANNER_TEXT = GAME_NAME_LINES;   // Schriftzug auf dem Banner (src/config/game.js)
export const NEON_SIGNS = [
  { lines: ['NO', 'RULES'], pos: [-10.9, 4.2, 3], rotY: Math.PI / 2, color: '#ff2a2a' },
  { lines: ['LORD OF', 'THE RINGE'], pos: [10.9, 4.2, 4], rotY: -Math.PI / 2, color: '#ff2a2a' },
  { lines: ['BAR'], pos: [-4, 3.2, -10.9], rotY: 0, color: '#ff8a2a' },
];

/**
 * Die Lagerhalle: Wände, Stahlträger, Galerie, Hängelampen mit Lichtkegeln,
 * Neonschilder, Banner, Fässer und Zaun. Fast alles wird zu wenigen Meshes gebündelt.
 */
export function buildWarehouse() {
  const group = new THREE.Group();
  const b = new Batch();
  const H = HALL.half, TOP = HALL.height;

  // --- Boden, Wände, Decke ---
  const concrete = lambert({ map: tile(concreteTexture('#1e1c1a')) });
  const brick = lambert({ map: tile(brickTexture()) });
  const windows = lambert({ map: tile(windowWallTexture()) });
  b.tiledBox(H * 2, 0.2, H * 2, concrete, 0, -0.8, 0, 0.5);
  for (const [x, z, w, d] of [[0, -H, H * 2, 0.3], [0, H, H * 2, 0.3], [-H, 0, 0.3, H * 2], [H, 0, 0.3, H * 2]]) {
    b.tiledBox(w, 4.5, d, brick, x, 1.5, z, 0.5);
    b.tiledBox(w, TOP - 3.75, d, windows, x, 3.75 + (TOP - 3.75) / 2, z, 0.25);
  }
  b.box(H * 2, 0.2, H * 2, lambert({ color: 0x080606 }), 0, TOP, 0);

  // --- Stahlträger (Säulen + Deckenträger) ---
  const steel = lambert({ map: tile(rustTexture(0x2a201c)) });
  for (const x of [-7, 0, 7]) {
    for (const z of [-H + 0.4, H - 0.4]) b.box(0.5, TOP, 0.5, steel, x, TOP / 2 - 0.8, z);
    b.box(0.3, 0.5, H * 2, steel, x, TOP - 0.5, 0);
  }
  for (const z of [-7, 7]) for (const x of [-H + 0.4, H - 0.4]) b.box(0.5, TOP, 0.5, steel, x, TOP / 2 - 0.8, z);

  // --- Galerie hinten und rechts (mit Geländer) ---
  const grate = lambert({ color: 0x1a1816 });
  const rail = lambert({ color: 0x3a3430 });
  const balY = 3.4;
  b.box(H * 2, 0.15, 2.2, grate, 0, balY, H - 1.1);
  b.box(2.2, 0.15, H * 2, grate, H - 1.1, balY, 0);
  b.box(H * 2 - 2.2, 0.06, 0.06, rail, -1.1, balY + 1.0, H - 2.2);
  b.box(H * 2 - 2.2, 0.06, 0.06, rail, -1.1, balY + 0.5, H - 2.2);
  b.box(0.06, 0.06, H * 2 - 2.2, rail, H - 2.2, balY + 1.0, -1.1);
  b.box(0.06, 0.06, H * 2 - 2.2, rail, H - 2.2, balY + 0.5, -1.1);
  for (let i = -H + 1; i < H - 2; i += 1.5) {
    b.box(0.06, 1.0, 0.06, rail, i, balY + 0.5, H - 2.2);
    b.box(0.06, 1.0, 0.06, rail, H - 2.2, balY + 0.5, i);
  }

  // --- Fässer, Kisten ---
  const barrel = lambert({ map: barrelTexture() });
  const crate = lambert({ color: 0x2a1e14 });
  const barrelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.95, 10);
  // stehen hinter den Zuschauer-Rängen (src/config/crowd.js), an den Hallenrand geschoben
  const behindStands = (x, z) => { const k = 9.9 / Math.max(Math.abs(x), Math.abs(z)); return k > 1 ? [x * k, z * k] : [x, z]; };
  for (const [x0, z0] of [[-5.5, -5.2], [-6.1, -4.6], [5.8, 5.6], [-6.2, 5.4], [6.4, -5.8], [-8.5, 0.5], [8.6, -1.5]]) {
    const [x, z] = behindStands(x0, z0);
    b.add(barrelGeo, barrel, x, -0.22, z, x * 3);
  }
  for (const [x0, z0, r] of [[7.2, 6.4, 0.3], [-7.6, -6.6, 0.8], [9.2, 3.0, 0.1]]) { const [x, z] = behindStands(x0, z0); b.box(0.9, 0.9, 0.9, crate, x, -0.25, z, r); }

  // --- Bar/Tisch hinten links ---
  b.box(3, 1.0, 0.6, lambert({ color: 0x1e1410 }), -4, -0.2, -9.6);

  // --- Maschendrahtzaun um den Ring ---
  const fenceMat = new THREE.MeshLambertMaterial({ map: fenceTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  fenceMat.map.repeat.set(1, 1);
  const fenceGeo = new THREE.PlaneGeometry(1, 1.2);
  const fr = 4.6;
  for (let i = -fr; i < fr; i += 1) {
    b.add(fenceGeo, fenceMat, i + 0.5, -0.1, -fr);
    b.add(fenceGeo, fenceMat, i + 0.5, -0.1, fr);
    b.add(fenceGeo, fenceMat, -fr, -0.1, i + 0.5, Math.PI / 2);
    b.add(fenceGeo, fenceMat, fr, -0.1, i + 0.5, Math.PI / 2);
  }
  for (let i = -fr; i <= fr; i += 2) for (const [x, z] of [[i, -fr], [i, fr], [-fr, i], [fr, i]]) b.box(0.06, 1.3, 0.06, steel, x, -0.15, z);

  b.build(group);

  // --- Hängelampen mit Lichtkegeln ---
  group.add(buildLamps());

  // --- Neonschilder ---
  for (const s of NEON_SIGNS) {
    const tex = neonTexture(s.lines, s.color);
    const w = 2.2 * (tex.image.width / 128), h = (w * tex.image.height) / tex.image.width;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    sign.position.set(...s.pos);
    sign.rotation.y = s.rotY;
    group.add(sign);
  }

  // --- Stoffbanner über dem Ring (leicht gewellt) ---
  const bannerGeo = new THREE.PlaneGeometry(5, 2.5, 10, 1);
  const p = bannerGeo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.2) * 0.08);
  bannerGeo.computeVertexNormals();
  const bannerTex = bannerTexture(BANNER_TEXT);
  // leichtes Eigenleuchten, damit das Banner in der dunklen Halle lesbar bleibt
  const banner = new THREE.Mesh(bannerGeo, lambert({ map: bannerTex, emissiveMap: bannerTex, emissive: 0x555555 })); // nur Vorderseite, sonst von hinten gespiegelt
  banner.position.set(0, 6.3, H - 0.3);
  banner.rotation.y = Math.PI;
  group.add(banner);
  const banner2 = banner.clone();
  banner2.position.set(0, 6.3, -H + 0.3);
  banner2.rotation.set(0, 0, 0); // komplett setzen: clone() speichert 180° intern als (π, 0, π)
  group.add(banner2);

  return group;
}

/** Industrielampen: Schirm, leuchtende Birne und ein transparenter Lichtkegel */
function buildLamps() {
  const group = new THREE.Group();
  const b = new Batch();
  const shadeMat = lambert({ color: 0x2a2a2a, side: THREE.DoubleSide });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false });
  const cordMat = lambert({ color: 0x111111 });
  const shadeGeo = new THREE.ConeGeometry(0.45, 0.35, 8, 1, true);
  const bulbGeo = new THREE.BoxGeometry(0.16, 0.12, 0.16);
  const coneGeo = new THREE.CylinderGeometry(0.35, 1.3, 5.5, 10, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffd9a0, transparent: true, opacity: 0.03, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false, // FrontSide: von innen unsichtbar
  });
  const cones = new THREE.Group();

  const lamps = [
    [-1.3, 5.6, -1.3], [1.3, 5.6, 1.3], [1.3, 5.9, -1.3], [-1.3, 5.9, 1.3], // über dem Ring
    [-7, 6.2, -5], [7, 6.2, -5], [-7, 6.2, 6], [6, 6.2, 7.5],             // Halle
  ];
  lamps.forEach(([x, y, z], i) => {
    const cordLen = 9 - y;
    b.box(0.03, cordLen, 0.03, cordMat, x, y + cordLen / 2, z);
    b.add(shadeGeo, shadeMat, x, y, z);
    b.add(bulbGeo, bulbMat, x, y - 0.17, z);
    if (i >= 4) { // Lichtkegel nur an den Hallenlampen (über dem Ring würden sie die Sicht verdecken)
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(x, y - 0.2 - 2.75, z);
      cones.add(cone);
    }
  });
  b.build(group);
  group.add(cones);
  return group;
}
