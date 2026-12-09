import { ROUNDS } from '../game/Match.js';

/**
 * Verbindet Spielzustand und Audio: Musikwechsel, Intensität je Runde, Ducking,
 * Publikums-Grundstimmung und das Anzählen beim K.o. Läuft einmal pro Frame.
 */
export const GAME_AUDIO = {
  crowdBase: { menu: 0.08, intro: 0.2, fight: 0.15, break: 0.25, finisher: 0.95, ko: 1.0, over: 0.6 },
  intensity: [0.15, 0.5, 1.0],     // Kampfmusik pro Runde (letzte Runde = 1)
  duck: { normal: 1, finisher: 0.35, paused: 0.3, over: 0.45 },
  countEvery: 0.55,                // Sekunden zwischen den Zahlen beim Anzählen
};

export class GameAudio {
  constructor(game) {
    this.game = game;
    this.crowdOverride = null;     // Debug-Regler: feste Aufregung statt Spielzustand
    this._count = 0;
    this._lastState = null;
  }

  update() {
    const g = this.game, a = g.audio, m = g.match;
    if (!m) return;
    const st = m.state;

    // Musik
    const last = m.round >= ROUNDS;
    // letzte Runde: düstere Spannungsmusik (spannung.mp3), sonst Kampfmusik; fehlt die Datei, bleibt die Kampfmusik
    a.playMusic(st === 'menu' ? 'menu' : last && st !== 'over' ? 'tension' : 'fight');
    if (st !== 'menu') {
      a.setMusicIntensity(last ? 1 : GAME_AUDIO.intensity[Math.min(m.round, ROUNDS) - 1] ?? 0.5);
    }
    const d = g.paused ? GAME_AUDIO.duck.paused : st === 'finisher' || st === 'ko' ? GAME_AUDIO.duck.finisher : st === 'over' ? GAME_AUDIO.duck.over : GAME_AUDIO.duck.normal;
    if (d !== this._duck) { this._duck = d; a.duckMusic(d); }

    // Publikum: Grundstimmung je Zustand, Spitzen kommen über arena.excite()
    const base = this.crowdOverride ?? GAME_AUDIO.crowdBase[st] ?? 0.15;
    if (base !== this._base) { this._base = base; g.arena.setCrowdExcitement(base); }
    a.setCrowdExcitement(g.arena.crowdExcitement);

    // Anzählen, während der Besiegte am Boden liegt
    if (st !== this._lastState) { this._lastState = st; this._count = 0; }
    if (st === 'ko' && !g.paused) {
      const n = Math.floor((m.stateT - 1.2) / GAME_AUDIO.countEvery) + 1;
      if (n > this._count && n <= 10) { this._count = n; a.play('count', { n }); }
    }
  }
}
