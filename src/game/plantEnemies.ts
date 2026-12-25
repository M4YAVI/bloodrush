// plantEnemies.ts
// Distances are world units, times are seconds, colors are 0xRRGGBB.

export type PlantEnemyId =
  | 'treant'
  | 'vine_stalker'
  | 'flytrap'
  | 'thorn_archer'
  | 'spore_shroom'
  | 'sakura_guardian';

export type PlantBloodKind = 'green' | 'yellow' | 'purple';

export type PlantWeakness = 'fire' | 'slash' | 'ice' | 'explosive';

export type PlantSpecialId =
  | 'root_slam'
  | 'vine_pull'
  | 'acid_spit'
  | 'thorn_volley'
  | 'spore_burst'
  | 'petal_storm';

export type PlantSpecialTrigger = PlantSpecialId | null;

export interface PlantSpecial {
  readonly id: PlantSpecialId;
  readonly cooldown: number;
  /**
   * 'range' specials start when the player is within this distance.
   * 'reactive' specials ignore it as a gate; use it as the full cloud radius.
   */
  readonly triggerRange: number;
  readonly description: string;
  /** 'range': fires by proximity. 'reactive': fires when hit or killed. */
  readonly activation: 'range' | 'reactive';
  /** Whether the special should damage a player who is flying. */
  readonly hitsAirborne: boolean;
}

export interface PlantColors {
  readonly bark: number;
  readonly leaf: number;
  readonly accent: number;
}

export interface PlantEnemy {
  readonly id: PlantEnemyId;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  /** Basic attack damage. */
  readonly damage: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  /** Telegraph time, also used by 'range' specials. */
  readonly windupTime: number;
  /** Hover height; 0 means grounded. */
  readonly flightAltitude: number;
  readonly bloodKind: PlantBloodKind;
  readonly weaknesses: readonly PlantWeakness[];
  readonly special: PlantSpecial;
  readonly colors: PlantColors;
  readonly isMiniBoss: boolean;
}

export const PLANT_ENEMIES: Readonly<Record<PlantEnemyId, PlantEnemy>> = {
  treant: {
    id: 'treant',
    name: 'Ancient Treant',
    hp: 320,
    speed: 1.6,
    radius: 1.5,
    damage: 32,
    attackRange: 3.2,
    attackCooldown: 2.6,
    windupTime: 0.9,
    flightAltitude: 0,
    bloodKind: 'yellow',
    weaknesses: ['fire', 'explosive'],
    special: {
      id: 'root_slam',
      cooldown: 7,
      triggerRange: 7,
      description:
        'Slams its roots down, sending out a heavy ground shockwave. Fly to avoid it.',
      activation: 'range',
      hitsAirborne: false,
    },
    colors: { bark: 0x4a3524, leaf: 0x3f6b2a, accent: 0xd9a441 },
    isMiniBoss: false,
  },

  vine_stalker: {
    id: 'vine_stalker',
    name: 'Vine Stalker',
    hp: 95,
    speed: 4.4,
    radius: 0.7,
    damage: 14,
    attackRange: 4.5,
    attackCooldown: 1.6,
    windupTime: 0.4,
    flightAltitude: 0,
    bloodKind: 'green',
    weaknesses: ['slash', 'fire'],
    special: {
      id: 'vine_pull',
      cooldown: 5.5,
      triggerRange: 12,
      description:
        'Lashes out a long vine that drags the player closer and briefly slows them.',
      activation: 'range',
      hitsAirborne: true,
    },
    colors: { bark: 0x2f3d1f, leaf: 0x4f8f2f, accent: 0xa6e34b },
    isMiniBoss: false,
  },

  flytrap: {
    id: 'flytrap',
    name: 'Giant Flytrap',
    hp: 170,
    speed: 0.8,
    radius: 1.2,
    damage: 28,
    attackRange: 3.5,
    attackCooldown: 2,
    windupTime: 0.55,
    flightAltitude: 0,
    bloodKind: 'green',
    weaknesses: ['ice', 'slash'],
    special: {
      id: 'acid_spit',
      cooldown: 4.5,
      triggerRange: 11,
      description:
        'Spits an arcing glob of acid that leaves a corrosive puddle on landing.',
      activation: 'range',
      hitsAirborne: true,
    },
    colors: { bark: 0x3b5a26, leaf: 0x6fae3a, accent: 0xd12f55 },
    isMiniBoss: false,
  },

  thorn_archer: {
    id: 'thorn_archer',
    name: 'Thorn Archer',
    hp: 80,
    speed: 2.6,
    radius: 0.8,
    damage: 11,
    attackRange: 15,
    attackCooldown: 1.8,
    windupTime: 0.5,
    flightAltitude: 0,
    bloodKind: 'purple',
    weaknesses: ['fire', 'slash'],
    special: {
      id: 'thorn_volley',
      cooldown: 5,
      triggerRange: 20,
      description:
        'Fires a fan of sharp thorns that tracks upward to hit jetpack players.',
      activation: 'range',
      hitsAirborne: true,
    },
    colors: { bark: 0x4b2e39, leaf: 0x55702f, accent: 0xb8336a },
    isMiniBoss: false,
  },

  spore_shroom: {
    id: 'spore_shroom',
    name: 'Spore Shroom',
    hp: 65,
    speed: 2,
    radius: 0.75,
    damage: 9,
    attackRange: 1.8,
    attackCooldown: 1.7,
    windupTime: 0.45,
    flightAltitude: 0,
    bloodKind: 'purple',
    weaknesses: ['fire', 'ice'],
    special: {
      id: 'spore_burst',
      cooldown: 3.5,
      triggerRange: 5,
      description:
        'Releases an expanding poison cloud when hit, and always once on death.',
      activation: 'reactive',
      hitsAirborne: true,
    },
    colors: { bark: 0xd8c9a8, leaf: 0x7a3fa0, accent: 0xc6f04d },
    isMiniBoss: false,
  },

  sakura_guardian: {
    id: 'sakura_guardian',
    name: 'Corrupted Sakura Guardian',
    hp: 950,
    speed: 1.9,
    radius: 2.2,
    damage: 38, // Basic attack: falling branch slam.
    attackRange: 5.5,
    attackCooldown: 2.4,
    windupTime: 0.8,
    flightAltitude: 0,
    bloodKind: 'purple',
    weaknesses: ['fire'],
    special: {
      id: 'petal_storm',
      cooldown: 9,
      triggerRange: 18,
      description:
        'Summons roaming petal whirlwinds while corrupted branches crash down around the player.',
      activation: 'range',
      hitsAirborne: true,
    },
    colors: { bark: 0x35212b, leaf: 0xf4a6c4, accent: 0x9b1f5c },
    isMiniBoss: true,
  },
};

