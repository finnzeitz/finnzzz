/**
 * Macht aus den Rohwerten eines Charakters gut lesbare Balken (0..1)
 * für die Charakterauswahl: Kraft, Tempo, Ausdauer, Leben, Deckung, Reichweite.
 */
const range = (v, min, max) => Math.max(0.1, Math.min(1, (v - min) / (max - min)));

export function ratings(def) {
  const s = def.stats;
  const t = def.traits ?? {};
  return [
    { label: 'KRAFT', value: range(s.power, 0.75, 1.3) },
    { label: 'TEMPO', value: range(s.speed, 0.7, 1.25) },
    { label: 'AUSDAUER', value: range(s.stamina * (t.staminaRegen ?? 1), 80, 190) },
    { label: 'LEBEN', value: range(s.maxHealth, 80, 145) },
    { label: 'DECKUNG', value: range(s.defense, 0.8, 1.3) },
    { label: 'REICHWEITE', value: range((t.reach ?? 1) * def.build.height, 0.95, 1.22) },
  ];
}
