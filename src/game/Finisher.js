import * as THREE from 'three';
import { RING_HALF, RING_ROPES } from '../scene/Ring.js';

/**
 * Finisher-Sequenzen: werden beim K.o.-Treffer abgespielt.
 * Beide Boxer gehen in den Zustand 'scripted'; Pose, Position und Kamera
 * werden hier Bild für Bild gesteuert. Mit Zeitlupe (rate) für die großen Momente.
 *
 * Jeder Charakter wählt in characters.js `finisher: { type, name }`:
 *   royalSlam  – Sprung + Bauchklatscher (König)
 *   goodNight  – Gähnen, Aufwärtshaken ins All, danach Nickerchen (Sepp)
 *   launcher   – Standard: wuchtiger Aufwärtshaken, Gegner fliegt
 *
 * Hat das Opfer `defeatReaction: 'clap'` (der Lord), klatscht der Gewinner nach dem Wegschlagen Beifall.
 */

const ease = (u) => u * u * (3 - 2 * u);
const clamp01 = (u) => Math.max(0, Math.min(1, u));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const arm = (x, z, e) => ({ x, y: 0, z, e });

export class Finisher {
  constructor(match, winner, victim) {
    this.match = match;
    this.g = match.game;
    this.w = winner;
    this.v = victim;
    this.type = winner.def.finisher?.type ?? 'launcher';
    this.name = winner.def.finisher?.name ?? 'K.O.-HAMMER';
    this.t = 0;
    this.rate = 1;
    this.done = false;
    this.events = new Set();

    // Ausgangslage merken: Richtung Gewinner -> Opfer
    this.start = winner.pos.clone();
    this.vStart = victim.pos.clone();
    const d = new THREE.Vector3().subVectors(victim.pos, winner.pos).setY(0);
    if (d.lengthSq() < 0.01) d.set(0, 0, 1);
    d.normalize();
    this.dir = d;
    this.right = new THREE.Vector3(-d.z, 0, d.x);
    // Landepunkt so wählen, dass der Gegner der Länge nach (nach hinten umgefallen) in den Ring passt
    this.vLand = this._fitLying(this.vStart, victim.model.height ?? 1.8);
    this.mid = new THREE.Vector3().addVectors(winner.pos, victim.pos).multiplyScalar(0.5);
    this.vVel = new THREE.Vector3();
    this.vSpin = 0;
    this.flying = false;
    this.clap = victim.def.defeatReaction === 'clap';

    for (const f of [winner, victim]) {
      f.setState('scripted');
      f.scriptSpeed = 30;
      f.vel.set(0, 0, 0);
    }
    victim.scriptFace = 'hurt';
    winner.scriptFace = 'angry';
    victim.scriptPose = (t, p) => this._dazedPose(t, p);

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this._sideShot(3.4, 1.5);

    this.g.hud.banner('FINISHER!', '', 0.9);
    this.g.audio.play('bell');
    this.g.pixel.doFlash(0.4);
    this.g.arena.excite(1);
  }

  /** verschiebt einen Fußpunkt so, dass ein Körper der Länge `len` in Richtung `dir` innerhalb der Seile liegt */
  _fitLying(feet, len) {
    const LIM = RING_ROPES - 0.25;
    const p = feet.clone().setY(0);
    for (const k of ['x', 'z']) {
      const end = p[k] + this.dir[k] * len;
      if (end > LIM) p[k] -= end - LIM;
      if (end < -LIM) p[k] += -LIM - end;
      p[k] = THREE.MathUtils.clamp(p[k], -RING_HALF, RING_HALF);
    }
    return p;
  }

  /** Einmalige Ereignisse an einem Zeitpunkt */
  _once(key, t) {
    if (this.t >= t && !this.events.has(key)) { this.events.add(key); return true; }
    return false;
  }