/** Mutable per-instance state. Create one for every spawned enemy. */
export interface PlantSpecialState {
  cooldownRemaining: number;
  /** Seconds left in the telegraph, or null when not winding up. */
  windupRemaining: number | null;
  /** Set to true when the enemy takes damage; the helper clears it. */
  wasHit: boolean;
  /** Set to true when the enemy's HP reaches 0. */
  isDead: boolean;
  /** Managed by the helper so death effects fire only once. */
  deathHandled: boolean;
}

export function createPlantSpecialState(initialDelay = 1): PlantSpecialState {
  return {
    cooldownRemaining: Math.max(0, initialDelay),
    windupRemaining: null,
    wasHit: false,
    isDead: false,
    deathHandled: false,
  };
}

/**
 * Advances an enemy's special and returns its id on the frame it fires.
 * Mutates `state`. Call once per frame, including at least once after death.
 *
 * Once a windup starts it always completes, so the player can dodge out of it.
 */
export function updatePlantSpecial(
  enemy: PlantEnemy,
  state: PlantSpecialState,
  distToPlayer: number,
  dt: number,
): PlantSpecialTrigger {
  const { special } = enemy;
  const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;

  const wasHit = state.wasHit;
  state.wasHit = false;

  if (state.isDead) {
    state.windupRemaining = null;
    if (state.deathHandled) return null;
    state.deathHandled = true;
    return special.activation === 'reactive' ? special.id : null;
  }

  state.cooldownRemaining = Math.max(0, state.cooldownRemaining - step);

  if (special.activation === 'reactive') {
    if (!wasHit || state.cooldownRemaining > 0) return null;
    state.cooldownRemaining = special.cooldown;
    return special.id;
  }

  if (state.windupRemaining !== null) {
    state.windupRemaining -= step;
    if (state.windupRemaining > 0) return null;
    state.windupRemaining = null;
    state.cooldownRemaining = special.cooldown;
    return special.id;
  }

  if (state.cooldownRemaining <= 0 && distToPlayer <= special.triggerRange) {
    state.windupRemaining = enemy.windupTime;
  }

  return null;
}
