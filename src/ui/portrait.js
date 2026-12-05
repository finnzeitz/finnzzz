import { css, shade } from '../scene/textures.js';
import { drawFace } from '../fighters/charTextures.js';
import { ART_SPECS } from '../fighters/art/specs.js';
import { artReady, artPortraitURL } from '../fighters/art/sheet.js';
import { glbPortraitURL } from './portraitRender.js';

const cache = new Map();

/** Pixel-Porträt (32×32) eines Boxers für HUD und Menüs, als Data-URL */
export function portraitURL(def, expr = 'normal') {
  // 3D-Modelle: beim Start gerendertes Kopfbild (siehe portraitRender.js)
  const glb = glbPortraitURL(def.id);
  if (glb) return glb;
  // Charaktere aus dem Artwork: Ausschnitt aus den Mimik-Kacheln
  if (ART_SPECS[def.id] && artReady()) return artPortraitURL(ART_SPECS[def.id], expr);
  const key = `${def.id}:${expr}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const col = def.colors;
  const o = def.outfit ?? {};
  const P = (color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const hair = css(col.hair);
  const gold = css(o.trimColor ?? 0xd8a838);

  P('#1e1414', 0, 0, 32, 32);
  P('#2a1c1c', 0, 0, 32, 16);
  // Schultern / Kleidung
  const topCol = o.top === 'robe' || o.top === 'shirt' ? css(o.topColor) : shade(col.skin, 0.85);
  P(topCol, 0, 28, 32, 4);
  if (o.vest != null) { P(css(o.vest), 0, 28, 9, 4); P(css(o.vest), 23, 28, 9, 4); }
  if (o.cape) { P('#e8e0d0', 0, 27, 32, 2); for (let x = 2; x < 32; x += 5) P('#141010', x, 27, 1, 2); }
  if (o.top === 'shirt') { P(shade(o.topColor, 1.2), 12, 27, 3, 2); P(shade(o.topColor, 1.2), 17, 27, 3, 2); }
  // Haare hinter dem Kopf
  if (def.hairStyle === 'bob' || def.hairStyle === 'long') P(hair, 2, 6, 28, 20);
  // Hals, Ohren, Gesicht
  P(shade(col.skin, 0.75), 11, 26, 10, 2);
  if (def.hairStyle !== 'bob') { P(css(col.skin), 2, 13, 2, 5); P(css(col.skin), 28, 13, 2, 5); }
  drawFace(g, 4, 4, def, expr);
  // Haare oben
  if (['short', 'parted', 'flat', 'curly', 'bob', 'long'].includes(def.hairStyle)) { P(hair, 4, 2, 24, 3); P(shade(col.hair, 1.6), 8, 2, 6, 1); }
  if (def.hairStyle === 'parted') { P(hair, 6, 0, 14, 2); P(hair, 3, 4, 2, 10); P(hair, 27, 4, 2, 10); }
  if (def.hairStyle === 'mohawk') P(hair, 14, 0, 4, 5);
  if (def.hairStyle === 'bob') { P(hair, 3, 2, 26, 4); }
  // Krone
  if (o.hat === 'crown') {
    P('#7a0a14', 7, 0, 18, 4);
    P(gold, 5, 3, 22, 4); P(shade(o.trimColor ?? 0xd8a838, 1.3), 5, 3, 22, 1); P(shade(o.trimColor ?? 0xd8a838, 0.6), 5, 6, 22, 1);
    for (const x of [5, 10, 15, 20, 25]) { P(gold, x, 0, 2, 3); }
    P('#d01828', 15, 4, 2, 2); P('#2050d0', 9, 4, 2, 2); P('#2050d0', 21, 4, 2, 2);
  }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
