/**
 * Charakter-Definitionen. In Schritt 2 kommen hier deine eigenen Boxer rein.
 *
 * colors:    skin, hair, eyes, shorts, trim, gloves, boots, socks, tape, ink (Tattoo-Farbe)
 * hairStyle: shaved | short | flat | mohawk | long | curly | bald
 * beard:     none | stubble | full     scar: true/false
 * tattoos:   beliebig aus ['chest', 'back', 'armL', 'armR']
 * eyes:      normal | sleepy
 * build:     height / width / muscle / belly (0..1) / gloveSize  (1 = normal)
 * outfit:    top (bare|shirt|robe), topColor, trimColor, vest, sleeves, lowerSleeves,
 *            bottom (shorts|pants), bottomColor, belt, buckle, shoes (boots|low), bootTrim,
 *            cape { color }, hat ('crown')
 * stats:     maxHealth, power (Schaden), speed (Tempo), stamina (Ausdauer), defense (Blockstärke)
 * traits:    armor (Jabs unterbrechen schwere Angriffe nicht), reach (Reichweite ×),
 *            staminaRegen (Ausdauer-Erholung ×)
 * special:   type (uppercut|belly|flurry, siehe attacks.js), name, damage, color,
 *            sound (Name aus src/audio/sounds.js), face (Gesichtsausdruck dabei)
 * finisher:  type (royalSlam|goodNight|launcher, siehe game/Finisher.js), name
 * defeatReaction: 'clap' = wer diesen Charakter per Finisher besiegt, klatscht danach Beifall
 * idleFace:  Grund-Gesichtsausdruck (normal|smirk|…)
 */
