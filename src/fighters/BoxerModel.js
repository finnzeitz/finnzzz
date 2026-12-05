import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from './charTextures.js';

/**
 * Baut einen Boxer aus abgerundeten Low-Poly-Teilen mit detaillierten Pixel-Texturen.
 *
 * Hierarchie:  root (Position/Blickrichtung)
 *               └─ pivot (Statur-Skalierung, kippt beim K.o./Finisher)
 *                    ├─ legs.L / legs.R (Hüftgelenk)
 *                    └─ body (Hüfte: Neigen, Ducken, Drehen)
 *                         ├─ Oberkörper, Bauch, Kleidung, cape, head
 *                         └─ arms.L / arms.R (Schulter) → userData.elbow (Ellbogen)
 * Vorwärts = +z, linke Hand = +x.  Alle Optionen: siehe characters.js
 */
export function buildBoxer(def) {
  const c = def.colors;
  const o = def.outfit ?? {};
  const tattoos = new Set(def.tattoos ?? []);
  const muscle = def.build.muscle ?? 1;
  const belly = def.build.belly ?? 0;
  const ink = c.ink ?? 0x1c2430;
  const gold = o.trimColor ?? 0xd8a838;

  const materials = [];
  const mat = (opts) => {
    const m = new THREE.MeshLambertMaterial(typeof opts === 'number' ? { color: opts } : opts);
    materials.push(m);
    return m;
  };
  const tex = (t, extra = {}) => mat({ map: t, ...extra });
  const rb = (w, h, d, r = 0.035) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
  const add = (parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };
  // Material-Reihenfolge bei Boxen: +x, -x, +y, -y, +z (vorne), -z (hinten)
  const faces = (side, front, back = side, top = side, bottom = side) => [side, side, top, bottom, front, back];

  const skin = mat(c.skin);
  const hair = mat(c.hair);

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.scale.set(def.build.width, def.build.height, def.build.width);
  root.add(pivot);

  // ================================================================ Beine
  const legs = new THREE.Group();
  const pants = o.bottom === 'pants';
  const pantsMat = pants ? tex(T.pantsTexture(o.bottomColor)) : null;
  const shortsMat = !pants ? tex(T.shortsTexture(c.shorts, c.trim)) : null;
  const shortsSide = !pants ? mat(c.shorts) : null;
  const bootMat = tex(T.bootTexture(c.boots, o.bootTrim ?? null));
  const footMat = mat(c.boots);
  const sole = mat(0x0e0c0c);
  const legW = 0.2 * muscle + belly * 0.05;
  for (const [key, side] of [['L', 1], ['R', -1]]) {
    const leg = new THREE.Group();
    leg.position.set((0.13 + belly * 0.05) * side, 0.86, 0);
    if (pants) {
      add(leg, rb(legW + 0.02, 0.44, legW + 0.04, 0.05), pantsMat, 0, -0.2, 0);          // Oberschenkel
      add(leg, rb(legW - 0.01, o.shoes === 'low' ? 0.38 : 0.3, legW + 0.01, 0.04), pantsMat, 0, o.shoes === 'low' ? -0.55 : -0.5, 0);
    } else {
      add(leg, rb(0.25, 0.26, 0.28, 0.05), faces(shortsSide, shortsMat, shortsMat), 0, -0.08, 0);
      add(leg, rb(0.19 * muscle, 0.26, 0.2, 0.06), skin, 0, -0.32, 0);
      add(leg, rb(0.16 * muscle, 0.22, 0.17, 0.05), skin, 0, -0.52, 0);
      add(leg, rb(0.18, 0.05, 0.19, 0.02), mat(c.socks ?? 0xeeeeee), 0, -0.62, 0);
    }
    if (o.shoes === 'low') {
      add(leg, rb(0.19, 0.12, 0.31, 0.05), footMat, 0, -0.78, 0.04);
    } else {
      add(leg, rb(0.2 + belly * 0.03, 0.26, 0.22, 0.05), bootMat, 0, -0.71, 0);
      add(leg, rb(0.2 + belly * 0.03, 0.1, 0.32, 0.045), footMat, 0, -0.8, 0.05);
    }
    add(leg, rb(0.21, 0.035, 0.33, 0.01), sole, 0, -0.85, 0.05);
    legs.add(leg);
    legs.userData[key] = leg;
  }
  pivot.add(legs);

  // ================================================================ Körper
  const body = new THREE.Group();
  body.position.y = 0.9;
  pivot.add(body);
  let cape = null;
  const top = o.top ?? 'bare';
  const chestW = 0.48 + belly * 0.12;

  if (top === 'robe') {
    // --- Königsgewand: runder Oberkörper, Kugelbauch, ausgestellter Rock
    const front = tex(T.robeTexture(o.topColor, gold, false));
    const back = tex(T.robeTexture(o.topColor, gold, true));
    const velvet = tex(T.velvetTexture(o.topColor));
    add(body, rb(chestW, 0.46, 0.36 + belly * 0.08, 0.12), faces(velvet, front, back), 0, 0.52, 0);
    const bellyMesh = add(body, new THREE.SphereGeometry(0.33, 14, 10), front, 0, 0.28, 0.06, 0, -Math.PI / 2, 0);
    bellyMesh.scale.set(1.08 * (0.7 + belly * 0.3), 0.92, 0.82 + belly * 0.12);
    const skirtGeo = new THREE.CylinderGeometry(0.34 + belly * 0.02, 0.44 + belly * 0.04, 0.44, 14, 1, true);
    add(body, skirtGeo, tex(T.skirtTexture(o.topColor, gold), { side: THREE.DoubleSide }), 0, -0.08, 0.03, 0, Math.PI, 0);
    // Gürtel um den Bauch (elliptischer Ring) + Goldschnalle
    if (o.belt != null) {
      const belt = add(body, new THREE.CylinderGeometry(1, 1, 0.08, 16, 1, true), mat({ color: o.belt, side: THREE.DoubleSide }), 0, 0.12, 0.06);
      belt.scale.set(0.335 * (0.7 + belly * 0.3) * 1.02, 1, 0.3 * (0.82 + belly * 0.12) * 1.02);
      const bz = 0.06 + 0.3 * (0.82 + belly * 0.12) * 1.02;
      add(body, rb(0.13, 0.1, 0.03, 0.01), tex(T.goldTexture(o.buckle ?? gold)), 0, 0.12, bz);
      add(body, rb(0.07, 0.045, 0.034, 0.005), mat(o.belt), 0, 0.12, bz + 0.002);
    }
    // Hermelinkragen
    const ermine = tex(T.ermineTexture());
    const collar = add(body, new THREE.TorusGeometry(0.21, 0.075, 6, 14), ermine, 0, 0.78, -0.01, Math.PI / 2, 0, 0);
    collar.scale.set(1.35 + belly * 0.1, 1.05, 1);
    // Umhang: Kegelstück hinter dem Körper, Hermelin an den Kanten und unten
    if (o.cape) {
      cape = new THREE.Group();
      cape.position.set(0, 0.8, -0.06);
      const L = 2.5, start = Math.PI - L / 2;
      const capeTex = tex(T.velvetTexture(o.cape.color, 9), { side: THREE.DoubleSide });
      add(cape, new THREE.CylinderGeometry(0.3, 0.6 + belly * 0.04, 1.5, 14, 1, true, start, L), capeTex, 0, -0.75, 0);
      const trimMat = mat({ map: ermine.map, side: THREE.DoubleSide });
      for (const s of [start, start + L - 0.17]) {
        add(cape, new THREE.CylinderGeometry(0.315, 0.615 + belly * 0.04, 1.5, 2, 1, true, s, 0.17), trimMat, 0, -0.75, 0);
      }
      add(cape, new THREE.CylinderGeometry(0.6 + belly * 0.04, 0.625 + belly * 0.04, 0.14, 14, 1, true, start, L), trimMat, 0, -1.44, 0);
      body.add(cape);
    }
  } else if (top === 'shirt') {
    // --- Hemd + Lederweste
    const shirtF = tex(T.shirtTexture(o.topColor, false));
    const shirtB = tex(T.shirtTexture(o.topColor, true));
    const shirtS = mat(o.topColor);
    add(body, rb(0.44, 0.58, 0.26, 0.07), faces(shirtS, shirtF, shirtB), 0, 0.45, 0);
    add(body, rb(0.52 * muscle, 0.2, 0.25, 0.08), shirtS, 0, 0.64, -0.005);
    // Kragen
    const collarMat = mat(new THREE.Color(o.topColor).multiplyScalar(1.15).getHex());
    add(body, rb(0.11, 0.06, 0.1, 0.02), collarMat, 0.065, 0.79, 0.08, 0.3, 0, -0.45);
    add(body, rb(0.11, 0.06, 0.1, 0.02), collarMat, -0.065, 0.79, 0.08, 0.3, 0, 0.45);
    if (o.vest != null) {
      const vF = tex(T.vestTexture(o.vest, false));
      const vB = tex(T.vestTexture(o.vest, true));
      const vS = mat(o.vest);
      add(body, rb(0.15, 0.52, 0.03, 0.012), faces(vS, vF, vS), 0.145, 0.44, 0.14);
      add(body, rb(0.15, 0.52, 0.03, 0.012), faces(vS, vF, vS), -0.145, 0.44, 0.14);
      add(body, rb(0.47, 0.54, 0.03, 0.012), faces(vS, vS, vB), 0, 0.45, -0.14);
      add(body, rb(0.03, 0.5, 0.27, 0.012), vS, 0.235, 0.44, 0);
      add(body, rb(0.03, 0.5, 0.27, 0.012), vS, -0.235, 0.44, 0);
      add(body, rb(0.5 * muscle, 0.05, 0.27, 0.02), vS, 0, 0.71, 0);  // Schulternaht
    }
    add(body, rb(0.13, 0.12, 0.13, 0.04), skin, 0, 0.81, 0);
  } else {
    // --- Nackter Oberkörper (Boxer)
    const mF = tex(T.muscleTexture(c.skin, ink, tattoos.has('chest'), false));
    const mB = tex(T.muscleTexture(c.skin, ink, tattoos.has('back'), true));
    add(body, rb(0.48, 0.58, 0.3, 0.08), faces(skin, mF, mB), 0, 0.45, 0);
    add(body, rb(0.62 * muscle, 0.24, 0.28, 0.09), skin, 0, 0.62, -0.005);
    add(body, rb(0.38, 0.1, 0.22, 0.04), skin, 0, 0.77, -0.02);
    add(body, rb(0.16, 0.12, 0.16, 0.05), skin, 0, 0.8, 0);
  }

  // Hüfte / Gürtel (nicht beim Gewand, das hat einen Rock)
  if (top !== 'robe') {
    if (pants) add(body, rb(0.46, 0.26, 0.28, 0.06), pantsMat, 0, 0.03, 0);
    else add(body, rb(0.52, 0.3, 0.32, 0.06), faces(shortsSide, shortsMat, shortsMat, mat(c.trim)), 0, 0.02, 0);
    if (o.belt != null) {
      add(body, rb(0.47, 0.07, 0.29, 0.02), mat(o.belt), 0, 0.15, 0);
      add(body, rb(0.09, 0.07, 0.02, 0.008), tex(T.goldTexture(o.buckle ?? gold)), 0, 0.15, 0.15);
    }
  }

  // ================================================================ Kopf
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0.02);
  const faceMat = tex(T.faceTexture(def, def.idleFace ?? 'normal'));
  const style = def.hairStyle ?? 'short';
  const bald = style === 'bald' || style === 'shaved';
  const headW = 0.27 + belly * 0.05;
  const scalpMat = style === 'bald' ? skin : style === 'shaved' ? mat(new THREE.Color(c.hair).lerp(new THREE.Color(c.skin), 0.55).getHex()) : hair;
  add(head, rb(headW, 0.33, 0.29, 0.07), faces(skin, faceMat, bald ? skin : hair, scalpMat), 0, 0.16, 0);
  // Kiefer / Doppelkinn
  if (belly > 0.5) add(head, rb(headW + 0.02, 0.12, 0.24, 0.05), skin, 0, 0.02, 0.02);
  // Ohren
  if (style !== 'bob') {
    add(head, rb(0.04, 0.09, 0.06, 0.015), skin, headW / 2 + 0.01, 0.15, -0.01);
    add(head, rb(0.04, 0.09, 0.06, 0.015), skin, -headW / 2 - 0.01, 0.15, -0.01);
  }
  // Nase (leicht plastisch)
  add(head, rb(0.05, 0.08, 0.05, 0.02), skin, 0, 0.13, 0.15);
  // Haare
  if (style === 'short') {
    add(head, rb(headW + 0.03, 0.08, 0.31, 0.03), hair, 0, 0.33, -0.005);
  } else if (style === 'flat') {
    add(head, rb(headW + 0.03, 0.15, 0.31, 0.03), hair, 0, 0.37, 0);
  } else if (style === 'mohawk') {
    add(head, rb(0.07, 0.15, 0.32, 0.02), hair, 0, 0.37, 0);
  } else if (style === 'long') {
    add(head, rb(headW + 0.03, 0.08, 0.31, 0.03), hair, 0, 0.33, -0.005);
    add(head, rb(headW + 0.03, 0.36, 0.07, 0.03), hair, 0, 0.14, -0.16);
  } else if (style === 'curly') {
    add(head, rb(headW + 0.07, 0.13, 0.34, 0.06), hair, 0, 0.35, -0.01);
    add(head, rb(headW + 0.07, 0.22, 0.09, 0.04), hair, 0, 0.22, -0.15);
  } else if (style === 'bob') {
    // Pagenkopf: volles Haar bis zum Kiefer, gerader Pony
    add(head, rb(headW + 0.08, 0.1, 0.34, 0.05), hair, 0, 0.35, -0.01);
    add(head, rb(0.07, 0.34, 0.32, 0.03), hair, headW / 2 + 0.035, 0.16, -0.02);
    add(head, rb(0.07, 0.34, 0.32, 0.03), hair, -headW / 2 - 0.035, 0.16, -0.02);
    add(head, rb(headW + 0.08, 0.36, 0.08, 0.03), hair, 0, 0.16, -0.16);
    add(head, rb(headW + 0.04, 0.06, 0.03, 0.01), hair, 0, 0.29, 0.15);
  } else if (style === 'parted') {
    // Seitenscheitel mit Volumen + Koteletten
    add(head, rb(headW + 0.04, 0.09, 0.32, 0.04), hair, 0, 0.34, -0.005);
    add(head, rb(0.17, 0.06, 0.31, 0.03), hair, 0.05, 0.4, 0.005);
    add(head, rb(headW + 0.04, 0.24, 0.07, 0.03), hair, 0, 0.22, -0.155);
    add(head, rb(0.03, 0.14, 0.06, 0.01), hair, headW / 2 + 0.005, 0.2, 0.06);
    add(head, rb(0.03, 0.14, 0.06, 0.01), hair, -headW / 2 - 0.005, 0.2, 0.06);
  }
  // Schnauzer (plastisch)
  if (def.beard === 'mustache') {
    add(head, rb(0.15, 0.04, 0.04, 0.015), hair, 0, 0.075, 0.15);
    add(head, rb(0.03, 0.06, 0.035, 0.01), hair, 0.07, 0.05, 0.145);
    add(head, rb(0.03, 0.06, 0.035, 0.01), hair, -0.07, 0.05, 0.145);
  }
  // Krone
  if (o.hat === 'crown') {
    const goldMat = tex(T.goldTexture(gold));
    const velvet = tex(T.velvetTexture(0x7a0a14, 3));
    const ruby = mat({ color: 0xd01828, emissive: 0x300000 });
    const sapph = mat({ color: 0x2050d0, emissive: 0x000830 });
    const y0 = 0.42;
    const r = headW / 2 + 0.03;
    add(head, new THREE.CylinderGeometry(r, r * 0.96, 0.09, 12, 1, false), goldMat, 0, y0, 0);
    add(head, new THREE.SphereGeometry(r * 0.92, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), velvet, 0, y0 + 0.03, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(head, new THREE.ConeGeometry(0.025, 0.08, 4), goldMat, Math.sin(a) * r, y0 + 0.08, Math.cos(a) * r);
      add(head, new THREE.SphereGeometry(0.014, 4, 3), goldMat, Math.sin(a) * r, y0 + 0.13, Math.cos(a) * r);
      add(head, rb(0.03, 0.03, 0.01, 0.005), i % 2 ? sapph : ruby, Math.sin(a) * (r + 0.005), y0, Math.cos(a) * (r + 0.005), 0, a, 0);
    }
    add(head, new THREE.SphereGeometry(0.025, 6, 4), goldMat, 0, y0 + 0.17, 0);  // Knauf
  }
  body.add(head);

  // ================================================================ Arme
  const gloveSize = def.build.gloveSize ?? 1;
  const bare = gloveSize < 1;
  const gloveMat = tex(bare ? T.fistTexture(c.gloves) : T.gloveTexture(c.gloves));
  const cuffMat = mat(new THREE.Color(c.gloves).multiplyScalar(0.6).getHex());
  const tape = mat(c.tape ?? 0xf0ece0);
  const upperSleeve = o.sleeves != null ? tex(T.sleeveTexture(o.sleeves)) : null;
  const lowerSleeve = o.sleeves != null ? tex(T.sleeveTexture(o.lowerSleeves ?? o.sleeves, o.cuffs ?? null)) : null;
  const arms = {};
  for (const [key, side] of [['L', 1], ['R', -1]]) {
    const upperMat = upperSleeve ?? (tattoos.has(`arm${key}`) ? tex(T.armSkinTexture(c.skin, ink, true)) : skin);
    const arm = new THREE.Group();
    arm.position.set((0.34 * muscle + belly * 0.07) * side, 0.68, 0);
    if (top === 'robe') {
      // Puffärmel mit Goldband
      add(arm, new THREE.SphereGeometry(0.12 + belly * 0.02, 10, 8), tex(T.velvetTexture(o.shoulder ?? o.topColor, 4)), 0, -0.04, 0);
      add(arm, new THREE.TorusGeometry(0.1, 0.018, 4, 10), tex(T.goldTexture(gold)), 0, -0.13, 0, Math.PI / 2, 0, 0);
    } else {
      add(arm, rb(0.19 * muscle, 0.17, 0.19, 0.07), top === 'shirt' ? upperMat : skin, 0, -0.02, 0);
    }
    add(arm, rb(0.15 * muscle, 0.3, 0.15 * muscle, 0.05), upperMat, 0, -0.17, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    if (top === 'robe') {
      add(elbow, new THREE.CylinderGeometry(0.075, 0.095, 0.24, 8), lowerSleeve ?? skin, 0, -0.11, 0);  // Stulpe
    } else {
      add(elbow, rb(0.13 * muscle, 0.25, 0.13 * muscle, 0.045), lowerSleeve ?? skin, 0, -0.11, 0);
    }
    if (!bare) {
      add(elbow, rb(0.15, 0.06, 0.15, 0.02), tape, 0, -0.24, 0);
      add(elbow, rb(0.19, 0.08, 0.19, 0.03), cuffMat, 0, -0.29, 0);
    }
    const gs = 0.22 * gloveSize;
    add(elbow, rb(gs, gs * 1.05, gs * 1.15, gs * 0.35), gloveMat, 0, -0.27 - gs * 0.55, 0.012);
    add(elbow, rb(0.065 * gloveSize, 0.11 * gloveSize, 0.1 * gloveSize, 0.025), gloveMat, -0.12 * side * gloveSize, -0.26 - gs * 0.5, 0.05);
    arm.add(elbow);
    arm.userData.elbow = elbow;
    body.add(arm);
    arms[key] = arm;
  }

  // Blob-Schatten
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5 + belly * 0.12, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  // Gesichtsausdrücke (bei Bedarf erzeugt und gecacht)
  const idle = def.idleFace ?? 'normal';
  const faceCache = { [idle]: faceMat.map };
  let currentFace = idle;
  const setFace = (expr) => {
    if (expr === 'normal') expr = idle;
    if (expr === currentFace) return;
    currentFace = expr;
    faceCache[expr] ??= T.faceTexture(def, expr);
    faceMat.map = faceCache[expr];
  };

  return { root, pivot, body, head, arms, legs, cape, shadow, materials, setFace };
}
