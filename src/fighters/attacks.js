/**
 * Schlag-Daten. Zeiten in Sekunden (werden durch speed des Boxers geteilt).
 * reach  = Reichweite (Abstand der Körpermitten)
 * arc    = erlaubter Winkel (rad) zwischen Blickrichtung und Gegner
 * hitstop/shake = Treffer-Feedback
 */
export const ATTACKS = {
  jab: {
    hand: 'L', windup: 0.09, active: 0.08, recovery: 0.16,
    damage: 5, stamina: 7, reach: 1.7, arc: 0.42,
    hitstun: 0.24, knockback: 0.12, hitstop: 0.05, shake: 0.06,
    chip: 0.1, guardDrain: 6, meterGain: 0.06,
  },
  hook: {
    hand: 'R', windup: 0.22, active: 0.1, recovery: 0.32,
    damage: 11, stamina: 14, reach: 1.55, arc: 0.6,
    hitstun: 0.4, knockback: 0.28, hitstop: 0.09, shake: 0.14,
    chip: 0.15, guardDrain: 16, meterGain: 0.12,
  },
  special: {
    hand: 'R', windup: 0.42, active: 0.13, recovery: 0.55,
    damage: 24, stamina: 0, reach: 1.85, arc: 0.7,
    hitstun: 0.75, knockback: 0.9, hitstop: 0.2, shake: 0.35,
    chip: 0.45, guardDrain: 60, meterGain: 0,
  },
};

export const DODGE = { duration: 0.36, invulnStart: 0.02, invulnEnd: 0.3, stamina: 9, counterWindow: 0.7, counterBonus: 1.5 };

/**
 * Spezialschlag-Typen. Ein Charakter wählt in characters.js `special.type`
 * und kann jeden Wert überschreiben.
 *  uppercut: ein einzelner, sehr harter Aufwärtshaken
 *  belly:    Körper-Ramme: durchbricht jede Deckung, schleudert weit zurück
 *  flurry:   Schlaghagel aus mehreren schnellen Treffern (hits)
 */
export const SPECIALS = {
  uppercut: { style: 'uppercut' },
  belly: {
    style: 'belly', windup: 0.5, active: 0.16, recovery: 0.6,
    damage: 22, reach: 1.75, arc: 0.9, knockback: 2.4, hitstun: 0.9,
    guardBreak: true, hitstop: 0.24, shake: 0.5,
  },
  flurry: {
    style: 'flurry', windup: 0.28, active: 0.6, recovery: 0.45, hits: 6,
    damage: 5, reach: 1.85, arc: 0.65, knockback: 0.05, hitstun: 0.3,
    hitstop: 0.04, shake: 0.08, chip: 0.3, guardDrain: 10,
  },
};