export const CHARACTERS = [
  {
    id: 'koenig',
    name: 'LORD',
    style: 'Schwergewicht',
    passive: 'Würde des Lords: Jabs unterbrechen seine schweren Schläge nicht.',
    colors: {
      skin: 0xd49a74, hair: 0x15100f, eyes: 0x2a1a10,
      gloves: 0xa01424, boots: 0x1c1212, ink: 0x1c2430,
    },
    hairStyle: 'bob',
    beard: 'none',
    eyes: 'normal',
    build: { height: 1.0, width: 1.22, muscle: 1.05, belly: 1, gloveSize: 1.1 },
    outfit: {
      top: 'robe', topColor: 0x8a1020, trimColor: 0xd8a838,
      sleeves: 0x8a1020, lowerSleeves: 0x1c1414, shoulder: 0x6a0c18,
      bottom: 'pants', bottomColor: 0x1a1414,
      belt: 0x141010, buckle: 0xd8a838,
      shoes: 'boots', bootTrim: 0xd8a838,
      cape: { color: 0x6a0a16 },
      hat: 'crown',
    },
    stats: { maxHealth: 140, power: 1.25, speed: 0.78, stamina: 110, defense: 1.25 },
    traits: { armor: true },
    special: { type: 'belly', name: 'LORDSBAUCH', damage: 24, color: 0xd8a838, sound: 'royal', face: 'angry' },
    finisher: { type: 'royalSlam', name: 'URTEIL DES LORDS' },
    defeatReaction: 'clap',   // wird der Lord weggehauen, klatscht der Gewinner danach Beifall
    idleFace: 'smirk',
    winQuote: 'Knie nieder vor deinem Lord!',
  },
  {
    id: 'sepp',
    name: 'GINGER-MO',
    style: 'schnell',
    passive: 'Ingwer-Nickerchen: Ausdauer lädt viel schneller. Lange Arme = mehr Reichweite.',
    colors: {
      skin: 0xe0aa80, hair: 0xc4581c, eyes: 0x3a2a1a,   // rotblond (Ginger)
      gloves: 0xe0aa80, boots: 0x1a1414,
    },
    hairStyle: 'parted',
    beard: 'mustache',
    eyes: 'sleepy',
    build: { height: 1.08, width: 0.9, muscle: 0.85, belly: 0, gloveSize: 0.7 },
    outfit: {
      top: 'shirt', topColor: 0x3a6ab8, vest: 0x5a3418,
      sleeves: 0x3a6ab8, cuffs: 0x2e5aa0,
      bottom: 'pants', bottomColor: 0x9a8a78,
      belt: 0x2a1c14, buckle: 0xd8a838,
      shoes: 'low',
    },
    stats: { maxHealth: 90, power: 0.92, speed: 1.22, stamina: 115, defense: 0.9 },
    traits: { reach: 1.12, staminaRegen: 1.6 },
    special: { type: 'flurry', name: 'SCHNAUZER-SCHAUER', damage: 5, hits: 6, color: 0x6aa8ff, sound: 'alarm', face: 'surprised' },
    finisher: { type: 'goodNight', name: 'GUTE NACHT, MO' },
    winQuote: 'Mo-ment… schon vorbei? Dann leg ich mich wieder hin.',
  },
  {
    id: 'held',
    name: 'SUPER-Z',
    style: 'flink',
    colors: {
      skin: 0xe8b898, hair: 0xd8a868, eyes: 0x3a6ab8,
      shorts: 0xd02818, trim: 0xe8a830, gloves: 0xf0f0f0,
      boots: 0x3a6ab8, socks: 0xf0f0f0, tape: 0xe8e2d4, ink: 0x1c2430,
    },
    passive: 'Kleiner Held: schnell und wendig, aber leicht.',
    hairStyle: 'short',
    beard: 'none',
    build: { height: 0.8, width: 0.9, muscle: 0.8 },
    stats: { maxHealth: 85, power: 0.9, speed: 1.3, stamina: 110, defense: 0.85 },
    special: { type: 'uppercut', name: 'Z-HAKEN', damage: 20, color: 0xffc83a },
    finisher: { type: 'launcher', name: 'Z-BLITZ' },
    winQuote: 'Z wie Zack! Gewonnen!',
  },
  {
    id: 'wut',
    name: 'DICKKOPF-DIETER',
    style: 'zäh',
    colors: {
      skin: 0xe0a07a, hair: 0x8a3a10, eyes: 0x4a5a6a,
      shorts: 0x4a7ab0, trim: 0xf0f0f0, gloves: 0xe0a07a,
      boots: 0xf0f0f0, socks: 0xf0f0f0, tape: 0xe8e2d4, ink: 0x1c2430,
    },
    passive: 'Dickschädel: steckt viel ein, ist aber langsam.',
    hairStyle: 'curly',
    beard: 'none',
    build: { height: 0.93, width: 1.0, muscle: 1.0 },
    stats: { maxHealth: 110, power: 1.05, speed: 0.9, stamina: 100, defense: 1.15 },
    special: { type: 'uppercut', name: 'DICKKOPF', damage: 26, color: 0xff7a3a },
    finisher: { type: 'launcher', name: 'KOPFNUSS' },
    winQuote: 'Mit dem Kopf durch die Wand!',
  },
  {
    id: 'sweet',
    name: 'MR. SWEET',
    style: 'elegant',
    colors: {
      skin: 0xe8b090, hair: 0x2a1c14, eyes: 0x3a2a1a,
      shorts: 0x14141c, trim: 0xf0f0f4, gloves: 0xb01428,
      boots: 0x101014, socks: 0x101014, tape: 0xe8e2d4, ink: 0x1c2430,
    },
    passive: 'Gentleman: steckt als Schwergewicht im Anzug viel ein, aber ist nicht der Schnellste.',
    hairStyle: 'short',
    beard: 'none',
    build: { height: 1.0, width: 1.2, muscle: 0.9, belly: 1 },
    stats: { maxHealth: 120, power: 1.1, speed: 0.85, stamina: 100, defense: 1.1 },
    special: { type: 'flurry', name: 'ZUCKERSCHOCK', damage: 6, hits: 5, color: 0xff7ac8, sound: 'royal', face: 'smirk' },
    finisher: { type: 'launcher', name: 'SÜSSER ABGANG' },
    winQuote: 'Das war doch süß, oder?',
  },
  {
    id: 'wuerschtel',
    name: 'WÜRSCHTEL',
    style: 'zäh',
    colors: {
      skin: 0xe8b898, hair: 0x2a1c14, eyes: 0x4a5a3a,
      shorts: 0x14141c, trim: 0xe8f0ec, gloves: 0xf0f0f0,
      boots: 0xf0f0f0, socks: 0xf0f0f0, tape: 0xe8e2d4, ink: 0x1c2430,
    },
    passive: 'Gemütlicher Brocken mit Kappe: hält viel aus, ist aber kein Sprinter.',
    hairStyle: 'short',
    beard: 'none',
    build: { height: 0.9, width: 1.15, muscle: 0.9, belly: 1 },
    stats: { maxHealth: 115, power: 1.0, speed: 0.95, stamina: 105, defense: 1.05 },
    special: { type: 'belly', name: 'WURSTWUCHT', damage: 22, color: 0xff8a4a, face: 'angry' },
    finisher: { type: 'launcher', name: 'KAPPEN-KNALLER' },
    winQuote: 'Wurst gewonnen!',
  },
];

export const getCharacter = (id) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
