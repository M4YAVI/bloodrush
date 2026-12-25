import type { CountryId } from './types';
import { clamp, hash2, smoothstep, vnoise } from './util';

export type EarthBiome =
  | 'deep_ocean'
  | 'ocean'
  | 'shelf'
  | 'beach'
  | 'grass'
  | 'forest'
  | 'jungle'
  | 'desert'
  | 'tundra'
  | 'mountain'
  | 'snow';

export type EarthContinent =
  | 'NORTH AMERICA'
  | 'SOUTH AMERICA'
  | 'GREENLAND'
  | 'EUROPE'
  | 'AFRICA'
  | 'ARABIA'
  | 'ASIA'
  | 'INDIA'
  | 'JAPAN'
  | 'AUSTRALIA'
  | 'NEW ZEALAND'
  | 'ANTARCTICA'
  | 'OCEAN';

export interface EarthSample {
  /** Signed land height: < 0 = ocean, >= 0 = land (0..1) */
  elev: number;
  isLand: boolean;
  biome: EarthBiome;
  continent: EarthContinent;
  country: CountryId;
  /** RGB for high-craft satellite globe/minimap rendering */
  r: number;
  g: number;
  b: number;
}

type Pt = readonly [number, number]; // [lonDeg, latDeg]

// Real-world continent polygons in (lonDeg -180..180, latDeg -75..82)
const LAND_POLYS: ReadonlyArray<{ continent: EarthContinent; pts: readonly Pt[]; bias?: number }> = [
  // North America
  {
    continent: 'NORTH AMERICA',
    pts: [
      [-168, 66], [-162, 70], [-141, 70], [-125, 69], [-110, 68], [-95, 68],
      [-82, 62], [-90, 56], [-80, 52], [-77, 62], [-64, 60], [-55, 52],
      [-60, 46], [-70, 42], [-75, 36], [-81, 31], [-80, 25], [-84, 29],
      [-94, 29], [-97, 25], [-96, 19], [-88, 21], [-84, 15], [-80, 9],
      [-83, 8], [-88, 13], [-95, 16], [-105, 20], [-110, 24], [-115, 31],
      [-120, 34], [-124, 42], [-125, 49], [-134, 57], [-147, 61], [-156, 57],
      [-164, 55], [-166, 61],
    ],
  },
  // Greenland
  {
    continent: 'GREENLAND',
    pts: [
      [-55, 76], [-38, 82], [-18, 80], [-20, 71], [-32, 65], [-44, 60],
      [-52, 64], [-55, 70],
    ],
  },
  // South America
  {
    continent: 'SOUTH AMERICA',
    pts: [
      [-79, 9], [-73, 11], [-62, 10], [-50, 1], [-40, -3], [-35, -7],
      [-38, -14], [-41, -22], [-48, -26], [-54, -34], [-63, -39], [-68, -46],
      [-67, -55], [-73, -53], [-75, -43], [-72, -30], [-71, -18], [-81, -5],
      [-79, 3],
    ],
  },
  // Europe (continental)
  {
    continent: 'EUROPE',
    pts: [
      [-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [9, 57],
      [11, 54], [19, 55], [25, 60], [18, 60], [20, 66], [10, 64], [5, 60],
      [13, 68], [28, 71], [35, 68], [58, 68], [60, 50], [45, 46], [39, 44],
      [29, 41], [23, 38], [20, 41], [14, 46], [18, 40], [14, 38], [9, 44],
      [4, 43], [-2, 37], [-6, 36],
    ],
  },
  // Great Britain & Ireland
  {
    continent: 'EUROPE',
    pts: [[-6, 50], [2, 51], [1, 54], [-2, 58], [-6, 58], [-7, 54], [-5, 51]],
  },
  // Iceland
  {
    continent: 'EUROPE',
    pts: [[-24, 64], [-14, 65], [-16, 66.5], [-23, 66]],
  },
  // Africa
  {
    continent: 'AFRICA',
    pts: [
      [-6, 35], [10, 37], [15, 32], [25, 32], [32, 31], [38, 22], [43, 12],
      [51, 11], [48, 4], [41, -4], [40, -14], [35, -24], [30, -31], [22, -35],
      [16, -32], [14, -22], [12, -8], [9, 4], [2, 6], [-8, 5], [-17, 15],
      [-15, 25], [-10, 31],
    ],
  },
  // Madagascar
  {
    continent: 'AFRICA',
    pts: [[44, -25], [47, -25], [50, -15], [49, -12], [45, -16], [44, -21]],
  },
  // Arabia / Middle East
  {
    continent: 'ARABIA',
    pts: [
      [33, 31], [36, 37], [44, 38], [48, 30], [56, 26], [60, 22], [52, 16],
      [44, 13], [40, 20], [35, 28],
    ],
  },
  // Main Asia (Eurasia east of Urals + China + SE Asia)
  {
    continent: 'ASIA',
    pts: [
      [58, 68], [75, 72], [105, 75], [135, 72], [168, 67], [176, 62],
      [160, 56], [155, 51], [142, 54], [135, 45], [129, 36], [126, 35],
      [125, 40], [119, 39], [122, 31], [120, 24], [110, 20], [108, 12],
      [104, 10], [101, 14], [99, 7], [104, 1], [101, 3], [98, 12],
      [94, 17], [90, 22], [86, 26], [76, 28], [67, 25], [58, 26],
      [50, 30], [45, 38], [36, 37], [28, 37], [28, 41], [40, 44], [58, 50],
    ],
  },
  // India peninsula
  {
    continent: 'INDIA',
    pts: [
      [67, 25], [76, 29], [86, 27], [90, 22], [86, 19], [80, 13], [77, 8],
      [74, 14], [71, 21],
    ],
  },
  // Sri Lanka
  {
    continent: 'INDIA',
    pts: [[79.5, 9.5], [81.6, 8.2], [81.4, 6.2], [79.8, 6.8]],
  },
  // Japan arc
  {
    continent: 'JAPAN',
    pts: [[130, 31], [133, 33], [137, 35], [141, 36], [142, 41], [145, 44], [141, 44], [139, 39], [135, 35], [131, 33]],
  },
  // Sumatra / Java / Indonesia
  {
    continent: 'ASIA',
    pts: [[95, 5], [102, 0], [106, -5], [114, -8], [120, -9], [117, -7], [108, -6], [102, -3], [96, 3]],
  },
  // Borneo
  {
    continent: 'ASIA',
    pts: [[109, 2], [115, 5], [119, 1], [116, -4], [111, -3]],
  },
  // Philippines
  {
    continent: 'ASIA',
    pts: [[120, 18], [124, 16], [126, 7], [123, 8], [120, 14]],
  },
  // New Guinea
  {
    continent: 'AUSTRALIA',
    pts: [[132, -2], [142, -3], [150, -9], [146, -10], [138, -7], [133, -4]],
  },
  // Australia
  {
    continent: 'AUSTRALIA',
    pts: [
      [114, -22], [123, -17], [131, -12], [136, -12], [137, -16], [142, -11],
      [146, -18], [153, -27], [151, -34], [148, -38], [140, -37], [131, -32],
      [121, -34], [114, -34], [113, -27],
    ],
  },
  // Tasmania
  {
    continent: 'AUSTRALIA',
    pts: [[144.8, -40.8], [148.2, -40.8], [147.8, -43.4], [145.5, -43.2]],
  },
  // New Zealand
  {
    continent: 'NEW ZEALAND',
    pts: [[167, -46], [171, -43], [174, -41], [178, -37], [174, -35], [173, -38], [171, -41], [169, -44]],
  },
];

// Distance from point (px, py) to segment (ax, ay)-(bx, by)
function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 < 1e-8) return Math.hypot(px - ax, py - ay);
  const t = clamp((wx * vx + wy * vy) / l2, 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// Signed distance to polygon in degrees (> 0 inside land, < 0 outside ocean)
function polySDF(lon: number, lat: number, pts: readonly Pt[]): number {
  let inside = false;
  let minD = Infinity;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [ax, ay] = pts[j];
    const [bx, by] = pts[i];
    if ((ay > lat) !== (by > lat) && lon < ((bx - ax) * (lat - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
    const d = distToSeg(lon, lat, ax, ay, bx, by);
    if (d < minD) minD = d;
  }
  return inside ? minD : -minD;
}

// Subtle bounding boxes so ocean evaluation skips distant continents fast!
const POLY_BOXES = LAND_POLYS.map((poly) => {
  let minLon = 999;
  let maxLon = -999;
  let minLat = 999;
  let maxLat = -999;
  for (const [x, y] of poly.pts) {
    if (x < minLon) minLon = x;
    if (x > maxLon) maxLon = x;
    if (y < minLat) minLat = y;
    if (y > maxLat) maxLat = y;
  }
  return { ...poly, minLon: minLon - 14, maxLon: maxLon + 14, minLat: minLat - 14, maxLat: maxLat + 14 };
});

// Major mountain belts (Andes, Rockies, Alps, Himalayas, East African Rift)
function mountainFactor(lon: number, lat: number): number {
  let m = 0;
  // Himalayas / Tibet
  const dHim = Math.hypot((lon - 87) / 17, (lat - 32) / 6.5);
  m = Math.max(m, 1 - smoothstep(0.35, 1.15, dHim));
  // Rockies
  const dRock = Math.hypot((lon + 112) / 8, (lat - 45) / 18);
  m = Math.max(m, (1 - smoothstep(0.25, 1.0, dRock)) * 0.85);
  // Andes
  const dAndes = Math.hypot((lon + 71) / 4.2, (lat + 22) / 28);
  m = Math.max(m, (1 - smoothstep(0.2, 1.0, dAndes)) * 0.9);
  // Alps
  const dAlps = Math.hypot((lon - 11) / 7, (lat - 46.5) / 3.5);
  m = Math.max(m, (1 - smoothstep(0.25, 1.0, dAlps)) * 0.82);
  // Urals
  const dUral = Math.hypot((lon - 59) / 3.5, (lat - 60) / 10);
  m = Math.max(m, (1 - smoothstep(0.2, 1.0, dUral)) * 0.6);
  return m;
}

// Major desert belts (Sahara, Arabia, Outback, Gobi, SW North America)
function desertFactor(lon: number, lat: number): number {
  let d = 0;
  const sahara = 1 - smoothstep(0.45, 1.15, Math.hypot((lon - 13) / 25, (lat - 23) / 9));
  d = Math.max(d, sahara);
  const arabia = 1 - smoothstep(0.4, 1.1, Math.hypot((lon - 46) / 11, (lat - 23) / 7));
  d = Math.max(d, arabia);
  const gobi = 1 - smoothstep(0.35, 1.05, Math.hypot((lon - 96) / 16, (lat - 42) / 6));
  d = Math.max(d, gobi * 0.85);
  const outback = 1 - smoothstep(0.35, 1.1, Math.hypot((lon - 133) / 14, (lat + 25) / 7.5));
  d = Math.max(d, outback * 0.92);
  const swUsa = 1 - smoothstep(0.3, 1.0, Math.hypot((lon + 111) / 8, (lat - 33) / 5.5));
  d = Math.max(d, swUsa * 0.72);
  const atacama = 1 - smoothstep(0.2, 0.9, Math.hypot((lon + 69) / 3.2, (lat + 24) / 7));
  d = Math.max(d, atacama * 0.75);
  return d;
}

/**
 * Sample Terra Nova (New Earth) at equirectangular longitude/latitude degrees.
 * Domain-warped coastlines produce realistic fjords, peninsulas, bays, and islands!
 */
export function sampleEarthLonLat(lonDeg: number, latDeg: number): EarthSample {
  // Wrap longitude seamlessly -180..180
  let lon = ((lonDeg + 180) % 360 + 360) % 360 - 180;
  const lat = clamp(latDeg, -89.9, 89.9);
  const absLat = Math.abs(lat);

  // Seamless periodic multi-octave coastal warp
  const u = (lon + 180) / 360;
  const v = (90 - lat) / 180;
  const n1 = vnoise(u * 14, v * 7, 131, 14) - 0.5;
  const n2 = vnoise(u * 30, v * 15, 257, 30) - 0.5;
  const n3 = vnoise(u * 60, v * 30, 509, 60) - 0.5;
  const wLon = lon + n1 * 5.2 + n2 * 2.1 + n3 * 0.85;
  const wLat = lat + (vnoise(u * 14, v * 7, 389, 14) - 0.5) * 3.8 + (vnoise(u * 30, v * 15, 613, 30) - 0.5) * 1.4;

  // Evaluate signed distance across real continents
  let bestD = -999;
  let continent: EarthContinent = 'OCEAN';
  for (let i = 0; i < POLY_BOXES.length; i++) {
    const p = POLY_BOXES[i];
    if (wLon < p.minLon || wLon > p.maxLon || wLat < p.minLat || wLat > p.maxLat) continue;
    const d = polySDF(wLon, wLat, p.pts);
    if (d > bestD) {
      bestD = d;
      if (d > -0.1) continent = p.continent;
    }
  }

  // Antarctica along the southern polar cap
  const antLat = -66 + n1 * 5 + n2 * 2.5;
  const antD = antLat - lat;
  if (antD > bestD) {
    bestD = antD;
    if (antD > -0.1) continent = 'ANTARCTICA';
  }

  const isLand = bestD >= 0;
  const mtn = mountainFactor(lon, lat);
  const des = desertFactor(lon, lat);
  const moisture = clamp(0.55 + n1 * 0.65 - des * 0.7 + (absLat < 16 ? 0.35 : 0), 0, 1);
  const detail = 0.88 + (n2 + 0.5) * 0.16 + hash2(Math.floor(u * 512), Math.floor(v * 256), 99) * 0.08;

  if (!isLand) {
    // Deep ocean, mid ocean & glowing turquoise continental shelf
    const shelf = smoothstep(-5.8, -0.1, bestD);
    const trench = smoothstep(-28, -5.5, bestD);
    const arcticIce = lat > 76 + n1 * 6 + n2 * 3;
    if (arcticIce) {
      return {
        elev: -0.05,
        isLand: false,
        biome: 'snow',
        continent: 'OCEAN',
        country: 'axis',
        r: Math.round(205 * detail),
        g: Math.round(226 * detail),
        b: Math.round(244 * detail),
      };
    }
    let r = 9 + trench * 14 + shelf * 24;
    let g = 34 + trench * 28 + shelf * 76;
    let b = 78 + trench * 40 + shelf * 64;
    // Ocean bathymetry ridges
    const ridge = n1 * 10 + n2 * 5;
    r = clamp(Math.round(r + ridge * 0.4), 6, 255);
    g = clamp(Math.round(g + ridge * 0.7), 20, 255);
    b = clamp(Math.round(b + ridge), 52, 255);
    return {
      elev: clamp(bestD / 24, -1, -0.001),
      isLand: false,
      biome: shelf > 0.28 ? 'shelf' : trench > 0.45 ? 'ocean' : 'deep_ocean',
      continent: 'OCEAN',
      country: earthCountryFor(lon, lat, 'OCEAN'),
      r,
      g,
      b,
    };
  }

  const elev = clamp(bestD / 14 + mtn * 0.55 + n2 * 0.08, 0.01, 1);
  let biome: EarthBiome = 'grass';
  let r = 64;
  let g = 118;
  let b = 52;

  if (continent === 'ANTARCTICA' || continent === 'GREENLAND' || lat > 70 + n1 * 5) {
    biome = 'snow';
    r = 216;
    g = 232;
    b = 246;
  } else if (mtn > 0.62 || (mtn > 0.35 && elev > 0.72)) {
    biome = mtn > 0.78 ? 'snow' : 'mountain';
    if (biome === 'snow') {
      r = 220;
      g = 228;
      b = 238;
    } else {
      r = 122;
      g = 116;
      b = 108;
    }
  } else if (bestD < 0.75) {
    biome = 'beach';
    r = 204;
    g = 186;
    b = 136;
  } else if (des > 0.42) {
    biome = 'desert';
    r = 198 + Math.round(n1 * 28);
    g = 166 + Math.round(n1 * 22);
    b = 104 + Math.round(n1 * 18);
  } else if (absLat > 56) {
    biome = 'tundra';
    r = 102;
    g = 122;
    b = 98;
  } else if (absLat < 16 && moisture > 0.46) {
    biome = 'jungle';
    r = 32;
    g = 94;
    b = 38;
  } else if (moisture > 0.5) {
    biome = 'forest';
    r = 44;
    g = 106;
    b = 46;
  } else {
    biome = 'grass';
    r = 96;
    g = 132;
    b = 58;
  }

  // Subtle topographic relief shading
  const shade = 0.86 + elev * 0.24;
  return {
    elev,
    isLand: true,
    biome,
    continent,
    country: earthCountryFor(lon, lat, continent),
    r: clamp(Math.round(r * shade * detail), 0, 255),
    g: clamp(Math.round(g * shade * detail), 0, 255),
    b: clamp(Math.round(b * shade * detail), 0, 255),
  };
}

/**
 * Assign real-world Earth regions to Crimson Dusk + Wars sovereign factions!
 */
export function earthCountryFor(lon: number, lat: number, continent: EarthContinent): CountryId {
  if (continent === 'NORTH AMERICA') {
    if (lon < -104 && lat < 38) return 'cowboy';
    if (lat < 23) return 'cowboy';
    return 'ally';
  }
  if (continent === 'GREENLAND') return 'ally';
  if (continent === 'SOUTH AMERICA') {
    if (lat > -12 && lon > -76) return 'wild'; // Amazon jungle
    return 'cowboy';
  }
  if (continent === 'EUROPE') {
    if (lat < 45 && lon > 6 && lon < 28) return 'ancient'; // Rome / Greece
    return 'axis';
  }
  if (continent === 'ARABIA') return 'ancient';
  if (continent === 'AFRICA') {
    if (lat > 14) return 'ancient'; // Egypt / Carthage / North Africa
    return 'wild'; // Savanna & Congo beasts
  }
  if (continent === 'INDIA') return 'magic';
  if (continent === 'JAPAN') return 'magic'; // Samurai / Ninja / Mystics
  if (continent === 'ASIA') {
    if (lat > 50 && lon > 82) return 'demon'; // Siberia / Ashenheim volcanic north-east
    if (lon > 95 && lat < 46) return 'magic'; // East Asia / Vespera
    if (lon < 68) return 'ancient';
    return 'axis';
  }
  if (continent === 'AUSTRALIA' || continent === 'NEW ZEALAND') return 'alien'; // Xyra Dominion
  if (continent === 'ANTARCTICA') return 'demon';
  // Ocean defaults based on nearest longitude band
  if (lon < -30) return 'ally';
  if (lon < 45) return 'axis';
  if (lon < 110) return 'magic';
  return 'alien';
}

export function earthLonLatFromWorld(wx: number, wy: number, mapW: number, mapH: number): { lon: number; lat: number } {
  const u = clamp(wx / mapW, 0, 1);
  const v = clamp(wy / mapH, 0, 1);
  return {
    lon: (u - 0.5) * 360,
    lat: (0.5 - v) * 2 * 67.6,
  };
}

export function earthWorldFromLonLat(lon: number, lat: number, mapW: number, mapH: number): { x: number; y: number } {
  const u = clamp(lon / 360 + 0.5, 0.01, 0.99);
  const v = clamp(0.5 - lat / (2 * 67.6), 0.02, 0.98);
  return { x: u * mapW, y: v * mapH };
}

/**
 * Real-world Earth strategic capitals & landmarks for spawn, forts, camps, and extraction!
 */
export interface EarthLandmark {
  name: string;
  lon: number;
  lat: number;
  country: CountryId;
  col: string;
}

export const EARTH_LANDMARKS: readonly EarthLandmark[] = [
  { name: 'NEW YORK HQ', lon: -74, lat: 40.7, country: 'ally', col: '#2dd4bf' },
  { name: 'TEXAS FRONTIER', lon: -99, lat: 31, country: 'cowboy', col: '#e6a23c' },
  { name: 'AMAZON BASIN', lon: -62, lat: -6, country: 'wild', col: '#eab308' },
  { name: 'ANDES PASS', lon: -70, lat: -28, country: 'cowboy', col: '#e6a23c' },
  { name: 'BERLIN CITADEL', lon: 13.4, lat: 52.5, country: 'axis', col: '#e1494f' },
  { name: 'ROME COLOSSEUM', lon: 12.5, lat: 41.9, country: 'ancient', col: '#38bdf8' },
  { name: 'GIZA PYRAMIDS', lon: 31.2, lat: 30, country: 'ancient', col: '#38bdf8' },
  { name: 'SERENGETI', lon: 34.8, lat: -3, country: 'wild', col: '#eab308' },
  { name: 'DELHI FORT', lon: 77.2, lat: 28.6, country: 'magic', col: '#a855f7' },
  { name: 'KYOTO SHRINE', lon: 135.8, lat: 35, country: 'magic', col: '#a855f7' },
  { name: 'SYDNEY CRATER', lon: 151.2, lat: -33.8, country: 'alien', col: '#d946ef' },
  { name: 'SIBERIA RIFT', lon: 128, lat: 61, country: 'demon', col: '#dc2626' },
];

/**
 * Continent quick-jump presets for the interactive 3D Earth Globe Atlas!
 */
export const EARTH_CONTINENT_PINS: ReadonlyArray<{ name: string; lon: number; lat: number; col: string }> = [
  { name: 'N. AMERICA', lon: -98, lat: 40, col: '#2dd4bf' },
  { name: 'S. AMERICA', lon: -60, lat: -18, col: '#e6a23c' },
  { name: 'EUROPE', lon: 14, lat: 50, col: '#e1494f' },
  { name: 'AFRICA', lon: 22, lat: 4, col: '#eab308' },
  { name: 'ASIA', lon: 94, lat: 38, col: '#a855f7' },
  { name: 'INDIA', lon: 78, lat: 21, col: '#c084fc' },
  { name: 'JAPAN', lon: 138, lat: 36, col: '#fb7185' },
  { name: 'AUSTRALIA', lon: 134, lat: -25, col: '#d946ef' },
];

/**
 * Trans-continental land causeways so players & armies can travel across real Earth oceans on foot!
 */
export const EARTH_CAUSEWAYS: ReadonlyArray<{ a: Pt; b: Pt; name: string }> = [
  { a: [-56, 48], b: [-6, 52], name: 'ATLANTIC BRIDGE' },
  { a: [-6, 36], b: [-6, 34], name: 'GIBRALTAR' },
  { a: [104, 1], b: [115, -8], name: 'SUNDA BRIDGE' },
  { a: [116, -8], b: [128, -14], name: 'TIMOR CAUSEWAY' },
  { a: [129, 35], b: [132, 34], name: 'TSUSHIMA' },
  { a: [-168, 66], b: [170, 66], name: 'BERING STRAIT' },
  { a: [40, -16], b: [45, -18], name: 'MADAGASCAR' },
];

export function isOnEarthCauseway(lon: number, lat: number): boolean {
  for (let i = 0; i < EARTH_CAUSEWAYS.length; i++) {
    const c = EARTH_CAUSEWAYS[i];
    // Handle Bering Strait wrap
    if (Math.abs(c.a[0] - c.b[0]) > 180) {
      if (Math.abs(lat - c.a[1]) < 1.8 && (lon <= -166 || lon >= 166)) return true;
      continue;
    }
    if (distToSeg(lon, lat, c.a[0], c.a[1], c.b[0], c.b[1]) < 1.45) return true;
  }
  return false;
}
