import * as THREE from 'three';
import { buildGlbBoxer, glbReady } from '../fighters/glbModel.js';

/**
 * Profilbilder direkt aus den 3D-Modellen: Kopf und Schultern, leicht schräg von vorne,
 * vor einem Hintergrund in der Farbe des Spezialschlags. Wird einmal beim Start gerendert.
 * Werte zum Anpassen: PORTRAIT.
 */
export const PORTRAIT = {
  size: 72,          // Bildgröße in Pixeln (wird im Menü pixelig hochskaliert)
  fov: 22,           // Kamera-Öffnungswinkel (Grad)
  frame: 0.68,       // wie viel um den Kopf herum sichtbar ist (1 = Kopf füllt das Bild)
  lookDown: 0.16,    // Bildmitte unter der Kopfmitte (Anteil der Kopfgröße) -> Schultern sichtbar
  yaw: 0.32,         // Kamera seitlich (rad), wirkt plastischer als ganz frontal
  pitch: 0.08,       // Kamera etwas von oben
  glow: 0.55,        // Stärke des farbigen Hintergrund-Leuchtens
  gamma: 1 / 2.2,    // Modell-Shader liefern lineare Farben
  contrast: 1.12,    // wie im Spielbild (PixelRenderer)
};

const urls = new Map();
export const glbPortraitURL = (id) => urls.get(id);

const hex = (c, k = 1) => {
  const col = new THREE.Color(c);
  return `rgb(${Math.round(col.r * 255 * k)},${Math.round(col.g * 255 * k)},${Math.round(col.b * 255 * k)})`;
};

export function renderGlbPortraits(renderer, defs) {
  const P = PORTRAIT, S = P.size;
  const rt = new THREE.WebGLRenderTarget(S, S);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(P.fov, 1, 0.05, 30);
  const buf = new Uint8Array(S * S * 4);
  const oldClear = renderer.getClearColor(new THREE.Color()), oldAlpha = renderer.getClearAlpha();
  const oldRT = renderer.getRenderTarget();
  renderer.setClearColor(0x000000, 0);

  for (const def of defs) {
    if (!glbReady(def.id)) continue;
    let m;
    try { m = buildGlbBoxer(def); } catch (e) { console.warn('Porträt', def.id, e); continue; }
    scene.add(m.root);
    m.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.head);
    const size = box.getSize(new THREE.Vector3());
    const hs = Math.max(size.x, size.y);
    const target = box.getCenter(new THREE.Vector3());
    target.y -= hs * P.lookDown;
    const dist = (hs * P.frame) / Math.tan(THREE.MathUtils.degToRad(P.fov / 2));
    cam.position.set(
      target.x + Math.sin(P.yaw) * Math.cos(P.pitch) * dist,
      target.y + Math.sin(P.pitch) * dist,
      target.z + Math.cos(P.yaw) * Math.cos(P.pitch) * dist,
    );
    cam.lookAt(target);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
    scene.remove(m.root);
    m.materials?.forEach((x) => x.dispose?.());

    // Bild zusammensetzen: Hintergrund + Modell (y gespiegelt, Gamma/Kontrast wie im Spiel)
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const accent = def.special?.color ?? 0xff2a2a;
    const bg = g.createRadialGradient(S * 0.5, S * 0.42, S * 0.05, S * 0.5, S * 0.5, S * 0.75);
    bg.addColorStop(0, hex(accent, P.glow));
    bg.addColorStop(1, '#0a0606');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);
    // diagonale Pixel-Streifen
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = -S; i < S; i += 6) for (let y = 0; y < S; y += 2) g.fillRect(i + y, y, 2, 2);
    const img = g.getImageData(0, 0, S, S), d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const s = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4;
      const a = buf[s + 3] / 255;
      if (a <= 0) continue;
      for (let k = 0; k < 3; k++) {
        let v = Math.pow(buf[s + k] / 255, P.gamma);
        v = Math.min(1, Math.max(0, (v - 0.5) * P.contrast + 0.5)) * 255;
        d[o + k] = d[o + k] * (1 - a) + v * a;
      }
    }
    g.putImageData(img, 0, 0);
    // Rahmenlicht unten
    g.fillStyle = hex(accent, 0.9);
    g.fillRect(0, S - 2, S, 2);
    urls.set(def.id, c.toDataURL());
  }

  renderer.setRenderTarget(oldRT);
  renderer.setClearColor(oldClear, oldAlpha);
  rt.dispose();
}
