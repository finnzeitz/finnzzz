import * as THREE from 'three';
import { RING_ROPES } from '../../scene/Ring.js';

/**
 * Verlet-Stoffsimulation für den Umhang.
 * Ein Gitter aus Partikeln (Weltkoordinaten); die oberen Reihen (Kragen) hängen fest am
 * Oberkörper, der Rest fällt unter Schwerkraft, schwingt nach, wird von Kugeln (Körper,
 * Beine) weggedrückt und liegt auf dem Boden auf.  Textur: Rückansicht des Umhangs im Artwork.
 */
const STEP = 1 / 120;
const GRAVITY = -9.8;
const ITER = 4;

export class Cloth {
  constructor(cfg, { anchor, anchorPos, material, joints, uvScale, follow, limits }) {
    const C = cfg.cols, R = cfg.rows, PR = cfg.pinnedRows;
    this.C = C; this.R = R; this.PR = PR;
    this.gap = cfg.gap ?? 0.02;             // Mindestabstand Stoff <-> Kollisionskugel (m)
    this.damping = cfg.damping ?? 0.985;    // Geschwindigkeit pro Teilschritt (kleiner = ruhiger, schwerer Stoff)
    this.anchor = anchor;
    // Eigenes Umhang-Gelenk: folgt Becken + einem Teil der Brustdrehung, verzögert und begrenzt
    if (follow) {
      this.follow = { twist: 0.5, lag: 0.08, maxAngle: 0.3, ...follow, chest: anchor };
      this.anchor = new THREE.Object3D();
      this.anchor.matrixAutoUpdate = false;     // Matrix wird von _updateJoint gesetzt (kein Eltern-Objekt)
      this.anchor.name = 'capeJoint';
      this._fq = new THREE.Quaternion(); this._fq2 = new THREE.Quaternion(); this._fqc = new THREE.Quaternion();
      this._fp = new THREE.Vector3(); this._fs = new THREE.Vector3(); this._fv = new THREE.Vector3();
    }
    // Grenzen je Gitterpunkt im Gelenk-Raum: Winkel um die senkrechte Achse und Abstand zur Achse
    this.limits = limits ?? null;
    this._inv = new THREE.Matrix4();
    const n = C * R;
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.rest = [];          // Ruhelage (Modellraum)
    this.pinLocal = [];      // fest: Position relativ zum Anker-Gelenk
    this.pinned = new Uint8Array(n);
    const uv = new Float32Array(n * 2);
    if (cfg.points) {
      // fertiges Gitter (z.B. aus einem glb-Mantel berechnet): Zeile für Zeile, oben = Kragen
      cfg.points.forEach((v, i) => {
        this.rest.push(v.clone());
        this.pinLocal.push(v.clone().sub(anchorPos));
        this.pinned[i] = i < PR * C ? 1 : 0;
      });
    }
    const rings = cfg.rings ?? [];
    const last = rings[rings.length - 1];
    const [a0, a1] = cfg.arc ?? [0, 1];
    for (let r = 0; r < (cfg.points ? 0 : R); r++) {
      let ring, vpx;
      if (r < PR) { ring = rings[r]; vpx = cfg.uv.rowsPx[r]; }
      else {
        const t = (r - (PR - 1)) / (R - PR);
        const p = rings[PR - 1];
        ring = { y: p.y + (last.y - p.y) * t, rx: p.rx + (last.rx - p.rx) * t, rz: p.rz + (last.rz - p.rz) * t };
        vpx = cfg.uv.rowsPx[PR - 1] + (cfg.uv.rowsPx[PR] - cfg.uv.rowsPx[PR - 1]) * t;
      }
      for (let c = 0; c < C; c++) {
        const th = Math.PI * (a0 + ((a1 - a0) * c) / (C - 1));
        const v = new THREE.Vector3(ring.rx * Math.cos(th), ring.y, cfg.zc - ring.rz * Math.sin(th));
        const i = r * C + c;
        this.rest.push(v);
        this.pinLocal.push(v.clone().sub(anchorPos));
        this.pinned[i] = r < PR ? 1 : 0;
        uv[i * 2] = (cfg.uv.x0 + ((cfg.uv.x1 - cfg.uv.x0) * c) / (C - 1)) * uvScale[0];
        uv[i * 2 + 1] = 1 - vpx * uvScale[1];
      }
    }

    // Abstands-Bedingungen: Struktur, Scherung, Biegung
    const cons = [];
    const add = (i, j, stiff) => cons.push(i, j, this.rest[i].distanceTo(this.rest[j]), stiff);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c;
      if (c < C - 1) add(i, i + 1, 1);
      if (r < R - 1) add(i, i + C, 1);
      if (r < R - 1 && c < C - 1) { add(i, i + C + 1, 0.7); add(i + 1, i + C, 0.7); }
      const bend = cfg.bend ?? 1;   // Biegesteifigkeit
      if (r < R - 2) add(i, i + 2 * C, Math.min(1, 0.35 * bend));
      if (c < C - 2) add(i, i + 2, Math.min(1, 0.25 * bend));
    }
    this.cons = cons;
    // Maximaler Abstand zum Kragenpunkt derselben Spalte (gegen Gummi-Effekt)
    this.tether = new Float32Array(n);
    for (let i = 0; i < n; i++) this.tether[i] = this.rest[i].distanceTo(this.rest[(PR - 1) * C + (i % C)]) * 1.04;

