/**
 * Alle Soundeffekte als Rezepte. Aufruf immer über  audio.play('name', optionen).
 *
 * Jedes Rezept bekommt eine "Stimme" v mit:
 *   v.tone({ type, f0, f1, dur, vol, delay, attack, wet, drive, lp, vibrato, pan })
 *   v.noise({ dur, vol, freq, type, q, delay, sweepTo, attack, wet, drive, pan })
 *   v.p  = zufälliger Tonhöhen-Faktor dieses Aufrufs (damit nichts gleich klingt)
 * Frequenzen werden automatisch mit v.p multipliziert.
 */
const rnd = (a) => 1 + (Math.random() * 2 - 1) * a;

export const SOUNDS = {
  // ----------------------------------------------------------- Schläge (Luftzug beim Ausholen)
  swingLight(v) {
    const f = 520 * rnd(0.15);
    v.noise({ dur: 0.12, vol: 0.18, freq: f, type: 'bandpass', q: 2.4, sweepTo: f * 3.5, attack: 0.02, wet: 0.04 });
  },
  swingHeavy(v) {
    const f = 300 * rnd(0.15);
    v.noise({ dur: 0.22, vol: 0.26, freq: f, type: 'bandpass', q: 1.8, sweepTo: f * 4, attack: 0.05, wet: 0.06 });
    v.tone({ type: 'sine', f0: 90, f1: 60, dur: 0.18, vol: 0.05, attack: 0.05 });
  },

  // ----------------------------------------------------------- Treffer
  /** Kopftreffer: heller, knallender Klatsch. o.heavy, o.combo (1, 2, 3 …) machen ihn härter */
  hitHead(v, o = {}) {
    const k = Math.min(1.6, 1 + ((o.combo ?? 1) - 1) * 0.15) * (o.heavy ? 1.25 : 1);
    const pb = o.heavy ? v.am.punchHeavyBuf : v.am.punchBuf;
    if (pb) {   // Aufnahme (schlag-normal.mp3 / schlag-hart.mp3), Synth bleibt als Ersatz
      v.sample(pb, { vol: Math.min(1, 0.7 * k), rate: v.p, wet: 0.12 });
      return;
    }
    v.noise({ dur: 0.02, vol: 0.32 * k, freq: 3800, type: 'highpass', wet: 0.08 });                    // Klick
    v.noise({ dur: o.heavy ? 0.11 : 0.07, vol: 0.55 * k, freq: 1700, type: 'bandpass', q: 1.2, wet: 0.14 }); // Leder auf Haut
    v.tone({ f0: o.heavy ? 140 : 180, f1: 50, dur: o.heavy ? 0.2 : 0.11, vol: 0.55 * k, drive: o.heavy, wet: 0.12 });
    if ((o.combo ?? 1) >= 3) v.noise({ dur: 0.05, vol: 0.2, freq: 5200, type: 'bandpass', q: 3, delay: 0.01, wet: 0.2 }); // Kombo: Knall
  },
  /** Körpertreffer: dumpfer, tiefer Aufprall */
  hitBody(v, o = {}) {
    const k = Math.min(1.6, 1 + ((o.combo ?? 1) - 1) * 0.15) * (o.heavy ? 1.2 : 1);
    const pb = o.heavy ? v.am.punchHeavyBuf : v.am.punchBuf;
    if (pb) {   // Aufnahme (schlag-normal.mp3 / schlag-hart.mp3), Synth bleibt als Ersatz
      v.sample(pb, { vol: Math.min(1, 0.7 * k), rate: v.p, wet: 0.12 });
      return;
    }
    v.noise({ dur: 0.025, vol: 0.2 * k, freq: 2200, type: 'highpass', wet: 0.06 });
    v.noise({ dur: 0.14, vol: 0.6 * k, freq: 700, type: 'lowpass', q: 0.9, wet: 0.16 });
    v.tone({ f0: 105, f1: 34, dur: 0.28, vol: 0.85 * k, drive: true, wet: 0.16 });
    v.tone({ type: 'triangle', f0: 70, f1: 40, dur: 0.18, vol: 0.22, delay: 0.012 });
  },
  block(v) {
    v.noise({ dur: 0.08, vol: 0.55, freq: 760, type: 'lowpass', wet: 0.1 });
    v.tone({ type: 'triangle', f0: 260, f1: 190, dur: 0.06, vol: 0.22 });
    v.noise({ dur: 0.015, vol: 0.15, freq: 4000, type: 'highpass' });
  },
  guardBreak(v) {
    SOUNDS.block(v);
    v.tone({ type: 'square', f0: 420, f1: 120, dur: 0.22, vol: 0.12, lp: 2000, delay: 0.03, wet: 0.25 });
  },
  dodge(v) {
    v.noise({ dur: 0.12, vol: 0.2, freq: 800, type: 'bandpass', q: 1.8, sweepTo: 2600, attack: 0.02, wet: 0.05 });
    v.tone({ f0: 2000, f1: 2500, dur: 0.06, vol: 0.05, delay: 0.03, wet: 0.1 });       // Sohle quietscht
  },
  counter(v) {
    v.tone({ type: 'triangle', f0: 880, dur: 0.1, vol: 0.18, wet: 0.3 });
    v.tone({ type: 'triangle', f0: 1320, dur: 0.16, vol: 0.18, delay: 0.06, wet: 0.35 });
  },

  // ----------------------------------------------------------- Spezial
  /** Spezialschlag wird ausgelöst: Aufladen */
  special(v) {
    v.tone({ type: 'sawtooth', f0: 110, f1: 440, dur: 0.3, vol: 0.12, lp: 1800, attack: 0.05, wet: 0.3 });
    v.noise({ dur: 0.3, vol: 0.18, freq: 400, type: 'bandpass', q: 1.5, sweepTo: 3000, attack: 0.08, wet: 0.3 });
  },
  /** Spezialschlag trifft */
  specialHit(v) {
    SOUNDS.hitBody(v, { heavy: true });
    v.tone({ f0: 90, f1: 25, dur: 0.55, vol: 0.7, drive: true, wet: 0.35 });
    v.noise({ dur: 0.4, vol: 0.35, freq: 3000, type: 'lowpass', sweepTo: 180, wet: 0.35 });
    v.tone({ type: 'square', f0: 1400, f1: 300, dur: 0.22, vol: 0.06, wet: 0.4, lp: 3000 });
  },
  /** Lordsbauch: Blechbläser-Fanfare + Pauke */
  royal(v) {
    [392, 523, 659, 784].forEach((f, i) => {
      const last = i === 3;
      for (const det of [0.997, 1.003]) v.tone({ type: 'sawtooth', f0: f * det, dur: last ? 0.45 : 0.1, vol: 0.07, delay: i * 0.085, attack: 0.02, lp: 2200, vibrato: last ? 0.008 : 0, wet: 0.35 });
    });
    v.tone({ f0: 98, f1: 45, dur: 0.55, vol: 0.6, delay: 0.32, drive: true, wet: 0.4 });
    v.noise({ dur: 0.2, vol: 0.2, freq: 300, type: 'lowpass', delay: 0.32, wet: 0.3 });
  },
  /** Weckruf: mechanischer Wecker */
  alarm(v) {
    for (let i = 0; i < 10; i++) {
      const f = i % 2 ? 2350 : 2650;
      v.tone({ type: 'square', f0: f, dur: 0.035, vol: 0.05, delay: i * 0.042, lp: 5000, wet: 0.2 });
      v.tone({ f0: f * 1.5, dur: 0.06, vol: 0.03, delay: i * 0.042, wet: 0.2 });
    }
  },

  // ----------------------------------------------------------- K.o.
  /** entscheidender Schlag: harter Treffer mit langem Hallen-Nachhall + Körper schlägt auf */
  koPunch(v) {
    SOUNDS.hitHead(v, { heavy: true, combo: 3 });
    v.tone({ f0: 95, f1: 28, dur: 0.7, vol: 0.95, drive: true, wet: 0.7 });
    v.noise({ dur: 0.9, vol: 0.4, freq: 1800, type: 'lowpass', sweepTo: 120, wet: 0.8 });
    if (v.am.fallBuf) {   // schwerer Körperfall (koerperfall.mp3) statt Synth-Aufprall
      v.sample(v.am.fallBuf, { vol: 0.9, delay: 0.3, wet: 0.3 });
      return;
    }
    v.noise({ dur: 0.45, vol: 0.45, freq: 420, type: 'lowpass', delay: 0.35, wet: 0.4 });          // Aufprall auf dem Ring
    v.noise({ dur: 0.25, vol: 0.18, freq: 2500, type: 'bandpass', q: 3, delay: 0.38, wet: 0.3 });   // Ringboden scheppert
  },
  /** Wuchtiger Krach (crash.mp3) obendrauf bei großen Finisher-Einschlägen; ohne Aufnahme still */
  crash(v) {
    if (v.am.crashBuf) v.sample(v.am.crashBuf, { vol: 0.75, wet: 0.2 });
  },
  /** Fieses Siegerlachen (lachen.mp3), wenn der Gegner gewinnt; ohne Aufnahme still */
  laugh(v) {
    if (v.am.laughBuf) v.sample(v.am.laughBuf, { vol: 0.8, wet: 0.25 });
  },
  /** Ringrichter zählt: Hand schlägt auf die Matte + kurzer Ton (o.n = Zahl, wird höher) */
  count(v, o = {}) {
    const n = o.n ?? 1;
    v.noise({ dur: 0.07, vol: 0.5, freq: 600, type: 'lowpass', wet: 0.3 });
    v.tone({ f0: 70, f1: 45, dur: 0.12, vol: 0.4 });
    v.tone({ type: 'square', f0: 440 * Math.pow(1.06, n), dur: 0.09, vol: 0.06, lp: 2000, delay: 0.01, wet: 0.3 });
  },
  /** Ringglocke: metallische Obertöne, langer Ausklang (o.times) */
  bell(v, o = {}) {
    const buf = v.am.bellBuf;
    if (buf) {   // echte Aufnahme (src/assets/audio/glocke.mp3), bei times > 1 mehrfach
      for (let i = 0; i < (o.times ?? 1); i++) v.sample(buf, { delay: i * 0.6, vol: 0.85 });
      return;
    }
    const f = 760;
    for (let i = 0; i < (o.times ?? 1); i++) {
      const t = i * 0.34;
      v.noise({ dur: 0.02, vol: 0.25, freq: 5000, type: 'highpass', delay: t, wet: 0.3 });
      [[1, 0.32, 1.6], [2.76, 0.16, 1.0], [5.4, 0.08, 0.55], [8.93, 0.04, 0.3]].forEach(([k, vol, d]) => v.tone({ f0: f * k, dur: d, vol, delay: t, wet: 0.4 }));
    }
  },

  // ----------------------------------------------------------- Finisher-Extras
  clap(v) {
    const f = 1250 * rnd(0.15);
    for (const d of [0, 0.009, 0.019]) v.noise({ dur: 0.012, vol: 0.45, freq: f, type: 'bandpass', q: 1.4, delay: d, wet: 0.25 });
    v.noise({ dur: 0.09, vol: 0.3, freq: f * 0.9, type: 'bandpass', q: 1.1, delay: 0.026, wet: 0.35 });
  },
  rope(v) {
    v.tone({ type: 'sawtooth', f0: 72, f1: 60, dur: 0.6, vol: 0.28, attack: 0.005, vibrato: 0.05, lp: 500, wet: 0.3 });
    v.noise({ dur: 0.18, vol: 0.18, freq: 320, type: 'bandpass', q: 4, wet: 0.2 });
  },
  /** Publikum jubelt auf (o.amount 0..1) */
  cheer(v, o = {}) {
    const a = Math.min(1, o.amount ?? 0.5);
    if (v.cheerSample(a)) return;   // echte Aufnahme, sonst Synth unten
    v.noise({ dur: 0.6 + a * 1.4, vol: 0.12 + a * 0.22, freq: 900, type: 'bandpass', q: 0.5, attack: 0.12, wet: 0.6, bus: 'crowd' });
    v.noise({ dur: 0.5 + a, vol: 0.06 + a * 0.1, freq: 2200, type: 'bandpass', q: 0.8, attack: 0.08, wet: 0.6, bus: 'crowd' });
    for (let i = 0; i < Math.round(a * 7); i++) {
      const f = 330 + Math.random() * 380;
      v.tone({ type: 'sawtooth', f0: f, f1: f * rnd(0.25), dur: 0.25 + Math.random() * 0.35, vol: 0.018, attack: 0.06,
        delay: Math.random() * 0.35, wet: 0.7, lp: 1400, vibrato: 0.03, pan: Math.random() * 1.6 - 0.8, bus: 'crowd' });
    }
  },

  // ----------------------------------------------------------- Bewegung
  /** Schritt auf der Ringplane (o.weight: schwere Figuren klingen tiefer) */
  step(v, o = {}) {
    const w = o.weight ?? 1;
    v.noise({ dur: 0.05, vol: 0.12 * w, freq: 380 / w, type: 'lowpass', wet: 0.08 });
    v.noise({ dur: 0.02, vol: 0.04, freq: 2600, type: 'bandpass', q: 2, delay: 0.005 });   // Sohle
  },

  // ----------------------------------------------------------- Menü
  click(v) {
    v.tone({ type: 'square', f0: 1200, f1: 900, dur: 0.03, vol: 0.06, lp: 4000 });
    v.noise({ dur: 0.01, vol: 0.08, freq: 5000, type: 'highpass' });
  },
  confirm(v) {
    v.tone({ type: 'square', f0: 660, dur: 0.07, vol: 0.07, lp: 3500, wet: 0.2 });
    v.tone({ type: 'square', f0: 990, dur: 0.14, vol: 0.07, delay: 0.07, lp: 3500, wet: 0.25 });
    v.noise({ dur: 0.15, vol: 0.06, freq: 1200, type: 'bandpass', q: 1, sweepTo: 4000, delay: 0.05, wet: 0.2 });
  },

  // ----------------------------------------------------------- Ergebnis
  win(v) {
    [523, 659, 784, 1047].forEach((f, i) => {
      const last = i === 3;
      for (const det of [0.996, 1.004]) v.tone({ type: 'sawtooth', f0: f * det, dur: last ? 0.8 : 0.13, vol: 0.06, delay: i * 0.15, attack: 0.02, lp: 2600, vibrato: last ? 0.01 : 0, wet: 0.35 });
    });
    for (const f of [523, 659, 784]) v.tone({ type: 'triangle', f0: f, dur: 0.8, vol: 0.05, delay: 0.45, attack: 0.04, wet: 0.4 });
  },
  lose(v) {
    [311, 294, 277, 262].forEach((f, i) => {
      const last = i === 3;
      v.tone({ type: 'sawtooth', f0: f, f1: last ? f * 0.94 : f, dur: last ? 0.9 : 0.28, vol: 0.09, delay: i * 0.36, attack: 0.03, lp: 900, vibrato: last ? 0.02 : 0, wet: 0.3 });
    });
  },
};

/** Sounds, deren Tonhöhe nicht zufällig schwanken soll (Melodien, Glocke) */
export const FIXED_PITCH = new Set(['royal', 'win', 'lose', 'confirm', 'bell', 'count', 'alarm', 'laugh', 'crash']);
