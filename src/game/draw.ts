import { easeOutCubic, pick, rand, TAU } from './util';
import type { BombKind, LostParts, SeveredPart } from './types';
import { drawBoneStump, type CutPlane } from './anatomy';
import type { BloodKind } from './blood';

function stainCol(kind: BloodKind, a = 0.88): string {
  switch (kind) {
    case 'yellow':
      return `rgba(218,168,14,${a})`;
    case 'purple':
      return `rgba(148,32,210,${a})`;
    case 'green':
      return `rgba(32,175,58,${a})`;
    default:
      return `rgba(110,6,10,${a})`;
  }
}
import zombieIdleUrl from '../assets/sprites/zombie/idle.png';
import zombieMove0Url from '../assets/sprites/zombie/move0.png';
import zombieMove1Url from '../assets/sprites/zombie/move1.png';
import zombieAttackUrl from '../assets/sprites/zombie/attack.png';
import knightTopUrl from '../assets/sprites/knight_top.png';
import knightBodyUrl from '../assets/sprites/knight_body.png';
import knightSwordUrl from '../assets/sprites/knight_sword.png';
import titanTopdownUrl from '../assets/sprites/titan/titan_topdown.png';
import titanFrontUrl from '../assets/sprites/titan/titan_front.png';
import titanAttackUrl from '../assets/sprites/titan/titan_attack.png';
import titanSteamUrl from '../assets/sprites/titan/steam_puff.png';
import titanLimbHeadUrl from '../assets/sprites/titan/limb_head.png';
import titanLimbArmShoulderUrl from '../assets/sprites/titan/limb_arm_shoulder.png';
import titanLimbArmElbowUrl from '../assets/sprites/titan/limb_arm_elbow.png';
import titanLimbThighUrl from '../assets/sprites/titan/limb_thigh.png';
import titanLimbShinUrl from '../assets/sprites/titan/limb_shin.png';
import titanLimbPelvisUrl from '../assets/sprites/titan/limb_pelvis.png';
import titanStumpSingleUrl from '../assets/sprites/titan/stump_single.png';
import titanStumpDoubleUrl from '../assets/sprites/titan/stump_double.png';
import titanStumpSpineUrl from '../assets/sprites/titan/stump_spine.png';

const TITAN_SPRITES: Partial<
  Record<
    | 'topdown'
    | 'front'
    | 'attack'
    | 'steam'
    | 'head'
    | 'arm_shoulder'
    | 'arm_elbow'
    | 'thigh'
    | 'shin'
    | 'pelvis'
    | 'stump_single'
    | 'stump_double'
    | 'stump_spine',
    HTMLImageElement
  >
> = {};
function loadTitanSprite(key: keyof typeof TITAN_SPRITES, url: string) {
  const img = new Image();
  img.onload = () => {
    TITAN_SPRITES[key] = img;
  };
  img.src = url;
}
if (typeof Image !== 'undefined') {
  loadTitanSprite('topdown', titanTopdownUrl);
  loadTitanSprite('front', titanFrontUrl);
  loadTitanSprite('attack', titanAttackUrl);
  loadTitanSprite('steam', titanSteamUrl);
  loadTitanSprite('head', titanLimbHeadUrl);
  loadTitanSprite('arm_shoulder', titanLimbArmShoulderUrl);
  loadTitanSprite('arm_elbow', titanLimbArmElbowUrl);
  loadTitanSprite('thigh', titanLimbThighUrl);
  loadTitanSprite('shin', titanLimbShinUrl);
  loadTitanSprite('pelvis', titanLimbPelvisUrl);
  loadTitanSprite('stump_single', titanStumpSingleUrl);
  loadTitanSprite('stump_double', titanStumpDoubleUrl);
  loadTitanSprite('stump_spine', titanStumpSpineUrl);
}
export function getTitanPortraitSprite(): HTMLImageElement | null {
  return TITAN_SPRITES.front ?? null;
}

let KNIGHT_TOP: HTMLImageElement | null = null;
let KNIGHT_BODY: HTMLImageElement | null = null;
let KNIGHT_SWORD: HTMLImageElement | null = null;
export function getKnightTopSprite(): HTMLImageElement | null {
  return KNIGHT_TOP;
}
if (typeof Image !== 'undefined') {
  const ki = new Image();
  ki.onload = () => {
    KNIGHT_TOP = ki;
  };
  ki.src = knightTopUrl;
  const kb = new Image();
  kb.onload = () => {
    KNIGHT_BODY = kb;
  };
  kb.src = knightBodyUrl;
  const ks = new Image();
  ks.onload = () => {
    KNIGHT_SWORD = ks;
  };
  ks.src = knightSwordUrl;
}

const Z_SPRITES: Partial<Record<'idle' | 'move0' | 'move1' | 'attack', HTMLImageElement>> = {};
function loadZSprite(key: 'idle' | 'move0' | 'move1' | 'attack', url: string) {
  const img = new Image();
  img.onload = () => {
    Z_SPRITES[key] = img;
  };
  img.src = url;
}
if (typeof Image !== 'undefined') {
  loadZSprite('idle', zombieIdleUrl);
  loadZSprite('move0', zombieMove0Url);
  loadZSprite('move1', zombieMove1Url);
  loadZSprite('attack', zombieAttackUrl);
}

export interface Look {
  skin: string;
  skinDark: string;
  shirt: string;
  shirt2: string;
  pants: string;
  hair: string;
  hairStyle: number;
  shoes: string;
  pack: string | null;
  hat: string | null;
  vest?: string | null;
  mask?: string | null;
  helmet?: boolean;
  visor?: boolean;
  infected?: boolean;
  medieval?: 'footman' | 'knight' | 'shield' | 'archer' | 'xbow';
  creature?: 'wolf' | 'bear' | 'raptor' | 'trex' | 'alien' | 'alienbrute';
  titan?: 'pure' | 'abnormal' | 'colossus';
  cape?: string | null;
  crest?: string | null;
  armband?: string | null;
  allyBadge?: boolean;
  helmetTint?: string | null;
  fantasyHat?: 'cowboy' | 'sheriff' | 'witch' | 'wizard' | 'horns' | 'crown' | null;
  wings?: string | null;
  aura?: string | null;
  scale: number;
  shirtless: boolean;
  v: number;
}

export interface Stain {
  x: number;
  y: number;
  r: number;
}

export interface Pose {
  x: number;
  y: number;
  ang: number;
  headAng: number;
  step: number;
  move: number;
  arms: 'idle' | 'zombie' | 'melee' | 'pistol' | 'rifle' | 'roll' | 'bow' | 'xbow' | 'shield' | 'plasma' | 'bomb';
  weaponAng: number;
  weapon: 'none' | 'katana' | 'machete' | 'pistol' | 'shotgun' | 'rifle' | 'sniper' | 'smg' | 'lmg' | 'railgun' | 'sword' | 'greatsword' | 'spear' | 'bow' | 'xbow' | 'plasma' | 'plasmacannon' | 'revolver' | 'staff' | 'wand' | 'runeblade' | 'hellblade';
  bomb?: BombKind;
  blade: number;
  flash: number;
  stains: Stain[];
  raise: number;
  sway: number;
  bloodHands: number;
  sx: number;
  sy: number;
  lean: number;
  z: number;
  glint: number;
  samurai: boolean;
  lost?: LostParts;
  chestOpen?: boolean;
  crawling?: boolean;
  blockT?: number;
  bloodKind?: BloodKind;
}

export const defaultPose = (): Pose => ({
  x: 0,
  y: 0,
  ang: 0,
  headAng: 0,
  step: 0,
  move: 0,
  arms: 'idle',
  weaponAng: 0,
  weapon: 'none',
  blade: 0,
  flash: 0,
  stains: [],
  raise: 0,
  sway: 0,
  bloodHands: 0,
  sx: 1,
  sy: 1,
  lean: 0,
  z: 0,
  glint: 0,
  samurai: false,
});

export function playerLook(): Look {
  return {
    skin: '#d9a98a',
    skinDark: '#b8866a',
    shirt: '#a82824',
    shirt2: '#7a1918',
    pants: '#231f24',
    hair: '#17171b',
    hairStyle: 0,
    shoes: '#131317',
    pack: null,
    hat: null,
    scale: 1.12,
    shirtless: false,
    v: 0.3,
  };
}

export function zombieLook(type: 'walker' | 'runner' | 'brute'): Look {
  const skinSets = [
    ['#9fb08e', '#7f9070'],
    ['#a9b59c', '#8a9780'],
    ['#b8a98f', '#9a8b72'],
    ['#8d9f89', '#6f8170'],
    ['#b4a396', '#948476'],
  ];
  const [skin, skinDark] = pick(skinSets);
  const shirts = ['#6b3b3b', '#3a4a5e', '#5e5a3a', '#4a3a5e', '#7a7a72', '#3f5a4f', '#8a6a3a', '#5a5f66', '#6a2f2f'];
  const shirt = pick(shirts);
  const pants = pick(['#2d3340', '#3b3b3b', '#4a3f33', '#27303b', '#3a4030']);
  const hair = pick(['#1d1510', '#3a2a1a', '#6a4a2a', '#8a8a82', '#0f0f0f', '#4a3a24']);
  const base: Look = {
    skin,
    skinDark,
    shirt,
    shirt2: shirt,
    pants,
    hair,
    hairStyle: Math.floor(rand(0, 4)),
    shoes: pick(['#1b1b1b', '#3a2a1a', '#2c2c34']),
    pack: Math.random() < 0.18 ? '#5a4a34' : null,
    hat: Math.random() < 0.12 ? pick(['#3a3a40', '#6a2a2a', '#2a4a3a']) : null,
    scale: 1.08,
    shirtless: false,
    v: Math.random(),
  };
  if (type === 'runner') {
    base.scale = 1.0;
    base.pack = null;
  }
  if (type === 'brute') {
    base.scale = 1.55;
    base.shirtless = Math.random() < 0.7;
    base.hairStyle = 2;
    base.pack = null;
    base.hat = null;
    base.pants = '#3a3836';
  }
  base.infected = true;
  return base;
}

