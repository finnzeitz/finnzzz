import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rnd } from './textures.js';
import { Batch } from './Batch.js';
import { CROWD } from '../config/crowd.js';
import { HALL } from './Warehouse.js';

/**
 * Publikum auf ansteigenden Rängen rund um den Ring + oben auf der Galerie.
 *
 * Leistung: EIN InstancedMesh (= 1 Draw Call) für alle Zuschauer, die Ränge als ein gebündeltes Mesh.
 * Jede Figur besteht aus wenigen Boxen (Beine, Rumpf, Kopf, Haare, 2 Arme = 72 Dreiecke).
 * Bewegung (Wippen, Springen, Arme hoch, Aufstehen) rechnet der Vertex-Shader – die CPU setzt
 * pro Bild nur drei Zahlen (Zeit, Aufregung, Sprung-Impuls). Keine Schatten, keine Outline.
 *
 * Aufregung: excite(amount) addiert (Treffer), setExcitement(v) hebt das Grundniveau an
 * (z.B. Finisher). Sie klingt mit CROWD.cheer.decay pro Sekunde wieder auf das Grundniveau ab.
 */

// Teile einer Figur (Attribut "part"): Farbe und Animation hängen daran
const P = { torso: 0, head: 1, hair: 2, armL: 3, armR: 4, legs: 5 };

function personGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z, part) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(part), 1));
    parts.push(g);
  };
  box(0.36, 0.56, 0.24, 0, 0.28, 0, P.legs);
  box(0.48, 0.52, 0.28, 0, 0.82, 0, P.torso);
  box(0.25, 0.27, 0.25, 0, 1.22, 0.01, P.head);
  box(0.28, 0.09, 0.28, 0, 1.38, -0.005, P.hair);         // Haare / Mütze oben
  box(0.27, 0.16, 0.07, 0, 1.28, -0.12, P.hair);          // Hinterkopf
  box(0.12, 0.54, 0.12, 0.3, 1.06 - 0.27, 0, P.armL);     // Arme hängen an der Schulter (y = 1.06)
  box(0.12, 0.54, 0.12, -0.3, 1.06 - 0.27, 0, P.armR);
  return mergeGeometries(parts);
}

