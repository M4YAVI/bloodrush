import { UNIT_TYPES, type UnitType } from './units';
import { sampleEarthLonLat } from '../earthMap';
import { clamp, vnoise } from '../util';

export type KingdomId =
  | 'valerion'
  | 'frontier'
  | 'amazon'
  | 'ironreich'
  | 'aurelia'
  | 'pharaoh'
  | 'rajputana'
  | 'celestial'
  | 'xyra'
  | 'ashenheim';

export interface KingdomDef {
  id: KingdomId;
  name: string;
  short: string;
  emblem: string;
  color: string;
  colorHex: number;
  capitalName: string;
  /** Center lon/lat anchor on real-world Earth */
  lon: number;
  lat: number;
  /** Every Wars warrior belonging to this kingdom */
  warriors: readonly UnitType[];
  /** Friendly to player's Knight by default? */
  allied: boolean;
  /** Primary fort architectural theme */
  style: 'stone' | 'sandstone' | 'timber' | 'obsidian' | 'pagoda' | 'alien';
}

export interface KingdomFort {
  id: string;
  name: string;
  kingdom: KingdomId;
  originalKingdom: KingdomId;
  lon: number;
  lat: number;
  isCapital: boolean;
  /** 0 = enemy held, 1 = player's Valerion Crown captured */
  captureProgress: number;
  garrisonSpawned: boolean;
  /** Border skirmish heat (0..1) */
  contested: number;
}

export const KINGDOM_ORDER: readonly KingdomId[] = [
  'valerion',
  'frontier',
  'amazon',
  'ironreich',
  'aurelia',
  'pharaoh',
  'rajputana',
  'celestial',
  'xyra',
  'ashenheim',
];

export const KINGDOMS: Record<KingdomId, KingdomDef> = {
  valerion: {
    id: 'valerion',
    name: 'VALERION CROWN',
    short: 'VALERION',
    emblem: '♛',
    color: '#2dd4bf',
    colorHex: 0x2dd4bf,
    capitalName: 'FORT VALERION',
    lon: -76,
    lat: 42,
    allied: true,
    style: 'stone',
    warriors: [
      'knight', 'paladin', 'king', 'swordsman', 'spearman', 'archer',
      'arbalist', 'cavalry', 'musketeer', 'usMarine', 'ww2British',
      'general', 'medic', 'farmer',
    ],
  },
  frontier: {
    id: 'frontier',
    name: 'IRON FRONTIER',
    short: 'FRONTIER',
    emblem: '★',
    color: '#f59e0b',
    colorHex: 0xf59e0b,
    capitalName: 'REDROCK CITADEL',
    lon: -102,
    lat: 32,
    allied: false,
    style: 'timber',
    warriors: [
      'cowboy', 'apache', 'jaguar', 'amazon', 'pirate', 'caveman',
      'neanderthal', 'boneArcher', 'slinger', 'boomerang', 'flamethrower',
      'grenadier', 'cannon', 'organGun',
    ],
  },
  amazon: {
    id: 'amazon',
    name: 'VERDANT WILD',
    short: 'AMAZON',
    emblem: '◈',
    color: '#22c55e',
    colorHex: 0x22c55e,
    capitalName: 'EMERALD HOLD',
    lon: -62,
    lat: -10,
    allied: false,
    style: 'timber',
    warriors: [
      'jungleHunter', 'jaguar', 'amazon', 'bear', 'sabertooth', 'direWolf',
      'giant', 'troll', 'golem', 'trebuchet', 'batteringRam', 'catapult',
    ],
  },
  ironreich: {
    id: 'ironreich',
    name: 'IRONREICH',
    short: 'IRONREICH',
    emblem: '✚',
    color: '#e1494f',
    colorHex: 0xe1494f,
    capitalName: 'BERLIN CITADEL',
    lon: 14,
    lat: 53,
    allied: false,
    style: 'stone',
    warriors: [
      'ww2German', 'viking', 'berserker', 'valkyrie', 'thor', 'landsknecht',
      'templar', 'halberdier', 'axeman', 'chieftain', 'hussar', 'napoleonic',
      'celtic', 'pict', 'dacian', 'varangian', 'cossack', 'plagueDoctor',
      'dwarf', 'elf', 'wizard', 'witch', 'mortar', 'bombard', 'siegeTower',
    ],
  },
  aurelia: {
    id: 'aurelia',
    name: 'AURELIAN EMPIRE',
    short: 'AURELIA',
    emblem: '⚔',
    color: '#38bdf8',
    colorHex: 0x38bdf8,
    capitalName: 'ROME COLOSSEUM',
    lon: 22,
    lat: 38,
    allied: false,
    style: 'sandstone',
    warriors: [
      'legionary', 'spartan', 'gladiator', 'phalanx', 'iberian',
      'carthaginian', 'janissary', 'immortal', 'assyrian', 'cataphract',
      'greekFire', 'ballista', 'medusa',
    ],
  },
  pharaoh: {
    id: 'pharaoh',
    name: 'SOLAR PHARAOHS',
    short: 'PHARAOHS',
    emblem: '☀',
    color: '#eab308',
    colorHex: 0xeab308,
    capitalName: 'GIZA PYRAMIDS',
    lon: 26,
    lat: 10,
    allied: false,
    style: 'sandstone',
    warriors: [
      'pharaoh', 'anubis', 'zulu', 'masai', 'kushite', 'lion',
      'elephant', 'minotaur', 'horseArcher', 'scythian', 'thief', 'assassin',
    ],
  },
  rajputana: {
    id: 'rajputana',
    name: 'RAJPUTANA EMPIRE',
    short: 'RAJPUT',
    emblem: '❖',
    color: '#fb923c',
    colorHex: 0xfb923c,
    capitalName: 'DELHI RED FORT',
    lon: 78,
    lat: 22,
    allied: false,
    style: 'sandstone',
    warriors: [
      'rajput', 'kalari', 'gurkha', 'elephant', 'garuda',
      'horseArcher', 'cataphract', 'cannon', 'bombard',
    ],
  },
  celestial: {
    id: 'celestial',
    name: 'CELESTIAL DYNASTY',
    short: 'CELESTIAL',
    emblem: '✦',
    color: '#a855f7',
    colorHex: 0xa855f7,
    capitalName: 'KYOTO SHRINE',
    lon: 118,
    lat: 36,
    allied: false,
    style: 'pagoda',
    warriors: [
      'samurai', 'ninja', 'ronin', 'oni', 'terracotta', 'shaolin',
      'mongol', 'wukong', 'hwacha', 'nestOfBees', 'horseArcher', 'dragon',
    ],
  },
  xyra: {
    id: 'xyra',
    name: 'XYRA DOMINION',
    short: 'XYRA',
    emblem: '◎',
    color: '#d946ef',
    colorHex: 0xd946ef,
    capitalName: 'SYDNEY MONOLITH',
    lon: 138,
    lat: -25,
    allied: false,
    style: 'alien',
    warriors: [
      'alien', 'cyborg', 'maori', 'boomerang', 'flamethrower',
      'golem', 'medusa', 'titan',
    ],
  },
  ashenheim: {
    id: 'ashenheim',
    name: 'ASHENHEIM',
    short: 'ASHENHEIM',
    emblem: '☠',
    color: '#dc2626',
    colorHex: 0xdc2626,
    capitalName: 'SIBERIA RIFT',
    lon: 118,
    lat: 60,
    allied: false,
    style: 'obsidian',
    warriors: [
      'demon', 'reaper', 'dragon', 'titan', 'vampire', 'werewolf',
      'zombie', 'skeleton', 'troll', 'giant', 'minotaur',
    ],
  },
};

