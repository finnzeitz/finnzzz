import * as THREE from 'three';
import { canvas, toTexture, css, shade, rnd } from '../scene/textures.js';

/**
 * Detaillierte Charakter-Texturen (Pixel-Art im Stil der Charakter-Sheets):
 * Gesichter 24×24 mit Ausdrücken, Stoffe 32×32 mit Falten, Borten, Nähten.
 */

// ------------------------------------------------------------------ Helfer
const mix = (a, b, t) => { const c = new THREE.Color(a).lerp(new THREE.Color(b), t); return `#${c.getHexString()}`; };

/** Stoffrauschen: viele kleine hellere/dunklere Pixel */
function noise(g, w, h, base, amount = 0.08, count = 0.35) {
  for (let i = 0; i < w * h * count; i++) {
    const f = 1 + (rnd() - 0.5) * 2 * amount;
    g.fillStyle = shade(base, f);
    g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
  }
}

/** Vertikale Falten (Samt, Umhang) */
function folds(g, w, h, base, n = 5) {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * w);
    g.fillStyle = shade(base, 0.7);
    g.fillRect(x, 0, 1, h);
    g.fillStyle = shade(base, 1.25);
    g.fillRect((x + 1) % w, 0, 1, h);
  }
}

function goldBand(g, x, y, w, h, gold, horizontal = true) {
  g.fillStyle = css(gold); g.fillRect(x, y, w, h);
  g.fillStyle = shade(gold, 1.3);
  if (horizontal) g.fillRect(x, y, w, 1); else g.fillRect(x, y, 1, h);
  g.fillStyle = shade(gold, 0.55);
  if (horizontal) { g.fillRect(x, y + h - 1, w, 1); for (let i = x + 1; i < x + w; i += 3) g.fillRect(i, y + Math.floor(h / 2), 1, 1); }
  else { g.fillRect(x + w - 1, y, 1, h); for (let i = y + 1; i < y + h; i += 3) g.fillRect(x + Math.floor(w / 2), i, 1, 1); }
}

// ------------------------------------------------------------------ Gesicht

/**
 * 24×24-Gesicht. expr: normal | smirk | angry | hurt | surprised | grin
 * def.eyes: normal | sleepy, def.beard: none | stubble | full | mustache
 */
