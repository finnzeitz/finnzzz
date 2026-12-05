import * as THREE from 'three';
import { LOOK } from '../config/look.js';
import { RENDER_SIZE } from './renderSize.js';

/**
 * Rendert in sehr niedriger Auflösung in ein Render-Target, dann ein
 * Nachbearbeitungs-Pass (Farblook, Vignette, Dithering, Farbreduktion)
 * und der Browser skaliert das Bild per CSS (image-rendering: pixelated) hoch.
 * -> Retro-Pixel-Look und sehr günstig für Handy-GPUs.
 */
const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const POST_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform float levels;
  uniform float vignette;
  uniform float flash;
  uniform float dither;
  varying vec2 vUv;

  float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));          // linear -> Bildschirm
    // Look: etwas mehr Kontrast, warme Lichter, kühle Schatten
    c = (c - 0.5) * 1.12 + 0.5;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c * vec3(0.92, 0.95, 1.08), c * vec3(1.08, 1.0, 0.9), smoothstep(0.2, 0.7, l));
    // Vignette
    vec2 d = vUv - 0.5;
    c *= 1.0 - dot(d, d) * vignette;
    c += flash;
    // geordnetes Dithering + Farbreduktion = Retro-Pixel
    float b = (bayer4(gl_FragCoord.xy) - 0.5) * dither;
    c = floor(c * levels + b + 0.5) / levels;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }
`;

export class PixelRenderer {
  /**
   * pixelsShortSide: Render-Pixel an der kurzen Bildschirmseite. null = automatisch
   * (halbe echte Gerätepixel, max. 560) -> scharf, aber noch leicht retro.
   */
  constructor(canvas, {
    pixelsShortSide = LOOK.render.pixelsShortSide,
    levels = LOOK.render.colorLevels,
    dither = LOOK.render.dither,
  } = {}) {
    this.canvas = canvas;
    this.pixelsShortSide = pixelsShortSide;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // HalfFloat für saubere dunkle Farbverläufe, sonst Fallback auf 8 Bit
    const ext = this.renderer.extensions;
    const halfOk = ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float');
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      type: halfOk ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: true,
    });
    this.postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: {
        tScene: { value: this.target.texture },
        levels: { value: levels },
        dither: { value: dither },
        vignette: { value: 1.6 },
        flash: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.postScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
    quad.frustumCulled = false;
    this.postScene.add(quad);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.width = 1;
    this.height = 1;
    this.onResize = null;
    this.flash = 0;

    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    const cw = Math.max(1, this.canvas.clientWidth);
    const ch = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const short = this.pixelsShortSide ?? Math.max(LOOK.render.autoMin, Math.min(LOOK.render.autoMax, Math.round(Math.min(cw, ch) * dpr * 0.5)));
    const factor = Math.min(cw, ch) / short;
    this.width = Math.max(1, Math.round(cw / factor));
    this.height = Math.max(1, Math.round(ch / factor));
    this.renderer.setSize(this.width, this.height, false); // CSS-Größe nicht anfassen
    this.target.setSize(this.width, this.height);
    RENDER_SIZE.value.set(this.width, this.height);
    this.onResize?.(this.width, this.height);
  }

  get aspect() {
    return this.width / this.height;
  }

  /** kurzer heller Bildblitz (z.B. bei Spezialtreffer) */
  doFlash(amount) {
    this.flash = Math.max(this.flash, amount);
  }

  render(scene, camera, dt = 0.016) {
    this.flash = Math.max(0, this.flash - dt * 3);
    this.postMat.uniforms.flash.value = this.flash;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}
