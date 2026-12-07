import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CelMaterial, addOutline } from './art/CelMaterial.js';
import koenigUrl from '../assets/koenig.glb?url';
import seppUrl from '../assets/sepp.glb?url';
import heldUrl from '../assets/held.glb?url';
import wutUrl from '../assets/wut.glb?url';
import sweetUrl from '../assets/sweet.glb?url';
import wuerschtelUrl from '../assets/wuerschtel.glb?url';
import { buildGlbCape } from './glbCape.js';

/**
 * Charaktere als fertige 3D-Modelle (glTF, z.B. aus Tripo, in Blender an das Rig angepasst).
 *
 * Das Modell muss dieselben Gelenk-Knoten haben wie das Artwork-Modell:
 *   pivot → body → chest → head, armL/R → elbowL/R;  pivot → legs → legL/R → kneeL/R → ankleL/R
 *   (Vorwärts = +z, linke Hand = +x, Meter, Füße bei y = 0, senkrechte Beine für die Bein-IK)
 * Es liefert dieselbe Schnittstelle wie buildArtBoxer(), damit Fighter.js nichts davon merkt.
 *
 * Neues Modell einbinden: .glb nach src/assets/ legen und hier in MODELS eintragen (Schlüssel = Charakter-id).
 */
const MODELS = {
  koenig: {
    url: koenigUrl,
    height: 1.88,    // Zielgröße inkl. Krone in Metern (Artwork-König: 1,88 m, die glb-Datei hat 2,10 m)
    turn: 'auto',    // wie weit der Körper im Modell seitlich gedreht steht (Grad); 'auto' = aus Hüft- und Schulterlinie
    headTurn: 0,     // zusätzliche Kopfdrehung (Grad), falls der Kopf nicht gerade nach vorne schaut
    straighten: true,// Arme und Beine in die neutrale Grundhaltung (senkrecht) bringen, wie beim Artwork-Modell
    symmetric: true, // Schultern und Hüften links/rechts spiegelgleich setzen
    // Mantel mit Stoff-Physik (siehe glbCape.js); weglassen = starrer Mantel
    cape: {
      meshes: ['p0_chest', 'p9_chest', 'p10_chest'], cols: 9, rows: 9, pinBelow: 0.25, stiffness: 1.4,
      offset: { back: 0.05, out: 0.03 },   // hängenden Teil vom Körper weg (m)
      scale: 1.03,                         // minimal größer (nur waagerecht)
      gap: 0.05,                           // Mindestabstand Stoff <-> Körper/Arme (m)
      armRadius: 0.13,                     // Arme schieben den Stoff weg
      follow: { twist: 0.35, lag: 0.09, maxAngle: 0.3 },   // Umhang-Gelenk: 35 % der Brustdrehung, 0,09 s Verzögerung, max. 17°
      limit: { maxSwing: 0.55, minRadius: 0.95, maxOut: 0.35, maxRise: 0.6 }, // max. 31° seitlich, 35 cm nach außen, höchstens 60 % hochschwingen
    },
    shoulderCap: 0.95,   // Schulterkappen gegen offene Nähte bei erhobenen Armen (Größe relativ zum Arm; 0 = aus)
  },
  sepp: {
    url: seppUrl,
    height: 1.93,
    // Ginger-Mo: braune Haare, Augenbrauen und Schnurrbart rotblond färben (nur im Kopf-Bereich der Textur)
    recolor: [{ meshes: ['headMesh'], hue: [8, 48], light: [0.03, 0.42], sat: [0.12, 1], toHue: 19, satMul: 1.9, lightMul: 1.75 }],
    turn: 'auto',
    headTurn: 0,
    straighten: true,
    symmetric: true,
    shoulderCap: 0.95,
  },
  held: {
    url: heldUrl,
    height: 1.5,
    turn: 'auto',
    headTurn: 0,
    straighten: true,
    exact: true,     // Gelenke aus Blender unverändert (kein Neuschätzen)
    symmetric: true,
    shoulderCap: 0.95,
    // Der Umhang ist im Modell mit dem Oberkörper verschmolzen und ein Stück hängt am linken Knie.
    // split: diese Dreiecke werden zum eigenen Umhang (Stoff-Physik). Werte = Modellraum in Metern
    // (Figur steht bei y = 0, schaut nach +z). Der obere, eng anliegende Teil bleibt an der Brust.
    cape: {
      split: {
        chestMesh: { below: 0.62, behind: -0.08, side: 0.28, all: 0.45 },  // unter 0.62 m und (hinten oder seitlich), unter 0.45 m alles
        kneeLMesh: { pieceBehind: -0.15 },                               // ganze lose Teile, die hinter z = -0.15 reichen
      },
      cols: 7, rows: 8, pinBelow: 0.16, stiffness: 1.2,
      offset: { back: 0.03, out: 0.02 }, scale: 1.03, gap: 0.03,
      torsoFit: 0.45,   // Rumpf-Kugeln kleiner: der obere Umhangteil gehört noch zum Brust-Mesh und würde sie aufblähen
      armRadius: 0.07, legRadius: [0.1, 0.09],
      follow: { twist: 1, lag: 0.03, maxAngle: 0.06 },  // fast starr: oben schließt der Umhang an die Brust an
      limit: { maxSwing: 0.4, minRadius: 0.95, maxOut: 0.14, maxRise: 0.25 },
      damping: 0.965,   // kleiner, leichter Umhang: ruhiger, sonst flattert er bei jeder Drehung hoch
    },
  },
  // Dickkopf-Dieter: Locken, Brille, Ringelshirt, Jeans
  wut: {
    url: wutUrl,
    height: 1.75,
    turn: 'auto',
    headTurn: 0,
    straighten: true,
    exact: true,     // Gelenke aus Blender unverändert (kein Neuschätzen)
    symmetric: true,
    shoulderCap: 0.95,
  },
  sweet: {
    url: sweetUrl,
    height: 1.86,
    turn: 'auto',
    headTurn: 0,
    straighten: true,
    exact: true,     // Gelenke aus Blender unverändert (kein Neuschätzen)
    symmetric: true,
  },
  // Würschtel: dicker Mann mit Kappe und heller Jacke
  wuerschtel: {
    url: wuerschtelUrl,
    height: 1.75,
    turn: 'auto',
    headTurn: 0,
    straighten: true,
    exact: true,     // Gelenke aus Blender unverändert (kein Neuschätzen)
    symmetric: true,
  },
};
const cache = {};