export function drawFace(g, ox, oy, def, expr = 'normal') {
  const c0 = def.colors;
  const P = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); };
  const skin = css(c0.skin);
  const lit = shade(c0.skin, 1.1), mid = shade(c0.skin, 0.88), dark = shade(c0.skin, 0.7), deep = shade(c0.skin, 0.45);
  const hair = css(c0.hair), hairHi = shade(c0.hair, 1.6), hairLo = shade(c0.hair, 0.6);
  const W = '#f4efe6', iris = css(c0.eyes ?? 0x3a2a1a), pupil = '#0a0808', mouthIn = '#3a0c0a', lip = shade(c0.skin, 0.62);
  const fat = (def.build?.belly ?? 0) > 0.5;

  // Grundton mit Licht von links
  P(skin, 0, 0, 24, 24);
  P(lit, 2, 3, 8, 10);
  P(mid, 19, 0, 5, 24);
  P(dark, 22, 0, 2, 24);
  P(mid, 0, 20, 24, 4);
  if (fat) { P(mid, 1, 15, 4, 6); P(mid, 19, 15, 4, 6); P(dark, 3, 21, 18, 1); P(dark, 2, 19, 2, 2); P(dark, 20, 19, 2, 2); }
  else { P(dark, 3, 21, 1, 2); P(dark, 20, 21, 1, 2); }

  // Haaransatz vorne
  const st = def.hairStyle;
  if (st === 'shaved') { g.globalAlpha = 0.35; P(hair, 0, 0, 24, 4); g.globalAlpha = 1; }
  else if (st === 'bob') { P(hair, 0, 0, 24, 6); P(hairHi, 3, 1, 6, 1); P(hairLo, 0, 5, 24, 1); P(hair, 0, 6, 2, 14); P(hair, 22, 6, 2, 14); }
  else if (st === 'parted') { P(hair, 0, 0, 24, 4); P(hair, 0, 4, 10, 2); P(hairHi, 2, 1, 5, 1); P(hairLo, 10, 3, 1, 2); P(hair, 0, 6, 2, 9); P(hair, 22, 4, 2, 11); P(hairLo, 0, 13, 2, 2); P(hairLo, 22, 13, 2, 2); }
  else if (st !== 'bald') { P(hair, 0, 0, 24, 4); P(hairHi, 3, 1, 6, 1); }

  const e = expr === 'normal' ? (def.eyes ?? 'normal') : expr;
  const sleepy = def.eyes === 'sleepy';

  // Augenbrauen
  const brow = (x, yL, yR, flip) => {
    for (let i = 0; i < 5; i++) {
      const y = Math.round(yL + ((yR - yL) * i) / 4);
      P(hair, flip ? x + 4 - i : x + i, y, 1, 2);
    }
  };
  if (e === 'angry') { brow(4, 6, 9, false); brow(14, 6, 9, true); P(dark, 11, 9, 2, 2); }
  else if (e === 'surprised') { brow(4, 5, 5, false); brow(14, 5, 5, true); }
  else if (e === 'hurt') { brow(4, 8, 6, false); brow(14, 8, 6, true); }
  else if (e === 'smirk') { brow(4, 7, 7, false); brow(14, 6, 8, true); }
  else { brow(4, 7, 7, false); brow(14, 7, 7, true); }

  // Augen
  const eye = (x, side) => {
    switch (e) {
      case 'surprised':
        P(W, x, 8, 5, 5); P(dark, x, 8, 5, 1); P(iris, x + 2, 9, 2, 2); P(pupil, x + 2, 10, 1, 1);
        break;
      case 'hurt':
        P(deep, x, 11, 5, 1); P(deep, x + (side < 0 ? 0 : 4), 10, 1, 1); P(dark, x, 12, 5, 1);
        break;
      case 'sleep':
        P(dark, x, 10, 5, 1); P(deep, x, 11, 5, 1); P(deep, x + 1, 12, 3, 1);
        break;
      case 'angry':
        P(W, x, 11, 5, 2); P(deep, x, 10, 5, 1); P(iris, x + (side < 0 ? 3 : 0), 11, 2, 2); P(pupil, x + (side < 0 ? 3 : 1), 11, 1, 1);
        break;
      default: {
        if (sleepy || e === 'sleepy') {
          P(dark, x, 9, 5, 2); P(deep, x, 11, 5, 1); P(W, x, 12, 5, 1); P(iris, x + 2, 12, 2, 1); P(pupil, x + 2, 12, 1, 1);
          P(dark, x, 13, 5, 1); // Tränensäcke
        } else {
          P(W, x, 10, 5, 3); P(deep, x, 9, 5, 1); P(iris, x + (side < 0 ? 2 : 1), 10, 2, 3); P(pupil, x + (side < 0 ? 2 : 2), 11, 1, 1);
          if (e === 'smirk') P(dark, x, 10, 5, 1);
        }
      }
    }
  };
  eye(4, -1);
  eye(15, 1);

  // Nase
  P(lit, 11, 11, 1, 4); P(mid, 12, 11, 1, 4); P(dark, 13, 12, 1, 4);
  P(dark, 10, 15, 4, 1); P(deep, 10, 16, 1, 1); P(deep, 13, 16, 1, 1);
  if (fat) { P(mid, 9, 14, 6, 2); P(dark, 9, 16, 6, 1); }

  // Mund
  const my = def.beard === 'mustache' ? 19 : 18;
  if (e === 'hurt') { P(mouthIn, 8, my, 8, 3); P(W, 9, my, 6, 1); P(lip, 8, my + 3, 8, 1); }
  else if (e === 'surprised') { P(mouthIn, 10, my, 4, 3); P(lip, 10, my + 3, 4, 1); }
  else if (e === 'sleep') { P(mouthIn, 11, my, 2, 2); }
  else if (e === 'angry') { P(mouthIn, 7, my, 10, 3); P(W, 8, my, 8, 1); P(W, 8, my + 2, 8, 1); P(lip, 7, my + 3, 10, 1); }
  else if (e === 'grin') { P(mouthIn, 7, my, 10, 2); P(W, 8, my, 8, 1); P(deep, 6, my - 1, 1, 1); P(deep, 17, my - 1, 1, 1); }
  else if (e === 'smirk') { P(lip, 8, my, 6, 1); P(deep, 14, my - 1, 2, 1); P(deep, 16, my - 2, 1, 1); P(dark, 15, my + 1, 2, 1); }
  else { P(lip, 9, my, 6, 1); P(dark, 9, my + 1, 6, 1); }

  // Bart
  if (def.beard === 'stubble') { g.globalAlpha = 0.3; P(hair, 2, 16, 20, 8); g.globalAlpha = 1; }
  else if (def.beard === 'full') { P(hair, 1, 16, 22, 8); P(mouthIn, 9, my, 6, 1); P(hairHi, 4, 18, 3, 1); }
  else if (def.beard === 'mustache') {
    // dicker, hängender Schnauzer
    P(hair, 6, 16, 12, 3); P(hair, 5, 18, 2, 3); P(hair, 17, 18, 2, 3); P(hair, 4, 20, 2, 2); P(hair, 18, 20, 2, 2);
    P(hairHi, 7, 16, 4, 1); P(hairLo, 6, 18, 12, 1);
  }
  if (def.scar) { P('#c87a6a', 17, 5, 1, 7); P('#e8a090', 16, 6, 1, 1); }
}