  _sideShot(dist, height, lookAt = this.mid, side = 1) {
    this.camPos.copy(this.mid).addScaledVector(this.right, dist * side).addScaledVector(this.dir, -0.6);
    this.camPos.y = height;
    this.camLook.copy(lookAt);
    this.camLook.y = Math.max(0.9, lookAt.y || 1.1);
  }

  _dazedPose(t, p) {
    p.L = arm(-0.5, -0.3, -0.6); p.R = arm(-0.45, 0.3, -0.5);
    p.rz = Math.sin(t * 5) * 0.18; p.rx = -0.15 + Math.sin(t * 3.3) * 0.08; p.hx = -0.35;
    p.by = -0.06;
    return p;
  }

  update(dt) {
    if (this.done) return;
    this._dt = dt;
    const step = this[`_${this.type}`] ?? this._launcher;
    step.call(this, dt);
    this.t += dt * this.rate;
    this._updateFlight(dt * this.rate);
  }

  // ----------------------------------------------------------- Flug des Opfers
  _launch(up, back, spin) {
    this.flying = true;
    this.vVel.copy(this.dir).multiplyScalar(back);
    this.vVel.y = up;
    this.vSpin = spin;
    this.v.scriptFace = 'hurt';
    this.v.scriptPose = (t, p) => { p.L = arm(-3.0, 0.6, -0.2); p.R = arm(-3.0, -0.6, -0.2); p.hx = -0.5; p.rx = -0.3; return p; };
  }

  _updateFlight(dt) {
    if (!this.flying) return;
    const v = this.v;
    this.vVel.y -= 14 * dt;
    v.pos.addScaledVector(this.vVel, dt);
    // in die Seile: abprallen statt hindurchfliegen
    for (const k of ['x', 'z']) {
      if (Math.abs(v.pos[k]) > RING_HALF) {
        v.pos[k] = Math.sign(v.pos[k]) * RING_HALF;
        if (Math.sign(this.vVel[k]) === Math.sign(v.pos[k])) {
          this.vVel[k] *= -0.25;
          if (!this._roped) { this._roped = true; this.g.cam.shake(0.3); this.g.audio.play('rope'); }
        }
      }
    }
    v.model.pivot.rotation.x -= this.vSpin * dt;
    if (v.pos.y <= 0 && this.vVel.y < 0) {
      // Landung: flach auf den Rücken
      v.pos.y = 0;
      this.flying = false;
      v.model.pivot.rotation.x = -Math.PI / 2;
      v.model.pivot.position.y = 0.18;
      v.scriptPose = (t, p) => { p.L = arm(-3.1, 0.7, -0.3); p.R = arm(-3.1, -0.7, -0.3); p.hx = -0.3; return p; };
      this._impact(0.15, 0.35, 0xa09080, 24);
      this.g.arena.addBlood(v.pos.x, v.pos.z, 1.5);
    }
  }

  _impact(stop, shake, color, n = 20) {
    const at = this.v.pos.clone();
    at.y = Math.max(0.3, this.v.pos.y + 0.5);
    this.g.hitstop(stop);
    this.g.cam.shake(shake);
    this.g.particles.burst(at, color, n, 5, 1.5);
    this.g.particles.burst(at, 0xffffff, Math.round(n / 2), 4, 1);
    this.g.audio.play('hitBody', { heavy: true, combo: 3 });
  }

  _finish(winnerPose = 'victory', delay = 0) {
    this.done = true;
    this.rate = 1;
    this.v.pos.y = 0;
    this.v.setState('ko');
    this.v.scriptPose = null;
    if (winnerPose === 'victory') {
      this.w.model.pivot.rotation.set(0, 0, 0);
      this.w.model.pivot.position.set(0, 0, 0);
      this.w.setState('victory');
    }
    this.finishDelay = delay;
  }

