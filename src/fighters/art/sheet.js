import * as THREE from 'three';
import sheetUrl from '../../../art/charakter-sheet.png?url';

/**
 * Das Charakter-Sheet (Artwork) als Textur-Quelle.
 *
 * - `loadArt()` muss vor dem Spielstart einmal abgewartet werden (main.js).
 * - Atlas = Sheet + darunter (ab y=1024) bereinigte Kopien der Seitenansichten,
 *   in denen der Arm übermalt ist – sonst hätte der Oberkörper an der Seite
 *   den Arm "aufgemalt", sobald der Arm sich hebt.
 * - Gesichter: Kopie der Kopf-Vorderansicht, für Ausdrücke pixelweise übermalt.
 * - Porträts: Ausschnitte aus den Mimik-Kacheln im Sheet.
 */
export const ATLAS_W = 1536;
export const ATLAS_H = 1536;

let img = null;
let atlasCanvas = null;
let atlasTex = null;
const faceCache = new Map();
const portraitCache = new Map();

export function loadArt() {
  if (img) return Promise.resolve(img);
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => { img = i; resolve(i); };
    i.onerror = reject;
    i.src = sheetUrl;
  });
}

export const artReady = () => !!img;

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  // Pixel-Art: immer nächster Nachbar, keine Mipmaps, keine Kompression (Canvas = RGBA8)
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/** Atlas mit allen Seitenansicht-Korrekturen aller Charaktere (einmalig) */
export function atlasTexture(specs) {
  if (atlasTex) return atlasTex;
  atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = ATLAS_W;
  atlasCanvas.height = ATLAS_H;
  const g = atlasCanvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  for (const spec of Object.values(specs)) {
    const sp = spec.sidePatch;
    if (!sp) continue;
    const [sx, sy, sw, sh] = sp.src;
    const [dx, dy] = sp.dst;
    g.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh);
    // Klon-Stempel: Stoff von woanders über den Arm kopieren
    for (const c of sp.clones) {
      const [fx, fy, fw, fh] = c.from;
      g.drawImage(img, fx, fy, fw, fh, dx + c.to[0] - sx, dy + c.to[1] - sy, fw, fh);
    }
  }
  atlasTex = texture(atlasCanvas);
  return atlasTex;
}

// ---------------------------------------------------------------- Gesichter
function px(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
function line(g, x0, y0, x1, y1, color, t = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) px(g, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, t, t, color);
}
function sample(g, x, y) {
  const d = g.getImageData(x, y, 1, 1).data;
  return `rgb(${d[0]},${d[1]},${d[2]})`;
}

/**
 * Übermalt die Original-Gesichtszüge für einen Ausdruck.
 * Koordinaten in Sheet-Pixeln (f = spec.face), g ist bereits verschoben.
 */
function paintExpression(g, f, expr) {
  const skin = sample(g, f.skinAt[0], f.skinAt[1]);
  const skinDark = sample(g, f.skinDarkAt[0], f.skinDarkAt[1]);
  const ink = '#1a0d0b';
  const white = '#ece6da';
  const mouthIn = '#3c0c0c';
  const [mx, my] = f.mouth;
  const mw = f.mouthW;
  const eyes = f.eyes.map(([x, y], i) => ({ x, y, dir: i === 0 ? 1 : -1 })); // dir: zur Nasenmitte

  const coverEyes = () => { for (const e of eyes) px(g, e.x - f.eyeW / 2 - 1, e.y - 3, f.eyeW + 2, 6, skin); };
  const coverBrows = () => { for (const e of eyes) px(g, e.x - f.eyeW / 2 - 1, e.y + f.browDy - 2, f.eyeW + 3, 4, skin); };
  const coverMouth = () => { if (!f.mustache) px(g, mx - mw / 2, my - 2, mw, 5, skin); };

  switch (expr) {
    case 'angry': {
      // zusammengezogene, tiefe Brauen + zusammengekniffene Augen + gefletschte Zähne
      coverBrows();
      for (const e of eyes) {
        const outer = e.x - e.dir * (f.eyeW / 2 + 1);
        const inner = e.x + e.dir * (f.eyeW / 2);
        line(g, outer, e.y + f.browDy - 1, inner, e.y + f.browDy + 3, ink, 2);
        px(g, e.x - f.eyeW / 2, e.y - 3, f.eyeW, 2, skinDark); // Lid tiefer
      }
      coverMouth();
      const w = Math.round(mw * 0.7);
      px(g, mx - w / 2 - 1, my + f.mouthDy - 2, w + 2, 5, ink);
      px(g, mx - w / 2, my + f.mouthDy - 1, w, 3, white);
      for (let x = 2; x < w; x += 3) px(g, mx - w / 2 + x, my + f.mouthDy - 1, 1, 3, '#8a7a6a');
      break;
    }
    case 'hurt': {
      // zugekniffene Augen ><  + schiefer offener Mund
      coverEyes();
      for (const e of eyes) {
        const h = f.eyeW / 2;
        line(g, e.x - h, e.y - 2, e.x + e.dir * 1, e.y, ink, 1);
        line(g, e.x + e.dir * 1, e.y, e.x - h, e.y + 2, ink, 1);
        line(g, e.x + h, e.y - 2, e.x + e.dir * 1, e.y, ink, 1);
        line(g, e.x + e.dir * 1, e.y, e.x + h, e.y + 2, ink, 1);
      }
      coverMouth();
      const w = Math.round(mw * 0.55);
      px(g, mx - w / 2 - 1, my + f.mouthDy - 2, w + 2, 6, ink);
      px(g, mx - w / 2, my + f.mouthDy - 1, w, 4, mouthIn);
      px(g, mx - w / 2, my + f.mouthDy - 1, w, 1, white);
      break;
    }
    case 'surprised': {
      // große runde Augen, Brauen hoch, "O"-Mund
      coverEyes();
      coverBrows();
      for (const e of eyes) {
        px(g, e.x - 3, e.y - 3, 7, 7, ink);
        px(g, e.x - 2, e.y - 2, 5, 5, white);
        px(g, e.x - 0.5, e.y - 1, 2, 2, ink);
        line(g, e.x - f.eyeW / 2, e.y + f.browDy - 2, e.x + f.eyeW / 2, e.y + f.browDy - 3, ink, 1);
      }
      coverMouth();
      px(g, mx - 3, my + f.mouthDy - 2, 6, 7, ink);
      px(g, mx - 2, my + f.mouthDy - 1, 4, 5, mouthIn);
      break;
    }
    case 'grin': {
      // breites Zähne-Grinsen
      coverMouth();
      const w = Math.round(mw * 0.9);
      px(g, mx - w / 2 - 1, my + f.mouthDy - 2, w + 2, 5, ink);
      px(g, mx - w / 2, my + f.mouthDy - 1, w, 3, white);
      px(g, mx - w / 2 - 2, my + f.mouthDy - 3, 2, 2, ink);
      px(g, mx + w / 2, my + f.mouthDy - 3, 2, 2, ink);
      break;
    }
    case 'sleep': {
      coverEyes();
      for (const e of eyes) line(g, e.x - f.eyeW / 2, e.y, e.x + f.eyeW / 2, e.y + 1, ink, 1);
      break;
    }
    default:
      break; // Original-Artwork
  }
}

