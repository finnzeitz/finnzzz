import * as THREE from 'three';
import { atlasTexture, faceTexture, ATLAS_W, ATLAS_H } from './sheet.js';
import { ART_SPECS } from './specs.js';
import { Cloth } from './Cloth.js';
import { LOOK } from '../../config/look.js';
import { CelMaterial, addOutline } from './CelMaterial.js';

/** Ausdrucks-Namen der öffentlichen API -> interne Namen */
export const EXPRESSIONS = {
  neutral: 'normal', wuetend: 'angry', grinsen: 'grin', getroffen: 'hurt', ueberrascht: 'surprised',
};

/**
 * Baut einen Boxer direkt aus dem Artwork:
 * Jedes Körperteil ist ein "Loft" entlang der vermessenen Silhouette (vorne + seitlich),
 * die Textur wird pro Dreieck aus der passenden Ansicht (vorne / Seite / hinten) projiziert.
 *
 * Hierarchie (Vorwärts = +z, linke Hand = +x, Maße in Metern):
 *   root → pivot ─┬─ body (Becken) ─┬─ Becken/Rock
 *                 │                 └─ chest (Taille) ─┬─ Oberkörper
 *                 │                                    ├─ head (Hals)
 *                 │                                    └─ arms.L/R (Schulter) → elbow
 *                 └─ legs ─ leg.L/R (Hüfte, per IK) → knee → ankle
 */
