import * as THREE from 'three';

/**
 * Prozedurale Pixel-Texturen (Canvas -> Textur, Nearest-Filter).
 * Keine Bilddateien nötig, alles bleibt winzig und lädt sofort.
 */

// Deterministischer Zufall, damit die Halle bei jedem Start gleich aussieht
let seed = 1337;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const resetSeed = (s = 1337) => { seed = s; };

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

export function toTexture(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}

/** Hex-Farbe abdunkeln/aufhellen -> CSS-String */
export function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f);
  return `#${c.getHexString()}`;
}
export const css = (hex) => `#${new THREE.Color(hex).getHexString()}`;

/** Zufällige Flecken (Dreck, Rost, Blut) */
export function splats(g, w, h, color, count, maxR = 2, alpha = 0.5) {
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    g.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * maxR;
    g.fillRect(Math.floor(x), Math.floor(y), Math.ceil(r), Math.ceil(r * (0.6 + rnd())));
  }
  g.globalAlpha = 1;
}

// ------------------------------------------------------------------ Halle

export function brickTexture() {
  const [c, g] = canvas(64, 64);
  g.fillStyle = '#16100e'; g.fillRect(0, 0, 64, 64);           // Mörtel
  for (let y = 0; y < 64; y += 8) {
    const off = (y / 8) % 2 ? 8 : 0;
    for (let x = -16; x < 64; x += 16) {
      const v = 0.7 + rnd() * 0.55;
      const base = rnd() < 0.15 ? 0x3a2a24 : 0x4e2c22;
      g.fillStyle = shade(base, v);
      g.fillRect(x + off + 1, y + 1, 14, 6);
      g.fillStyle = shade(base, v * 1.18); g.fillRect(x + off + 1, y + 1, 14, 1);   // Kante oben
      g.fillStyle = shade(base, v * 0.75); g.fillRect(x + off + 1, y + 6, 14, 1);   // Kante unten
    }
  }
  splats(g, 64, 64, '#000', 70, 4, 0.35);
  splats(g, 64, 64, '#5a5048', 20, 2, 0.25);
  // Graffiti-Reste
  g.fillStyle = '#6a1a1a'; g.globalAlpha = 0.5; g.fillRect(10, 40, 18, 2); g.fillRect(14, 36, 2, 8); g.globalAlpha = 1;
  return toTexture(c);
}

export function concreteTexture(base = '#2a2826') {
  const [c, g] = canvas(64, 64);
  g.fillStyle = base; g.fillRect(0, 0, 64, 64);
  splats(g, 64, 64, '#000', 90, 4, 0.22);
  splats(g, 64, 64, '#4a4642', 50, 2, 0.2);
  g.fillStyle = '#0c0a0a'; g.globalAlpha = 0.6;
  g.fillRect(0, 31, 64, 1); g.fillRect(31, 0, 1, 64);            // Fugen
  g.fillRect(40, 10, 1, 8); g.fillRect(41, 18, 1, 6);             // Riss
  g.globalAlpha = 1;
  return toTexture(c);
}

/** Obere Wand mit Fabrikfenstern (schwach bläulich beleuchtet) */
export function windowWallTexture() {
  const [c, g] = canvas(32, 32);
  g.fillStyle = '#18130f'; g.fillRect(0, 0, 32, 32);
  for (let x = 2; x < 32; x += 10) {
    g.fillStyle = '#0a0a0a'; g.fillRect(x, 6, 8, 18);
    for (let yy = 7; yy < 24; yy += 4) {
      for (let xx = x + 1; xx < x + 8; xx += 3) {
        const lit = rnd();
        g.fillStyle = lit > 0.8 ? '#4a5f7a' : lit > 0.5 ? '#202a38' : '#11151c';
        g.fillRect(xx, yy, 2, 3);
      }
    }
  }
  splats(g, 32, 32, '#000', 20, 2, 0.3);
  return toTexture(c);
}

/** Rostiges Metall */
export function rustTexture(base = 0x3a2a22) {
  const [c, g] = canvas(16, 16);
  g.fillStyle = css(base); g.fillRect(0, 0, 16, 16);
  splats(g, 16, 16, '#6a3418', 14, 2, 0.6);
  splats(g, 16, 16, '#111', 10, 2, 0.4);
  return toTexture(c);
}

/** Ringboden: abgenutzte Plane. Bleibt als Canvas offen, damit Blut dazugemalt werden kann. */
export function ringCanvas(size = 128) {
  const [c, g] = canvas(size, size);
  g.fillStyle = '#6e6258'; g.fillRect(0, 0, size, size);
  splats(g, size, size, '#4a4038', 420, 4, 0.3);
  splats(g, size, size, '#8a7e72', 200, 2, 0.22);
  splats(g, size, size, '#2a2018', 140, 3, 0.28);
  // alte, eingetrocknete Blutflecken
  splats(g, size, size, '#4a0e0a', 70, 4, 0.5);
  // Rand/Saum
  g.fillStyle = '#3a2e26';
  g.fillRect(0, 0, size, 2); g.fillRect(0, size - 2, size, 2);
  g.fillRect(0, 0, 2, size); g.fillRect(size - 2, 0, 2, size);
  return [c, g, toTexture(c)];
}

export function woodTexture() {
  const [c, g] = canvas(16, 16);
  g.fillStyle = '#2a1c14'; g.fillRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y += 4) {
    g.fillStyle = shade(0x3a2618, 0.8 + rnd() * 0.4);
    g.fillRect(0, y, 16, 3);
  }
  splats(g, 16, 16, '#000', 8, 2, 0.4);
  return toTexture(c);
}