export function humanLook(
  type:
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
    | 'titan_colossus',
): Look {
  const skinSets = [
    ['#e0b494', '#ba8a6c'],
    ['#cfa07d', '#a97b59'],
    ['#b38262', '#8e6246'],
    ['#e8c4a6', '#c2997a'],
    ['#8d6044', '#6a442e'],
  ];
  const [skin, skinDark] = pick(skinSets);
  const hair = pick(['#1a1410', '#382718', '#5c3f22', '#262320', '#704d2c', '#121215']);

  if (type === 'cowboy') {
    return {
      skin,
      skinDark,
      shirt: pick(['#8c542b', '#6d4c32', '#9b6a3b']),
      shirt2: '#4d2c15',
      pants: '#324861', // dusty denim
      hair,
      hairStyle: 1,
      shoes: '#382110',
      pack: null,
      hat: '#5b3719',
      vest: '#4a2b14',
      mask: Math.random() < 0.55 ? '#9e2020' : null, // red frontier bandana!
      fantasyHat: 'cowboy',
      cape: '#4e2f19',
      scale: 1.12,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'sheriff') {
    return {
      skin,
      skinDark,
      shirt: '#d6c5a3',
      shirt2: '#5c3d22',
      pants: '#28303b',
      hair,
      hairStyle: 0,
      shoes: '#24160b',
      pack: null,
      hat: '#ede4cf',
      vest: '#3b2412',
      fantasyHat: 'sheriff',
      armband: '#facc15',
      cape: '#3d2514',
      scale: 1.24,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'witch') {
    return {
      skin: '#c4ccb0',
      skinDark: '#8b9477',
      shirt: '#321647',
      shirt2: '#1f0c2e',
      pants: '#1a0a24',
      hair: '#190f24',
      hairStyle: 1,
      shoes: '#110717',
      pack: null,
      hat: '#240f36',
      vest: '#20523d',
      fantasyHat: 'witch',
      cape: '#3f195c',
      aura: 'rgba(168,85,247,0.32)',
      scale: 1.1,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'wizard') {
    return {
      skin,
      skinDark,
      shirt: '#1d3a8a',
      shirt2: '#172554',
      pants: '#141e42',
      hair: '#e5e7eb',
      hairStyle: 1,
      shoes: '#1e1b4b',
      pack: null,
      hat: '#1e40af',
      vest: '#312e81',
      fantasyHat: 'wizard',
      cape: '#2563eb',
      aura: 'rgba(56,189,248,0.36)',
      scale: 1.18,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'swordsman') {
    return {
      skin,
      skinDark,
      shirt: '#203b66',
      shirt2: '#0f1d38',
      pants: '#1e293b',
      hair: '#e2e8f0',
      hairStyle: 0,
      shoes: '#0f172a',
      pack: null,
      hat: null,
      vest: '#7c8ba1',
      helmet: false,
      cape: '#0284c7',
      crest: '#38bdf8',
      aura: 'rgba(56,189,248,0.32)',
      scale: 1.24,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'imp') {
    return {
      skin: '#b91c1c',
      skinDark: '#7f1d1d',
      shirt: '#7f1d1d',
      shirt2: '#450a0a',
      pants: '#3b0712',
      hair: '#1f0808',
      hairStyle: 2,
      shoes: '#180508',
      pack: null,
      hat: null,
      fantasyHat: 'horns',
      wings: '#5c0c14',
      scale: 0.94,
      shirtless: true,
      v: Math.random(),
    };
  }
  if (type === 'demon') {
    return {
      skin: '#991b1b',
      skinDark: '#450a0a',
      shirt: '#2e1018',
      shirt2: '#1a060b',
      pants: '#17060a',
      hair: '#0f0507',
      hairStyle: 2,
      shoes: '#0f0406',
      pack: null,
      hat: null,
      vest: '#4a151b',
      fantasyHat: 'horns',
      wings: '#420a12',
      cape: '#7f1d1d',
      aura: 'rgba(255,46,76,0.36)',
      scale: 1.5,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'titan_pure' || type === 'titan_abnormal' || type === 'titan_colossus') {
    const isColossus = type === 'titan_colossus';
    const isAbnormal = type === 'titan_abnormal';
    return {
      skin: isAbnormal ? '#a6342b' : '#b83e32',
      skinDark: '#5b1612',
      shirt: '#9b2c24',
      shirt2: '#6e1b16',
      pants: '#8c261f',
      hair: '#efe2c6',
      hairStyle: 0,
      shoes: '#5b1612',
      pack: null,
      hat: null,
      vest: null,
      titan: isColossus ? 'colossus' : isAbnormal ? 'abnormal' : 'pure',
      aura: isColossus ? 'rgba(255,210,160,0.28)' : 'rgba(255,90,60,0.16)',
      scale: isColossus ? 2.85 : isAbnormal ? 1.95 : 2.25,
      shirtless: true,
      v: Math.random(),
    };
  }
  if (type === 'demon_king') {
    return {
      skin: '#7f1d1d',
      skinDark: '#2b060b',
      shirt: '#1c070c',
      shirt2: '#0f0306',
      pants: '#120407',
      hair: '#0a0204',
      hairStyle: 2,
      shoes: '#0a0204',
      pack: null,
      hat: null,
      vest: '#3b0b12',
      fantasyHat: 'crown',
      wings: '#3b070e',
      cape: '#b91c1c',
      crest: '#ff9d2e',
      aura: 'rgba(255,60,20,0.52)',
      scale: 2.08,
      shirtless: false,
      v: Math.random(),
    };
  }

  if (type === 'footman') {
    return {
      skin,
      skinDark,
      shirt: '#8b1e1e',
      shirt2: '#5e1414',
      pants: '#3a3530',
      hair,
      hairStyle: 0,
      shoes: '#281d14',
      pack: null,
      hat: null,
      vest: '#7c8288', // chainmail hauberk
      mask: null,
      helmet: true,
      visor: false,
      infected: false,
      medieval: 'footman',
      cape: '#701818',
      crest: null,
      scale: 1.12,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'knight') {
    return {
      skin,
      skinDark,
      shirt: '#9ba2ab',
      shirt2: '#6b727c',
      pants: '#4e545c',
      hair,
      hairStyle: 2,
      shoes: '#2e3238',
      pack: null,
      hat: null,
      vest: '#b8c0ca', // gleaming full plate armor
      mask: '#1d2024',
      helmet: true,
      visor: true,
      infected: false,
      medieval: 'knight',
      cape: '#9e1919',
      crest: '#d92828',
      scale: 1.38,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'shield') {
    return {
      skin,
      skinDark,
      shirt: '#204578',
      shirt2: '#152e52',
      pants: '#2e3238',
      hair,
      hairStyle: 0,
      shoes: '#241a12',
      pack: null,
      hat: null,
      vest: '#888f96',
      mask: null,
      helmet: true,
      visor: false,
      infected: false,
      medieval: 'shield',
      cape: '#1d3e6e',
      crest: null,
      scale: 1.24,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'archer') {
    return {
      skin,
      skinDark,
      shirt: '#2d522c',
      shirt2: '#1c361b',
      pants: '#3a2c1e',
      hair,
      hairStyle: 1,
      shoes: '#261a10',
      pack: '#593b20', // arrow quiver
      hat: '#244523', // forest hood
      vest: '#4a3622', // leather jerkin
      mask: null,
      helmet: false,
      visor: false,
      infected: false,
      medieval: 'archer',
      cape: '#1f3e1e',
      crest: null,
      scale: 1.08,
      shirtless: false,
      v: Math.random(),
    };
  }
  if (type === 'xbow') {
    return {
      skin,
      skinDark,
      shirt: '#4d3a24',
      shirt2: '#332516',
      pants: '#2c2925',
      hair,
      hairStyle: 0,
      shoes: '#1c1610',
      pack: '#42301c', // bolt case
      hat: null,
      vest: '#6e7378', // brigandine plates
      mask: null,
      helmet: true,
      visor: false,
      infected: false,
      medieval: 'xbow',
      cape: null,
      crest: null,
      scale: 1.12,
      shirtless: false,
      v: Math.random(),
    };
  }

  if (type === 'raider') {
    const shirt = pick(['#7c2c24', '#4d5034', '#4c3828', '#2f3d47', '#5e4c2e']);
    return {
      skin,
      skinDark,
      shirt,
      shirt2: '#2e2926',
      pants: pick(['#292d34', '#383028', '#242923']),
      hair,
      hairStyle: Math.floor(rand(0, 3)),
      shoes: '#1a1715',
      pack: Math.random() < 0.35 ? '#4c4030' : null,
      hat: Math.random() < 0.4 ? pick(['#2d2b2e', '#6e221e', '#3e4232']) : null,
      vest: Math.random() < 0.45 ? '#35312c' : null,
      mask: Math.random() < 0.6 ? pick(['#8f1f1d', '#242426', '#4c4032']) : null,
      helmet: false,
      visor: false,
      infected: false,
      scale: 1.08,
      shirtless: false,
      v: Math.random(),
    };
  }

  if (type === 'axis_soldier' || type === 'axis_heavy' || type === 'axis_officer') {
    const isHeavy = type === 'axis_heavy';
    const isOfficer = type === 'axis_officer';
    return {
      skin,
      skinDark,
      shirt: isOfficer ? '#2c3035' : isHeavy ? '#353a3e' : '#434a4d',
      shirt2: '#23272a',
      pants: isOfficer ? '#1f2226' : '#2e3336',
      hair,
      hairStyle: isOfficer ? 2 : 0,
      shoes: '#111214',
      pack: isHeavy ? '#2b2c2a' : '#3a3b36',
      hat: isOfficer ? '#26282c' : null,
      vest: isHeavy ? '#25282c' : '#363b3e',
      mask: isHeavy ? '#16181a' : null,
      helmet: !isOfficer,
      helmetTint: '#2b3033',
      visor: isHeavy,
      infected: false,
      armband: '#c81c22',
      crest: isOfficer ? '#e02424' : null,
      scale: isHeavy ? 1.32 : isOfficer ? 1.18 : 1.12,
      shirtless: false,
      v: Math.random(),
    };
  }

  if (type === 'ally_soldier' || type === 'ally_heavy') {
    const isHeavy = type === 'ally_heavy';
    return {
      skin,
      skinDark,
      shirt: isHeavy ? '#1e5e4f' : '#256b5b',
      shirt2: '#164239',
      pants: '#223438',
      hair,
      hairStyle: Math.floor(rand(0, 3)),
      shoes: '#141a18',
      pack: '#22423d',
      hat: null,
      vest: isHeavy ? '#2e6f7a' : '#2b5f66',
      mask: isHeavy ? '#16282c' : null,
      helmet: true,
      helmetTint: '#1f4e52',
      visor: isHeavy,
      infected: false,
      armband: '#34f5a8',
      allyBadge: true,
      scale: isHeavy ? 1.28 : 1.12,
      shirtless: false,
      v: Math.random(),
    };
  }

  if (type === 'gunman') {
    const shirt = pick(['#4e5a3b', '#3f4d35', '#55583c', '#3c4632']);
    return {
      skin,
      skinDark,
      shirt,
      shirt2: '#2d3522',
      pants: pick(['#3a402c', '#34382a', '#424231']),
      hair,
      hairStyle: Math.floor(rand(0, 3)),
      shoes: '#1a1a16',
      pack: '#3a422d',
      hat: null,
      vest: '#3b402f',
      mask: Math.random() < 0.35 ? '#262b22' : null,
      helmet: true,
      visor: false,
      infected: false,
      scale: 1.12,
      shirtless: false,
      v: Math.random(),
    };
  }

  // enforcer: armored heavy tactical military breacher / riot shotgunner
  return {
    skin,
    skinDark,
    shirt: '#2e3830',
    shirt2: '#1d241f',
    pants: '#222823',
    hair,
    hairStyle: 2,
    shoes: '#0f1110',
    pack: '#2b322b',
    hat: null,
    vest: '#424a38',
    mask: '#141715',
    helmet: true,
    visor: true,
    infected: false,
    scale: 1.34,
    shirtless: false,
    v: Math.random(),
  };
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a = 0.3) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath();
  ctx.ellipse(x + 3 * s, y + 4 * s, 17 * s, 13 * s, 0.3, 0, TAU);
  ctx.fill();
}

function head(ctx: CanvasRenderingContext2D, look: Look, rel: number, stains: Stain[], infected = false) {
  ctx.save();
  ctx.translate(1.2, 0);
  ctx.rotate(rel);
  // subtle neck & ears with shadow
  ctx.fillStyle = look.skinDark;
  ell(ctx, -1.2, 0, 5.2, 4.8);
  ell(ctx, 0, -7.4, 2.0, 2.5);
  ell(ctx, 0, 7.4, 2.0, 2.5);
  // cranium base + directional cheek/jaw shading
  const hg = ctx.createRadialGradient(2.2, -1.8, 1, 0, 0, 8.2);
  hg.addColorStop(0, look.skin);
  hg.addColorStop(0.75, look.skin);
  hg.addColorStop(1, look.skinDark);
  ctx.fillStyle = hg;
  ell(ctx, 0, 0, 7.8, 7.3);
  // nose bridge & brow ridge
  ctx.fillStyle = look.skin;
  ell(ctx, 7.8, 0, 1.8, 1.4);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ell(ctx, 6.4, -2.2, 1.1, 1.3);
  ell(ctx, 6.4, 2.2, 1.1, 1.3);
  if (infected) {
    // sunken bloodshot eyes & bruised forehead
    ctx.fillStyle = 'rgba(130,10,14,0.45)';
    ell(ctx, 5.2, 0, 2.1, 3.8);
  }
  const hs = look.hairStyle;
  if (look.helmet) {
    // tactical riot / combat helmet
    ctx.fillStyle = look.helmetTint ?? '#1e232b';
    ell(ctx, -0.5, 0, 8.6, 8.2);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ell(ctx, -1.8, -2.5, 4.4, 2.8);
    ctx.strokeStyle = look.armband === '#c81c22' ? '#6a2024' : look.allyBadge ? '#3ef5a8' : '#404856';
    ctx.lineWidth = look.allyBadge ? 1.4 : 1.0;
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 8.6, 8.2, 0, 0, TAU);
    ctx.stroke();
    if (look.visor) {
      // glossy dark polycarbonate riot visor
      ctx.fillStyle = look.armband === '#c81c22' ? 'rgba(245,70,70,0.48)' : look.allyBadge ? 'rgba(80,255,190,0.5)' : 'rgba(130,205,245,0.52)';
      ctx.beginPath();
      ctx.roundRect(4.8, -6.2, 3.8, 12.4, 1.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(5.6, -4.8, 1.1, 4.2);
    }
  } else if (look.hat) {
    ctx.fillStyle = look.hat;
    ell(ctx, -0.6, 0, 7.6, 7.5);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ell(ctx, -2.2, 0, 5.2, 5.2);
    ctx.fillStyle = look.hat;
    ctx.fillRect(4, -5.8, 5.8, 11.6);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(4.5, -5, 4.5, 2.4);
  } else if (hs !== 2) {
    ctx.fillStyle = look.hair;
    ell(ctx, -1.2, 0, 6.7, 7.2);
    // hair texture strands
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(2, -4);
    ctx.moveTo(-6, 0);
    ctx.lineTo(3, 0);
    ctx.moveTo(-6, 3);
    ctx.lineTo(2, 4);
    ctx.stroke();
    if (hs === 1) {
      ell(ctx, -8.2, 0, 5.6, 6.1);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ell(ctx, -3, 0, 2.2, 5.6);
    } else if (hs === 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ell(ctx, -2, -2, 3.6, 3.1);
      ctx.fillStyle = look.hair;
      ell(ctx, 3.5, 0, 2.5, 6);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ell(ctx, -2.5, -2.5, 3.1, 2.6);
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ell(ctx, -1.5, -2, 3.6, 2.6);
  }
  if (look.mask && !look.visor) {
    // bandana / tactical face mask over nose & jaw
    ctx.fillStyle = look.mask;
    ctx.beginPath();
    ctx.roundRect(4.2, -5.2, 4.4, 10.4, 1.8);
    ctx.fill();
  }
  for (const s of stains) {
    ctx.fillStyle = 'rgba(115,6,10,0.88)';
    ell(ctx, s.x, s.y, s.r, s.r * 0.8);
  }
  ctx.restore();
}

function arm(ctx: CanvasRenderingContext2D, look: Look, sx: number, sy: number, hx: number, hy: number, bend: number, bloodHands: number) {
  const mx = (sx + hx) / 2;
  const my = (sy + hy) / 2;
  const dx = hx - sx;
  const dy = hy - sy;
  const l = Math.hypot(dx, dy) || 1;
  const ex = mx + (-dy / l) * bend;
  const ey = my + (dx / l) * bend;
  ctx.lineCap = 'round';
  ctx.strokeStyle = look.shirtless ? look.skin : look.shirt2;
  ctx.lineWidth = look.shirtless ? 7.2 : 6.6;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(ex, ey, hx, hy);
  ctx.stroke();
  if (!look.shirtless) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ex, ey, hx, hy);
    ctx.stroke();
  }
  ctx.fillStyle = bloodHands > 0.25 ? '#7a0b10' : look.skin;
  ell(ctx, hx, hy, 3.4, 3.2);
}

function katana(ctx: CanvasRenderingContext2D, blood: number, glint = 0) {
  // wrapped tsuka handle
  ctx.fillStyle = '#1b1412';
  ctx.beginPath();
  ctx.roundRect(-12, -1.9, 15, 3.8, 1.4);
  ctx.fill();
  ctx.fillStyle = '#a82424';
  for (let i = -10; i <= 0; i += 3) ctx.fillRect(i, -1.7, 1.5, 3.4);
  // brass tsuba guard
  ctx.fillStyle = '#c89e44';
  ctx.fillRect(2.6, -4.4, 2.4, 8.8);
  ctx.fillStyle = '#2a2216';
  ctx.fillRect(3.2, -3.5, 1.2, 7.0);
  // curved razor katana blade
  const g = ctx.createLinearGradient(0, -2.6, 0, 2.6);
  g.addColorStop(0, '#f4f8fc');
  g.addColorStop(0.45, '#bac4cc');
  g.addColorStop(1, '#68737b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(5, -1.8);
  ctx.quadraticCurveTo(34, -2.5, 60, -0.6);
  ctx.lineTo(63, 1.4);
  ctx.quadraticCurveTo(36, 1.8, 5, 1.9);
  ctx.closePath();
  ctx.fill();
  // razor hamon gleam
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(7, -1.4);
  ctx.quadraticCurveTo(34, -2.0, 60, -0.3);
  ctx.stroke();
  if (blood > 0.02) {
    const len = 10 + 50 * Math.min(1, blood);
    ctx.fillStyle = 'rgba(128,5,10,0.94)';
    ctx.beginPath();
    ctx.moveTo(63 - len, -2.1);
    ctx.quadraticCurveTo(42, -2.2, 60, -0.6);
    ctx.lineTo(63, 1.4);
    ctx.quadraticCurveTo(44, 1.8, 63 - len, 1.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,140,0.38)';
    ctx.fillRect(63 - len * 0.78, -1.1, len * 0.52, 0.85);
  }
  // Sparkling 4-point star glint at blade tip (Hit 3 Rising Slash pose!)
  if (glint > 0.05) {
    ctx.save();
    ctx.translate(61, 0);
    ctx.fillStyle = `rgba(220,250,255,${Math.min(1, glint)})`;
    const r = 10 * glint;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.22, -r * 0.22);
    ctx.lineTo(r, 0);
    ctx.lineTo(r * 0.22, r * 0.22);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.22, r * 0.22);
    ctx.lineTo(-r, 0);
    ctx.lineTo(-r * 0.22, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(56,212,255,${Math.min(0.65, glint * 0.65)})`;
    ell(ctx, 0, 0, r * 0.55, r * 0.55);
    ctx.restore();
  }
}

function machete(ctx: CanvasRenderingContext2D, blood: number) {
  ctx.fillStyle = '#241c18';
  ctx.beginPath();
  ctx.roundRect(-9, -2.0, 12, 4.0, 1.2);
  ctx.fill();
  ctx.fillStyle = '#5e564e';
  ctx.fillRect(2, -3.4, 2.0, 6.8);
  const g = ctx.createLinearGradient(0, -3.2, 0, 3.2);
  g.addColorStop(0, '#cfd6dc');
  g.addColorStop(0.55, '#8c949c');
  g.addColorStop(1, '#525860');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(4, -2.1);
  ctx.lineTo(29, -3.8);
  ctx.lineTo(35, 1.0);
  ctx.lineTo(28, 2.6);
  ctx.lineTo(4, 2.2);
  ctx.closePath();
  ctx.fill();
  if (blood > 0.02) {
    ctx.fillStyle = 'rgba(130,6,10,0.88)';
    ctx.beginPath();
    ctx.moveTo(16, -2.6);
    ctx.lineTo(29, -3.8);
    ctx.lineTo(35, 1.0);
    ctx.lineTo(24, 2.4);
    ctx.closePath();
    ctx.fill();
  }
}

function broadsword(ctx: CanvasRenderingContext2D, blood: number, big = false) {
  const len = big ? 58 : 42;
  const w = big ? 3.2 : 2.3;
  // leather hilt + pommel
  ctx.fillStyle = '#2a1d14';
  ctx.fillRect(big ? -15 : -10, -2.1, big ? 18 : 13, 4.2);
  ctx.fillStyle = '#c89e44';
  ctx.beginPath();
  ctx.arc(big ? -16 : -11, 0, big ? 3.4 : 2.5, 0, TAU);
  ctx.fill();
  // steel crossguard
  ctx.fillStyle = '#b4b9c0';
  ctx.fillRect(2, big ? -10 : -7, 3.0, big ? 20 : 14);
  // double-edged steel blade
  const g = ctx.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, '#f2f6fa');
  g.addColorStop(0.5, '#adb6be');
  g.addColorStop(1, '#68717a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(5, -w);
  ctx.lineTo(len, -w * 0.65);
  ctx.lineTo(len + 8, 0);
  ctx.lineTo(len, w * 0.65);
  ctx.lineTo(5, w);
  ctx.closePath();
  ctx.fill();
  if (blood > 0.05) {
    ctx.fillStyle = 'rgba(130,6,12,0.88)';
    ctx.beginPath();
    ctx.moveTo(len * 0.45, -w * 0.8);
    ctx.lineTo(len, -w * 0.6);
    ctx.lineTo(len + 7, 0);
    ctx.lineTo(len, w * 0.6);
    ctx.lineTo(len * 0.5, w * 0.8);
    ctx.closePath();
    ctx.fill();
  }
}

function spear(ctx: CanvasRenderingContext2D, blood: number) {
  // long ash wooden shaft
  ctx.fillStyle = '#5c4024';
  ctx.fillRect(-20, -1.7, 66, 3.4);
  // iron collar + leaf-blade tip
  ctx.fillStyle = '#40464e';
  ctx.fillRect(43, -2.5, 4.5, 5);
  ctx.fillStyle = '#cfd6dc';
  ctx.beginPath();
  ctx.moveTo(47, -3.5);
  ctx.lineTo(62, 0);
  ctx.lineTo(47, 3.5);
  ctx.closePath();
  ctx.fill();
  if (blood > 0.05) {
    ctx.fillStyle = 'rgba(135,6,12,0.9)';
    ctx.beginPath();
    ctx.moveTo(51, -2.4);
    ctx.lineTo(62, 0);
    ctx.lineTo(51, 2.4);
    ctx.closePath();
    ctx.fill();
  }
}

function longbow(ctx: CanvasRenderingContext2D, pull = 0) {
  // curved yew bow limbs
  ctx.strokeStyle = '#6c4724';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-8, 0, 18, -1.15, 1.15);
  ctx.stroke();
  // bowstring pulled back by hand
  const sx = -8 + Math.cos(1.15) * 18 - pull * 10;
  ctx.strokeStyle = '#e5dcc8';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-8 + Math.cos(-1.15) * 18, Math.sin(-1.15) * 18);
  ctx.lineTo(sx, 0);
  ctx.lineTo(-8 + Math.cos(1.15) * 18, Math.sin(1.15) * 18);
  ctx.stroke();
  // nocked arrow with steel tip & white fletching
  if (pull > 0.1) {
    ctx.strokeStyle = '#8b643a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + 26, 0);
    ctx.stroke();
    ctx.fillStyle = '#d4dce2';
    ctx.beginPath();
    ctx.moveTo(sx + 25, -2.6);
    ctx.lineTo(sx + 32, 0);
    ctx.lineTo(sx + 25, 2.6);
    ctx.closePath();
    ctx.fill();
  }
}

function crossbow(ctx: CanvasRenderingContext2D, loaded = true) {
  // heavy wooden tiller stock
  ctx.fillStyle = '#5c3c20';
  ctx.beginPath();
  ctx.roundRect(-12, -2.5, 34, 5, 1.5);
  ctx.fill();
  // curved steel prod (bow arms)
  ctx.strokeStyle = '#4e5660';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(8, 0, 15, -1.2, 1.2);
  ctx.stroke();
  // taut cord
  ctx.strokeStyle = '#d8d0be';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(8 + Math.cos(-1.2) * 15, Math.sin(-1.2) * 15);
  ctx.lineTo(loaded ? 1 : 12, 0);
  ctx.lineTo(8 + Math.cos(1.2) * 15, Math.sin(1.2) * 15);
  ctx.stroke();
  if (loaded) {
    ctx.strokeStyle = '#2d3238';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(28, 0);
    ctx.stroke();
    ctx.fillStyle = '#d4dce2';
    ctx.beginPath();
    ctx.moveTo(25, -2.8);
    ctx.lineTo(32, 0);
    ctx.lineTo(25, 2.8);
    ctx.closePath();
    ctx.fill();
  }
}

function towerShield(ctx: CanvasRenderingContext2D, flash = 0) {
  // Curved heavy iron-rimmed medieval heater/tower shield
  ctx.save();
  ctx.translate(18, -10);
  ctx.rotate(0.28);
  ctx.fillStyle = flash > 0.05 ? '#fff2cc' : '#1f3f6c';
  ctx.beginPath();
  ctx.roundRect(-4.5, -16, 9, 32, 3.5);
  ctx.fill();
  ctx.strokeStyle = '#b8c0c8';
  ctx.lineWidth = 2.0;
  ctx.stroke();
  // Golden heraldic cross & iron boss
  ctx.fillStyle = '#d4aa42';
  ctx.fillRect(-1.5, -11, 3, 22);
  ctx.fillRect(-3.8, -1.5, 7.6, 3);
  ctx.fillStyle = '#dfe6ec';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function bombInHand(ctx: CanvasRenderingContext2D, kind: BombKind, sway: number) {
  if (kind === 'c4') {
    ctx.fillStyle = '#383d3b';
    ctx.fillRect(-6, -5, 12, 10);
    ctx.strokeStyle = '#ff2e4c';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-6, -5, 12, 10);
    ctx.fillStyle = Math.sin(sway * 5) > 0 ? '#ff2030' : '#4a0c12';
    ctx.beginPath();
    ctx.arc(2.5, -1.5, 2, 0, TAU);
    ctx.fill();
    return;
  }
  if (kind === 'molotov') {
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(3.5, -1.5, 4, 3);
    const fl = 2.8 + Math.sin(sway * 10) * 1.1;
    ctx.fillStyle = '#ff7b18';
    ctx.beginPath();
    ctx.arc(8.2, 0, fl, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff3a1';
    ctx.beginPath();
    ctx.arc(8.2, 0, fl * 0.5, 0, TAU);
    ctx.fill();
    return;
  }
  ctx.fillStyle = kind === 'he' ? '#3d4f3a' : kind === 'flash' ? '#d8e4ec' : '#64748b';
  ctx.beginPath();
  ctx.arc(0, 0, 4.8, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = kind === 'he' ? '#ff6438' : kind === 'flash' ? '#38bdf8' : '#cbd5e1';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-1.5, -5.8, 3, 2.5);
}

function gunOutline(ctx: CanvasRenderingContext2D, width = 1.1) {
  ctx.strokeStyle = '#0c0d11';
  ctx.lineWidth = width;
  ctx.stroke();
}

function pistol(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.roundRect(-3, 0.2, 22, 6, 1.8);
  ctx.fill();
  // polymer frame & grip
  ctx.fillStyle = '#1b1e24';
  ctx.beginPath();
  ctx.roundRect(-4, -3.0, 19, 6.0, 1.6);
  ctx.fill();
  gunOutline(ctx, 1.0);
  // machined steel slide
  ctx.fillStyle = '#474e59';
  ctx.beginPath();
  ctx.roundRect(0.5, -2.6, 18.2, 5.2, 1.1);
  ctx.fill();
  gunOutline(ctx, 0.9);
  // top bevel highlight
  ctx.fillStyle = 'rgba(226,232,240,0.45)';
  ctx.fillRect(2, -1.9, 14.5, 1.0);
  // ejection port & rear slide serrations
  ctx.fillStyle = '#111318';
  ctx.fillRect(7.5, -1.8, 5.2, 3.2);
  for (let x = 2; x <= 4.6; x += 1.3) ctx.fillRect(x, -2.4, 0.7, 4.8);
  // rear notch sight & white front dot
  ctx.fillStyle = '#111318';
  ctx.fillRect(0.8, -1.7, 1.4, 3.4);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(16.2, -0.7, 1.4, 1.4);
  // barrel muzzle crown
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(18.5, -1.3, 2.0, 2.6);
}

function shotgun(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.roundRect(-16.5, 0.2, 55, 6.4, 1.8);
  ctx.fill();
  // contoured walnut buttstock + rubber recoil pad
  ctx.fillStyle = '#6e4021';
  ctx.beginPath();
  ctx.roundRect(-17, -2.7, 15.5, 5.4, 1.6);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(-17.2, -2.8, 2.6, 5.6);
  ctx.fillStyle = 'rgba(180,120,70,0.35)';
  ctx.fillRect(-13.5, -1.8, 10, 1.0);
  // matte steel receiver
  ctx.fillStyle = '#2b3038';
  ctx.beginPath();
  ctx.roundRect(-3, -3.4, 14.5, 6.8, 1.2);
  ctx.fill();
  gunOutline(ctx, 1.0);
  // ejection port & subtle side red shell holder
  ctx.fillStyle = '#111318';
  ctx.fillRect(2, -2.4, 6.0, 2.6);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(1.5, 1.6, 2.6, 1.6);
  ctx.fillRect(5.0, 1.6, 2.6, 1.6);
  // long blued barrel + heat-shield vents
  ctx.fillStyle = '#3f4752';
  ctx.beginPath();
  ctx.roundRect(11, -2.2, 27.5, 4.4, 0.9);
  ctx.fill();
  gunOutline(ctx, 0.9);
  ctx.fillStyle = 'rgba(220,230,242,0.35)';
  ctx.fillRect(12, -1.5, 25, 0.9);
  ctx.fillStyle = '#181b21';
  for (let x = 27; x < 35; x += 2.6) ctx.fillRect(x, -1.1, 1.4, 2.2);
  // ribbed walnut pump forend
  ctx.fillStyle = '#824d27';
  ctx.beginPath();
  ctx.roundRect(13, -3.5, 13, 7.0, 1.6);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  for (let x = 15; x <= 24; x += 2.2) ctx.fillRect(x, -3.2, 0.9, 6.4);
  ctx.fillStyle = 'rgba(210,145,88,0.35)';
  ctx.fillRect(14, -2.6, 11, 0.9);
  // brass bead front sight & muzzle ring
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(36.2, 0, 1.05, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(38, -1.6, 1.8, 3.2);
}

function akRifle(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.roundRect(-16.5, 0.5, 57, 6.2, 1.8);
  ctx.fill();
  // curved Bakelite banana magazine protruding right for unmistakable AK silhouette
  ctx.save();
  ctx.translate(7.5, 2.0);
  ctx.rotate(-0.18);
  ctx.fillStyle = '#7c3f1d';
  ctx.beginPath();
  ctx.roundRect(-2.6, 0, 6.4, 8.2, 2.1);
  ctx.fill();
  gunOutline(ctx, 0.95);
  ctx.fillStyle = '#4a2410';
  ctx.fillRect(-1.8, 2.2, 4.8, 0.9);
  ctx.fillRect(-1.6, 4.6, 4.6, 0.9);
  ctx.restore();
  // angled laminated redwood buttstock + steel buttplate
  ctx.fillStyle = '#8b4a22';
  ctx.beginPath();
  ctx.roundRect(-17, -2.7, 14.5, 5.4, 1.4);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#333942';
  ctx.fillRect(-17.2, -2.8, 2.0, 5.6);
  ctx.fillStyle = 'rgba(218,148,88,0.38)';
  ctx.fillRect(-14, -1.8, 10, 1.0);
  // stamped steel receiver & ribbed dust cover
  ctx.fillStyle = '#252a32';
  ctx.beginPath();
  ctx.roundRect(-4, -3.2, 17, 6.4, 1.1);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#38404b';
  ctx.fillRect(-2.5, -2.3, 13.5, 1.1);
  ctx.fillRect(-2.5, 0.9, 13.5, 1.1);
  // steel charging handle nub
  ctx.fillStyle = '#6b7685';
  ctx.fillRect(4.5, 2.6, 2.4, 2.6);
  // rear sight block
  ctx.fillStyle = '#15181e';
  ctx.fillRect(10.5, -2.6, 3.0, 5.2);
  // vented redwood handguard
  ctx.fillStyle = '#9a5426';
  ctx.beginPath();
  ctx.roundRect(12.5, -2.8, 12.2, 5.6, 1.2);
  ctx.fill();
  gunOutline(ctx, 0.95);
  ctx.fillStyle = '#26140a';
  for (let x = 14.5; x < 23; x += 2.6) {
    ctx.fillRect(x, -2.1, 1.5, 1.2);
    ctx.fillRect(x, 0.9, 1.5, 1.2);
  }
  ctx.fillStyle = 'rgba(235,172,110,0.4)';
  ctx.fillRect(13.5, -0.5, 10, 1.0);
  // blued steel barrel + gas tube collar
  ctx.fillStyle = '#3e4652';
  ctx.beginPath();
  ctx.rect(24.5, -1.65, 14.5, 3.3);
  ctx.fill();
  gunOutline(ctx, 0.85);
  ctx.fillStyle = 'rgba(226,232,240,0.35)';
  ctx.fillRect(25, -1.1, 13, 0.8);
  // hooded front sight post & angled slant muzzle brake
  ctx.fillStyle = '#16191f';
  ctx.fillRect(34, -2.9, 2.8, 5.8);
  ctx.fillStyle = '#2e343e';
  ctx.fillRect(38.2, -2.1, 3.2, 4.2);
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(40.4, -1.3, 1.2, 2.6);
}

function sniperRifle(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.roundRect(-18.5, 0.6, 68, 5.6, 1.8);
  ctx.fill();
  // long full-length Mosin walnut stock
  ctx.fillStyle = '#6c3e1e';
  ctx.beginPath();
  ctx.roundRect(-19, -2.7, 45, 5.4, 1.5);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(-19.2, -2.7, 2.2, 5.4);
  ctx.fillStyle = 'rgba(196,136,78,0.35)';
  ctx.fillRect(-15, -1.8, 34, 0.9);
  // gleaming brass barrel bands
  ctx.fillStyle = '#d4a648';
  ctx.fillRect(11.5, -2.8, 2.0, 5.6);
  ctx.fillRect(22.5, -2.6, 2.0, 5.2);
  // steel receiver & chrome bent bolt handle with ball knob
  ctx.fillStyle = '#2a3038';
  ctx.beginPath();
  ctx.roundRect(-3.5, -2.9, 14.5, 5.8, 1.0);
  ctx.fill();
  gunOutline(ctx, 0.9);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(2.0, 2.4, 2.0, 4.8);
  ctx.beginPath();
  ctx.arc(3.0, 7.6, 1.65, 0, TAU);
  ctx.fill();
  gunOutline(ctx, 0.75);
  // long extended heavy steel barrel + slotted muzzle brake
  ctx.fillStyle = '#404854';
  ctx.fillRect(25.5, -1.5, 21.5, 3.0);
  ctx.fillStyle = 'rgba(226,232,240,0.4)';
  ctx.fillRect(26, -1.0, 20, 0.75);
  ctx.fillStyle = '#181c22';
  ctx.beginPath();
  ctx.roundRect(45.5, -2.4, 5.0, 4.8, 0.8);
  ctx.fill();
  gunOutline(ctx, 0.85);
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(47.2, -1.9, 1.1, 3.8);
  // side-mounted telescopic optic scope + blue glass lenses
  ctx.fillStyle = '#15181d';
  ctx.beginPath();
  ctx.roundRect(-3.5, -5.2, 19.5, 4.2, 1.6);
  ctx.fill();
  gunOutline(ctx, 0.9);
  ctx.fillStyle = '#333b46';
  ctx.fillRect(1.0, -5.4, 1.8, 4.6);
  ctx.fillRect(9.5, -5.4, 1.8, 4.6);
  ctx.fillRect(5.2, -5.8, 2.2, 1.8);
  ctx.fillStyle = 'rgba(125,211,252,0.85)';
  ctx.fillRect(14.5, -4.6, 1.6, 3.0);
  ctx.fillRect(-3.4, -4.5, 1.2, 2.8);
}

function smgMp9(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.roundRect(-11, 0.4, 38, 6.2, 1.8);
  ctx.fill();
  // folding tactical wire stock
  ctx.strokeStyle = '#363d48';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-2, -1.8);
  ctx.lineTo(-11.5, -1.8);
  ctx.lineTo(-11.5, 1.8);
  ctx.lineTo(-2, 1.8);
  ctx.stroke();
  ctx.fillStyle = '#181b21';
  ctx.fillRect(-12.5, -2.8, 2.2, 5.6);
  // extended straight stick magazine
  ctx.fillStyle = '#1d222b';
  ctx.beginPath();
  ctx.roundRect(6.5, 2.2, 4.6, 7.6, 1.1);
  ctx.fill();
  gunOutline(ctx, 0.9);
  ctx.fillStyle = '#475569';
  ctx.fillRect(7.4, 3.5, 2.8, 0.8);
  ctx.fillRect(7.4, 5.8, 2.8, 0.8);
  // compact polymer receiver chassis
  ctx.fillStyle = '#29303a';
  ctx.beginPath();
  ctx.roundRect(-3, -3.3, 21.5, 6.6, 1.5);
  ctx.fill();
  gunOutline(ctx, 1.0);
  // top Picatinny rail notches
  ctx.fillStyle = '#475569';
  for (let x = -1; x < 15; x += 2.6) ctx.fillRect(x, -2.4, 1.4, 4.8);
  // compact holographic red-dot optic
  ctx.fillStyle = '#14171d';
  ctx.beginPath();
  ctx.roundRect(1.5, -2.5, 7.5, 5.0, 1.0);
  ctx.fill();
  gunOutline(ctx, 0.85);
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.arc(5.5, 0, 1.15, 0, TAU);
  ctx.fill();
  // front suppressor with knurled collar
  ctx.fillStyle = '#1f242c';
  ctx.beginPath();
  ctx.roundRect(18, -2.3, 9.5, 4.6, 1.2);
  ctx.fill();
  gunOutline(ctx, 0.9);
  ctx.fillStyle = '#475569';
  ctx.fillRect(19.2, -2.0, 1.2, 4.0);
  ctx.fillRect(21.4, -2.0, 1.2, 4.0);
  ctx.fillStyle = 'rgba(226,232,240,0.28)';
  ctx.fillRect(19, -1.5, 7.5, 0.8);
}

function lmgM249(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.36)';
  ctx.beginPath();
  ctx.roundRect(-16, 0.6, 61, 8.2, 2.0);
  ctx.fill();
  // olive-drab 200-round ammo box hanging off left side + brass belt feed
  ctx.fillStyle = '#4e5d3a';
  ctx.beginPath();
  ctx.roundRect(1.5, -10.4, 12.5, 7.2, 1.5);
  ctx.fill();
  gunOutline(ctx, 0.95);
  ctx.fillStyle = '#364128';
  ctx.fillRect(3, -9.2, 9.5, 1.1);
  // gleaming brass cartridge belt feeding into receiver
  for (let x = 4.2; x <= 11.4; x += 2.2) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x, -4.4, 1.5, 2.2);
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(x, -5.0, 1.5, 0.8);
  }
  // rugged heavy buttstock
  ctx.fillStyle = '#252930';
  ctx.beginPath();
  ctx.roundRect(-17, -3.1, 14, 6.2, 1.5);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#14171c';
  ctx.fillRect(-17.2, -3.2, 2.5, 6.4);
  // wide armored receiver & ribbed feed-tray cover
  ctx.fillStyle = '#2f353f';
  ctx.beginPath();
  ctx.roundRect(-4, -4.1, 20.5, 8.2, 1.4);
  ctx.fill();
  gunOutline(ctx, 1.05);
  ctx.fillStyle = '#4b5563';
  for (let x = -1; x < 14; x += 3.2) ctx.fillRect(x, -3.1, 1.6, 6.2);
  // side carrying handle loop
  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(14.5, 3.6);
  ctx.lineTo(19.5, 5.4);
  ctx.lineTo(22.5, 3.0);
  ctx.stroke();
  // folded twin bipod legs along barrel sides
  ctx.fillStyle = '#1c2026';
  ctx.fillRect(28, -4.4, 11, 1.7);
  ctx.fillRect(28, 2.7, 11, 1.7);
  // perforated heavy barrel heat shroud
  ctx.fillStyle = '#374151';
  ctx.beginPath();
  ctx.roundRect(16, -2.9, 15.5, 5.8, 1.2);
  ctx.fill();
  gunOutline(ctx, 0.95);
  ctx.fillStyle = '#111318';
  for (let x = 18; x < 30; x += 2.8) {
    ctx.beginPath();
    ctx.arc(x, -1.2, 0.75, 0, TAU);
    ctx.arc(x, 1.2, 0.75, 0, TAU);
    ctx.fill();
  }
  // heavy barrel + birdcage flash hider
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(31, -1.7, 11.5, 3.4);
  ctx.fillStyle = '#181c22';
  ctx.beginPath();
  ctx.rect(41.5, -2.4, 3.8, 4.8);
  ctx.fill();
  gunOutline(ctx, 0.85);
}

function railgun(ctx: CanvasRenderingContext2D, sway: number) {
  const pulse = 0.75 + Math.sin(sway * 7) * 0.25;
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.36)';
  ctx.beginPath();
  ctx.roundRect(-15.5, 0.8, 63, 7.6, 2.0);
  ctx.fill();
  // glowing plasma channel behind twin rails
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pg = ctx.createLinearGradient(14, 0, 48, 0);
  pg.addColorStop(0, `rgba(14,165,233,${(0.35 * pulse).toFixed(2)})`);
  pg.addColorStop(0.7, `rgba(56,189,248,${(0.75 * pulse).toFixed(2)})`);
  pg.addColorStop(1, `rgba(224,242,254,${(0.95 * pulse).toFixed(2)})`);
  ctx.fillStyle = pg;
  ctx.fillRect(14, -2.4, 34, 4.8);
  ctx.restore();
  // industrial white & slate bullpup chassis
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.roundRect(-16, -3.5, 14, 7.0, 1.5);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.roundRect(-4, -3.8, 21.5, 7.6, 1.6);
  ctx.fill();
  gunOutline(ctx, 1.0);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-1.5, -2.8, 17, 1.2);
  ctx.fillRect(-1.5, 1.6, 17, 1.2);
  // glowing cyan capacitor bank cells
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(1.5, -1.6, 4.2, 3.2);
  ctx.fillRect(7.2, -1.6, 4.2, 3.2);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(2.2, -0.7, 2.8, 1.4);
  ctx.fillRect(7.9, -0.7, 2.8, 1.4);
  // twin parallel accelerator rails
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(16.5, -3.6, 30.5, 2.0);
  ctx.fillRect(16.5, 1.6, 30.5, 2.0);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.85;
  ctx.strokeRect(16.5, -3.6, 30.5, 2.0);
  ctx.strokeRect(16.5, 1.6, 30.5, 2.0);
  // electromagnetic coil clamps bridging the rails
  ctx.fillStyle = '#1e293b';
  for (const cx of [22.5, 31, 39.5]) ctx.fillRect(cx, -4.1, 2.4, 8.2);
  // crisp razor-white plasma core streak
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(17, -0.75, 29.5, 1.5);
  // flared glowing emitter muzzle
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(46, -2.4, 2.4, 4.8);
}

function drawRangedWeapon(ctx: CanvasRenderingContext2D, weapon: Pose['weapon'], sway: number) {
  switch (weapon) {
    case 'pistol':
      pistol(ctx);
      break;
    case 'revolver':
      revolver(ctx);
      break;
    case 'shotgun':
      shotgun(ctx);
      break;
    case 'sniper':
      sniperRifle(ctx);
      break;
    case 'smg':
      smgMp9(ctx);
      break;
    case 'lmg':
      lmgM249(ctx);
      break;
    case 'railgun':
      railgun(ctx, sway);
      break;
    case 'staff':
      magicStaff(ctx, false, sway);
      break;
    case 'wand':
      magicStaff(ctx, true, sway);
      break;
    case 'rifle':
    default:
      akRifle(ctx);
      break;
  }
}

function stump(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, plane: CutPlane = 'shoulder', cutAng = 0) {
  drawBoneStump(ctx, x, y, r, plane, cutAng);
}

export function creatureLook(type: 'wolf' | 'bear' | 'raptor' | 'trex' | 'alien' | 'alienbrute'): Look {
  if (type === 'wolf') {
    return {
      skin: '#7b7872', skinDark: '#4f4c48', shirt: '#68645e', shirt2: '#46433e',
      pants: '#46433e', hair: '#3a3732', hairStyle: 0, shoes: '#222', pack: null, hat: null,
      creature: 'wolf', scale: 1.0, shirtless: true, v: Math.random(),
    };
  }
  if (type === 'bear') {
    return {
      skin: '#5c3c24', skinDark: '#3b2414', shirt: '#4f321c', shirt2: '#331f11',
      pants: '#331f11', hair: '#2e1b0d', hairStyle: 0, shoes: '#1c1108', pack: null, hat: null,
      creature: 'bear', scale: 1.55, shirtless: true, v: Math.random(),
    };
  }
  if (type === 'raptor') {
    return {
      skin: '#5c7c3b', skinDark: '#384f22', shirt: '#48682c', shirt2: '#2d441b',
      pants: '#344f1e', hair: '#a84422', hairStyle: 0, shoes: '#222', pack: null, hat: null,
      creature: 'raptor', scale: 1.25, shirtless: true, v: Math.random(),
    };
  }
  if (type === 'trex') {
    return {
      skin: '#4f5e34', skinDark: '#2f3a1c', shirt: '#43522b', shirt2: '#263016',
      pants: '#2c381c', hair: '#7c2e20', hairStyle: 0, shoes: '#1b2211', pack: null, hat: null,
      creature: 'trex', scale: 2.35, shirtless: true, v: Math.random(),
    };
  }
  if (type === 'alien') {
    return {
      skin: '#9da6c2', skinDark: '#6a728e', shirt: '#3a2b52', shirt2: '#241838',
      pants: '#2a1f3d', hair: '#30ff90', hairStyle: 2, shoes: '#181424', pack: '#251a36', hat: null,
      vest: '#4a3568', creature: 'alien', scale: 1.12, shirtless: false, v: Math.random(),
    };
  }
  // alienbrute
  return {
    skin: '#7e6ea8', skinDark: '#4e3f72', shirt: '#2b1844', shirt2: '#1a0c2c',
    pants: '#1c102e', hair: '#ff3cff', hairStyle: 2, shoes: '#120820', pack: '#3a1a5e', hat: null,
    vest: '#5c2884', creature: 'alienbrute', scale: 1.65, shirtless: false, v: Math.random(),
  };
}

function drawCreature(ctx: CanvasRenderingContext2D, look: Look, p: Pose) {
  const c = look.creature!;
  const sw = Math.sin(p.step) * p.move;
  const jawOpen = p.raise * 0.45;
  ctx.save();
  ctx.translate(p.x, p.y - p.z * 0.62);
  ctx.rotate(p.ang);
  ctx.scale(look.scale * p.sx, look.scale * p.sy);

  if (c === 'wolf') {
    // Wagging bushy tail
    const tw = Math.sin(p.sway * 3.5) * 5;
    ctx.strokeStyle = '#5c5952';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(-22, tw * 0.6, -27, tw);
    ctx.stroke();
    // Paws
    ctx.fillStyle = '#3d3a36';
    ell(ctx, 8 + sw * 5, -7, 4, 2.5);
    ell(ctx, 8 - sw * 5, 7, 4, 2.5);
    ell(ctx, -8 - sw * 5, -7, 4, 2.5);
    ell(ctx, -8 + sw * 5, 7, 4, 2.5);
    // Sleek fur torso
    ctx.fillStyle = look.skin;
    ell(ctx, 0, 0, 14, 7.6);
    ctx.fillStyle = look.skinDark;
    ell(ctx, -4, 0, 8, 5.2);
    // Head + pointed ears + snarling snout
    ctx.fillStyle = look.skin;
    ell(ctx, 13, 0, 7.5, 6.2);
    ctx.fillStyle = '#3d3a36';
    ctx.beginPath();
    ctx.moveTo(10, -5.5); ctx.lineTo(14, -9.5); ctx.lineTo(16, -4); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, 5.5); ctx.lineTo(14, 9.5); ctx.lineTo(16, 4); ctx.fill();
    // Snout
    ctx.fillStyle = '#2d2a26';
    ell(ctx, 21, 0, 4.8, 3.0);
    // Glowing predator amber eyes
    ctx.fillStyle = '#ffd240';
    ell(ctx, 15.5, -2.5, 1.2, 1.0);
    ell(ctx, 15.5, 2.5, 1.2, 1.0);
  } else if (c === 'bear') {
    // Massive muscular grizzly paws
    ctx.fillStyle = '#2b1a0e';
    ell(ctx, 9 + sw * 4.5, -11, 5.5, 4.2);
    ell(ctx, 9 - sw * 4.5, 11, 5.5, 4.2);
    ell(ctx, -10 - sw * 4, -10, 5, 4);
    ell(ctx, -10 + sw * 4, 10, 5, 4);
    // Broad furry body
    ctx.fillStyle = look.skin;
    ell(ctx, -1, 0, 16, 12.5);
    ctx.fillStyle = look.skinDark;
    ell(ctx, -5, 0, 10, 9.5);
    // Big round grizzly head + ears
    ctx.fillStyle = look.skin;
    ell(ctx, 13, 0, 8.8, 8.2);
    ctx.fillStyle = '#2e1b0e';
    ell(ctx, 10, -7.8, 3.1, 3.1);
    ell(ctx, 10, 7.8, 3.1, 3.1);
    ell(ctx, 20.5, 0, 4.2, 3.8);
    ctx.fillStyle = '#ff9830';
    ell(ctx, 15.5, -3, 1.1, 1.0);
    ell(ctx, 15.5, 3, 1.1, 1.0);
  } else if (c === 'raptor') {
    // Whipping sinuous Velociraptor tail
    const tw = Math.sin(p.sway * 4) * 6;
    ctx.strokeStyle = look.skinDark;
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.quadraticCurveTo(-24, tw * 0.5, -34, tw);
    ctx.stroke();
    // Tiger stripes on scaly back
    ctx.fillStyle = look.skin;
    ell(ctx, 0, 0, 14, 7.2);
    ctx.fillStyle = '#263814';
    for (const x of [-6, -1, 4]) ctx.fillRect(x, -5.5, 2.2, 11);
    // Feathered crimson crest
    ctx.fillStyle = '#c83b24';
    ell(ctx, 11, 0, 6, 2.4);
    // Long serrated snout
    ctx.fillStyle = look.skin;
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(27, -2 - jawOpen * 3);
    ctx.lineTo(27, 2 + jawOpen * 3);
    ctx.lineTo(10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3d4';
    ctx.fillRect(19, -2.5, 5, 1.2);
    ctx.fillRect(19, 1.3, 5, 1.2);
    ctx.fillStyle = '#ffdd30';
    ell(ctx, 16, -2.8, 1.4, 1.1);
    ell(ctx, 16, 2.8, 1.4, 1.1);
  } else if (c === 'trex') {
    // COLOSSAL T-REX BOSS!
    const tw = Math.sin(p.sway * 2.2) * 8;
    ctx.strokeStyle = look.skinDark;
    ctx.lineWidth = 9.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.quadraticCurveTo(-28, tw * 0.5, -42, tw);
    ctx.stroke();
    // Heavy stomping hind legs
    ctx.fillStyle = '#2c361a';
    ell(ctx, -4 + sw * 6, -12, 9, 5.5);
    ell(ctx, -4 - sw * 6, 12, 9, 5.5);
    // Massive scaly torso + dark stripes
    ctx.fillStyle = look.skin;
    ell(ctx, 0, 0, 18, 11.5);
    ctx.fillStyle = '#2c3318';
    for (const x of [-10, -4, 2, 8]) ctx.fillRect(x, -9.5, 3.2, 19);
    // Tiny T-Rex arms
    ctx.fillStyle = look.skinDark;
    ell(ctx, 11, -9, 4.5, 2.1);
    ell(ctx, 11, 9, 4.5, 2.1);
    // Enormous skull + gaping serrated jaws!
    ctx.fillStyle = look.skin;
    ell(ctx, 16, 0, 11, 8.8);
    ctx.fillStyle = '#5c1414';
    ctx.beginPath();
    ctx.moveTo(20, -4 - jawOpen * 5);
    ctx.lineTo(32, -3.5 - jawOpen * 7);
    ctx.lineTo(32, 3.5 + jawOpen * 7);
    ctx.lineTo(20, 4 + jawOpen * 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = look.skin;
    ctx.fillRect(19, -5.5 - jawOpen * 2, 13, 3.2);
    ctx.fillRect(19, 2.5 + jawOpen * 2, 13, 3.2);
    // Ivory razor teeth
    ctx.fillStyle = '#fff9e6';
    for (const tx of [22, 26, 30]) {
      ctx.fillRect(tx, -3, 1.8, 1.8);
      ctx.fillRect(tx, 1.2, 1.8, 1.8);
    }
    ctx.fillStyle = '#ff4a20';
    ell(ctx, 19, -4.5, 1.7, 1.3);
    ell(ctx, 19, 4.5, 1.7, 1.3);
  } else {
    // ALIEN / ALIEN BRUTE (bio-mech armor + glowing plasma gun + obsidian eyes!)
    const isBrute = c === 'alienbrute';
    ctx.fillStyle = look.shirt;
    ell(ctx, 0, 0, isBrute ? 10.5 : 8.5, isBrute ? 17.5 : 14.5);
    // Glowing shoulder energy core
    ctx.fillStyle = isBrute ? '#ff40ff' : '#38ff90';
    ell(ctx, -2, -10, 2.8, 2.8);
    ell(ctx, -2, 10, 2.8, 2.8);
    // Arms + sleek Plasma Weapon
    arm(ctx, look, 0, -12, 20, -4, -3, 0);
    arm(ctx, look, 0, 12, 15, 5, 3, 0);
    ctx.save();
    ctx.translate(16, 2);
    ctx.fillStyle = '#221436';
    ctx.beginPath();
    ctx.roundRect(-6, -3.2, isBrute ? 28 : 22, isBrute ? 6.4 : 5.0, 2);
    ctx.fill();
    ctx.fillStyle = isBrute ? '#ff4aff' : '#3cff9a';
    ctx.fillRect(4, -1.6, isBrute ? 18 : 14, 3.2);
    ctx.restore();
    // Elongated alien cranium + huge black almond eyes
    ctx.fillStyle = look.skin;
    ell(ctx, 0, 0, isBrute ? 9.5 : 8.6, isBrute ? 7.4 : 6.4);
    ctx.fillStyle = '#090910';
    ell(ctx, 5.2, -2.9, 2.5, 1.6, -0.35);
    ell(ctx, 5.2, 2.9, 2.5, 1.6, 0.35);
    if (isBrute) {
      // Swept chitin horns
      ctx.strokeStyle = '#d4b8ff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -6); ctx.lineTo(-10, -11);
      ctx.moveTo(0, 6); ctx.lineTo(-10, 11);
      ctx.stroke();
    }
  }

  // Damage flash
  if (p.flash > 0.01) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.75, p.flash * 0.6)})`;
    ell(ctx, 2, 0, 13, 10);
  }
  ctx.restore();
}

function revolver(ctx: CanvasRenderingContext2D) {
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.roundRect(-7.5, 0.2, 31, 5.4, 1.6);
  ctx.fill();
  // checkered walnut grip + brass butt cap
  ctx.fillStyle = '#73411d';
  ctx.beginPath();
  ctx.roundRect(-8, -2.2, 8.5, 4.4, 1.4);
  ctx.fill();
  gunOutline(ctx, 0.95);
  ctx.fillStyle = '#d4a648';
  ctx.fillRect(-8.1, -2.1, 1.6, 4.2);
  // brushed steel hammer spur
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-1.5, -1.4, 2.2, 2.8);
  // rounded stainless frame & long barrel
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.roundRect(-0.5, -2.2, 8.5, 4.4, 1.0);
  ctx.fill();
  gunOutline(ctx, 0.9);
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.rect(7.5, -1.6, 15.8, 3.2);
  ctx.fill();
  gunOutline(ctx, 0.85);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(8.2, -1.0, 14.2, 0.9);
  // wide fluted 6-chamber cylinder
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.roundRect(1.5, -3.5, 5.2, 7.0, 1.6);
  ctx.fill();
  gunOutline(ctx, 0.95);
  ctx.fillStyle = '#334155';
  ctx.fillRect(2.1, -2.0, 4.0, 0.85);
  ctx.fillRect(2.1, 1.15, 4.0, 0.85);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(2.1, -0.45, 4.0, 0.9);
  // brass front sight blade + bore
  ctx.fillStyle = '#facc15';
  ctx.fillRect(21.0, -0.8, 1.6, 1.6);
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(22.8, -1.1, 1.2, 2.2);
}

function magicStaff(ctx: CanvasRenderingContext2D, isWitch: boolean, sway: number) {
  const pulse = 1 + Math.sin(sway * 8) * 0.2;
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(-13, 0.5, 40, 3.2);
  // carved tapered shaft
  ctx.fillStyle = isWitch ? '#3b1c47' : '#693d1c';
  ctx.beginPath();
  ctx.roundRect(-14, -1.9, 39, 3.8, 1.5);
  ctx.fill();
  gunOutline(ctx, 0.9);
  // ornate ferrule bands
  ctx.fillStyle = isWitch ? '#c084fc' : '#eab308';
  ctx.fillRect(-4, -2.3, 2.4, 4.6);
  ctx.fillRect(10, -2.3, 2.4, 4.6);
  ctx.fillRect(20, -2.6, 2.8, 5.2);
  // forked claw cradle gripping the orb
  ctx.strokeStyle = isWitch ? '#e9d5ff' : '#f59e0b';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(22.5, -2.2);
  ctx.quadraticCurveTo(28, -6.5, 31.5, -2.6);
  ctx.moveTo(22.5, 2.2);
  ctx.quadraticCurveTo(28, 6.5, 31.5, 2.6);
  ctx.stroke();
  // outer radiant halo
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const hg = ctx.createRadialGradient(28.5, 0, 1, 28.5, 0, 12 * pulse);
  hg.addColorStop(0, isWitch ? 'rgba(192,132,252,0.85)' : 'rgba(255,150,30,0.88)');
  hg.addColorStop(1, 'rgba(255,100,0,0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(28.5, 0, 12 * pulse, 0, TAU);
  ctx.fill();
  ctx.restore();
  // pulsing arcane orb core
  ctx.fillStyle = isWitch ? '#a855f7' : '#ff7b18';
  ctx.beginPath();
  ctx.arc(28.5, 0, 5.4 * pulse, 0, TAU);
  ctx.fill();
  ctx.fillStyle = isWitch ? '#f3e8ff' : '#fff59d';
  ctx.beginPath();
  ctx.arc(28.5, 0, 2.6 * pulse, 0, TAU);
  ctx.fill();
}

function runeBlade(ctx: CanvasRenderingContext2D, blade: number) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-8, -2.2, 9, 4.4);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(1, -7, 3.2, 14);
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(4, -3.2);
  ctx.lineTo(38, -2.2);
  ctx.lineTo(44, 0);
  ctx.lineTo(38, 2.2);
  ctx.lineTo(4, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (blade > 0.1) {
    ctx.fillStyle = 'rgba(130,0,10,0.65)';
    ctx.fillRect(10, -2, 22 * Math.min(1, blade), 4);
  }
}

function hellBlade(ctx: CanvasRenderingContext2D, sway: number) {
  ctx.fillStyle = '#1c070c';
  ctx.fillRect(-10, -2.8, 12, 5.6);
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(1, -9.5, 4.5, 19);
  ctx.fillStyle = '#1f0b10';
  ctx.beginPath();
  ctx.moveTo(5.5, -5.2);
  ctx.lineTo(42, -4.4);
  ctx.lineTo(52, 0);
  ctx.lineTo(42, 4.4);
  ctx.lineTo(5.5, 5.2);
  ctx.closePath();
  ctx.fill();
  const glow = 0.72 + 0.28 * Math.sin(sway * 11);
  ctx.strokeStyle = `rgba(255,110,24,${glow.toFixed(2)})`;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = `rgba(255,200,80,${(glow * 0.9).toFixed(2)})`;
  ctx.fillRect(10, -1.6, 30, 3.2);
}

function drawFantasyHeadgear(ctx: CanvasRenderingContext2D, look: Look, angDiff: number, sway: number) {
  const fh = look.fantasyHat;
  if (!fh) return;
  ctx.save();
  ctx.translate(1.2, 0);
  ctx.rotate(angDiff);
  if (fh === 'cowboy' || fh === 'sheriff') {
    const col = fh === 'sheriff' ? '#ece4d0' : '#633c1b';
    const band = fh === 'sheriff' ? '#ca8a04' : '#3a1f0a';
    // Wide oval Stetson brim
    ctx.fillStyle = col;
    ell(ctx, 0, 0, 12.2, 9.8);
    ctx.strokeStyle = band;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Pinched crown + band
    ctx.fillStyle = band;
    ell(ctx, 0, 0, 7.6, 6.2);
    ctx.fillStyle = col;
    ell(ctx, 0, 0, 6.2, 4.8);
    ctx.fillStyle = band;
    ctx.fillRect(-3.8, -1.2, 7.6, 2.4);
  } else if (fh === 'witch' || fh === 'wizard') {
    const brimCol = fh === 'witch' ? '#240f36' : '#1e3a8a';
    const bandCol = fh === 'witch' ? '#a855f7' : '#fbbf24';
    ctx.fillStyle = brimCol;
    ell(ctx, 0, 0, 12.8, 12.8);
    ctx.strokeStyle = bandCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Crooked / tall pointed hat tip
    const tipX = -8 + Math.sin(sway * 1.6) * 1.4;
    ctx.fillStyle = brimCol;
    ctx.beginPath();
    ctx.moveTo(4, -5.5);
    ctx.lineTo(tipX, 0);
    ctx.lineTo(4, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = bandCol;
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, TAU);
    ctx.fill();
    if (fh === 'wizard') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-4.5, -1.2, 1.3, 0, TAU);
      ctx.arc(-2.5, 2.2, 1.1, 0, TAU);
      ctx.fill();
    }
  } else if (fh === 'horns') {
    // Curved obsidian demon horns!
    ctx.strokeStyle = '#1f0b0e';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -5);
    ctx.quadraticCurveTo(9, -11, 5, -14);
    ctx.moveTo(2, 5);
    ctx.quadraticCurveTo(9, 11, 5, 14);
    ctx.stroke();
    // Glowing hellfire eyes
    ctx.fillStyle = '#ff9d2e';
    ctx.fillRect(5.2, -3.2, 2.2, 1.8);
    ctx.fillRect(5.2, 1.4, 2.2, 1.8);
  } else if (fh === 'crown') {
    // Demon King colossal twin obsidian horns + blazing golden-magma crown!
    ctx.strokeStyle = '#120306';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1, -6);
    ctx.quadraticCurveTo(10, -16, 1, -21);
    ctx.moveTo(1, 6);
    ctx.quadraticCurveTo(10, 16, 1, 21);
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-4, -6);
    ctx.lineTo(3, -8);
    ctx.lineTo(5, 0);
    ctx.lineTo(3, 8);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ff2e4c';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Burning magma eyes
    ctx.fillStyle = '#fff59d';
    ctx.fillRect(5.6, -3.8, 2.6, 2.2);
    ctx.fillRect(5.6, 1.6, 2.6, 2.2);
  }
  ctx.restore();
}

export function drawHuman(ctx: CanvasRenderingContext2D, look: Look, p: Pose) {
  if (look.titan && TITAN_SPRITES.topdown) {
    const s = look.scale * (1 + p.z * 0.0045);
    const bob = Math.sin(p.step * 1.6) * 2.4 * p.move + Math.sin(p.sway * 1.3) * 1.2;
    const isColossus = look.titan === 'colossus';
    const spr = TITAN_SPRITES.topdown;
    const lost = p.lost;
    ctx.save();
    ctx.translate(p.x, p.y - p.z * 0.55);
    // Ground contact shadow
    ctx.fillStyle = isColossus ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 22 * s, 16 * s, p.ang, 0, TAU);
    ctx.fill();
    // Stomp warning aura on Colossus / attacking Titan
    if (look.aura) {
      ctx.fillStyle = look.aura;
      ctx.beginPath();
      ctx.arc(0, 0, (isColossus ? 28 : 22) * s + Math.sin(p.sway * 2.2) * 3, 0, TAU);
      ctx.fill();
    }
    ctx.rotate(p.ang - Math.PI * 0.5 + Math.sin(p.step) * 0.08 * p.move);
    ctx.translate(0, bob * 0.65);
    ctx.scale(p.sx, p.sy);
    const w = 52 * s;
    const h = w * (spr.height / spr.width);
    if (p.flash > 0.05) {
      ctx.filter = `brightness(${(1 + p.flash * 1.4).toFixed(2)})`;
    }
    ctx.drawImage(spr, -w * 0.5, -h * 0.5, w, h);
    ctx.filter = 'none';
    // Show bone cross-section stump decals when limbs are severed!
    if (lost) {
      const stumpSingle = TITAN_SPRITES.stump_single;
      const stumpDouble = TITAN_SPRITES.stump_double;
      const stumpSpine = TITAN_SPRITES.stump_spine;
      if (lost.head && stumpSpine) {
        const sw = 15 * s;
        ctx.drawImage(stumpSpine, -sw * 0.5, -h * 0.25 - sw * 0.5, sw, sw);
      }
      if (lost.armL && stumpSingle) {
        const sw = 14 * s;
        ctx.drawImage(stumpSingle, -w * 0.34 - sw * 0.5, -sw * 0.5, sw, sw);
      }
      if (lost.armR && stumpDouble) {
        const sw = 14 * s;
        ctx.drawImage(stumpDouble, w * 0.34 - sw * 0.5, -sw * 0.5, sw, sw);
      }
    }
    // Rising wispy steam puffs from shoulders
    if (TITAN_SPRITES.steam) {
      const st = TITAN_SPRITES.steam;
      const phase = (p.sway * 0.9 + look.v * 7) % 1;
      ctx.globalAlpha = (1 - phase) * (isColossus ? 0.7 : 0.42);
      const sw = (isColossus ? 28 : 19) * s * (0.7 + phase * 0.65);
      ctx.drawImage(st, -w * 0.38 - sw * 0.5, -phase * 22 * s - sw * 0.5, sw, sw);
      const p2 = (phase + 0.5) % 1;
      ctx.globalAlpha = (1 - p2) * (isColossus ? 0.65 : 0.38);
      const sw2 = (isColossus ? 26 : 17) * s * (0.7 + p2 * 0.65);
      ctx.drawImage(st, w * 0.34 - sw2 * 0.5, -p2 * 22 * s - sw2 * 0.5, sw2, sw2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    return;
  }
  if (look.creature) {
    drawCreature(ctx, look, p);
    return;
  }
  const s = look.scale * (1 + p.z * 0.0045);
  const lost = p.lost;
  const intact =
    !lost ||
    (!lost.head && !lost.armL && !lost.armR && !lost.legL && !lost.legR && !lost.bisected && !p.chestOpen);

  // Render our baked 3D Armored Knight (from armored-knight.glb) with REAL independently swinging greatsword!
  if (p.samurai && KNIGHT_BODY) {
    ctx.save();
    ctx.translate(p.x, p.y - p.z * 0.62);
    // Alive breathing + stride bob + heroic shoulder twist during swings
    const bob = Math.sin(p.step * 2) * 1.6 * p.move + Math.sin(p.sway * 1.6) * 0.85;
    const isAttacking = p.arms === 'melee' && (Math.abs(p.weaponAng - 0.5) > 0.22 || p.glint > 0.02);
    const torsoTwist = p.arms === 'melee' ? (p.weaponAng - 0.5) * 0.28 : 0;
    const recoilPush = p.arms === 'pistol' || p.arms === 'rifle' ? -p.raise * 3.2 : 0;
    ctx.rotate(p.ang + 0.08 + torsoTwist);
    ctx.translate(recoilPush, bob * 0.5);
    ctx.scale(s * p.sx, s * p.sy);

    // Draw sword-free Armored Knight body (zero fused statue sword!)
    const drawSz = 112;
    ctx.drawImage(KNIGHT_BODY, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);

    // Independently animated REAL blood-stained greatsword from armored-knight.glb!
    if (p.arms === 'melee' && KNIGHT_SWORD) {
      ctx.save();
      // Anchor locked directly at the knight's gauntlets
      ctx.translate(10, 9);
      // Full dynamic rotation driven by idle sway, walk stride, AND full 200° 4-hit combo swings!
      const idleSwing = Math.sin(p.sway * 1.15) * 0.09 + Math.sin(p.step) * 0.14 * p.move;
      const finalAng = p.weaponAng - torsoTwist - 0.08 + (isAttacking ? 0 : idleSwing);
      ctx.rotate(finalAng);
      const swW = 68;
      const swH = 19;
      // Ground shadow beneath the swinging blade
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(-2, -swH * 0.5 + 6, swW, swH * 0.52);
      // Crisp bright motion smear glow while actively cleaving!
      if (isAttacking) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const sg = ctx.createLinearGradient(0, 0, swW, 0);
        sg.addColorStop(0, 'rgba(180,235,255,0)');
        sg.addColorStop(0.55, 'rgba(110,220,255,0.28)');
        sg.addColorStop(1, 'rgba(255,255,255,0.52)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(8, -swH * 0.5);
        ctx.lineTo(swW + 2, -swH * 0.65);
        ctx.lineTo(swW + 2, swH * 0.65);
        ctx.lineTo(8, swH * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Real baked steel greatsword with blood-stained edge!
      ctx.drawImage(KNIGHT_SWORD, -5, -swH * 0.5, swW, swH);

      // Sharp glowing steel gleam along edge when swinging or uppercut finisher!
      if (p.glint > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(195,240,255,${(p.glint * 0.95).toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(swW - 3, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle crimson battle-soaked sheen on armor (no offscreen bleed onto ground!)
    if (p.bloodHands > 0.2) {
      const ba = Math.min(0.24, p.bloodHands * 0.2);
      const bg = ctx.createRadialGradient(4, 2, 3, 2, 2, 26);
      bg.addColorStop(0, `rgba(185,20,28,${ba.toFixed(3)})`);
      bg.addColorStop(1, 'rgba(185,20,28,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(2, 2, 26, 0, TAU);
      ctx.fill();
    }

    // Render actual detailed gun / staff skin locked to the knight's aim and gauntlets!
    if (p.arms === 'rifle' || p.arms === 'pistol') {
      const isShort = p.arms === 'pistol';
      const rc = p.raise * (isShort ? 5 : 6.5);
      ctx.save();
      // Counter-rotate sprite's baked 0.08 rad offset so barrels track exact bullet aim line
      ctx.rotate(-0.08);
      ctx.translate((isShort ? 21 : 12) - rc, 7.5);
      drawRangedWeapon(ctx, p.weapon, p.sway);
      // Armored steel right gauntlet gripping the weapon
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(-2.5, -2.4, 6.2, 5.6, 2.0);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-0.8, -1.6, 2.8, 1.4);
      // Support hand forward on rifles / shotguns / snipers / LMGs / railgun
      if (!isShort) {
        const fx =
          p.weapon === 'smg'
            ? 13
            : p.weapon === 'railgun'
              ? 14
              : p.weapon === 'shotgun'
                ? 19
                : p.weapon === 'sniper' || p.weapon === 'lmg'
                  ? 20
                  : 18;
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.roundRect(fx - 2.4, -2.2, 5.2, 4.8, 1.8);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
      ctx.restore();
    } else if (p.arms === 'bomb' && p.bomb) {
      const bc =
        p.bomb === 'he'
          ? '#ff6438'
          : p.bomb === 'flash'
            ? '#e6f6ff'
            : p.bomb === 'smoke'
              ? '#94a3b8'
              : p.bomb === 'molotov'
                ? '#ff9d2e'
                : '#ff2e4c';
      ctx.fillStyle = bc;
      ctx.beginPath();
      ctx.arc(18, 10, 5.5, 0, TAU);
      ctx.fill();
    }

    // White impact flash when hurt/i-frames
    if (p.flash > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.75, p.flash * 0.65);
      ctx.drawImage(KNIGHT_BODY, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
    }

    ctx.restore();
    return;
  }

  // Use REAL downloaded CC0 animated zombie character sprite frames when zombie is intact!
  if (p.arms === 'zombie' && intact && !p.crawling) {
    const sp =
      p.raise > 0.35
        ? Z_SPRITES.attack
        : p.move > 0.18
          ? Math.sin(p.step) >= 0
            ? Z_SPRITES.move0
            : Z_SPRITES.move1
          : Z_SPRITES.idle;
    if (sp) {
      ctx.save();
      ctx.translate(p.x, p.y - p.z * 0.62);
      ctx.rotate(p.ang);
      const drawSz = 56 * s;
      ctx.drawImage(sp, -drawSz * 0.45, -drawSz * 0.5, drawSz, drawSz);
      if (p.flash > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.8, p.flash * 0.7);
        ctx.drawImage(sp, -drawSz * 0.45, -drawSz * 0.5, drawSz, drawSz);
      }
      ctx.restore();
      return;
    }
  }

  ctx.save();
  ctx.translate(p.x, p.y - p.z * 0.62);
  ctx.rotate(p.ang);
  ctx.scale(s * p.sx, s * p.sy);

  // Glowing high-fantasy arcane / hellfire aura underneath character
  if (look.aura) {
    const ar = (look.fantasyHat === 'crown' ? 32 : 22) + Math.sin(p.sway * 3.8) * 3.4;
    const ag = ctx.createRadialGradient(0, 0, 4, 0, 0, ar);
    ag.addColorStop(0, look.aura);
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, ar, 0, TAU);
    ctx.fill();
  }
  // Animated demon bat wings!
  if (look.wings) {
    const flap = Math.sin(p.sway * 4.2) * 5;
    ctx.fillStyle = look.wings;
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-4, sd * 8);
      ctx.quadraticCurveTo(-18, sd * (24 + flap), -26, sd * (14 + flap * 0.5));
      ctx.quadraticCurveTo(-18, sd * 12, -13, sd * 16);
      ctx.quadraticCurveTo(-11, sd * 9, -6, sd * 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,80,30,0.45)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }
  // Flowing medieval cape/cloak trailing behind knights, footmen, shieldbearers & archers!
  if (look.cape) {
    const fl = Math.sin(p.sway * 1.9) * (2.5 + p.move * 4);
    const cl = 16 + p.move * 7;
    ctx.fillStyle = look.cape;
    ctx.beginPath();
    ctx.moveTo(-4, -13);
    ctx.quadraticCurveTo(-cl, -10 + fl * 0.4, -cl - 6, -6 + fl);
    ctx.lineTo(-cl - 5, 7 + fl);
    ctx.quadraticCurveTo(-cl, 11 + fl * 0.4, -4, 13);
    ctx.closePath();
    ctx.fill();
  }

  const sw = Math.sin(p.step) * 7.5 * p.move;
  // legs (skip if severed)
  if (!lost?.bisected) {
    if (!lost?.legL) {
      ctx.fillStyle = look.pants;
      ell(ctx, sw * 0.6 - 1, -5.6, 8.4, 4.6);
      ctx.fillStyle = look.shoes;
      ell(ctx, sw + 3, -5.6, 5.8, 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ell(ctx, sw + 4, -6.4, 3, 1.2);
    }
    if (!lost?.legR) {
      ctx.fillStyle = look.pants;
      ell(ctx, -sw * 0.6 - 1, 5.6, 8.4, 4.6);
      ctx.fillStyle = look.shoes;
      ell(ctx, -sw + 3, 5.6, 5.8, 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ell(ctx, -sw + 4, 4.8, 3, 1.2);
    }
  }

  // samurai hip scabbard (saya)
  if (p.samurai) {
    ctx.save();
    ctx.rotate(-0.28);
    ctx.fillStyle = '#151519';
    ctx.beginPath();
    ctx.roundRect(-34, -14, 34, 3.8, 1.8);
    ctx.fill();
    ctx.fillStyle = '#b48f3e';
    ctx.fillRect(-34, -14, 3, 3.8);
    ctx.fillRect(-5, -14, 3.5, 3.8);
    ctx.restore();
  }

  // backpack
  if (look.pack) {
    ctx.fillStyle = look.pack;
    ctx.beginPath();
    ctx.roundRect(-16.5, -8.5, 10, 17, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-13, -8.5, 1.4, 17);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(-16, -8, 3, 16);
  }

  // torso (elongate slightly when crawling legless across the pavement!)
  const tl = p.lean + (p.crawling ? 4 : 0);
  ctx.save();
  ctx.translate(tl, 0);
  if (p.crawling) {
    ctx.fillStyle = look.shirtless ? look.skin : look.shirt;
    ell(ctx, -4, 0, 14, 12.5);
    stump(ctx, -14, 0, 5.2, 'lumbar');
  } else {
    ctx.fillStyle = look.shirtless ? look.skin : look.shirt;
    ell(ctx, 0, 0, 8.6, 16);
  }
  if (p.chestOpen) {
    // Torn chest cavity revealing real sternum & curved thoracic rib pairs!
    ctx.fillStyle = '#5a050b';
    ell(ctx, 2.5, 0, 5.2, 8.2);
    ctx.strokeStyle = '#efe7d2';
    ctx.lineWidth = 1.25;
    for (const ry of [-5.2, -2.6, 0, 2.6, 5.2]) {
      ctx.beginPath();
      ctx.moveTo(2.4, ry);
      ctx.quadraticCurveTo(5.6, ry * 0.85, 6.2, ry * 0.5);
      ctx.stroke();
    }
  }
  if (p.samurai) {
    // Crimson samurai chest haori + crossed tactical straps + layered sode shoulder plates!
    ctx.fillStyle = '#18181f';
    ctx.fillRect(-3.5, -14, 7, 28);
    ctx.strokeStyle = '#c89e44';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-5, -11);
    ctx.lineTo(5, 11);
    ctx.moveTo(-5, 11);
    ctx.lineTo(5, -11);
    ctx.stroke();
    // Layered crimson/black shoulder pauldrons (sode)
    for (const sd of [-1, 1]) {
      ctx.fillStyle = '#8b1a19';
      ell(ctx, -0.5, sd * 13.5, 6.2, 4.4);
      ctx.fillStyle = '#c42b28';
      ell(ctx, 1.0, sd * 13.5, 4.2, 3.0);
      ctx.strokeStyle = 'rgba(200,158,68,0.65)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, sd * 13.5, 5.8, 4.0, 0, 0, TAU);
      ctx.stroke();
    }
  } else if (look.shirtless) {
    ctx.fillStyle = look.skinDark;
    ell(ctx, 1.5, -5, 3.2, 3.2);
    ell(ctx, 1.5, 5, 3.2, 3.2);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ell(ctx, -3, 0, 4.5, 13);
  } else {
    ctx.fillStyle = look.shirt2;
    ctx.globalAlpha = 0.45;
    ell(ctx, -2, 0, 5.5, 13);
    ctx.globalAlpha = 1;
    // shoulder seams/ collar
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(1, -9);
    ctx.lineTo(1, 9);
    ctx.stroke();
    if (look.vest) {
      // tactical ballistic plate carrier & shoulder straps
      ctx.fillStyle = look.vest;
      ctx.beginPath();
      ctx.roundRect(-6.8, -11.8, 13.6, 23.6, 3.2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(3.2, -9.5, 2.6, 19);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-3.8, -9.5, 2.2, 5.2);
      ctx.fillRect(-3.8, 4.3, 2.2, 5.2);
      if (look.helmet) {
        // heavy riot armor shoulder pauldrons
        for (const sd of [-1, 1]) {
          ctx.fillStyle = look.helmetTint ?? '#2c323b';
          ell(ctx, -0.5, sd * 13.5, 6.2, 4.2);
          ctx.fillStyle = look.armband === '#c81c22' ? '#5e2226' : look.allyBadge ? '#2fa882' : '#4a5362';
          ell(ctx, 1.0, sd * 13.5, 3.8, 2.6);
        }
      }
    }
    if (look.armband) {
      // Distinctive faction armband on left shoulder (crimson red for Iron Guard, emerald for Allies)
      ctx.fillStyle = look.armband;
      ctx.fillRect(-3.6, -15.6, 7.2, 4.4);
      ctx.fillStyle = look.allyBadge ? '#e8fff6' : '#141416';
      ctx.fillRect(-1.4, -14.8, 2.8, 2.8);
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.6, 16, 0, 0, TAU);
  ctx.stroke();
  // stains (strictly victim's exact blood color!)
  const sc = stainCol(p.bloodKind ?? 'red', 0.88);
  for (const st of p.stains) {
    ctx.fillStyle = sc;
    ell(ctx, st.x, st.y, st.r, st.r * 0.8);
    if (st.r > 2.6) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ell(ctx, st.x - st.r * 0.25, st.y - st.r * 0.3, st.r * 0.35, st.r * 0.2);
    }
  }
  ctx.restore();

  // arms
  const sh = 12.8;
  switch (p.arms) {
    case 'idle': {
      const a = Math.sin(p.step) * 6 * p.move;
      arm(ctx, look, 0, -sh, 3 - a, -17, -2, p.bloodHands);
      arm(ctx, look, 0, sh, 3 + a, 17, 2, p.bloodHands);
      break;
    }
    case 'zombie': {
      const r = 22 + p.raise * 9;
      const sy = Math.sin(p.sway) * 2.2;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, r, -9 + sy, -3, 0);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else arm(ctx, look, 0, sh, r - 1, 9 - sy, 3, 0);
      break;
    }
    case 'melee': {
      const wa = p.weaponAng;
      const hx = Math.cos(wa) * 17 + 2;
      const hy = sh + Math.sin(wa) * 15 - 3;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, 8 - wa * 2, -16 + wa * 3, -2, p.bloodHands);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        arm(ctx, look, 0, sh, hx, hy, 3, p.bloodHands);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(wa);
        if (p.weapon === 'katana') katana(ctx, p.blade, p.glint);
        else if (p.weapon === 'machete') machete(ctx, p.blade);
        else if (p.weapon === 'sword') broadsword(ctx, p.blade, false);
        else if (p.weapon === 'greatsword') broadsword(ctx, p.blade, true);
        else if (p.weapon === 'spear') spear(ctx, p.blade);
        else if (p.weapon === 'runeblade') runeBlade(ctx, p.blade);
        else if (p.weapon === 'hellblade') hellBlade(ctx, p.sway);
        ctx.restore();
      }
      break;
    }
    case 'shield': {
      const wa = p.weaponAng;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else {
        arm(ctx, look, 0, -sh, 15, -11, -3, p.bloodHands);
        towerShield(ctx, p.blockT ?? 0);
      }
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        const thrust = p.raise * 12;
        arm(ctx, look, 0, sh, 12 + thrust, 10, 3, p.bloodHands);
        ctx.save();
        ctx.translate(10 + thrust, 10);
        ctx.rotate(wa * 0.25);
        spear(ctx, p.blade);
        ctx.restore();
      }
      break;
    }
    case 'bow': {
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, 20, -2, -2, p.bloodHands);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        arm(ctx, look, 0, sh, 10 - p.raise * 8, 5, 3, p.bloodHands);
        ctx.save();
        ctx.translate(18, 0);
        longbow(ctx, p.raise);
        ctx.restore();
      }
      break;
    }
    case 'xbow': {
      const rc = p.raise * 5;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, 22 - rc, -1.5, -2, p.bloodHands);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        arm(ctx, look, 0, sh, 11 - rc, 4.5, 3, p.bloodHands);
        ctx.save();
        ctx.translate(14 - rc, 1);
        crossbow(ctx, p.raise < 0.25);
        ctx.restore();
      }
      break;
    }
    case 'pistol': {
      const rc = p.raise * 5;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, 22 - rc, -2.8, -2, p.bloodHands);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        arm(ctx, look, 0, sh, 24 - rc, 2.2, 2, p.bloodHands);
        ctx.save();
        ctx.translate(24 - rc, 1.6);
        drawRangedWeapon(ctx, p.weapon, p.sway);
        ctx.restore();
      }
      break;
    }
    case 'rifle': {
      const rc = p.raise * 6.5;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, 24 - rc, -1.5, -3, p.bloodHands);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        arm(ctx, look, 0, sh, 12 - rc, 5.2, 3, p.bloodHands);
        ctx.save();
        ctx.translate(14 - rc, 2.6);
        drawRangedWeapon(ctx, p.weapon, p.sway);
        ctx.restore();
      }
      break;
    }
    case 'bomb': {
      const f = p.raise;
      const wind = f === 0 ? 0 : f < 0.22 ? -f / 0.22 : f < 0.56 ? -1 + ((f - 0.22) / 0.34) * 2.15 : 1.15 - ((f - 0.56) / 0.44) * 1.15;
      const hx = 14 + wind * 12;
      const hy = sh - 1 - wind * 4;
      if (lost?.armL) stump(ctx, 2, -sh, 4.2, lost.armLCut ?? 'shoulder', -0.4);
      else arm(ctx, look, 0, -sh, 13 - wind * 5, -9, -2, p.bloodHands);
      if (lost?.armR) stump(ctx, 2, sh, 4.2, lost.armRCut ?? 'shoulder', 0.4);
      else {
        arm(ctx, look, 0, sh, hx, hy, 3, p.bloodHands);
        if (f < 0.36 && p.bomb) {
          ctx.save();
          ctx.translate(hx + 3, hy - 1);
          bombInHand(ctx, p.bomb, p.sway);
          ctx.restore();
        }
      }
      break;
    }
    case 'roll': {
      arm(ctx, look, 0, -sh, 8, -8, -3, p.bloodHands);
      arm(ctx, look, 0, sh, 8, 8, 3, p.bloodHands);
      break;
    }
  }

  // head (or gushing decapitated neck stump with real C3-C4 spine/trachea/carotids!)
  if (lost?.head) {
    stump(ctx, 1.6, 0, 5.8, lost.headCut ?? 'cervical');
  } else {
    head(ctx, look, p.headAng - p.ang, [], look.infected ?? p.arms === 'zombie');
    if (look.fantasyHat) drawFantasyHeadgear(ctx, look, p.headAng - p.ang, p.sway);
    if (look.crest) {
      // Royal knight crimson helmet plume fluttering on top of greathelm!
      ctx.save();
      ctx.translate(1.2, 0);
      ctx.rotate(p.headAng - p.ang);
      const fl = Math.sin(p.sway * 2.2) * (2.5 + p.move * 3.5);
      ctx.fillStyle = look.crest;
      ctx.beginPath();
      ctx.moveTo(4, -2.5);
      ctx.quadraticCurveTo(-8, -3 + fl * 0.4, -17, fl);
      ctx.quadraticCurveTo(-8, 3.5 + fl * 0.4, 4, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (p.samurai) {
      // Crimson shinobi headband + flowing animated tails!
      ctx.save();
      ctx.translate(1.2, 0);
      ctx.rotate(p.headAng - p.ang);
      ctx.strokeStyle = '#c82020';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.1, Math.PI * 0.48, Math.PI * 1.52);
      ctx.stroke();
      const fl1 = Math.sin(p.sway * 2.6) * (3.5 + p.move * 4.5);
      const fl2 = Math.cos(p.sway * 2.1 + 1.1) * (3 + p.move * 4);
      const len = 14 + p.move * 10 + p.z * 0.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#d62828';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6.5, -1.2);
      ctx.quadraticCurveTo(-6.5 - len * 0.5, -3 + fl1 * 0.6, -6.5 - len, -2 + fl1);
      ctx.stroke();
      ctx.strokeStyle = '#9e191b';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-6.5, 1.4);
      ctx.quadraticCurveTo(-6.5 - len * 0.45, 3 + fl2 * 0.6, -6.5 - len * 0.85, 2.5 + fl2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (p.flash > 0.01) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, p.flash * 0.75)})`;
    ell(ctx, tl, 0, 8.6, 16);
    ell(ctx, 1.2, 0, 7.5, 7.2);
  }
  ctx.restore();
}

export function drawCorpse(
  ctx: CanvasRenderingContext2D,
  look: Look,
  x: number,
  y: number,
  ang: number,
  t: number,
  stains: Stain[],
  soak: number,
  lost?: LostParts,
  bloodKind: BloodKind = 'red',
) {
  const f = easeOutCubic(Math.min(1, t));
  const v = look.v;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const s = look.scale * (1.06 - f * 0.06);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  // legs (omit if severed or torso bisected)
  const spread = 4 + v * 7;
  if (!lost?.bisected) {
    for (const sd of [-1, 1]) {
      const missing = sd < 0 ? lost?.legL : lost?.legR;
      if (missing) {
        stump(ctx, -17, sd * 5.5, 4.8, (sd < 0 ? lost?.legLCut : lost?.legRCut) ?? 'femur');
        continue;
      }
      const bend = (v - 0.5) * 8 * sd;
      ctx.strokeStyle = look.pants;
      ctx.lineWidth = 8.6;
      ctx.beginPath();
      ctx.moveTo(-14, sd * 5);
      ctx.lineTo(-27, sd * (5 + spread * 0.5) + bend * 0.4);
      ctx.lineTo(-40 - v * 3, sd * (5 + spread) + bend);
      ctx.stroke();
      ctx.fillStyle = look.shoes;
      ell(ctx, -43 - v * 3, sd * (5 + spread) + bend, 5.4, 3.6, sd * 0.3);
    }
  } else {
    // ragged bisected lumbar L3-L4 cross-section with exposed spine, false ribs & trailing viscera
    stump(ctx, -16, 0, 6.2, 'lumbar');
    // trailing guts ribbons
    ctx.strokeStyle = '#8b1622';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.quadraticCurveTo(-26, -7, -30, -2);
    ctx.moveTo(-18, 4);
    ctx.quadraticCurveTo(-25, 8, -28, 3);
    ctx.stroke();
  }
  // arms
  for (const sd of [-1, 1]) {
    const missing = sd < 0 ? lost?.armL : lost?.armR;
    if (missing) {
      stump(ctx, 11, sd * 11, 4.4, (sd < 0 ? lost?.armLCut : lost?.armRCut) ?? 'shoulder');
      continue;
    }
    const k = sd > 0 ? v : 1 - v;
    ctx.strokeStyle = look.shirtless ? look.skin : look.shirt2;
    ctx.lineWidth = look.shirtless ? 7.2 : 6.6;
    ctx.beginPath();
    ctx.moveTo(12, sd * 12);
    ctx.lineTo(10 - k * 16, sd * (22 + k * 4));
    ctx.lineTo(4 - k * 22, sd * (27 + k * 6) * (0.8 + f * 0.2));
    ctx.stroke();
    ctx.fillStyle = look.skin;
    ell(ctx, 4 - k * 22, sd * (27 + k * 6) * (0.8 + f * 0.2), 3.3, 3.2);
  }
  // torso
  ctx.fillStyle = look.shirtless ? look.skin : look.shirt;
  ell(ctx, 0, 0, lost?.bisected ? 16 : 19, 12.5);
  if (!look.shirtless) {
    ctx.fillStyle = look.shirt2;
    ctx.globalAlpha = 0.4;
    ell(ctx, -2, 0, lost?.bisected ? 10 : 12, 8.5);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, lost?.bisected ? 16 : 19, 12.5, 0, 0, TAU);
  ctx.stroke();
  // blood soaked clothes (exact faction blood color!)
  if (soak > 0.02) {
    ctx.fillStyle = stainCol(bloodKind, Math.min(0.9, soak));
    ctx.beginPath();
    ctx.ellipse(-1 + v * 3, 2 - v * 4, 11 + soak * 5, 7 + soak * 3, v, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${soak * 0.14})`;
    ell(ctx, -4, -1, 6, 2.6, -0.4);
  }
  for (const st of stains) {
    ctx.fillStyle = stainCol(bloodKind, 0.9);
    ell(ctx, st.y * 0.9, st.x * 1.5, st.r, st.r * 0.8);
  }
  // head (or bloody decapitated neck stump!)
  if (lost?.head) {
    stump(ctx, 18.5, 0, 5.4, lost.headCut ?? 'cervical');
  } else {
    ctx.save();
    ctx.translate(26 + f * 1, (v - 0.5) * 5);
    ctx.rotate((v - 0.5) * 0.8);
    head(ctx, look, 0, []);
    ctx.restore();
  }
  ctx.restore();
}

