import { DIFFICULTIES } from '../ai/AIController.js';
import { CHARACTERS } from '../fighters/characters.js';
import { portraitURL } from './portrait.js';
import { ratings } from '../fighters/ratings.js';

/**
 * Menüs als HTML-Overlay über dem 3D-Bild:
 *   Startbildschirm → 1. eigenen Kämpfer wählen → 2. Gegner (+ Schwierigkeit) wählen → Kampf
 *   dazu Steuerung, Pause und Ergebnis.
 * Farben, Schriftgrößen und Zeiten: CSS-Variablen "--menu-…" oben in src/style.css.
 *
 * Bedienung: Tippen wählt aus, erneutes Tippen auf den gewählten Kämpfer = weiter.
 * Tastatur: Pfeile wählen, Enter = weiter, Esc/Rücktaste = zurück.
 */
export class Menus {
  constructor(root, game) {
    this.root = root;
    this.game = game;
    this.playerId = CHARACTERS[0].id;
    this.cpuId = CHARACTERS[1].id;
    this.difficulty = 'mittel';
    this.screen = null;
    window.addEventListener('keydown', (e) => this._key(e));
  }

  _show(html, cls = '') {
    this.root.innerHTML = html;
    this.root.className = `show ${cls}`;
  }

  hide() {
    this.screen = null;
    this.root.className = '';
    this.root.innerHTML = '';
  }

