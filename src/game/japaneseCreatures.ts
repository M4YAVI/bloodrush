// src/game/japaneseCreatures.ts
// Zero-dependency enemy roster and special-ability cooldown helper for a 3D samurai game.

export type JapaneseCreatureId =
  | 'ronin'
  | 'ninja'
  | 'oni'
  | 'tengu'
  | 'kitsune'
  | 'jorogumo';

export type BloodKind = 'red' | 'green' | 'yellow' | 'purple';

export type JapaneseSpecialId =
  | 'parry'
  | 'smoke_blink'
  | 'shockwave'
  | 'swoop'
  | 'fire_orb'
  | 'web_shot';

export interface JapaneseSpecialDef {
  id: JapaneseSpecialId;
  /** Cooldown between special triggers (seconds). */
  cooldown: number;
  /** Maximum distance to player at which this special can trigger (m). */
  triggerRange: number;
  description: string;
}

export interface JapaneseCreatureColors {
  /** Base body / armor / fur hex color (0xRRGGBB). */
  primary: number;
  /** Secondary trim / robes / carapace hex color (0xRRGGBB). */
  secondary: number;
  /** Highlight / glow / mask / weapon accent hex color (0xRRGGBB). */
  accent: number;
}

export interface JapaneseCreature {
  id: JapaneseCreatureId;
  name: string;
  hp: number;
  /** Movement speed (m/s). */
  speed: number;
  /** Collision / hurtbox cylinder radius (m). */
  radius: number;
  /** Base melee or projectile damage. */
  damage: number;
  /** Preferred engagement range to start basic attacks (m). */
  attackRange: number;
  /** Minimum delay between basic attacks (seconds). */
  attackCooldown: number;
  /** Telegraph duration before basic attack deals damage or fires (seconds). */
  windupTime: number;
  /** Cruise altitude above ground (m). 0 for grounded foes, >0 for aerial foes. */
  flightAltitude: number;
  bloodKind: BloodKind;
  special: JapaneseSpecialDef;
  colors: JapaneseCreatureColors;
}

/** Per-instance runtime state for a creature's special ability. */
export interface JapaneseSpecialState {
  /** Remaining cooldown before the special can fire again (seconds). */
  cooldownTimer: number;
  /** Remaining duration of the currently executing special window (seconds). */
  activeTimer: number;
  /** Currently executing special ID, or null when idle. */
  activeSpecial: JapaneseSpecialId | null;
  /** Total times this enemy instance has triggered its special. */
  triggerCount: number;
}

/** Active window duration (seconds) after each special triggers. */
export const SPECIAL_ACTIVE_DURATIONS: Readonly<Record<JapaneseSpecialId, number>> = {
  parry: 0.65,
  smoke_blink: 0.25,
  shockwave: 0.6,
  swoop: 0.55,
  fire_orb: 0.4,
  web_shot: 0.35,
};

/** O(1) lookup table keyed by creature ID. */
export const JAPANESE_CREATURE_BY_ID: Readonly<
  Record<JapaneseCreatureId, JapaneseCreature>
