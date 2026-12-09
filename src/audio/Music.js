/**
 * Kleiner Musik-Sequenzer (live synthetisiert): 16tel-Raster, plant immer ~0,15 s voraus.
 *
 *   'menu'  – dunkel und langsam: tiefer Bass, weiche Kick, spärliches Moll-Arpeggio
 *   'fight' – treibend: Four-on-the-floor, Snare auf 2 und 4, pulsierender Bass, Riff
 * setIntensity(0..1) legt in der Kampfmusik Schichten dazu (16tel-Hats, offene Hats,
 * höheres Riff, hellerer Filter) – Runde 3 = 1.
 *
 * Werte zum Anpassen: MUSIC.
 */
export const MUSIC = {
  menu: { bpm: 84, root: 45 },    // A2 (MIDI)
  fight: { bpm: 126, root: 45 },
  volume: 0.55,
  sampleGain: 0.7,   // Lautstärke der Kampfmusik-Aufnahme (kampfmusik.mp3)
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Akkordfolge (Halbtöne über root), je ein Takt
const PROG = {
  menu: [0, 0, -4, -5],          // Am Am F E
  fight: [0, 3, -2, -4],         // Am C G F
};
// Lead-Riffs (16 Schritte, null = Pause; Halbtöne über root+12)
const RIFF = {
  menu: [12, null, null, 15, null, null, 19, null, 12, null, null, 15, null, 14, null, null],
  fight: [0, null, 0, 3, null, 5, null, 3, 0, null, 7, null, 5, 3, null, null],
};

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = MUSIC.volume;
    this.out.connect(out);
    this.duckGain = ctx.createGain();
    this.duckGain.connect(this.out);
    this.track = null;
    this.samples = {};
    this.intensity = 0;
    this.step = 0;
    this.nextT = 0;
    this.timer = null;
    // kurzes Rauschen für Drums
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Aufnahme statt Synth für einen Track (z.B. 'fight'); läuft sie schon, wird sofort umgeschaltet */
  setSample(name, buf) {
    this.samples[name] = buf;
    if (this.track === name) { this.track = null; this.play(name); }
  }

  _stopSample() {
    if (!this.sampleSrc) return;
    const src = this.sampleSrc;
    this.sampleSrc = null;
    try { src.stop(this.ctx.currentTime + 0.3); } catch { /* schon gestoppt */ }
  }

  play(name) {
    if (name === this.track) return;
    this.track = name;
    this._stopSample();
    // weich überblenden
    const t = this.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, t);
    this.duckGain.gain.linearRampToValueAtTime(0, t + 0.25);
    clearInterval(this.timer);
    this.timer = null;
    if (!name) return;
    setTimeout(() => {
      if (this.track !== name) return;
      const t0 = this.ctx.currentTime + 0.05;
      this.duckGain.gain.cancelScheduledValues(t0);
      this.duckGain.gain.setValueAtTime(0, t0);
      this.duckGain.gain.linearRampToValueAtTime(this._duck ?? 1, t0 + 0.6);
      const buf = this.samples[name];
      if (buf) {   // Aufnahme als Loop
        const src = this.ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = MUSIC.sampleGain;
        src.connect(g).connect(this.duckGain);
        src.start(t0);
        this.sampleSrc = src;
        return;
      }
      this.step = 0;
      this.nextT = t0;
      this.timer = setInterval(() => this._schedule(), 30);
      this._schedule();
    }, 260);
  }

  setIntensity(x) { this.intensity = Math.max(0, Math.min(1, x)); }

  duck(f) {
    this._duck = f;
    const t = this.ctx.currentTime;
    this.duckGain.gain.setTargetAtTime(f, t, 0.15);
  }

  _schedule() {
    if (!this.track) return;
    const cfg = MUSIC[this.track];
    const sixteenth = 60 / cfg.bpm / 4;
    const ahead = this.ctx.currentTime + 0.15;
    // Tab im Hintergrund: nicht hunderte Noten nachholen
    if (this.nextT < this.ctx.currentTime - 0.3) this.nextT = this.ctx.currentTime + 0.02;
    while (this.nextT < ahead) {
      this[`_${this.track}`](this.step, this.nextT, sixteenth, cfg.root);
      this.step = (this.step + 1) % 64;
      this.nextT += sixteenth;
    }
  }

  // ---------------------------------------------------------------- Tracks
  _menu(s, t, d, root) {
    const bar = Math.floor(s / 16), i = s % 16;
    const chord = root + PROG.menu[bar];
    if (i === 0) this._bass(t, mtof(chord - 12), d * 15, 0.22, 260);
    if (i === 0 || i === 10) this._kick(t, 0.35);
    if (i === 8) this._snare(t, 0.08, true);
    if (i % 4 === 2) this._hat(t, 0.025);
    const n = RIFF.menu[i];
    if (n != null && bar % 2 === 1) this._lead(t, mtof(chord + n), d * 3, 0.045, 1400, 'triangle');
    if (i === 0 && bar === 0) this._pad(t, chord, d * 64);
  }

  _fight(s, t, d, root) {
    const bar = Math.floor(s / 16), i = s % 16;
    const x = this.intensity;
    const chord = root + PROG.fight[bar];
    if (i % 4 === 0) this._kick(t, 0.55);
    if (i === 4 || i === 12) this._snare(t, 0.22);
    if (i % 2 === 0 || x > 0.5) this._hat(t, i % 4 === 2 ? 0.05 : 0.03);
    if (x > 0.7 && i % 8 === 6) this._hat(t, 0.05, true);
    // pulsierender Bass auf den Achteln (Oktave auf den Offbeats)
    if (i % 2 === 0) this._bass(t, mtof(chord - 12 + (i % 4 === 2 ? 12 : 0)), d * 1.6, 0.2, 380 + x * 700);
    const n = RIFF.fight[i];
    if (n != null && (x > 0.35 || bar % 2 === 1)) {
      this._lead(t, mtof(chord + 12 + n), d * 1.5, 0.05, 1600 + x * 2200, 'sawtooth');
      if (x > 0.8) this._lead(t, mtof(chord + 24 + n), d * 1.2, 0.025, 3000, 'square');
    }
    if (i === 0 && bar === 0 && x > 0.5) this._crash(t);
  }

  // ---------------------------------------------------------------- Instrumente
  _env(g, t, vol, a, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  }
  _osc(type, f, t, dur, vol, a = 0.005, lp = 0, f1) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this._env(g, t, vol, a, dur);
    let n = o.connect(g);
    if (lp) { const fl = this.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; fl.Q.value = 2; n = n.connect(fl); }
    n.connect(this.duckGain);
    o.start(t); o.stop(t + a + dur + 0.05);
  }
  _noise(t, dur, vol, type, freq) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = type; f.frequency.value = freq;
    this._env(g, t, vol, 0.001, dur);
    s.connect(f).connect(g).connect(this.duckGain);
    s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.05);
  }
  _kick(t, vol) { this._osc('sine', 150, t, 0.16, vol, 0.002, 0, 42); }
  _snare(t, vol, soft = false) {
    this._noise(t, soft ? 0.2 : 0.12, vol, 'bandpass', soft ? 1200 : 1900);
    if (!soft) this._osc('triangle', 200, t, 0.08, vol * 0.5, 0.002, 0, 160);
  }
  _hat(t, vol, open = false) { this._noise(t, open ? 0.18 : 0.03, vol, 'highpass', 7000); }
  _crash(t) { this._noise(t, 1.2, 0.06, 'highpass', 4500); }
  _bass(t, f, dur, vol, lp) {
    this._osc('sawtooth', f, t, dur, vol, 0.008, lp);
    this._osc('sine', f / 2, t, dur, vol * 0.6, 0.008);
  }
  _lead(t, f, dur, vol, lp, type) {
    this._osc(type, f, t, dur, vol, 0.01, lp);
    this._osc(type, f * 1.006, t, dur, vol * 0.6, 0.01, lp);
  }
  _pad(t, root, dur) {
    for (const k of [0, 3, 7]) this._osc('sawtooth', mtof(root + k), t, dur, 0.018, 1.5, 600);
  }
}
