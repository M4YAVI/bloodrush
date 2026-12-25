import { clamp, hash2, mkCanvas, mulberry32, pick, rand, smoothstep, TAU, vnoise } from './util';
import grassTexUrl from '../assets/tex/grass.jpg';
import asphaltTexUrl from '../assets/tex/asphalt.jpg';
import concreteTexUrl from '../assets/tex/concrete.jpg';
import dirtTexUrl from '../assets/tex/dirt.jpg';
import woodTexUrl from '../assets/tex/wood.jpg';
import carSpriteUrl from '../assets/sprites/cars/car.png';
import policeSpriteUrl from '../assets/sprites/cars/police.png';
import ambulanceSpriteUrl from '../assets/sprites/cars/ambulance.png';
import taxiSpriteUrl from '../assets/sprites/cars/taxi.png';
import ufoSpriteUrl from '../assets/sprites/ufo.png';
import type { AllyCamp, CountryDef, CountryId, EnemyCamp, FrontierEdge, NationFort, NationState, PlanetId, Sector, Territory } from './types';
import {
  EARTH_CAUSEWAYS,
  EARTH_LANDMARKS,
  earthCountryFor,
  earthLonLatFromWorld,
  earthWorldFromLonLat,
  isOnEarthCauseway,
  sampleEarthLonLat,
  type EarthContinent,
} from './earthMap';

const PHOTO_TEX: Partial<Record<'grass' | 'road' | 'conc' | 'dirt' | 'wood', HTMLImageElement>> = {};
const CAR_SPRITES: Partial<Record<'car' | 'police' | 'ambulance' | 'taxi', HTMLImageElement>> = {};
let UFO_SPRITE: HTMLImageElement | null = null;
let texLoadPromise: Promise<void> | null = null;

export function preloadWorldTextures(): Promise<void> {
  if (texLoadPromise) return texLoadPromise;
  const entries: Array<[string, string, (img: HTMLImageElement) => void]> = [
    ['grass', grassTexUrl, (i) => { PHOTO_TEX.grass = i; }],
    ['road', asphaltTexUrl, (i) => { PHOTO_TEX.road = i; }],
    ['conc', concreteTexUrl, (i) => { PHOTO_TEX.conc = i; }],
    ['dirt', dirtTexUrl, (i) => { PHOTO_TEX.dirt = i; }],
    ['wood', woodTexUrl, (i) => { PHOTO_TEX.wood = i; }],
    ['car', carSpriteUrl, (i) => { CAR_SPRITES.car = i; }],
    ['police', policeSpriteUrl, (i) => { CAR_SPRITES.police = i; }],
    ['ambulance', ambulanceSpriteUrl, (i) => { CAR_SPRITES.ambulance = i; }],
    ['taxi', taxiSpriteUrl, (i) => { CAR_SPRITES.taxi = i; }],
    ['ufo', ufoSpriteUrl, (i) => { UFO_SPRITE = i; }],
  ];
  texLoadPromise = Promise.all(
    entries.map(
      ([, url, assign]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            assign(img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        }),
    ),
  ).then(() => {});
  return texLoadPromise;
}

export const MAP_W = 196608;
export const MAP_H = 24576;
export const CELL = 64;
export const COLS = MAP_W / CELL;
export const ROWS = MAP_H / CELL;
export const CHUNK = 512;
export const CH_X = Math.ceil(MAP_W / CHUNK);
export const CH_Y = Math.ceil(MAP_H / CHUNK);
export const SECTOR_COLS = 64;
export const SECTOR_ROWS = 8;
export const SECTOR_W = MAP_W / SECTOR_COLS;
export const SECTOR_H = MAP_H / SECTOR_ROWS;

export const COUNTRY_ORDER: readonly CountryId[] = [
  'ally',
  'axis',
  'ancient',
  'cowboy',
  'magic',
  'wild',
  'alien',
  'demon',
  'zombie',
];

export const SOVEREIGN_COUNTRIES: readonly CountryId[] = [
  'ally',
  'axis',
  'ancient',
  'cowboy',
  'magic',
  'alien',
  'demon',
];

export const COUNTRIES: Record<CountryId, CountryDef> = {
  ally: {
    id: 'ally',
    name: 'VALERION REPUBLIC',
    short: 'VALERION',
    color: '#2dd4bf',
    fill: 'rgba(45, 212, 191, 0.24)',
    border: '#2dd4bf',
    capitalName: 'FORT VEREN',
    emblem: '▲',
  },
  axis: {
    id: 'axis',
    name: 'KRONSBERG REICH',
    short: 'KRONSBERG',
    color: '#e1494f',
    fill: 'rgba(225, 73, 79, 0.24)',
    border: '#e1494f',
    capitalName: 'EISENWALD',
    emblem: '✚',
  },
  ancient: {
    id: 'ancient',
    name: 'AURELIA KINGDOM',
    short: 'AURELIA',
    color: '#38bdf8',
    fill: 'rgba(56, 189, 248, 0.24)',
    border: '#38bdf8',
    capitalName: 'SOLHAVEN',
    emblem: '♛',
  },
  cowboy: {
    id: 'cowboy',
    name: 'CALDERA UNION',
    short: 'CALDERA',
    color: '#e6a23c',
    fill: 'rgba(230, 162, 60, 0.24)',
    border: '#e6a23c',
    capitalName: 'REDROCK',
    emblem: '★',
  },
  magic: {
    id: 'magic',
    name: 'VESPERA CONCLAVE',
    short: 'VESPERA',
    color: '#a855f7',
    fill: 'rgba(168, 85, 247, 0.24)',
    border: '#a855f7',
    capitalName: 'ASTRAL SPIRE',
    emblem: '✦',
  },
  wild: {
    id: 'wild',
    name: 'WILDWOODS',
    short: 'WILDS',
    color: '#eab308',
    fill: 'rgba(234, 179, 8, 0.2)',
    border: '#eab308',
    capitalName: 'GREENVALE',
    emblem: '◈',
  },
  alien: {
    id: 'alien',
    name: 'XYRA DOMINION',
    short: 'XYRA',
    color: '#d946ef',
    fill: 'rgba(217, 70, 239, 0.24)',
    border: '#d946ef',
    capitalName: 'HELIOS CRATER',
    emblem: '◎',
  },
  demon: {
    id: 'demon',
    name: 'ASHENHEIM',
    short: 'ASHENHEIM',
    color: '#dc2626',
    fill: 'rgba(220, 38, 38, 0.26)',
    border: '#dc2626',
    capitalName: 'CINDER KEEP',
    emblem: '☠',
  },
  zombie: {
    id: 'zombie',
    name: 'BLIGHTED FOREST',
    short: 'OUTBREAK',
    color: '#84cc16',
    fill: 'rgba(132, 204, 22, 0.2)',
    border: '#84cc16',
    capitalName: 'QUARANTINE',
    emblem: '☣',
  },
};

const FORT_NAMES: Record<CountryId, string[]> = {
  ally: ['Fort Veren', 'Camp Alder', 'Fort Halden', 'Bastion North', 'Fort Mire', 'Watchpoint West', 'Fort Crest'],
  axis: ['Eisenwald', 'Bunker Krell', 'Fort Stahl', 'Kaserne Ost', 'Fort Dorn', 'Redoubt Grau', 'Fort Valka'],
  ancient: ['Solhaven', 'Keep Highmoor', 'Sunward Castle', 'Stonebridge', 'Citadel Arden', 'Dawnkeep', 'Ironhall'],
  cowboy: ['Redrock', 'Mesa Post', 'Fort Copper', 'Drycreek Stockade', 'Canyon Fort', 'High Spur', 'Dustwatch'],
  magic: ['Astral Spire', 'Moonveil Sanctum', 'Rune Citadel', 'Starward Keep', 'Prism Tower', 'Eldergate', 'Sable Vault'],
  alien: ['Helios Crater', 'Node Epsilon', 'Xeno Pylon', 'Vektor Spire', 'Monolith Zero', 'Relay Nine', 'Aether Base'],
  demon: ['Cinder Keep', 'Ash Bastion', 'Ember Gate', 'Obsidian Hold', 'Hellspire', 'Brimstone Fort', 'Pyre Watch'],
  wild: ['Timber Den'],
  zombie: ['Quarantine Zone'],
};

interface NationAnchor {
  id: CountryId;
  x: number; // world fraction 0..1
  y: number; // world fraction 0..1
  sx: number;
  sy: number;
  bias: number;
}

/** 7 distinct Europe-style sovereign nations spanning North, South, West, Center, and East. */
const NATION_ANCHORS: readonly NationAnchor[] = [
  { id: 'ally', x: 0.08, y: 0.66, sx: 1.0, sy: 0.24, bias: 0.9 },      // Valerion (SW Military Republic — Spawn)
  { id: 'axis', x: 0.17, y: 0.25, sx: 1.0, sy: 0.24, bias: 0.96 },     // Kronsberg (NW Military Reich)
  { id: 'ancient', x: 0.34, y: 0.64, sx: 1.02, sy: 0.24, bias: 0.95 }, // Aurelia (Central-West Ancient Kingdom)
  { id: 'cowboy', x: 0.45, y: 0.26, sx: 1.0, sy: 0.24, bias: 0.98 },   // Caldera (North-Central Frontier)
  { id: 'magic', x: 0.63, y: 0.30, sx: 1.0, sy: 0.24, bias: 0.96 },    // Vespera (Central-East Wizards & Witches)
  { id: 'alien', x: 0.72, y: 0.72, sx: 1.02, sy: 0.24, bias: 0.96 },   // Xyra (SE Alien Dominion)
  { id: 'demon', x: 0.90, y: 0.44, sx: 0.92, sy: 0.22, bias: 0.9 },    // Ashenheim (Far-East Demon Empire — Extract)
];

const FOREST_PREFIXES = [
  'WHISPERING', 'IRONWOOD', 'CRIMSON', 'EMERALD', 'SHADOW', 'MISTY', 'THORN',
  'SILVER', 'ANCIENT', 'ASHEN', 'WILD', 'FANG', 'AMBER', 'HOLLOW', 'MOSS',
  'NIGHT', 'GOLD', 'FROST', 'VIPER', 'STORMBREAK', 'BLOOD', 'VERDANT',
];
const FOREST_SUFFIXES = [
  'WOODS', 'FOREST', 'GROVE', 'PINES', 'TIMBER', 'JUNGLE', 'CANOPY', 'THICKET', 'GLADE', 'FRONT',
];
const SECTOR_PREFIXES = [
  'HIGH', 'NORTH', 'SOUTH', 'EAST', 'WEST', 'IRON', 'RED', 'SUN', 'BLACK', 'STAR',
  'DUST', 'STONE', 'CROSS', 'ASH', 'CROWN', 'RIFT', 'STEEL', 'BORDER', 'WATCH',
];
const SECTOR_SUFFIXES = [
  'PLAINS', 'MARCH', 'SECTOR', 'BASIN', 'RIDGE', 'PASS', 'FIELDS', 'STEPPE', 'VALE', 'POINT',
];

const ROAD_ROWS = [19, 43, 60, 92, 128, 162];
const ROAD_COLS = [
  29, 63, 92, 134, 162, 204, 232, 268, 296, 338, 376, 416, 456, 496, 530,
  580, 628, 676, 724, 772, 820, 868, 916, 964, 1012, 1060, 1108, 1156,
  1204, 1252, 1300, 1348, 1396, 1444, 1492, 1540, 1570,
];
const EXT_C0 = COLS - 20; // 1580 -> 101,120px
const EXT_C1 = COLS - 12; // 1588 -> 101,632px
const EXT_R0 = 12;
const EXT_R1 = 20;
const EXT_X = ((EXT_C0 + EXT_C1) / 2) * CELL; // 101,376
const EXT_Y = ((EXT_R0 + EXT_R1) / 2) * CELL; // 1,024
/** vertical projection factor for height in the oblique top-down view */
export const PROJ = 0.62;
export const WALL_T = 22;

export const T = {
  GRASS: 0,
  DIRT: 1,
  ROAD: 2,
  SIDEWALK: 3,
  WOOD: 4,
  TILE: 5,
  CONCRETE: 6,
  PATH: 7,
  WATER: 8,
  SAND: 9,
  SNOW: 10,
  MOUNTAIN: 11,
  JUNGLE: 12,
} as const;

export type ObKind =
  | 'wall'
  | 'crate'
  | 'shelf'
  | 'table'
  | 'bed'
  | 'counter'
  | 'sofa'
  | 'barrel'
  | 'dumpster'
  | 'car'
  | 'container'
  | 'fence'
  | 'barrier'
  | 'rock'
  | 'lamp'
  | 'fire'
  | 'tree'
  | 'siren'
  | 'pump'
  | 'ufo'
  | 'flag'
  | 'tank'
  | 'tent'
  | 'truck'
  | 'watchtower'
  | 'radar';

export interface Obstacle {
  id: number;
  kind: ObKind;
  circle: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  height: number;
  c1: string;
  c2: string;
  variant: number;
  seed: number;
  solid: boolean;
  sortY: number;
  canopy: number;
  q: number;
  splats: { u: number; v: number; r: number }[];
  alarmArmed?: boolean;
  alarmT?: number;
  alarmTick?: number;
  alarmCool?: number;
  carStyle?: 'car' | 'police' | 'ambulance' | 'taxi';
}