export function buildArtBoxer(def, spec = ART_SPECS[def.id]) {
  const V = spec.view;
  const s = V.scale;
  const atlas = atlasTexture(ART_SPECS);
  const toModel = ([x, y, z]) => new THREE.Vector3((x - V.cx) / s, (V.feetFront - y) / s, (z - V.cz) / s);

  // ---------------------------------------------------------------- Materialien
  const materials = [];
  // Toon-/Cel-Shader (Werte in src/config/look.js)
  const makeMat = (map, extra = {}) => {
    const m = new CelMaterial(map, extra);
    materials.push(m);
    return m;
  };
  const bodyMat = makeMat(atlas);
  const faceMat = makeMat(faceTexture(spec, 'normal'));

  // ---------------------------------------------------------------- Gelenke
  const J = spec.joints;
  const mirrorX = (p, m) => [2 * m - p[0], p[1], p[2]];
  const jp = {
    body: toModel(J.hips),
    chest: toModel(J.waist),
    head: toModel(J.neck),
    armR: toModel(J.shoulder), armL: toModel(mirrorX(J.shoulder, spec.mirror.arm)),
    elbowR: toModel(J.elbow), elbowL: toModel(mirrorX(J.elbow, spec.mirror.arm)),
    legR: toModel(J.hip), legL: toModel(mirrorX(J.hip, spec.mirror.leg)),
    kneeR: toModel(J.knee), kneeL: toModel(mirrorX(J.knee, spec.mirror.leg)),
    ankleR: toModel(J.ankle), ankleL: toModel(mirrorX(J.ankle, spec.mirror.leg)),
  };
  const group = (name, parent, parentName) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.copy(jp[name]);
    if (parentName) g.position.sub(jp[parentName]);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  const body = group('body', pivot);
  const chest = group('chest', body, 'body');
  const head = group('head', chest, 'chest');
  const groups = { body, chest, head };
  const arms = {};
  const legParts = {};
  const legs = new THREE.Group();
  pivot.add(legs);
  for (const k of ['L', 'R']) {
    const arm = group(`arm${k}`, chest, 'chest');
    const elbow = group(`elbow${k}`, arm, `arm${k}`);
    arm.userData.elbow = elbow;
    arms[k] = arm;
    groups[`arm${k}`] = arm;
    groups[`elbow${k}`] = elbow;
    const leg = group(`leg${k}`, legs);
    leg.rotation.order = 'ZXY';
    const knee = group(`knee${k}`, leg, `leg${k}`);
    const ankle = group(`ankle${k}`, knee, `knee${k}`);
    legParts[k] = { leg, knee, ankle };
    groups[`leg${k}`] = leg;
    groups[`knee${k}`] = knee;
    groups[`ankle${k}`] = ankle;
  }

  // ---------------------------------------------------------------- Teile
  let chestMesh = null;
  for (const part of spec.parts) {
    const sides = part.limb ? ['R', 'L'] : [''];
    for (const k of sides) {
      let kf = part.kf;
      if (k === 'L' && kf) {
        const m = spec.mirror[part.limb];
        kf = kf.map(([y, xl, xr, zb, zf]) => [y, 2 * m - xr, 2 * m - xl, zb, zf]);
      }
      const jointName = part.limb ? `${part.joint}${k}` : part.joint;
      const { main, face } = partGeometry(part, kf, spec);
      const offset = jp[jointName];
      const g = groups[jointName];
      main.translate(-offset.x, -offset.y, -offset.z); // (Normalen bleiben gleich)
      const mesh = new THREE.Mesh(main, bodyMat);
      g.add(mesh);
      addOutline(mesh);
      if (part.name === 'chest') chestMesh = mesh;
      if (face) {
        face.translate(-offset.x, -offset.y, -offset.z);
        const fm = new THREE.Mesh(face, faceMat);
        g.add(fm);
        addOutline(fm);
      }
    }
  }

  // ---------------------------------------------------------------- Umhang
  let cloth = null;
  if (spec.cape) {
    const capeMat = makeMat(atlas, { side: THREE.DoubleSide, flat: true, crease: false });
    cloth = new Cloth(spec.cape, {
      anchor: chest, anchorPos: jp.chest, material: capeMat,
      joints: Object.fromEntries(Object.entries(groups).map(([n, g]) => [n, { group: g, pos: jp[n] }])),
      uvScale: [1 / ATLAS_W, 1 / ATLAS_H],
    });
  }

  // Blob-Schatten
  const hipWidth = Math.abs(jp.legL.x - jp.legR.x);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.35 + hipWidth * 0.6, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  // Gesichtsausdrücke
  let currentFace = 'normal';
  const setFace = (expr) => {
    if (expr === def.idleFace || expr === 'smirk') expr = 'normal';
    if (expr === currentFace) return;
    currentFace = expr;
    faceMat.map = faceTexture(spec, expr);
  };
  /** Öffentliche API: setExpression("neutral" | "wuetend" | "grinsen" | "getroffen" | "ueberrascht") */
  const setExpression = (name) => setFace(EXPRESSIONS[name] ?? name);

  const legInfo = {};
  for (const k of ['L', 'R']) {
    legInfo[k] = {
      ...legParts[k],
      hipOffset: jp[`leg${k}`].clone().sub(jp.body), // relativ zum Becken
      l1: jp[`leg${k}`].distanceTo(jp[`knee${k}`]),
      l2: jp[`knee${k}`].distanceTo(jp[`ankle${k}`]),
      ankleY: jp[`ankle${k}`].y,
      homeX: jp[`leg${k}`].x * 1.15,
    };
    legParts[k].leg.position.copy(jp[`leg${k}`]);
  }

  return {
    rig: 'art', root, pivot, body, chest, chestMesh, head, arms, legs, legInfo, cloth, shadow, materials, setFace, setExpression,
    hipY: jp.body.y, hipZ: jp.body.z, height: spec.height, cape: null,
  };
}

// ==================================================================== Block-Geometrie + Projektion
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Baut ein Körperteil aus gestapelten, leicht abgeschrägten Quadern (Achteck-Querschnitt).
 * Ringe nur an den Keyframes -> gerade Flächen, harte Kanten, wenige Polygone.
 */