export function loadGlbModels() {
  const loader = new GLTFLoader();
  return Promise.all(Object.entries(MODELS).map(([id, { url }]) =>
    loader.loadAsync(url).then((g) => { cache[id] = g; }).catch((e) => console.warn(`3D-Modell "${id}" konnte nicht geladen werden`, e))
  ));
}

export const glbReady = (id) => !!cache[id];

/** gemittelte Normalen je Position -> der Umriss reißt an harten Kanten nicht auf */
function addOutlineNormals(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const acc = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const a = acc.get(k) ?? [0, 0, 0];
    a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i);
    acc.set(k, a);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const a = acc.get(key(i));
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l;
  }
  geo.setAttribute('outlineNormal', new THREE.BufferAttribute(out, 3));
}

// ---------------------------------------------------------------- Umfärben (z.B. Haarfarbe)
/**
 * Färbt Bereiche der Modell-Textur um: nur Pixel innerhalb der UV-Flächen der genannten Meshes
 * und nur, wenn Farbton/Helligkeit/Sättigung in den angegebenen Bereichen liegen.
 *   { meshes, hue:[min,max] Grad, light:[min,max] 0..1, sat:[min,max] 0..1, toHue, satMul, lightMul }
 */
function recolorTexture(map, src, rules) {
  const img = map.image;
  const W = img.width, H = img.height;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, W, H);
  const px = data.data;
  for (const r of rules) {
    // Maske aus den UV-Dreiecken der Meshes (leicht verbreitert gegen Ränder)
    const mc = document.createElement('canvas');
    mc.width = W; mc.height = H;
    const mg = mc.getContext('2d');
    mg.fillStyle = mg.strokeStyle = '#fff';
    mg.lineWidth = 2;
    for (const name of r.meshes) {
      const m = src.getObjectByName(name);
      const uv = m?.geometry.attributes.uv;
      if (!uv) continue;
      const idx = m.geometry.index;
      const n = idx ? idx.count : uv.count;
      const at = (i) => (idx ? idx.getX(i) : i);
      mg.beginPath();
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v = at(i + k), x = uv.getX(v) * W, y = uv.getY(v) * H;   // glTF: v zählt von oben
          k ? mg.lineTo(x, y) : mg.moveTo(x, y);
        }
        mg.closePath();
      }
      mg.fill(); mg.stroke();
    }
    const mask = mg.getImageData(0, 0, W, H).data;
    for (let i = 0; i < px.length; i += 4) {
      if (mask[i] < 128) continue;
      const R = px[i] / 255, G = px[i + 1] / 255, B = px[i + 2] / 255;
      const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
      if (l < r.light[0] || l > r.light[1] || d < 1e-4) continue;
      const sat = d / (1 - Math.abs(2 * l - 1));
      if (sat < r.sat[0] || sat > r.sat[1]) continue;
      let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
      h = (h * 60 + 360) % 360;
      if (h < r.hue[0] || h > r.hue[1]) continue;
      // neue Farbe (HSL -> RGB)
      const s2 = Math.min(1, sat * (r.satMul ?? 1)), l2 = Math.min(0.85, l * (r.lightMul ?? 1));
      const C = (1 - Math.abs(2 * l2 - 1)) * s2, hh = (r.toHue ?? h) / 60, X = C * (1 - Math.abs((hh % 2) - 1)), m0 = l2 - C / 2;
      const [r1, g1, b1] = hh < 1 ? [C, X, 0] : hh < 2 ? [X, C, 0] : hh < 3 ? [0, C, X] : hh < 4 ? [0, X, C] : hh < 5 ? [X, 0, C] : [C, 0, X];
      px[i] = (r1 + m0) * 255; px[i + 1] = (g1 + m0) * 255; px[i + 2] = (b1 + m0) * 255;
    }
  }
  g.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(c);
  for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'generateMipmaps']) t[k] = map[k];
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- Rig aus der Geometrie
/*
 * Tripo-Modelle stehen in einer festen Pose (seitlich gedreht, Arme gebeugt, Füße versetzt),
 * und die Gelenk-Knoten aus Blender liegen nur ungefähr. Die Animation in Fighter.js erwartet aber
 * die neutrale Grundhaltung des Artwork-Modells. Darum wird das Rig beim Laden neu aufgebaut:
 *   1. echte Gelenkpunkte aus den Schnittkanten der Teile (z.B. Oberarm|Unterarm teilen sich Vertices)
 *   2. Körper gerade drehen, Arme/Beine senkrecht stellen (jedes Teil dreht um sein eigenes Gelenk)
 *   3. auf Zielgröße skalieren
 * Die Gelenk-Knoten selbst bleiben unverdreht (wie im Artwork-Modell); Drehung und Skalierung jedes
 * Teils sitzen in einer Zwischengruppe "rest" zwischen Gelenk und Meshes.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);

/** Vertices der direkten Mesh-Kinder eines Gelenks, in Weltkoordinaten */
function segmentVerts(node) {
  const out = [];
  for (const m of node.children) {
    if (!m.isMesh) continue;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) out.push(V().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  }
  return out;
}
const centroid = (pts) => pts.reduce((a, p) => a.add(p), V()).divideScalar(Math.max(pts.length, 1));