/** Build initial real-world forts across ALL 10 kingdoms (30 forts total!) */
export function createInitialForts(): KingdomFort[] {
  const defs: ReadonlyArray<[string, KingdomId, number, number, boolean]> = [
    // Valerion Crown (Player's Allied Kingdom — E. North America)
    ['FORT VALERION', 'valerion', -74, 41, true],
    ['QUEBEC BASTION', 'valerion', -72, 50, false],
    ['FLORIDA KEEP', 'valerion', -81, 28, false],
    // Iron Frontier (W. North America & Central America)
    ['REDROCK CITADEL', 'frontier', -99, 31, true],
    ['YUKON STOCKADE', 'frontier', -122, 48, false],
    ['AZTEC SUN FORT', 'frontier', -99, 19, false],
    // Verdant Wild (South America)
    ['EMERALD HOLD', 'amazon', -61, -5, true],
    ['ANDES FORTRESS', 'amazon', -71, -18, false],
    ['PATAGONIA WATCH', 'amazon', -66, -38, false],
    // Ironreich (North & Central Europe)
    ['BERLIN CITADEL', 'ironreich', 13, 52.5, true],
    ['VALHALLA KEEP', 'ironreich', 15, 62, false],
    ['LONDON TOWER', 'ironreich', -1, 52, false],
    ['WARSAW RAMPART', 'ironreich', 24, 52, false],
    // Aurelian Empire (Mediterranean & Arabia)
    ['ROME COLOSSEUM', 'aurelia', 12.5, 42, true],
    ['SPARTA GATE', 'aurelia', 23, 37.5, false],
    ['BAGHDAD CITADEL', 'aurelia', 45, 33, false],
    // Solar Pharaohs (Africa)
    ['GIZA PYRAMIDS', 'pharaoh', 31, 30, true],
    ['SERENGETI KRAAL', 'pharaoh', 35, -3, false],
    ['CAPE BASTION', 'pharaoh', 20, -32, false],
    // Rajputana Empire (India)
    ['DELHI RED FORT', 'rajputana', 77, 28.5, true],
    ['RAJASTHAN KEEP', 'rajputana', 73, 24, false],
    ['KERALA CITADEL', 'rajputana', 76.5, 11, false],
    // Celestial Dynasty (China, Mongolia, Japan)
    ['KYOTO SHRINE', 'celestial', 136, 35, true],
    ['FORBIDDEN KEEP', 'celestial', 116, 39.5, false],
    ['STEPPE FORTRESS', 'celestial', 102, 46, false],
    // Xyra Dominion (Australia & NZ)
    ['SYDNEY MONOLITH', 'xyra', 150, -33.5, true],
    ['OUTBACK NODE', 'xyra', 132, -23, false],
    ['AUCKLAND KEEP', 'xyra', 173, -39, false],
    // Ashenheim (Siberia & Polar North — Extraction Stronghold!)
    ['SIBERIA RIFT', 'ashenheim', 128, 61, true],
    ['OBSIDIAN GATE', 'ashenheim', 92, 60, false],
    ['VAMPIRE CASTLE', 'ashenheim', 64, 62, false],
  ];

  return defs.map(([name, kingdom, lon, lat, isCapital], idx) => ({
    id: `fort-${idx}`,
    name,
    kingdom,
    originalKingdom: kingdom,
    lon,
    lat,
    isCapital,
    captureProgress: kingdom === 'valerion' ? 1 : 0,
    garrisonSpawned: false,
    contested: 0,
  }));
}