function blockGeometry(part, kf, spec) {
  const V = spec.view;
  const s = V.scale;
  const bevel = part.bevel ?? LOOK.blocky.bevel;
  const [pw, pd] = spec.proportions?.[part.group ?? part.name] ?? [1, 1];
  const SEG = 8;
  const rings = kf.map(([y, xl, xr, zb, zf]) => {
    const X = ((xl + xr) / 2 - V.cx) / s, Y = (V.feetFront - y) / s, Z = ((zb + zf) / 2 - V.cz) / s;
    const a = ((xr - xl) / 2 / s) * pw, b = ((zf - zb) / 2 / s) * pd;
    // Achteck = Quader mit abgeschrägten Kanten: (+x vorne), (+z vorne) ...
    const k = 1 - bevel;
    const pts = [[a, -b * k], [a, b * k], [a * k, b], [-a * k, b], [-a, b * k], [-a, -b * k], [-a * k, -b], [a * k, -b]];
    return { c: new THREE.Vector3(X, Y, Z), p: pts.map(([px, pz]) => new THREE.Vector3(X + px, Y, Z + pz)) };
  });
  const R = rings.length;
  const v = (i, j) => rings[i].p[((j % SEG) + SEG) % SEG];
  const tris = [];
  const norm = (A, B, C) => {
    const n = B.clone().sub(A).cross(C.clone().sub(A));
    return n.lengthSq() < 1e-12 ? null : n.normalize();
  };
  // Flächen-Normalen der Seitenquads
  const qn = [];
  for (let i = 0; i < R - 1; i++) {
    qn.push([]);
    for (let j = 0; j < SEG; j++) qn[i].push(norm(v(i, j), v(i, j + 1), v(i + 1, j)) ?? norm(v(i, j + 1), v(i + 1, j + 1), v(i + 1, j)) ?? UP);
  }
  const th = Math.cos(THREE.MathUtils.degToRad(LOOK.blocky.creaseAngle));
  const hard = (n1, n2) => (n1.dot(n2) < th ? 1 : 0);
  const hv = (i, j) => hard(qn[i][(j - 1 + SEG) % SEG], qn[i][j % SEG]);
  const hr = (r, j) => hard(r === 0 ? UP : qn[r - 1][j], r === R - 1 ? DOWN : qn[r][j]);
  // Dreiecke: [A, B, C], Kantenflags gegenüber A, B, C
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < SEG; j++) {
      const A = v(i, j), B = v(i, j + 1), C = v(i + 1, j), D = v(i + 1, j + 1);
      tris.push({ v: [A, B, C], e: [0, hv(i, j), hr(i, j)] });
      tris.push({ v: [B, D, C], e: [hr(i + 1, j), 0, hv(i, j + 1)] });
    }
  }
  // Deckel oben/unten (flach)
  const top = rings[0].c, bot = rings[R - 1].c;
  for (let j = 0; j < SEG; j++) {
    tris.push({ v: [top, v(0, j + 1), v(0, j)], e: [hr(0, j), 0, 0] });
    tris.push({ v: [bot, v(R - 1, j), v(R - 1, j + 1)], e: [hr(R - 1, j), 0, 0] });
  }
  return tris;
}

/** Krone: achteckiges Band + Zacken + Samtkuppel, aus wenigen Faces */
function crownGeometry(part, spec) {
  const V = spec.view, s = V.scale;
  const c = part.crown;
  const toM = (x, y, z) => new THREE.Vector3((x - V.cx) / s, (V.feetFront - y) / s, (z - V.cz) / s);
  const cx = (c.x[0] + c.x[1]) / 2, cz = (c.z[0] + c.z[1]) / 2;
  const a = (c.x[1] - c.x[0]) / 2, b = (c.z[1] - c.z[0]) / 2;
  const N = 8;
  const ring = (y, grow = 1) => Array.from({ length: N }, (_, j) => {
    const t = (j / N) * Math.PI * 2 + Math.PI / N;
    return toM(cx + Math.cos(t) * a * grow, y, cz + Math.sin(t) * b * grow);
  });
  const lo = ring(c.bottom), hi = ring(c.top, 1.04);
  const tris = [];
  for (let j = 0; j < N; j++) {
    const A = hi[j], B = hi[(j + 1) % N], C = lo[j], D = lo[(j + 1) % N];
    // Band (außen) – Normalen nach außen: Reihenfolge wie bei den Blöcken
    tris.push({ v: [A, B, C], e: [0, 1, 1] }, { v: [B, D, C], e: [1, 0, 1] });
    // Zacke über jeder Ecke (beidseitig)
    const mid = A.clone().lerp(B, 0.5);
    const out = mid.clone().sub(toM(cx, c.top, cz)).setY(0).normalize().multiplyScalar(0.012);
    const apex = toM(cx + Math.cos(((j + 0.5) / N) * Math.PI * 2 + Math.PI / N) * a * 1.08, c.spike, cz + Math.sin(((j + 0.5) / N) * Math.PI * 2 + Math.PI / N) * b * 1.08).add(out);
    tris.push({ v: [A, B, apex].reverse(), e: [1, 1, 1] }, { v: [A, B, apex], e: [1, 1, 1] });
  }
  // Samtkuppel innen
  const dome = toM(cx, c.dome, cz);
  for (let j = 0; j < N; j++) tris.push({ v: [dome, hi[(j + 1) % N].clone().lerp(dome, 0.15), hi[j].clone().lerp(dome, 0.15)], e: [0, 0, 0] });
  return tris;
}

