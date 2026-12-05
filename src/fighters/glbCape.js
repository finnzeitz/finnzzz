import * as THREE from 'three';
import { Cloth } from './art/Cloth.js';

/**
 * Stoff-Physik für einen fertig modellierten Mantel (glb).
 *
 * Der Mantel selbst bleibt das Original-Mesh aus dem Modell (Textur, Fell, Falten).
 * Darunter liegt ein grobes, unsichtbares Stoffgitter (cols × rows Punkte) auf der Manteloberfläche,
 * das mit der Verlet-Simulation aus Cloth.js schwingt. Jeder Mantel-Vertex hängt an "seiner" Gitterzelle:
 * Position, Normale und Umriss-Normale werden im lokalen Koordinatensystem der Zelle gespeichert und
 * folgen ihr, egal wie der Stoff sich dreht oder faltet.
 *
 *   cfg.meshes      Namen der Mantel-Meshes im glb
 *   cfg.cols/rows   Gitterauflösung (mehr = weicherer Stoff, teurer)
 *   cfg.pinBelow    so weit unter der Oberkante (m) hängt der Mantel fest am Oberkörper (Kragen + Schultern)
 *   cfg.stiffness   Biegesteifigkeit 0..1 (hoch = steifer, schwerer Brokat)
 *   cfg.offset      { back, out }: hängenden Teil so weit (m) nach hinten / nach außen vom Körper weg
 *   cfg.scale       Mantel um die Körperachse vergrößern (1.03 = 3 %), nur waagerecht
 *   cfg.gap         Mindestabstand Stoff <-> Körper/Arme/Beine (m)
 *   cfg.damping     Dämpfung je Teilschritt (0.985 Standard; kleiner = ruhiger, flattert weniger)
 *   cfg.torsoFit    Größe der Rumpf-Kugeln (Anteil der Rumpfpunkte, die innen liegen; 0.75 = 75 %)
 *   cfg.armRadius   Kollisionsradius Oberarm/Unterarm (m), cfg.legRadius [Hüfte, Knie]
 *   cfg.follow      Umhang-Gelenk { twist, lag, maxAngle } (siehe Cloth.js), null = starr an der Brust
 *   cfg.limit       { maxSwing (rad), minRadius (Faktor), maxOut (m), maxRise (0..1) }: maximale Auslenkung
 *                   maxRise: wie weit eine Reihe nach oben schwingen darf (Anteil ihres Abstands zum Kragen; 0 = nie über Ruhehöhe… 1 = bis auf Kragenhöhe)
 */
const V = () => new THREE.Vector3();