  /** Klick-Handler per data-Attribut (mit Klick-Sound) */
  _on(sel, fn) {
    this.root.querySelectorAll(sel).forEach((el) =>
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        const au = this.game.audio;
        au.unlock();
        au.play(el.matches('[data-start],[data-again],[data-next],[data-go="player"]') ? 'confirm' : 'click');
        fn(el);
      })
    );
  }

  _menuMode() {
    this.game.input.setVisible(false);
    this.game.hud.root.style.visibility = 'hidden';
  }

  // ------------------------------------------------------------------ Startbildschirm
  showTitle() {
    this._menuMode();
    this.screen = 'title';
    const muted = this.game.audio.muted;
    this._show(`
      <div class="logo">
        <span class="crown">♛</span>
        <small>LORD OF THE</small>
        <span class="logo-main">RINGE</span>
        <span class="logo-belt"></span>
      </div>
      <div class="tagline">ARCADE-BOXEN · ${CHARACTERS.length} KÄMPFER</div>
      <nav class="menu">
        <button class="btn big" data-go="player">SPIELEN</button>
        <button class="btn" data-go="help">STEUERUNG</button>
        <button class="btn" data-sound>TON: ${muted ? 'AUS' : 'AN'}</button>
      </nav>
      <div class="press">TIPPEN ZUM STARTEN</div>`, 'screen-title');
    this._on('[data-go="player"]', () => this.showSelect('player'));
    this._on('[data-go="help"]', () => this.showHelp());
    this._on('[data-sound]', (el) => { this.game.audio.toggleMute(); el.textContent = `TON: ${this.game.audio.muted ? 'AUS' : 'AN'}`; });
  }

  showHelp() {
    this.screen = 'help';
    this._show(`
      <h2>STEUERUNG</h2>
      <div class="help">
        <div><b>HANDY</b>
          <span>Stick links: bewegen</span>
          <span>JAB · HAKEN · BLOCK · AUSWEICHEN</span>
          <span>SPEZIAL, wenn die Leiste voll ist</span>
        </div>
        <div><b>TASTATUR</b>
          <span>W A S D: bewegen</span>
          <span>J Jab · K Haken · L Block</span>
          <span>Leertaste Ausweichen · I Spezial</span>
          <span>Esc Pause · M Ton</span>
        </div>
      </div>
      <button class="btn" data-back>◀ ZURÜCK</button>`, 'screen-help');
    this._on('[data-back]', () => this.showTitle());
  }

  // ------------------------------------------------------------------ Auswahl
  /** step: 'player' (eigener Kämpfer) oder 'cpu' (Gegner) */
  showSelect(step) {
    this._menuMode();
    this.screen = step;
    const key = step === 'player' ? 'playerId' : 'cpuId';
    const cur = CHARACTERS.find((c) => c.id === this[key]);
    const tiles = CHARACTERS.map((c) => {
      const mine = step === 'cpu' && c.id === this.playerId;
      return `
        <button class="pick ${c.id === cur.id ? 'sel' : ''} ${mine ? 'mine' : ''}" data-pick="${c.id}">
          <img src="${portraitURL(c)}" alt="">
          <span>${c.name}</span>
          ${mine ? '<i>DU</i>' : ''}
        </button>`;
    }).join('');
    const diff = step === 'cpu'
      ? `<div class="row diff">${Object.entries(DIFFICULTIES).map(([k, d]) =>
        `<button class="btn ${k === this.difficulty ? 'sel' : ''}" data-diff="${k}">${d.label}</button>`).join('')}</div>`
      : '';
    const me = CHARACTERS.find((c) => c.id === this.playerId);
    this._show(`
      <div class="sel-top">
        <button class="btn back" data-back>◀</button>
        <div class="sel-title">
          <small>${step === 'player' ? 'SCHRITT 1 / 2' : `SCHRITT 2 / 2 · DU: ${me.name}`}</small>
          <h2>${step === 'player' ? 'WÄHLE DEINEN KÄMPFER' : 'WÄHLE DEINEN GEGNER'}</h2>
        </div>
      </div>
      <div class="sel-body">
        <div class="picks">${tiles}</div>
        ${this._detail(cur, step)}
      </div>
      ${diff}
      <button class="btn big" data-next>${step === 'player' ? 'WEITER ▶' : 'KAMPF!'}</button>`, `screen-select ${step}`);

    this._on('[data-pick]', (el) => {
      if (el.dataset.pick === this[key]) return this._next(step);  // zweites Tippen = weiter
      this._choose(step, el.dataset.pick);
    });
    this._on('[data-diff]', (el) => { this.difficulty = el.dataset.diff; this.showSelect(step); });
    this._on('[data-back]', () => this._back(step));
    this._on('[data-next]', () => this._next(step));
  }

  _detail(c, step) {
    const bars = ratings(c).map((r) => `
      <div class="stat"><span>${r.label}</span><div class="stat-bar"><div style="width:${Math.round(r.value * 100)}%"></div></div></div>`).join('');
    return `
      <div class="card ${step}">
        <div class="card-top">
          <img class="card-img" src="${portraitURL(c)}" alt="">
          <div>
            <div class="card-name">${c.name}</div>
            <div class="card-style">${c.style.toUpperCase()}</div>
          </div>
        </div>
        <div class="stats">${bars}</div>
        <div class="card-info">
          <b>★ ${c.special.name}</b>
          <b>☠ ${c.finisher?.name ?? 'K.O.-HAMMER'}</b>
          <span>${c.passive ?? ''}</span>
        </div>
      </div>`;
  }

  _choose(step, id) {
    this[step === 'player' ? 'playerId' : 'cpuId'] = id;
    this._preview();
    this.showSelect(step);
  }

  _next(step) {
    if (step === 'player') {
      // Gegner vorschlagen: nicht derselbe wie man selbst
      if (this.cpuId === this.playerId) {
        const i = CHARACTERS.findIndex((c) => c.id === this.playerId);
        this.cpuId = CHARACTERS[(i + 1) % CHARACTERS.length].id;
        this._preview();
      }
      this.showSelect('cpu');
    } else {
      this.root.className = '';
      this.game.startMatch(this.playerId, this.cpuId, this.difficulty);
    }
  }

  _back(step) {
    if (step === 'cpu') this.showSelect('player'); else this.showTitle();
  }

  /** Boxer im Hintergrund austauschen */
  _preview() {
    this.game.newMatch(this.playerId, this.cpuId);
  }

  /** Tastatur in den Menüs */
  _key(e) {
    const s = this.screen;
    if (!s) return;
    const au = this.game.audio;
    if (s === 'title') {
      if (e.key === 'Enter' || e.key === ' ') { au.play('confirm'); this.showSelect('player'); }
      return;
    }
    if (s === 'help') {
      if (['Escape', 'Backspace', 'Enter'].includes(e.key)) { au.play('click'); this.showTitle(); }
      return;
    }
    if (s !== 'player' && s !== 'cpu') return;
    const key = s === 'player' ? 'playerId' : 'cpuId';
    const dir = { ArrowLeft: -1, ArrowUp: -1, a: -1, w: -1, ArrowRight: 1, ArrowDown: 1, d: 1, s: 1 }[e.key];
    if (dir) {
      const n = CHARACTERS.length;
      const i = CHARACTERS.findIndex((c) => c.id === this[key]);
      au.play('click');
      this._choose(s, CHARACTERS[(i + dir + n) % n].id);
    } else if (e.key === 'Enter') { au.play('confirm'); this._next(s); }
    else if (e.key === 'Escape' || e.key === 'Backspace') { au.play('click'); this._back(s); }
  }

  // ------------------------------------------------------------------ Pause / Ergebnis
  showPause() {
    this.screen = 'pause';
    this._show(`
      <h2>PAUSE</h2>
      <button class="btn" data-resume>WEITER</button>
      <button class="btn" data-quit>AUFGEBEN</button>`);
    this._on('[data-resume]', () => this.game.pause(false));
    this._on('[data-quit]', () => this._toTitle());
  }

  showResult(r) {
    this.screen = 'result';
    const m = r.match;
    const title = r.draw ? 'UNENTSCHIEDEN' : r.playerWon ? 'SIEG!' : 'NIEDERLAGE';
    const winnerDef = r.winner?.def;
    this._show(`
      <h2>${title}</h2>
      <p>${r.draw ? '' : `${winnerDef.name} gewinnt durch ${r.method}`}${r.scoreText ? `<br>Punkte ${r.scoreText}` : ''}</p>
      ${winnerDef ? `<p style="color:#fff;font-size:15px">„${winnerDef.winQuote}“</p>` : ''}
      <div class="row">
        <button class="btn" data-again>NOCHMAL</button>
        <button class="btn" data-rival>NEUER GEGNER</button>
        <button class="btn" data-menu>MENÜ</button>
      </div>`);
    this._on('[data-again]', () => this.game.startMatch(m.p1.def.id, m.p2.def.id, m.difficulty));
    this._on('[data-rival]', () => { this._backToMenu(); this.showSelect('cpu'); });
    this._on('[data-menu]', () => this._toTitle());
  }

  _backToMenu() {
    this.game.paused = false;
    this.game.newMatch(this.playerId, this.cpuId);
  }

  _toTitle() {
    this._backToMenu();
    this.showTitle();
  }
}