  // ----------------------------------------------------------- König: KÖNIGLICHES URTEIL
  _royalSlam() {
    const t = this.t, w = this.w, v = this.v;
    this.rate = t > 0.85 && t < 1.25 ? 0.35 : 1;      // Zeitlupe am höchsten Punkt

    if (t < 0.8) {
      // Ausholen: in die Knie, Arme hoch
      w.scriptFace = 'angry';
      w.scriptPose = (tt, p) => { p.L = arm(-2.9, -0.4, -0.4); p.R = arm(-2.9, 0.4, -0.4); p.by = -0.3; p.rx = 0.25; return p; };
      this._sideShot(3.6, 1.4);
    } else if (t < 1.35) {
      // Sprung in hohem Bogen auf den Gegner
      if (this._once('jump', 0.8)) { this.g.audio.play('royal'); this.g.hud.banner(this.name, w.def.name, 1.6); }
      const u = seg(t, 0.8, 1.35);
      v.pos.lerp(this.vLand, 1 - Math.exp(-this._dt * 8));      // Gegner taumelt von den Seilen weg
      const target = this.vLand.clone().addScaledVector(this.dir, -0.15);
      w.pos.lerpVectors(this.start, target, ease(u));
      w.pos.y = Math.sin(Math.PI * u) * 1.6;
      w.model.pivot.rotation.x = ease(u) * 1.35;          // Bauch voran
      w.scriptPose = (tt, p) => { p.L = arm(-0.2, -1.3, -0.3); p.R = arm(-0.2, 1.3, -0.3); p.rx = -0.2; return p; };
      this.camLook.copy(w.pos).setY(w.pos.y + 1);
      this.camPos.copy(this.mid).addScaledVector(this.right, 4).setY(1.8 + w.pos.y * 0.5);
    } else if (t < 2.5) {
      if (this._once('slam', 1.35)) {
        w.pos.y = 0;
        v.model.pivot.rotation.x = -Math.PI / 2;
        v.model.pivot.position.y = 0.18;
        v.scriptPose = (tt, p) => { p.L = arm(-3.1, 0.7, -0.3); p.R = arm(-3.1, -0.7, -0.3); p.hx = -0.3; return p; };
        w.model.pivot.rotation.x = Math.PI / 2;              // liegt bäuchlings auf dem Gegner
        w.model.pivot.position.y = 0.42;
        v.pos.copy(this.vLand);
        w.pos.copy(this.vLand).addScaledVector(this.dir, 0.15);
        this._impact(0.35, 0.8, 0x9a8a78, 40);
        this.g.audio.play('koPunch');
        this.g.pixel.doFlash(0.6);
        this.g.arena.excite(1);
        this.g.arena.addBlood(v.pos.x, v.pos.z, 2);
      }
      w.scriptFace = 'grin';
      w.scriptPose = (tt, p) => { p.L = arm(-0.3, -1.4, -0.2); p.R = arm(-0.3, 1.4, -0.2); p.rx = 0; p.hx = -0.6; return p; };
      // Kamera von schräg oben auf das "Urteil"
      this.camPos.copy(this.vLand).addScaledVector(this.right, 2.6).addScaledVector(this.dir, -1.6).setY(2.6);
      this.camLook.copy(this.vLand).setY(0.4);
    } else if (t < 3.1) {
      // Aufstehen
      const u = ease(seg(t, 2.5, 3.1));
      w.model.pivot.rotation.x = (1 - u) * (Math.PI / 2);
      w.model.pivot.position.y = (1 - u) * 0.42;
      w.pos.copy(this.vLand).addScaledVector(this.dir, 0.15 - u * 0.9);
      w.scriptPose = (tt, p) => { p.L = arm(-1.0, -0.5, -1.0); p.R = arm(-1.0, 0.5, -1.0); return p; };
      this._sideShot(3.4, 1.5, this.vLand);
    } else {
      this._finish('victory');
    }
  }

