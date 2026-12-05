import * as THREE from 'three';
import { buildBoxer } from './BoxerModel.js';
import { buildArtBoxer, EXPRESSIONS } from './art/ArtModel.js';
import { ART_SPECS } from './art/specs.js';
import { artReady } from './art/sheet.js';
import { buildGlbBoxer, glbReady } from './glbModel.js';
import { ATTACKS, DODGE, SPECIALS } from './attacks.js';
import { RING_HALF, RING_ROPES } from '../scene/Ring.js';

const MIN_DIST = 0.95;

/** Winkel auf -PI..PI normalisieren */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (cur, target, speed, dt) => cur + (target - cur) * (1 - Math.exp(-speed * dt));

/**
 * Ein Boxer: Zustandsmaschine + Bewegung + prozedurale Animation.
 * Gesteuert wird er über `input` (vom Touch-Controller oder der KI befüllt):
 *   input.moveX  -1..1   (seitwärts: links/rechts um den Gegner)
 *   input.moveY  -1..1   (vor/zurück: auf den Gegner zu / weg)
 *   input.block  bool    (gehalten)
 *   input.action 'jab' | 'hook' | 'dodge' | 'special' | null (einmaliger Tastendruck)
 *
 * Zustände: idle, block, windup, active, recovery, dodge, hitstun, ko, victory,
 *           scripted (Finisher: Pose und Position werden von außen gesteuert)
 */
export class Fighter {
  constructor(def, scene) {
    this.def = def;
    this.stats = def.stats;
    this.traits = def.traits ?? {};
    // Fertige 3D-Modelle (glb) zuerst, dann Charaktere aus dem Artwork, sonst die alten Block-Modelle
    this.model = glbReady(def.id) ? buildGlbBoxer(def)
      : ART_SPECS[def.id] && artReady() ? buildArtBoxer(def) : buildBoxer(def);
    scene.add(this.model.root);
    if (this.model.cloth) scene.add(this.model.cloth.mesh);
    this._bodyBox = this._measureBody();

    this.pos = this.model.root.position;
    this.vel = new THREE.Vector3();
    this.facing = 0;
    this.opponent = null;
    this.events = {}; // Callbacks, werden vom Match gesetzt

    this.input = { moveX: 0, moveY: 0, block: false, action: null };
    this.pose = this._makePose();
    this.pv = { L: {}, R: {} }; // Feder-Geschwindigkeiten der Pose
    this.reset(new THREE.Vector3(), 0, true);
  }

  // ---------------------------------------------------------------- Setup
  reset(position, facing, full = false) {
    this.pos.copy(position);
    this.facing = facing;
    this.vel.set(0, 0, 0);
    this._mv?.set(0, 0);
    this._localAcc = { x: 0, z: 0 };
    this._gait = { L: 0, R: 0 };
    if (full) {
      this.health = this.stats.maxHealth;
      this.special = 0;
      this.roundDamage = 0;
    }
    this.stamina = this.stats.stamina;
    this.state = 'idle';
    this.stateTime = 0;
    this.attack = null;
    this.attackType = null;
    this.buffer = null;
    this.bufferT = 0;
    this.counterT = 0;
    this.flash = 0;
    this.dodgeSide = 1;
    this.dodgeType = 'side';
    this.scriptPose = null;
    this.scriptFace = null;
    this._exprOverride = null;
    this._exprT = 0;
    this.scriptSpeed = 30;
    this.input.moveX = 0;
    this.input.moveY = 0;
    this.input.block = false;
    this.input.action = null;
    this.model.pivot.rotation.set(0, 0, 0);
    this.model.pivot.position.set(0, 0, 0);
    this.pv = { L: {}, R: {} };
    this._snapRig = true;  // Füße + Umhang beim nächsten Frame neu setzen
    this._lastPos = null;
  }

  get height() { return this.model.height ?? 2.0 * this.def.build.height; }
  get isKO() { return this.state === 'ko'; }
  get isAttacking() { return this.state === 'windup' || this.state === 'active' || this.state === 'recovery'; }
  get isBlocking() { return this.state === 'block'; }
  get isInvulnerable() {
    return this.state === 'dodge' && this.stateTime >= DODGE.invulnStart && this.stateTime <= DODGE.invulnEnd;
  }
  get canAct() { return this.state === 'idle' || this.state === 'block'; }
  get specialReady() { return this.special >= 1; }

  setState(s) {
    this.state = s;
    this.stateTime = 0;
  }

