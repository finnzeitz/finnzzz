import { portraitURL } from './portrait.js';

/** Lebensbalken, Ausdauer, Rundenanzeige, Timer und Einblendungen ("RUNDE 1", "K.O.!") */
export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="hud-top">
        <img class="hud-portrait" data-p1-img alt="">
        <div class="hud-side left">
          <div class="hud-name" data-p1-name></div>
          <div class="bar"><div class="lag" data-p1-lag></div><div class="fill" data-p1-hp></div></div>
          <div class="bar small"><div class="fill" data-p1-st></div></div>
        </div>
        <div class="hud-center">
          <div class="hud-timer" data-timer>60</div>
          <div class="hud-round" data-round>R1</div>
        </div>
        <div class="hud-side right">
          <div class="hud-name" data-p2-name></div>
          <div class="bar"><div class="lag" data-p2-lag></div><div class="fill" data-p2-hp></div></div>
          <div class="bar small"><div class="fill" data-p2-st></div></div>
        </div>
        <img class="hud-portrait" data-p2-img alt="">
      </div>
      <button class="pause-btn" data-pause>II</button>
      <div class="hud-banner" data-banner></div>`;
    const q = (s) => root.querySelector(`[data-${s}]`);
    this.el = {
      p1: { img: q('p1-img'), name: q('p1-name'), hp: q('p1-hp'), lag: q('p1-lag'), st: q('p1-st') },
      p2: { img: q('p2-img'), name: q('p2-name'), hp: q('p2-hp'), lag: q('p2-lag'), st: q('p2-st') },
      timer: q('timer'), round: q('round'), banner: q('banner'), pause: q('pause'),
    };
    this.lag = { p1: 1, p2: 1 };
    this.bannerT = 0;
    this.last = {};
  }

  setFighters(a, b) {
    this.el.p1.name.textContent = a.name;
    this.el.p2.name.textContent = b.name;
    this.el.p1.img.src = portraitURL(a);
    this.el.p2.img.src = portraitURL(b);
    this.lag = { p1: 1, p2: 1 };
  }

  /** Nur ändern, wenn sich der Wert ändert (spart Layout-Arbeit am Handy) */
  _set(key, el, prop, value) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    el.style[prop] = value;
  }

  update(dt, p1, p2, timeLeft, round) {
    for (const [k, f] of [['p1', p1], ['p2', p2]]) {
      const hp = f.health / f.stats.maxHealth;
      // roter "Nachzieh"-Balken für erlittenen Schaden
      this.lag[k] = hp < this.lag[k] ? Math.max(hp, this.lag[k] - dt * 0.35) : hp;
      this._set(`${k}hp`, this.el[k].hp, 'width', `${(hp * 100).toFixed(1)}%`);
      this._set(`${k}lag`, this.el[k].lag, 'width', `${(this.lag[k] * 100).toFixed(1)}%`);
      this._set(`${k}st`, this.el[k].st, 'width', `${((f.stamina / f.stats.stamina) * 100).toFixed(0)}%`);
    }
    const t = String(Math.ceil(Math.max(0, timeLeft)));
    if (this.last.timer !== t) { this.last.timer = t; this.el.timer.textContent = t; }
    const r = `RUNDE ${round}`;
    if (this.last.round !== r) { this.last.round = r; this.el.round.textContent = r; }

    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.el.banner.classList.remove('show');
    }
  }

  banner(text, sub = '', duration = 1.2) {
    this.el.banner.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    this.el.banner.classList.add('show');
    this.bannerT = duration;
  }

  hideBanner() {
    this.bannerT = 0;
    this.el.banner.classList.remove('show');
  }
}
