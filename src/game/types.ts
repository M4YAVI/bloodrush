import type { Look, Stain } from './draw';
import type { GunSfxKind } from './audio';
import type { CutPlane } from './anatomy';
import type { BloodKind } from './blood';

export type PlanetId = 'battleworld' | 'earth';
export type WeaponId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type BombKind = 'he' | 'flash' | 'smoke' | 'molotov' | 'c4';

export interface BombSpec {
  kind: BombKind;
  name: string;
  short: string;
  key: string;
  price: number;
  maxCarry: number;
  color: string;
  desc: string;
}

export const BOMB_SPECS: readonly BombSpec[] = [
  { kind: 'he', name: 'HE GRENADE', short: 'HE', key: 'Z', price: 300, maxCarry: 4, color: '#ff6438', desc: 'High-explosive frag blast' },
  { kind: 'flash', name: 'FLASHBANG', short: 'FL', key: 'X', price: 200, maxCarry: 4, color: '#e6f6ff', desc: 'Blinds & stuns enemies' },
  { kind: 'smoke', name: 'SMOKE BOMB', short: 'SMK', key: 'C', price: 300, maxCarry: 3, color: '#94a3b8', desc: 'Thick sight-blocking cloud' },
  { kind: 'molotov', name: 'MOLOTOV', short: 'MOL', key: '', price: 400, maxCarry: 3, color: '#ff9d2e', desc: 'Burning fire pool area' },
  { kind: 'c4', name: 'C4 CHARGE', short: 'C4', key: 'T', price: 800, maxCarry: 2, color: '#ff2e4c', desc: 'Timed mega camp bomb' },
];

export interface ThrownBomb {
  id: number;
  kind: BombKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  maxFuse: number;
  beepT: number;
  bounced: number;
}

export interface HazardZone {
  kind: 'smoke' | 'fire';
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
  burnTick: number;
}