  // ----------------------------------------------------------- Beifall nach dem Wegschlagen
  /** Gewinner dreht sich zum liegenden Gegner und klatscht spöttisch Beifall. true = fertig */
  _applause(t0, dur = 2.2) {
    const t = this.t - t0, w = this.w, v = this.v;
    this.rate = 1;
    if (this._once('applause', t0)) {
      this.g.hud.banner('👏 👏 👏', '', 1.2);
      this.g.arena.excite(1);
      this._lastClap = 0;
    }
    // Abstand halten: einen Schritt hinter die Füße des liegenden Gegners treten
    const back = v.pos.clone().addScaledVector(this.dir, -1.15);
    back.x = THREE.MathUtils.clamp(back.x, -RING_HALF, RING_HALF);
    back.z = THREE.MathUtils.clamp(back.z, -RING_HALF, RING_HALF);
    back.y = 0;
    w.pos.lerp(back, 1 - Math.exp(-this._dt * 5));
    // zum Gegner drehen
    const to = new THREE.Vector3().subVectors(v.pos, w.pos).setY(0);
    if (to.lengthSq() < 0.04) to.copy(this.dir);
    if (to.lengthSq() > 0.01) {
      const want = Math.atan2(to.x, to.z);
      const d = Math.atan2(Math.sin(want - w.facing), Math.cos(want - w.facing));
      w.facing += d * Math.min(1, 0.12);
    }
    w.scriptFace = 'grin';
    w.scriptSpeed = 40;
    // Hände auf und zu, ca. 3 Klatscher pro Sekunde, nach einer kurzen Pause
    const ph = Math.max(0, t - 0.25) * Math.PI * 2 * 3;
    const close = t > 0.25 ? 0.5 - 0.5 * Math.cos(ph) : 0;    // 0 = offen, 1 = zusammen
    w.scriptPose = (tt, p) => {
      const z = 0.45 - close * 0.72;                             // + = nach außen (L negativ)
      p.L = arm(-1.25, -z, -1.15); p.R = arm(-1.25, z, -1.15);
      p.rx = -0.12; p.hx = -0.15 + Math.sin(tt * 3) * 0.05; p.by = Math.sin(ph) * 0.02;
      return p;
    };
    const n = t > 0.25 ? Math.floor((t - 0.25) * 3 + 0.5) : 0;    // Klatscher beim Zusammenschlagen
    if (n > this._lastClap) {
      this._lastClap = n;
      this.g.audio.play('clap');
      const at = w.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(w.facing), 0, Math.cos(w.facing)), 0.45);
      at.y = 1.15;
      this.g.particles.burst(at, 0xfff0c0, 6, 1.5, 0.4);
    }
    // Kamera: schräg von vorne auf den Klatschenden, der Lord liegt seitlich im Bild
    const fwd = to.clone().normalize();
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const camT = this.camPos.clone().copy(w.pos).addScaledVector(fwd, 1.7).addScaledVector(side, 2.3).setY(1.45);
    this.camPos.lerp(camT, 1 - Math.exp(-this._dt * 4));
    this.camLook.lerp(w.pos.clone().lerp(v.pos, 0.3).setY(0.95), 1 - Math.exp(-this._dt * 4));
    return t >= dur;
  }

  // ----------------------------------------------------------- Sepp: GUTE NACHT
  _goodNight() {
    const t = this.t, w = this.w;
    this.rate = t > 1.05 && t < 1.5 ? 0.3 : 1;

    if (t < 0.9) {
      // gelangweiltes Gähnen, Arme strecken
      w.scriptFace = 'surprised';
      w.scriptPose = (tt, p) => { p.L = arm(-2.9, -0.2, -0.9); p.R = arm(-2.9, 0.2, -0.9); p.rx = -0.25; p.hx = -0.4; p.by = 0.05; return p; };
      this._sideShot(3.2, 1.4);
    } else if (t < 1.15) {
      // blitzschnell in die Hocke
      w.scriptFace = 'angry';
      w.scriptSpeed = 45;
      w.scriptPose = (tt, p) => { p.R = arm(0.3, 0.1, -1.4); p.L = arm(-1.3, -0.4, -2.2); p.by = -0.4; p.rx = 0.4; p.ry = -0.6; return p; };
      this._sideShot(2.6, 0.9, w.pos.clone().setY(1));
    } else if (t < 2.6) {
      if (this._once('upper', 1.15)) {
        this.g.hud.banner(this.name, w.def.name, 1.6);
        this.g.audio.play('alarm');
        this._impact(0.25, 0.6, 0x6aa8ff, 34);
        this.g.pixel.doFlash(0.5);
        this.g.arena.excite(1);
        this._launch(7.5, 2.6, 7);
      }
      w.scriptPose = (tt, p) => { p.R = arm(-2.95, 0.15, -0.15); p.L = arm(-1.2, -0.4, -2.0); p.by = 0.15; p.rx = -0.2; p.ry = 0.4; return p; };
      // Kamera verfolgt den fliegenden Gegner
      this.camLook.lerp(this.v.pos.clone().setY(this.v.pos.y + 1), 0.15);
      this.camPos.copy(this.mid).addScaledVector(this.right, 4.2).setY(1.6 + this.v.pos.y * 0.4);
    } else if (this.clap) {
      // gegen den Lord: statt Nickerchen höhnischer Beifall
      if (this._applause(2.6)) this._finish('victory');
    } else if (t < 4.0) {
      // Zeit für ein Nickerchen
      if (this._once('nap', 2.6)) this.g.hud.banner('Zzz…', this.name, 1.4);
      const u = ease(seg(t, 2.6, 3.4));
      w.scriptFace = 'sleep';
      w.scriptSpeed = 10;
      w.model.pivot.rotation.x = -u * (Math.PI / 2);
      w.model.pivot.position.y = u * 0.18;
      w.scriptPose = (tt, p) => { p.L = arm(-3.0, -0.6, -2.4); p.R = arm(-3.0, 0.6, -2.4); p.hx = 0.2; return p; };  // Hände hinter dem Kopf
      if (t > 3.2 && Math.floor(t * 4) !== Math.floor((t - 0.02) * 4)) {
        const at = w.pos.clone(); at.y = 0.6;
        this.g.particles.burst(at, 0xc8d8ff, 2, 0.3, 1.2);
      }
      this._sideShot(3.0, 1.6, w.pos.clone().setY(0.5));
    } else {
      this._finish('sleep', 0);
    }
  }

  // ----------------------------------------------------------- Standard: Aufwärtshaken
  _launcher() {
    const t = this.t, w = this.w;
    this.rate = t > 0.55 && t < 0.95 ? 0.3 : 1;
    if (t < 0.6) {
      w.scriptFace = 'angry';
      w.scriptPose = (tt, p) => { p.R = arm(0.3, 0.1, -1.4); p.L = arm(-1.3, -0.4, -2.2); p.by = -0.35; p.rx = 0.35; p.ry = -0.7; return p; };
      this._sideShot(3.0, 1.2);
    } else if (t < 2.2) {
      if (this._once('hit', 0.6)) {
        this.g.hud.banner(this.name, w.def.name, 1.6);
        this.g.audio.play('specialHit');
        this.g.audio.play('crash');   // Autounfall-Krach beim Einschlag
        this._impact(0.25, 0.6, w.def.special?.color ?? 0xffffff, 34);
        this.g.pixel.doFlash(0.5);
        this._launch(6.5, 3, 6);
      }
      w.scriptPose = (tt, p) => { p.R = arm(-2.95, 0.15, -0.15); p.L = arm(-1.2, -0.4, -2.0); p.by = 0.15; p.rx = -0.2; p.ry = 0.4; return p; };
      this.camLook.lerp(this.v.pos.clone().setY(this.v.pos.y + 1), 0.15);
      this.camPos.copy(this.mid).addScaledVector(this.right, 4).setY(1.6 + this.v.pos.y * 0.4);
    } else if (this.clap && !this._applauseDone) {
      if (this._applause(2.2)) this._applauseDone = true;
    } else {
      this._finish('victory');
    }
  }
}