  // ---------------------------------------------------------------- Update
  update(dt, frozen = false) {
    this._frozen = frozen;
    if (frozen || this.state === 'scripted') {
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 9);
      this._animate(dt);
      return;
    }
    this.stateTime += dt;
    if (this.counterT > 0) this.counterT -= dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 9);

    // Eingabe puffern (damit schnelle Taps nicht verloren gehen)
    if (this.input.action) {
      this.buffer = this.input.action;
      this.bufferT = 0.22;
      this.input.action = null;
    } else if (this.bufferT > 0) {
      this.bufferT -= dt;
      if (this.bufferT <= 0) this.buffer = null;
    }

    const atkDur = (k) => (this.attack[k] / this.stats.speed) * (this.tired && k === 'windup' ? 1.4 : 1);

    switch (this.state) {
      case 'idle':
      case 'block':
        if (this.buffer && this._tryExecute(this.buffer)) {
          this.buffer = null;
        } else {
          this.state = this.input.block && this.stamina > 1 ? 'block' : 'idle';
        }
        break;
      case 'windup':
        if (this.stateTime >= atkDur('windup')) this.setState('active');
        break;
      case 'active': {
        const hits = this.attack.hits ?? 1;
        if (hits === 1) {
          if (!this.hitDone) this.hitDone = this._resolveHit();
        } else {
          // Schlaghagel: mehrere Trefferprüfungen über die aktive Phase verteilt
          const interval = atkDur('active') / hits;
          while (this.hitIndex < hits && this.stateTime >= this.hitIndex * interval) {
            if (this._resolveHit()) this.hitDone = true;
            this.hitIndex++;
          }
        }
        if (this.stateTime >= atkDur('active')) {
          if (!this.hitDone) this.events.onWhiff?.(this);
          this.setState('recovery');
        }
        break;
      }
      case 'recovery': {
        const rec = atkDur('recovery');
        // Kombo: ein Jab darf die zweite Hälfte der Erholung abbrechen
        if (this.buffer === 'jab' && this.attackType === 'jab' && this.stateTime > rec * 0.5 && this.hitDone) {
          if (this._tryExecute('jab')) { this.buffer = null; break; }
        }
        if (this.stateTime >= rec) this.setState('idle');
        break;
      }
      case 'dodge':
        if (this.stateTime >= DODGE.duration / Math.sqrt(this.stats.speed)) this.setState('idle');
        break;
      case 'hitstun':
        if (this.stateTime >= this.hitstunTime) this.setState('idle');
        break;
    }

    // Ausdauer regenerieren
    const regen = this.state === 'idle' ? 20 : this.state === 'block' ? 5 : this.state === 'dodge' ? 4 : 0;
    this.stamina = Math.min(this.stats.stamina, this.stamina + regen * (this.traits.staminaRegen ?? 1) * dt);

    this._updateFacing(dt);
    this._updateMovement(dt);
    this._animate(dt);
  }

  _tryExecute(action) {
    if (this.isKO) return false;
    if (action === 'dodge') {
      if (this.stamina < DODGE.stamina * 0.5) return false;
      this.stamina = Math.max(0, this.stamina - DODGE.stamina);
      // Richtung entscheidet: zurück = Rückschritt, seitlich = Seitschritt, neutral = Ducken
      const { moveX, moveY } = this.input;
      if (moveY < -0.4 && Math.abs(moveY) >= Math.abs(moveX)) this.dodgeType = 'back';
      else if (Math.abs(moveX) > 0.35) { this.dodgeType = 'side'; this.dodgeSide = Math.sign(moveX); }
      else this.dodgeType = 'duck';
      this.setState('dodge');
      this.events.onDodgeStart?.(this);
      return true;
    }
    if (action === 'special' && !this.specialReady) return false;
    const base = ATTACKS[action];
    if (!base) return false;

    this.attackType = action;
    this.attack = action === 'special'
      ? { ...base, ...SPECIALS[this.def.special.type ?? 'uppercut'], ...this.def.special, kind: 'special' }
      : { ...base, kind: action };
    this.hitIndex = 0;
    this.tired = this.stamina < this.attack.stamina;
    this.stamina = Math.max(0, this.stamina - this.attack.stamina);
    if (action === 'special') this.special = 0;
    this.hitDone = false;
    this.setState('windup');
    this.events.onAttackStart?.(this, action);
    return true;
  }

  /** Prüft, ob der aktuelle Schlag den Gegner trifft. true = Schlag ist "verbraucht" */
  _resolveHit() {
    const opp = this.opponent;
    if (!opp || opp.isKO || opp.state === 'scripted') return false;
    const dx = opp.pos.x - this.pos.x;
    const dz = opp.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > this.attack.reach * (this.traits.reach ?? 1)) return false;
    const angle = Math.abs(wrap(Math.atan2(dx, dz) - this.facing));
    if (angle > this.attack.arc) return false;

    if (opp.isInvulnerable) {
      opp.onDodged(this);
      return true;
    }

    let damage = this.attack.damage * this.stats.power;
    if (this.tired) damage *= 0.5;
    const counter = this.counterT > 0;
    if (counter) { damage *= DODGE.counterBonus; this.counterT = 0; }

    const result = opp.receiveHit(this, this.attack, damage);
    if (result === 'hit' || result === 'ko' || result === 'armor') {
      this.special = Math.min(1, this.special + this.attack.meterGain);
      this.roundDamage += damage;
    } else {
      this.special = Math.min(1, this.special + this.attack.meterGain * 0.3);
    }
    this.events.onHit?.(this, opp, this.attack, result, damage, counter);
    return true;
  }

  receiveHit(attacker, atk, damage) {
    const toAtt = Math.atan2(attacker.pos.x - this.pos.x, attacker.pos.z - this.pos.z);
    const facingAttacker = Math.abs(wrap(toAtt - this.facing)) < 1.2;
    const push = new THREE.Vector3(this.pos.x - attacker.pos.x, 0, this.pos.z - attacker.pos.z).normalize();

    // Passiv "Rüstung": leichte Schläge unterbrechen den eigenen schweren Angriff nicht
    if (this.traits.armor && this.state === 'windup' && atk.kind === 'jab' && this.attackType !== 'jab') {
      this.health = Math.max(1, this.health - damage * 0.8);
      this.flash = 0.6;
      return 'armor';
    }

    if (this.state === 'block' && facingAttacker && atk.guardBreak) {
      // Deckungsbrecher: Block hilft nur ein bisschen
      this.stamina = 0;
      damage *= 0.6;
      this.health -= damage;
      this.flash = 1;
      this.vel.addScaledVector(push, atk.knockback * 5);
      this._kick(1.2);
      if (this.health <= 0) { this.health = 0; this.setState('ko'); return 'ko'; }
      this._enterHitstun(atk.hitstun);
      return 'guardbreak';
    }

    if (this.state === 'block' && facingAttacker) {
      const chip = (damage * atk.chip) / this.stats.defense;
      this.health = Math.max(1, this.health - chip);
      this.stamina -= atk.guardDrain / this.stats.defense;
      this.special = Math.min(1, this.special + 0.03);
      this.vel.addScaledVector(push, atk.knockback * 2);
      this._kick(Math.min(1.5, 0.5 + damage / 15), true);
      if (this.stamina <= 0) {
        this.stamina = 0;
        this._enterHitstun(0.6);
        return 'guardbreak';
      }
      return 'blocked';
    }

    this.health -= damage;
    this.flash = 1;
    this.special = Math.min(1, this.special + damage * 0.006);
    this.vel.addScaledVector(push, atk.knockback * 5);
    this._kick(Math.min(1.6, 0.45 + damage / 12));
    this.attack = null;
    if (this.health <= 0) {
      this.health = 0;
      this.setState('ko');
      return 'ko';
    }
    this._enterHitstun(atk.hitstun);
    return 'hit';
  }

  _enterHitstun(t) {
    this.hitstunTime = t;
    this.buffer = null;
    this.setState('hitstun');
  }

  /** Erfolgreich ausgewichen -> Konter-Fenster öffnet sich */
  onDodged(attacker) {
    this.counterT = DODGE.counterWindow;
    this.special = Math.min(1, this.special + 0.08);
    this.events.onDodge?.(this, attacker);
  }

  // ---------------------------------------------------------------- Bewegung
  _updateFacing(dt) {
    const opp = this.opponent;
    if (!opp || this.isKO) return;
    const target = Math.atan2(opp.pos.x - this.pos.x, opp.pos.z - this.pos.z);
    const turn = {
      idle: 7, block: 7, dodge: 4, recovery: 2.5, windup: 0.8, active: 0.3, hitstun: 0, victory: 3,
    }[this.state] ?? 0;
    const diff = wrap(target - this.facing);
    const step = Math.sign(diff) * Math.min(Math.abs(diff), turn * dt);
    this.facing = wrap(this.facing + step);
  }

  _updateMovement(dt) {
    const opp = this.opponent;
    if (!opp) return;
    const dx = opp.pos.x - this.pos.x;
    const dz = opp.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const fx = dx / dist, fz = dz / dist;
    const rx = -fz, rz = fx; // rechts (aus Sicht dieses Boxers)

    let mx = 0, mz = 0, dx2 = 0, dz2 = 0;
    const movable = this.canAct || this.state === 'recovery';
    if (movable && !this.isKO && !opp.isKO) {
      // Freie Bewegung: vor/zurück + seitwärts, Blick bleibt auf dem Gegner
      const slow = this.state === 'block' ? 0.45 : this.state === 'recovery' ? 0.35 : 1;
      const sp = this.stats.speed * slow;
      let ix = this.input.moveX, iy = this.input.moveY;
      const len = Math.hypot(ix, iy);
      if (len > 1) { ix /= len; iy /= len; }
      const fwd = iy > 0 ? iy * 2.1 : iy * 1.7; // rückwärts etwas langsamer
      mx += (rx * ix * 2.3 + fx * fwd) * sp;
      mz += (rz * ix * 2.3 + fz * fwd) * sp;
    }
    // Schwung: Laufgeschwindigkeit baut sich auf und ab (schnelle Boxer reagieren direkter)
    const mv = this._mv ??= new THREE.Vector2();
    const prevX = mv.x, prevZ = mv.y;
    const accel = (Math.hypot(mx, mz) > Math.hypot(mv.x, mv.y) ? 11 : 8) * (0.65 + 0.35 * this.stats.speed);
    const ka = 1 - Math.exp(-dt * accel);
    mv.x += (mx - mv.x) * ka;
    mv.y += (mz - mv.y) * ka;
    if (!movable || this.isKO) mv.multiplyScalar(Math.exp(-dt * 10));
    mx = mv.x; mz = mv.y;
    // Ausweich-Bewegung (sofort, ohne Anlauf)
    if (this.state === 'dodge' && this.stateTime < 0.2) {
      if (this.dodgeType === 'side') { dx2 = rx * this.dodgeSide * 3.0 - fx * 0.6; dz2 = rz * this.dodgeSide * 3.0 - fz * 0.6; }
      else if (this.dodgeType === 'back') { dx2 = -fx * 3.6; dz2 = -fz * 3.6; }
    }

    this.pos.x += (mx + dx2 + this.vel.x) * dt;
    this.pos.z += (mz + dz2 + this.vel.z) * dt;
    this.vel.multiplyScalar(Math.exp(-dt * 8));

    // nicht ineinander laufen
    const ndx = opp.pos.x - this.pos.x;
    const ndz = opp.pos.z - this.pos.z;
    const nd = Math.hypot(ndx, ndz) || 0.001;
    if (nd < MIN_DIST) {
      const p = (MIN_DIST - nd) * 0.5;
      this.pos.x -= (ndx / nd) * p;
      this.pos.z -= (ndz / nd) * p;
    }
    // im Ring bleiben
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -RING_HALF, RING_HALF);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -RING_HALF, RING_HALF);
    this._moveSpeed = Math.hypot(mx, mz);
    // Geschwindigkeit im Körper-Koordinatensystem (x = nach links, z = nach vorne)
    const sf = Math.sin(this.facing), cf = Math.cos(this.facing);
    this._localVel = { x: mx * cf - mz * sf, z: mx * sf + mz * cf };
    // Beschleunigung im Körper-Koordinatensystem (für Gewichtsverlagerung), geglättet
    if (dt > 0) {
      const ax = (mx - prevX) / dt, az = (mz - prevZ) / dt;
      const la = this._localAcc ??= { x: 0, z: 0 };
      const kk = 1 - Math.exp(-dt * 10);
      la.x += (ax * cf - az * sf - la.x) * kk;
      la.z += (ax * sf + az * cf - la.z) * kk;
    }
  }

  // ---------------------------------------------------------------- Im Ring bleiben (liegend/fliegend)
  /** Stichproben der Körperoberfläche im Pivot-Raum (ohne Arme und Umhang), einmal in Ruhelage */
  _measureBody() {
    const m = this.model;
    m.root.updateMatrixWorld(true);
    const inv = m.pivot.matrixWorld.clone().invert();
    const arms = [m.arms?.L, m.arms?.R].filter(Boolean);
    const meshes = [];
    m.pivot.traverse((o) => {
      if (!o.isMesh || o.name === 'outline' || !o.geometry?.attributes.position) return;
      for (let p = o.parent; p; p = p.parent) if (arms.includes(p)) return;
      meshes.push(o);
    });
    const total = meshes.reduce((n, o) => n + o.geometry.attributes.position.count, 0);
    const step = Math.max(1, Math.floor(total / 400));
    const pts = [], mat = new THREE.Matrix4();
    for (const o of meshes) {
      mat.multiplyMatrices(inv, o.matrixWorld);
      const a = o.geometry.attributes.position;
      for (let i = 0; i < a.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(mat));
    }
    if (!pts.length) for (const y of [0, 0.9, 1.8]) for (const z of [-0.25, 0.25]) pts.push(new THREE.Vector3(0, y, z));
    return pts;
  }

  /**
   * Wer liegt oder fliegt (K.o., Finisher), darf weder im Ringboden versinken
   * noch mit Kopf oder Füßen durch Seile und Pfosten ragen.
   */
  _keepBodyInRing(dt) {
    const m = this.model, a = m.pivot.rotation.x;
    if (Math.abs(a) < 0.05 && this.pos.y <= 0.001) return;
    const pts = this._bodyBox;
    // 1. Boden: tiefster Punkt des gedrehten Körpers (Drehung um x)
    const s = Math.sin(a), c = Math.cos(a);
    let low = Infinity;
    for (const p of pts) low = Math.min(low, p.y * c - p.z * s);
    const minPivotY = 0.015 - low - this.pos.y;
    if (m.pivot.position.y < minPivotY) m.pivot.position.y = minPivotY;
    // 2. Seile: liegt er am Boden, rutscht er weich zurück, bis Kopf und Füße innerhalb der Seile sind
    if (this.pos.y > 0.02) return;
    m.root.rotation.y = this.facing;
    m.root.updateMatrixWorld(true);
    const LIM = RING_ROPES - 0.15;
    const v = this._ringTmp ??= new THREE.Vector3();
    let px = 0, pz = 0;
    for (const p of pts) {
      m.pivot.localToWorld(v.copy(p));
      if (v.x > LIM) px = Math.min(px, LIM - v.x); else if (v.x < -LIM) px = Math.max(px, -LIM - v.x);
      if (v.z > LIM) pz = Math.min(pz, LIM - v.z); else if (v.z < -LIM) pz = Math.max(pz, -LIM - v.z);
    }
    if (px || pz) {
      const k = dt > 0 ? Math.min(1, dt * 9) : 1;
      this.pos.x += px * k; this.pos.z += pz * k;
      m.root.updateMatrixWorld(true);
    }
  }

  // ---------------------------------------------------------------- Animation
  _makePose() {
    // Arm: x/y/z = Schulterdrehung, e = Ellbogen-Beugung. Grundhaltung = Deckung.
    // Körper: rx/ry/rz Neigung/Drehung, bx/by/bz Verschiebung, hx/hy Kopf
    return {
      L: { x: -1.1, y: 0, z: -0.22, e: -1.9 },
      R: { x: -0.95, y: 0, z: 0.22, e: -2.15 },
      rx: 0.12, ry: 0, rz: 0, bx: 0, by: 0, bz: 0, hx: 0.05, hy: 0,
    };
  }

  /** Zielpose je nach Zustand berechnen */
  _targetPose(t) {
    if (this.state === 'scripted' && this.scriptPose) return this.scriptPose(t, this._makePose());
    const p = this._makePose();
    const arm = (x, z, e, y = 0) => ({ x, y, z, e });
    // Grundbewegung: federndes Wippen auf den Fußballen, Gewicht wandert von Bein zu Bein
    const tired = this.stamina < this.stats.stamina * 0.3;
    const f = tired ? 4.5 : 7.5;
    const bounce = Math.sin(t * f);
    p.by = -0.035 + bounce * (tired ? 0.012 : 0.022);
    p.L.x += Math.sin(t * f - 0.7) * 0.05;   // Arme folgen dem Wippen leicht verzögert
    p.R.x += Math.sin(t * f - 1.0) * 0.05;
    const sway = Math.sin(t * 1.3);
    p.bx = sway * 0.035;
    p.rz = -sway * 0.03;
    p.ry = Math.sin(t * 2.1) * 0.06;
    p.hy = -p.ry * 0.8;                      // Blick bleibt beim Gegner
    if (tired) { p.rx += 0.12; p.hx += 0.08; p.L.x += 0.25; p.R.x += 0.25; } // Deckung sackt ab
    // in die Laufrichtung lehnen
    const lv = this._localVel ?? { x: 0, z: 0 };
    p.rx += THREE.MathUtils.clamp(lv.z * 0.05, -0.12, 0.12);
    p.rz -= THREE.MathUtils.clamp(lv.x * 0.06, -0.15, 0.15);
    // Trägheit: beim Anlaufen nach vorne, beim Bremsen nach hinten kippen
    const la = this._localAcc ?? { x: 0, z: 0 };
    p.rx += THREE.MathUtils.clamp(la.z * 0.012, -0.1, 0.1);
    p.rz -= THREE.MathUtils.clamp(la.x * 0.012, -0.1, 0.1);
    const s = this.stateTime;
    const type = this.attackType;

    switch (this.state) {
      case 'block':
        p.L = arm(-1.3, -0.5, -2.3);
        p.R = arm(-1.3, 0.5, -2.3);
        p.rx = 0.28; p.hx = 0.3; p.by = -0.06; p.ry = 0;
        break;
      case 'windup':
      case 'active':
      case 'recovery': {
        const active = this.state !== 'windup';
        if (type === 'jab') {
          if (active) { p.L = arm(-1.6, -0.12, -0.08); p.ry = -0.35; p.bz = 0.12; p.rx = 0.16; }
          else { p.L = arm(-1.2, -0.2, -1.5); p.ry = 0.1; }
        } else if (type === 'hook') {
          if (active) { p.R = arm(-0.3, -1.35, -1.6); p.ry = 0.75; p.bz = 0.08; p.rx = 0.18; }
          else { p.R = arm(-0.4, -1.2, -1.4); p.ry = -0.55; }
        } else if (type === 'special') {
          const style = this.attack?.style ?? 'uppercut';
          if (style === 'belly') {
            // Königsbauch: weit zurücklehnen, Arme ausbreiten, dann mit dem Bauch voran
            if (this.state === 'windup') { p.L = arm(-0.4, -1.2, -0.4); p.R = arm(-0.4, 1.2, -0.4); p.rx = -0.35; p.bz = -0.15; p.by = 0.04; }
            else if (this.state === 'active') { p.L = arm(0.3, -1.0, -0.3); p.R = arm(0.3, 1.0, -0.3); p.rx = -0.3; p.bz = 0.5; p.by = 0.05; }
            else { p.L = arm(-0.2, -0.8, -0.6); p.R = arm(-0.2, 0.8, -0.6); p.rx = -0.15; p.bz = 0.25; }
          } else if (style === 'flurry') {
            // Weckruf: blitzschnelle Links-Rechts-Folge
            if (this.state === 'active') {
              const left = this.hitIndex % 2 === 1;
              const punch = arm(-1.6, 0, -0.05);
              p.L = left ? { ...punch, z: -0.12 } : arm(-1.2, -0.3, -2.0);
              p.R = left ? arm(-1.2, 0.3, -2.0) : { ...punch, z: 0.12 };
              p.ry = left ? -0.3 : 0.3; p.bz = 0.14; p.rx = 0.18;
            } else if (this.state === 'windup') {
              p.L = arm(-1.3, -0.4, -2.3); p.R = arm(-1.3, 0.4, -2.3); p.rx = 0.25; p.by = -0.08;
            }
          } else if (active) { p.R = arm(-1.4, 0.15, -1.7); p.ry = 0.4; p.by = 0.12; p.rx = -0.15; p.bz = 0.18; }
          else { p.R = arm(0.25, 0.1, -1.3); p.L = arm(-1.3, -0.4, -2.2); p.ry = -0.75; p.by = -0.25; p.rx = 0.35; }
        }
        break;
      }
      case 'dodge':
        if (this.dodgeType === 'side') { p.by = -0.22; p.rz = 0.5 * this.dodgeSide; p.rx = 0.3; p.hx = 0.2; }
        else if (this.dodgeType === 'back') { p.by = -0.05; p.rx = -0.35; p.bz = -0.15; p.hx = -0.2; }
        else { p.by = -0.46; p.rx = 0.55; p.hx = 0.3; }  // ducken
        p.L = arm(-1.2, -0.35, -2.2); p.R = arm(-1.2, 0.35, -2.2);
        break;
      case 'hitstun':
        p.rx = -0.35; p.hx = -0.45; p.bz = -0.1;
        p.L = arm(-0.7, -0.15, -1.3); p.R = arm(-0.6, 0.15, -1.2);
        p.ry = Math.sin(s * 30) * 0.1;
        break;
      case 'victory':
        p.L = arm(-2.9, -0.3, -0.4); p.R = arm(-2.9, 0.3, -0.4);
        p.by = Math.abs(Math.sin(t * 6)) * 0.12; p.rx = -0.1; p.hx = -0.2;
        break;
      case 'ko':
        p.L = arm(-0.2, -0.7, -0.3); p.R = arm(-0.2, 0.7, -0.3);
        p.hx = -0.3;
        break;
    }
    return p;
  }

  /** Federnde Annäherung an die Zielpose (mit leichtem Überschwingen = Gewicht) */
  _spring(obj, vel, key, target, w, zeta, dt) {
    let x = obj[key], v = vel[key] ?? 0;
    const n = Math.max(1, Math.ceil((dt * w) / 0.4));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      v += (w * w * (target - x) - 2 * zeta * w * v) * h;
      x += v * h;
    }
    obj[key] = x;
    vel[key] = v;
  }

  /** Treffer-Impuls: Kopf und Oberkörper werden weggeschleudert und federn zurück */
  _kick(strength, blocked = false) {
    const v = this.pv;
    const r = Math.random() - 0.5;
    if (blocked) {
      v.L.x += 5 * strength; v.R.x += 5 * strength;
      v.rx -= 2 * strength; v.bz -= 0.5 * strength; v.hx -= 3 * strength;
      return;
    }
    v.rx -= 5 * strength; v.hx -= 14 * strength; v.hy += r * 18 * strength;
    v.ry += r * 7 * strength; v.rz += r * 4 * strength; v.bz -= 1.2 * strength;
    v.L.x += 4 * strength; v.R.x += 4 * strength;
  }

  _animate(dt) {
    const t = performance.now() / 1000 + (this.def.id.length * 0.37);
    const target = this._targetPose(t);
    const flurry = this.state === 'active' && this.attack?.style === 'flurry';
    const fast = flurry ? 60 : this.state === 'scripted' ? (this.scriptSpeed ?? 30) : this.state === 'active' || this.state === 'windup' || this.state === 'hitstun' ? 38 : 16;
    const p = this.pose, v = this.pv;
    const w = fast * 1.7;
    if (dt > 0) {
      for (const k of ['L', 'R']) {
        for (const c of ['x', 'y', 'z', 'e']) this._spring(p[k], v[k], c, target[k][c], w, 0.7, dt);
      }
      for (const k of ['rx', 'ry', 'rz', 'bx', 'by', 'bz']) this._spring(p, v, k, target[k] ?? 0, w * 0.85, 0.82, dt);
      // Kopf hängt etwas nach und schwingt aus
      for (const k of ['hx', 'hy']) this._spring(p, v, k, target[k] ?? 0, Math.min(w, 40) * 0.8, 0.5, dt);
    }

    const m = this.model;
    m.root.rotation.y = this.facing;
    for (const k of ['L', 'R']) {
      m.arms[k].rotation.set(p[k].x, p[k].y, p[k].z);
      m.arms[k].userData.elbow.rotation.x = p[k].e;
    }

    // K.o.: nach hinten umfallen
    if (this.state === 'ko') {
      m.pivot.rotation.x = damp(m.pivot.rotation.x, -Math.PI / 2, 6, dt);
      m.pivot.position.y = damp(m.pivot.position.y, 0.18, 6, dt);
    }

    this._keepBodyInRing(dt);
    if (m.rig === 'art') this._applyArt(dt, t);
    else this._applyClassic(dt, t);

    // Gesichtsausdruck
    if (this._exprT > 0) this._exprT -= dt;
    m.setFace(this._exprT > 0 ? this._exprOverride : this._expression());

    // Treffer-Aufblitzen
    const fl = this.flash;
    for (const mat of m.materials) {
      const b = mat.userData.base ?? 0;
      mat.emissive.setRGB(b + fl * 0.55, b + fl * 0.45, b + fl * 0.4);
    }
  }

  /** Alte Block-Modelle (Platzhalter-Boxer) */
  _applyClassic(dt, t) {
    const m = this.model, p = this.pose;
    m.body.rotation.set(p.rx, p.ry, p.rz);
    m.body.position.set(p.bx, 0.9 + p.by, p.bz);
    m.head.rotation.set(p.hx, p.hy, 0);
    const walk = Math.min(1, (this._moveSpeed ?? 0) / 2) * Math.sin(t * 14) * 0.35;
    m.legs.userData.L.rotation.x = walk;
    m.legs.userData.R.rotation.x = -walk;
    if (m.cape) m.cape.rotation.x = damp(m.cape.rotation.x, -0.08 - Math.min(0.4, (this._moveSpeed ?? 0) * 0.12) - Math.max(0, p.bz) * 0.6, 8, dt);
  }

  /** Artwork-Modell: geteilte Wirbelsäule, Atmung, Bein-IK mit echten Schritten, Umhang */
  _applyArt(dt, t) {
    const m = this.model, p = this.pose;
    const k = m.hipY / 0.9;
    // Schritte im Körper: Becken hebt sich über dem Standbein, kippt zur Seite, Schultern drehen gegen
    const gait = this._gait ?? { L: 0, R: 0 };
    const step = (gait.L + gait.R) * k;
    const roll = (gait.L - gait.R) * 0.55;
    m.body.position.set(p.bx + roll * 0.08, m.hipY - 0.04 + p.by * k * 0.85 + step * 0.22, m.hipZ + p.bz);
    // Becken dreht weniger als die Brust (Drehung "wandert" die Wirbelsäule hoch)
    m.body.rotation.set(p.rx * 0.35, p.ry * 0.4 - roll * 0.5, p.rz * 0.5 + roll);
    m.chest.rotation.set(p.rx * 0.65, p.ry * 0.6 + roll * 1.1, p.rz * 0.5 - roll * 0.8);
    m.head.rotation.set(p.hx, p.hy, -p.rz * 0.5);
    // Atmung (schneller und tiefer, wenn erschöpft)
    const tired = this.stamina < this.stats.stamina * 0.35;
    const br = Math.sin(t * (tired ? 4 : 2.2)) * (tired ? 0.022 : 0.011);
    m.chestMesh?.scale.set(1 + br * 0.5, 1 + br * 0.6, 1 + br);

    m.root.updateMatrixWorld(true);
    this._updateLegs(dt);
    m.legs.updateMatrixWorld(true);

    if (m.cloth) {
      if (this._snapRig) m.cloth.reset();
      else if (!this._frozen) m.cloth.update(dt);
    }
    this._snapRig = false;
  }

  /**
   * Füße stehen fest in der Welt und machen echte Schritte, sobald sie zu weit von
   * ihrer Ruheposition unter dem Körper entfernt sind; Knie per 2-Gelenk-IK.
   */
  _updateLegs(dt) {
    const m = this.model;
    const tmp = this._tmp ??= { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3() };
    this.feet ??= { L: { w: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: -1 }, R: { w: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: -1 } };
    // Geschwindigkeit in der Welt (für Schritt-Vorausschau)
    const vel = this._velW ??= new THREE.Vector3();
    this._lastPos ??= this.pos.clone();
    if (dt > 0) {
      tmp.a.subVectors(this.pos, this._lastPos).divideScalar(dt);
      if (tmp.a.length() > 12) tmp.a.set(0, 0, 0);    // Teleport
      vel.lerp(tmp.a, 1 - Math.exp(-dt * 12));
    }
    this._lastPos.copy(this.pos);
    const speed = Math.hypot(vel.x, vel.z);

    const local = this._snapRig || this.state === 'ko' || this.state === 'scripted' || this.pos.y > 0.02 ||
      Math.abs(m.pivot.rotation.x) > 0.02 || Math.abs(m.pivot.position.y) > 0.01;
    m.body.updateMatrix();
    for (const side of ['L', 'R']) {
      const L = m.legInfo[side];
      const foot = this.feet[side];
      const other = this.feet[side === 'L' ? 'R' : 'L'];
      // Ruheposition: linker Fuß vorne (Boxstellung)
      const home = tmp.a.set(L.homeX, L.ankleY, side === 'L' ? 0.09 : -0.08);
      const homeW = m.pivot.localToWorld(tmp.b.copy(home));
      homeW.y = L.ankleY;
      let lift = 0;
      if (local) {
        foot.w.copy(homeW);
        foot.t = -1;
      } else {
        const ahead = tmp.c.copy(homeW).addScaledVector(vel, 0.11);
        if (foot.t < 0) {
          const d = Math.hypot(foot.w.x - ahead.x, foot.w.z - ahead.z);
          const thr = speed > 0.4 ? 0.09 : 0.13;
          if ((d > thr && other.t < 0) || d > 0.34) {
            foot.from.copy(foot.w);
            foot.t = 0;
            foot.dur = speed > 2 ? 0.11 : speed > 0.4 ? 0.15 : 0.2;
          }
        }
        if (foot.t >= 0) {
          foot.to.copy(ahead);
          foot.t = Math.min(1, foot.t + dt / foot.dur);
          const u = foot.t * foot.t * (3 - 2 * foot.t);
          foot.w.lerpVectors(foot.from, foot.to, u);
          lift = Math.sin(Math.PI * foot.t) * Math.min(0.1, 0.045 + speed * 0.015);
          if (foot.t >= 1) { foot.t = -1; this.events.onStep?.(this, speed); }
        }
      }
      (this._gait ??= { L: 0, R: 0 })[side] = lift;
      // Ziel im Pivot-Raum
      const target = m.pivot.worldToLocal(tmp.c.set(foot.w.x, this.pos.y + L.ankleY + lift, foot.w.z));
      if (local) target.copy(home);
      const hip = tmp.d.copy(L.hipOffset).applyMatrix4(m.body.matrix);
      L.leg.position.copy(hip);
      this._solveLeg(L, hip, target);
    }
  }

  _solveLeg(L, hip, foot) {
    const d = foot.sub(hip);
    let len = d.length();
    const max = (L.l1 + L.l2) * 0.999;
    if (len > max) { d.multiplyScalar(max / len); len = max; }
    if (len < 0.05) { d.set(0, -0.05, 0); len = 0.05; }
    d.divideScalar(len);
    const cosA = THREE.MathUtils.clamp((L.l1 * L.l1 + len * len - L.l2 * L.l2) / (2 * L.l1 * len), -1, 1);
    const A = Math.acos(cosA);
    // Knie zeigt nach vorne
    const fwd = this._fwd ??= new THREE.Vector3();
    fwd.set(0, 0, 1).addScaledVector(d, -d.z);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 1, 0);
    fwd.normalize();
    const T = fwd.multiplyScalar(Math.sin(A)).addScaledVector(d, Math.cos(A));
    L.leg.rotation.set(-Math.asin(THREE.MathUtils.clamp(T.z, -1, 1)), 0, Math.atan2(T.x, -T.y));
    const cosK = THREE.MathUtils.clamp((L.l1 * L.l1 + L.l2 * L.l2 - len * len) / (2 * L.l1 * L.l2), -1, 1);
    L.knee.rotation.x = Math.PI - Math.acos(cosK);
    L.ankle.rotation.x = -(L.leg.rotation.x + L.knee.rotation.x); // Sohle bleibt waagrecht
  }

  /**
   * Gesichtsausdruck von außen setzen, z.B. bei Schlägen/Treffern:
   *   fighter.setExpression('wuetend')          – für 0,6 s, danach wieder automatisch
   *   fighter.setExpression('grinsen', 2)       – für 2 s
   *   fighter.setExpression('getroffen', Infinity) / fighter.setExpression(null) – dauerhaft / zurücksetzen
   * Namen: "neutral" | "wuetend" | "grinsen" | "getroffen" | "ueberrascht"
   */
  setExpression(name, duration = 0.6) {
    if (!name) { this._exprT = 0; return; }
    this._exprOverride = EXPRESSIONS[name] ?? name;
    this._exprT = duration;
  }

  _expression() {
    switch (this.state) {
      case 'scripted': return this.scriptFace ?? 'angry';
      case 'hitstun': case 'ko': return 'hurt';
      case 'victory': return 'grin';
      case 'windup': case 'active':
        return this.attackType === 'special' ? (this.def.special.face ?? 'angry') : this.attackType === 'hook' ? 'angry' : 'normal';
      case 'block': return 'angry';
      default: return this.counterT > 0 ? 'grin' : 'normal';
    }
  }

  dispose(scene) {
    scene.remove(this.model.root);
    this.model.root.traverse((o) => o.geometry?.dispose());
    if (this.model.cloth) { scene.remove(this.model.cloth.mesh); this.model.cloth.dispose(); }
    this.model.materials.forEach((m) => m.dispose());
  }
}