/** Mitte der gemeinsamen Vertices zweier Teile = Gelenkpunkt an der Schnittkante */
function seam(a, b) {
  const key = (p) => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;
  const set = new Set(a.map(key));
  const shared = b.filter((p) => set.has(key(p)));
  return shared.length >= 3 ? centroid(shared) : null;
}

/** Mittelpunkt der 5 % Vertices, die am weitesten von `from` entfernt sind (Ende eines Teils) */
function farEnd(pts, from) {
  const s = pts.slice().sort((p, q) => q.distanceToSquared(from) - p.distanceToSquared(from));
  return centroid(s.slice(0, Math.max(3, Math.round(s.length * 0.05))));
}

/** Drehung, die erst den Körper gerade dreht (yaw) und dann `dir` senkrecht nach unten stellt */
function straightRot(yaw, dir, on) {
  if (!on || dir.lengthSq() < 1e-8) return yaw.clone();
  const d = dir.clone().applyQuaternion(yaw).normalize();
  return new THREE.Quaternion().setFromUnitVectors(d, DOWN).multiply(yaw);
}

/** hängt die Meshes eines Gelenks in eine Zwischengruppe: Drehung um den Gelenkpunkt + Skalierung */
function restGroup(node, origin, quat, scale) {
  const g = new THREE.Group();
  g.name = `${node.name}_rest`;
  g.quaternion.copy(quat);
  g.scale.setScalar(scale);
  for (const m of node.children.filter((c) => c.isMesh)) {
    const wp = V().setFromMatrixPosition(m.matrixWorld);
    m.position.copy(wp.sub(origin));
    g.add(m);
  }
  node.add(g);
}

