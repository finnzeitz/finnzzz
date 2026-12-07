import { SOUNDS } from '../audio/sounds.js';
import { POSE_TEST } from '../debug/PoseTest.js';

/**
 * Test-Panel (nur mit ?debug in der Adresse): alle Sounds, Musik, Lautstärken, Publikum.
 * Ein-/ausklappen über den Knopf oben links.
 */
export class DebugPanel {
  constructor(game) {
    this.game = game;
    const el = (this.el = document.createElement('div'));
    el.id = 'debug-panel';
    el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:9999;max-width:min(92vw,340px);max-height:88vh;overflow:auto;' +
      'background:rgba(10,6,6,.88);color:#e8d8b0;font:11px/1.3 monospace;border:1px solid #6e5222;border-radius:6px;padding:6px;';
    const btn = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'margin:2px;padding:4px 6px;font:11px monospace;background:#2a1616;color:#f0e0b8;border:1px solid #5a1414;border-radius:4px';
      b.addEventListener('pointerup', (e) => { e.stopPropagation(); game.audio.unlock(); fn(); });
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      return b;
    };
    const head = (t) => { const h = document.createElement('div'); h.textContent = t; h.style.cssText = 'margin:6px 0 2px;color:#d8a838'; return h; };
    const slider = (label, val, fn) => {
      const w = document.createElement('label');
      w.style.cssText = 'display:flex;align-items:center;gap:6px;margin:2px 0';
      const s = document.createElement('input');
      s.type = 'range'; s.min = 0; s.max = 1; s.step = 0.01; s.value = val;
      const out = document.createElement('span'); out.textContent = (+val).toFixed(2);
      s.addEventListener('input', () => { game.audio.unlock(); out.textContent = (+s.value).toFixed(2); fn(+s.value); });
      s.addEventListener('pointerdown', (e) => e.stopPropagation());
      w.append(label, s, out);
      return w;
    };

    const body = document.createElement('div');
    const toggle = btn('DEBUG ▾', () => { body.style.display = body.style.display === 'none' ? '' : 'none'; });
    el.append(toggle, body);

    body.append(head('Sounds'));
    const extra = { hitHead: [{}, { heavy: true }, { heavy: true, combo: 4 }], hitBody: [{}, { heavy: true, combo: 4 }],
      bell: [{ times: 1 }, { times: 3 }], count: [{ n: 1 }, { n: 5 }], cheer: [{ amount: 0.3 }, { amount: 1 }], step: [{ weight: 1 }, { weight: 1.3 }] };
    for (const name of Object.keys(SOUNDS)) {
      for (const o of extra[name] ?? [{}]) {
        const tag = Object.entries(o).map(([k, v]) => `${k}=${v}`).join(',');
        body.append(btn(tag ? `${name}(${tag})` : name, () => game.audio.play(name, o)));
      }
    }

    body.append(head('Musik'));
    body.append(btn('Menü', () => game.audio.playMusic('menu')), btn('Kampf', () => game.audio.playMusic('fight')), btn('Aus', () => game.audio.playMusic(null)));
    body.append(slider('Intensität', 0, (v) => game.audio.setMusicIntensity(v)));

    body.append(head('Publikum (Bild + Ton)'));
    body.append(slider('Aufregung', 0.15, (v) => { game.gameAudio.crowdOverride = v; }));
    body.append(btn('Jubel-Spitze', () => game.arena.excite(1)), btn('Zurück zum Spiel', () => { game.gameAudio.crowdOverride = null; }));

    body.append(head('Lautstärke'));
    for (const k of ['master', 'sfx', 'music', 'crowd']) body.append(slider(k, game.audio.vol[k], (v) => game.audio.setVolume(k, v)));
    body.append(btn('Stumm an/aus (M)', () => game.audio.toggleMute()));

    body.append(head('Posen-Test (Umhang/Kleidung prüfen)'));
    for (const c of ['koenig', 'sepp', 'held', 'wut', 'sweet', 'wuerschtel']) body.append(btn(c, () => { game.menus.hide(); game.poseTest(c); }));
    body.append(btn('Pause', () => { if (game.poseTester) game.poseTester.paused = !game.poseTester.paused; }),
      btn('Kamera stopp', () => { POSE_TEST.orbitSpeed = POSE_TEST.orbitSpeed ? 0 : 0.45; }),
      btn('Beenden', () => game.poseTester?.stop()));

    this.info = document.createElement('div');
    this.info.style.marginTop = '4px';
    body.append(this.info);
    this.extra = body;      // weitere Debug-Bereiche hängen sich hier an
    document.body.append(el);
    setInterval(() => {
      const a = game.audio;
      this.info.textContent = `Stimmen: ${a.activeVoices}/${a.vol.maxVoices}  Publikum: ${game.arena.crowdExcitement.toFixed(2)}  ${a.muted ? 'STUMM' : ''}`;
    }, 250);
  }
}
