import { SOUNDS, FIXED_PITCH } from './sounds.js';
import { Music } from './Music.js';

const CHEER_URL = new URL('../assets/audio/jubel.mp3', import.meta.url).href;
const BELL_URL = new URL('../assets/audio/glocke.mp3', import.meta.url).href;
const FIGHT_MUSIC_URL = new URL('../assets/audio/kampfmusik.mp3', import.meta.url).href;
const PUNCH_URL = new URL('../assets/audio/schlag-normal.mp3', import.meta.url).href;
const PUNCH_HEAVY_URL = new URL('../assets/audio/schlag-hart.mp3', import.meta.url).href;
const TENSION_URL = new URL('../assets/audio/spannung.mp3', import.meta.url).href;
const FALL_URL = new URL('../assets/audio/koerperfall.mp3', import.meta.url).href;
const LAUGH_URL = new URL('../assets/audio/lachen.mp3', import.meta.url).href;
const CRASH_URL = new URL('../assets/audio/crash.mp3', import.meta.url).href;
const STADIUM_URL = new URL('../assets/audio/stadion.mp3', import.meta.url).href;

/**
 * Zentrales Audio-System (Web Audio API, alles live erzeugt, keine Dateien).
 *
 *   audio.play('hitHead', { heavy: true, combo: 2 })   – Soundeffekt (Namen: src/audio/sounds.js)
 *   audio.playMusic('menu' | 'fight' | null)            – Musik-Loop wechseln / aus
 *   audio.setMusicIntensity(0..1)                      – Kampfmusik treibender (letzte Runde)
 *   audio.setCrowdExcitement(0..1)                     – Publikums-Rauschen lauter/heller
 *   audio.setVolume('master' | 'sfx' | 'music' | 'crowd', 0..1),  audio.toggleMute()  (Taste M)
 *
 * Startet erst nach der ersten Berührung/Taste (Browser-Regel): unlock().
 * Signalweg:  Stimme -> sfx-Bus  ┐
 *             Musik  -> music-Bus├-> master -> Kompressor -> Lautsprecher
 *             Publikum -> crowd  ┘   (+ gemeinsamer Hall "Lagerhalle")
 * Höchstens AUDIO_SETTINGS.maxVoices Effekte gleichzeitig; die älteste Stimme wird sonst abgelöst.
 */
export const AUDIO_SETTINGS = {
  master: 0.8,
  sfx: 0.9,
  music: 0.4,
  crowd: 0.6,
  maxVoices: 16,
  pitchVariation: 0.06,   // zufällige Tonhöhe je Aufruf (±6 %)
  crowdAmbience: false,   // Dauer-Rauschen des Publikums im Hintergrund (true = wieder an)
};

const rnd = (a) => 1 + (Math.random() * 2 - 1) * a;
const STORE = 'lotr-audio';

/** Eine Stimme = ein Aufruf von play(): sammelt ihre Klangquellen, damit sie abgelöst werden kann */
class Voice {
  constructor(am, name, pitch) {
    this.am = am;
    this.ctx = am.ctx;
    this.name = name;
    this.p = pitch;
    this.t0 = this.ctx.currentTime;
    this.end = this.t0;
    this.sources = [];
    this.out = this.ctx.createGain();
    this.out.connect(am.bus.sfx);
  }

  _route(node, { wet = 0.2, drive = false, pan = 0, bus } = {}) {
    let n = node;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
    const target = bus === 'crowd' ? this.am.bus.crowd : this.out;
    if (drive) { n.connect(this.am.drive); } else n.connect(target);
    if (wet > 0) { const s = this.ctx.createGain(); s.gain.value = wet; n.connect(s).connect(this.am.verb); }
  }

