import type { Look, Stain } from './draw';
import type { GunSfxKind } from './audio';

export type WeaponId = 0 | 1 | 2 | 3 | 4;

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  short: string;
  melee: boolean;
  sfx?: GunSfxKind;
  mag: number;
  startRes: number;
  pickupAmt: number;
  fireCD: number;
  reloadDur: number;
  auto: boolean;
  pellets: number;
  spread: number;
  speed: number;
  dmg: number;
  pierce: number;
  recoilKick: number;
  shake: number;
  noise: number;
  pitchKick: number;
  speedMul: number;
  dismemberChance: number;
}

export const WEAPONS: readonly WeaponSpec[] = [
  {
    id: 0,
    name: 'KATANA',
    short: 'KATANA',
    melee: true,
    mag: 0,
    startRes: 0,
    pickupAmt: 0,
    fireCD: 0,
    reloadDur: 0,
    auto: false,
    pellets: 0,
    spread: 0,
    speed: 0,
    dmg: 30,
    pierce: 0,
    recoilKick: 0,
    shake: 0,
    noise: 280,
    pitchKick: 0,
    speedMul: 1,
    dismemberChance: 0.72,
  },
  {
    id: 1,
    name: '9MM PISTOL',
    short: '9MM',
    melee: false,
    sfx: 'pistol',
    mag: 12,
    startRes: 48,
    pickupAmt: 12,
    fireCD: 0.19,
    reloadDur: 1.25,
    auto: false,
    pellets: 1,
    spread: 0.016,
    speed: 2300,
    dmg: 38,
    pierce: 1,
    recoilKick: 55,
    shake: 5,
    noise: 1050,
    pitchKick: 0.014,
    speedMul: 0.96,
    dismemberChance: 0.35,
  },
  {
    id: 2,
    name: '12G SHOTGUN',
    short: '12G',
    melee: false,
    sfx: 'shotgun',
    mag: 6,
    startRes: 24,
    pickupAmt: 6,
    fireCD: 0.68,
    reloadDur: 1.75,
    auto: false,
    pellets: 8,
    spread: 0.135,
    speed: 2050,
    dmg: 24,
    pierce: 1,
    recoilKick: 170,
    shake: 13,
    noise: 1550,
    pitchKick: 0.036,
    speedMul: 0.9,
    dismemberChance: 0.92,
  },
  {
    id: 3,
    name: 'AK-47 RIFLE',
    short: 'AK-47',
    melee: false,
    sfx: 'rifle',
    mag: 30,
    startRes: 90,
    pickupAmt: 30,
    fireCD: 0.1,
    reloadDur: 1.65,
    auto: true,
    pellets: 1,
    spread: 0.032,
    speed: 2650,
    dmg: 34,
    pierce: 1,
    recoilKick: 72,
    shake: 6.5,
    noise: 1450,
    pitchKick: 0.016,
    speedMul: 0.89,
    dismemberChance: 0.48,
  },
  {
    id: 4,
    name: 'MOSIN SNIPER',
    short: 'SNIPER',
    melee: false,
    sfx: 'sniper',
    mag: 5,
    startRes: 20,
    pickupAmt: 5,
    fireCD: 0.85,
    reloadDur: 2.0,
    auto: false,
    pellets: 1,
    spread: 0.003,
    speed: 3600,
    dmg: 145,
    pierce: 3,
    recoilKick: 210,
    shake: 15,
    noise: 1900,
    pitchKick: 0.045,
    speedMul: 0.85,
    dismemberChance: 1.0,
  },
];

export interface Settings {
  blood: number; // intensity multiplier
  liquid: boolean; // gooey liquid shader on airborne blood
  shake: number; // 0..1.5
  volume: number; // 0..1
  darkness: number; // 0..1
}

export type Status = 'menu' | 'playing' | 'paused' | 'dead' | 'won';

export interface Stats {
  status: Status;
  kills: number;
  time: number;
  litres: number;
  dodges: number;
  perfect: number;
}

export interface Wound {
  x: number;
  y: number;
  t: number;
  total: number;
  beat: number;
  power: number;
}

export type EnemyType = 'walker' | 'runner' | 'brute';
export type EnemyState = 'idle' | 'chase' | 'windup' | 'strike' | 'recover' | 'stagger';
export type LimbKind = 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'torso';

export interface LostParts {
  head: boolean;
  armL: boolean;
  armR: boolean;
  legL: boolean;
  legR: boolean;
  bisected: boolean;
}

export interface SeveredPart {
  kind: LimbKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ang: number;
  vAng: number;
  look: Look;
  life: number;
  bounced: number;
  bleedT: number;
  settled: boolean;
  bloodCoat: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  r: number;
  hp: number;
  maxHp: number;
  ang: number;
  headAng: number;
  state: EnemyState;
  stateT: number;
  speed: number;
  dmg: number;
  reach: number;
  windup: number;
  lunge: number;
  sight: number;
  mass: number;
  look: Look;
  step: number;
  move: number;
  stains: Stain[];
  wounds: Wound[];
  dead: boolean;
  deadT: number;
  deadAng: number;
  flash: number;
  stagger: number;
  aggro: boolean;
  tx: number;
  ty: number;
  seeT: number;
  canSee: boolean;
  lostT: number;
  wanderA: number;
  wanderT: number;
  idleMove: boolean;
  stuck: number;
  side: number;
  sideT: number;
  groanT: number;
  hitDone: boolean;
  perfectGiven: boolean;
  cool: number;
  soak: number;
  headSnap: number;
  snapDir: number;
  feet: number;
  lastStep: number;
  lost: LostParts;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  ang: number;
  headAng: number;
  aim: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  exhausted: boolean;
  staminaDelay: number;
  weapon: WeaponId;
  lastGun: Exclude<WeaponId, 0>;
  mag: [number, number, number, number, number];
  res: [number, number, number, number, number];
  ammo: number;
  reserve: number;
  reloadT: number;
  reloadDur: number;
  fireCD: number;
  recoil: number;
  // dodge
  rolling: boolean;
  rollT: number;
  rollDx: number;
  rollDy: number;
  rollAng: number;
  rollCool: number;
  dodgeBuf: number;
  counterT: number;
  // melee
  atkT: number;
  atkDur: number;
  atkIdx: number;
  atkHit: Set<number>;
  atkPrev: number;
  atkBuf: number;
  comboT: number;
  swished: boolean;
  slammed: boolean;
  z: number;
  lx: number;
  ly: number;
  blade: number;
  // state
  invuln: number;
  stagger: number;
  step: number;
  stepDist: number;
  lastStep: number;
  moveAmt: number;
  stains: Stain[];
  wounds: Wound[];
  bloodiness: number;
  feet: number;
  dead: boolean;
  deadT: number;
  deadAng: number;
  look: Look;
  frozen: boolean;
}

export interface Pickup {
  x: number;
  y: number;
  kind: 'med' | 'bandage' | 'ammo';
  t: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  pierce: number;
  weapon: WeaponId;
  hitIds: Set<number>;
}

export interface Fx {
  kind: 'dust' | 'spark' | 'casing' | 'smoke' | 'debris' | 'ring';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  max: number;
  rot: number;
}

export interface Floater {
  text: string;
  sub: string;
  t: number;
  max: number;
  col: string;
}
