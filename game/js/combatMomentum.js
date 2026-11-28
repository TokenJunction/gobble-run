// Combat timing: the parry window, its perfect core, the heat it banks, and the style rank that
// decays when you coast. Deterministic and dependency-free, so the game stays offline and the same
// inputs always produce the same numbers.

export const PARRY_WINDOW = 0.32; // how long a parry stays open
export const PERFECT_WINDOW = 0.14; // the first slice of it, which is the one that pays
export const PARRY_COOLDOWN = 0.55;
export const HEAT_MAX = 100;
export const OVERDRIVE_TIME = 6;

const RANKS = [
  { at: 16, rank: 'S' },
  { at: 11, rank: 'A' },
  { at: 6, rank: 'B' },
  { at: 3, rank: 'C' },
];

export class CombatMomentumController {
  constructor() {
    this.heat = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.parryTimer = 0;
    this.parryMax = PARRY_WINDOW;
    this.parryCooldown = 0;
    this.hitstopTimer = 0;
    this.overdriveTimer = 0;
  }

  reset() {
    this.heat = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.parryTimer = 0;
    this.parryMax = PARRY_WINDOW;
    this.parryCooldown = 0;
    this.hitstopTimer = 0;
    this.overdriveTimer = 0;
  }

  get parryArmed() {
    return this.parryTimer > 0;
  }

  /** The perfect core of the window is its first 140 ms. */
  get perfectArmed() {
    return this.parryTimer > this.parryMax - PERFECT_WINDOW;
  }

  get overdrive() {
    return this.overdriveTimer > 0;
  }

  get rank() {
    for (const step of RANKS) {
      if (this.combo >= step.at) return step.rank;
    }
    return 'D';
  }

  /** `spread` widens the whole window, and the perfect core moves with it. */
  triggerParry(spread = 1) {
    if (this.parryCooldown > 0) return false;
    this.parryMax = PARRY_WINDOW * Math.max(1, spread);
    this.parryTimer = this.parryMax;
    this.parryCooldown = PARRY_COOLDOWN;
    return true;
  }

  /**
   * Resolves a blade that reached Kip while the parry was open. A hit with no window burns heat and
   * drops the rank; a covered hit returns a deflection speed and what it pays.
   */
  resolveIncomingHit() {
    if (this.parryTimer <= 0) {
      this.combo = 0;
      this.comboTimer = 0;
      this.heat = Math.max(0, this.heat - 25);
      return { outcome: 'hit', speed: 0, points: 0 };
    }

    const perfect = this.perfectArmed;
    this.parryTimer = 0;
    this.combo += perfect ? 2 : 1;
    this.comboTimer = perfect ? 4.5 : 4;
    this.heat = Math.min(HEAT_MAX, this.heat + (perfect ? 22 : 10));
    this.hitstopTimer = perfect ? 0.038 : 0.018;

    return {
      outcome: perfect ? 'perfect' : 'parry',
      speed: perfect ? 2.5 : 1.45,
      points: perfect ? 240 : 120,
      rank: this.rank,
      dashReset: perfect,
    };
  }

  /** A blade that lands breaks the streak and burns the heat the chase had banked. */
  breakCombo() {
    this.combo = 0;
    this.comboTimer = 0;
    this.heat = Math.max(0, this.heat - 25);
  }

  /** A miss that was covered still pays a little: the window was open, the blade was not there. */
  rewardCloseCall() {
    this.combo += 1;
    this.comboTimer = 4;
    this.heat = Math.min(HEAT_MAX, this.heat + 8);
    return this.rank;
  }

  startOverdrive() {
    this.overdriveTimer = OVERDRIVE_TIME;
    this.heat = HEAT_MAX;
  }

  step(dt) {
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);

    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
      if (this.overdriveTimer === 0) this.heat = 40;
    } else if (this.heat > 0) {
      this.heat = Math.max(0, this.heat - 3.5 * dt);
    }

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }
  }

  /** Where a shooter should aim to meet a moving target, normalised. */
  static computeLeadVector(shooter, target, targetVel, projectileSpeed) {
    const dx = target.x - shooter.x;
    const dy = target.y - shooter.y;
    const dz = target.z - shooter.z;
    const distance = Math.hypot(dx, dy, dz) || 1;
    const time = Math.min(0.85, distance / Math.max(1, projectileSpeed));
    const px = target.x + (targetVel.x || 0) * time - shooter.x;
    const py = target.y + (targetVel.y || 0) * time - shooter.y;
    const pz = target.z + (targetVel.z || 0) * time - shooter.z;
    const length = Math.hypot(px, py, pz) || 1;
    return { x: px / length, y: py / length, z: pz / length, time };
  }
}
