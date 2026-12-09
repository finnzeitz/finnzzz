import * as THREE from 'three';
import { Fighter } from '../fighters/Fighter.js';
import { AIController } from '../ai/AIController.js';
import { Finisher } from './Finisher.js';

export const ROUNDS = 3;
export const ROUND_TIME = 60;

/**
 * Ein Kampf: 2 Boxer, Runden, Timer, K.o. und Punktwertung (10-Punkte-System:
 * wer in einer Runde mehr Schaden macht, bekommt 10, der andere 9).
 *
 * Zustände: menu (nur Vorschau), intro, fight, break, ko, over
 */
export class Match {
  constructor(game, { playerDef, cpuDef, difficulty }) {
    this.game = game;
    this.p1 = new Fighter(playerDef, game.scene);
    this.p2 = new Fighter(cpuDef, game.scene);
    this.p1.opponent = this.p2;
    this.p2.opponent = this.p1;
    this.ai = new AIController(this.p2, difficulty);
    this.difficulty = difficulty;

    const events = {
      onAttackStart: (f, type) => this._onAttackStart(f, type),
      onHit: (a, d, atk, result, dmg, counter) => this._onHit(a, d, atk, result, dmg, counter),
      onDodge: (d) => this._onDodge(d),
      onStep: (f, speed) => game.audio.play('step', { weight: f.def.id === 'koenig' ? 1.3 : 1, volume: Math.min(1, 0.5 + speed * 0.3) }),
    };
    this.p1.events = events;
    this.p2.events = events;

    this._combo = new Map();
    this._comboT = new Map();
    this.round = 1;
    this.scores = { p1: [], p2: [] };
    this.state = 'menu';
    this._placeFighters();
    game.hud.setFighters(playerDef, cpuDef);
  }

  _placeFighters() {
    this.p1.reset(new THREE.Vector3(0, 0, -1.5), 0);
    this.p2.reset(new THREE.Vector3(0, 0, 1.5), Math.PI);
    this.ai.reset();
    this.game.cam.snap(this.p1, this.p2);
  }

  start() {
    this.p1.reset(new THREE.Vector3(0, 0, -1.5), 0, true);
    this.p2.reset(new THREE.Vector3(0, 0, 1.5), Math.PI, true);
    this.round = 1;
    this.scores = { p1: [], p2: [] };
    this._startRound();
  }

  _startRound() {
    this._placeFighters();
    this.p1.roundDamage = 0;
    this.p2.roundDamage = 0;
    this.timeLeft = ROUND_TIME;
    this.state = 'intro';
    this.stateT = 0;
    this.game.input.enabled = false;
    this.game.hud.banner(`RUNDE ${this.round}`, this.round === ROUNDS ? 'LETZTE RUNDE' : '', 1.3);
  }

  update(dt) {
    const g = this.game;
    this.stateT += dt;

    switch (this.state) {
      case 'menu':
        this.p1.update(dt, true);
        this.p2.update(dt, true);
        return;

      case 'intro':
        if (this.stateT > 1.4 && !this._fightShown) {
          this._fightShown = true;
          g.hud.banner('BOXEN!', '', 0.7);
          g.audio.play('bell');
        }
        if (this.stateT > 1.9) {
          this._fightShown = false;
          this.state = 'fight';
          this.stateT = 0;
          g.input.enabled = true;
        }
        break;

      case 'fight':
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this._endRound();
        }
        break;

      case 'break':
        if (this.stateT > 2.6) {
          if (this.round >= ROUNDS) this._decision();
          else {
            this.round++;
            // Pause zwischen den Runden: etwas Erholung
            for (const f of [this.p1, this.p2]) f.health += (f.stats.maxHealth - f.health) * 0.3;
            this._startRound();
          }
        }
        break;

      case 'finisher':
        this.finisher.update(dt);
        if (this.finisher.done) {
          this.state = 'ko';
          this.stateT = 1.2;
          g.hud.banner('K.O.!', '', 1.8);
        }
        break;

      case 'ko':
        if (this.stateT > 1.0 && this.winner.state !== 'victory' && this.winner.state !== 'scripted') this.winner.setState('victory');
        if (this.stateT > 3.2) this._finish(this.winner, 'K.O.');
        break;
    }

