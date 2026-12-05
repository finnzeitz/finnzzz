import * as THREE from 'three';
import { PixelRenderer } from '../core/PixelRenderer.js';
import { CameraRig } from '../core/CameraRig.js';
import { Arena } from '../scene/Arena.js';
import { Particles } from '../fx/Particles.js';
import { AudioManager } from '../audio/AudioManager.js';
import { GameAudio } from '../audio/GameAudio.js';
import { DebugPanel } from '../ui/DebugPanel.js';
import { PoseTest } from '../debug/PoseTest.js';
import { Hud } from '../ui/Hud.js';
import { Menus } from '../ui/Menus.js';
import { PlayerInput } from '../input/PlayerInput.js';
import { Match } from './Match.js';
import { CHARACTERS } from '../fighters/characters.js';
import { renderGlbPortraits } from '../ui/portraitRender.js';

/** Hält alles zusammen: Szene, Render-Loop, Hitstop, Match und Menüs. */
export class Game {
  constructor() {
    this.pixel = new PixelRenderer(document.getElementById('game'));
    renderGlbPortraits(this.pixel.renderer, CHARACTERS);   // Profilbilder aus den 3D-Modellen
    this.scene = new THREE.Scene();
    this.arena = new Arena(this.scene);

    this.cam = new CameraRig();
    this.pixel.onResize = (w, h) => this.cam.setAspect(w / h);
    this.cam.setAspect(this.pixel.aspect);

    this.particles = new Particles(this.scene);
    this.audio = new AudioManager();
    // Publikum: wer das Publikum springen lässt (excite), lässt es auch jubeln
    const excite = this.arena.excite.bind(this.arena);
    this.arena.excite = (amount) => { excite(amount); if (amount >= 0.3) this.audio.play('cheer', { amount }); };
    this.hud = new Hud(document.getElementById('hud'));
    this.input = new PlayerInput(document.getElementById('controls'));
    this.input.onAnyInput = () => this.audio.unlock();
    this.input.onPause = () => this.togglePause();
    this.hud.el.pause.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.togglePause(); });
    window.addEventListener('pointerdown', () => this.audio.unlock());
    window.addEventListener('keydown', () => this.audio.unlock());
    this.gameAudio = new GameAudio(this);
    if (new URLSearchParams(location.search).has('debug')) this.debug = new DebugPanel(this);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.match?.state === 'fight') this.pause(true); });

    this.menus = new Menus(document.getElementById('overlay'), this);

    this.freeze = 0;
    this.paused = false;
    this.menuOrbit = 0;
    this.difficulty = 'mittel';
    this.newMatch(CHARACTERS[0].id, CHARACTERS[1].id);
    this.menus.showTitle();

    this.last = performance.now();
    this.renderer = this.pixel.renderer;
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  newMatch(playerId, cpuId) {
    this.match?.dispose();
    this.arena.ring.clearBlood();
    const find = (id) => CHARACTERS.find((c) => c.id === id);
    this.match = new Match(this, { playerDef: find(playerId), cpuDef: find(cpuId), difficulty: this.difficulty });
  }

  startMatch(playerId, cpuId, difficulty) {
    this.difficulty = difficulty;
    this.newMatch(playerId, cpuId);
    this.menus.hide();
    this.input.setVisible(true);
    this.hud.root.style.visibility = 'visible';
    this.paused = false;
    this.match.start();
  }

  /** Debug: Figur läuft durch alle Posen, Kamera kreist (Überschneidungen prüfen) */
  poseTest(id = 'koenig') {
    this.poseTester = new PoseTest(this, id);
    return this.poseTester;
  }

  /** Freeze-Frame bei Treffern */
  hitstop(t) {
    this.freeze = Math.max(this.freeze, t);
  }

  pause(on) {
    const m = this.match;
    if (!m || m.state === 'menu' || m.state === 'over') return;
    this.paused = on;
    if (on) this.menus.showPause(); else this.menus.hide();
  }

  togglePause() { this.pause(!this.paused); }

  onMatchOver(result) {
    setTimeout(() => this.menus.showResult(result), 900);
  }

  frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    dt = Math.min(Math.max(dt, 0), 1 / 30); // bei Rucklern nicht "springen"; erster Frame kann vor 'last' liegen

    if (this.poseTester) {
      this.poseTester.update(dt);
      this.pixel.render(this.scene, this.cam.camera, dt);
      return;
    }

    const m = this.match;
    if (!this.paused) {
      if (this.freeze > 0) {
        this.freeze -= dt; // Freeze-Frame: Spiel steht, nur Kamera wackelt
      } else {
        m.update(dt);
        this.particles.update(dt * m.timeScale);
        this.arena.update(dt);
      }
    }

    if (m.state === 'menu') {
      // langsame Kamerafahrt um den Ring im Titelbild
      this.menuOrbit += dt * 0.18;
      const r = 6.5;
      this.cam.camera.position.set(Math.sin(this.menuOrbit) * r, 3.2, Math.cos(this.menuOrbit) * r);
      this.cam.camera.lookAt(0, 1.4, 0);
    } else if (m.state === 'finisher' || (m.finisher && m.state === 'ko')) {
      // Kinokamera des Finishers
      const f = m.finisher;
      const k = 1 - Math.exp(-dt * 5);
      this.cam.pos.lerp(f.camPos, k);
      this.cam.look.lerp(f.camLook, k);
      this.cam.camera.position.copy(this.cam.pos);
      if (this.cam.shakeAmount > 0.001) {
        const s = this.cam.shakeAmount;
        this.cam.camera.position.x += (Math.random() - 0.5) * s;
        this.cam.camera.position.y += (Math.random() - 0.5) * s;
        this.cam.shakeAmount *= Math.exp(-dt * 14);
      }
      this.cam.camera.lookAt(this.cam.look);
    } else {
      this.cam.update(m.p1, m.p2, dt);
    }

    this.gameAudio.update(dt);
    this.hud.update(dt, m.p1, m.p2, m.timeLeft ?? 60, m.round);
    this.input.setSpecial(m.p1.special);
    this.pixel.render(this.scene, this.cam.camera, dt);
  }
}