export function faceTexture(def, expr = 'normal') {
  const [c, g] = canvas(24, 24);
  drawFace(g, 0, 0, def, expr);
  return toTexture(c);
}

// ------------------------------------------------------------------ Kleidung

/** Samtgewand vorne/hinten mit Goldborte und Knöpfen */
export function robeTexture(color, gold, back = false) {
  const [c, g] = canvas(32, 32);
  g.fillStyle = css(color); g.fillRect(0, 0, 32, 32);
  folds(g, 32, 32, color, 6);
  noise(g, 32, 32, color, 0.15, 0.4);
  if (!back) {
    goldBand(g, 14, 0, 4, 32, gold, false);
    for (let y = 3; y < 32; y += 6) {
      g.fillStyle = shade(gold, 1.2); g.fillRect(14, y, 4, 3);
      g.fillStyle = '#b01020'; g.fillRect(15, y + 1, 2, 1);
    }
    goldBand(g, 3, 4, 7, 2, gold); goldBand(g, 22, 4, 7, 2, gold);    // Brust-Verzierung
  }
  return toTexture(c);
}

/** Rock des Gewands: Samt mit breiter Goldborte unten */
export function skirtTexture(color, gold) {
  const [c, g] = canvas(32, 16);
  g.fillStyle = css(color); g.fillRect(0, 0, 32, 16);
  folds(g, 32, 16, color, 8);
  noise(g, 32, 16, color, 0.15, 0.4);
  goldBand(g, 0, 11, 32, 5, gold);
  g.fillStyle = '#b01020'; for (let x = 3; x < 32; x += 8) g.fillRect(x, 13, 2, 1);
  goldBand(g, 15, 0, 3, 11, gold, false);     // Mittelborte vorne (u = 0.5)
  goldBand(g, 0, 0, 2, 11, gold, false);
  return toTexture(c);
}