function rebuildRig(src, j, cfg) {
  src.updateMatrixWorld(true);
  // exact: das Modell wurde in Blender schon gerade gestellt und die Gelenke sitzen richtig -> unverändert übernehmen
  if (cfg.exact) {
    const ay = (n) => V().setFromMatrixPosition(n.matrixWorld).y;
    return { ankleY: { L: ay(j.ankleL), R: ay(j.ankleR) } };
  }
  const W = (n) => V().setFromMatrixPosition(n.matrixWorld);
  const vt = {};
  for (const [k, n] of Object.entries(j)) if (k !== 'legs') vt[k] = segmentVerts(n);

  // 1. Gelenkpunkte aus den Schnittkanten (Rückfall: Knoten aus Blender)
  const o = {};
  for (const k of ['L', 'R']) {
    o['elbow' + k] = seam(vt['arm' + k], vt['elbow' + k]) ?? W(j['elbow' + k]);
    const top = vt['arm' + k].length ? farEnd(vt['arm' + k], o['elbow' + k]) : W(j['arm' + k]);
    o['arm' + k] = o['elbow' + k].clone().lerp(top, 0.85);
    o['knee' + k] = seam(vt['leg' + k], vt['knee' + k]) ?? W(j['knee' + k]);
    o['leg' + k] = vt['leg' + k].length
      ? o['knee' + k].clone().lerp(centroid(vt['leg' + k]), 2)   // Oberschenkel-Mitte gespiegelt am Knie
      : W(j['leg' + k]);
    // Reicht das Oberschenkel-Mesh bis übers Becken (Gesäß/Hüfte mit drin), liegt die Schätzung zu hoch:
    // dann Höhe und Breite vom Blender-Knoten nehmen, nur die Tiefe (Stellung) aus der Geometrie
    const node = W(j['leg' + k]);
    if (o['leg' + k].y > node.y + 0.06) o['leg' + k].set(node.x, node.y, o['leg' + k].z);
    o['ankle' + k] = seam(vt['knee' + k], vt['ankle' + k]) ?? W(j['ankle' + k]);
  }
  o.body = o.legL.clone().lerp(o.legR, 0.5);
  o.chest = seam(vt.body, vt.chest) ?? W(j.chest);
  o.head = W(j.head);

  // 2. Körperdrehung: Hüft- und Schulterlinie sollen parallel zur x-Achse liegen
  let turn = cfg.turn;
  if (turn === 'auto') {
    const a = o.legL.clone().sub(o.legR).setY(0).normalize().add(o.armL.clone().sub(o.armR).setY(0).normalize());
    turn = THREE.MathUtils.radToDeg(Math.atan2(-a.z, a.x));
  }
  const yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), THREE.MathUtils.degToRad(-turn));
  const headQ = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), THREE.MathUtils.degToRad(cfg.headTurn ?? 0));

  // 3. Skalierung auf Zielgröße
  const box = new THREE.Box3().setFromObject(src);
  const s = cfg.height ? cfg.height / (box.max.y - Math.min(0, box.min.y)) : 1;

  const st = cfg.straighten !== false;
  const R = { body: yaw, chest: yaw, head: headQ };
  for (const k of ['L', 'R']) {
    R['arm' + k] = straightRot(yaw, o['elbow' + k].clone().sub(o['arm' + k]), st);
    const fore = vt['elbow' + k].length ? centroid(vt['elbow' + k]) : o['elbow' + k].clone().add(DOWN);
    R['elbow' + k] = straightRot(yaw, fore.sub(o['elbow' + k]), st);
    R['leg' + k] = straightRot(yaw, o['knee' + k].clone().sub(o['leg' + k]), st);
    R['knee' + k] = straightRot(yaw, o['ankle' + k].clone().sub(o['knee' + k]), st);
    R['ankle' + k] = yaw;
  }
  // neue (lokale) Gelenkpositionen: Abstand zum Elterngelenk, mit dessen Drehung und Skalierung
  const rel = (q, from, to) => o[to].clone().sub(o[from]).applyQuaternion(q).multiplyScalar(s);

  for (const k of Object.keys(R)) { restGroup(j[k], o[k], R[k], s); j[k].rotation.set(0, 0, 0); }

  j.body.position.set(0, o.body.y * s, 0);
  j.chest.position.copy(rel(yaw, 'body', 'chest'));
  j.head.position.copy(rel(yaw, 'chest', 'head'));
  j.legs.position.set(0, 0, 0);
  for (const k of ['L', 'R']) {
    j['arm' + k].position.copy(rel(yaw, 'chest', 'arm' + k));
    j['elbow' + k].position.copy(rel(R['arm' + k], 'arm' + k, 'elbow' + k));
    j['leg' + k].position.copy(rel(yaw, 'body', 'leg' + k)).add(j.body.position);
    j['knee' + k].position.copy(rel(R['leg' + k], 'leg' + k, 'knee' + k));
    j['ankle' + k].position.copy(rel(R['knee' + k], 'knee' + k, 'ankle' + k));
  }
  // Knöchelhöhe über dem Boden wie im Modell (gestreckte Beine sind länger -> Knie bleiben leicht gebeugt)
  const ankleY = { L: o.ankleL.y * s, R: o.ankleR.y * s };
  if (cfg.symmetric !== false) {
    j.chest.position.x = 0;
    j.head.position.x = 0;
    for (const n of ['arm', 'leg']) {   // Unter-/Oberteile behalten ihre Länge, sonst klaffen Lücken
      const L = j[n + 'L'].position, Rr = j[n + 'R'].position;
      const x = (L.x - Rr.x) / 2, y = (L.y + Rr.y) / 2, z = (L.z + Rr.z) / 2;
      L.set(x, y, z); Rr.set(-x, y, z);
    }
    ankleY.L = ankleY.R = (ankleY.L + ankleY.R) / 2;
  }
  return { ankleY };
}

