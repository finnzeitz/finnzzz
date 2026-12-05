import * as THREE from 'three';

/**
 * Posen-Test (Debug): eine Figur läuft in Dauerschleife durch alle Bewegungen, die Kamera kreist um sie.
 * So sieht man Überschneidungen von Umhang, Kleidung, Armen und Beinen sofort.
 * Start: ?debug → Knopf "Posen-Test", oder in der Konsole  game.poseTest('koenig')
 */
export const POSE_TEST = {
  orbitSpeed: 0.45,   // Kamera-Umlauf (rad/s); 0 = steht
  distance: 2.7,      // Kameraabstand (m)
  height: 1.25,       // Kamerahöhe (m)
  lookY: 0.95,        // Blickhöhe (m)
};

const STEPS = [
  // [Name, Dauer (s), Start-Aktion, laufende Eingabe]
  ['STAND', 1.2],
  ['LAUFEN VOR', 1.0, null, (f) => { f.input.moveY = 1; }],
  ['LAUFEN ZURÜCK', 1.0, null, (f) => { f.input.moveY = -1; }],
  ['SEITWÄRTS', 1.2, null, (f, t) => { f.input.moveX = t < 0.6 ? 1 : -1; }],
  ['DREHUNG', 1.6, null, null, 'spin'],
  ['JAB', 0.7, (f) => { f.input.action = 'jab'; }],
  ['JAB-JAB', 0.9, (f) => { f.input.action = 'jab'; }, (f, t) => { if (t > 0.3 && t < 0.35) f.input.action = 'jab'; }],
  ['HAKEN', 1.2, (f) => { f.input.action = 'hook'; }],
  ['BLOCK', 1.4, null, (f) => { f.input.block = true; f.stamina = f.stats.stamina; }],
  ['AUSWEICHEN DUCKEN', 0.9, (f) => { f.input.action = 'dodge'; }],
  ['AUSWEICHEN SEITE', 0.9, (f) => { f.input.moveX = 1; f.input.action = 'dodge'; }, (f) => { f.input.moveX = 1; }],
  ['AUSWEICHEN ZURÜCK', 0.9, (f) => { f.input.moveY = -1; f.input.action = 'dodge'; }, (f) => { f.input.moveY = -1; }],
  ['GETROFFEN', 0.9, (f) => { f._kick?.(1.4); f.flash = 1; f._enterHitstun(0.6); }],
  ['SPEZIAL', 2.4, (f) => { f.special = 1; f.input.action = 'special'; }],
  ['K.O.', 2.6, (f) => { f.setState('ko'); }],
  ['SIEG', 2.2, (f) => { f.setState('victory'); }],
];

export class PoseTest {
  constructor(game, id) {
    this.game = game;
    game.startMatch(id, id, 'leicht');
    const m = (this.match = game.match);
    m.ai.update = () => {};
    this.f = m.p1;
    this.dummy = m.p2;                 // unsichtbarer Gegner, nur als Blickziel
    this.dummy.model.root.visible = false;
    if (this.dummy.model.cloth) this.dummy.model.cloth.mesh.visible = false;   // Umhang hängt separat in der Szene
    game.hud.root.style.visibility = 'hidden';
    game.input.setVisible(false);
    this.step = -1;
    this.t = 0;
    this.orbit = 0;
    this.paused = false;
    this.cfg = POSE_TEST;
    this._next();
  }

  get label() { return STEPS[this.step][0]; }

  /** Zu einem Schritt springen (Name oder Index) */
  jump(s) {
    this.step = (typeof s === 'number' ? s : STEPS.findIndex((x) => x[0] === s)) - 1;
    this._next();
  }

  _next() {
    this.step = (this.step + 1) % STEPS.length;
    this.t = 0;
    const f = this.f;
    if (this.step === 0 || f.isKO || f.state === 'victory') f.reset(new THREE.Vector3(0, 0, 0), 0, true);
    f.pos.set(0, 0, 0);
    f.vel?.set(0, 0, 0);
    f.stamina = f.stats.stamina;
    if (f.state !== 'idle' && f.state !== 'block') f.setState('idle');
    STEPS[this.step][2]?.(f);
    this.game.hud.banner(this.label, '', Math.min(1, STEPS[this.step][1]));
    this.onStep?.(this.label);
  }

  update(dt) {
    const g = this.game, f = this.f, [, dur, , hold, mode] = STEPS[this.step];
    if (!this.paused) {
      this.t += dt;
      f.input.moveX = 0; f.input.moveY = 0; f.input.block = false;
      hold?.(f, this.t);
      // Blickziel: normal vorne, bei "Drehung" kreist es schnell um die Figur
      const a = mode === 'spin' ? (this.t / dur) * Math.PI * 4 : 0;
      this.dummy.pos.set(f.pos.x + Math.sin(a) * 30, 0, f.pos.z + Math.cos(a) * 30);
      f.update(dt);
      if (this.t > dur) this._next();
      g.particles.update(dt);
      g.arena.update(dt);
      this.orbit += dt * POSE_TEST.orbitSpeed;
    }
    // Kamera kreist um die Figur
    const c = g.cam.camera, p = f.pos, d = POSE_TEST.distance, a = this.orbit + (this.followFacing ? f.facing : 0);
    c.position.set(p.x + Math.sin(a) * d, POSE_TEST.height, p.z + Math.cos(a) * d);
    c.lookAt(p.x, POSE_TEST.lookY, p.z);
  }

  stop() {
    const g = this.game;
    g.poseTester = null;
    g.hud.root.style.visibility = 'hidden';
    g.menus._toTitle();
  }
}