/** Hermelin: weißes Fell mit schwarzen Schwanzspitzen */
export function ermineTexture() {
  const [c, g] = canvas(32, 32);
  g.fillStyle = '#e8e0d0'; g.fillRect(0, 0, 32, 32);
  noise(g, 32, 32, 0xe8e0d0, 0.12, 0.6);
  g.fillStyle = '#c8bca8'; for (let y = 0; y < 32; y += 4) g.fillRect(0, y + 3, 32, 1);
  g.fillStyle = '#141010';
  for (let y = 2; y < 32; y += 8) for (let x = (y % 16) / 2; x < 32; x += 8) { g.fillRect(x, y, 1, 3); g.fillRect(x - 1, y + 1, 3, 1); }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Samt (Umhang, Ärmel) */
export function velvetTexture(color, n = 6) {
  const [c, g] = canvas(32, 32);
  g.fillStyle = css(color); g.fillRect(0, 0, 32, 32);
  folds(g, 32, 32, color, n);
  noise(g, 32, 32, color, 0.15, 0.4);
  return toTexture(c);
}

/** Hemd vorne: Knopfleiste, Kragen, Falten */
export function shirtTexture(color, back = false) {
  const [c, g] = canvas(32, 32);
  g.fillStyle = css(color); g.fillRect(0, 0, 32, 32);
  noise(g, 32, 32, color, 0.07, 0.5);
  g.fillStyle = shade(color, 0.8); g.fillRect(6, 8, 1, 20); g.fillRect(25, 10, 1, 18); g.fillRect(9, 26, 6, 1);
  if (!back) {
    g.fillStyle = shade(color, 0.75); g.fillRect(15, 0, 1, 32); g.fillRect(17, 0, 1, 32);
    g.fillStyle = shade(color, 1.12); g.fillRect(16, 0, 1, 32);
    g.fillStyle = '#eae4d8'; for (let y = 4; y < 32; y += 5) g.fillRect(16, y, 1, 1);
    g.fillStyle = shade(color, 0.6); g.fillRect(12, 0, 8, 1);
  } else {
    g.fillStyle = shade(color, 0.8); g.fillRect(4, 4, 24, 1);
  }
  return toTexture(c);
}

/** Lederweste: Nähte, Taschen, Knöpfe */
export function vestTexture(color, back = false) {
  const [c, g] = canvas(32, 32);
  g.fillStyle = css(color); g.fillRect(0, 0, 32, 32);
  noise(g, 32, 32, color, 0.12, 0.5);
  g.fillStyle = shade(color, 1.3); for (let y = 2; y < 30; y += 3) { g.fillRect(2, y, 1, 1); g.fillRect(29, y, 1, 1); }
  g.fillStyle = shade(color, 0.65); g.fillRect(0, 0, 1, 32); g.fillRect(31, 0, 1, 32);
  if (!back) {
    g.fillStyle = shade(color, 0.6); g.fillRect(6, 18, 9, 1); g.fillRect(18, 18, 9, 1); // Taschen
    g.fillStyle = shade(color, 1.25); g.fillRect(6, 17, 9, 1); g.fillRect(18, 17, 9, 1);
  } else {
    g.fillStyle = shade(color, 0.7); g.fillRect(15, 0, 2, 32); g.fillRect(4, 22, 24, 1);
  }
  return toTexture(c);
}

/** Hose: Stoff, Bügelfalte, Naht */
export function pantsTexture(color) {
  const [c, g] = canvas(16, 32);
  g.fillStyle = css(color); g.fillRect(0, 0, 16, 32);
  noise(g, 16, 32, color, 0.08, 0.5);
  g.fillStyle = shade(color, 0.78); g.fillRect(8, 0, 1, 32); g.fillRect(0, 0, 1, 32);
  g.fillStyle = shade(color, 1.12); g.fillRect(7, 0, 1, 32);
  g.fillStyle = shade(color, 0.85); g.fillRect(3, 20, 6, 1); g.fillRect(5, 24, 5, 1); // Knie-Falten
  return toTexture(c);
}

/** Ärmel mit Manschette und Falten */
export function sleeveTexture(color, cuff = null) {
  const [c, g] = canvas(16, 32);
  g.fillStyle = css(color); g.fillRect(0, 0, 16, 32);
  noise(g, 16, 32, color, 0.08, 0.5);
  g.fillStyle = shade(color, 0.75); g.fillRect(0, 0, 1, 32); g.fillRect(6, 8, 4, 1); g.fillRect(4, 16, 6, 1);
  if (cuff != null) {
    g.fillStyle = css(cuff); g.fillRect(0, 26, 16, 6);
    g.fillStyle = shade(cuff, 0.7); g.fillRect(0, 26, 16, 1);
    g.fillStyle = '#eae4d8'; g.fillRect(12, 29, 1, 1);
  }
  return toTexture(c);
}

/** Muskulöser Oberkörper (Boxer) vorne/hinten mit optionalem Tattoo */
export function muscleTexture(skin, ink, tattoo, back = false) {
  const [c, g] = canvas(32, 32);
  const P = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const base = css(skin), hi = shade(skin, 1.14), lo = shade(skin, 0.78), deep = shade(skin, 0.62);
  P(base, 0, 0, 32, 32);
  noise(g, 32, 32, skin, 0.04, 0.3);
  if (!back) {
    P(hi, 4, 3, 10, 7); P(hi, 18, 3, 10, 7);            // Brust
    P(lo, 4, 10, 10, 2); P(lo, 18, 10, 10, 2);
    P(deep, 15, 2, 2, 28);                               // Mittellinie
    for (let y = 14; y < 30; y += 5) { P(hi, 10, y, 4, 3); P(hi, 18, y, 4, 3); P(lo, 10, y + 3, 4, 1); P(lo, 18, y + 3, 4, 1); }
    P(lo, 7, 13, 2, 17); P(lo, 23, 13, 2, 17);           // Seitliche Bauchlinie
    P(deep, 8, 6, 2, 2); P(deep, 22, 6, 2, 2);           // Brustwarzen
    if (tattoo) {
      const t = css(ink);
      P(t, 4, 4, 2, 5); P(t, 6, 3, 4, 1); P(t, 10, 4, 1, 3); P(t, 6, 6, 3, 1); P(t, 5, 9, 5, 1);
      P(t, 24, 2, 4, 1); P(t, 26, 3, 1, 6); P(t, 24, 5, 5, 1);
    }
  } else {
    P(hi, 3, 2, 11, 10); P(hi, 18, 2, 11, 10);
    P(deep, 15, 0, 2, 32); P(lo, 4, 14, 8, 1); P(lo, 20, 14, 8, 1);
    if (tattoo) {
      const t = css(ink);
      P(t, 8, 4, 16, 2); P(t, 10, 2, 2, 2); P(t, 15, 1, 2, 3); P(t, 20, 2, 2, 2);
      P(t, 4, 8, 8, 2); P(t, 20, 8, 8, 2); P(t, 3, 10, 3, 4); P(t, 26, 10, 3, 4); P(t, 14, 7, 4, 12);
    }
  }
  return toTexture(c);
}

export function armSkinTexture(skin, ink, tattoo) {
  const [c, g] = canvas(16, 32);
  g.fillStyle = css(skin); g.fillRect(0, 0, 16, 32);
  noise(g, 16, 32, skin, 0.04, 0.3);
  g.fillStyle = shade(skin, 0.8); g.fillRect(0, 0, 2, 32);
  g.fillStyle = shade(skin, 1.12); g.fillRect(6, 4, 4, 14);
  if (tattoo) {
    g.fillStyle = css(ink);
    for (let y = 2; y < 30; y += 6) { g.fillRect(2, y, 8, 1); g.fillRect(9, y + 1, 3, 2); g.fillRect(4, y + 3, 4, 1); }
    g.fillRect(6, 12, 6, 4);
  }
  return toTexture(c);
}

/** Boxhandschuh: Glanzlicht, Naht */
export function gloveTexture(color) {
  const [c, g] = canvas(16, 16);
  g.fillStyle = css(color); g.fillRect(0, 0, 16, 16);
  g.fillStyle = shade(color, 1.35); g.fillRect(3, 2, 5, 3); g.fillRect(4, 5, 2, 2);
  g.fillStyle = shade(color, 0.7); g.fillRect(0, 12, 16, 4); g.fillRect(12, 0, 4, 12);
  g.fillStyle = shade(color, 0.55); for (let x = 1; x < 16; x += 3) g.fillRect(x, 11, 1, 1);
  return toTexture(c);
}

/** Bloße Faust: Fingerknöchel */
export function fistTexture(skin) {
  const [c, g] = canvas(16, 16);
  g.fillStyle = css(skin); g.fillRect(0, 0, 16, 16);
  g.fillStyle = shade(skin, 0.72); for (let x = 3; x < 16; x += 4) g.fillRect(x, 0, 1, 10);
  g.fillStyle = shade(skin, 1.15); for (let x = 0; x < 16; x += 4) g.fillRect(x + 1, 2, 2, 2);
  g.fillStyle = shade(skin, 0.8); g.fillRect(0, 11, 16, 5);
  return toTexture(c);
}

/** Leder/Stiefel */
export function bootTexture(color, trim = null) {
  const [c, g] = canvas(16, 16);
  g.fillStyle = css(color); g.fillRect(0, 0, 16, 16);
  noise(g, 16, 16, color, 0.15, 0.5);
  g.fillStyle = shade(color, 1.6); g.fillRect(3, 3, 3, 1);
  if (trim != null) { g.fillStyle = css(trim); g.fillRect(0, 1, 16, 2); g.fillStyle = shade(trim, 0.6); g.fillRect(0, 3, 16, 1); }
  return toTexture(c);
}

/** Boxershorts mit Seitenstreifen, Bund */
export function shortsTexture(base, trim) {
  const [c, g] = canvas(32, 16);
  g.fillStyle = css(base); g.fillRect(0, 0, 32, 16);
  noise(g, 32, 16, base, 0.1, 0.4);
  g.fillStyle = css(trim); g.fillRect(0, 0, 32, 3); g.fillRect(0, 0, 3, 16); g.fillRect(29, 0, 3, 16);
  g.fillStyle = shade(base, 1.3); g.fillRect(6, 5, 6, 1); g.fillRect(20, 5, 6, 1);
  return toTexture(c);
}

/** Gold (Krone, Schnallen) mit Gravur */
export function goldTexture(gold) {
  const [c, g] = canvas(16, 16);
  g.fillStyle = css(gold); g.fillRect(0, 0, 16, 16);
  g.fillStyle = shade(gold, 1.35); g.fillRect(0, 0, 16, 2); g.fillRect(2, 5, 3, 1);
  g.fillStyle = shade(gold, 0.6); g.fillRect(0, 14, 16, 2); for (let x = 1; x < 16; x += 4) g.fillRect(x, 8, 2, 2);
  return toTexture(c);
}

export { mix };
