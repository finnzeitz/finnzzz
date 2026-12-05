import * as THREE from 'three';
import { LOOK } from '../../config/look.js';
import { RENDER_SIZE } from '../../core/renderSize.js';

/**
 * Toon-/Cel-Shader für die Charaktere:
 *  - 2–3 harte Lichtstufen vom Key-Light, hoher Grundanteil -> Konzeptfarben bleiben satt
 *  - Randlicht (Rim) an der Silhouette, damit die Figur vom dunklen Hintergrund absteht
 *  - optionale Paletten-Quantisierung
 * Werte: src/config/look.js (LOOK.toon, LOOK.light)
 */
const T = LOOK.toon;
const L = LOOK.light;
const dir = (a) => new THREE.Vector3(...a).normalize();
const lin = (hex) => new THREE.Color(hex); // three rechnet Farben intern linear

// gemeinsame Uniforms aller Charaktere (einmal ändern = alle ändern sich)
export const celShared = {
  keyDir: { value: dir(L.keyDir) },
  keyColor: { value: lin(L.keyColor) },
  rimDir: { value: dir(L.rimDir) },
  rimColor: { value: lin(T.rimColor) },
  ambient: { value: T.ambient },
  steps: { value: T.steps },
  softness: { value: T.stepSoftness },
  rimStrength: { value: T.rimStrength },
  rimWidth: { value: T.rimWidth },
  saturation: { value: T.saturation },
  paletteLevels: { value: T.paletteLevels },
  creaseWidth: { value: LOOK.outline.creaseWidthPx },
  creaseStrength: { value: LOOK.outline.creaseStrength },
  creaseColor: { value: new THREE.Color(LOOK.outline.color) },
};

const CEL_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  #ifdef CREASE
  attribute vec3 bary;
  attribute vec3 edgeMask;
  varying vec3 vBary;
  varying vec3 vEdge;
  #endif
  void main() {
    vUv = uv;
    #ifdef CREASE
    vBary = bary;
    vEdge = edgeMask;
    #endif
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vView = cameraPosition - wp.xyz;
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CEL_FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 keyDir, keyColor, rimDir, rimColor, emissive;
  uniform float ambient, steps, softness, rimStrength, rimWidth, saturation, paletteLevels;
  uniform float creaseWidth, creaseStrength;
  uniform vec3 creaseColor;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  #ifdef CREASE
  varying vec3 vBary;
  varying vec3 vEdge;
  #endif

  void main() {
    vec3 base = texture2D(map, vUv).rgb;
    vec3 V = normalize(vView);
    #ifdef FLAT
    // Flat Shading aus der Flächenneigung (z.B. Umhang-Platten)
    vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (dot(N, V) < 0.0) N = -N;
    #else
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    #endif

    // Key-Light, "umwickelt" (mehr beleuchtete Fläche), dann in harte Stufen zerlegt
    float d = clamp(dot(N, keyDir) * 0.6 + 0.4, 0.0, 1.0);
    float q = 0.0;
    float n = max(steps - 1.0, 1.0);
    for (int i = 1; i < 4; i++) {
      if (float(i) > n) break;
      float t = float(i) / steps;
      q += smoothstep(t - softness, t + softness, d) / n;
    }
    float light = ambient + (1.0 - ambient) * q;
    vec3 col = base * light * mix(vec3(1.0), keyColor, q);

    // Randlicht: harte Kante an der Silhouette, stärker auf der Seite des Rim-Lights
    float f = 1.0 - max(dot(N, V), 0.0);
    float r = smoothstep(1.0 - rimWidth - softness, 1.0 - rimWidth + softness, f);
    r *= 0.4 + 0.6 * max(dot(N, rimDir), 0.0);
    col += rimColor * r * rimStrength * (0.35 + base);

    // Sättigung
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lum), col, saturation);

    // optionale Paletten-Quantisierung (im Bildschirm-Farbraum)
    if (paletteLevels > 0.5) {
      vec3 s = pow(max(col, 0.0), vec3(1.0 / 2.2));
      s = floor(s * paletteLevels + 0.5) / paletteLevels;
      col = pow(s, vec3(2.2));
    }

    #ifdef CREASE
    // dunkle Linien auf harten Kanten (Knickwinkel > LOOK.blocky.creaseAngle)
    vec3 w = fwidth(vBary) * creaseWidth;
    vec3 e = smoothstep(vec3(0.0), max(w, vec3(1e-5)), vBary);
    float line = 1.0;
    if (vEdge.x > 0.5) line = min(line, e.x);
    if (vEdge.y > 0.5) line = min(line, e.y);
    if (vEdge.z > 0.5) line = min(line, e.z);
    col = mix(col, creaseColor, (1.0 - line) * creaseStrength);
    #endif

    // Treffer-Aufblitzen
    col += base * emissive * 2.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Cel-Material mit gleicher Bedienung wie ein Three-Material (map, emissive) */
export class CelMaterial extends THREE.ShaderMaterial {
  constructor(map, { side = THREE.FrontSide, flat = false, crease = true } = {}) {
    const defines = {};
    if (flat) defines.FLAT = '';
    if (crease) defines.CREASE = '';
    super({
      defines,
      uniforms: { ...celShared, map: { value: map }, emissive: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: CEL_VERT,
      fragmentShader: CEL_FRAG,
      side,
    });
    this.userData.base = 0;
  }
  get map() { return this.uniforms.map.value; }
  set map(t) { this.uniforms.map.value = t; }
  get emissive() { return this.uniforms.emissive.value; }
}

// ---------------------------------------------------------------- Outline (Inverted Hull)
const OUTLINE_VERT = /* glsl */ `
  uniform float thickness;
  uniform vec2 resolution;
  attribute vec3 outlineNormal; // gemittelte Normale -> Hülle reißt an harten Kanten nicht auf
  void main() {
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec3 nv = normalize(normalMatrix * outlineNormal);
    vec2 nd = (projectionMatrix * vec4(nv, 0.0)).xy;
    float len = length(nd);
    if (len > 1e-5) nd /= len;
    // Verschiebung in Bildschirm-Pixeln -> überall gleich dicke Linie
    clip.xy += nd * thickness * 2.0 / resolution * clip.w;
    gl_Position = clip;
  }
`;
const OUTLINE_FRAG = /* glsl */ `
  uniform vec3 color;
  void main() { gl_FragColor = vec4(color, 1.0); }
`;

let outlineMat = null;
/** gemeinsames Umriss-Material (Rückseiten, nach außen geschoben) */
export function outlineMaterial() {
  outlineMat ??= new THREE.ShaderMaterial({
    uniforms: {
      thickness: { value: LOOK.outline.thicknessPx },
      resolution: RENDER_SIZE,
      color: { value: new THREE.Color(LOOK.outline.color) },
    },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
  });
  return outlineMat;
}

/** hängt jedem Mesh einen Umriss-Zwilling an (erbt Bewegung und Skalierung) */
export function addOutline(mesh) {
  if (!LOOK.outline.enabled) return;
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial());
  o.name = 'outline';
  mesh.add(o);
}
