/**
 * Touch-Steuerung: virtueller Joystick (freie Bewegung) + Aktionsknöpfe,
 * dazu Tastatur zum Testen am PC. Schreibt in `fighter.input` – identische
 * Schnittstelle wie die KI.
 *
 * Joystick:  hoch = auf den Gegner zu, runter = zurück, links/rechts = seitwärts kreisen
 * Ausweichen + Richtung:  seitlich = Seitschritt, zurück = Rückschritt, neutral = Ducken
 *
 * Tastatur:  W/A/S/D oder Pfeiltasten = bewegen,  J = Jab,  K = Haken,  L/Shift = Block (halten),
 *            Leertaste = Ausweichen,  I = Spezial,  Esc/P = Pause
 */
const BUTTONS = [
  { id: 'dodge', ico: '↯', label: 'AUSWEICH.' },
  { id: 'hook', ico: '✊', label: 'HAKEN' },
  { id: 'spec', ico: '★', label: 'SPEZIAL' },
  { id: 'block', ico: '▣', label: 'BLOCK' },
  { id: 'jab', ico: '👊', label: 'JAB' },
];

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  KeyJ: 'jab', KeyK: 'hook', KeyL: 'block', ShiftLeft: 'block', ShiftRight: 'block',
  Space: 'dodge', KeyI: 'spec',
};

const ACTION_OF = { jab: 'jab', hook: 'hook', dodge: 'dodge', spec: 'special' };

export class PlayerInput {
  constructor(container) {
    this.held = new Set();
    this.pressed = [];
    this.enabled = false;
    this.onPause = null;
    this.onAnyInput = null; // z.B. Audio entsperren
    this.els = {};
    this.stick = { x: 0, y: 0, id: null };
    this.container = container;

    // ---- Joystick
    const stickPad = document.createElement('div');
    stickPad.className = 'pad stick';
    stickPad.innerHTML = '<div class="stick-base"><div class="stick-knob"></div></div>';
    container.appendChild(stickPad);
    this.stickBase = stickPad.querySelector('.stick-base');
    this.stickKnob = stickPad.querySelector('.stick-knob');
    const moveStick = (e) => {
      const r = this.stickBase.getBoundingClientRect();
      const radius = r.width / 2;
      let dx = (e.clientX - (r.left + radius)) / radius;
      let dy = (e.clientY - (r.top + radius)) / radius;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      const dead = 0.18; // tote Zone, damit kleine Daumenbewegungen nichts tun
      const l2 = Math.hypot(dx, dy);
      const k = l2 < dead ? 0 : (l2 - dead) / (1 - dead) / l2;
      this.stick.x = dx * k;
      this.stick.y = -dy * k;
      this.stickKnob.style.transform = `translate(${dx * radius * 0.55}px, ${dy * radius * 0.55}px)`;
    };
    const releaseStick = () => {
      this.stick = { x: 0, y: 0, id: null };
      this.stickKnob.style.transform = '';
      this.stickBase.classList.remove('active');
    };
    this.stickBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onAnyInput?.();
      this.stick.id = e.pointerId;
      this.stickBase.setPointerCapture?.(e.pointerId);
      this.stickBase.classList.add('active');
      moveStick(e);
    });
    this.stickBase.addEventListener('pointermove', (e) => { if (e.pointerId === this.stick.id) moveStick(e); });
    this.stickBase.addEventListener('pointerup', releaseStick);
    this.stickBase.addEventListener('pointercancel', releaseStick);
    this.stickBase.addEventListener('lostpointercapture', releaseStick);

    // ---- Aktionsknöpfe
    const act = document.createElement('div');
    act.className = 'pad act';
    container.appendChild(act);
    for (const b of BUTTONS) {
      const el = document.createElement('div');
      el.className = `tbtn ${b.id}`;
      el.innerHTML = `${b.id === 'spec' ? '<div class="charge"></div>' : ''}<span class="ico">${b.ico}</span><span>${b.label}</span>`;
      act.appendChild(el);
      this.els[b.id] = el;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture?.(e.pointerId);
        this._down(b.id);
      });
      const up = (e) => { e.preventDefault(); this._up(b.id); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', () => this._up(b.id));
    }
    this.specCharge = this.els.spec.querySelector('.charge');

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause?.(); return; }
      const id = KEYS[e.code];
      if (!id) return;
      e.preventDefault();
      if (!e.repeat) this._down(id);
    });
    window.addEventListener('keyup', (e) => {
      const id = KEYS[e.code];
      if (id) this._up(id);
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  _down(id) {
    this.onAnyInput?.();
    this.held.add(id);
    this.els[id]?.classList.add('down');
    if (ACTION_OF[id] && this.enabled) this.pressed.push(ACTION_OF[id]);
    if (navigator.vibrate && (id === 'jab' || id === 'hook' || id === 'spec')) navigator.vibrate(8);
  }

  _up(id) {
    this.held.delete(id);
    this.els[id]?.classList.remove('down');
  }

  /** Überträgt den Zustand auf den Boxer */
  apply(fighter) {
    const inp = fighter.input;
    if (!this.enabled) {
      inp.moveX = 0; inp.moveY = 0; inp.block = false; this.pressed.length = 0;
      return;
    }
    const kx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0);
    const ky = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    inp.moveX = kx || this.stick.x;
    inp.moveY = ky || this.stick.y;
    inp.block = this.held.has('block');
    if (this.pressed.length) inp.action = this.pressed.shift();
  }

  setSpecial(value) {
    const h = `${Math.round(value * 100)}%`;
    if (this._lastSpec !== h) { this._lastSpec = h; this.specCharge.style.height = h; }
    this.els.spec.classList.toggle('ready', value >= 1);
  }

  setVisible(v) {
    // display statt visibility: im Hochformat bekommt das Menü dann die volle Höhe
    this.container.style.display = v ? '' : 'none';
  }
}
