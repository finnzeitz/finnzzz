/**
 * Arena: Detailstufe und Stimmung an einer Stelle.
 *
 * Qualitätsstufe wählen (wird gespeichert, wirkt nach Neuladen):
 *   - im Startbildschirm: Knopf "GRAFIK"
 *   - per Adresse: ?q=niedrig | ?q=mittel | ?q=hoch
 *   - in der Konsole: setArenaQuality('hoch')
 */
export const QUALITY_LEVELS = {
  //          Publikum   Ränge  Lichtkegel/Staub  Bodennebel  Film-Korn  Glanz   flackernde Lampen  Requisiten  Render-Pixel max.
  niedrig: { crowd: 0.6, rows: 5, volumetric: false, dust: 0,   groundFog: false, grain: 0,     shine: false, flicker: false, props: 0.5, renderMax: 400 },
  mittel:  { crowd: 1.0, rows: 6, volumetric: true,  dust: 160, groundFog: true,  grain: 0.035, shine: false, flicker: true,  props: 1,   renderMax: 560 },
  hoch:    { crowd: 1.4, rows: 7, volumetric: true,  dust: 320, groundFog: true,  grain: 0.05,  shine: true,  flicker: true,  props: 1,   renderMax: 560 },
};

const STORE = 'lotr-quality';
const fromUrl = new URLSearchParams(location.search).get('q');
let stored = null;
try { stored = localStorage.getItem(STORE); } catch { /* egal */ }
export const QUALITY_NAME = QUALITY_LEVELS[fromUrl] ? fromUrl : QUALITY_LEVELS[stored] ? stored : 'mittel';
export const QUALITY = QUALITY_LEVELS[QUALITY_NAME];

export function setArenaQuality(name) {
  if (!QUALITY_LEVELS[name]) return;
  try { localStorage.setItem(STORE, name); } catch { /* egal */ }
  const u = new URL(location.href);
  u.searchParams.delete('q');
  location.replace(u.toString());
}
window.setArenaQuality = setArenaQuality;

/** Stimmung – unabhängig von der Qualitätsstufe einstellbar */
export const ARENA = {
  fog: { color: 0x0a0606, near: 9, far: 22 },   // Hallen-Nebel (Meter): ab near beginnt er, bei far ist alles Nebel
  groundFog: { opacity: 0.16, height: 0.5, speed: 0.04 },  // Bodennebel/Rauch
  dust: { opacity: 0.55, size: 2.2, speed: 0.08 },         // Staub in den Lichtkegeln
  cones: { ring: 0.05, hall: 0.035 },             // Helligkeit der Lichtkegel (über dem Ring / in der Halle)
  light: 1.0,                                     // Gesamt-Lichtstärke (Faktor auf alle Lampen)
  redAccent: 1.0,                                 // rote Akzentlichter (Faktor)
  flicker: { chance: 0.12, minOff: 0.04, maxOff: 0.18 },   // Flackern einzelner Lampen
  flashes: { count: 40, chance: 0.55 },           // Kamerablitze im Publikum bei Treffern
  signHolders: 0.07,                              // Anteil Zuschauer mit Schild
  hallHeight: 10.5,                               // Deckenhöhe (m)
};