/** Maschendrahtzaun (mit Transparenz, alphaTest) */
export function fenceTexture() {
  const [c, g] = canvas(16, 16);
  g.clearRect(0, 0, 16, 16);
  g.fillStyle = '#7a7a7a';
  for (let i = 0; i < 16; i++) {
    g.fillRect(i, i % 8 < 4 ? i % 8 : 8 - (i % 8), 1, 1);
    g.fillRect(i, 8 + (i % 8 < 4 ? i % 8 : 8 - (i % 8)), 1, 1);
  }
  const t = toTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function barrelTexture() {
  const [c, g] = canvas(16, 16);
  g.fillStyle = '#5a1810'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#2a0c08'; g.fillRect(0, 3, 16, 1); g.fillRect(0, 12, 16, 1);
  splats(g, 16, 16, '#7a3a18', 12, 2, 0.6);
  splats(g, 16, 16, '#111', 6, 2, 0.4);
  return toTexture(c);
}

/** Neonschrift: Leuchtende Pixel-Buchstaben mit Glow */
export function neonTexture(lines, color = '#ff2a2a') {
  const w = Math.max(128, Math.max(...lines.map((l) => l.length)) * 15 + 20), h = 28 + lines.length * 28;
  const [c, g] = canvas(w, h);
  g.fillStyle = '#0a0606'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a1010'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  g.font = 'bold 24px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const y = 26 + i * 28;
    g.shadowColor = color; g.shadowBlur = 10;
    g.fillStyle = color; g.fillText(line, w / 2, y);
    g.shadowBlur = 0;
    g.fillStyle = '#ffd0d0'; g.fillText(line, w / 2, y);
  });
  return toTexture(c);
}

/** Stoffbanner mit Krone und Schriftzug (lines: [kleine Oberzeile, großes Hauptwort]) */
export function bannerTexture(lines) {
  const W = 256, H = 128;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#5a0e0e'; g.fillRect(0, 0, W, H);
  splats(g, W, H, '#3a0606', 260, 6, 0.5);
  splats(g, W, H, '#7a1a16', 130, 4, 0.4);
  // Goldkante
  g.fillStyle = '#9a7a3a'; g.fillRect(6, 6, W - 12, 2); g.fillRect(6, H - 20, W - 12, 2);
  // Krone
  g.fillStyle = '#d0aa58';
  g.fillRect(112, 22, 32, 7);
  g.fillRect(112, 11, 4, 11); g.fillRect(126, 7, 4, 15); g.fillRect(140, 11, 4, 11);
  g.fillStyle = '#a01818'; g.fillRect(127, 24, 2, 3);
  // Schriftzug "zerkratzt"
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#e8d8c8';
  g.font = 'bold 22px monospace';
  g.fillText(lines[0], W / 2, 44);
  g.font = 'bold 40px monospace';
  g.fillStyle = '#f0e0c8';
  g.fillText(lines[1] ?? '', W / 2, 76);
  splats(g, W, H, '#5a0e0e', 200, 1, 0.8);
  // Ausgefranster unterer Rand
  g.fillStyle = '#000';
  for (let x = 0; x < W; x += 4) g.fillRect(x, H - 10 + Math.floor(rnd() * 6), 3, 10);
  return toTexture(c);
}

/** Aufdruck für die Ringschürze (lange, schmale Fläche) */
export function apronTexture(text) {
  const W = 512, H = 48;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#3a0a0a'; g.fillRect(0, 0, W, H);
  splats(g, W, H, '#240404', 200, 5, 0.5);
  g.fillStyle = '#8a6a30'; g.fillRect(0, 3, W, 2); g.fillRect(0, H - 5, W, 2);
  g.font = 'bold 28px monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#e0c890';
  g.fillText(`♛ ${text} ♛`, W / 2, H / 2 + 1);
  splats(g, W, H, '#3a0a0a', 160, 1, 0.6);
  return toTexture(c);
}

/** Abgewetztes Logo mitten auf die Ringplane malen (180° gedreht = lesbar aus Spielersicht) */
export function paintRingLogo(g, size, lines) {
  g.save();
  g.translate(size / 2, size / 2);
  g.rotate(Math.PI);
  const r = size * 0.27;
  g.globalAlpha = 0.55;
  g.strokeStyle = '#2a0808'; g.lineWidth = size / 64;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#5a1010';
  g.beginPath(); g.arc(0, 0, r - size / 64, 0, Math.PI * 2); g.fill();
  // Krone
  const u = size / 128;
  g.fillStyle = '#b8924a';
  g.fillRect(-12 * u, -22 * u, 24 * u, 5 * u);
  g.fillRect(-12 * u, -30 * u, 3 * u, 8 * u); g.fillRect(-1.5 * u, -33 * u, 3 * u, 11 * u); g.fillRect(9 * u, -30 * u, 3 * u, 8 * u);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#d8c8b0';
  g.font = `bold ${Math.round(7 * u)}px monospace`;
  g.fillText(lines[0], 0, -8 * u);
  g.font = `bold ${Math.round(15 * u)}px monospace`;
  g.fillText(lines[1] ?? '', 0, 8 * u);
  g.restore();
  g.globalAlpha = 1;
  // abgenutzt: Flecken über das Logo
  splats(g, size, size, '#6e6258', 260, 2, 0.35);
}