export function drawSeveredPart(ctx: CanvasRenderingContext2D, part: SeveredPart, proj: number) {
  const s = part.look.scale;
  const sy = part.y - part.z * proj;
  const shScale = Math.max(0.45, 1 - part.z / 120);
  ctx.fillStyle = `rgba(0,0,0,${(0.32 * shScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(part.x + 2, part.y + 3, (part.kind === 'torso' ? 16 : 9) * s * shScale, (part.kind === 'torso' ? 10 : 6) * s * shScale, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(part.x, sy);
  ctx.rotate(part.ang);
  ctx.scale(s, s);
  const look = part.look;

  // Use our sliced high-detail Titan severed limb sprites!
  if (look.titan) {
    let spr: HTMLImageElement | undefined;
    let sz = 22;
    if (part.kind === 'head') {
      spr = TITAN_SPRITES.head;
      sz = 20;
    } else if (part.kind === 'armL' || part.kind === 'armR') {
      spr = part.cutPlane === 'elbow' ? TITAN_SPRITES.arm_elbow : TITAN_SPRITES.arm_shoulder;
      sz = 22;
    } else if (part.kind === 'legL' || part.kind === 'legR') {
      spr = part.cutPlane === 'shin' ? TITAN_SPRITES.shin : TITAN_SPRITES.thigh;
      sz = 22;
    } else if (part.kind === 'torso') {
      spr = TITAN_SPRITES.pelvis;
      sz = 26;
    }
    if (spr) {
      if (part.kind === 'armR' || part.kind === 'legR') ctx.scale(-1, 1);
      const h = sz * (spr.height / spr.width);
      ctx.drawImage(spr, -sz * 0.5, -h * 0.5, sz, h);
      // Faint steam rising off freshly severed Titan flesh
      if (TITAN_SPRITES.steam) {
        ctx.globalAlpha = 0.45;
        ctx.drawImage(TITAN_SPRITES.steam, -sz * 0.35, -h * 0.7, sz * 0.7, sz * 0.7);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      return;
    }
  }

  switch (part.kind) {
    case 'head': {
      // torn neck flesh, trailing arterial strands & exposed cervical spine or fractured skull
      ctx.strokeStyle = '#7e0a12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.quadraticCurveTo(-12, -4, -14, -1);
      ctx.moveTo(-7, 2);
      ctx.quadraticCurveTo(-11, 5, -13, 3);
      ctx.stroke();
      stump(ctx, -6.8, 0, 4.4, part.cutPlane, part.cutAng);
      head(ctx, look, 0, [{ x: 2.2, y: 1.2, r: 2.8 }, { x: -2.4, y: -2.5, r: 2.0 }], look.infected ?? true);
      if (part.cutPlane === 'skull') {
        // shattered cranial opening revealing cerebral sulci & ivory skull rim
        ctx.fillStyle = '#efe5cf';
        ell(ctx, 1.5, -1.5, 4.2, 3.6);
        ctx.fillStyle = '#be5c68';
        ell(ctx, 1.6, -1.5, 3.1, 2.5);
      }
      break;
    }
    case 'armL':
    case 'armR': {
      // anatomical ratio: humerus : forearm ≈ 1.22 : 1; double bone (radius+ulna) on elbow cut!
      stump(ctx, -9.8, 0, 3.9, part.cutPlane, part.cutAng);
      ctx.lineCap = 'round';
      ctx.strokeStyle = look.shirtless ? look.skin : look.shirt2;
      ctx.lineWidth = look.shirtless ? 6.8 : 6.4;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(2, 0.8);
      ctx.stroke();
      ctx.strokeStyle = look.skin;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(1, 0.8);
      ctx.lineTo(10.5, 1.2);
      ctx.stroke();
      ctx.fillStyle = '#7e0b12';
      ell(ctx, -5, 0, 3.2, 2.4);
      ctx.fillStyle = look.skinDark;
      ell(ctx, 12.2, 1.2, 3.4, 3.0);
      break;
    }
    case 'legL':
    case 'legR': {
      // anatomical ratio: femur : tibia ≈ 1.24 : 1; double bone (tibia+fibula) on shin cut!
      stump(ctx, -11.6, 0, 4.5, part.cutPlane, part.cutAng);
      ctx.lineCap = 'round';
      ctx.strokeStyle = look.pants;
      ctx.lineWidth = 8.4;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10.5, 0);
      ctx.stroke();
      ctx.fillStyle = '#6d070d';
      ell(ctx, -6, 0, 3.8, 3.4);
      ctx.fillStyle = look.shoes;
      ell(ctx, 13.5, 0, 5.8, 3.8);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ell(ctx, 14.5, -1, 2.8, 1.2);
      break;
    }
    case 'torso': {
      // realistic bisected L3-L4 lumbar cross-section: vertebra, false ribs, viscera, pelvis + legs
      ctx.strokeStyle = '#8b1420';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(8, -5);
      ctx.quadraticCurveTo(15, -8, 18, -3);
      ctx.moveTo(8, 4);
      ctx.quadraticCurveTo(16, 8, 19, 3);
      ctx.stroke();
      stump(ctx, 7.6, 0, 6.0, 'lumbar', part.cutAng);
      // rib bone tips on sides
      ctx.fillStyle = '#ede5d2';
      ell(ctx, 7.5, -6.5, 1.4, 2.0);
      ell(ctx, 7.5, 6.5, 1.4, 2.0);
      ctx.fillStyle = look.pants;
      ell(ctx, 1.5, 0, 7.0, 11.4);
      ctx.lineCap = 'round';
      for (const sd of [-1, 1]) {
        ctx.strokeStyle = look.pants;
        ctx.lineWidth = 8.6;
        ctx.beginPath();
        ctx.moveTo(0, sd * 5.2);
        ctx.lineTo(-21, sd * 8.2);
        ctx.stroke();
        ctx.fillStyle = look.shoes;
        ell(ctx, -24, sd * 8.2, 5.8, 3.8, sd * 0.25);
      }
      ctx.fillStyle = '#9c1420';
      ell(ctx, 9, -2.5, 3.2, 2.2);
      ell(ctx, 9, 3, 2.8, 2.2);
      break;
    }
  }
  ctx.restore();
}