const VERT = /* glsl */ `
  attribute float part;
  attribute vec3 cA;     // Kleidung
  attribute vec3 cB;     // Haut
  attribute vec3 cC;     // Haare / Mütze
  attribute vec4 prm;    // Phase, Tempo, Arm-Schwelle (0..1), sitzt (0/1)
  uniform float time, excite, pulse, strength, bounceAmp, jumpAmp, armsUp;
  varying vec3 vCol;
  varying vec3 vN;
  varying vec3 vW;

  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }

  void main() {
    vec3 p = position;
    vec3 n = normal;
    float ex = clamp(excite * strength, 0.0, 1.0);
    float phase = prm.x, speed = prm.y, armT = prm.z, sit = prm.w;

    // Sitzende stehen bei großer Aufregung auf
    float standUp = smoothstep(0.5 + armT * 0.25, 0.8 + armT * 0.2, ex);
    float drop = sit * (1.0 - standUp) * 0.4;

    // Arme: hängen, bei Aufregung hochreißen und schwenken
    if (part > 2.5 && part < 4.5) {
      float side = part < 3.5 ? 1.0 : -1.0;
      float up = smoothstep(armT, armT + 0.3, ex * armsUp) * strength;
      float wave = sin(time * speed * 2.3 + phase) * 0.35 * up;
      float a = mix(0.12 + 0.08 * sin(time * 0.7 + phase), 2.85, clamp(up, 0.0, 1.0)) + wave;
      vec3 sh = vec3(0.3 * side, 1.06, 0.0);
      mat3 R = rotZ(-side * (0.1 + 0.45 * up)) * rotX(-a);   // V-förmig nach außen gespreizt
      p = sh + R * (p - sh);
      n = R * n;
    }

    // Wippen (immer ein bisschen) + Springen bei großen Treffern
    float bob = abs(sin(time * speed * (1.0 + ex) + phase)) * (0.01 + bounceAmp * ex) * strength;
    float hop = pulse * jumpAmp * step(armT * 0.8, pulse) * abs(sin(time * 8.0 + phase * 3.0)) * strength;
    p.y += bob + hop * (1.0 - sit * (1.0 - standUp)) - drop;

    vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix * instanceMatrix) * n);
    vCol = part < 0.5 ? cA : part < 1.5 ? cB : part < 2.5 ? cC : part < 4.5 ? cA * 0.9 : cA * 0.5;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 ringPos, keyDir, fogColor;
  uniform float ambient, ringLight, falloff, steps, fogNear, fogFar, fadeNear;
  varying vec3 vCol;
  varying vec3 vN;
  varying vec3 vW;

  void main() {
    // direkt vor der Kamera: ausblenden (gerastert, passt zum Pixel-Look)
    float camD = distance(cameraPosition, vW);
    if (camD < fadeNear) {
      vec2 g = mod(floor(gl_FragCoord.xy), 2.0);
      float th = (g.x * 2.0 + g.y + 0.5) / 4.0;
      if (camD / fadeNear < th + 0.35) discard;
    }
    vec3 N = normalize(vN);
    // Licht kommt vom Ring her (Toon-Stufen) + etwas Key-Light von oben
    float l = max(dot(N, normalize(ringPos - vW)), 0.0) * 0.8 + max(dot(N, keyDir), 0.0) * 0.3;
    float q = floor(l * steps + 0.35) / steps;
    float att = 1.0 / (1.0 + max(length(vW.xz) - 4.5, 0.0) * falloff * 3.0);
    vec3 col = vCol * (ambient + ringLight * q * att);
    // Nebel der Halle
    float depth = gl_FragCoord.z / gl_FragCoord.w;
    col = mix(col, fogColor, smoothstep(fogNear, fogFar, depth));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Crowd {
  constructor(parent, { fog } = {}) {
    const C = CROWD;
    this.group = new THREE.Group();
    parent.add(this.group);

    // ------------------------------------------------ Ränge (quadratisch, ansteigend)
    const b = new Batch();
    const wood = new THREE.MeshLambertMaterial({ color: 0x1a1310 });
    const edge = new THREE.MeshLambertMaterial({ color: 0x3a1410 });   // rote Kante an der Stufe
    for (let i = 0; i < C.rows; i++) {
      const r0 = C.radius + i * C.rowDepth, r1 = r0 + C.rowDepth;
      const top = C.floorY + C.rowRise * (i + 1), h = top - C.floorY + 0.1, cy = C.floorY - 0.1 + h / 2;
      for (const s of [-1, 1]) {
        b.box(2 * r1, h, C.rowDepth, wood, 0, cy, s * (r0 + C.rowDepth / 2));
        b.box(C.rowDepth, h, 2 * r0, wood, s * (r0 + C.rowDepth / 2), cy, 0);
        b.box(2 * r0, 0.05, 0.04, edge, 0, top - 0.02, s * r0);
        b.box(0.04, 0.05, 2 * r0, edge, s * r0, top - 0.02, 0);
      }
    }
    b.build(this.group);

    // ------------------------------------------------ Plätze
    const seats = [];
    const nGallery = Math.round(C.count * C.galleryShare);
    const nTiers = C.count - nGallery;
    const mids = Array.from({ length: C.rows }, (_, i) => C.radius + C.rowDepth * (i + 0.5));
    const total = mids.reduce((a, r) => a + r, 0);
    mids.forEach((r, i) => {
      const n = Math.round((nTiers * r) / total);
      const y = C.floorY + C.rowRise * (i + 1);
      for (let k = 0; k < n; k++) {
        if (rnd() < C.gapChance) continue;
        // Position entlang des quadratischen Umfangs
        const u = ((k + 0.5 + (rnd() - 0.5) * 0.5) / n) * 8 * r;
        const side = Math.floor(u / (2 * r)), t = (u % (2 * r)) - r;
        const [x, z] = [[t, -r], [r, t], [-t, r], [-r, -t]][side % 4];
        seats.push({ x: x + (rnd() - 0.5) * 0.12, y, z: z + (rnd() - 0.5) * 0.15, sit: rnd() < C.seatedShare ? 1 : 0 });
      }
    });
    // Galerie (hinten und rechts, wie in Warehouse.js)
    const H = HALL.half;
    for (let k = 0; k < nGallery; k++) {
      const onBack = rnd() < 0.55;
      const a = -H + 1.5 + rnd() * (2 * H - 4);
      seats.push(onBack ? { x: a, y: 3.48, z: H - 1.0 - rnd() * 0.7, sit: 0 } : { x: H - 1.0 - rnd() * 0.7, y: 3.48, z: a, sit: 0 });
    }

    // ------------------------------------------------ Instanzen
    const n = seats.length;
    const geo = personGeometry();
    const cA = new Float32Array(n * 3), cB = new Float32Array(n * 3), cC = new Float32Array(n * 3), prm = new Float32Array(n * 4);
    const col = new THREE.Color();
    const pal = C.palette;
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const setC = (arr, i, hex, v = 1) => { col.setHex(hex).multiplyScalar(v); arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; };
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        time: { value: 0 }, excite: { value: 0 }, pulse: { value: 0 },
        strength: { value: C.cheer.strength }, bounceAmp: { value: C.cheer.bounce }, jumpAmp: { value: C.cheer.jump }, armsUp: { value: C.cheer.armsUp },
        ringPos: { value: new THREE.Vector3(0, 2.5, 0) }, keyDir: { value: new THREE.Vector3(0.25, 1, 0.55).normalize() },
        ambient: { value: C.light.ambient }, ringLight: { value: C.light.ring }, falloff: { value: C.light.falloff }, steps: { value: C.light.steps },
        fogColor: { value: new THREE.Color(fog?.color ?? 0x0a0606) }, fogNear: { value: fog?.near ?? 9 }, fogFar: { value: fog?.far ?? 22 },
        fadeNear: { value: C.fadeNearCamera },
      },
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    seats.forEach((p, i) => {
      const accent = rnd() < pal.accentChance;
      const cloth = accent ? pick(pal.accents) : pick(pal.clothes);
      setC(cA, i, cloth, 0.8 + rnd() * 0.4);
      setC(cB, i, pick(pal.skin), 0.85 + rnd() * 0.2);
      setC(cC, i, rnd() < pal.hoodChance ? cloth : pick(pal.hair), rnd() < pal.hoodChance ? 0.75 : 1);
      prm.set([rnd() * Math.PI * 2, 2 + rnd() * 2.5, rnd() * 0.75, p.sit], i * 4);
      e.set(0, Math.atan2(-p.x, -p.z) + (rnd() - 0.5) * 0.45, 0);
      const h = 0.88 + rnd() * 0.24;
      s.set(0.9 + rnd() * 0.25, h, 0.95 + rnd() * 0.15);
      this.mesh.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e), s));
    });
    geo.setAttribute('cA', new THREE.InstancedBufferAttribute(cA, 3));
    geo.setAttribute('cB', new THREE.InstancedBufferAttribute(cB, 3));
    geo.setAttribute('cC', new THREE.InstancedBufferAttribute(cC, 3));
    geo.setAttribute('prm', new THREE.InstancedBufferAttribute(prm, 4));
    this.mesh.frustumCulled = false;   // Bewegung im Shader -> Bounding-Box stimmt nicht
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    this.group.add(this.mesh);
    this.count = n;

    this.base = C.cheer.idle;   // Grundniveau
    this.excitement = this.base;
    this.pulse = 0;
    this.time = 0;
  }

  /** Stimmung anheizen (Treffer): addiert, klingt wieder ab */
  excite(amount) {
    this.excitement = Math.min(1, this.excitement + amount);
    this.pulse = Math.max(this.pulse, Math.min(1, amount * 1.2));
  }

  /** Grundniveau der Aufregung 0..1 (z.B. Finisher = 1, Menü = ruhig) */
  setExcitement(v) {
    this.base = THREE.MathUtils.clamp(v, 0, 1);
    if (this.excitement < this.base) this.excitement = this.base;
  }

  update(dt) {
    this.time += dt;
    // abklingen bis aufs Grundniveau
    this.excitement = Math.max(this.base, this.excitement - dt * CROWD.cheer.decay);
    this.pulse = Math.max(0, this.pulse - dt * 1.4);
    const u = this.mesh.material.uniforms;
    u.time.value = this.time;
    u.excite.value += (this.excitement - u.excite.value) * (1 - Math.exp(-dt * 6));
    u.pulse.value = this.pulse;
  }
}
