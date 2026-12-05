/**
 * Publikum: alle Stellschrauben an einer Stelle (src/scene/Crowd.js liest sie).
 * Testen: Seite mit ?debug öffnen (Regler "Publikum") oder in der Konsole
 *   game.arena.setCrowdExcitement(1)   // 0 = ruhig … 1 = Ekstase
 */
export const CROWD = {
  count: 260,          // Zuschauer gesamt (Ränge + Galerie)
  galleryShare: 0.12,  // Anteil davon oben auf der Galerie
  rows: 5,             // Reihen auf den Rängen
  radius: 5.35,        // Abstand der ersten Reihe zur Ringmitte (quadratisch, Zaun steht bei 4.6)
  rowDepth: 0.78,      // Tiefe einer Reihe
  rowRise: 0.34,       // jede Reihe so viel höher
  floorY: -0.8,        // Hallenboden
  seatedShare: 0.45,   // Anteil Sitzender (stehen bei großer Aufregung auf)
  gapChance: 0.08,     // freie Plätze

  // Farbpalette: dunkel, dazu rote und goldene Akzente (passend zu Ring und Lord)
  palette: {
    clothes: [0x1c1a1e, 0x24201e, 0x2a1616, 0x161a22, 0x2c2a26, 0x1e2a1e, 0x302820],
    accents: [0x5a1414, 0x7a1a18, 0x3a1010, 0x5a4418, 0x6e5222],   // rot und gold
    accentChance: 0.22,          // Anteil mit Akzentfarbe
    skin: [0xc89a78, 0x8a5a3e, 0xe0b090, 0x5a3a28, 0xb07a58, 0xd8a888],
    hair: [0x1a1210, 0x2a1c14, 0x4a2c18, 0x8a5a2a, 0xb0602a, 0x9a9088, 0x0e0c0c],
    hoodChance: 0.3,             // Kapuze/Mütze statt Haare (in Kleidungsfarbe)
  },

  // Licht: bewusst dunkel, nur vom Ring her angestrahlt
  light: {
    ambient: 0.2,      // Grundhelligkeit
    ring: 0.75,        // Aufhellung von der Ringseite (Toon-Stufen)
    falloff: 0.22,     // wie schnell es nach hinten dunkler wird
    steps: 3,          // Toon-Stufen
  },

  // Jubel
  cheer: {
    idle: 0.12,        // Grund-Aufregung, wenn nichts passiert
    decay: 0.22,       // wie schnell die Aufregung pro Sekunde abklingt
    bounce: 0.09,      // Wippen (m) bei voller Aufregung
    jump: 0.32,        // Sprunghöhe (m) bei großen Treffern
    armsUp: 1.0,       // wie viele bei voller Aufregung die Arme hochreißen (0..1)
    strength: 1.0,     // Gesamtstärke aller Bewegungen
  },
  fadeNearCamera: 1.3, // Zuschauer direkt vor der Kamera ausblenden (m)
};