  _env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    this.end = Math.max(this.end, t + attack + dur);
  }

  tone({ type = 'sine', f0, f1 = f0, dur, vol = 0.4, delay = 0, attack = 0.002, wet, drive, pan, vibrato = 0, lp = 0, bus }) {
    const ctx = this.ctx, t = ctx.currentTime + delay, p = this.p;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0 * p, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * p), t + attack + dur);
    if (vibrato) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = 6.5; lg.gain.value = f0 * p * vibrato;
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + attack + dur + 0.05);
      this.sources.push(l);
    }
    const g = ctx.createGain();
    this._env(g, t, vol, attack, dur);
    let n = o.connect(g);
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n = n.connect(f); }
    this._route(n, { wet, drive, pan, bus });
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    this.sources.push(o);
  }

  noise({ dur, vol = 0.4, freq = 1200, type = 'lowpass', q = 0.7, delay = 0, sweepTo = null, attack = 0.001, wet, drive, pan, bus }) {
    const ctx = this.ctx, t = ctx.currentTime + delay, p = this.p;
    const src = ctx.createBufferSource();
    src.buffer = this.am.noiseBuf;
    src.playbackRate.value = rnd(0.1);
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(freq * p, t);
    if (sweepTo) flt.frequency.exponentialRampToValueAtTime(sweepTo * p, t + attack + dur);
    const g = ctx.createGain();
    this._env(g, t, vol, attack, dur);
    this._route(src.connect(flt).connect(g), { wet, drive, pan, bus });
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + dur + 0.05);
    this.sources.push(src);
  }

  /** Jubel-Aufnahme abspielen (Länge/Lautstärke nach amount 0..1). false = keine Aufnahme da. */
  cheerSample(a) {
    const buf = this.am.cheerBuf;
    if (!buf) return false;
    const ctx = this.ctx, t = ctx.currentTime;
    // läuft schon ein Jubel, kommt ein kleiner nicht obendrauf (true = Aufruf erledigt)
    if (t < (this.am._cheerUntil ?? 0) && a < 0.9) { this.end = t; return true; }
    const dur = Math.min(buf.duration - 0.5, 1.5 + a * 4.5);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const vol = 0.35 + a * 0.65, fade = Math.min(0.8, dur * 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.25);
    g.gain.setValueAtTime(vol, t + dur - fade);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(g);
    this._route(g, { wet: 0.15, bus: 'crowd' });
    src.start(t, Math.random() * Math.max(0, buf.duration - dur));
    src.stop(t + dur + 0.05);
    this.sources.push(src);
    this.end = t + dur;
    this.am._cheerUntil = t + dur;
    return true;
  }

  /** Aufnahme einmal abspielen (z.B. Glocke), delay in Sekunden */
  sample(buf, { vol = 0.8, delay = 0, wet = 0.2, rate = 1 } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    this._route(g, { wet });
    src.start(t);
    this.sources.push(src);
    this.end = Math.max(this.end, t + buf.duration / rate);
  }

  /** abwürgen (Stimmen-Limit): sehr kurz ausblenden, dann Quellen stoppen */
  stop() {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.01);
    for (const s of this.sources) { try { s.stop(t + 0.05); } catch { /* schon gestoppt */ } }
    this.end = t;
  }
}

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.vol = { ...AUDIO_SETTINGS };
    try { Object.assign(this.vol, JSON.parse(localStorage.getItem(STORE) ?? '{}')); } catch { /* egal */ }
    this.muted = !!this.vol.muted;
    this.voices = [];
    this.crowdLevel = 0;
    this.music = null;
    this._wantMusic = null;
    this._musicIntensity = 0;
    this._missing = new Set();
    // Mute-Taste
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'm' || e.key === 'M') this.toggleMute();
    });
  }

  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  /** Muss in einem Eingabe-Ereignis aufgerufen werden (Browser-Regel) */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
      comp.attack.value = 0.003; comp.release.value = 0.2;
      comp.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.connect(comp);
      this.bus = {};
      for (const k of ['sfx', 'music', 'crowd']) { this.bus[k] = ctx.createGain(); this.bus[k].connect(this.master); }
      // Hall: erzeugte Impulsantwort einer großen Halle
      this.verb = ctx.createConvolver();
      this.verb.buffer = this._impulse(1.8, 2.6);
      const vOut = ctx.createGain();
      vOut.gain.value = 0.9;
      this.verb.connect(vOut).connect(this.master);
      // Sättigung für schwere Treffer
      this.drive = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.4) / Math.tanh(2.4); }
      this.drive.curve = curve;
      this.drive.connect(this.bus.sfx);
      // Rauschen (1 s)
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this._applyVolumes();
      if (AUDIO_SETTINGS.crowdAmbience) this._startCrowd();
      this.music = new Music(ctx, this.bus.music);
      if (this._wantMusic) this.music.play(this._wantMusic);
      this.music.setIntensity(this._musicIntensity);
      this._loadCheer();
      this._loadFiles();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Jubel-Aufnahme (src/assets/audio/jubel.mp3) laden; bis sie da ist (oder falls es klemmt), jubelt der Synth */
  async _loadCheer() {
    try {
      const data = await (await fetch(CHEER_URL)).arrayBuffer();
      this.cheerBuf = await this.ctx.decodeAudioData(data);
    } catch (e) { console.warn('Jubel-Sound konnte nicht geladen werden, nutze Synth-Jubel', e); }
  }

  async _decode(url) {
    const data = await (await fetch(url)).arrayBuffer();
    return this.ctx.decodeAudioData(data);
  }

  /** Glocke, Kampfmusik, Stadion-Publikum und Schlaggeräusche laden; fehlt eine, bleibt der Synth-Klang */
  async _loadFiles() {
    const [bell, fight, stadium, punch, punchHeavy, tension, fall, laugh, crash] = await Promise.allSettled([BELL_URL, FIGHT_MUSIC_URL, STADIUM_URL, PUNCH_URL, PUNCH_HEAVY_URL, TENSION_URL, FALL_URL, LAUGH_URL, CRASH_URL].map((u) => this._decode(u)));
    if (punch.status === 'fulfilled') this.punchBuf = punch.value; else console.warn('Schlag-Sound nicht geladen, nutze Synth', punch.reason);
    if (punchHeavy.status === 'fulfilled') this.punchHeavyBuf = punchHeavy.value; else console.warn('Harter Schlag nicht geladen, nutze Synth', punchHeavy.reason);
    if (bell.status === 'fulfilled') this.bellBuf = bell.value; else console.warn('Glocke nicht geladen, nutze Synth', bell.reason);
    if (fight.status === 'fulfilled') this.music?.setSample('fight', fight.value); else console.warn('Kampfmusik nicht geladen, nutze Synth', fight.reason);
    if (tension.status === 'fulfilled') this.music?.setSample('tension', tension.value); else console.warn('Spannungsmusik nicht geladen, letzte Runde nutzt die Kampfmusik', tension.reason);
    if (fall.status === 'fulfilled') this.fallBuf = fall.value; else console.warn('Körperfall nicht geladen, nutze Synth', fall.reason);
    if (laugh.status === 'fulfilled') this.laughBuf = laugh.value; else console.warn('Lachen nicht geladen', laugh.reason);
    if (crash.status === 'fulfilled') this.crashBuf = crash.value; else console.warn('Crash-Sound nicht geladen', crash.reason);
    if (stadium.status === 'fulfilled') this._startStadium(stadium.value); else console.warn('Stadion-Sound nicht geladen', stadium.reason);
  }

  /** Stadion-Publikum als leiser Dauer-Loop auf dem Publikums-Regler; wird mit der Aufregung lauter */
  _startStadium(buf) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    this.stadiumGain = ctx.createGain();
    this.stadiumGain.gain.value = 0;
    src.connect(this.stadiumGain).connect(this.bus.crowd);
    src.start();
    this.setCrowdExcitement(this.crowdLevel, true);
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        lp += ((Math.random() * 2 - 1) - lp) * 0.35;
        const early = i < ctx.sampleRate * 0.06 && Math.random() < 0.002 ? 3 : 1;
        d[i] = lp * early * Math.pow(1 - i / n, decay);
      }
    }
    return buf;
  }

  // ------------------------------------------------------------------ Effekte
  /** Soundeffekt abspielen. Unbekannte Namen werden einmal gemeldet und ignoriert. */
  play(name, opts = {}) {
    if (!this.ready) return;
    const recipe = SOUNDS[name];
    if (!recipe) {
      if (!this._missing.has(name)) { this._missing.add(name); console.warn(`Sound "${name}" gibt es nicht`); }
      return;
    }
    const now = this.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= this.vol.maxVoices) this.voices.shift().stop();   // älteste Stimme ablösen
    const pitch = FIXED_PITCH.has(name) ? 1 : rnd(this.vol.pitchVariation) * (opts.pitch ?? 1);
    const v = new Voice(this, name, pitch);
    if (opts.volume != null) v.out.gain.value = opts.volume;
    recipe(v, opts);
    this.voices.push(v);
    return v;
  }

  get activeVoices() { return this.ready ? this.voices.filter((v) => v.end > this.ctx.currentTime).length : 0; }

  // ------------------------------------------------------------------ Publikum
  _startCrowd() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    this.crowdFilter = ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass'; this.crowdFilter.frequency.value = 600; this.crowdFilter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    // langsames An- und Abschwellen
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.21; lg.gain.value = 0.015;
    lfo.connect(lg).connect(this.crowdGain.gain);
    src.connect(this.crowdFilter).connect(this.crowdGain).connect(this.bus.crowd);
    const s = ctx.createGain(); s.gain.value = 0.5;
    this.crowdGain.connect(s).connect(this.verb);
    src.start(); lfo.start();
    this.setCrowdExcitement(this.crowdLevel, true);
  }

  /** Aufregung des Publikums 0..1: Hallengeräusch wird lauter und heller */
  setCrowdExcitement(v, force = false) {
    v = Math.max(0, Math.min(1, v));
    if (!force && Math.abs(v - this.crowdLevel) < 0.02) return;
    this.crowdLevel = v;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.stadiumGain?.gain.setTargetAtTime(0.06 + v * 0.5, t, 0.4);
    if (!this.crowdGain) return;
    this.crowdGain.gain.setTargetAtTime(0.04 + v * 0.16, t, 0.25);
    this.crowdFilter.frequency.setTargetAtTime(500 + v * 700, t, 0.25);
  }

  // ------------------------------------------------------------------ Musik
  playMusic(name) {
    if (name === 'tension' && !this.music?.samples.tension) name = 'fight';   // noch nicht geladen / fehlt: Kampfmusik
    this._wantMusic = name;
    this.music?.play(name);
  }
  setMusicIntensity(x) {
    this._musicIntensity = x;
    this.music?.setIntensity(x);
  }
  /** Musik leiser machen (z.B. Finisher, Pause): 1 = normal */
  duckMusic(f) { this.music?.duck(f); }

  // ------------------------------------------------------------------ Lautstärke
  setVolume(kind, v) {
    this.vol[kind] = Math.max(0, Math.min(1, v));
    this._applyVolumes();
    this._save();
  }
  toggleMute() {
    this.muted = !this.muted;
    this._applyVolumes();
    this._save();
    this.onMute?.(this.muted);
  }
  _applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, 0.02);
    for (const k of ['sfx', 'music', 'crowd']) this.bus[k].gain.setTargetAtTime(this.vol[k], t, 0.02);
  }
  _save() {
    try { localStorage.setItem(STORE, JSON.stringify({ master: this.vol.master, sfx: this.vol.sfx, music: this.vol.music, crowd: this.vol.crowd, muted: this.muted })); } catch { /* egal */ }
  }
}