    this.colliders = cfg.colliders.map((cd) => {
      const j = joints[cd.joint];
      return { group: j.group, local: new THREE.Vector3(...cd.c).sub(j.pos), r: cd.r, w: new THREE.Vector3() };
    });

    // Mesh
    const index = [];
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
      const i = r * C + c;
      index.push(i, i + C, i + 1, i + 1, i + C, i + C + 1);
    }
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.pinFrom = new Float32Array(n * 3);
    this.pinTo = new Float32Array(n * 3);
    this.acc = 0;
    this.time = 0;
    this._v = new THREE.Vector3();
  }

  /** Alle Partikel starr in Ruhelage an den Körper setzen (Rundenstart) */
  reset() {
    const v = this._v;
    this._updateJoint(0, true);
    for (let i = 0; i < this.n; i++) {
      v.copy(this.pinLocal[i]);
      this.anchor.localToWorld(v);
      this.pos[i * 3] = this.prev[i * 3] = this.pinTo[i * 3] = v.x;
      this.pos[i * 3 + 1] = this.prev[i * 3 + 1] = this.pinTo[i * 3 + 1] = v.y;
      this.pos[i * 3 + 2] = this.prev[i * 3 + 2] = this.pinTo[i * 3 + 2] = v.z;
    }
    this._finish();
  }

  /** Umhang-Gelenk nachführen: Ziel = Becken-Drehung, ein Teil (twist) der Brustdrehung dazu */
  _updateJoint(dt, snap = false) {
    const F = this.follow;
    if (!F) return;
    const qc = F.chest.getWorldQuaternion(this._fqc);
    const target = F.body.getWorldQuaternion(this._fq2).slerp(qc, F.twist);
    if (snap || !this._fInit) { this._fq.copy(target); this._fInit = true; }
    else this._fq.slerp(target, 1 - Math.exp(-dt / Math.max(1e-3, F.lag)));
    // nie weiter als maxAngle von der Brust weg (sonst löst sich der Kragen vom Hals)
    if (this._fq.angleTo(qc) > F.maxAngle) this._fq.copy(qc).rotateTowards(this._fq2.copy(this._fq), F.maxAngle);
    F.chest.matrixWorld.decompose(this._fp, this._fqc, this._fs);
    this.anchor.matrix.compose(this._fp, this._fq, this._fs);
    this.anchor.matrixWorld.copy(this.anchor.matrix);
  }

  update(dt) {
    if (dt <= 0) return;
    const v = this._v;
    this._updateJoint(dt);
    if (this.limits) this._inv.copy(this.anchor.matrixWorld).invert();
    // Zielpositionen der festen Punkte + Kollisionskugeln für diesen Frame
    this.pinFrom.set(this.pinTo);
    for (let i = 0; i < this.n; i++) {
      if (!this.pinned[i]) continue;
      v.copy(this.pinLocal[i]);
      this.anchor.localToWorld(v);
      this.pinTo[i * 3] = v.x; this.pinTo[i * 3 + 1] = v.y; this.pinTo[i * 3 + 2] = v.z;
    }
    for (const c of this.colliders) c.group.localToWorld(c.w.copy(c.local));

    this.acc = Math.min(this.acc + dt, STEP * 6);
    const steps = Math.floor(this.acc / STEP);
    this.acc -= steps * STEP;
    for (let k = 0; k < steps; k++) this._step((k + 1) / steps);
    if (steps) this._finish();
  }

  _step(f) {
    const { pos, prev, pinned, n } = this;
    this.time += STEP;
    const g = GRAVITY * STEP * STEP;
    // leichter, unruhiger Luftzug
    const wind = Math.sin(this.time * 1.7) * Math.sin(this.time * 0.63) * 0.25 * STEP * STEP;
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      if (pinned[i]) {
        pos[o] = this.pinFrom[o] + (this.pinTo[o] - this.pinFrom[o]) * f;
        pos[o + 1] = this.pinFrom[o + 1] + (this.pinTo[o + 1] - this.pinFrom[o + 1]) * f;
        pos[o + 2] = this.pinFrom[o + 2] + (this.pinTo[o + 2] - this.pinFrom[o + 2]) * f;
        prev[o] = pos[o]; prev[o + 1] = pos[o + 1]; prev[o + 2] = pos[o + 2];
        continue;
      }
      for (let a = 0; a < 3; a++) {
        const p = pos[o + a];
        const vel = (p - prev[o + a]) * this.damping;
        prev[o + a] = p;
        pos[o + a] = p + vel + (a === 1 ? g : a === 0 ? wind : wind * 0.5);
      }
    }
    const cons = this.cons;
    for (let it = 0; it < ITER; it++) {
      for (let c = 0; c < cons.length; c += 4) {
        const i = cons[c] * 3, j = cons[c + 1] * 3, L = cons[c + 2], st = cons[c + 3];
        const dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const pi = pinned[cons[c]], pj = pinned[cons[c + 1]];
        if (pi && pj) continue;
        const diff = ((d - L) / d) * st;
        const wi = pi ? 0 : pj ? 1 : 0.5, wj = pj ? 0 : pi ? 1 : 0.5;
        pos[i] += dx * diff * wi; pos[i + 1] += dy * diff * wi; pos[i + 2] += dz * diff * wi;
        pos[j] -= dx * diff * wj; pos[j + 1] -= dy * diff * wj; pos[j + 2] -= dz * diff * wj;
      }
      this._collide();
    }
  }

  _collide() {
    const { pos, prev, pinned, n, C, PR } = this;
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue;
      const o = i * 3;
      // Halteleine zum Kragen
      const a = ((PR - 1) * C + (i % C)) * 3;
      let dx = pos[o] - pos[a], dy = pos[o + 1] - pos[a + 1], dz = pos[o + 2] - pos[a + 2];
      let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const t = this.tether[i];
      if (d > t) { const k = t / d; pos[o] = pos[a] + dx * k; pos[o + 1] = pos[a + 1] + dy * k; pos[o + 2] = pos[a + 2] + dz * k; }
      // Körper
      for (const c of this.colliders) {
        dx = pos[o] - c.w.x; dy = pos[o + 1] - c.w.y; dz = pos[o + 2] - c.w.z;
        d = dx * dx + dy * dy + dz * dz;
        const r = c.r + this.gap;
        if (d < r * r) {
          d = Math.sqrt(d) || 1e-6;
          const k = r / d;
          pos[o] = c.w.x + dx * k; pos[o + 1] = c.w.y + dy * k; pos[o + 2] = c.w.z + dz * k;
        }
      }
      if (this.limits) this._limit(i);
      // Ringseile: Stoff hängt nicht durch die Seile hindurch
      const lim = RING_ROPES - 0.06;
      if (pos[o] > lim) pos[o] = lim; else if (pos[o] < -lim) pos[o] = -lim;
      if (pos[o + 2] > lim) pos[o + 2] = lim; else if (pos[o + 2] < -lim) pos[o + 2] = -lim;
      // Boden (mit Reibung)
      if (pos[o + 1] < 0.015) {
        pos[o + 1] = 0.015;
        prev[o] += (pos[o] - prev[o]) * 0.5;
        prev[o + 2] += (pos[o + 2] - prev[o + 2]) * 0.5;
      }
    }
  }

  /** maximale Auslenkung: Winkel um den Körper und Abstand zur Körperachse begrenzen (im Gelenk-Raum) */
  _limit(i) {
    const L = this.limits, pos = this.pos, o = i * 3, e = this._inv.elements;
    const x = pos[o], y = pos[o + 1], z = pos[o + 2];
    // Welt -> Gelenk
    const lx = e[0] * x + e[4] * y + e[8] * z + e[12];
    const ly = e[1] * x + e[5] * y + e[9] * z + e[13];
    const lz = e[2] * x + e[6] * y + e[10] * z + e[14];
    const dx = lx - L.ax, dz = L.az - lz;          // Winkel 0 = Mitte hinten
    let r = Math.hypot(dx, dz);
    let a = Math.atan2(dx, dz);
    const a0 = L.ang[i];
    let da = a - a0;
    da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2;
    let changed = false;
    if (da > L.maxSwing) { da = L.maxSwing; changed = true; } else if (da < -L.maxSwing) { da = -L.maxSwing; changed = true; }
    if (r < L.minR[i]) { r = L.minR[i]; changed = true; } else if (r > L.maxR[i]) { r = L.maxR[i]; changed = true; }
    // nicht höher als maxY (kein Hochklappen über Schultern und Kopf)
    let yy = ly;
    if (yy > L.maxY[i]) { yy = L.maxY[i]; changed = true; }
    if (!changed) return;
    a = a0 + da;
    const nx = L.ax + Math.sin(a) * r, nz = L.az - Math.cos(a) * r;
    const m = this.anchor.matrixWorld.elements;
    pos[o] = m[0] * nx + m[4] * yy + m[8] * nz + m[12];
    pos[o + 1] = m[1] * nx + m[5] * yy + m[9] * nz + m[13];
    pos[o + 2] = m[2] * nx + m[6] * yy + m[10] * nz + m[14];
  }

  _finish() {
    this.posAttr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.onUpdate?.(this.pos);   // z.B. glb-Mantel an das Gitter anpassen
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}