> = {
  ronin: {
    id: 'ronin',
    name: 'Fallen Ronin',
    hp: 130,
    speed: 7.2,
    radius: 0.6,
    damage: 22,
    attackRange: 2.8,
    attackCooldown: 1.15,
    windupTime: 0.32,
    flightAltitude: 0,
    bloodKind: 'red',
    special: {
      id: 'parry',
      cooldown: 4.5,
      triggerRange: 4.2,
      description:
        'Raises katana in a brief guard stance to parry incoming strikes and counter with a fast lunge slash.',
    },
    colors: {
      primary: 0x262936, // dark indigo lacquered armor
      secondary: 0x8f1d2c, // crimson haori & cords
      accent: 0xd9c28c, // pale brass tsuba & trim
    },
  },

  ninja: {
    id: 'ninja',
    name: 'Shadow Shinobi',
    hp: 85,
    speed: 9.4,
    radius: 0.5,
    damage: 15,
    attackRange: 11.5,
    attackCooldown: 1.25,
    windupTime: 0.24,
    flightAltitude: 0,
    bloodKind: 'red',
    special: {
      id: 'smoke_blink',
      cooldown: 5.5,
      triggerRange: 10.0,
      description:
        'Drops a smoke bomb and blinks behind the player to follow up with close-range shurikens.',
    },
    colors: {
      primary: 0x1a1c22, // charcoal shinobi garb
      secondary: 0x3b3f4f, // slate bindings & hood
      accent: 0x62d2a2, // jade sash & eye glint
    },
  },

  oni: {
    id: 'oni',
    name: 'Iron Oni',
    hp: 320,
    speed: 4.6,
    radius: 1.25,
    damage: 40,
    attackRange: 3.8,
    attackCooldown: 2.1,
    windupTime: 0.68,
    flightAltitude: 0,
    bloodKind: 'purple',
    special: {
      id: 'shockwave',
      cooldown: 6.0,
      triggerRange: 6.5,
      description:
        'Slams its iron kanabō into the ground, unleashing a heavy radial shockwave.',
    },
    colors: {
      primary: 0x9e2323, // crimson demon hide
      secondary: 0x2b2628, // blackened iron & hide wrap
      accent: 0xd8a648, // gilded horns & club studs
    },
  },

  tengu: {
    id: 'tengu',
    name: 'Storm Tengu',
    hp: 145,
    speed: 10.2,
    radius: 0.85,
    damage: 20,
    attackRange: 13.0,
    attackCooldown: 1.5,
    windupTime: 0.38,
    flightAltitude: 7.5,
    bloodKind: 'red',
    special: {
      id: 'swoop',
      cooldown: 4.8,
      triggerRange: 16.0,
      description:
        'Folds wings for a high-speed aerial swoop dash followed by a wind-feather volley.',
    },
    colors: {
      primary: 0x1e1d26, // obsidian crow plumage
      secondary: 0xb82e24, // vermilion mask & sash
      accent: 0xf2e9dc, // bone-white feathers & talons
    },
  },

  kitsune: {
    id: 'kitsune',
    name: 'Nine-Tail Kitsune',
    hp: 120,
    speed: 10.8,
    radius: 0.65,
    damage: 18,
    attackRange: 10.5,
    attackCooldown: 1.4,
    windupTime: 0.34,
    flightAltitude: 0,
    bloodKind: 'yellow',
    special: {
      id: 'fire_orb',
      cooldown: 4.2,
      triggerRange: 14.0,
      description:
        'Darts in a sharp zig-zag and spawns glowing kitsunebi spirit-fire orbs.',
    },
    colors: {
      primary: 0xf5efe6, // ivory spirit fur
      secondary: 0xd94f2b, // shrine vermilion markings
      accent: 0x45f0df, // spectral cyan fox-fire
    },
  },

  jorogumo: {
    id: 'jorogumo',
    name: 'Jorōgumo',
    hp: 210,
    speed: 6.4,
    radius: 1.1,
    damage: 26,
    attackRange: 4.2,
    attackCooldown: 1.55,
    windupTime: 0.45,
    flightAltitude: 0,
    bloodKind: 'green',
    special: {
      id: 'web_shot',
      cooldown: 5.0,
      triggerRange: 13.5,
      description:
        'Spits a sticky silk web projectile that slows movement and hampers jetpack momentum.',
    },
    colors: {
      primary: 0x201829, // obsidian chitin
      secondary: 0x7b2cbf, // venomous violet markings
      accent: 0xb8e64c, // toxic chartreuse eyes & silk
    },
  },
};

/** Ordered roster array of all 6 Japanese enemy archetypes. */
export const JAPANESE_CREATURES: readonly JapaneseCreature[] = [
  JAPANESE_CREATURE_BY_ID.ronin,
  JAPANESE_CREATURE_BY_ID.ninja,
  JAPANESE_CREATURE_BY_ID.oni,
  JAPANESE_CREATURE_BY_ID.tengu,
  JAPANESE_CREATURE_BY_ID.kitsune,
  JAPANESE_CREATURE_BY_ID.jorogumo,
];

/** Creates an initial special-ability runtime state (optionally staggered on spawn). */
export function createJapaneseSpecialState(
  initialCooldown = 0
): JapaneseSpecialState {
  return {
    cooldownTimer: Math.max(0, initialCooldown),
    activeTimer: 0,
    activeSpecial: null,
    triggerCount: 0,
  };
}

/**
 * Advances special-ability timers and triggers the creature's signature special
 * when off cooldown and within `creature.special.triggerRange`.
 *
 * Returns the triggered special ID on the activation frame, or `null` otherwise.
 */
export function updateJapaneseSpecial(
  creature: Readonly<JapaneseCreature>,
  state: JapaneseSpecialState,
  distToPlayer: number,
  dt: number
): JapaneseSpecialId | null {
  const safeDt = dt > 0 ? Math.min(dt, 0.1) : 0;
  if (safeDt === 0) return null;

  if (state.cooldownTimer > 0) {
    state.cooldownTimer = Math.max(0, state.cooldownTimer - safeDt);
  }
  if (state.activeTimer > 0) {
    state.activeTimer = Math.max(0, state.activeTimer - safeDt);
    if (state.activeTimer === 0) {
      state.activeSpecial = null;
    }
  }

  if (
    state.cooldownTimer > 0 ||
    state.activeTimer > 0 ||
    !Number.isFinite(distToPlayer) ||
    distToPlayer < 0 ||
    distToPlayer > creature.special.triggerRange
  ) {
    return null;
  }

  const specialId = creature.special.id;
  state.cooldownTimer = creature.special.cooldown;
  state.activeTimer = SPECIAL_ACTIVE_DURATIONS[specialId];
  state.activeSpecial = specialId;
  state.triggerCount += 1;

  return specialId;
}