export interface Light {
  x: number;
  y: number;
  r: number;
  col: string;
  flick: number;
  kind: 'fire' | 'lamp';
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Door {
  side: 'n' | 's' | 'e' | 'w';
  at: number;
  size: number;
}

interface Partition {
  o: 'h' | 'v';
  at: number;
  from?: number;
  to?: number;
  door: number;
  size: number;
}

interface Tex {
  canvas: HTMLCanvasElement;
}

function noiseTex(size: number, base: [number, number, number], lo: number, mid: number, hi: number, seed: number): Tex {
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const p1 = size / 64;
  const p2 = size / 16;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n =
        (vnoise(x / 64, y / 64, seed, p1) - 0.5) * lo +
        (vnoise(x / 16, y / 16, seed + 7, p2) - 0.5) * mid +
        (hash2(x, y, seed + 13) - 0.5) * hi;
      const i = (y * size + x) * 4;
      d[i] = clamp(base[0] + n, 0, 255);
      d[i + 1] = clamp(base[1] + n * 1.05, 0, 255);
      d[i + 2] = clamp(base[2] + n * 0.9, 0, 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: c };
}

export function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, H: number, top: string, side: string) {
  const hh = H * PROJ;
  ctx.fillStyle = side;
  ctx.fillRect(x, y + h - hh, w, hh);
  ctx.fillStyle = top;
  ctx.fillRect(x, y - hh, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(x, y - hh, w, 1.5);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(x, y + h - 1.5, w, 1.5);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(x, y + h - hh, w, 1);
}

export class World {
  planet: PlanetId = 'battleworld';
  terrain = new Uint8Array(COLS * ROWS);
  obstacles: Obstacle[] = [];
  lights: Light[] = [];
  buildings: Rect[] = [];
  lootSpots: { x: number; y: number }[] = [];
  chunks: (HTMLCanvasElement | null)[] = [];
  minimap!: HTMLCanvasElement;
  treeSprites: HTMLCanvasElement[] = [];
  spawn = { x: 1200, y: 9280 };
  extract = { x: EXT_X, y: EXT_Y, r: 118 };
  checkpoints: { x: number; y: number }[] = [];
  fortresses: { x: number; y: number; name: string }[] = [];
  alienSites: { x: number; y: number; name: string }[] = [];
  dinoZones: { x: number; y: number; name: string }[] = [];
  cowboySites: { x: number; y: number; name: string }[] = [];
  magicSites: { x: number; y: number; name: string }[] = [];
  demonSites: { x: number; y: number; name: string; boss?: boolean }[] = [];
  allyCamps: AllyCamp[] = [];
  enemyCamps: EnemyCamp[] = [];
  territories: Territory[] = [];
  sectors: Sector[] = [];
  frontierEdges: FrontierEdge[] = [];
  countryMap!: HTMLCanvasElement;
  countryDirty = true;
  countryVersion = 0;
  countryCentroids: Partial<Record<CountryId, { x: number; y: number; count: number; forestCount: number }>> = {};
  nations: Partial<Record<CountryId, NationState>> = {};
  allForts: NationFort[] = [];
  nextFortId = 1;
  private borderGridW = 1024;
  private borderGridH = 128;
  private borderOwners: Uint8Array | null = null;
  countryCounts: Record<CountryId, number> = {
    ally: 0,
    axis: 0,
    ancient: 0,
    cowboy: 0,
    magic: 0,
    wild: 0,
    alien: 0,
    demon: 0,
    zombie: 0,
  };
  landmarks: { x: number; y: number; name: string; col: string }[] = [];
  sirens: Obstacle[] = [];
  private groundTex!: ReturnType<World['makeTextures']>;
  private groundLat!: Float32Array;
  private groundLW = 0;
  private grid = new Map<number, Obstacle[]>();
  private qid = 1;
  private nextId = 1;
  private rng = mulberry32(90210);

  constructor(planet: PlanetId = 'battleworld') {
    this.planet = planet;
    this.generate();
  }

  /** Real-world Earth continent name at world coordinate (used by Wars character spawning & HUD). */
  earthContinentAt(wx: number, wy: number): EarthContinent {
    if (this.planet !== 'earth') return 'OCEAN';
    const { lon, lat } = earthLonLatFromWorld(wx, wy, MAP_W, MAP_H);
    return sampleEarthLonLat(lon, lat).continent;
  }

  // ------------------------------------------------------------ spatial
  private bucket(gx: number, gy: number) {
    return gy * 4096 + gx;
  }

  add(o: Omit<Obstacle, 'id' | 'q' | 'splats'>): Obstacle {
    const ob: Obstacle = { ...o, id: this.nextId++, q: 0, splats: [] };
    this.obstacles.push(ob);
    const x0 = ob.circle ? ob.x - ob.r : ob.x;
    const y0 = ob.circle ? ob.y - ob.r : ob.y;
    const x1 = ob.circle ? ob.x + ob.r : ob.x + ob.w;
    const y1 = ob.circle ? ob.y + ob.r : ob.y + ob.h;
    for (let gy = Math.floor(y0 / 128); gy <= Math.floor(y1 / 128); gy++) {
      for (let gx = Math.floor(x0 / 128); gx <= Math.floor(x1 / 128); gx++) {
        const k = this.bucket(gx, gy);
        let l = this.grid.get(k);
        if (!l) {
          l = [];
          this.grid.set(k, l);
        }
        l.push(ob);
      }
    }
    return ob;
  }

  queryRect(x0: number, y0: number, x1: number, y1: number, out: Obstacle[] = []) {
    out.length = 0;
    const id = ++this.qid;
    for (let gy = Math.floor(y0 / 128); gy <= Math.floor(y1 / 128); gy++) {
      for (let gx = Math.floor(x0 / 128); gx <= Math.floor(x1 / 128); gx++) {
        const l = this.grid.get(this.bucket(gx, gy));
        if (!l) continue;
        for (const o of l) {
          if (o.q === id) continue;
          o.q = id;
          out.push(o);
        }
      }
    }
    return out;
  }

  private tmp: Obstacle[] = [];

  /** push circle out of obstacles & map bounds. returns true if collided */
  resolve(p: { x: number; y: number }, r: number): boolean {
    let hit = false;
    const m = 20;
    if (p.x < m + r) {
      p.x = m + r;
      hit = true;
    }
    if (p.y < m + r) {
      p.y = m + r;
      hit = true;
    }
    if (p.x > MAP_W - m - r) {
      p.x = MAP_W - m - r;
      hit = true;
    }
    if (p.y > MAP_H - m - r) {
      p.y = MAP_H - m - r;
      hit = true;
    }
    for (let it = 0; it < 2; it++) {
      const list = this.queryRect(p.x - r - 2, p.y - r - 2, p.x + r + 2, p.y + r + 2, this.tmp);
      for (const o of list) {
        if (!o.solid) continue;
        if (o.circle) {
          let dx = p.x - o.x;
          let dy = p.y - o.y;
          let d = Math.hypot(dx, dy);
          const min = r + o.r;
          if (d < min) {
            if (d < 1e-4) {
              dx = 1;
              dy = 0;
              d = 1;
            }
            p.x = o.x + (dx / d) * min;
            p.y = o.y + (dy / d) * min;
            hit = true;
          }
        } else {
          const cx = clamp(p.x, o.x, o.x + o.w);
          const cy = clamp(p.y, o.y, o.y + o.h);
          const dx = p.x - cx;
          const dy = p.y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < r * r) {
            if (d2 > 1e-6) {
              const d = Math.sqrt(d2);
              p.x += (dx / d) * (r - d);
              p.y += (dy / d) * (r - d);
            } else {
              const l = p.x - o.x;
              const rr = o.x + o.w - p.x;
              const t = p.y - o.y;
              const b = o.y + o.h - p.y;
              const m2 = Math.min(l, rr, t, b);
              if (m2 === l) p.x = o.x - r;
              else if (m2 === rr) p.x = o.x + o.w + r;
              else if (m2 === t) p.y = o.y - r;
              else p.y = o.y + o.h + r;
            }
            hit = true;
          }
        }
      }
    }
    return hit;
  }

  solidAt(x: number, y: number): Obstacle | null {
    const l = this.grid.get(this.bucket(Math.floor(x / 128), Math.floor(y / 128)));
    if (!l) return null;
    for (const o of l) {
      if (!o.solid) continue;
      if (o.circle) {
        if ((x - o.x) * (x - o.x) + (y - o.y) * (y - o.y) < o.r * o.r) return o;
      } else if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return o;
    }
    return null;
  }

  isFree(x: number, y: number, r: number) {
    if (x < 60 || y < 60 || x > MAP_W - 60 || y > MAP_H - 60) return false;
    const p = { x, y };
    const before = { x, y };
    this.resolve(p, r);
    return Math.abs(p.x - before.x) < 0.01 && Math.abs(p.y - before.y) < 0.01;
  }

  terrainAt(x: number, y: number) {
    const c = clamp(Math.floor(x / CELL), 0, COLS - 1);
    const r = clamp(Math.floor(y / CELL), 0, ROWS - 1);
    return this.terrain[r * COLS + c];
  }

  /** line of sight (obstacle based) */
  clearLine(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(d / 18);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const o = this.solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      if (o && o.kind !== 'tree' && o.kind !== 'barrel' && o.kind !== 'fire' && o.kind !== 'lamp') return false;
    }
    return true;
  }

  randomFree(r = 20, minFrom?: { x: number; y: number; d: number }, maxFrom?: number) {
    const tries = this.planet === 'earth' ? 180 : 80;
    for (let i = 0; i < tries; i++) {
      let x: number;
      let y: number;
      if (minFrom && maxFrom) {
        const a = Math.random() * TAU;
        const d = rand(minFrom.d, maxFrom);
        x = minFrom.x + Math.cos(a) * d;
        y = minFrom.y + Math.sin(a) * d;
      } else {
        x = rand(100, MAP_W - 100);
        y = rand(100, MAP_H - 100);
      }
      if (minFrom && Math.hypot(x - minFrom.x, y - minFrom.y) < minFrom.d) continue;
      if (this.planet === 'earth' && this.terrainAt(x, y) === T.WATER) continue;
      if (this.isFree(x, y, r)) return { x, y };
    }
    return null;
  }

  // ------------------------------------------------------------ generation
  private setCells(c0: number, r0: number, w: number, h: number, t: number) {
    for (let r = r0; r < r0 + h; r++)
      for (let c = c0; c < c0 + w; c++) if (c >= 0 && r >= 0 && c < COLS && r < ROWS) this.terrain[r * COLS + c] = t;
  }

  private path(pts: [number, number][], width = 2) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 24);
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const y = ay + ((by - ay) * k) / n;
        const c = Math.floor(x / CELL);
        const r = Math.floor(y / CELL);
        for (let dy = 0; dy < width; dy++)
          for (let dx = 0; dx < width; dx++) {
            const cc = c + dx - Math.floor((width - 1) / 2);
            const rr = r + dy - Math.floor((width - 1) / 2);
            if (cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS) {
              const cur = this.terrain[rr * COLS + cc];
              if (cur === T.GRASS || cur === T.DIRT) this.terrain[rr * COLS + cc] = T.PATH;
            }
          }
      }
    }
  }

  private wall(x: number, y: number, w: number, h: number, style: number, height = 34) {
    const palette = [
      ['#8c5748', '#69392d'],
      ['#9c9c97', '#75756f'],
      ['#8d6c47', '#684b2d'],
      ['#6f7a83', '#4c565e'],
    ][style];
    this.add({
      kind: 'wall',
      circle: false,
      x,
      y,
      w,
      h,
      r: 0,
      height,
      c1: palette[0],
      c2: palette[1],
      variant: style,
      seed: Math.floor(this.rng() * 9999),
      solid: true,
      sortY: y + h,
      canopy: 0,
    });
  }

  private hWall(x0: number, x1: number, y: number, gaps: [number, number][], style: number, t = WALL_T) {
    gaps.sort((a, b) => a[0] - b[0]);
    let cur = x0;
    for (const [g0, g1] of gaps) {
      if (g0 - cur > 4) this.wall(cur, y, g0 - cur, t, style);
      cur = Math.max(cur, g1);
    }
    if (x1 - cur > 4) this.wall(cur, y, x1 - cur, t, style);
  }

  private vWall(y0: number, y1: number, x: number, gaps: [number, number][], style: number, t = WALL_T) {
    gaps.sort((a, b) => a[0] - b[0]);
    let cur = y0;
    for (const [g0, g1] of gaps) {
      if (g0 - cur > 4) this.wall(x, cur, t, g0 - cur, style);
      cur = Math.max(cur, g1);
    }
    if (y1 - cur > 4) this.wall(x, cur, t, y1 - cur, style);
  }

  private building(
    c0: number,
    r0: number,
    cw: number,
    ch: number,
    floor: number,
    style: number,
    doors: Door[],
    parts: Partition[],
    props: { kinds: ObKind[]; n: number },
    loot = 3,
  ) {
    const x = c0 * CELL;
    const y = r0 * CELL;
    const w = cw * CELL;
    const h = ch * CELL;
    this.setCells(c0, r0, cw, ch, floor);
    this.buildings.push({ x, y, w, h });
    const gaps = (side: string): [number, number][] =>
      doors
        .filter((d) => d.side === side)
        .map((d) => {
          const c = side === 'n' || side === 's' ? x + d.at * CELL : y + d.at * CELL;
          return [c - d.size / 2, c + d.size / 2] as [number, number];
        });
    this.hWall(x, x + w, y, gaps('n'), style);
    this.hWall(x, x + w, y + h - WALL_T, gaps('s'), style);
    this.vWall(y + WALL_T, y + h - WALL_T, x, gaps('w'), style);
    this.vWall(y + WALL_T, y + h - WALL_T, x + w - WALL_T, gaps('e'), style);
    for (const p of parts) {
      if (p.o === 'v') {
        const px = x + p.at * CELL;
        const y0 = y + (p.from ?? 0) * CELL + WALL_T;
        const y1 = y + (p.to ?? ch) * CELL - WALL_T;
        const dc = y + p.door * CELL;
        this.vWall(y0, y1, px - 8, [[dc - p.size / 2, dc + p.size / 2]], style, 16);
      } else {
        const py = y + p.at * CELL;
        const x0 = x + (p.from ?? 0) * CELL + WALL_T;
        const x1 = x + (p.to ?? cw) * CELL - WALL_T;
        const dc = x + p.door * CELL;
        this.hWall(x0, x1, py - 8, [[dc - p.size / 2, dc + p.size / 2]], style, 16);
      }
    }
    // furniture
    const doorPts = doors.map((d) =>
      d.side === 'n'
        ? { x: x + d.at * CELL, y }
        : d.side === 's'
          ? { x: x + d.at * CELL, y: y + h }
          : d.side === 'w'
            ? { x, y: y + d.at * CELL }
            : { x: x + w, y: y + d.at * CELL },
    );
    this.furnish({ x, y, w, h }, props.kinds, props.n, doorPts);
    // loot spots
    for (let i = 0; i < loot; i++) {
      for (let t = 0; t < 30; t++) {
        const lx = rand(x + 60, x + w - 60);
        const ly = rand(y + 60, y + h - 60);
        if (this.isFree(lx, ly, 14)) {
          this.lootSpots.push({ x: lx, y: ly });
          break;
        }
      }
    }
  }

  private propDef(kind: ObKind): { w: number; h: number; height: number; c1: string; c2: string } {
    switch (kind) {
      case 'crate':
        return { w: 38, h: 38, height: 24, c1: '#9a7647', c2: '#6f5230' };
      case 'shelf':
        return { w: 84, h: 26, height: 38, c1: '#59626a', c2: '#3e464d' };
      case 'table':
        return { w: 70, h: 42, height: 17, c1: '#9b7a52', c2: '#6c5236' };
      case 'bed':
        return { w: 70, h: 44, height: 13, c1: '#c8d0d8', c2: '#8a949e' };
      case 'counter':
        return { w: 110, h: 34, height: 26, c1: '#cfc7b7', c2: '#8b8372' };
      case 'sofa':
        return { w: 80, h: 36, height: 18, c1: '#6d4b57', c2: '#4a313b' };
      case 'dumpster':
        return { w: 78, h: 42, height: 30, c1: '#35654a', c2: '#244634' };
      case 'barrier':
        return { w: 70, h: 24, height: 20, c1: '#a6a6a0', c2: '#7b7b76' };
      case 'container':
        return { w: 170, h: 64, height: 52, c1: pick(['#7b2d26', '#27506b', '#35633f', '#8a6b22']), c2: '#222' };
      default:
        return { w: 40, h: 40, height: 20, c1: '#888', c2: '#555' };
    }
  }

  private overlaps(x0: number, y0: number, x1: number, y1: number) {
    const l = this.queryRect(x0, y0, x1, y1, []);
    for (const o of l) {
      const ox0 = o.circle ? o.x - o.r : o.x;
      const oy0 = o.circle ? o.y - o.r : o.y;
      const ox1 = o.circle ? o.x + o.r : o.x + o.w;
      const oy1 = o.circle ? o.y + o.r : o.y + o.h;
      if (x0 < ox1 && x1 > ox0 && y0 < oy1 && y1 > oy0) return true;
    }
    return false;
  }

  private furnish(b: Rect, kinds: ObKind[], n: number, doorPts: { x: number; y: number }[]) {
    let placed = 0;
    for (let tries = 0; tries < n * 25 && placed < n; tries++) {
      const kind = pick(kinds);
      if (kind === 'barrel') {
        const x = rand(b.x + WALL_T + 30, b.x + b.w - WALL_T - 30);
        const y = rand(b.y + WALL_T + 30, b.y + b.h - WALL_T - 30);
        if (doorPts.some((d) => Math.hypot(d.x - x, d.y - y) < 100)) continue;
        if (this.overlaps(x - 24, y - 24, x + 24, y + 24)) continue;
        this.addBarrel(x, y);
        placed++;
        continue;
      }
      const def = this.propDef(kind);
      const flip = Math.random() < 0.4 && kind !== 'container';
      const w = flip ? def.h : def.w;
      const h = flip ? def.w : def.h;
      const x = rand(b.x + WALL_T + 14, b.x + b.w - WALL_T - 14 - w);
      const y = rand(b.y + WALL_T + 14, b.y + b.h - WALL_T - 14 - h);
      if (doorPts.some((d) => Math.hypot(d.x - (x + w / 2), d.y - (y + h / 2)) < 130)) continue;
      if (this.overlaps(x - 36, y - 36, x + w + 36, y + h + 36)) continue;
      this.add({
        kind,
        circle: false,
        x,
        y,
        w,
        h,
        r: 0,
        height: def.height,
        c1: def.c1,
        c2: def.c2,
        variant: flip ? 1 : 0,
        seed: Math.floor(Math.random() * 9999),
        solid: true,
        sortY: y + h,
        canopy: 0,
      });
      placed++;
    }
  }

  private addBarrel(x: number, y: number) {
    const col = pick(['#8a2f27', '#2f4f75', '#4a5560', '#3b6b3d', '#8a6d1d']);
    this.add({
      kind: 'barrel',
      circle: true,
      x,
      y,
      w: 0,
      h: 0,
      r: 13,
      height: 24,
      c1: col,
      c2: '#222',
      variant: 0,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y,
      canopy: 0,
    });
  }

  private addCar(x: number, y: number, horiz: boolean) {
    const style = pick<'car' | 'police' | 'ambulance' | 'taxi'>(['car', 'car', 'car', 'taxi', 'police', 'ambulance']);
    const col = pick(['#6b1f1f', '#1f3a5c', '#2d4a35', '#5c5c5c', '#8a8a82', '#3b3b3b', '#7a5a1f', '#c9c9c0']);
    const w = horiz ? 100 : 48;
    const h = horiz ? 48 : 100;
    if (this.overlaps(x, y, x + w, y + h)) return;
    this.add({
      kind: 'car',
      circle: false,
      x,
      y,
      w,
      h,
      r: 0,
      height: 24,
      c1: col,
      c2: '#1a1a1a',
      variant: horiz ? 0 : 1,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y + h,
      canopy: 0,
      carStyle: style,
      alarmArmed: style === 'police' || style === 'ambulance' ? true : Math.random() < 0.42,
      alarmT: 0,
      alarmTick: 0,
      alarmCool: 0,
    });
  }

  private addSiren(x: number, y: number) {
    const ob = this.add({
      kind: 'siren',
      circle: true,
      x,
      y,
      w: 0,
      h: 0,
      r: 12,
      height: 82,
      c1: '#4c525a',
      c2: '#23262b',
      variant: 0,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y,
      canopy: 0,
      alarmArmed: true,
      alarmT: 0,
      alarmTick: 0,
      alarmCool: 0,
    });
    this.sirens.push(ob);
    this.addLight(x, y - 48, 220, '255,70,70', 0.14, 'lamp');
  }

  private addPump(x: number, y: number) {
    this.add({
      kind: 'pump',
      circle: false,
      x,
      y,
      w: 24,
      h: 18,
      r: 0,
      height: 36,
      c1: '#b82824',
      c2: '#421414',
      variant: 0,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y + 18,
      canopy: 0,
    });
  }

  private addRect(kind: ObKind, x: number, y: number, w: number, h: number, height: number, c1: string, c2: string, variant = 0) {
    this.add({
      kind,
      circle: false,
      x,
      y,
      w,
      h,
      r: 0,
      height,
      c1,
      c2,
      variant,
      seed: Math.floor(Math.random() * 9999),
      solid: true,
      sortY: y + h,
      canopy: 0,
    });
  }

  private fenceLine(x0: number, y0: number, x1: number, y1: number, gaps: [number, number][] = []) {
    const horiz = y0 === y1;
    const a = horiz ? x0 : y0;
    const b = horiz ? x1 : y1;
    gaps.sort((p, q) => p[0] - q[0]);
    let cur = a;
    const seg = (s: number, e: number) => {
      if (e - s < 6) return;
      if (horiz) this.addRect('fence', s, y0 - 3, e - s, 6, 22, '#8a9096', '#5a6066');
      else this.addRect('fence', x0 - 3, s, 6, e - s, 22, '#8a9096', '#5a6066', 1);
    };
    for (const [g0, g1] of gaps) {
      seg(cur, g0);
      cur = g1;
    }
    seg(cur, b);
  }

  private addFlag(x: number, y: number, variant: number) {
    // variant: 0 = Enemy Military (red/black Iron Guard banner), 1 = Ally Camp (emerald/blue), 2 = Ancient (royal blue), 3 = Alien (violet)
    this.add({
      kind: 'flag',
      circle: true,
      x,
      y,
      w: 0,
      h: 0,
      r: 7,
      height: 118,
      c1: variant === 0 ? '#b91c1c' : variant === 1 ? '#10b981' : variant === 2 ? '#2563eb' : '#9333ea',
      c2: '#141416',
      variant,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y,
      canopy: 0,
    });
  }

  private addTank(x: number, y: number, horiz: boolean, enemyFaction = true) {
    const w = horiz ? 136 : 74;
    const h = horiz ? 74 : 136;
    if (this.overlaps(x - 10, y - 10, x + w + 10, y + h + 10)) return;
    this.add({
      kind: 'tank',
      circle: false,
      x,
      y,
      w,
      h,
      r: 0,
      height: 36,
      c1: enemyFaction ? '#4b5048' : '#3a5448',
      c2: '#232522',
      variant: horiz ? 0 : 1,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y + h,
      canopy: 0,
    });
  }

  private addTent(x: number, y: number, w: number, h: number, ally = false) {
    if (this.overlaps(x - 6, y - 6, x + w + 6, y + h + 6)) return;
    this.add({
      kind: 'tent',
      circle: false,
      x,
      y,
      w,
      h,
      r: 0,
      height: 44,
      c1: ally ? '#245c5e' : '#525244',
      c2: ally ? '#15393b' : '#333329',
      variant: ally ? 1 : 0,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y + h,
      canopy: 0,
    });
  }

  private addTruck(x: number, y: number, horiz: boolean, ally = false) {
    const w = horiz ? 126 : 58;
    const h = horiz ? 58 : 126;
    if (this.overlaps(x - 6, y - 6, x + w + 6, y + h + 6)) return;
    this.add({
      kind: 'truck',
      circle: false,
      x,
      y,
      w,
      h,
      r: 0,
      height: 34,
      c1: ally ? '#285e54' : '#4f5542',
      c2: '#1f221d',
      variant: horiz ? 0 : 1,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y + h,
      canopy: 0,
    });
  }

  private addWatchtower(x: number, y: number) {
    if (this.overlaps(x - 8, y - 8, x + 56, y + 56)) return;
    this.add({
      kind: 'watchtower',
      circle: false,
      x,
      y,
      w: 48,
      h: 48,
      r: 0,
      height: 92,
      c1: '#6e5236',
      c2: '#3f2e1e',
      variant: 0,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y + 48,
      canopy: 0,
    });
    this.addLight(x + 24, y - 36, 280, '255,235,175', 0.08, 'lamp');
  }

  private addRadar(x: number, y: number) {
    if (this.overlaps(x - 28, y - 28, x + 28, y + 28)) return;
    this.add({
      kind: 'radar',
      circle: true,
      x,
      y,
      w: 0,
      h: 0,
      r: 22,
      height: 68,
      c1: '#9aa4ad',
      c2: '#3c434a',
      variant: 0,
      seed: Math.floor(Math.random() * 999),
      solid: true,
      sortY: y,
      canopy: 0,
    });
  }

  private addLight(x: number, y: number, r: number, col: string, flick: number, kind: 'fire' | 'lamp') {
    this.lights.push({ x, y, r, col, flick, kind });
  }

  private generate() {
    if (this.planet === 'earth') {
      this.generateEarth();
      return;
    }
    const rng = this.rng;
    // --- terrain base
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        this.terrain[r * COLS + c] = vnoise(c * 0.14, r * 0.14, 5) > 0.67 ? T.DIRT : T.GRASS;
      }
    this.setCells(15, 31, 13, 7, T.DIRT); // west farm field
    this.setCells(10, 108, 22, 14, T.DIRT); // massive SW spawn camp clearing
    // Grand Battleworld continental road network across 102,400x12,800 (1600x200 cells!)
    for (const roadRow of ROAD_ROWS) {
      for (let c = 0; c < COLS; c++) {
        this.setCells(c, roadRow - 1, 1, 1, T.SIDEWALK);
        this.setCells(c, roadRow + 2, 1, 1, T.SIDEWALK);
      }
      this.setCells(0, roadRow, COLS, 2, T.ROAD);
    }
    for (const roadCol of ROAD_COLS) {
      for (let r = 0; r < ROWS; r++) {
        this.setCells(roadCol - 1, r, 1, 1, T.SIDEWALK);
        this.setCells(roadCol + 2, r, 1, 1, T.SIDEWALK);
      }
      this.setCells(roadCol, 0, 2, ROWS, T.ROAD);
    }
    // Industrial yards, gas stations, Eastern Airstrip, Continental Hubs & Far-East Extraction Helipad (102,400x12,800!)
    this.setCells(39, 30, 20, 10, T.CONCRETE);
    this.setCells(68, 25, 22, 15, T.CONCRETE);
    this.setCells(68, 47, 20, 12, T.CONCRETE);
    this.setCells(96, 25, 18, 14, T.CONCRETE);
    this.setCells(36, 47, 10, 9, T.CONCRETE);
    this.setCells(139, 65, 12, 10, T.CONCRETE);
    this.setCells(342, 68, 56, 10, T.CONCRETE); // Massive Eastern Military Airstrip!
    this.setCells(352, 56, 18, 10, T.CONCRETE); // Airstrip Hangar Apron
    this.setCells(462, 118, 24, 18, T.CONCRETE); // Iron Bunker Compound
    this.setCells(700, 56, 30, 14, T.CONCRETE); // Mid-Continent Freight Hub
    this.setCells(990, 96, 28, 14, T.CONCRETE); // Frontier Rail Yard
    this.setCells(1280, 44, 34, 12, T.CONCRETE); // Far-East Skyport
    this.setCells(EXT_C0, EXT_R0, EXT_C1 - EXT_C0, EXT_R1 - EXT_R0, T.CONCRETE); // Far-NE Extraction Helipad!

    // dirt paths linking spawn camp, fortresses & helipad to boulevards
    this.path([[1200, 9280], [1200, 8250]], 2);
    this.path([[1200, 9280], [1920, 8700], [1920, 8250]], 2);
    this.path([[1024, 2330], [1024, 1420]], 2);
    this.path([[608, 600], [620, 900], [900, 1150], [1000, 1300]], 2);
    this.path([[ROAD_COLS[ROAD_COLS.length - 1] * CELL, 1216], [EXT_X - 380, EXT_Y], [EXT_X, EXT_Y]], 2);

    // --- original west/central town buildings
    this.building(16, 11, 12, 7, T.TILE, 0, [{ side: 's', at: 3, size: 100 }, { side: 's', at: 9, size: 100 }, { side: 'e', at: 4, size: 90 }],
      [{ o: 'v', at: 6, door: 3.6, size: 90 }, { o: 'h', at: 3.4, from: 0, to: 6, door: 2.5, size: 90 }],
      { kinds: ['bed', 'table', 'sofa', 'shelf', 'crate'], n: 9 }, 4);
    this.building(7, 13, 7, 5, T.WOOD, 0, [{ side: 's', at: 3.5, size: 100 }, { side: 'w', at: 2.2, size: 80 }], [],
      { kinds: ['table', 'counter', 'crate', 'shelf'], n: 6 }, 3);
    this.building(33, 12, 8, 6, T.TILE, 1, [{ side: 's', at: 2.5, size: 100 }, { side: 's', at: 5.5, size: 100 }],
      [{ o: 'v', at: 4, door: 3, size: 90, from: 0, to: 4 }],
      { kinds: ['shelf', 'shelf', 'counter', 'crate'], n: 9 }, 4);
    this.building(43, 13, 6, 5, T.CONCRETE, 1, [{ side: 's', at: 3, size: 110 }], [],
      { kinds: ['shelf', 'crate', 'counter'], n: 6 }, 3);
    this.building(33, 22, 12, 7, T.CONCRETE, 3, [{ side: 'n', at: 3, size: 130 }, { side: 'n', at: 8, size: 130 }, { side: 'w', at: 4, size: 110 }],
      [],
      { kinds: ['crate', 'crate', 'shelf', 'barrel', 'barrel'], n: 16 }, 5);
    this.building(19, 22, 8, 6, T.TILE, 1, [{ side: 'n', at: 4, size: 100 }, { side: 'w', at: 3, size: 90 }],
      [{ o: 'h', at: 3, from: 0, to: 8, door: 2, size: 90 }],
      { kinds: ['bed', 'bed', 'counter', 'shelf', 'table'], n: 8 }, 4);
    this.building(8, 22, 7, 5, T.WOOD, 2, [{ side: 'n', at: 2.5, size: 90 }, { side: 'e', at: 3.2, size: 80 }],
      [{ o: 'v', at: 4, door: 1.8, size: 80 }],
      { kinds: ['bed', 'sofa', 'table', 'shelf'], n: 6 }, 3);
    this.building(47, 22, 7, 5, T.CONCRETE, 3, [{ side: 'n', at: 3.5, size: 150 }], [],
      { kinds: ['crate', 'barrel', 'shelf', 'barrel'], n: 6 }, 3);
    this.building(7, 5, 5, 4, T.WOOD, 2, [{ side: 's', at: 2.5, size: 90 }], [],
      { kinds: ['bed', 'table', 'crate'], n: 4 }, 2);
    this.building(5, 31, 9, 6, T.WOOD, 2, [{ side: 'e', at: 3, size: 120 }, { side: 'n', at: 2, size: 90 }, { side: 'n', at: 6.5, size: 90 }], [],
      { kinds: ['crate', 'barrel', 'crate', 'table'], n: 9 }, 3);
    this.building(42, 31, 12, 6, T.CONCRETE, 3, [{ side: 'n', at: 3, size: 130 }, { side: 'w', at: 3, size: 110 }, { side: 'n', at: 9, size: 130 }], [
      { o: 'v', at: 6, door: 3, size: 100 },
    ],
      { kinds: ['crate', 'barrel', 'shelf', 'crate'], n: 11 }, 4);

    // --- NEW expanded east downtown, clinic, motel, warehouses & southern suburbs!
    this.building(51, 11, 10, 7, T.TILE, 0, [{ side: 's', at: 5, size: 110 }, { side: 'e', at: 3.5, size: 100 }],
      [{ o: 'v', at: 5, door: 3.5, size: 90 }],
      { kinds: ['bed', 'counter', 'shelf', 'table', 'crate'], n: 10 }, 5);
    this.building(67, 11, 12, 7, T.TILE, 1, [{ side: 's', at: 3, size: 110 }, { side: 's', at: 9, size: 110 }, { side: 'w', at: 3.5, size: 100 }],
      [{ o: 'v', at: 6, door: 3.5, size: 95 }, { o: 'h', at: 3.5, from: 6, to: 12, door: 9, size: 90 }],
      { kinds: ['bed', 'bed', 'counter', 'shelf', 'table'], n: 12 }, 5); // hospital / clinic
    this.building(81, 13, 9, 5, T.CONCRETE, 1, [{ side: 's', at: 4.5, size: 120 }, { side: 'w', at: 2.5, size: 90 }], [],
      { kinds: ['crate', 'shelf', 'barrel', 'counter'], n: 8 }, 4);
    this.building(69, 24, 14, 7, T.CONCRETE, 3, [{ side: 'n', at: 4, size: 140 }, { side: 'n', at: 10, size: 140 }, { side: 'w', at: 3.5, size: 110 }],
      [{ o: 'v', at: 7, door: 3.5, size: 110 }],
      { kinds: ['crate', 'crate', 'barrel', 'shelf'], n: 16 }, 6); // massive east warehouse
    this.building(34, 46, 11, 7, T.WOOD, 0, [{ side: 'n', at: 3, size: 100 }, { side: 'n', at: 8, size: 100 }, { side: 'w', at: 3.5, size: 90 }],
      [{ o: 'v', at: 5.5, door: 3.5, size: 90 }],
      { kinds: ['bed', 'sofa', 'table', 'shelf', 'crate'], n: 10 }, 4); // south motel
    this.building(48, 47, 12, 7, T.TILE, 1, [{ side: 'n', at: 6, size: 120 }, { side: 'e', at: 3.5, size: 100 }],
      [{ o: 'h', at: 3.5, from: 0, to: 12, door: 6, size: 100 }],
      { kinds: ['shelf', 'counter', 'crate', 'table'], n: 11 }, 5); // supermarket
    this.building(18, 46, 9, 6, T.WOOD, 2, [{ side: 'n', at: 4.5, size: 100 }, { side: 'e', at: 3, size: 90 }],
      [{ o: 'v', at: 4.5, door: 3, size: 85 }],
      { kinds: ['bed', 'sofa', 'table', 'crate'], n: 7 }, 3);
    this.building(6, 46, 8, 6, T.WOOD, 2, [{ side: 'n', at: 4, size: 100 }, { side: 'e', at: 3, size: 90 }], [],
      { kinds: ['crate', 'barrel', 'table', 'bed'], n: 7 }, 3);
    this.building(70, 48, 13, 7, T.CONCRETE, 3, [{ side: 'n', at: 4, size: 130 }, { side: 'n', at: 9, size: 130 }, { side: 'w', at: 3.5, size: 110 }], [],
      { kinds: ['crate', 'barrel', 'shelf', 'crate'], n: 14 }, 5); // south depot
    this.building(35, 3, 10, 6, T.WOOD, 0, [{ side: 's', at: 5, size: 100 }, { side: 'w', at: 3, size: 90 }],
      [{ o: 'v', at: 5, door: 3, size: 90 }],
      { kinds: ['bed', 'sofa', 'table', 'crate'], n: 8 }, 3); // north lodge
    this.building(78, 5, 4, 4, T.CONCRETE, 1, [{ side: 's', at: 2, size: 90 }], [],
      { kinds: ['crate', 'barrel', 'counter'], n: 3 }, 3); // north depot

    // --- NEW Gas Station shop, Police Station, East Barracks, Diner, Hangar & South Apartments!
    this.building(37, 52, 8, 4, T.TILE, 1, [{ side: 'n', at: 4, size: 100 }, { side: 'e', at: 2, size: 80 }], [],
      { kinds: ['counter', 'shelf', 'crate'], n: 5 }, 3); // Gas Station shop
    this.building(97, 11, 10, 7, T.CONCRETE, 3, [{ side: 's', at: 5, size: 120 }, { side: 'w', at: 3.5, size: 100 }],
      [{ o: 'v', at: 5, door: 3.5, size: 90 }],
      { kinds: ['crate', 'shelf', 'table', 'barrel'], n: 10 }, 5); // Military Barracks
    this.building(97, 24, 13, 8, T.CONCRETE, 3, [{ side: 'n', at: 4, size: 140 }, { side: 'n', at: 9, size: 140 }, { side: 'w', at: 4, size: 120 }], [],
      { kinds: ['crate', 'barrel', 'crate', 'shelf'], n: 14 }, 6); // Forward Hangar
    this.building(97, 46, 12, 8, T.WOOD, 0, [{ side: 'n', at: 6, size: 120 }, { side: 'w', at: 4, size: 100 }],
      [{ o: 'v', at: 6, door: 4, size: 95 }, { o: 'h', at: 4, from: 0, to: 6, door: 3, size: 90 }],
      { kinds: ['bed', 'sofa', 'table', 'shelf'], n: 11 }, 5); // East Apartments
    this.building(68, 64, 13, 7, T.TILE, 0, [{ side: 'n', at: 4, size: 110 }, { side: 'n', at: 9, size: 110 }, { side: 'w', at: 3.5, size: 100 }],
      [{ o: 'v', at: 6.5, door: 3.5, size: 90 }],
      { kinds: ['bed', 'counter', 'table', 'crate'], n: 11 }, 5); // South Strip Mall
    this.building(34, 64, 11, 7, T.WOOD, 2, [{ side: 'n', at: 5.5, size: 120 }, { side: 'e', at: 3.5, size: 100 }],
      [{ o: 'v', at: 5.5, door: 3.5, size: 90 }],
      { kinds: ['sofa', 'table', 'bed', 'shelf'], n: 10 }, 4); // South Diner & Motel
    this.building(96, 63, 12, 8, T.CONCRETE, 1, [{ side: 'n', at: 6, size: 130 }, { side: 'w', at: 4, size: 110 }], [],
      { kinds: ['crate', 'barrel', 'shelf', 'crate'], n: 12 }, 5); // SE Logistics Depot
    this.building(101, 5, 4, 4, T.CONCRETE, 1, [{ side: 's', at: 2, size: 90 }], [],
      { kinds: ['crate', 'barrel', 'counter'], n: 3 }, 3); // Helipad Guardhouse

    // --- Gas station explosive fuel pumps!
    for (const px of [38 * CELL, 40 * CELL, 42 * CELL, 44 * CELL]) {
      this.addPump(px, 49 * CELL);
      this.addPump(px, 50.2 * CELL);
    }

    // --- Military Checkpoints (LONG fortified army checkpoint compounds with inner barracks, watchtowers & outer guard posts!)
    this.checkpoints = [
      { x: 1920, y: 2950 },
      { x: 1920, y: 5980 }, // Near SW spawn road!
      { x: 4096, y: 1340 },
      { x: 4096, y: 2900 },
      { x: 5980, y: 2780 },
      { x: 5980, y: 5980 },
      { x: 8640, y: 2800 },
      { x: 8640, y: 5980 },
      { x: 10420, y: 2800 },
      { x: 10420, y: 1340 },
    ];
    for (const cp of this.checkpoints) {
      // Wide paved compound pad (~576x320px)
      this.setCells(Math.floor(cp.x / CELL) - 5, Math.floor(cp.y / CELL) - 3, 10, 6, T.CONCRETE);
      // Long fortified North & South perimeter walls with wide central road gates
      this.addRect('barrier', cp.x - 270, cp.y - 148, 175, 22, 24, '#9e9c90', '#6d6c63');
      this.addRect('barrier', cp.x + 95, cp.y - 148, 175, 22, 24, '#9e9c90', '#6d6c63');
      this.addRect('barrier', cp.x - 270, cp.y + 126, 175, 22, 24, '#9e9c90', '#6d6c63');
      this.addRect('barrier', cp.x + 95, cp.y + 126, 175, 22, 24, '#9e9c90', '#6d6c63');
      // West & East perimeter walls with side entry gates
      this.addRect('barrier', cp.x - 282, cp.y - 126, 22, 82, 24, '#9e9c90', '#6d6c63');
      this.addRect('barrier', cp.x - 282, cp.y + 44, 22, 82, 24, '#9e9c90', '#6d6c63');
      this.addRect('barrier', cp.x + 260, cp.y - 126, 22, 82, 24, '#9e9c90', '#6d6c63');
      this.addRect('barrier', cp.x + 260, cp.y + 44, 22, 82, 24, '#9e9c90', '#6d6c63');
      // Outer roadblock guard sandbags outside the West & East gates
      this.addRect('barrier', cp.x - 348, cp.y - 54, 18, 44, 18, '#8a887d', '#5c5b53');
      this.addRect('barrier', cp.x + 330, cp.y + 10, 18, 44, 18, '#8a887d', '#5c5b53');
      // Interior command & barracks tents, parked supply truck, watchtower & floodlights
      this.addTent(cp.x - 230, cp.y - 112, 108, 60, true);
      this.addTent(cp.x + 122, cp.y - 112, 108, 60, true);
      this.addTruck(cp.x + 125, cp.y + 42, true, true);
      this.addWatchtower(cp.x - 246, cp.y + 68);
      this.addBarrel(cp.x - 95, cp.y + 72);
      this.addLight(cp.x - 140, cp.y, 290, '210,235,255', 0.05, 'lamp');
      this.addLight(cp.x + 140, cp.y, 290, '210,235,255', 0.05, 'lamp');
      this.lootSpots.push({ x: cp.x - 110, y: cp.y - 36 });
      this.lootSpots.push({ x: cp.x + 110, y: cp.y - 36 });
    }

    // --- 3 ANCIENT STONE FORTRESSES / CASTLE KEEPS (Knights, Shieldbearers, Footmen, Archers & Xbowmen!) ---
    const buildFortress = (c0: number, r0: number, cw: number, ch: number, name: string) => {
      const fx = c0 * CELL;
      const fy = r0 * CELL;
      const fw = cw * CELL;
      const fh = ch * CELL;
      this.setCells(c0, r0, cw, ch, T.CONCRETE);
      // Thick grey stone castle curtain walls with wide gates on all 4 sides
      this.hWall(fx, fx + fw, fy, [[fx + fw * 0.5 - 90, fx + fw * 0.5 + 90]], 1, 32);
      this.hWall(fx, fx + fw, fy + fh - 32, [[fx + fw * 0.5 - 90, fx + fw * 0.5 + 90]], 1, 32);
      this.vWall(fy + 32, fy + fh - 32, fx, [[fy + fh * 0.5 - 85, fy + fh * 0.5 + 85]], 1, 32);
      this.vWall(fy + 32, fy + fh - 32, fx + fw - 32, [[fy + fh * 0.5 - 85, fy + fh * 0.5 + 85]], 1, 32);
      // Torch braziers flanking gates
      for (const [tx, ty] of [
        [fx + fw * 0.5 - 110, fy + fh + 20],
        [fx + fw * 0.5 + 110, fy + fh + 20],
        [fx + fw * 0.5 - 110, fy - 20],
        [fx + fw * 0.5 + 110, fy - 20],
      ]) {
        this.add({
          kind: 'fire',
          circle: true,
          x: tx,
          y: ty,
          w: 0,
          h: 0,
          r: 14,
          height: 8,
          c1: '#444',
          c2: '#1a1a1a',
          variant: 0,
          seed: Math.floor(Math.random() * 999),
          solid: true,
          sortY: ty,
          canopy: 0,
        });
        this.addLight(tx, ty - 6, 320, '255,155,60', 0.22, 'fire');
      }
      // Corner watchtower stone pillars
      for (const [cx, cy] of [
        [fx, fy],
        [fx + fw - 64, fy],
        [fx, fy + fh - 64],
        [fx + fw - 64, fy + fh - 64],
      ]) {
        this.wall(cx, cy, 64, 64, 1, 54);
      }
      this.fortresses.push({ x: fx + fw / 2, y: fy + fh / 2, name });
      this.landmarks.push({ x: fx + fw / 2, y: fy + fh / 2, name, col: '#7ecbff' });
      // Supply crates inside keep
      this.lootSpots.push({ x: fx + fw * 0.5, y: fy + fh * 0.5 });
      this.lootSpots.push({ x: fx + fw * 0.3, y: fy + fh * 0.3 });
      this.lootSpots.push({ x: fx + fw * 0.7, y: fy + fh * 0.7 });
    };
    buildFortress(33, 96, 18, 13, 'SOUTH BASTION');       // Close to player spawn!
    buildFortress(103, 66, 22, 16, 'IRON CITADEL');       // Huge central-east medieval castle!
    buildFortress(100, 14, 20, 14, 'NORTH KEEP');         // Northern fortress guarding route to extraction!
    buildFortress(184, 98, 22, 16, 'EASTERN CITADEL');    // Far-east ancient stronghold!
    buildFortress(256, 36, 20, 15, 'SUN CITADEL');        // Ultra-east frontier castle!
    buildFortress(520, 34, 22, 15, 'HIGHCROWN KEEP');     // Sovereign capital of Highcrown!
    buildFortress(618, 112, 22, 16, 'CROWN BASTION');     // Highcrown border castle!
    buildFortress(940, 30, 20, 14, 'STARLIGHT FORT');     // Mid-east bastion!
    buildFortress(1190, 96, 22, 15, 'ECLIPSE CITADEL');   // Far-east stone fortress!

    // --- ALIEN UFO CRASH SITES / FORTIFIED XENO OUTPOSTS (Glowing crater + perimeter energy pylons!) ---
    const addAlienSite = (x: number, y: number, name: string) => {
      this.setCells(Math.floor(x / CELL) - 8, Math.floor(y / CELL) - 6, 16, 12, T.DIRT);
      // Outer alien perimeter barriers with 4 open approach lanes
      this.addRect('barrier', x - 310, y - 220, 185, 22, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x + 125, y - 220, 185, 22, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x - 310, y + 198, 185, 22, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x + 125, y + 198, 185, 22, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x - 322, y - 198, 22, 125, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x - 322, y + 73, 22, 125, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x + 300, y - 198, 22, 125, 28, '#5b21b6', '#2e1065');
      this.addRect('barrier', x + 300, y + 73, 22, 125, 28, '#5b21b6', '#2e1065');
      this.add({
        kind: 'ufo',
        circle: true,
        x,
        y,
        w: 0,
        h: 0,
        r: 46,
        height: 44,
        c1: '#6e3cff',
        c2: '#1a0a38',
        variant: 0,
        seed: Math.floor(Math.random() * 999),
        solid: true,
        sortY: y,
        canopy: 0,
      });
      this.addLight(x, y, 480, '155,70,255', 0.22, 'fire');
      this.addLight(x + 160, y - 90, 260, '50,255,155', 0.14, 'lamp');
      this.addLight(x - 160, y + 90, 260, '50,255,155', 0.14, 'lamp');
      this.alienSites.push({ x, y, name });
      this.landmarks.push({ x, y, name, col: '#c084fc' });
      this.lootSpots.push({ x: x + 120, y: y + 95 });
      this.lootSpots.push({ x: x - 120, y: y - 85 });
    };
    addAlienSite(11800, 2200, 'UFO CRATER');
    addAlienSite(13600, 5200, 'SECTOR X-9');
    addAlienSite(5200, 8600, 'PURPLE RIFT');
    addAlienSite(18200, 6200, 'OMEGA CRASH');
    addAlienSite(74500, 3200, 'XENO CAPITAL');
    addAlienSite(80200, 8600, 'STAR CRATER');
    addAlienSite(84800, 4600, 'MOTHER HULL');

    // --- WILD DINO & ANIMAL RESERVES (spanning the dense eastern forest jungles too!) ---
    this.dinoZones = [
      { x: 6400, y: 7800, name: 'RAPTOR VALLEY' },
      { x: 11800, y: 8400, name: 'T-REX BASIN' },
      { x: 13800, y: 2600, name: 'GRIZZLY RIDGE' },
      { x: 17600, y: 2800, name: 'RAPTOR CANYON' },
      { x: 63200, y: 4200, name: 'FERAL HEARTLAND' },
      { x: 67800, y: 8800, name: 'PRIMAL JUNGLE' },
      { x: 71600, y: 3600, name: 'APEX GROVE' },
    ];
    for (const dz of this.dinoZones) {
      this.setCells(Math.floor(dz.x / CELL) - 7, Math.floor(dz.y / CELL) - 6, 14, 12, T.DIRT);
      this.addLight(dz.x, dz.y, 300, '255,190,85', 0.12, 'fire');
      this.landmarks.push({ x: dz.x, y: dz.y, name: dz.name, col: '#facc15' });
      this.lootSpots.push({ x: dz.x + 80, y: dz.y + 60 });
    }

    // --- 16 LIVE BATTLEWORLD TERRITORY CONTROL ZONES! ---
    let tid = 1;
    const addT = (name: string, x: number, y: number, r: number, kind: Territory['kind']) => {
      const owner: Territory['owner'] = kind === 'crossroads' ? 'neutral' : kind;
      this.territories.push({ id: tid++, name, x, y, r, owner, capturer: 'neutral', progress: 0, reinforceT: 18 + Math.random() * 12, kind });
    };
    addT('MILITARY HQ', 4096, 2900, 260, 'modern');
    addT('FOB ALPHA', 1920, 5980, 240, 'modern');
    addT('FORWARD BASE', 8640, 2800, 260, 'modern');
    addT('AIRFIELD', 10420, 1340, 260, 'modern');
    addT('EAST CHECKPOINT', 13200, 3900, 240, 'modern');
    addT('OMEGA FOB', 16600, 4400, 270, 'modern');
    addT('OUTPOST ZULU', 19000, 8200, 260, 'modern');
    for (const f of this.fortresses) addT(f.name, f.x, f.y, 300, 'ancient');
    for (const a of this.alienSites) addT(a.name, a.x, a.y, 290, 'alien');
    for (const dz of this.dinoZones) addT(dz.name, dz.x, dz.y, 290, 'wild');
    addT('DEAD TOWN', 5980, 5980, 250, 'zombie');
    addT('HIGHWAY 9', 8640, 5980, 240, 'crossroads');

    // --- NEW Eastern Military Airstrip, Iron Bunker & Outpost Omega buildings + props! ---
    this.building(352, 56, 16, 9, T.CONCRETE, 3, [{ side: 's', at: 4, size: 150 }, { side: 's', at: 12, size: 150 }, { side: 'w', at: 4.5, size: 120 }], [],
      { kinds: ['crate', 'barrel', 'shelf', 'crate'], n: 15 }, 6); // Airstrip Hangar
    this.building(372, 57, 10, 7, T.TILE, 1, [{ side: 's', at: 5, size: 120 }], [],
      { kinds: ['table', 'shelf', 'counter', 'crate'], n: 8 }, 4); // Flight Control Building
    this.building(466, 121, 14, 9, T.CONCRETE, 3, [{ side: 'n', at: 7, size: 150 }, { side: 's', at: 7, size: 150 }, { side: 'w', at: 4.5, size: 120 }],
      [{ o: 'v', at: 7, door: 4.5, size: 100 }],
      { kinds: ['crate', 'barrel', 'shelf', 'table'], n: 14 }, 6); // Iron Bunker HQ
    this.building(498, 72, 13, 8, T.CONCRETE, 3, [{ side: 'w', at: 4, size: 130 }, { side: 's', at: 6.5, size: 130 }], [],
      { kinds: ['crate', 'barrel', 'shelf'], n: 12 }, 5); // East Logistics Base
    this.building(308, 102, 12, 8, T.WOOD, 0, [{ side: 'n', at: 6, size: 120 }, { side: 'e', at: 4, size: 100 }],
      [{ o: 'v', at: 6, door: 4, size: 95 }],
      { kinds: ['bed', 'sofa', 'table', 'crate'], n: 10 }, 4); // Highway Motel

    // Airstrip fuel pumps, radar dishes, parked tanks, convoy trucks & watchtowers!
    for (const px of [345 * CELL, 348 * CELL, 351 * CELL, 354 * CELL]) this.addPump(px, 66 * CELL);
    this.addRadar(23050, 3820);
    this.addRadar(30280, 7720);
    this.addRadar(10700, 1180);
    this.addTank(22500, 4460, true, true);
    this.addTank(24200, 4560, true, true);
    this.addTank(29850, 7450, true, true);
    this.addTank(30950, 8180, false, true);
    this.addTruck(23400, 4720, true, false);
    this.addTruck(29350, 8250, true, false);
    this.addWatchtower(21800, 4250);
    this.addWatchtower(25350, 4250);
    this.addWatchtower(29480, 7460);
    this.addWatchtower(31050, 8450);

    // --- MULTI-FACTION RANDOM CAMP PLACEMENT (Enemy Military Camps with Red-Black Flag, Ally Camps with Light Beacon, + Random Ancient/Alien/Wild/Zombie Camps!) ---
    const placedCamps: Array<{ x: number; y: number; r: number }> = [
      ...this.fortresses.map((f) => ({ x: f.x, y: f.y, r: 520 })),
      ...this.alienSites.map((a) => ({ x: a.x, y: a.y, r: 420 })),
      ...this.dinoZones.map((d) => ({ x: d.x, y: d.y, r: 420 })),
    ];
    const campSpotOk = (x: number, y: number, minGap = 980) => {
      if (x < 900 || y < 900 || x > MAP_W - 900 || y > MAP_H - 900) return false;
      if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 920) return false;
      if (Math.hypot(x - this.extract.x, y - this.extract.y) < 950) return false;
      for (const b of this.buildings) {
        if (x > b.x - 280 && x < b.x + b.w + 280 && y > b.y - 280 && y < b.y + b.h + 280) return false;
      }
      for (const pc of placedCamps) {
        if (Math.hypot(x - pc.x, y - pc.y) < minGap) return false;
      }
      return true;
    };
    const pickCampSpot = (minGap = 980, xMin = 1000, xMax = MAP_W - 1000): { x: number; y: number } | null => {
      for (let t = 0; t < 160; t++) {
        const x = rand(xMin, xMax);
        const y = rand(1000, MAP_H - 1000);
        if (campSpotOk(x, y, minGap)) return { x, y };
      }
      return null;
    };

    let nextEnemyCampId = 1;
    let nextAllyCampId = 1;
    let nextAllySquadId = 400;

    const buildAxisCamp = (cx: number, cy: number, name: string) => {
      // LARGE elongated Iron Guard military base (~780px long x 460px deep) with gated walls, outer bunkers & inner courtyard
      this.setCells(Math.floor(cx / CELL) - 8, Math.floor(cy / CELL) - 5, 16, 10, T.DIRT);
      this.setCells(Math.floor(cx / CELL) - 6, Math.floor(cy / CELL) - 3, 12, 6, T.CONCRETE);
      // Long fortified North & South perimeter walls with wide central gates
      this.addRect('barrier', cx - 380, cy - 228, 260, 24, 26, '#7d7c74', '#4d4c46');
      this.addRect('barrier', cx + 120, cy - 228, 260, 24, 26, '#7d7c74', '#4d4c46');
      this.addRect('barrier', cx - 380, cy + 204, 260, 24, 26, '#7d7c74', '#4d4c46');
      this.addRect('barrier', cx + 120, cy + 204, 260, 24, 26, '#7d7c74', '#4d4c46');
      // West & East perimeter walls with guarded vehicle gates
      this.addRect('barrier', cx - 392, cy - 204, 24, 134, 26, '#7d7c74', '#4d4c46');
      this.addRect('barrier', cx - 392, cy + 70, 24, 134, 26, '#7d7c74', '#4d4c46');
      this.addRect('barrier', cx + 368, cy - 204, 24, 134, 26, '#7d7c74', '#4d4c46');
      this.addRect('barrier', cx + 368, cy + 70, 24, 134, 26, '#7d7c74', '#4d4c46');
      // Outer checkpoint sandbag guard posts outside West, East, North & South gates
      this.addRect('barrier', cx - 462, cy - 58, 20, 48, 18, '#6e6d65', '#42413c');
      this.addRect('barrier', cx + 442, cy + 10, 20, 48, 18, '#6e6d65', '#42413c');
      this.addRect('barrier', cx - 54, cy - 286, 48, 20, 18, '#6e6d65', '#42413c');
      this.addRect('barrier', cx + 6, cy + 266, 48, 20, 18, '#6e6d65', '#42413c');
      // Interior barracks, command tents, corner watchtowers, armor & convoy vehicles!
      this.addTent(cx - 325, cy - 178, 128, 70, false);
      this.addTent(cx - 170, cy - 178, 118, 66, false);
      this.addTent(cx + 195, cy - 178, 128, 70, false);
      this.addTent(cx - 325, cy + 106, 120, 66, false);
      this.addFlag(cx, cy - 16, 0);
      this.addTank(cx + 135, cy + 98, true, true);
      if (Math.random() < 0.75) this.addTruck(cx - 145, cy + 112, true, false);
      this.addWatchtower(cx - 348, cy - 16);
      this.addWatchtower(cx + 318, cy + 10);
      this.addBarrel(cx - 72, cy + 56);
      this.addBarrel(cx + 68, cy - 68);
      this.add({
        kind: 'fire',
        circle: true,
        x: cx - 58,
        y: cy - 38,
        w: 0,
        h: 0,
        r: 14,
        height: 6,
        c1: '#4a4a4a',
        c2: '#1a1a1a',
        variant: 0,
        seed: Math.floor(Math.random() * 999),
        solid: true,
        sortY: cy - 38,
        canopy: 0,
      });
      this.addLight(cx, cy, 460, '255,95,70', 0.16, 'fire');
      this.addLight(cx - 260, cy, 300, '255,145,95', 0.08, 'lamp');
      this.addLight(cx + 260, cy, 300, '255,145,95', 0.08, 'lamp');
      this.lootSpots.push({ x: cx - 125, y: cy + 52 });
      this.lootSpots.push({ x: cx + 145, y: cy - 35 });
      this.lootSpots.push({ x: cx, y: cy + 128 });
      placedCamps.push({ x: cx, y: cy, r: 580 });
      this.enemyCamps.push({ id: nextEnemyCampId++, name, x: cx, y: cy, r: 410, kind: 'axis' });
      this.territories.push({ id: tid++, name, x: cx, y: cy, r: 380, owner: 'axis', capturer: 'neutral', progress: 0, reinforceT: 18 + Math.random() * 14, kind: 'axis' });
      this.landmarks.push({ x: cx, y: cy, name, col: '#ff5252' });
    };

    const buildAllyCamp = (cx: number, cy: number, name: string) => {
      // LARGE elongated Allied FOB (~660px long x 390px deep) with gated perimeter, outer guard posts & inner medical/barracks yard
      this.setCells(Math.floor(cx / CELL) - 7, Math.floor(cy / CELL) - 5, 14, 10, T.CONCRETE);
      const bx = cx;
      const by = cy + 28;
      // Fortified North & South perimeter walls with wide central gates
      this.addRect('barrier', cx - 320, cy - 196, 210, 22, 24, '#8ba8a2', '#4c615d');
      this.addRect('barrier', cx + 110, cy - 196, 210, 22, 24, '#8ba8a2', '#4c615d');
      this.addRect('barrier', cx - 320, cy + 174, 210, 22, 24, '#8ba8a2', '#4c615d');
      this.addRect('barrier', cx + 110, cy + 174, 210, 22, 24, '#8ba8a2', '#4c615d');
      // West & East perimeter walls with side gates
      this.addRect('barrier', cx - 332, cy - 174, 22, 112, 24, '#8ba8a2', '#4c615d');
      this.addRect('barrier', cx - 332, cy + 62, 22, 112, 24, '#8ba8a2', '#4c615d');
      this.addRect('barrier', cx + 310, cy - 174, 22, 112, 24, '#8ba8a2', '#4c615d');
      this.addRect('barrier', cx + 310, cy + 62, 22, 112, 24, '#8ba8a2', '#4c615d');
      // Outer guard sandbags outside East & West gates
      this.addRect('barrier', cx - 394, cy - 48, 18, 44, 18, '#7a9791', '#425552');
      this.addRect('barrier', cx + 376, cy + 6, 18, 44, 18, '#7a9791', '#425552');
      // Interior medical & command tents, watchtower, supply truck & floodlights
      this.addTent(cx - 275, cy - 148, 116, 66, true);
      this.addTent(cx + 158, cy - 148, 116, 66, true);
      this.addTent(cx + 158, cy + 82, 112, 62, true);
      this.addFlag(cx, cy - 104, 1);
      this.addTruck(cx - 265, cy + 90, true, true);
      this.addWatchtower(cx - 290, cy - 12);
      this.addLight(bx, by, 400, '72,255,195', 0.1, 'lamp');
      this.addLight(cx - 200, cy, 260, '180,255,230', 0.06, 'lamp');
      this.addLight(cx + 200, cy, 260, '180,255,230', 0.06, 'lamp');
      this.lootSpots.push({ x: cx + 130, y: cy + 36 });
      this.lootSpots.push({ x: cx - 145, y: cy - 32 });
      placedCamps.push({ x: cx, y: cy, r: 520 });
      this.allyCamps.push({
        id: nextAllyCampId++,
        name,
        x: cx,
        y: cy,
        beaconX: bx,
        beaconY: by,
        beaconR: 84,
        progress: 0,
        activated: false,
        squadId: nextAllySquadId++,
      });
      this.landmarks.push({ x: cx, y: cy, name, col: '#34f5a8' });
    };

    // Guaranteed early Ally Camp & Enemy Military Camp near start so player discovers both quickly!
    buildAllyCamp(1960, 8820, 'ALLY CAMP ALPHA');
    buildAxisCamp(3550, 8620, 'IRON CAMP 1');
    // Guaranteed major Enemy Military Camps at Eastern Airstrip & Iron Bunker!
    buildAxisCamp(23050, 4680, 'AIRSTRIP HQ');
    buildAxisCamp(30280, 7950, 'IRON BUNKER');

    // 18 MORE RANDOM Enemy Military Camps scattered across the entire 102,400x12,800 continent!
    const axisNames = [
      'RED OUTPOST', 'IRON GARRISON', 'WOLF BASE', 'BLACK FORT', 'STEEL CAMP',
      'CRATER POST', 'WATCH BASE', 'RIDGE CAMP', 'CROSS POST', 'BUNKER EAST',
      'IRON FRONTIER', 'STEEL BASTION', 'RED BORDER', 'ARMOR POST', 'PANTHER BASE',
      'FORGE CAMP', 'SPIRE GARRISON', 'GATEHOUSE',
    ];
    for (let i = 0; i < axisNames.length; i++) {
      const pt = pickCampSpot(1450);
      if (pt) buildAxisCamp(pt.x, pt.y, axisNames[i]);
    }

    // 16 MORE RANDOM Ally Camps scattered along the entire continental journey to Extraction!
    const allyNames = [
      'SAFE HAVEN', 'SQUAD POST B', 'BLUE CAMP', 'RALLY POINT', 'LIBERTY FOB',
      'GREEN BASE', 'RESCUE CAMP', 'FORWARD ALLY', 'BORDER WATCH', 'HOPE STATION',
      'SHIELD POST', 'FREE CAMP', 'DAWN FOB', 'VALLEY ALLY', 'EAST GUARD', 'FINAL RALLY',
    ];
    for (let i = 0; i < allyNames.length; i++) {
      const pt = pickCampSpot(1550, 2600, MAP_W - 1400);
      if (pt) buildAllyCamp(pt.x, pt.y, allyNames[i]);
    }

    // Multiple RANDOM camps for ALL OTHER FACTIONS too (Ancient, Alien, Wild, Zombie)!
    for (let i = 0; i < 8; i++) {
      const pt = pickCampSpot(1300, 3200, MAP_W - 1200);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 4, Math.floor(pt.y / CELL) - 4, 8, 8, T.DIRT);
      this.addFlag(pt.x, pt.y - 20, 2);
      this.addTent(pt.x - 115, pt.y - 80, 82, 50, false);
      this.addLight(pt.x, pt.y, 280, '90,190,255', 0.14, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 360 });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: `KNIGHT CAMP ${i + 1}`, x: pt.x, y: pt.y, r: 240, kind: 'ancient' });
      this.territories.push({ id: tid++, name: `KNIGHT CAMP ${i + 1}`, x: pt.x, y: pt.y, r: 230, owner: 'ancient', capturer: 'neutral', progress: 0, reinforceT: 20, kind: 'ancient' });
      this.landmarks.push({ x: pt.x, y: pt.y, name: `KNIGHT CAMP ${i + 1}`, col: '#56d8ff' });
    }
    for (let i = 0; i < 8; i++) {
      const pt = pickCampSpot(1300, 3600, MAP_W - 1200);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 4, Math.floor(pt.y / CELL) - 4, 8, 8, T.DIRT);
      this.addFlag(pt.x, pt.y - 16, 3);
      this.addLight(pt.x, pt.y, 310, '180,75,255', 0.2, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 360 });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: `ALIEN RELAY ${i + 1}`, x: pt.x, y: pt.y, r: 240, kind: 'alien' });
      this.territories.push({ id: tid++, name: `ALIEN RELAY ${i + 1}`, x: pt.x, y: pt.y, r: 230, owner: 'alien', capturer: 'neutral', progress: 0, reinforceT: 20, kind: 'alien' });
      this.landmarks.push({ x: pt.x, y: pt.y, name: `ALIEN RELAY ${i + 1}`, col: '#c06aff' });
    }
    for (let i = 0; i < 9; i++) {
      const pt = pickCampSpot(1250, 3000, MAP_W - 1200);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 4, Math.floor(pt.y / CELL) - 4, 8, 8, T.DIRT);
      this.addLight(pt.x, pt.y, 260, '255,200,80', 0.14, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 340 });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: `WILD DEN ${i + 1}`, x: pt.x, y: pt.y, r: 230, kind: 'wild' });
      this.territories.push({ id: tid++, name: `WILD DEN ${i + 1}`, x: pt.x, y: pt.y, r: 220, owner: 'wild', capturer: 'neutral', progress: 0, reinforceT: 22, kind: 'wild' });
    }
    for (let i = 0; i < 9; i++) {
      const pt = pickCampSpot(1250, 3000, MAP_W - 1200);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 4, Math.floor(pt.y / CELL) - 4, 8, 8, T.DIRT);
      this.addBarrel(pt.x - 32, pt.y + 18);
      this.addBarrel(pt.x + 28, pt.y - 24);
      this.addLight(pt.x, pt.y, 260, '90,255,100', 0.18, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 340 });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: `INFECTED NEST ${i + 1}`, x: pt.x, y: pt.y, r: 230, kind: 'zombie' });
      this.territories.push({ id: tid++, name: `INFECTED NEST ${i + 1}`, x: pt.x, y: pt.y, r: 220, owner: 'zombie', capturer: 'neutral', progress: 0, reinforceT: 18, kind: 'zombie' });
    }

    // --- HIGH FANTASY & FRONTIER CAMPS (Cowboys, Witches/Wizards/Swordsmen, Demons & Demon King Citadel!) ---
    const cowboyNames = ['DUSTBOWL SALOON', 'DEADEYE RANCH', 'RED ROCK GULCH', 'CANYON PASS', 'SILVER SPUR', 'COPPER MESA'];
    for (let i = 0; i < cowboyNames.length; i++) {
      const pt = i === 0 ? { x: 2650, y: 8150 } : i === 3 ? { x: 43200, y: 6200 } : i === 4 ? { x: 47800, y: 3800 } : pickCampSpot(1250, 2800, MAP_W - 1400);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 5, Math.floor(pt.y / CELL) - 4, 10, 8, T.DIRT);
      this.addRect('crate', pt.x - 42, pt.y - 26, 38, 38, 24, '#9a7647', '#6f5230');
      this.addBarrel(pt.x + 36, pt.y + 22);
      this.addLight(pt.x, pt.y, 280, '255,195,90', 0.22, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 360 });
      this.cowboySites.push({ x: pt.x, y: pt.y, name: cowboyNames[i] });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: cowboyNames[i], x: pt.x, y: pt.y, r: 250, kind: 'cowboy' });
      this.territories.push({ id: tid++, name: cowboyNames[i], x: pt.x, y: pt.y, r: 250, owner: 'cowboy', capturer: 'neutral', progress: 0, reinforceT: 16, kind: 'cowboy' });
      this.landmarks.push({ x: pt.x, y: pt.y, name: cowboyNames[i], col: '#f59e0b' });
    }
    const magicNames = ['ASTRAL SANCTUM', 'WITCH HOLLOW', 'SPELLBLADE SPIRE', 'RUNE GROVE', 'ARCANE ARCH', 'VIOLET TOWER'];
    for (let i = 0; i < magicNames.length; i++) {
      const pt = i === 0 ? { x: 3250, y: 6950 } : i === 3 ? { x: 54200, y: 5200 } : i === 4 ? { x: 58400, y: 8400 } : pickCampSpot(1300, 3200, MAP_W - 1400);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 5, Math.floor(pt.y / CELL) - 5, 10, 10, T.CONCRETE);
      this.addLight(pt.x, pt.y, 330, '180,100,255', 0.28, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 380 });
      this.magicSites.push({ x: pt.x, y: pt.y, name: magicNames[i] });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: magicNames[i], x: pt.x, y: pt.y, r: 260, kind: 'magic' });
      this.territories.push({ id: tid++, name: magicNames[i], x: pt.x, y: pt.y, r: 260, owner: 'magic', capturer: 'neutral', progress: 0, reinforceT: 16, kind: 'magic' });
      this.landmarks.push({ x: pt.x, y: pt.y, name: magicNames[i], col: '#a855f7' });
    }
    const demonNames = ['DEMON KING CITADEL', 'HELLGATE RIFT', 'ASHEN PIT', 'OBSIDIAN THRONE', 'CINDER GATE', 'BRIMSTONE KEEP'];
    for (let i = 0; i < demonNames.length; i++) {
      const pt = i === 0 ? { x: 92400, y: 6400 } : i === 3 ? { x: 96500, y: 3800 } : i === 4 ? { x: 89200, y: 9200 } : pickCampSpot(1350, 4200, MAP_W - 1400);
      if (!pt) continue;
      this.setCells(Math.floor(pt.x / CELL) - 6, Math.floor(pt.y / CELL) - 5, 12, 10, T.DIRT);
      this.addLight(pt.x, pt.y, 380, '255,60,30', 0.34, 'fire');
      placedCamps.push({ x: pt.x, y: pt.y, r: 420 });
      this.demonSites.push({ x: pt.x, y: pt.y, name: demonNames[i], boss: i === 0 });
      this.enemyCamps.push({ id: nextEnemyCampId++, name: demonNames[i], x: pt.x, y: pt.y, r: 290, kind: 'demon' });
      this.territories.push({ id: tid++, name: demonNames[i], x: pt.x, y: pt.y, r: 290, owner: 'demon', capturer: 'neutral', progress: 0, reinforceT: 16, kind: 'demon' });
      this.landmarks.push({ x: pt.x, y: pt.y, name: demonNames[i], col: '#ff2e4c' });
    }

    // --- MASSIVE WORLD EXPANSION: 1,000+ CAMPS PER GROUP (9,000 total camps!) ---
    // Uses deterministic stratified jittered grid placement for O(N) speed & zero overlap.
    {
      const fieldKinds: Array<{ kind: EnemyCamp['kind']; label: string; flag: number }> = [
        { kind: 'axis', label: 'IRON OUTPOST', flag: 0 },
        { kind: 'ancient', label: 'KNIGHT POST', flag: 2 },
        { kind: 'alien', label: 'ALIEN NODE', flag: 3 },
        { kind: 'wild', label: 'WILD DEN', flag: -1 },
        { kind: 'zombie', label: 'INFECTED NEST', flag: -1 },
        { kind: 'cowboy', label: 'OUTLAW CAMP', flag: -1 },
        { kind: 'magic', label: 'ARCANE POST', flag: -1 },
        { kind: 'demon', label: 'ASHEN CAMP', flag: -1 },
      ];

      // 8 enemy groups (~8,940 enemy camps) + 60 guild ally camps across the map
      const totalCells = 9000;
      const cols = 300;
      const rows = 30;
      const xStart = 1050;
      const xSpan = MAP_W - 2100;
      const yStart = 950;
      const ySpan = MAP_H - 1900;
      const cellW = xSpan / cols;
      const cellH = ySpan / rows;

      // Shuffle slot order deterministically so factions mix organically across the planet
      const order: number[] = new Array(totalCells);
      for (let i = 0; i < totalCells; i++) order[i] = i;
      for (let i = totalCells - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
      }

      let addedEnemy = 0;
      let addedAlly = 0;
      let decorated = 0;

      for (let idx = 0; idx < totalCells; idx++) {
        const slot = order[idx];
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const x = xStart + (col + 0.15 + Math.random() * 0.7) * cellW;
        const y = yStart + (row + 0.15 + Math.random() * 0.7) * cellH;
        if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 760) continue;
        if (Math.hypot(x - this.extract.x, y - this.extract.y) < 760) continue;

        if (addedAlly < 60 && idx % 150 === 0) {
          if (decorated < 320) {
            this.setCells(Math.floor(x / CELL) - 2, Math.floor(y / CELL) - 2, 4, 4, T.CONCRETE);
            decorated++;
          }
          this.allyCamps.push({
            id: nextAllyCampId++,
            name: `GUILD CAMP ${addedAlly + 1}`,
            x,
            y,
            beaconX: x,
            beaconY: y + 18,
            beaconR: 84,
            progress: 0,
            activated: false,
            squadId: nextAllySquadId++,
          });
          addedAlly++;
        } else {
          const spec = fieldKinds[addedEnemy % fieldKinds.length];
          if (decorated < 320) {
            this.setCells(Math.floor(x / CELL) - 2, Math.floor(y / CELL) - 2, 4, 4, T.DIRT);
            if (spec.flag >= 0) this.addFlag(x, y - 16, spec.flag);
            decorated++;
          }
          this.enemyCamps.push({
            id: nextEnemyCampId++,
            name: `${spec.label} ${addedEnemy + 1}`,
            x,
            y,
            r: 220,
            kind: spec.kind,
          });
          addedEnemy++;
        }
      }
    }

    // East Gas Station fuel pumps
    for (const px of [141 * CELL, 143 * CELL, 145 * CELL, 147 * CELL]) {
      this.addPump(px, 68 * CELL);
      this.addPump(px, 69.2 * CELL);
    }

    // Extra Eastern & Southern Town Buildings across 12288x8192!
    this.building(140, 26, 12, 8, T.CONCRETE, 3, [{ side: 's', at: 6, size: 130 }, { side: 'w', at: 4, size: 110 }], [],
      { kinds: ['crate', 'barrel', 'shelf'], n: 12 }, 5);
    this.building(142, 46, 11, 7, T.TILE, 1, [{ side: 'n', at: 5.5, size: 120 }, { side: 'e', at: 3.5, size: 100 }],
      [{ o: 'v', at: 5.5, door: 3.5, size: 90 }],
      { kinds: ['bed', 'table', 'sofa', 'crate'], n: 10 }, 4);
    this.building(167, 45, 13, 9, T.CONCRETE, 3, [{ side: 'w', at: 4.5, size: 130 }, { side: 's', at: 6.5, size: 120 }], [],
      { kinds: ['crate', 'barrel', 'shelf'], n: 14 }, 6);
    this.building(140, 96, 14, 8, T.WOOD, 0, [{ side: 'n', at: 7, size: 130 }, { side: 'w', at: 4, size: 100 }],
      [{ o: 'v', at: 7, door: 4, size: 95 }],
      { kinds: ['bed', 'sofa', 'table', 'crate'], n: 12 }, 5);
    this.building(68, 97, 13, 9, T.TILE, 1, [{ side: 'n', at: 6.5, size: 130 }, { side: 'e', at: 4.5, size: 100 }],
      [{ o: 'h', at: 4.5, from: 0, to: 13, door: 6.5, size: 100 }],
      { kinds: ['shelf', 'counter', 'table', 'crate'], n: 12 }, 5);

    this.landmarks.push(
      { x: 1200, y: 9280, name: 'SPAWN CAMP', col: '#ffffff' },
      { x: 2680, y: 3150, name: 'GAS STATION', col: '#ff8a40' },
      { x: 9240, y: 4400, name: 'EAST GAS', col: '#ff8a40' },
      { x: 4096, y: 2900, name: 'MILITARY HQ', col: '#62f5a0' },
      { x: 8640, y: 2800, name: 'FORWARD BASE', col: '#62f5a0' },
      { x: 16600, y: 4400, name: 'OMEGA FOB', col: '#62f5a0' },
      { x: 23050, y: 4680, name: 'EAST AIRSTRIP', col: '#ffb84d' },
      { x: 30280, y: 7950, name: 'IRON BUNKER', col: '#ff5252' },
      { x: 45400, y: 4200, name: 'FREIGHT HUB', col: '#f59e0b' },
      { x: 64200, y: 6500, name: 'RAIL YARD', col: '#facc15' },
      { x: 82600, y: 3400, name: 'SKYPORT EAST', col: '#e879f9' },
      { x: EXT_X, y: EXT_Y, name: 'EXTRACTION', col: '#7dffa0' },
    );

    // --- Emergency Siren Towers across the massive map!
    for (const [sx, sy] of [
      [1520, 2660], [2520, 3140], [3860, 2000], [5380, 2200], [6260, 1180],
      [4460, 3820], [2300, 6200], [6800, 6200], [9400, 4800], [10400, 2200],
      [28000, 3800], [44000, 6200], [58000, 4200], [72000, 5600], [88000, 4400],
    ]) {
      this.addSiren(sx, sy);
    }

    // --- extraction pad fence & military gate (far NE corner 102,400x12,800)
    const px0 = EXT_C0 * CELL;
    const px1 = EXT_C1 * CELL;
    const py0 = EXT_R0 * CELL;
    const py1 = EXT_R1 * CELL;
    this.fenceLine(px0, py0, px1, py0);
    this.fenceLine(px0, py1, px1, py1, [[EXT_X - 96, EXT_X + 96]]);
    this.fenceLine(px0, py0, px0, py1, [[EXT_Y - 84, EXT_Y + 86]]);
    this.fenceLine(px1, py0, px1, py1);
    this.addRect('barrier', EXT_X - 186, py1 + 20, 70, 24, 20, '#a6a6a0', '#7b7b76');
    this.addRect('barrier', EXT_X + 104, py1 + 20, 70, 24, 20, '#a6a6a0', '#7b7b76');
    this.addRect('barrier', px0 - 34, EXT_Y + 96, 24, 70, 20, '#a6a6a0', '#7b7b76');

    // --- farm fences
    this.fenceLine(15 * CELL, 31 * CELL, 28 * CELL, 31 * CELL, [[960, 1150], [1500, 1620]]);
    this.fenceLine(28 * CELL, 31 * CELL, 28 * CELL, 38 * CELL);

    // --- road ends: barricades across all boulevards/avenues
    const roadYs = ROAD_ROWS.map((r) => r * CELL + 20);
    const roadXs = ROAD_COLS.map((c) => c * CELL + 10);
    const majorIxXs = ROAD_COLS.map((c) => (c + 1) * CELL);
    for (const ry of roadYs) {
      for (const bx of [110, MAP_W - 190]) {
        this.addCar(bx, ry, false);
        this.addRect('barrier', bx + 6, ry + 100, 70, 24, 20, '#a6a6a0', '#7b7b76');
        this.addRect('barrier', bx + 10, ry - 30, 70, 24, 20, '#a6a6a0', '#7b7b76');
      }
    }
    for (const rx of roadXs) {
      for (const by of [110, MAP_H - 190]) {
        this.addCar(rx, by, true);
        this.addRect('barrier', rx - 40, by + 8, 70, 24, 20, '#a6a6a0', '#7b7b76');
        this.addRect('barrier', rx + 90, by + 12, 70, 24, 20, '#a6a6a0', '#7b7b76');
      }
    }

    // --- cars on all roads (360 abandoned vehicles across 102,400x12,800!)
    for (let i = 0; i < 360; i++) {
      const horiz = Math.random() < 0.62;
      if (horiz) {
        const x = rand(220, MAP_W - 320);
        if (majorIxXs.some((ix) => Math.abs(x - ix) < 250)) continue;
        const baseY = pick(ROAD_ROWS) * CELL;
        const y = baseY + pick([10, 76]) + rand(-5, 5);
        this.addCar(x, y, true);
      } else {
        const y = rand(220, MAP_H - 320);
        if (ROAD_ROWS.some((r) => Math.abs(y - (r + 1) * CELL) < 250)) continue;
        const baseX = pick(ROAD_COLS) * CELL;
        const x = baseX + pick([12, 80]) + rand(-5, 5);
        this.addCar(x, y, false);
      }
    }
    // intersection wrecks
    this.addCar(1790, 1180, true);
    this.addCar(2010, 1350, false);
    this.addCar(3980, 2720, true);
    this.addCar(4180, 2880, false);
    this.addCar(5820, 2720, true);
    this.addCar(6080, 3820, false);

    // --- street lamps lining all boulevards & avenues (spaced cleanly for fast perf on 102k continent)
    for (const r of ROAD_ROWS) {
      const ry = r * CELL;
      for (let x = 320; x < MAP_W - 240; x += 920) {
        if (majorIxXs.some((ix) => Math.abs(x - ix) < 160)) continue;
        this.addLamp(x + rand(-20, 20), ry - 30);
        this.addLamp(x + rand(-20, 20), ry + 162);
      }
    }
    for (let ci = 0; ci < ROAD_COLS.length; ci += 2) {
      const rx = ROAD_COLS[ci] * CELL;
      for (let y = 320; y < MAP_H - 240; y += 840) {
        if (ROAD_ROWS.some((r) => Math.abs(y - (r + 1) * CELL) < 160)) continue;
        this.addLamp(rx - 32, y + rand(-20, 20));
        this.addLamp(rx + 160, y + rand(-20, 20));
      }
    }

    // --- campfires across the sprawling 12288x8192 realm
    for (const [fx, fy] of [
      [1200, 7380],
      [11380, 860],
      [660, 640],
      [3460, 2500],
      [4920, 3120],
      [2620, 4380],
      [6560, 2100],
      [5120, 4420],
      [7800, 5400],
      [9800, 3200],
    ]) {
      this.add({
        kind: 'fire',
        circle: true,
        x: fx,
        y: fy,
        w: 0,
        h: 0,
        r: 15,
        height: 6,
        c1: '#555',
        c2: '#222',
        variant: 0,
        seed: 7,
        solid: true,
        sortY: fy,
        canopy: 0,
      });
      this.addLight(fx, fy - 6, 320, '255,150,60', 0.25, 'fire');
    }
    // supplies at spawn camp
    this.addRect('crate', 1290, 9220, 38, 38, 24, '#9a7647', '#6f5230');
    this.addRect('crate', 1210, 9320, 38, 38, 24, '#9a7647', '#6f5230');
    this.addBarrel(1320, 9320);

    // --- containers, dumpsters, barrels, crates outdoors
    for (let i = 0; i < 34; i++) {
      const d = this.propDef('container');
      const flip = Math.random() < 0.5;
      const w = flip ? d.h : d.w;
      const h = flip ? d.w : d.h;
      const zone = Math.random() < 0.5 ? [2520, 3680, 1930, 2500] : [4380, 5700, 1650, 2520];
      const x = rand(zone[0], zone[1] - w);
      const y = rand(zone[2], zone[3] - h);
      if (this.overlaps(x - 40, y - 40, x + w + 40, y + h + 40)) continue;
      this.addRect('container', x, y, w, h, d.height, d.c1, '#1d1d1d', flip ? 1 : 0);
    }
    for (let i = 0; i < 85; i++) {
      const x = rand(200, MAP_W - 200);
      const y = rand(200, MAP_H - 200);
      const t = this.terrainAt(x, y);
      if (t !== T.SIDEWALK && t !== T.CONCRETE && t !== T.DIRT) continue;
      const k = pick<ObKind>(['dumpster', 'crate', 'barrel', 'barrier', 'crate']);
      if (this.overlaps(x - 40, y - 30, x + 100, y + 70)) continue;
      if (k === 'barrel') this.addBarrel(x, y);
      else {
        const d = this.propDef(k);
        this.addRect(k, x, y, d.w, d.h, d.height, d.c1, d.c2);
      }
    }

    // --- rocks across the continent
    for (let i = 0; i < 420; i++) {
      const x = rand(120, MAP_W - 120);
      const y = rand(120, MAP_H - 120);
      const t = this.terrainAt(x, y);
      if (t !== T.GRASS && t !== T.DIRT) continue;
      const r = rand(14, 30);
      if (this.overlaps(x - r - 10, y - r - 10, x + r + 10, y + r + 10)) continue;
      if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 160) continue;
      this.add({
        kind: 'rock',
        circle: true,
        x,
        y,
        w: 0,
        h: 0,
        r,
        height: r * 0.7,
        c1: '#7c7e7a',
        c2: '#4b4d4a',
        variant: 0,
        seed: Math.floor(rng() * 9999),
        solid: true,
        sortY: y,
        canopy: 0,
      });
    }

    // --- build sovereign countries & forest frontier sectors BEFORE placing trees so border forests grow lush!
    this.buildCountries();

    // --- trees (dense contested border forests across all 102,400x12,800!)
    for (let y = 44; y < MAP_H - 24; y += 92) {
      for (let x = 44; x < MAP_W - 24; x += 92) {
        const tx = x + rand(-30, 30);
        const ty = y + rand(-30, 30);
        // Fast terrain pre-check before noise/queryRect
        const c = clamp(Math.floor(tx / CELL), 0, COLS - 1);
        const r = clamp(Math.floor(ty / CELL), 0, ROWS - 1);
        const ct = this.terrain[r * COLS + c];
        if (ct !== T.GRASS && ct !== T.DIRT) continue;
        const border = Math.min(tx, ty, MAP_W - tx, MAP_H - ty);
        const sec = this.sectorAt(tx, ty);
        let p: number;
        if (border < 150) p = 0.92;
        else {
          const n = vnoise(tx / 420, ty / 420, 21);
          const forestBoost = sec && sec.isForest ? 0.24 : 0;
          p = n + forestBoost > 0.6 ? 0.56 : n > 0.48 ? 0.14 : 0.025;
        }
        if (rng() > p) continue;
        if (!this.treeOk(tx, ty)) continue;
        this.add({
          kind: 'tree',
          circle: true,
          x: tx,
          y: ty,
          w: 0,
          h: 0,
          r: 11,
          height: 60,
          c1: '#4a3522',
          c2: '#2e2014',
          variant: Math.floor(rng() * 4),
          seed: Math.floor(rng() * 9999),
          solid: true,
          sortY: ty,
          canopy: rand(52, 86),
        });
      }
    }

    // --- visuals
    this.makeTreeSprites();
    this.buildGround();
    this.buildMinimap();
    this.rebuildCountryVisuals();
  }

  // ------------------------------------------------------------ countries & borders
  /**
   * Continuous multi-octave domain-warped Europe-style Voronoi lookup.
   * Two independent noise octaves bend borders like real rivers & mountain ridges — zero stair-steps!
   */
  private generateEarth() {
    const rng = this.rng;
    // Fast 512x64 real-world continent sample cache upscaled smoothly to 3072x384 (< 40ms!)
    const gw = 512;
    const gh = 64;
    const coarse = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      const lat = (0.5 - (gy + 0.5) / gh) * 2 * 67.6;
      for (let gx = 0; gx < gw; gx++) {
        const lon = ((gx + 0.5) / gw - 0.5) * 360;
        const s = sampleEarthLonLat(lon, lat);
        let tile: number = T.WATER;
        if (s.isLand) {
          switch (s.biome) {
            case 'beach':
              tile = T.SAND;
              break;
            case 'desert':
              tile = T.DIRT;
              break;
            case 'snow':
              tile = T.SNOW;
              break;
            case 'mountain':
              tile = T.MOUNTAIN;
              break;
            case 'jungle':
              tile = T.JUNGLE;
              break;
            case 'tundra':
              tile = T.DIRT;
              break;
            default:
              tile = T.GRASS;
          }
        } else if (isOnEarthCauseway(lon, lat)) {
          tile = T.ROAD;
        }
        coarse[gy * gw + gx] = tile;
      }
    }

    for (let r = 0; r < ROWS; r++) {
      const gy = clamp(Math.floor((r / ROWS) * gh), 0, gh - 1);
      const lat = (0.5 - (r + 0.5) / ROWS) * 2 * 67.6;
      for (let c = 0; c < COLS; c++) {
        const gx = clamp(Math.floor((c / COLS) * gw), 0, gw - 1);
        let tile = coarse[gy * gw + gx];
        // Crisp coastline jitter along boundaries so shores look organic up close
        const n = vnoise(c * 0.22, r * 0.22, 137);
        if (tile === T.WATER && n > 0.72) {
          const lon = ((c + 0.5) / COLS - 0.5) * 360;
          if (isOnEarthCauseway(lon, lat)) tile = T.ROAD;
        }
        this.terrain[r * COLS + c] = tile;
      }
    }

    // Paint clean traversable trans-continental ocean bridges/causeways
    for (const cw of EARTH_CAUSEWAYS) {
      if (Math.abs(cw.a[0] - cw.b[0]) > 180) {
        // Bering Strait wraps around east & west rims
        const pW = earthWorldFromLonLat(-179, cw.a[1], MAP_W, MAP_H);
        const pW2 = earthWorldFromLonLat(-165, cw.a[1], MAP_W, MAP_H);
        const pE = earthWorldFromLonLat(165, cw.a[1], MAP_W, MAP_H);
        const pE2 = earthWorldFromLonLat(179, cw.a[1], MAP_W, MAP_H);
        this.path([[pW.x, pW.y], [pW2.x, pW2.y]], 2);
        this.path([[pE.x, pE.y], [pE2.x, pE2.y]], 2);
        continue;
      }
      const p0 = earthWorldFromLonLat(cw.a[0], cw.a[1], MAP_W, MAP_H);
      const p1 = earthWorldFromLonLat(cw.b[0], cw.b[1], MAP_W, MAP_H);
      const cc0 = Math.floor(p0.x / CELL);
      const rr0 = Math.floor(p0.y / CELL);
      const cc1 = Math.floor(p1.x / CELL);
      const rr1 = Math.floor(p1.y / CELL);
      const steps = Math.max(8, Math.ceil(Math.hypot(cc1 - cc0, rr1 - rr0)));
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const cc = Math.round(cc0 + (cc1 - cc0) * k);
        const rr = Math.round(rr0 + (rr1 - rr0) * k);
        this.setCells(cc - 1, rr - 1, 3, 3, T.ROAD);
      }
    }

    // Real-world strategic Spawn (New York HQ) & Extraction (Siberia Rift)!
    const ny = earthWorldFromLonLat(-74, 40.7, MAP_W, MAP_H);
    const sib = earthWorldFromLonLat(128, 61, MAP_W, MAP_H);
    this.spawn = { x: ny.x, y: ny.y };
    this.extract = { x: sib.x, y: sib.y, r: 118 };

    // Build concrete compounds around Spawn, Extraction & every real-world Landmark!
    const stampPad = (wx: number, wy: number, wCells: number, hCells: number) => {
      const c0 = Math.floor(wx / CELL) - Math.floor(wCells / 2);
      const r0 = Math.floor(wy / CELL) - Math.floor(hCells / 2);
      this.setCells(c0, r0, wCells, hCells, T.CONCRETE);
    };
    stampPad(this.spawn.x, this.spawn.y, 18, 14);
    stampPad(this.extract.x, this.extract.y, 14, 12);

    this.landmarks = [];
    this.fortresses = [];
    this.alienSites = [];
    this.dinoZones = [];
    this.cowboySites = [];
    this.magicSites = [];
    this.demonSites = [];
    this.allyCamps = [];
    this.enemyCamps = [];
    this.territories = [];

    let campId = 1;
    let terrId = 1;
    for (const lm of EARTH_LANDMARKS) {
      const pt = earthWorldFromLonLat(lm.lon, lm.lat, MAP_W, MAP_H);
      stampPad(pt.x, pt.y, 12, 10);
      this.landmarks.push({ x: pt.x, y: pt.y, name: lm.name, col: lm.col });
      this.checkpoints.push({ x: pt.x, y: pt.y });
      this.addFlag(pt.x - 160, pt.y - 120, lm.country === 'ally' ? 1 : lm.country === 'ancient' ? 2 : lm.country === 'alien' ? 3 : 0);
      this.addFlag(pt.x + 160, pt.y - 120, lm.country === 'ally' ? 1 : lm.country === 'ancient' ? 2 : lm.country === 'alien' ? 3 : 0);
      this.addLight(pt.x, pt.y, 260, '255,220,145', 0.08, 'lamp');

      if (lm.country === 'ally') {
        this.allyCamps.push({
          id: campId++,
          name: lm.name,
          x: pt.x,
          y: pt.y,
          beaconX: pt.x + 180,
          beaconY: pt.y,
          beaconR: 92,
          progress: 0,
          activated: false,
          squadId: 500 + campId,
        });
      } else {
        this.enemyCamps.push({
          id: campId++,
          name: lm.name,
          x: pt.x,
          y: pt.y,
          r: 720,
          kind: lm.country === 'ancient' ? 'ancient' : lm.country === 'alien' ? 'alien' : lm.country === 'wild' ? 'wild' : lm.country === 'cowboy' ? 'cowboy' : lm.country === 'magic' ? 'magic' : lm.country === 'demon' ? 'demon' : 'axis',
        });
      }

      if (lm.country === 'ancient') this.fortresses.push({ x: pt.x, y: pt.y, name: lm.name });
      else if (lm.country === 'alien') this.alienSites.push({ x: pt.x, y: pt.y, name: lm.name });
      else if (lm.country === 'wild') this.dinoZones.push({ x: pt.x, y: pt.y, name: lm.name });
      else if (lm.country === 'cowboy') this.cowboySites.push({ x: pt.x, y: pt.y, name: lm.name });
      else if (lm.country === 'magic') this.magicSites.push({ x: pt.x, y: pt.y, name: lm.name });
      else if (lm.country === 'demon') this.demonSites.push({ x: pt.x, y: pt.y, name: lm.name, boss: lm.name === 'SIBERIA RIFT' });

      this.territories.push({
        id: terrId++,
        name: lm.name,
        x: pt.x,
        y: pt.y,
        r: 420,
        owner: lm.country,
        capturer: lm.country,
        progress: 1,
        reinforceT: rand(8, 16),
        kind: lm.country === 'ally' ? 'modern' : lm.country === 'ancient' ? 'ancient' : lm.country === 'wild' ? 'wild' : lm.country === 'alien' ? 'alien' : lm.country === 'cowboy' ? 'cowboy' : lm.country === 'magic' ? 'magic' : lm.country === 'demon' ? 'demon' : 'axis',
      });

      // Fortified props around each real-world capital
      this.lootSpots.push({ x: pt.x + rand(-220, 220), y: pt.y + rand(-180, 180) });
      this.lootSpots.push({ x: pt.x + rand(-220, 220), y: pt.y + rand(-180, 180) });
      this.addBarrel(pt.x - 110, pt.y + 90);
      this.addBarrel(pt.x + 110, pt.y + 90);
      this.addRect('crate', pt.x - 160, pt.y + 110, 48, 36, 36, '#7a5a3a', '#4d3722');
      this.addRect('barrier', pt.x + 130, pt.y - 90, 92, 22, 34, '#8b8b84', '#5b5b55');
    }

    // Build real-world countries & sector borders BEFORE placing trees
    this.buildCountries();

    // Grow realistic forests, jungles & boulders strictly on land (never in the ocean!)
    for (let y = 64; y < MAP_H - 64; y += 116) {
      for (let x = 64; x < MAP_W - 64; x += 116) {
        const tx = x + rand(-34, 34);
        const ty = y + rand(-34, 34);
        const c = clamp(Math.floor(tx / CELL), 0, COLS - 1);
        const r = clamp(Math.floor(ty / CELL), 0, ROWS - 1);
        const ct = this.terrain[r * COLS + c];
        if (ct !== T.GRASS && ct !== T.JUNGLE && ct !== T.DIRT) continue;
        const n = vnoise(tx / 420, ty / 420, 21);
        const density = ct === T.JUNGLE ? 0.62 : ct === T.GRASS ? 0.32 : 0.08;
        if (rng() > density || n < 0.38) continue;
        if (Math.hypot(tx - this.spawn.x, ty - this.spawn.y) < 340) continue;
        if (Math.hypot(tx - this.extract.x, ty - this.extract.y) < 380) continue;
        this.add({
          kind: 'tree',
          circle: true,
          x: tx,
          y: ty,
          w: 0,
          h: 0,
          r: 11,
          height: 60,
          c1: '#4a3522',
          c2: '#2e2014',
          variant: ct === T.JUNGLE ? 2 : Math.floor(rng() * 4),
          seed: Math.floor(rng() * 9999),
          solid: true,
          sortY: ty,
          canopy: ct === T.JUNGLE ? rand(64, 98) : rand(52, 84),
        });
      }
    }

    // Scattered rocks on mountains & deserts
    for (let i = 0; i < 420; i++) {
      const x = rand(120, MAP_W - 120);
      const y = rand(120, MAP_H - 120);
      const t = this.terrainAt(x, y);
      if (t !== T.MOUNTAIN && t !== T.DIRT && t !== T.SNOW) continue;
      if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 280) continue;
      const r = rand(16, 36);
      this.add({
        kind: 'rock',
        circle: true,
        x,
        y,
        w: 0,
        h: 0,
        r,
        height: r * 0.85,
        c1: t === T.SNOW ? '#dbeafe' : t === T.MOUNTAIN ? '#6f6c68' : '#b89460',
        c2: t === T.SNOW ? '#94a3b8' : '#4a4642',
        variant: 0,
        seed: Math.floor(rng() * 9999),
        solid: true,
        sortY: y,
        canopy: 0,
      });
    }

    this.makeTreeSprites();
    this.buildGround();
    this.buildMinimap();
    this.rebuildCountryVisuals();
  }

  geoCountryAt(wx: number, wy: number): CountryId {
    if (this.planet === 'earth') {
      const { lon, lat } = earthLonLatFromWorld(wx, wy, MAP_W, MAP_H);
      const s = sampleEarthLonLat(lon, lat);
      return earthCountryFor(lon, lat, s.continent);
    }
    const u = clamp(wx / MAP_W, 0, 1);
    const v = clamp(wy / MAP_H, 0, 1);

    // Macro river/ridge bend + micro jagged natural border wiggle (independent X/Y seeds!)
    const warpX =
      (vnoise(u * 10.5, v * 3.4, 71) - 0.5) * 0.088 +
      (vnoise(u * 23.0, v * 7.8, 193) - 0.5) * 0.036 +
      (vnoise(u * 48.0, v * 15.0, 311) - 0.5) * 0.014;
    const warpY =
      (vnoise(u * 9.8, v * 3.2, 229) - 0.5) * 0.34 +
      (vnoise(u * 22.0, v * 7.5, 409) - 0.5) * 0.14 +
      (vnoise(u * 46.0, v * 14.0, 577) - 0.5) * 0.055;

    const wu = u + warpX;
    const wv = v + warpY;

    let best: CountryId = 'ally';
    let bestD = Infinity;
    for (const a of NATION_ANCHORS) {
      const dx = (wu - a.x) * a.sx;
      const dy = (wv - a.y) * a.sy;
      const d = Math.hypot(dx, dy) * a.bias;
      if (d < bestD) {
        bestD = d;
        best = a.id;
      }
    }
    return best;
  }

  private initialCountryFor(col: number, row: number): CountryId {
    const wx = (col + 0.5) * SECTOR_W;
    const wy = (row + 0.5) * SECTOR_H;
    return this.geoCountryAt(wx, wy);
  }

  private smoothCountryBorders() {
    // 2-pass majority-neighbor cleanup removes stray 1-cell specks so every country is neat and cohesive
    const spawnCol = clamp(Math.floor(this.spawn.x / SECTOR_W), 0, SECTOR_COLS - 1);
    const spawnRow = clamp(Math.floor(this.spawn.y / SECTOR_H), 0, SECTOR_ROWS - 1);
    const extCol = clamp(Math.floor(this.extract.x / SECTOR_W), 0, SECTOR_COLS - 1);
    const extRow = clamp(Math.floor(this.extract.y / SECTOR_H), 0, SECTOR_ROWS - 1);

    for (let pass = 0; pass < 2; pass++) {
      const next = this.sectors.map((s) => s.owner);
      for (let row = 0; row < SECTOR_ROWS; row++) {
        for (let col = 0; col < SECTOR_COLS; col++) {
          if ((col === spawnCol && row === spawnRow) || (col === extCol && row === extRow)) continue;
          const idx = row * SECTOR_COLS + col;
          const cur = this.sectors[idx].owner;
          const votes = new Map<CountryId, number>();
          let sameCount = 0;
          for (const [dc, dr] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ] as const) {
            const nc = col + dc;
            const nr = row + dr;
            if (nc < 0 || nr < 0 || nc >= SECTOR_COLS || nr >= SECTOR_ROWS) continue;
            const nb = this.sectors[nr * SECTOR_COLS + nc].owner;
            votes.set(nb, (votes.get(nb) ?? 0) + 1);
            if (nb === cur) sameCount++;
          }
          if (sameCount <= 1) {
            let win: CountryId = cur;
            let winV = 0;
            for (const [k, v] of votes) {
              if (v > winV) {
                win = k;
                winV = v;
              }
            }
            next[idx] = win;
          }
        }
      }
      for (let i = 0; i < this.sectors.length; i++) {
        this.sectors[i].owner = next[i];
        this.sectors[i].originalOwner = next[i];
      }
    }
  }

  private buildCountries() {
    this.sectors = [];
    this.frontierEdges = [];
    this.countryMap = mkCanvas(2048, 256);
    let sid = 0;
    for (let row = 0; row < SECTOR_ROWS; row++) {
      for (let col = 0; col < SECTOR_COLS; col++) {
        const x = col * SECTOR_W;
        const y = row * SECTOR_H;
        const owner = this.initialCountryFor(col, row);
        // Deterministic forest density from the exact noise field that grows trees!
        const cx = x + SECTOR_W * 0.5;
        const cy = y + SECTOR_H * 0.5;
        let forestSum = 0;
        for (let sy = -1; sy <= 1; sy++) {
          for (let sx = -1; sx <= 1; sx++) {
            forestSum += vnoise((cx + sx * 420) / 420, (cy + sy * 420) / 420, 21);
          }
        }
        const avgNoise = forestSum / 9;
        // Ensure EVERY sovereign nation has lush interior forests (animals, zombies & stray demons roam them!)
        const isForest = avgNoise > 0.44 || (col * 3 + row * 5) % 3 === 0;
        const fHash = Math.floor(hash2(col, row, 313) * 10000);
        const name = isForest
          ? `${FOREST_PREFIXES[fHash % FOREST_PREFIXES.length]} ${FOREST_SUFFIXES[(fHash >> 4) % FOREST_SUFFIXES.length]}`
          : `${SECTOR_PREFIXES[fHash % SECTOR_PREFIXES.length]} ${SECTOR_SUFFIXES[(fHash >> 4) % SECTOR_SUFFIXES.length]}`;
        this.sectors.push({
          id: sid++,
          col,
          row,
          x,
          y,
          w: SECTOR_W,
          h: SECTOR_H,
          name,
          owner,
          originalOwner: owner,
          isForest,
          forestDensity: clamp((avgNoise - 0.25) / 0.55 + (isForest ? 0.25 : 0), 0.15, 1),
          capturer: null,
          progress: 0,
          skirmishT: 2 + hash2(col, row, 91) * 5,
          contestFlash: 0,
          strength: 1,
        });
      }
    }
    this.smoothCountryBorders();
    this.initSocietiesAndForts();
    this.countryDirty = true;
    // Place decorative border crossing flags along east-west highways where countries initially meet!
    for (let row = 0; row < SECTOR_ROWS; row++) {
      for (let col = 0; col < SECTOR_COLS - 1; col++) {
        const a = this.sectors[row * SECTOR_COLS + col];
        const b = this.sectors[row * SECTOR_COLS + col + 1];
        if (a.owner === b.owner) continue;
        const bx = b.x;
        const by0 = a.y;
        const by1 = a.y + a.h;
        for (const rr of ROAD_ROWS) {
          const ry = rr * CELL;
          if (ry >= by0 && ry <= by1) {
            this.addFlag(bx - 52, ry - 48, a.owner === 'ally' ? 1 : a.owner === 'ancient' ? 2 : a.owner === 'alien' ? 3 : 0);
            this.addFlag(bx + 52, ry + 158, b.owner === 'ally' ? 1 : b.owner === 'ancient' ? 2 : b.owner === 'alien' ? 3 : 0);
          }
        }
      }
    }
  }

  sectorAt(wx: number, wy: number): Sector | null {
    const col = Math.floor(wx / SECTOR_W);
    const row = Math.floor(wy / SECTOR_H);
    if (col < 0 || row < 0 || col >= SECTOR_COLS || row >= SECTOR_ROWS) return null;
    return this.sectors[row * SECTOR_COLS + col] ?? null;
  }

  private initSocietiesAndForts() {
    this.nations = {};
    this.allForts = [];
    this.nextFortId = 1;
    const baseStats: Record<CountryId, { pop: number; econ: number; popularity: number }> = {
      ally: { pop: 58500, econ: 72, popularity: 66 },
      axis: { pop: 74200, econ: 76, popularity: 68 },
      ancient: { pop: 66400, econ: 64, popularity: 62 },
      cowboy: { pop: 44800, econ: 58, popularity: 54 },
      magic: { pop: 52600, econ: 70, popularity: 65 },
      alien: { pop: 49200, econ: 82, popularity: 60 },
      demon: { pop: 82500, econ: 68, popularity: 70 },
      wild: { pop: 0, econ: 0, popularity: 0 },
      zombie: { pop: 0, econ: 0, popularity: 0 },
    };

    for (const anchor of NATION_ANCHORS) {
      const cid = anchor.id;
      const st = baseStats[cid];
      const names = FORT_NAMES[cid];
      const capX = clamp(anchor.x * MAP_W, 800, MAP_W - 800);
      const capY = clamp(anchor.y * MAP_H, 800, MAP_H - 800);
      const forts: NationFort[] = [];

      // Capital stronghold (primary birth & command center!)
      const capFort: NationFort = {
        id: this.nextFortId++,
        owner: cid,
        x: cid === 'ally' ? this.spawn.x + 260 : capX,
        y: cid === 'ally' ? this.spawn.y - 180 : capY,
        name: names[0],
        tier: 2,
        birthT: rand(4, 11),
        birthPulse: 0,
        isCapital: true,
      };
      forts.push(capFort);
      this.allForts.push(capFort);

      // 2 initial frontier garrison forts positioned inside each nation toward its borders
      const offsets: readonly [number, number][] = [
        [2400, -1400],
        [-2200, 1500],
      ];
      for (let i = 0; i < offsets.length; i++) {
        const fx = clamp(capX + offsets[i][0], 600, MAP_W - 600);
        const fy = clamp(capY + offsets[i][1], 600, MAP_H - 600);
        if (this.geoCountryAt(fx, fy) !== cid) continue;
        const fort: NationFort = {
          id: this.nextFortId++,
          owner: cid,
          x: fx,
          y: fy,
          name: names[(i + 1) % names.length],
          tier: 1,
          birthT: rand(6, 15),
          birthPulse: 0,
        };
        forts.push(fort);
        this.allForts.push(fort);
      }

      this.nations[cid] = {
        id: cid,
        population: st.pop,
        economy: st.econ,
        popularity: st.popularity,
        warExhaustion: 8,
        status: 'border_clash',
        warTarget: null,
        warTimer: rand(12, 28),
        buildT: rand(18, 34),
        forts,
      };
    }
  }

  addNationFort(cid: CountryId, x: number, y: number): NationFort | null {
    const nation = this.nations[cid];
    if (!nation || nation.forts.length >= 7) return null;
    const names = FORT_NAMES[cid];
    const fort: NationFort = {
      id: this.nextFortId++,
      owner: cid,
      x: clamp(x, 500, MAP_W - 500),
      y: clamp(y, 500, MAP_H - 500),
      name: names[nation.forts.length % names.length] ?? `${COUNTRIES[cid].short} Fort ${nation.forts.length + 1}`,
      tier: 1,
      birthT: rand(6, 13),
      birthPulse: 1,
    };
    nation.forts.push(fort);
    this.allForts.push(fort);
    return fort;
  }

  countryAt(wx: number, wy: number): CountryId {
    return this.geoCountryAt(wx, wy);
  }

  getSector(col: number, row: number): Sector | null {
    if (col < 0 || row < 0 || col >= SECTOR_COLS || row >= SECTOR_ROWS) return null;
    return this.sectors[row * SECTOR_COLS + col] ?? null;
  }

  rebuildCountryVisuals() {
    this.countryDirty = false;
    const edges: FrontierEdge[] = [];
    const counts: Record<CountryId, number> = {
      ally: 0, axis: 0, ancient: 0, cowboy: 0, magic: 0, wild: 0, alien: 0, demon: 0, zombie: 0,
    };
    const cents: Partial<Record<CountryId, { x: number; y: number; count: number; forestCount: number }>> = {};

    for (let row = 0; row < SECTOR_ROWS; row++) {
      for (let col = 0; col < SECTOR_COLS; col++) {
        const s = this.sectors[row * SECTOR_COLS + col];
        counts[s.owner]++;
        let ct = cents[s.owner];
        if (!ct) {
          ct = { x: 0, y: 0, count: 0, forestCount: 0 };
          cents[s.owner] = ct;
        }
        ct.x += s.x + s.w * 0.5;
        ct.y += s.y + s.h * 0.5;
        ct.count++;
        if (s.isForest) ct.forestCount++;

        // Right neighbor edge
        if (col + 1 < SECTOR_COLS) {
          const r = this.sectors[row * SECTOR_COLS + col + 1];
          if (r.owner !== s.owner) {
            edges.push({
              ax: s.x + s.w,
              ay: s.y,
              bx: s.x + s.w,
              by: s.y + s.h,
              c1: s.owner,
              c2: r.owner,
              contested: s.progress > 0.05 || r.progress > 0.05 || s.contestFlash > 0 || r.contestFlash > 0,
              isForest: s.isForest || r.isForest,
              s1: s.id,
              s2: r.id,
            });
          }
        }
        // Bottom neighbor edge
        if (row + 1 < SECTOR_ROWS) {
          const b = this.sectors[(row + 1) * SECTOR_COLS + col];
          if (b.owner !== s.owner) {
            edges.push({
              ax: s.x,
              ay: s.y + s.h,
              bx: s.x + s.w,
              by: s.y + s.h,
              c1: s.owner,
              c2: b.owner,
              contested: s.progress > 0.05 || b.progress > 0.05 || s.contestFlash > 0 || b.contestFlash > 0,
              isForest: s.isForest || b.isForest,
              s1: s.id,
              s2: b.id,
            });
          }
        }
      }
    }
    for (const id of COUNTRY_ORDER) {
      const ct = cents[id];
      if (ct && ct.count > 0) {
        ct.x /= ct.count;
        ct.y /= ct.count;
      }
    }
    this.frontierEdges = edges;
    this.countryCounts = counts;
    this.countryCentroids = cents;

    // Bake TRUE PIXEL-LEVEL EUROPE-STYLE ORGANIC BORDERS (zero blocky grid stair-steps!)
    const cm = this.countryMap;
    const ctx = cm.getContext('2d')!;
    const cw = cm.width;
    const ch = cm.height;
    const gw = this.borderGridW;
    const gh = this.borderGridH;
    if (!this.borderOwners || this.borderOwners.length !== gw * gh) {
      this.borderOwners = new Uint8Array(gw * gh);
    }
    const owners = this.borderOwners;
    const idToIdx: Record<CountryId, number> = {
      ally: 0, axis: 1, ancient: 2, cowboy: 3, magic: 4, alien: 5, demon: 6, wild: 7, zombie: 8,
    };
    const idxToId: CountryId[] = ['ally', 'axis', 'ancient', 'cowboy', 'magic', 'alien', 'demon', 'wild', 'zombie'];
    const rgbCache: [number, number, number][] = idxToId.map((id) => {
      const h = COUNTRIES[id].color.slice(1);
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    });

    // 1. Sample continuous domain-warped European-style borders per pixel (+ dynamic war annexations!)
    for (let gy = 0; gy < gh; gy++) {
      const wy = ((gy + 0.5) / gh) * MAP_H;
      for (let gx = 0; gx < gw; gx++) {
        const wx = ((gx + 0.5) / gw) * MAP_W;
        const sec = this.sectorAt(wx, wy);
        let owner = this.geoCountryAt(wx, wy);
        // Only override base organic Europe curve where a province actually changed hands in war
        if (sec && sec.owner !== sec.originalOwner && SOVEREIGN_COUNTRIES.includes(sec.owner)) {
          owner = sec.owner;
        }
        owners[gy * gw + gx] = idToIdx[owner];
      }
    }

    // 2. Render smooth political fills + inner-border coastal shading + soft forest relief onto offscreen canvas
    const off = mkCanvas(gw, gh);
    const octx = off.getContext('2d')!;
    const img = octx.createImageData(gw, gh);
    const data = img.data;

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const i = gy * gw + gx;
        const oi = owners[i];
        const [r, g, b] = rgbCache[oi];

        // Check distance-1 and distance-2 border proximity for crisp HOI4/EU4 inner-border glow
        let edge1 = false;
        let edge2 = false;
        if (gx > 0 && owners[i - 1] !== oi) edge1 = true;
        else if (gx + 1 < gw && owners[i + 1] !== oi) edge1 = true;
        else if (gy > 0 && owners[i - gw] !== oi) edge1 = true;
        else if (gy + 1 < gh && owners[i + gw] !== oi) edge1 = true;
        else {
          if (gx > 1 && owners[i - 2] !== oi) edge2 = true;
          else if (gx + 2 < gw && owners[i + 2] !== oi) edge2 = true;
          else if (gy > 1 && owners[i - gw * 2] !== oi) edge2 = true;
          else if (gy + 2 < gh && owners[i + gw * 2] !== oi) edge2 = true;
        }

        // Subtle forest relief shading across EVERY country so forests feel organic on the atlas
        const forestN = vnoise((gx / gw) * 44, (gy / gh) * 7.5, 21);
        const shade = forestN > 0.56 ? 0.72 : 1.0;

        const p = i * 4;
        if (edge1) {
          // Crisp bright international border line with slight dark contrast
          data[p] = 248;
          data[p + 1] = 250;
          data[p + 2] = 252;
          data[p + 3] = 232;
        } else if (edge2) {
          // Rich HOI4/EU4 inner national border tint band
          data[p] = Math.round(r * 0.92);
          data[p + 1] = Math.round(g * 0.92);
          data[p + 2] = Math.round(b * 0.92);
          data[p + 3] = 178;
        } else {
          data[p] = Math.round(r * shade);
          data[p + 1] = Math.round(g * shade);
          data[p + 2] = Math.round(b * shade);
          data[p + 3] = forestN > 0.56 ? 112 : 76;
        }
      }
    }
    octx.putImageData(img, 0, 0);

    // 3. Upscale smoothly onto 2048x256 countryMap + soft drop halo + outer continent frame
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, cw, ch);

    // Subtle dark outer ink border around the continent
    ctx.strokeStyle = 'rgba(248,250,252,0.48)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, cw - 3, ch - 3);
    this.countryVersion++;
  }

  private addLamp(x: number, y: number) {
    this.add({
      kind: 'lamp',
      circle: true,
      x,
      y,
      w: 0,
      h: 0,
      r: 5,
      height: 70,
      c1: '#3d3f43',
      c2: '#222',
      variant: 0,
      seed: 1,
      solid: true,
      sortY: y,
      canopy: 0,
    });
    if (Math.random() < 0.65) this.addLight(x, y - 44, 230, '255,222,150', 0.06, 'lamp');
  }

  private treeOk(x: number, y: number) {
    const c = Math.floor(x / CELL);
    const r = Math.floor(y / CELL);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cc = clamp(c + dx, 0, COLS - 1);
        const rr = clamp(r + dy, 0, ROWS - 1);
        const t = this.terrain[rr * COLS + cc];
        if (t !== T.GRASS && t !== T.DIRT) return false;
      }
    if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 300) return false;
    if (Math.hypot(x - this.extract.x, y - this.extract.y) < 420) return false;
    const l = this.queryRect(x - 34, y - 34, x + 34, y + 34, []);
    for (const o of l) {
      const ox = o.circle ? o.x : o.x + o.w / 2;
      const oy = o.circle ? o.y : o.y + o.h / 2;
      const rad = o.circle ? o.r : Math.max(o.w, o.h) / 2;
      if (Math.hypot(ox - x, oy - y) < rad + 30) return false;
    }
    return true;
  }

  // ------------------------------------------------------------ visuals
  private makeTreeSprites() {
    const rng = mulberry32(555);
    const palettes = [
      ['#1c3a1c', '#2c5a28', '#4a8a3c', '#7fb35a'],
      ['#183418', '#285022', '#427c34', '#6ea04c'],
      ['#142e22', '#1f4a36', '#2f6a4c', '#4f8f6a'],
      ['#3a3a16', '#59581f', '#7d7a2c', '#a39c46'],
    ];
    for (let v = 0; v < 4; v++) {
      const S = 220;
      const c = mkCanvas(S, S);
      const ctx = c.getContext('2d')!;
      const pal = palettes[v];
      const blob = (x: number, y: number, r: number, col: string) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      };
      const pts: [number, number, number][] = [];
      for (let i = 0; i < 14; i++) {
        const a = rng() * TAU;
        const d = Math.sqrt(rng()) * 52;
        pts.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 24 + rng() * 20]);
      }
      pts.push([S / 2, S / 2, 50]);
      for (const [x, y, r] of pts) blob(x + 3, y + 4, r + 2, pal[0]);
      for (const [x, y, r] of pts) blob(x, y, r, pal[1]);
      for (const [x, y, r] of pts) blob(x - 5, y - 6, r * 0.72, pal[2]);
      for (const [x, y, r] of pts) {
        if (rng() < 0.7) blob(x - 10, y - 12, r * 0.34, pal[3]);
      }
      // leaf speckle
      for (let i = 0; i < 160; i++) {
        const a = rng() * TAU;
        const d = Math.sqrt(rng()) * 78;
        ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(200,255,160,0.10)';
        ctx.fillRect(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 3, 3);
      }
      this.treeSprites.push(c);
    }
  }

  private makeTextures() {
    // Use real downloaded CC0 ambientCG seamless textures when loaded, blended with subtle detail!
    const fromPhoto = (key: 'grass' | 'road' | 'conc' | 'dirt' | 'wood', fallback: () => Tex, darken = 0): Tex => {
      const img = PHOTO_TEX[key];
      if (!img) return fallback();
      const c = mkCanvas(256, 256);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 256, 256);
      if (darken > 0) {
        ctx.fillStyle = `rgba(0,0,0,${darken})`;
        ctx.fillRect(0, 0, 256, 256);
      }
      return { canvas: c };
    };
    const grass = fromPhoto('grass', () => {
      const t = noiseTex(256, [74, 118, 52], 32, 18, 16, 1);
      return t;
    }, 0);
    const rng = mulberry32(77);
    const dirt = fromPhoto('dirt', () => noiseTex(256, [128, 100, 68], 28, 18, 18, 2), 0);
    const road = fromPhoto('road', () => noiseTex(256, [70, 72, 78], 10, 9, 15, 3), 0);
    const side = fromPhoto('conc', () => noiseTex(256, [144, 142, 134], 12, 9, 10, 4), 0);
    const sg = side.canvas.getContext('2d')!;
    sg.strokeStyle = 'rgba(0,0,0,0.28)';
    sg.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 32) {
      sg.beginPath();
      sg.moveTo(i, 0);
      sg.lineTo(i, 256);
      sg.moveTo(0, i);
      sg.lineTo(256, i);
      sg.stroke();
    }
    const conc = fromPhoto('conc', () => noiseTex(256, [128, 128, 122], 14, 12, 12, 5), 0);
    const cg = conc.canvas.getContext('2d')!;
    cg.strokeStyle = 'rgba(0,0,0,0.3)';
    cg.lineWidth = 2;
    for (let i = 0; i <= 256; i += 128) {
      cg.beginPath();
      cg.moveTo(i, 0);
      cg.lineTo(i, 256);
      cg.moveTo(0, i);
      cg.lineTo(256, i);
      cg.stroke();
    }
    const wood = fromPhoto('wood', () => noiseTex(256, [132, 96, 60], 14, 10, 10, 6), 0);
    const wg = wood.canvas.getContext('2d')!;
    for (let row = 0; row < 16; row++) {
      const y = row * 16;
      wg.fillStyle = 'rgba(0,0,0,0.22)';
      wg.fillRect(0, y, 256, 1);
      const jx = Math.floor(rng() * 256);
      wg.fillRect(jx, y, 1.5, 16);
    }
    const tile = noiseTex(256, [168, 170, 166], 10, 8, 8, 8);
    const tg = tile.canvas.getContext('2d')!;
    for (let ty = 0; ty < 8; ty++)
      for (let tx = 0; tx < 8; tx++) {
        tg.fillStyle = (tx + ty) % 2 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.05)';
        tg.fillRect(tx * 32, ty * 32, 32, 32);
      }
    tg.strokeStyle = 'rgba(40,40,40,0.4)';
    tg.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 32) {
      tg.beginPath();
      tg.moveTo(i, 0);
      tg.lineTo(i, 256);
      tg.moveTo(0, i);
      tg.lineTo(256, i);
      tg.stroke();
    }
    return { grass, dirt, road, side, conc, wood, tile };
  }

  private buildGround() {
    this.groundTex = this.makeTextures();
    const isDirt = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 0;
      const t = this.terrain[r * COLS + c];
      return t === T.DIRT || t === T.PATH ? 1 : 0;
    };
    const LW = COLS + 1;
    const lat = new Float32Array(LW * (ROWS + 1));
    for (let r = 0; r <= ROWS; r++)
      for (let c = 0; c <= COLS; c++) {
        lat[r * LW + c] = (isDirt(c - 1, r - 1) + isDirt(c, r - 1) + isDirt(c - 1, r) + isDirt(c, r)) / 4;
      }
    this.groundLat = lat;
    this.groundLW = LW;
    // Lazy chunk initialization for instant <150ms startup even on 12288x8192 (384 chunks!)
    this.chunks = new Array<HTMLCanvasElement | null>(CH_X * CH_Y).fill(null);
  }

  ensureChunk(cx: number, cy: number): HTMLCanvasElement {
    const idx = cy * CH_X + cx;
    const cached = this.chunks[idx];
    if (cached) return cached;
    const tex = this.groundTex;
    const lat = this.groundLat;
    const LW = this.groundLW;
    const sample = (wx: number, wy: number) => {
      const fx = wx / CELL;
      const fy = wy / CELL;
      const ix = clamp(Math.floor(fx), 0, COLS - 1);
      const iy = clamp(Math.floor(fy), 0, ROWS - 1);
      const tx = fx - ix;
      const ty = fy - iy;
      const a = lat[iy * LW + ix];
      const b = lat[iy * LW + ix + 1];
      const c = lat[(iy + 1) * LW + ix];
      const d = lat[(iy + 1) * LW + ix + 1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    };
    const cellTex: Record<number, Tex> = {
      [T.ROAD]: tex.road,
      [T.SIDEWALK]: tex.side,
      [T.WOOD]: tex.wood,
      [T.TILE]: tex.tile,
      [T.CONCRETE]: tex.conc,
    };

    const cv = mkCanvas(CHUNK, CHUNK);
    const ctx = cv.getContext('2d')!;
    const ox = cx * CHUNK;
    const oy = cy * CHUNK;
    for (let y = 0; y < CHUNK; y += 256)
      for (let x = 0; x < CHUNK; x += 256) ctx.drawImage(tex.grass.canvas, x, y);

    const MS = 128;
    const mask = mkCanvas(MS, MS);
    const mctx = mask.getContext('2d')!;
    const mimg = mctx.createImageData(MS, MS);
    let any = false;
    for (let my = 0; my < MS; my++)
      for (let mx = 0; mx < MS; mx++) {
        const wx = ox + mx * 4 + 2;
        const wy = oy + my * 4 + 2;
        let v = sample(wx, wy);
        if (v > 0.001) {
          v += (vnoise(wx / 70, wy / 70, 3) - 0.5) * 0.6 + (vnoise(wx / 18, wy / 18, 9) - 0.5) * 0.28;
          const a = smoothstep(0.36, 0.56, v);
          if (a > 0) any = true;
          const i = (my * MS + mx) * 4;
          mimg.data[i] = mimg.data[i + 1] = mimg.data[i + 2] = 255;
          mimg.data[i + 3] = a * 255;
        }
      }
    if (any) {
      mctx.putImageData(mimg, 0, 0);
      const tmp = mkCanvas(CHUNK, CHUNK);
      const tctx = tmp.getContext('2d')!;
      for (let y = 0; y < CHUNK; y += 256) for (let x = 0; x < CHUNK; x += 256) tctx.drawImage(tex.dirt.canvas, x, y);
      tctx.globalCompositeOperation = 'destination-in';
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(mask, 0, 0, CHUNK, CHUNK);
      ctx.drawImage(tmp, 0, 0);
    }

    const c0 = cx * 8;
    const r0 = cy * 8;
    for (let r = r0; r < Math.min(r0 + 8, ROWS); r++)
      for (let c = c0; c < Math.min(c0 + 8, COLS); c++) {
        const t = this.terrain[r * COLS + c];
        if (t >= T.WATER) {
          const px = c * CELL - ox;
          const py = r * CELL - oy;
          if (t === T.WATER) {
            ctx.fillStyle = '#0e3e72';
            ctx.fillRect(px, py, CELL + 0.5, CELL + 0.5);
            // Subtle rolling wave shimmer
            const wave = Math.sin(c * 0.9 + r * 0.7) * 0.5 + 0.5;
            ctx.fillStyle = `rgba(56, 162, 224, ${(0.08 + wave * 0.1).toFixed(2)})`;
            ctx.fillRect(px + 6, py + 18 + wave * 10, CELL - 12, 3);
            ctx.fillRect(px + 14, py + 44 - wave * 8, CELL - 24, 2);
          } else if (t === T.SAND) {
            ctx.fillStyle = '#d4bc84';
            ctx.fillRect(px, py, CELL + 0.5, CELL + 0.5);
            ctx.fillStyle = 'rgba(255,244,205,0.22)';
            ctx.fillRect(px + (c % 2) * 14, py + (r % 2) * 16, 22, 12);
          } else if (t === T.SNOW) {
            ctx.fillStyle = '#d9e8f5';
            ctx.fillRect(px, py, CELL + 0.5, CELL + 0.5);
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fillRect(px + 4, py + 6, CELL - 12, 18);
          } else if (t === T.MOUNTAIN) {
            ctx.fillStyle = '#756f66';
            ctx.fillRect(px, py, CELL + 0.5, CELL + 0.5);
            ctx.fillStyle = 'rgba(42,38,34,0.3)';
            ctx.fillRect(px, py + CELL - 14, CELL, 14);
          } else if (t === T.JUNGLE) {
            ctx.fillStyle = '#1f5e27';
            ctx.fillRect(px, py, CELL + 0.5, CELL + 0.5);
            ctx.fillStyle = 'rgba(56,142,60,0.28)';
            ctx.fillRect(px + 8, py + 10, 28, 28);
          }
          continue;
        }
        const tx = cellTex[t];
        if (!tx) continue;
        ctx.drawImage(tx.canvas, (c * CELL) % 256, (r * CELL) % 256, CELL, CELL, c * CELL - ox, r * CELL - oy, CELL, CELL);
        if (t === T.ROAD || t === T.SIDEWALK) {
          ctx.fillStyle = t === T.ROAD ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.22)';
          const px = c * CELL - ox;
          const py = r * CELL - oy;
          const nb = (dc: number, dr: number) => {
            const cc = c + dc;
            const rr = r + dr;
            if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS) return t;
            return this.terrain[rr * COLS + cc];
          };
          if (nb(0, -1) !== t) ctx.fillRect(px, py, CELL, 3);
          if (nb(0, 1) !== t) ctx.fillRect(px, py + CELL - 3, CELL, 3);
          if (nb(-1, 0) !== t) ctx.fillRect(px, py, 3, CELL);
          if (nb(1, 0) !== t) ctx.fillRect(px + CELL - 3, py, 3, CELL);
        }
      }

    ctx.save();
    ctx.translate(-ox, -oy);
    this.paintMarkings(ctx, ox, oy);
    const r2 = mulberry32(cx * 977 + cy * 131 + 5);
    for (let i = 0; i < 260; i++) {
      const x = ox + r2() * CHUNK;
      const y = oy + r2() * CHUNK;
      const t = this.terrainAt(x, y);
      if (t === T.GRASS) {
        const k = r2();
        if (k < 0.55) {
          ctx.strokeStyle = 'rgba(25,55,18,0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (r2() - 0.5) * 4, y - 6);
          ctx.stroke();
        } else if (k < 0.62) {
          ctx.fillStyle = pick(['#e8e4c8', '#e0c04a', '#c26a8a', '#d8d8f0']);
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, TAU);
          ctx.fill();
        }
      } else if (t === T.ROAD || t === T.SIDEWALK || t === T.CONCRETE) {
        if (r2() < 0.25) {
          ctx.fillStyle = 'rgba(10,10,10,0.16)';
          ctx.beginPath();
          ctx.ellipse(x, y, 6 + r2() * 12, 4 + r2() * 8, r2() * 3, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    this.chunks[idx] = cv;
    return cv;
  }

  private paintMarkings(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
    const inChunk = (x0: number, y0: number, x1: number, y1: number) => x1 > ox && x0 < ox + CHUNK && y1 > oy && y0 < oy + CHUNK;
    const hRoadCenters = ROAD_ROWS.map((r) => (r + 1) * CELL);
    const vRoadCenters = ROAD_COLS.map((c) => (c + 1) * CELL);
    // dashed centre lines (clipped to chunk bounds for instant chunk gen on 102,400px continent!)
    ctx.fillStyle = 'rgba(226,190,58,0.88)';
    for (const ry of hRoadCenters) {
      if (ry + 4 < oy || ry - 4 > oy + CHUNK) continue;
      const sx0 = Math.floor(Math.max(0, ox - 60) / 90) * 90;
      const sx1 = Math.min(MAP_W, ox + CHUNK + 60);
      for (let x = sx0; x < sx1; x += 90) {
        if (vRoadCenters.some((vx) => Math.abs(x - vx) < 180)) continue;
        if (inChunk(x, ry - 3, x + 48, ry + 3)) ctx.fillRect(x, ry - 3, 48, 5);
      }
    }
    for (const vx of vRoadCenters) {
      if (vx + 4 < ox || vx - 4 > ox + CHUNK) continue;
      const sy0 = Math.floor(Math.max(0, oy - 60) / 90) * 90;
      const sy1 = Math.min(MAP_H, oy + CHUNK + 60);
      for (let y = sy0; y < sy1; y += 90) {
        if (hRoadCenters.some((ry) => Math.abs(y - ry) < 160)) continue;
        if (inChunk(vx - 3, y, vx + 3, y + 48)) ctx.fillRect(vx - 3, y, 5, 48);
      }
    }
    // crosswalks at nearby intersections
    ctx.fillStyle = 'rgba(232,232,224,0.75)';
    for (const vx of vRoadCenters) {
      if (vx + 100 < ox || vx - 100 > ox + CHUNK) continue;
      for (const ry of hRoadCenters) {
        if (ry + 140 < oy || ry - 140 > oy + CHUNK) continue;
        for (let i = 0; i < 9; i++) {
          const sx = vx - 60 + i * 14;
          if (inChunk(sx, ry - 124, sx + 10, ry - 66)) ctx.fillRect(sx + 2, ry - 120, 9, 52);
          if (inChunk(sx, ry + 66, sx + 10, ry + 124)) ctx.fillRect(sx + 2, ry + 70, 9, 52);
        }
      }
    }
    // edge lines
    ctx.fillStyle = 'rgba(230,230,220,0.4)';
    for (const ry of hRoadCenters) {
      if (ry + 62 < oy || ry - 62 > oy + CHUNK) continue;
      const sx0 = Math.floor(Math.max(0, ox - 50) / 60) * 60;
      const sx1 = Math.min(MAP_W, ox + CHUNK + 50);
      for (let x = sx0; x < sx1; x += 60) {
        if (vRoadCenters.some((vx) => Math.abs(x - vx) < 140)) continue;
        if (inChunk(x, ry - 58, x + 40, ry - 55)) ctx.fillRect(x, ry - 58, 40, 3);
        if (inChunk(x, ry + 55, x + 40, ry + 58)) ctx.fillRect(x, ry + 55, 40, 3);
      }
    }
    // helipad centered on extraction pad (far NE corner 102,400x12,800)
    const e = this.extract;
    const padX0 = EXT_C0 * CELL;
    const padY0 = EXT_R0 * CELL;
    const padX1 = EXT_C1 * CELL;
    const padY1 = EXT_R1 * CELL;
    if (inChunk(padX0, padY0, padX1, padY1)) {
      ctx.strokeStyle = 'rgba(230,200,40,0.9)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 120, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 134, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,235,0.9)';
      ctx.lineWidth = 16;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(e.x - 40, e.y - 56);
      ctx.lineTo(e.x - 40, e.y + 56);
      ctx.moveTo(e.x + 40, e.y - 56);
      ctx.lineTo(e.x + 40, e.y + 56);
      ctx.moveTo(e.x - 40, e.y);
      ctx.lineTo(e.x + 40, e.y);
      ctx.stroke();
      // hazard border
      ctx.lineWidth = 10;
      for (let i = 0; i < 64; i++) {
        ctx.strokeStyle = i % 2 ? 'rgba(220,180,30,0.85)' : 'rgba(30,30,30,0.85)';
        const sx = padX0 + i * 8;
        ctx.beginPath();
        ctx.moveTo(sx, padY0 + 8);
        ctx.lineTo(sx + 8, padY0 + 8);
        ctx.moveTo(sx, padY1 - 8);
        ctx.lineTo(sx + 8, padY1 - 8);
        ctx.stroke();
      }
    }
  }

  private buildMinimap() {
    const S = 80;
    const c = mkCanvas(MAP_W / S, MAP_H / S);
    const ctx = c.getContext('2d')!;
    if (this.planet === 'earth') {
      const mw = c.width;
      const mh = c.height;
      const img = ctx.createImageData(mw, mh);
      const d = img.data;
      for (let py = 0; py < mh; py++) {
        const lat = (0.5 - (py + 0.5) / mh) * 2 * 67.6;
        for (let px = 0; px < mw; px++) {
          const lon = ((px + 0.5) / mw - 0.5) * 360;
          const s = sampleEarthLonLat(lon, lat);
          const idx = (py * mw + px) * 4;
          d[idx] = s.r;
          d[idx + 1] = s.g;
          d[idx + 2] = s.b;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      // Overlay real causeway bridges cleanly
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
      ctx.lineWidth = 2;
      for (const cw of EARTH_CAUSEWAYS) {
        if (Math.abs(cw.a[0] - cw.b[0]) > 180) continue;
        const p0 = earthWorldFromLonLat(cw.a[0], cw.a[1], MAP_W, MAP_H);
        const p1 = earthWorldFromLonLat(cw.b[0], cw.b[1], MAP_W, MAP_H);
        ctx.beginPath();
        ctx.moveTo(p0.x / S, p0.y / S);
        ctx.lineTo(p1.x / S, p1.y / S);
        ctx.stroke();
      }
      this.minimap = c;
      return;
    }
    const col: Record<number, string> = {
      [T.GRASS]: '#3e6632',
      [T.DIRT]: '#785e42',
      [T.PATH]: '#867052',
      [T.ROAD]: '#4d5058',
      [T.SIDEWALK]: '#88867e',
      [T.WOOD]: '#7e5a38',
      [T.TILE]: '#a2a4a0',
      [T.CONCRETE]: '#7c7c76',
      [T.WATER]: '#0e3e72',
      [T.SAND]: '#d4bc84',
      [T.SNOW]: '#d9e8f5',
      [T.MOUNTAIN]: '#756f66',
      [T.JUNGLE]: '#1f5e27',
    };
    for (let r = 0; r < ROWS; r++)
      for (let cc = 0; cc < COLS; cc++) {
        ctx.fillStyle = col[this.terrain[r * COLS + cc]];
        ctx.fillRect((cc * CELL) / S, (r * CELL) / S, CELL / S + 0.3, CELL / S + 0.3);
      }
    for (const o of this.obstacles) {
      if (o.kind === 'tree') {
        ctx.fillStyle = 'rgba(24,62,24,0.78)';
        ctx.fillRect(o.x / S - 1, o.y / S - 1, 2, 2);
      } else if (o.kind === 'wall') {
        ctx.fillStyle = '#1d1f24';
        ctx.fillRect(o.x / S, o.y / S, Math.max(1, o.w / S), Math.max(1, o.h / S));
      } else if (o.kind === 'car') {
        ctx.fillStyle = '#262626';
        ctx.fillRect(o.x / S, o.y / S, Math.max(1, o.w / S), Math.max(1, o.h / S));
      }
    }
    this.minimap = c;
  }

  // ------------------------------------------------------------ drawing
  drawShadow(ctx: CanvasRenderingContext2D, o: Obstacle) {
    if (o.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(o.x + 12, o.y + 6, o.canopy * 0.75, o.canopy * 0.5, 0, 0, TAU);
      ctx.fill();
      return;
    }
    if (o.kind === 'lamp') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(o.x, o.y, 30, 4);
      return;
    }
    if (o.kind === 'fire') return;
    const sx = o.height * 0.45;
    const sy = o.height * 0.3;
    ctx.fillStyle = o.kind === 'fence' ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.28)';
    if (o.circle) {
      ctx.beginPath();
      ctx.ellipse(o.x + sx * 0.7, o.y + sy * 0.9, o.r * 1.05, o.r * 0.8, 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillRect(o.x + sx, o.y + sy, o.w, o.h);
    }
  }

  drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, time: number, fadeRoof = 1) {
    const hh = o.height * PROJ;
    switch (o.kind) {
      case 'wall': {
        if (fadeRoof < 1) ctx.globalAlpha = fadeRoof;
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        const fy = o.y + o.h - hh;
        ctx.strokeStyle = 'rgba(0,0,0,0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (o.variant === 0) {
          for (let yy = fy + 4.5; yy < o.y + o.h - 1; yy += 4.5) {
            ctx.moveTo(o.x, yy);
            ctx.lineTo(o.x + o.w, yy);
          }
          let row = 0;
          for (let yy = fy; yy < o.y + o.h - 4; yy += 4.5, row++)
            for (let xx = o.x + (row % 2) * 7; xx < o.x + o.w; xx += 14) {
              ctx.moveTo(xx, yy);
              ctx.lineTo(xx, yy + 4.5);
            }
        } else if (o.variant === 2) {
          for (let xx = o.x + 9; xx < o.x + o.w; xx += 9) {
            ctx.moveTo(xx, fy);
            ctx.lineTo(xx, o.y + o.h);
          }
        } else if (o.variant === 3) {
          for (let xx = o.x + 7; xx < o.x + o.w; xx += 7) {
            ctx.moveTo(xx, fy);
            ctx.lineTo(xx, o.y + o.h);
          }
        } else {
          ctx.moveTo(o.x, fy + hh * 0.5);
          ctx.lineTo(o.x + o.w, fy + hh * 0.5);
        }
        ctx.stroke();
        this.drawSplats(ctx, o, fy, hh);
        ctx.globalAlpha = 1;
        break;
      }
      case 'crate': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(o.x + 3, o.y - hh + 3, o.w - 6, o.h - 6);
        ctx.beginPath();
        ctx.moveTo(o.x + 3, o.y - hh + 3);
        ctx.lineTo(o.x + o.w - 3, o.y - hh + o.h - 3);
        ctx.moveTo(o.x + o.w - 3, o.y - hh + 3);
        ctx.lineTo(o.x + 3, o.y - hh + o.h - 3);
        ctx.stroke();
        this.drawSplats(ctx, o, o.y + o.h - hh, hh);
        break;
      }
      case 'shelf': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        const rng = mulberry32(o.seed);
        const horiz = o.w >= o.h;
        const n = Math.floor((horiz ? o.w : o.h) / 9);
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = ['#b44', '#4a7', '#48b', '#cb4', '#a6a', '#ddd'][Math.floor(rng() * 6)];
          ctx.globalAlpha = 0.75;
          if (horiz) ctx.fillRect(o.x + 3 + i * 9, o.y - hh + 4 + rng() * 3, 6, o.h - 9);
          else ctx.fillRect(o.x + 4 + rng() * 3, o.y - hh + 3 + i * 9, o.w - 9, 6);
        }
        ctx.globalAlpha = 1;
        this.drawSplats(ctx, o, o.y + o.h - hh, hh);
        break;
      }
      case 'table':
      case 'counter':
      case 'dumpster':
      case 'barrier': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        if (o.kind === 'dumpster') {
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(o.x + 3, o.y - hh + 3, o.w - 6, 4);
          ctx.fillRect(o.x + 3, o.y - hh + o.h - 7, o.w - 6, 4);
        } else if (o.kind === 'counter') {
          ctx.fillStyle = 'rgba(40,40,40,0.35)';
          ctx.fillRect(o.x + 4, o.y - hh + 4, o.w - 8, o.h - 8);
        } else if (o.kind === 'barrier') {
          ctx.fillStyle = 'rgba(200,60,40,0.7)';
          ctx.fillRect(o.x + 4, o.y + o.h - hh + 3, 10, 5);
          ctx.fillRect(o.x + o.w - 14, o.y + o.h - hh + 3, 10, 5);
        }
        this.drawSplats(ctx, o, o.y + o.h - hh, hh);
        break;
      }
      case 'bed': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        ctx.fillStyle = 'rgba(240,240,255,0.9)';
        if (o.variant === 0) ctx.fillRect(o.x + 4, o.y - hh + 5, 16, o.h - 10);
        else ctx.fillRect(o.x + 5, o.y - hh + 4, o.w - 10, 16);
        ctx.fillStyle = 'rgba(70,90,130,0.45)';
        if (o.variant === 0) ctx.fillRect(o.x + 24, o.y - hh + 2, o.w - 26, o.h - 4);
        else ctx.fillRect(o.x + 2, o.y - hh + 24, o.w - 4, o.h - 26);
        this.drawSplats(ctx, o, o.y + o.h - hh, hh);
        break;
      }
      case 'sofa': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        if (o.variant === 0) ctx.fillRect(o.x + 2, o.y - hh + 2, o.w - 4, 9);
        else ctx.fillRect(o.x + 2, o.y - hh + 2, 9, o.h - 4);
        this.drawSplats(ctx, o, o.y + o.h - hh, hh);
        break;
      }
      case 'container': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        const faceY = o.y + o.h - hh;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        if (o.variant === 0) {
          for (let xx = o.x + 8; xx < o.x + o.w - 4; xx += 12) ctx.fillRect(xx, o.y - hh + 2, 3, o.h - 4);
          for (let xx = o.x + 8; xx < o.x + o.w - 4; xx += 12) ctx.fillRect(xx, faceY, 3, hh);
        } else {
          for (let yy = o.y + 8; yy < o.y + o.h - 4; yy += 12) ctx.fillRect(o.x + 2, yy - hh, o.w - 4, 3);
          ctx.fillRect(o.x + 6, faceY, 3, hh);
        }
        this.drawSplats(ctx, o, faceY, hh);
        break;
      }
      case 'car': {
        const horiz = o.variant === 0;
        const alarmOn = (o.alarmT ?? 0) > 0;
        const alarmFlash = alarmOn && Math.floor(time * 9) % 2 === 0;
        const carImg = CAR_SPRITES[o.carStyle ?? 'car'];
        if (carImg) {
          ctx.save();
          ctx.translate(o.x + o.w / 2, o.y + o.h / 2 - hh * 0.45);
          if (horiz) ctx.rotate(Math.PI / 2);
          ctx.drawImage(carImg, -30, -56, 60, 112);
          ctx.restore();
          this.drawSplats(ctx, o, o.y + o.h - hh, hh);
          if (alarmFlash) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const isEmerg = o.carStyle === 'police' || o.carStyle === 'ambulance';
            ctx.fillStyle = isEmerg ? (Math.floor(time * 12) % 2 === 0 ? 'rgba(255,40,30,0.48)' : 'rgba(50,150,255,0.48)') : 'rgba(255,215,90,0.45)';
            ctx.beginPath();
            ctx.arc(o.x + o.w / 2, o.y + o.h / 2 - hh * 0.4, 42, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
          break;
        }
        // wheels
        ctx.fillStyle = '#0c0c0c';
        if (horiz) {
          ctx.fillRect(o.x + 10, o.y + o.h - 4, 18, 6);
          ctx.fillRect(o.x + o.w - 28, o.y + o.h - 4, 18, 6);
          ctx.fillRect(o.x + 10, o.y - 2, 18, 4);
          ctx.fillRect(o.x + o.w - 28, o.y - 2, 18, 4);
        } else {
          ctx.fillRect(o.x - 2, o.y + 10, 4, 18);
          ctx.fillRect(o.x + o.w - 2, o.y + 10, 4, 18);
          ctx.fillRect(o.x - 2, o.y + o.h - 28, 4, 18);
          ctx.fillRect(o.x + o.w - 2, o.y + o.h - 28, 4, 18);
        }
        ctx.fillStyle = o.c2;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y + o.h - hh - 2, o.w, hh + 2, 5);
        ctx.fill();
        // body shade
        ctx.fillStyle = o.c1;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y + o.h - hh - 2, o.w, hh * 0.85, 5);
        ctx.fill();
        // roof
        ctx.fillStyle = o.c1;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y - hh, o.w, o.h, 11);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.beginPath();
        ctx.roundRect(o.x + 3, o.y - hh + 2, o.w - 6, o.h * 0.4, 8);
        ctx.fill();
        // glass
        ctx.fillStyle = 'rgba(16,24,34,0.88)';
        if (horiz) {
          ctx.fillRect(o.x + o.w * 0.6, o.y - hh + 5, o.w * 0.15, o.h - 10);
          ctx.fillRect(o.x + o.w * 0.14, o.y - hh + 5, o.w * 0.12, o.h - 10);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(o.x + o.w * 0.28, o.y - hh + 4, o.w * 0.3, o.h - 8);
          ctx.fillStyle = 'rgba(255,240,180,0.7)';
          ctx.fillRect(o.x + o.w - 4, o.y - hh + 5, 3, 7);
          ctx.fillRect(o.x + o.w - 4, o.y - hh + o.h - 12, 3, 7);
          ctx.fillStyle = 'rgba(200,30,20,0.75)';
          ctx.fillRect(o.x + 1, o.y - hh + 5, 3, 7);
          ctx.fillRect(o.x + 1, o.y - hh + o.h - 12, 3, 7);
        } else {
          ctx.fillRect(o.x + 5, o.y - hh + o.h * 0.6, o.w - 10, o.h * 0.15);
          ctx.fillRect(o.x + 5, o.y - hh + o.h * 0.14, o.w - 10, o.h * 0.12);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(o.x + 4, o.y - hh + o.h * 0.28, o.w - 8, o.h * 0.3);
        }
        this.drawSplats(ctx, o, o.y + o.h - hh, hh);
        if (alarmFlash) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,215,90,0.45)';
          const lx = horiz ? o.x + o.w + 8 : o.x + o.w / 2;
          const ly = horiz ? o.y + o.h / 2 - hh : o.y + o.h - hh;
          ctx.beginPath();
          ctx.arc(lx, ly, 36, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,60,40,0.35)';
          ctx.beginPath();
          ctx.arc(o.x + o.w / 2, o.y + o.h / 2 - hh, 28, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        break;
      }
      case 'siren': {
        const active = (o.alarmT ?? 0) > 0;
        const flashRed = active ? Math.floor(time * 12) % 2 === 0 : Math.floor(time * 1.4 + o.seed) % 2 === 0;
        ctx.fillStyle = '#2c3036';
        ctx.fillRect(o.x - 10, o.y - 6, 20, 10);
        ctx.fillStyle = '#484e58';
        ctx.fillRect(o.x - 3.5, o.y - hh, 7, hh);
        ctx.fillStyle = '#22262b';
        ctx.beginPath();
        ctx.arc(o.x, o.y - hh, 11, 0, TAU);
        ctx.fill();
        ctx.fillStyle = flashRed ? '#ff3a30' : '#3a90ff';
        ctx.beginPath();
        ctx.arc(o.x, o.y - hh, active ? 7.5 : 5, 0, TAU);
        ctx.fill();
        if (active) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = flashRed ? 'rgba(255,40,30,0.4)' : 'rgba(60,150,255,0.4)';
          ctx.beginPath();
          ctx.arc(o.x, o.y - hh, 34, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        break;
      }
      case 'pump': {
        box(ctx, o.x, o.y, o.w, o.h, o.height, '#cc2a24', '#5c1414');
        ctx.fillStyle = '#e8ecf0';
        ctx.fillRect(o.x + 3, o.y - hh + 3, o.w - 6, o.h - 6);
        ctx.fillStyle = '#ffd040';
        ctx.fillRect(o.x + 4, o.y + o.h - hh + 4, o.w - 8, 5);
        break;
      }
      case 'ufo': {
        const pulse = 0.5 + 0.5 * Math.sin(time * 3.5 + o.seed);
        ctx.fillStyle = 'rgba(22,8,38,0.72)';
        ctx.beginPath();
        ctx.ellipse(o.x, o.y, 92, 68, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgba(170,70,255,${(0.28 + pulse * 0.4).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(o.x, o.y, 64 + pulse * 10, 48 + pulse * 8, 0, 0, TAU);
        ctx.stroke();
        if (UFO_SPRITE) {
          ctx.drawImage(UFO_SPRITE, o.x - 68, o.y - 54 - hh * 0.3, 136, 92);
        } else {
          ctx.fillStyle = '#4c3a7a';
          ctx.beginPath();
          ctx.ellipse(o.x, o.y - 16, 46, 30, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#38ff9a';
          ctx.beginPath();
          ctx.arc(o.x, o.y - 20, 14, 0, TAU);
          ctx.fill();
        }
        break;
      }
      case 'fence': {
        const horiz = o.w > o.h;
        ctx.fillStyle = 'rgba(150,158,166,0.5)';
        if (horiz) {
          ctx.fillRect(o.x, o.y + o.h - hh, o.w, hh);
          ctx.strokeStyle = 'rgba(30,34,38,0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let xx = o.x; xx < o.x + o.w; xx += 6) {
            ctx.moveTo(xx, o.y + o.h - hh);
            ctx.lineTo(xx + 6, o.y + o.h);
            ctx.moveTo(xx + 6, o.y + o.h - hh);
            ctx.lineTo(xx, o.y + o.h);
          }
          ctx.stroke();
          ctx.fillStyle = '#7b828a';
          ctx.fillRect(o.x, o.y + o.h - hh - 1, o.w, 2);
          ctx.fillStyle = '#5a6066';
          for (let xx = o.x; xx < o.x + o.w; xx += 60) ctx.fillRect(xx, o.y + o.h - hh - 2, 3, hh + 2);
        } else {
          ctx.fillStyle = '#7b828a';
          ctx.fillRect(o.x, o.y - hh, o.w, o.h);
          ctx.fillStyle = '#5a6066';
          for (let yy = o.y; yy < o.y + o.h; yy += 60) ctx.fillRect(o.x - 1, yy - hh, 5, hh + 4);
        }
        break;
      }
      case 'barrel': {
        ctx.fillStyle = o.c1;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, TAU);
        ctx.fill();
        ctx.fillRect(o.x - o.r, o.y - hh, o.r * 2, hh);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(o.x - o.r, o.y - hh * 0.5, o.r * 2, 2);
        ctx.fillStyle = o.c1;
        ctx.beginPath();
        ctx.arc(o.x, o.y - hh, o.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(o.x - 3, o.y - hh - 2, o.r * 0.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(o.x + 4, o.y - hh + 3, 2.5, 0, TAU);
        ctx.fill();
        break;
      }
      case 'rock': {
        const rng = mulberry32(o.seed);
        ctx.fillStyle = o.c2;
        ctx.beginPath();
        const n = 9;
        const pts: [number, number][] = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          const rr = o.r * (0.85 + rng() * 0.3);
          pts.push([o.x + Math.cos(a) * rr, o.y + Math.sin(a) * rr * 0.9]);
        }
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = o.c1;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x - 2, y - hh * 0.8) : ctx.moveTo(x - 2, y - hh * 0.8)));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.ellipse(o.x - o.r * 0.25, o.y - hh - o.r * 0.25, o.r * 0.4, o.r * 0.25, -0.5, 0, TAU);
        ctx.fill();
        break;
      }
      case 'lamp': {
        ctx.strokeStyle = '#2a2c30';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x, o.y - o.height * 0.62);
        ctx.stroke();
        ctx.fillStyle = '#2a2c30';
        ctx.fillRect(o.x - 6, o.y - 2, 12, 4);
        ctx.fillStyle = '#d9d2b0';
        ctx.beginPath();
        ctx.ellipse(o.x, o.y - o.height * 0.62, 6, 3.5, 0, 0, TAU);
        ctx.fill();
        break;
      }
      case 'fire': {
        ctx.fillStyle = '#3a3a3a';
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU;
          ctx.beginPath();
          ctx.arc(o.x + Math.cos(a) * 14, o.y + Math.sin(a) * 11, 4.5, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#2a1a10';
        ctx.fillRect(o.x - 12, o.y - 3, 24, 5);
        // flames
        for (let i = 0; i < 6; i++) {
          const ph = time * 9 + i * 1.7;
          const fx = o.x + Math.sin(ph) * 3 + (i - 2.5) * 2.5;
          const fh = 16 + Math.sin(ph * 1.3) * 5 + (i % 2) * 4;
          const g = ctx.createRadialGradient(fx, o.y - 4, 1, fx, o.y - fh * 0.5, fh * 0.7);
          g.addColorStop(0, 'rgba(255,240,160,0.95)');
          g.addColorStop(0.5, 'rgba(255,140,30,0.8)');
          g.addColorStop(1, 'rgba(200,40,10,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(fx, o.y - fh * 0.5, 5, fh * 0.6, 0, 0, TAU);
          ctx.fill();
        }
        break;
      }
      case 'tree': {
        ctx.fillStyle = o.c2;
        ctx.beginPath();
        ctx.ellipse(o.x, o.y, o.r + 2, o.r * 0.7, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = o.c1;
        ctx.fillRect(o.x - o.r + 2, o.y - 30, o.r * 2 - 4, 30);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(o.x + 2, o.y - 30, o.r - 4, 30);
        break;
      }
      case 'flag': {
        // Tall animated steel flagpole + rippling faction banner!
        const poleH = 88;
        ctx.fillStyle = '#2a2d32';
        ctx.beginPath();
        ctx.ellipse(o.x, o.y, 12, 8, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#6c727a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x, o.y - poleH);
        ctx.stroke();
        // finial tip
        ctx.fillStyle = '#d8b448';
        ctx.beginPath();
        ctx.arc(o.x, o.y - poleH - 2, 4, 0, TAU);
        ctx.fill();
        // rippling cloth banner
        const fw = 68;
        const fh = 38;
        const topY = o.y - poleH + 4;
        const segs = 10;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const wave = Math.sin(time * 5.2 - u * 5.0 + o.seed) * 5.5 * u;
          const px = o.x + 2 + u * fw;
          const py = topY + wave;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        for (let i = segs; i >= 0; i--) {
          const u = i / segs;
          const wave = Math.sin(time * 5.2 - u * 5.0 + o.seed) * 5.5 * u;
          ctx.lineTo(o.x + 2 + u * fw, topY + fh + wave);
        }
        ctx.closePath();
        ctx.fillStyle = o.variant === 0 ? '#c41e24' : o.variant === 1 ? '#0f8f6e' : o.variant === 2 ? '#1f4fa8' : '#7e22ce';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Emblem on the waving banner!
        const midWave = Math.sin(time * 5.2 - 2.5 + o.seed) * 2.7;
        const ex = o.x + 36;
        const ey = topY + fh / 2 + midWave;
        if (o.variant === 0) {
          // Enemy Military Iron Guard banner: white circle + bold black Iron Cross emblem (no swastika)
          ctx.fillStyle = '#f2f0ec';
          ctx.beginPath();
          ctx.arc(ex, ey, 12.5, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#121214';
          ctx.fillRect(ex - 3.2, ey - 9.5, 6.4, 19);
          ctx.fillRect(ex - 9.5, ey - 3.2, 19, 6.4);
          ctx.fillStyle = '#f2f0ec';
          ctx.fillRect(ex - 1.2, ey - 1.2, 2.4, 2.4);
          // dark border stripe along flag edge
          ctx.strokeStyle = '#141416';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else if (o.variant === 1) {
          // Ally Camp banner: glowing white-emerald shield / chevron star
          ctx.fillStyle = '#d4fff0';
          ctx.beginPath();
          ctx.arc(ex, ey, 11.5, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#0f8f6e';
          ctx.beginPath();
          ctx.moveTo(ex, ey - 7);
          ctx.lineTo(ex + 7, ey + 5);
          ctx.lineTo(ex, ey + 2);
          ctx.lineTo(ex - 7, ey + 5);
          ctx.closePath();
          ctx.fill();
        } else if (o.variant === 2) {
          // Ancient banner: gold heraldic cross
          ctx.fillStyle = '#facc15';
          ctx.fillRect(ex - 2.5, ey - 10, 5, 20);
          ctx.fillRect(ex - 8, ey - 3, 16, 5);
        } else {
          // Alien banner: neon green triad orb
          ctx.fillStyle = '#42ff9e';
          ctx.beginPath();
          ctx.arc(ex, ey, 8.5, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
      case 'tank': {
        const horiz = o.variant === 0;
        // Heavy tank treads
        ctx.fillStyle = '#171918';
        if (horiz) {
          ctx.fillRect(o.x - 2, o.y - hh + 2, o.w + 4, 14);
          ctx.fillRect(o.x - 2, o.y - hh + o.h - 16, o.w + 4, 14);
        } else {
          ctx.fillRect(o.x - 2, o.y - hh + 2, 14, o.h + 4);
          ctx.fillRect(o.x + o.w - 12, o.y - hh + 2, 14, o.h + 4);
        }
        // Armored hull
        box(ctx, o.x + (horiz ? 4 : 10), o.y + (horiz ? 10 : 4), o.w - (horiz ? 8 : 20), o.h - (horiz ? 20 : 8), o.height * 0.85, o.c1, o.c2);
        // Turret + long cannon barrel
        const cx = o.x + o.w / 2;
        const cy = o.y + o.h / 2 - hh * 0.9;
        ctx.fillStyle = '#383d36';
        ctx.beginPath();
        ctx.ellipse(cx, cy, horiz ? 26 : 20, horiz ? 20 : 26, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#1c1f1c';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Cannon barrel pointing forward
        ctx.strokeStyle = '#2c302b';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        if (horiz) ctx.lineTo(cx + 62, cy - 2);
        else ctx.lineTo(cx - 2, cy - 62);
        ctx.stroke();
        ctx.lineCap = 'butt';
        // Red faction stripe on enemy tank turret
        ctx.fillStyle = '#c41e24';
        ctx.fillRect(cx - 10, cy - 3, 20, 6);
        // hatch
        ctx.fillStyle = '#222622';
        ctx.beginPath();
        ctx.arc(cx - 6, cy - 6, 5.5, 0, TAU);
        ctx.fill();
        break;
      }
      case 'tent': {
        // Pitched military ridge tent!
        box(ctx, o.x, o.y, o.w, o.h, o.height * 0.55, o.c1, o.c2);
        const topY = o.y - hh * 0.55;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(o.x, topY);
        ctx.lineTo(o.x + o.w, topY);
        ctx.lineTo(o.x + o.w, topY + o.h * 0.48);
        ctx.lineTo(o.x, topY + o.h * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(o.x, topY + o.h * 0.48, o.w, o.h * 0.52);
        // Ridge beam
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(o.x, topY + o.h * 0.48);
        ctx.lineTo(o.x + o.w, topY + o.h * 0.48);
        ctx.stroke();
        // Cross insignia on roof (red for enemy camp, emerald-white for ally camp)
        const mx = o.x + o.w / 2;
        const my = topY + o.h / 2;
        if (o.variant === 1) {
          ctx.fillStyle = 'rgba(52,245,168,0.85)';
          ctx.fillRect(mx - 3, my - 10, 6, 20);
          ctx.fillRect(mx - 10, my - 3, 20, 6);
        } else {
          ctx.fillStyle = 'rgba(210,36,42,0.8)';
          ctx.fillRect(mx - 11, my - 11, 22, 22);
          ctx.fillStyle = '#141416';
          ctx.fillRect(mx - 2.5, my - 7.5, 5, 15);
          ctx.fillRect(mx - 7.5, my - 2.5, 15, 5);
        }
        break;
      }
      case 'truck': {
        const horiz = o.variant === 0;
        // Military cargo truck with armored cab & canvas flatbed
        box(ctx, o.x, o.y, o.w, o.h, o.height, o.c1, o.c2);
        if (horiz) {
          // cab hood at right end
          ctx.fillStyle = '#2d332a';
          ctx.fillRect(o.x + o.w - 30, o.y - hh + 3, 27, o.h - 6);
          ctx.fillStyle = 'rgba(130,190,220,0.45)';
          ctx.fillRect(o.x + o.w - 22, o.y - hh + 7, 10, o.h - 14);
          // canvas ribs
          ctx.strokeStyle = 'rgba(0,0,0,0.28)';
          ctx.lineWidth = 2;
          for (let rx = o.x + 14; rx < o.x + o.w - 34; rx += 18) {
            ctx.beginPath();
            ctx.moveTo(rx, o.y - hh + 2);
            ctx.lineTo(rx, o.y - hh + o.h - 2);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = '#2d332a';
          ctx.fillRect(o.x + 3, o.y - hh + 3, o.w - 6, 27);
          ctx.fillStyle = 'rgba(130,190,220,0.45)';
          ctx.fillRect(o.x + 7, o.y - hh + 10, o.w - 14, 10);
        }
        break;
      }
      case 'watchtower': {
        // Timber/steel guard watchtower with elevated platform & sweeping searchlight!
        ctx.fillStyle = '#382a1c';
        ctx.fillRect(o.x + 2, o.y + o.h - hh, 6, hh);
        ctx.fillRect(o.x + o.w - 8, o.y + o.h - hh, 6, hh);
        box(ctx, o.x - 4, o.y - 4, o.w + 8, o.h + 8, o.height, '#7d6242', '#4c3926');
        // wooden plank railing
        ctx.strokeStyle = '#2b2016';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(o.x - 2, o.y - hh - 2, o.w + 4, o.h + 4);
        // Sweeping searchlight beam
        const sweepA = Math.sin(time * 0.9 + o.seed) * 0.9 + Math.PI * 0.5;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,240,185,0.11)';
        ctx.beginPath();
        ctx.moveTo(o.x + o.w / 2, o.y - hh + o.h / 2);
        ctx.arc(o.x + o.w / 2, o.y - hh + o.h / 2, 230, sweepA - 0.22, sweepA + 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'radar': {
        // Rotating military radar dish on concrete pylon
        ctx.fillStyle = '#525860';
        ctx.beginPath();
        ctx.arc(o.x, o.y, 18, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#2a2e33';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x, o.y - hh * 0.75);
        ctx.stroke();
        ctx.save();
        ctx.translate(o.x, o.y - hh * 0.75);
        ctx.rotate(time * 1.4 + o.seed);
        ctx.fillStyle = '#b4bec8';
        ctx.beginPath();
        ctx.arc(0, 0, 22, -1.0, 1.0);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#384048';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ff4040';
        ctx.beginPath();
        ctx.arc(16, 0, 3, 0, TAU);
        ctx.fill();
        ctx.restore();
        break;
      }
    }
  }

  private drawSplats(ctx: CanvasRenderingContext2D, o: Obstacle, faceY: number, faceH: number) {
    if (!o.splats.length) return;
    ctx.fillStyle = 'rgba(105,6,10,0.85)';
    for (const s of o.splats) {
      ctx.beginPath();
      ctx.ellipse(o.x + s.u, faceY + s.v, s.r, s.r * 1.5, 0, 0, TAU);
      ctx.fill();
      // drip streak
      if (s.r > 1.6) {
        ctx.fillRect(o.x + s.u - 0.6, faceY + s.v, 1.2, Math.min(faceH - s.v, s.r * 3.5));
      }
    }
    ctx.fillStyle = 'rgba(255,120,110,0.18)';
    for (const s of o.splats) {
      if (s.r > 2) {
        ctx.beginPath();
        ctx.arc(o.x + s.u - s.r * 0.3, faceY + s.v - s.r * 0.4, s.r * 0.35, 0, TAU);
        ctx.fill();
      }
    }
  }
}