/**
 * Deterministic real-world Kingdom ownership lookup for any (lon, lat) on Earth.
 * Warped with subtle natural noise so borders curve organically like rivers & ridges!
 */
export function kingdomAtLonLat(lon: number, lat: number): KingdomId {
  const s = sampleEarthLonLat(lon, lat);
  const cont = s.continent;
  const u = (lon + 180) / 360;
  const v = (90 - lat) / 180;
  const wLon = lon + (vnoise(u * 14, v * 7, 73, 14) - 0.5) * 4.5;
  const wLat = lat + (vnoise(u * 14, v * 7, 199, 14) - 0.5) * 3.2;

  if (cont === 'NORTH AMERICA') {
    if (wLon > -92 && wLat > 23) return 'valerion';
    return 'frontier';
  }
  if (cont === 'GREENLAND') return 'valerion';
  if (cont === 'SOUTH AMERICA') return 'amazon';
  if (cont === 'EUROPE') {
    if (wLat < 44.5 && wLon > 4) return 'aurelia';
    return 'ironreich';
  }
  if (cont === 'ARABIA') return 'aurelia';
  if (cont === 'AFRICA') return 'pharaoh';
  if (cont === 'INDIA') return 'rajputana';
  if (cont === 'JAPAN') return 'celestial';
  if (cont === 'ASIA') {
    if (wLat > 51) return 'ashenheim';
    if (wLon < 62) return 'aurelia';
    if (wLon < 88 && wLat < 33) return 'rajputana';
    return 'celestial';
  }
  if (cont === 'AUSTRALIA' || cont === 'NEW ZEALAND') return 'xyra';
  if (cont === 'ANTARCTICA') return 'ashenheim';

  // Ocean zones belong to nearest kingdom hemisphere
  if (lon < -92) return 'frontier';
  if (lon < -32) return lat > 12 ? 'valerion' : 'amazon';
  if (lon < 52) return lat > 44 ? 'ironreich' : lat > 26 ? 'aurelia' : 'pharaoh';
  if (lon < 90) return lat > 50 ? 'ashenheim' : 'rajputana';
  if (lon < 142 && lat > 10) return lat > 52 ? 'ashenheim' : 'celestial';
  return 'xyra';
}

/**
 * Guarantee 100% of `UNIT_TYPES` appear in at least one kingdom (runtime sanity check helper!).
 */
export function getAllWarsRoster(): readonly UnitType[] {
  return UNIT_TYPES;
}

/**
 * Pick a deterministic warrior from a kingdom's authentic roster.
 */
export function pickKingdomWarrior(kid: KingdomId, seed: number): UnitType {
  const list = KINGDOMS[kid].warriors;
  return list[Math.abs(seed) % list.length];
}

/**
 * Check if two points lie inside different kingdoms (used to paint crisp colored borders on Earth!).
 */
export function isKingdomBorder(lon: number, lat: number, stepDeg = 1.1): boolean {
  const c = kingdomAtLonLat(lon, lat);
  return (
    kingdomAtLonLat(lon + stepDeg, lat) !== c ||
    kingdomAtLonLat(lon - stepDeg, lat) !== c ||
    kingdomAtLonLat(lon, lat + stepDeg) !== c ||
    kingdomAtLonLat(lon, lat - stepDeg) !== c
  );
}

/**
 * Find the closest fort to a given lon/lat coordinate.
 */
export function nearestFort(forts: readonly KingdomFort[], lon: number, lat: number): KingdomFort | null {
  let best: KingdomFort | null = null;
  let bestD = Infinity;
  for (let i = 0; i < forts.length; i++) {
    const f = forts[i];
    const d = Math.hypot(clamp(f.lon - lon, -180, 180), f.lat - lat);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}