/** Textur pro Face aus der passenden Ansicht + Flat-Normalen + Kanten-Daten für den Shader */
function projectTriangles(tris, part, spec) {
  const V = spec.view;
  const s = V.scale;
  const sideP = spec.sidePatch;
  const usePatch = part.side === 'patched' && sideP;
  const face = part.face ? spec.face.rect : null;
  // gemittelte Normalen (nur für die Outline-Hülle, damit sie an Kanten nicht aufreißt)
  const smooth = new Map();
  const key = (p) => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
  for (const t of tris) {
    const n = t.v[1].clone().sub(t.v[0]).cross(t.v[2].clone().sub(t.v[0]));
    t.n = n.lengthSq() < 1e-14 ? null : n.clone().normalize();
    if (!t.n) continue;
    for (const p of t.v) {
      const k = key(p);
      if (!smooth.has(k)) smooth.set(k, new THREE.Vector3());
      smooth.get(k).add(t.n);
    }
  }
  const out = { main: newBuf(), face: newBuf() };
  const bary = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const t of tris) {
    if (!t.n) continue;
    const n = t.n;
    const ax = Math.abs(n.x), az = Math.abs(n.z);
    let view = ax > az * (part.sideBias ?? 1.15) ? 'side' : n.z >= 0 ? 'front' : 'back';
    if (view === 'back' && part.backAs === 'front') view = 'front';
    const isFace = face && view === 'front';
    const o = isFace ? out.face : out.main;
    t.v.forEach((q, k) => {
      let px, py;
      if (view === 'front') { px = V.cx + q.x * s; py = V.feetFront - q.y * s; }
      else if (view === 'back') { px = V.cxBack - q.x * s; py = V.feetBack - q.y * s; }
      else {
        px = V.cz + q.z * s; py = V.feetSide - q.y * s;
        if (usePatch) { px += sideP.dst[0] - sideP.src[0]; py += sideP.dst[1] - sideP.src[1]; }
      }
      o.p.push(q.x, q.y, q.z);
      o.n.push(n.x, n.y, n.z);
      const sn = smooth.get(key(q)).clone().normalize();
      o.on.push(sn.x, sn.y, sn.z);
      o.b.push(...bary[k]);
      o.e.push(...t.e);
      if (isFace) o.uv.push((px - face[0]) / (face[2] - face[0]), 1 - (py - face[1]) / (face[3] - face[1]));
      else o.uv.push(px / ATLAS_W, 1 - py / ATLAS_H);
    });
  }
  return { main: makeBuf(out.main), face: makeBuf(out.face) };
}

function newBuf() { return { p: [], n: [], on: [], b: [], e: [], uv: [] }; }
function makeBuf(o) {
  if (!o.p.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
  g.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(o.on, 3));
  g.setAttribute('bary', new THREE.Float32BufferAttribute(o.b, 3));
  g.setAttribute('edgeMask', new THREE.Float32BufferAttribute(o.e, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
  return g;
}

function partGeometry(part, kf, spec) {
  const tris = part.crown ? crownGeometry(part, spec) : blockGeometry(part, kf, spec);
  return projectTriangles(tris, part, spec);
}