export function buildGlbCape(root, chest, joints, meshes, cfg = {}) {
  root.updateMatrixWorld(true);
  const C = cfg.cols ?? 9, R = cfg.rows ?? 9;

  // -------- Mantel-Vertices im Modellraum (Ruhelage)
  const parts = meshes.map((m) => {
    const geo = m.geometry;
    const pos = geo.attributes.position, nor = geo.attributes.normal, on = geo.attributes.outlineNormal;
    const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const P = [], N = [], O = [];
    for (let i = 0; i < pos.count; i++) {
      P.push(V().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
      N.push(V().fromBufferAttribute(nor, i).applyMatrix3(nm).normalize());
      O.push(on ? V().fromBufferAttribute(on, i).applyMatrix3(nm).normalize() : N[i].clone());
    }
    return { m, P, N, O };
  });
  const all = parts.flatMap((p) => p.P);

  // Zylinder-Koordinaten um eine senkrechte Achse durch den Oberkörper: Winkel (0 = Mitte hinten) und Höhe
  const chestPos = V().setFromMatrixPosition(chest.matrixWorld);
  const zc = cfg.zc ?? chestPos.z;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of all) { y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const dy = (y1 - y0) / (R - 1);
  const pinBelow = cfg.pinBelow ?? 0.25;

  // Abstand zum Körper: hängenden Teil nach hinten/außen schieben und minimal vergrößern.
  // Am Kragen (fest) 0, ab pinBelow unter der Oberkante voll -> keine Lücke am Hals.
  const off = cfg.offset ?? { back: 0, out: 0 }, sc = cfg.scale ?? 1;
  if (off.back || off.out || sc !== 1) {
    for (const p of all) {
      const k = THREE.MathUtils.smoothstep(y1 - p.y, 0, pinBelow);
      const dx = p.x, dz = p.z - zc, r = Math.hypot(dx, dz) || 1;
      const s2 = 1 + (sc - 1) * k, o = (off.out ?? 0) * k;
      p.x = dx * s2 + (dx / r) * o;
      p.z = zc + dz * s2 + (dz / r) * o - (off.back ?? 0) * k;
    }
  }
  const PR = Math.max(1, Math.min(R - 2, Math.floor(pinBelow / dy) + 1));

  // vorne ist der Mantel offen: größte Lücke im Winkel-Histogramm des hängenden Teils finden,
  // das Gitter spannt nur den Rest auf (Kragen-Teile in der Lücke hängen an der Randspalte)
  const TAU = Math.PI * 2, BINS = 72;
  const raw = (p) => Math.atan2(p.x, zc - p.z);
  const hist = new Array(BINS).fill(0);
  const hangY = y1 - pinBelow;
  for (const p of all) if (p.y < hangY) hist[Math.floor(((raw(p) + Math.PI) / TAU) * BINS) % BINS]++;
  const occ = hist.map((h) => (h > Math.max(...hist) * 0.03 ? 1 : 0));     // einzelne Fellfransen zählen nicht
  let best = 0, bestEnd = 0;
  for (let s = 0; s < BINS; s++) {
    if (occ[s]) continue;
    let n = 0;
    while (n < BINS && !occ[(s + n) % BINS]) n++;
    if (n > best) { best = n; bestEnd = (s + n) % BINS; }
  }
  const a0 = (bestEnd / BINS) * TAU - Math.PI;              // Beginn des Mantels (nach der Lücke)
  const span = TAU * (1 - best / BINS);
  const ang = (p) => {
    let r = (raw(p) - a0) % TAU; if (r < 0) r += TAU;
    return r <= span ? r : r < span + (TAU - span) / 2 ? span : 0;
  };
  const da = span / (C - 1);
  const at = (a) => a0 + a;                                  // Gitterwinkel -> echter Winkel

  // -------- Gitter: Radius je Knoten = Außenseite des Mantels dort
  const rad = new Float32Array(C * R).fill(-1);
  for (const p of all) {
    const c = Math.round(ang(p) / da), r = Math.round((y1 - p.y) / dy);
    const k = r * C + c;
    rad[k] = Math.max(rad[k], Math.hypot(p.x, zc - p.z));
  }
  for (let pass = 0; pass < C + R; pass++) {                 // Lücken (z.B. Schlitze) von Nachbarn füllen
    let holes = 0;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const k = r * C + c;
      if (rad[k] >= 0) continue;
      const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([rr, cc]) => rr >= 0 && rr < R && cc >= 0 && cc < C && rad[rr * C + cc] >= 0);
      if (nb.length) rad[k] = nb.reduce((s, [rr, cc]) => s + rad[rr * C + cc], 0) / nb.length; else holes++;
    }
    if (!holes) break;
  }
  const points = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const a = at(c * da), rr = Math.max(rad[r * C + c], 0.05);
    points.push(new THREE.Vector3(Math.sin(a) * rr, y1 - r * dy, zc - Math.cos(a) * rr));
  }

  // -------- Kollisionskugeln: Rumpf scheibchenweise + Beine
  const colliders = [];
  const torso = [];
  for (const n of [joints.body.group, joints.chest.group]) {
    // nur die Rumpf-Teile direkt an Becken/Brust (ohne Arme, Kopf und Mantel)
    const rest = n.children.find((c) => c.name.endsWith('_rest')) ?? n;
    for (const o of rest.children) {
      if (!o.isMesh || meshes.includes(o)) continue;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) torso.push(V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    }
  }
  const top = joints.armL.pos.y, bot = joints.legL.pos.y - 0.1;
  for (let y = bot; y <= top; y += 0.13) {
    const sl = torso.filter((p) => Math.abs(p.y - y) < 0.065 && Math.abs(p.x) < 0.6);
    if (sl.length < 8) continue;
    const cx = sl.reduce((s, p) => s + p.x, 0) / sl.length, cz = sl.reduce((s, p) => s + p.z, 0) / sl.length;
    const d = sl.map((p) => Math.hypot(p.x - cx, p.z - cz)).sort((a, b) => a - b);
    colliders.push({ joint: y > joints.chest.pos.y ? 'chest' : 'body', c: [cx, y, cz], r: d[Math.floor(d.length * (cfg.torsoFit ?? 0.75))] });
  }
  const [rHip, rKnee] = cfg.legRadius ?? [0.15, 0.13];
  for (const k of ['L', 'R']) {
    colliders.push({ joint: 'leg' + k, c: joints['leg' + k].pos.clone().add(V().set(0, -0.12, 0)).toArray(), r: rHip });
    colliders.push({ joint: 'knee' + k, c: joints['knee' + k].pos.toArray(), r: rKnee });
    // Arme: Oberarm- und Unterarm-Mitte, damit der Stoff bei Schlägen nicht durch die Arme geht
    if (cfg.armRadius) {
      const sh = joints['arm' + k].pos, el = joints['elbow' + k].pos;
      colliders.push({ joint: 'arm' + k, c: sh.clone().lerp(el, 0.55).toArray(), r: cfg.armRadius });
      colliders.push({ joint: 'elbow' + k, c: el.clone().add(el.clone().sub(sh).multiplyScalar(0.5)).toArray(), r: cfg.armRadius * 0.9 });
    }
  }

  // Grenzen je Gitterpunkt (im Raum des Umhang-Gelenks = Brust in Ruhelage)
  const L = cfg.limit ?? {};
  const n = C * R, angs = new Float32Array(n), minR = new Float32Array(n), maxR = new Float32Array(n), maxY = new Float32Array(n);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, rr = Math.max(rad[r * C + c], 0.05);
    angs[i] = at(c * da);
    minR[i] = rr * (L.minRadius ?? 0.9);
    maxR[i] = rr + (L.maxOut ?? 0.4);
    // höchstens bis knapp unter die feste Kragenreihe anheben (+ maxRise je Reihe Abstand)
    maxY[i] = (y1 - (PR - 1) * dy) - chestPos.y + (r - PR + 1) * dy * (L.maxRise ?? 0.6);
  }
  const limits = { ax: -chestPos.x, az: zc - chestPos.z, ang: angs, minR, maxR, maxY, maxSwing: L.maxSwing ?? 0.6 };

  const cloth = new Cloth(
    { cols: C, rows: R, pinnedRows: PR, points, colliders, bend: cfg.stiffness ?? 1, gap: cfg.gap ?? 0.02, damping: cfg.damping },
    { anchor: chest, anchorPos: chestPos, material: new THREE.MeshBasicMaterial({ visible: false }), joints, uvScale: [1, 1],
      follow: cfg.follow === null ? null : { body: joints.body.group, ...(cfg.follow ?? {}) }, limits }
  );

  // -------- Mantel-Vertices an die Gitterzellen binden
  const frame = (P, o, k, fu, fv, out) => {
    // P: Float32Array der Gitterpunkte; k: Index der Zelle (links oben)
    const i00 = k * 3, i10 = (k + 1) * 3, i01 = (k + C) * 3, i11 = (k + C + 1) * 3;
    const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
    for (let a = 0; a < 3; a++) {
      out.p[a] = P[i00 + a] * w00 + P[i10 + a] * w10 + P[i01 + a] * w01 + P[i11 + a] * w11;
      out.u[a] = (1 - fv) * (P[i10 + a] - P[i00 + a]) + fv * (P[i11 + a] - P[i01 + a]);
      out.v[a] = (1 - fu) * (P[i01 + a] - P[i00 + a]) + fu * (P[i11 + a] - P[i10 + a]);
    }
    // Orthonormalbasis X (entlang der Reihe), Z (Flächennormale), Y = Z × X
    const [ux, uy, uz] = out.u, [vx, vy, vz] = out.v;
    let l = Math.hypot(ux, uy, uz) || 1;
    const X = out.X, Y = out.Y, Z = out.Z;
    X[0] = ux / l; X[1] = uy / l; X[2] = uz / l;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    l = Math.hypot(nx, ny, nz) || 1;
    Z[0] = nx / l; Z[1] = ny / l; Z[2] = nz / l;
    Y[0] = Z[1] * X[2] - Z[2] * X[1]; Y[1] = Z[2] * X[0] - Z[0] * X[2]; Y[2] = Z[0] * X[1] - Z[1] * X[0];
    return out;
  };
  const tmp = { p: [0, 0, 0], u: [0, 0, 0], v: [0, 0, 0], X: [0, 0, 0], Y: [0, 0, 0], Z: [0, 0, 0] };
  const restP = new Float32Array(points.flatMap((p) => p.toArray()));
  const dot = (a, b) => a[0] * b.x + a[1] * b.y + a[2] * b.z;

  const holder = new THREE.Group();
  holder.name = 'cape';
  const bound = parts.map(({ m, P, N, O }) => {
    const n = P.length;
    const cell = new Int32Array(n), f = new Float32Array(n * 2), co = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      const u = THREE.MathUtils.clamp(ang(P[i]) / da, 0, C - 1), v = THREE.MathUtils.clamp((y1 - P[i].y) / dy, 0, R - 1);
      const c = Math.min(Math.floor(u), C - 2), r = Math.min(Math.floor(v), R - 2);
      cell[i] = r * C + c; f[i * 2] = u - c; f[i * 2 + 1] = v - r;
      const F = frame(restP, 0, cell[i], f[i * 2], f[i * 2 + 1], tmp);
      const off = P[i].clone().sub(V().fromArray(F.p));
      const vecs = [off, N[i], O[i]];
      for (let q = 0; q < 3; q++) {
        co[i * 9 + q * 3] = dot(F.X, vecs[q]); co[i * 9 + q * 3 + 1] = dot(F.Y, vecs[q]); co[i * 9 + q * 3 + 2] = dot(F.Z, vecs[q]);
      }
    }
    // Mesh aus dem Rig lösen: Vertices werden ab jetzt direkt in Weltkoordinaten geschrieben
    m.removeFromParent();
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    m.frustumCulled = false;
    m.traverse((o) => { o.frustumCulled = false; });
    const geo = m.geometry;
    if (!geo.attributes.outlineNormal) geo.setAttribute('outlineNormal', geo.attributes.normal.clone());
    for (const a of ['position', 'normal', 'outlineNormal']) geo.attributes[a].setUsage(THREE.DynamicDrawUsage);
    holder.add(m);
    return { geo, n, cell, f, co };
  });
  cloth.mesh.add(holder);

  cloth.onUpdate = (P) => {
    for (const b of bound) {
      const pa = b.geo.attributes.position.array, na = b.geo.attributes.normal.array, oa = b.geo.attributes.outlineNormal.array;
      const { cell, f, co, n } = b;
      for (let i = 0; i < n; i++) {
        const F = frame(P, 0, cell[i], f[i * 2], f[i * 2 + 1], tmp);
        const c = i * 9, o = i * 3;
        for (let a = 0; a < 3; a++) {
          pa[o + a] = F.p[a] + F.X[a] * co[c] + F.Y[a] * co[c + 1] + F.Z[a] * co[c + 2];
          na[o + a] = F.X[a] * co[c + 3] + F.Y[a] * co[c + 4] + F.Z[a] * co[c + 5];
          oa[o + a] = F.X[a] * co[c + 6] + F.Y[a] * co[c + 7] + F.Z[a] * co[c + 8];
        }
      }
      b.geo.attributes.position.needsUpdate = true;
      b.geo.attributes.normal.needsUpdate = true;
      b.geo.attributes.outlineNormal.needsUpdate = true;
    }
  };
  return cloth;
}