/** Textur des Kopf-Vorderteils für einen Ausdruck (gecacht) */
export function faceTexture(spec, expr) {
  const key = `${spec.id}:${expr}`;
  if (faceCache.has(key)) return faceCache.get(key);
  const [x0, y0, x1, y1] = spec.face.rect;
  const c = document.createElement('canvas');
  c.width = x1 - x0;
  c.height = y1 - y0;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(img, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  g.save();
  g.translate(-x0, -y0);
  paintExpression(g, spec.face, spec.face.map?.[expr] ?? expr);
  g.restore();
  const t = texture(c);
  faceCache.set(key, t);
  return t;
}

/** Porträt aus den Mimik-Kacheln des Sheets (quadratisch), als Data-URL */
export function artPortraitURL(spec, expr = 'normal') {
  const key = `${spec.id}:${expr}`;
  if (portraitCache.has(key)) return portraitCache.get(key);
  const tile = spec.portraits[expr] ?? spec.portraits.normal;
  const [x, y, w, h] = tile;
  const side = Math.min(w, h);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#120e12';
  g.fillRect(0, 0, 128, 128);
  g.drawImage(img, x + (w - side) / 2, y, side, side, 0, 0, 128, 128);
  if (spec.recolor) recolorCanvas(g, 128, 128, spec.recolor);
  const url = c.toDataURL();
  portraitCache.set(key, url);
  return url;
}

/** Farbton-Bereich eines Canvas umfärben (z.B. braune Haare -> rotblond), siehe ART_SPECS.*.recolor */
function recolorCanvas(g, W, H, r) {
  const data = g.getImageData(0, 0, W, H), px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const R = px[i] / 255, G = px[i + 1] / 255, B = px[i + 2] / 255;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
    if (l < r.light[0] || l > r.light[1] || d < 1e-4) continue;
    const sat = d / (1 - Math.abs(2 * l - 1));
    if (sat < r.sat[0] || sat > r.sat[1]) continue;
    let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h < r.hue[0] || h > r.hue[1]) continue;
    const s2 = Math.min(1, sat * (r.satMul ?? 1)), l2 = Math.min(0.85, l * (r.lightMul ?? 1));
    const C = (1 - Math.abs(2 * l2 - 1)) * s2, hh = (r.toHue ?? h) / 60, X = C * (1 - Math.abs((hh % 2) - 1)), m0 = l2 - C / 2;
    const [r1, g1, b1] = hh < 1 ? [C, X, 0] : hh < 2 ? [X, C, 0] : hh < 3 ? [0, C, X] : hh < 4 ? [0, X, C] : hh < 5 ? [X, 0, C] : [C, 0, X];
    px[i] = (r1 + m0) * 255; px[i + 1] = (g1 + m0) * 255; px[i + 2] = (b1 + m0) * 255;
  }
  g.putImageData(data, 0, 0);
}