// ---------------------------------------------------------------- Umhang heraustrennen / Schulterkappen
/** Zusammenhängende Teile (über gemeinsame Positionen) -> Teil-Nummer je Vertex */
function components(geo) {
  const pos = geo.attributes.position, idx = geo.index;
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const first = new Map(), rep = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { const k = key(i); if (!first.has(k)) first.set(k, i); rep[i] = first.get(k); }
  const par = Int32Array.from({ length: pos.count }, (_, i) => i);
  const f = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const n = idx ? idx.count : pos.count;
  for (let t = 0; t < n; t += 3) {
    const a = f(rep[idx ? idx.getX(t) : t]), b = f(rep[idx ? idx.getX(t + 1) : t + 1]), c = f(rep[idx ? idx.getX(t + 2) : t + 2]);
    par[a] = c; par[f(b)] = c;
  }
  return Int32Array.from({ length: pos.count }, (_, i) => f(rep[i]));
}

/**
 * Dreiecke nach Regel aus Meshes herausschneiden und zu einem neuen Mesh (Weltkoordinaten der Ruhelage) zusammenfügen.
 * rules: { meshName: { below, behind, side, all } | { pieceBehind } }
 */
function splitCape(root, rules, name) {
  root.updateMatrixWorld(true);
  const out = { position: [], normal: [], uv: [], outlineNormal: [] };
  let material = null;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [meshName, r] of Object.entries(rules)) {
    const m = root.getObjectByName(meshName);
    if (!m) continue;
    const geo = m.geometry, pos = geo.attributes.position;
    if (!geo.index) geo.setIndex([...Array(pos.count).keys()]);
    const idx = geo.index;
    const W = (i) => v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).clone();
    let take;
    if (r.pieceBehind != null) {
      const comp = components(geo), minZ = new Map();
      for (let i = 0; i < pos.count; i++) minZ.set(comp[i], Math.min(minZ.get(comp[i]) ?? Infinity, W(i).z));
      take = (a) => minZ.get(comp[a]) < r.pieceBehind;
    }
    const keep = [], moved = [];
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      let hit;
      if (take) hit = take(a);
      else {
        const p = W(a).add(W(b)).add(W(c)).multiplyScalar(1 / 3);
        hit = p.y < r.below && (p.z < r.behind || Math.abs(p.x) > r.side || p.y < r.all);
      }
      (hit ? moved : keep).push(a, b, c);
    }
    if (!moved.length) continue;
    geo.setIndex(keep);           // Umriss-Mesh teilt die Geometrie -> automatisch mit
    material = m.material;
    nm.getNormalMatrix(m.matrixWorld);
    const nor = geo.attributes.normal, uv = geo.attributes.uv, on = geo.attributes.outlineNormal;
    for (const i of moved) {
      out.position.push(...W(i).toArray());
      out.normal.push(...v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().toArray());
      out.outlineNormal.push(...v.fromBufferAttribute(on ?? nor, i).applyMatrix3(nm).normalize().toArray());
      out.uv.push(uv.getX(i), uv.getY(i));
    }
  }
  if (!out.position.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  g.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(out.outlineNormal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  addOutline(mesh);
  root.add(mesh);
  return mesh;
}

/**
 * Schulterkappe: kleine Kugel im Schultergelenk, mit der Farbe des Ärmels (UV vom nächsten Arm-Vertex).
 * In Ruhe liegt sie unsichtbar im Körper; hebt sich der Arm, füllt sie die offene Naht.
 * polygonOffset schiebt sie in der Tiefe minimal nach hinten -> kein Flimmern mit dem Ärmel.
 */
function addShoulderCaps(root, j, factor, materials) {
  root.updateMatrixWorld(true);
  for (const k of ['L', 'R']) {
    const arm = j['arm' + k];
    const rest = arm.children.find((c) => c.name.endsWith('_rest')) ?? arm;
    const mesh = rest.children.find((c) => c.isMesh);
    if (!mesh) continue;
    const J = new THREE.Vector3().setFromMatrixPosition(arm.matrixWorld);
    const pos = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv;
    const P = [];
    for (let i = 0; i < pos.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
    const d = P.map((p) => p.distanceTo(J)).sort((a, b) => a - b);
    const r = d[Math.floor(d.length * 0.1)] * factor;
    const geo = new THREE.SphereGeometry(r, 12, 9);
    const sp = geo.attributes.position, suv = geo.attributes.uv;
    const w = new THREE.Vector3();
    for (let i = 0; i < sp.count; i++) {
      w.fromBufferAttribute(sp, i).add(J);
      let best = 0, bd = Infinity;
      for (let q = 0; q < P.length; q++) { const dd = P[q].distanceToSquared(w); if (dd < bd) { bd = dd; best = q; } }
      suv.setXY(i, uv.getX(best), uv.getY(best));
    }
    geo.setAttribute('outlineNormal', geo.attributes.normal.clone());
    const mat = new CelMaterial(mesh.material.map, { side: THREE.FrontSide, crease: false });
    mat.polygonOffset = true; mat.polygonOffsetFactor = 2; mat.polygonOffsetUnits = 2;
    materials.push(mat);
    const cap = new THREE.Mesh(geo, mat);
    cap.name = 'shoulderCap' + k;
    arm.add(cap);                 // Gelenk ist in Ruhe ungedreht: Kugelmitte = Gelenk
  }
}

export function buildGlbBoxer(def) {
  const src = cache[def.id].scene.clone(true);
  const find = (name) => {
    let r = null;
    src.traverse((o) => { if (!r && o.name === name) r = o; });
    if (!r) throw new Error(`Gelenk "${name}" fehlt im 3D-Modell von ${def.id}`);
    return r;
  };

  // Materialien: Cel-Shader mit der Textur des Modells (gleicher Look wie die Artwork-Figuren)
  const materials = [];
  const celCache = new Map();
  // erst sammeln, dann umbauen: addOutline() hängt neue Meshes an, die traverse sonst endlos mitbesuchen würde
  const meshes = [];
  src.traverse((o) => { if (o.isMesh) meshes.push(o); });
  // Umfärben (einmal je Modell, danach aus dem Zwischenspeicher)
  const recolor = MODELS[def.id].recolor;
  if (recolor) {
    const C = cache[def.id];
    C.recolored ??= new Map();
    for (const o of meshes) {
      const map = o.material.map;
      if (!map?.image) continue;
      if (!C.recolored.has(map)) C.recolored.set(map, recolorTexture(map, src, recolor));
      o.material = o.material.clone();
      o.material.map = C.recolored.get(map);
    }
  }
  for (const o of meshes) {
    const map = o.material.map;
    if (!celCache.has(map)) {
      const m = new CelMaterial(map, { side: THREE.DoubleSide, crease: false });
      materials.push(m);
      celCache.set(map, m);
    }
    o.material = celCache.get(map);
    o.geometry = o.geometry.clone();
    if (!o.geometry.attributes.outlineNormal) addOutlineNormals(o.geometry);
    addOutline(o);
  }

  const root = new THREE.Group();
  const pivot = find('pivot');
  const body = find('body'), chest = find('chest'), head = find('head'), legs = find('legs');
  const j = { body, chest, head, legs };
  for (const k of ['L', 'R']) for (const n of ['arm', 'elbow', 'leg', 'knee', 'ankle']) j[n + k] = find(n + k);
  const rig = rebuildRig(src, j, MODELS[def.id]);

  const arms = {}, legInfo = {};
  for (const k of ['L', 'R']) {
    const arm = j['arm' + k];
    arm.userData.elbow = j['elbow' + k];
    arms[k] = arm;
    const leg = j['leg' + k], knee = j['knee' + k], ankle = j['ankle' + k];
    leg.rotation.order = 'ZXY';
    legInfo[k] = {
      leg, knee, ankle,
      hipOffset: leg.position.clone().sub(body.position),   // relativ zum Becken
      l1: knee.position.length(),
      l2: ankle.position.length(),
      ankleY: rig.ankleY[k],
      homeX: leg.position.x * 1.15,
    };
  }
  // erst nach dem Suchen umhängen: find() durchsucht src, und pivot wäre sonst schon weg
  root.add(pivot);
  // Höhe aus dem Modell
  const box = new THREE.Box3().setFromObject(root);

  // Mantel-Physik: Mantel-Meshes an ein schwingendes Stoffgitter hängen
  let cloth = null;
  const capeCfg = MODELS[def.id].cape;
  if (capeCfg) {
    let capeMeshes;
    if (capeCfg.split) {
      const m = splitCape(root, capeCfg.split, 'capeSplit');
      capeMeshes = m ? [m] : [];
    } else capeMeshes = capeCfg.meshes.map((n) => src.getObjectByName(n) ?? pivot.getObjectByName(n)).filter(Boolean);
    if (capeMeshes.length) {
      // eigenes Material: polygonOffset zieht den Umhang minimal nach vorne -> kein Flimmern, wo er auf dem Körper aufliegt
      const capeMats = new Map();
      for (const m of capeMeshes) {
        const map = m.material.map;
        if (!capeMats.has(map)) {
          const mat = new CelMaterial(map, { side: THREE.DoubleSide, crease: false });
          mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1;
          materials.push(mat);
          capeMats.set(map, mat);
        }
        m.material = capeMats.get(map);
      }
      root.updateMatrixWorld(true);
      const jw = Object.fromEntries(Object.entries(j).map(([n, node]) => [n, { group: node, pos: new THREE.Vector3().setFromMatrixPosition(node.matrixWorld) }]));
      cloth = buildGlbCape(root, chest, jw, capeMeshes, capeCfg);
    }
  }
  if (MODELS[def.id].shoulderCap) addShoulderCaps(root, j, MODELS[def.id].shoulderCap, materials);

  const hipWidth = Math.abs(legInfo.L.leg.position.x - legInfo.R.leg.position.x);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.35 + hipWidth * 0.6, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  return {
    rig: 'art', root, pivot, body, chest, chestMesh: null, head, arms, legs, legInfo, cloth, shadow, materials,
    setFace() {}, setExpression() {},          // fertige Modelle haben ein festes Gesicht
    hipY: body.position.y, hipZ: body.position.z, height: box.max.y, cape: null,
  };
}
