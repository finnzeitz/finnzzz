/**
 * Computer-Gegner. Füllt jedes Frame `fighter.input` – genau wie der Spieler
 * über die Touch-Buttons. Reagiert mit Verzögerung (reaction) auf Angriffe:
 * blockt, weicht aus oder kontert.
 */
export const DIFFICULTIES = {
  leicht: { label: 'LEICHT', reaction: 0.42, block: 0.22, dodge: 0.06, counter: 0.2, attackRate: 0.75, combo: 0.1, special: 0.15, strafe: 0.3 },
  mittel: { label: 'MITTEL', reaction: 0.26, block: 0.45, dodge: 0.2, counter: 0.45, attackRate: 1.15, combo: 0.3, special: 0.4, strafe: 0.5 },
  schwer: { label: 'SCHWER', reaction: 0.16, block: 0.5, dodge: 0.32, counter: 0.8, attackRate: 1.6, combo: 0.55, special: 0.8, strafe: 0.7 },
};

const rand = (a, b) => a + Math.random() * (b - a);

export class AIController {
  constructor(fighter, difficulty = 'mittel') {
    this.f = fighter;
    this.cfg = DIFFICULTIES[difficulty] ?? DIFFICULTIES.mittel;
    this.reset();
  }

  reset() {
    this.attackCooldown = rand(0.6, 1.2);
    this.strafeDir = 0;
    this.strafeT = 0;
    this.blockHold = 0;
    this.retreatT = 0;
    this.pending = null;      // geplante Reaktion { t, action }
    this.lastOppState = 'idle';
    this.comboQueue = [];
  }

  update(dt) {
    const f = this.f;
    const opp = f.opponent;
    const cfg = this.cfg;
    const inp = f.input;
    inp.action = null;
    if (f.isKO || opp.isKO || f.state === 'victory' || f.state === 'scripted') {
      inp.moveX = 0; inp.moveY = 0; inp.block = false;
      return;
    }

    const dist = f.pos.distanceTo(opp.pos);
    const reach = 1.6 * (f.traits.reach ?? 1);
    const inRange = dist < reach + 0.1;
    const oppReach = 1.65 * (opp.traits.reach ?? 1);

    // --- 1. Auf Angriffe des Spielers reagieren (mit Reaktionszeit) ---
    const oppState = opp.state;
    if (oppState === 'windup' && this.lastOppState !== 'windup' && inRange) {
      const heavy = opp.attackType !== 'jab';
      const r = Math.random();
      let action = null;
      if (r < cfg.dodge * (heavy ? 1.3 : 0.8)) action = 'dodge';
      else if (r < cfg.dodge + cfg.block) action = 'block';
      // Bei schnellen Jabs ist die Reaktion schwieriger
      const delay = cfg.reaction * rand(0.7, 1.3);
      const windup = (opp.attack?.windup ?? 0.1) / opp.stats.speed;
      if (action && delay < windup + 0.12) this.pending = { t: delay, action };
    }
    // Spieler hat danebengeschlagen / erholt sich -> Konterchance
    if (oppState === 'recovery' && this.lastOppState !== 'recovery' && inRange && Math.random() < cfg.counter) {
      this.pending = { t: cfg.reaction * 0.6, action: Math.random() < 0.55 ? 'hook' : 'jab' };
    }
    this.lastOppState = oppState;

    if (this.pending) {
      this.pending.t -= dt;
      if (this.pending.t <= 0) {
        const a = this.pending.action;
        this.pending = null;
        if (a === 'block') this.blockHold = rand(0.35, 0.7);
        else inp.action = a;
      }
    }

    // Konterfenster nach erfolgreichem Ausweichen sofort nutzen
    if (f.counterT > 0 && f.canAct && Math.random() < cfg.counter * dt * 20) {
      inp.action = Math.random() < 0.6 ? 'hook' : 'jab';
    }

    // --- 2. Blocken ---
    if (this.blockHold > 0) this.blockHold -= dt;
    inp.block = this.blockHold > 0;

    // --- 3. Eigene Angriffe ---
    this.attackCooldown -= dt;
    if (this.comboQueue.length && f.canAct) {
      inp.action = this.comboQueue.shift();
    } else if (this.attackCooldown <= 0 && inRange && f.canAct && !inp.block) {
      const tiredness = f.stamina / f.stats.stamina;
      if (tiredness > 0.25 || Math.random() < 0.2) {
        if (f.specialReady && Math.random() < cfg.special) {
          inp.action = 'special';
        } else {
          // gegen Blocker eher Haken, sonst Jabs
          const hookChance = opp.isBlocking ? 0.55 : 0.3;
          inp.action = Math.random() < hookChance ? 'hook' : 'jab';
          if (Math.random() < cfg.combo) {
            this.comboQueue = Math.random() < 0.5 ? ['jab'] : ['hook'];
          }
        }
      }
      this.attackCooldown = rand(0.6, 1.4) / cfg.attackRate;
    }
    // Spieler ist wehrlos (Treffer-Stun) -> nachsetzen
    if (opp.state === 'hitstun' && f.canAct && inRange && Math.random() < cfg.combo * dt * 8) {
      inp.action = 'jab';
    }

    // --- 4. Bewegung: Abstand steuern + seitwärts kreisen ---
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = rand(0.5, 1.5);
      const r = Math.random();
      this.strafeDir = r < cfg.strafe ? (Math.random() < 0.5 ? -1 : 1) : 0;
      // Zurückweichen bei wenig Ausdauer oder zufällig (Gegner herauslocken)
      const tired = f.stamina / f.stats.stamina < 0.3;
      this.retreatT = tired || Math.random() < 0.15 ? rand(0.4, 0.9) : 0;
    }
    if (this.retreatT > 0) this.retreatT -= dt;
    let wantY = 0;
    if (this.retreatT > 0 && dist < oppReach + 0.4) wantY = -0.8;
    else if (dist > reach - 0.15) wantY = Math.min(1, (dist - (reach - 0.25)) * 2);   // rangehen
    else if (dist < 1.1) wantY = -0.5;                                                  // zu nah
    inp.moveY = wantY;
    inp.moveX = this.strafeDir;
    // Seitschritt-Ausweichen: Richtung vorgeben
    if (inp.action === 'dodge') inp.moveX = Math.random() < 0.5 ? -1 : 1;
  }
}