    // Steuerung -> Boxer
    if (this.state === 'fight') {
      g.input.apply(this.p1);
      this.ai.update(dt);
    } else {
      g.input.apply(this.p1); // leert Eingaben, solange gesperrt
      for (const f of [this.p1, this.p2]) { f.input.moveX = 0; f.input.moveY = 0; f.input.block = false; }
      this.p2.input.action = null;
    }
    const fdt = dt * this.timeScale; // Zeitlupe im Finisher
    this.p1.update(fdt);
    this.p2.update(fdt);
  }

  _endRound() {
    const g = this.game;
    g.input.enabled = false;
    const d1 = this.p1.roundDamage, d2 = this.p2.roundDamage;
    this.scores.p1.push(d1 >= d2 ? 10 : 9);
    this.scores.p2.push(d2 >= d1 ? 10 : 9);
    g.audio.play('bell', { times: 2 });
    g.hud.banner(`ENDE RUNDE ${this.round}`, `${this.scores.p1.at(-1)} : ${this.scores.p2.at(-1)}`, 2.2);
    for (const f of [this.p1, this.p2]) if (f.canAct || f.isAttacking) f.setState('idle');
    this.state = 'break';
    this.stateT = 0;
  }

  _decision() {
    const sum = (a) => a.reduce((s, v) => s + v, 0);
    const s1 = sum(this.scores.p1), s2 = sum(this.scores.p2);
    let winner = null;
    if (s1 !== s2) winner = s1 > s2 ? this.p1 : this.p2;
    else {
      const h1 = this.p1.health / this.p1.stats.maxHealth, h2 = this.p2.health / this.p2.stats.maxHealth;
      if (Math.abs(h1 - h2) > 0.001) winner = h1 > h2 ? this.p1 : this.p2;
    }
    if (winner) winner.setState('victory');
    this._finish(winner, 'PUNKTE', `${s1} : ${s2}`);
  }

  _finish(winner, method, scoreText = '') {
    this.state = 'over';
    this.game.input.enabled = false;
    this.game.audio.play(winner === this.p1 ? 'win' : 'lose');
    if (winner === this.p2) setTimeout(() => this.game.audio.play('laugh'), 700);   // Gegner lacht fies, wenn du verlierst
    this.game.onMatchOver({ winner, playerWon: winner === this.p1, draw: !winner, method, scoreText, match: this });
  }

  // ------------------------------------------------------------ Treffer-Feedback
  _hitPoint(attacker, defender) {
    const dx = attacker.pos.x - defender.pos.x, dz = attacker.pos.z - defender.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    return new THREE.Vector3(defender.pos.x + (dx / len) * 0.3, defender.height * 0.86, defender.pos.z + (dz / len) * 0.3);
  }

  _onAttackStart(f, type) {
    const g = this.game;
    g.audio.play(type === 'jab' ? 'swingLight' : 'swingHeavy');
    if (type === 'special') {
      const sp = f.attack;
      g.audio.play('special');
      if (sp.sound) g.audio.play(sp.sound);
      const at = f.pos.clone();
      at.y = 1.2;
      g.particles.burst(at, sp.color ?? 0xffffff, 24, 2.5, 0.5);
      g.hud.banner(sp.name, f === this.p1 ? '' : f.def.name, 0.8);
    }
  }

  _onHit(att, def, atk, result, dmg, counter) {
    const g = this.game;
    const at = this._hitPoint(att, def);
    if (result === 'blocked') {
      g.audio.play('block');
      this._combo.set(att, 0);
      g.particles.burst(at, 0xd8d0c0, 6, 2, 0.5);
      g.hitstop(0.03);
      g.cam.shake(0.03);
      return;
    }
    // Treffer / Deckungsbruch / K.o.
    const heavy = att.attackType !== 'jab';
    g.hitstop(atk.hitstop * (counter ? 1.5 : 1));
    g.cam.shake(atk.shake * (counter ? 1.5 : 1));
    // Kombo: Treffer in kurzer Folge klingen härter
    const now = performance.now();
    const combo = now - (this._comboT.get(att) ?? 0) < 900 ? (this._combo.get(att) ?? 0) + 1 : 1;
    this._combo.set(att, combo);
    this._comboT.set(att, now);
    if (result !== 'ko') {
      const multi = att.attackType === 'special' && att.attack?.hits > 1;
      if (att.attackType === 'special' && !multi) g.audio.play('specialHit');
      else if (att.attackType === 'hook' && Math.random() < 0.5) g.audio.play('hitBody', { heavy: true, combo });
      else g.audio.play('hitHead', { heavy: heavy && !multi, combo });
      if (result === 'guardbreak') g.audio.play('guardBreak');
    }
    g.particles.burst(at, 0xffffff, heavy ? 12 : 7, heavy ? 4 : 3);
    g.particles.burst(at, att.attackType === 'special' ? att.attack?.color ?? 0xffffff : 0xffd23f, heavy ? 10 : 4, 3.5);
    // Schweiß & Blut, Publikum reagiert
    g.particles.burst(at, 0xa01010, heavy ? 8 : 3, 2.5, 0.8);
    if (heavy || Math.random() < 0.3) g.arena.addBlood(def.pos.x, def.pos.z, heavy ? 1 : 0.5);
    g.arena.excite(att.attackType === 'special' ? 0.8 : heavy ? 0.35 : 0.1);
    if (att.attackType === 'special') g.pixel.doFlash(0.35);
    if (counter) { g.audio.play('counter'); g.hud.banner('KONTER!', '', 0.6); }
    if (result === 'guardbreak') g.hud.banner('DECKUNG WEG!', '', 0.7);
    if (result === 'armor' && def === this.p2) g.hud.banner('UNBEEINDRUCKT!', '', 0.5);

    if (result === 'ko') {
      // Entscheidender Treffer -> Finisher-Sequenz
      this.winner = att;
      g.input.enabled = false;
      g.hitstop(0.3);
      g.cam.shake(0.4);
      g.audio.play('koPunch');
      g.audio.play('cheer', { amount: 1 });
      g.particles.burst(at, 0xa01010, 24, 5, 2);
      g.input.setVisible(false); // freie Sicht für die Kinokamera
      this.finisher = new Finisher(this, att, def);
      this.state = 'finisher';
      this.stateT = 0;
    }
  }

  _onDodge(def) {
    const g = this.game;
    g.audio.play('dodge');
    const at = def.pos.clone();
    at.y = 1.4;
    g.particles.burst(at, 0xaaffaa, 6, 1.5, 0.3);
  }

  get timeScale() {
    return this.state === 'finisher' ? this.finisher.rate : 1;
  }

  dispose() {
    this.p1.dispose(this.game.scene);
    this.p2.dispose(this.game.scene);
  }
}
