/**
 * Alle Stellschrauben für den Look an einer Stelle.
 * Änderungen hier wirken nach einem Neuladen der Seite (Vite lädt automatisch neu).
 */
export const LOOK = {
  // ---------------------------------------------------------- 5. Pixel-Look
  render: {
    // Render-Pixel an der KURZEN Bildschirmseite.
    //   null = automatisch (halbe Geräte-Pixel, 320..560) – scharf, leicht retro
    //   180  = 320×180 bei 16:9,  270 = 480×270,  360 = 640×360
    pixelsShortSide: null,
    autoMin: 320,
    autoMax: 560,
    colorLevels: 64,     // Farbstufen je Kanal im Nachbearbeitungs-Pass
    dither: 0.6,         // geordnetes Dithering (0 = aus)
  },

  // ---------------------------------------------------------- 2. Toon-/Cel-Shader (Charaktere)
  toon: {
    steps: 3,            // harte Lichtstufen (2 oder 3)
    ambient: 0.68,       // Helligkeit der dunkelsten Stufe (0..1) – hoch = Konzeptfarben bleiben satt
    stepSoftness: 0.02,  // Übergangsbreite zwischen den Stufen (0 = messerscharf)
    rimStrength: 0.35,   // Randlicht im Shader (trennt die Figur vom dunklen Hintergrund)
    rimWidth: 0.35,      // wie weit das Randlicht von der Kante nach innen reicht
    rimColor: 0xffd9a0,
    saturation: 1.08,    // >1 = etwas kräftigere Farben
    // Farbpaletten-Quantisierung: 0 = aus, sonst Stufen je Farbkanal (z.B. 12)
    paletteLevels: 0,
  },

  // ---------------------------------------------------------- 3. Outline (Inverted Hull)
  outline: {
    enabled: true,
    thicknessPx: 1.6,    // Silhouetten-Linie in RENDER-Pixeln (1..2 wirkt wie im Pixel-Art)
    color: 0x0c0708,
    creaseWidthPx: 0.75, // Linien auf harten Kanten (je Seite der Kante, also ca. doppelt sichtbar)
    creaseStrength: 0.8, // 0 = keine Kantenlinien, 1 = voll schwarz
  },

  // ---------------------------------------------------------- Blockiger Modellbau
  blocky: {
    bevel: 0.22,         // Abschrägung der Quader-Kanten (0 = scharfer Quader, 0.5 = Achteck)
    creaseAngle: 25,     // ab diesem Knickwinkel (Grad) gilt eine Kante als "hart" und bekommt eine Linie
  },
  // Proportionen je Figur: src/fighters/art/specs.js -> proportions

  // ---------------------------------------------------------- 6. Licht im Ring
  light: {
    ambientSky: 0x8a7868,      // Hemisphere oben (warm)
    ambientGround: 0x2a160c,   // Hemisphere unten
    ambientIntensity: 1.6,
    spotColor: 0xffdcb0,       // Haupt-Spot über dem Ring
    spotIntensity: 95,
    keyColor: 0xffe2bc,        // Key-Light von oben vorne
    keyIntensity: 1.8,
    keyDir: [0.25, 1.0, 0.55], // Richtung ZUM Licht (wird normalisiert)
    rimColor: 0xffc890,        // Rim-Light von hinten oben
    rimIntensity: 1.4,
    rimDir: [-0.3, 0.8, -1.0],
    neonIntensity: 10,
  },
};