export interface BuySnapshot {
  money: number;
  hp: number;
  maxHp: number;
  owned: boolean[];
  bombs: Record<BombKind, number>;
  selectedBomb: BombKind;
  bombEquipped: boolean;
  activeWeapon: WeaponId;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  short: string;
  melee: boolean;
  sfx?: GunSfxKind;
  price: number;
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
    price: 0,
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
    price: 0,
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
    price: 0,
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
    price: 0,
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
    price: 0,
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
  {
    id: 5,
    name: 'MP9 SMG',
    short: 'MP9',
    melee: false,
    sfx: 'pistol',
    price: 1200,
    mag: 40,
    startRes: 160,
    pickupAmt: 40,
    fireCD: 0.062,
    reloadDur: 1.35,
    auto: true,
    pellets: 1,
    spread: 0.06,
    speed: 2450,
    dmg: 22,
    pierce: 1,
    recoilKick: 40,
    shake: 3.8,
    noise: 1120,
    pitchKick: 0.01,
    speedMul: 0.99,
    dismemberChance: 0.3,
  },
  {
    id: 6,
    name: 'M249 LMG',
    short: 'M249',
    melee: false,
    sfx: 'rifle',
    price: 2600,
    mag: 80,
    startRes: 240,
    pickupAmt: 80,
    fireCD: 0.082,
    reloadDur: 2.5,
    auto: true,
    pellets: 1,
    spread: 0.045,
    speed: 2750,
    dmg: 40,
    pierce: 2,
    recoilKick: 84,
    shake: 8.2,
    noise: 1680,
    pitchKick: 0.02,
    speedMul: 0.84,
    dismemberChance: 0.65,
  },
  {
    id: 7,
    name: 'RAILGUN',
    short: 'RAIL',
    melee: false,
    sfx: 'sniper',
    price: 3800,
    mag: 8,
    startRes: 32,
    pickupAmt: 8,
    fireCD: 0.62,
    reloadDur: 1.85,
    auto: false,
    pellets: 1,
    spread: 0.001,
    speed: 4400,
    dmg: 260,
    pierce: 6,
    recoilKick: 230,
    shake: 18,
    noise: 2050,
    pitchKick: 0.05,
    speedMul: 0.87,
    dismemberChance: 1.0,
  },
  {
    id: 8,
    name: 'ARCANE FIRE STAFF',
    short: 'STAFF',
    melee: false,
    sfx: 'staff',
    price: 1650,
    mag: 10,
    startRes: 40,
    pickupAmt: 10,
    fireCD: 0.48,
    reloadDur: 1.45,
    auto: false,
    pellets: 1,
    spread: 0.02,
    speed: 1450,
    dmg: 120,
    pierce: 2,
    recoilKick: 68,
    shake: 9,
    noise: 1280,
    pitchKick: 0.024,
    speedMul: 0.96,
    dismemberChance: 0.85,
  },
  {
    id: 9,
    name: 'PEACEMAKER .45',
    short: 'COLT',
    melee: false,
    sfx: 'revolver',
    price: 850,
    mag: 6,
    startRes: 36,
    pickupAmt: 12,
    fireCD: 0.29,
    reloadDur: 1.5,
    auto: false,
    pellets: 1,
    spread: 0.01,
    speed: 2700,
    dmg: 96,
    pierce: 2,
    recoilKick: 125,
    shake: 10.5,
    noise: 1620,
    pitchKick: 0.03,
    speedMul: 0.95,
    dismemberChance: 0.8,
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

export type EnemyFaction =
  | 'zombie'
  | 'modern'
  | 'ancient'
  | 'wild'
  | 'alien'
  | 'raider'
  | 'axis'
  | 'ally'
  | 'cowboy'
  | 'magic'
  | 'demon'
  | 'titan';
export type EnemyType =
  | 'walker'
  | 'runner'
  | 'brute'
  | 'raider'
  | 'gunman'
  | 'enforcer'
  | 'axis_soldier'
  | 'axis_heavy'
  | 'axis_officer'
  | 'ally_soldier'
  | 'ally_heavy'
  | 'footman'
  | 'knight'
  | 'shield'
  | 'archer'
  | 'xbow'
  | 'wolf'
  | 'bear'
  | 'raptor'
  | 'trex'
  | 'alien'
  | 'alienbrute'
  | 'cowboy'
  | 'sheriff'
  | 'witch'
  | 'wizard'
  | 'swordsman'
  | 'imp'
  | 'demon'
  | 'demon_king'
  | 'titan_pure'
  | 'titan_abnormal'
  | 'titan_colossus';
export type EnemyWeapon =
  | 'none'
  | 'machete'
  | 'pistol'
  | 'rifle'
  | 'shotgun'
  | 'sword'
  | 'greatsword'
  | 'spear'
  | 'bow'
  | 'xbow'
  | 'plasma'
  | 'plasmacannon'
  | 'revolver'
  | 'hex'
  | 'fireball'
  | 'runeblade'
  | 'hellblade'
  | 'hellbolt'
  | 'titan_slam'
  | 'titan_stomp';

export type TerritoryOwner = 'neutral' | EnemyFaction;

export type CountryId =
  | 'ally'
  | 'axis'
  | 'ancient'
  | 'cowboy'
  | 'magic'
  | 'wild'
  | 'alien'
  | 'demon'
  | 'zombie';

export interface CountryDef {
  id: CountryId;
  name: string;
  short: string;
  color: string;
  fill: string;
  border: string;
  capitalName: string;
  emblem: string;
}

export interface Sector {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  owner: CountryId;
  originalOwner: CountryId;
  isForest: boolean;
  forestDensity: number;
  capturer: CountryId | null;
  progress: number;
  skirmishT: number;
  contestFlash: number;
  strength: number;
}

export type DiplomacyState = 'peace' | 'border_clash' | 'all_out_war';

export interface NationFort {
  id: number;
  owner: CountryId;
  x: number;
  y: number;
  name: string;
  tier: number;
  birthT: number;
  birthPulse: number;
  isCapital?: boolean;
}

export interface NationState {
  id: CountryId;
  population: number;
  economy: number;
  popularity: number;
  warExhaustion: number;
  status: DiplomacyState;
  warTarget: CountryId | null;
  warTimer: number;
  buildT: number;
  forts: NationFort[];
}

export interface FrontierEdge {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  c1: CountryId;
  c2: CountryId;
  contested: boolean;
  isForest: boolean;
  s1: number;
  s2: number;
}

export interface Territory {
  id: number;
  name: string;
  x: number;
  y: number;
  r: number;
  owner: TerritoryOwner;
  capturer: TerritoryOwner;
  progress: number;
  reinforceT: number;
  kind: 'modern' | 'ancient' | 'wild' | 'alien' | 'zombie' | 'axis' | 'cowboy' | 'magic' | 'demon' | 'crossroads';
}

export interface AllyCamp {
  id: number;
  name: string;
  x: number;
  y: number;
  beaconX: number;
  beaconY: number;
  beaconR: number;
  progress: number;
  activated: boolean;
  squadId: number;
}

export interface EnemyCamp {
  id: number;
  name: string;
  x: number;
  y: number;
  r: number;
  kind: 'axis' | 'ancient' | 'alien' | 'wild' | 'zombie' | 'cowboy' | 'magic' | 'demon';
}
export type EnemyState = 'idle' | 'chase' | 'windup' | 'strike' | 'recover' | 'stagger';
export type BaseRole = 'inside' | 'guard' | 'scout';
export type LimbKind = 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'torso';

export interface LostParts {
  head: boolean;
  armL: boolean;
  armR: boolean;
  legL: boolean;
  legR: boolean;
  bisected: boolean;
  headCut?: CutPlane;
  armLCut?: CutPlane;
  armRCut?: CutPlane;
  legLCut?: CutPlane;
  legRCut?: CutPlane;
}

export interface SeveredPart {
  kind: LimbKind;
  cutPlane: CutPlane;
  cutAng: number;
  bloodKind: BloodKind;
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

export interface SoundRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  t: number;
  maxT: number;
  col: string;
  label?: string;
}

export interface ExplosionAnim {
  x: number;
  y: number;
  scale: number;
  t: number;
  dur: number;
}

export interface Enemy {
  id: number;
  faction: EnemyFaction;
  type: EnemyType;
  weapon: EnemyWeapon;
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
  aimLine: number;
  muzzleT: number;
  strafeDir: number;
  strafeT: number;
  targetId: number | 'player' | null;
  targetT: number;
  provoked: boolean;
  squadId: number;
  crawling: boolean;
  chestOpen: boolean;
  hasShield?: boolean;
  blockT?: number;
  infectedT?: number; // > 0 means bitten by a zombie and turning soon!
  turningFlash?: number;
  turned?: boolean; // true = former soldier/knight/archer raised as a zombie!
  following?: boolean; // true = recruited ally following the player!
  allyCampId?: number;
  followSlot?: number;
  flashBlindT?: number; // > 0 means blinded/stunned by a CS2 flashbang!
  // Base garrison / perimeter guard / scout assignment for organized factions
  homeX?: number;
  homeY?: number;
  homeR?: number;
  guardX?: number;
  guardY?: number;
  baseRole?: BaseRole;
  baseAlertT?: number;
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
  mag: number[];
  res: number[];
  owned: boolean[];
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

export interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  shooterId: number;
  shooterFaction: EnemyFaction;
  fromPlayerProvoked: boolean;
  kind?: 'bullet' | 'arrow' | 'bolt' | 'plasma' | 'hex' | 'fireball' | 'hellbolt';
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
