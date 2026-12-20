import { clamp, hash2, mkCanvas, mulberry32, pick, rand, smoothstep, TAU, vnoise } from './util';

export const MAP_W = 6144;
export const MAP_H = 4096;
export const CELL = 64;
export const COLS = MAP_W / CELL;
export const ROWS = MAP_H / CELL;
export const CHUNK = 512;
export const CH_X = Math.ceil(MAP_W / CHUNK);
export const CH_Y = Math.ceil(MAP_H / CHUNK);
/** vertical projection factor for height in the oblique top-down view */
export const PROJ = 0.62;
export const WALL_T = 22;

export const T = { GRASS: 0, DIRT: 1, ROAD: 2, SIDEWALK: 3, WOOD: 4, TILE: 5, CONCRETE: 6, PATH: 7 } as const;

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
  | 'tree';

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
  terrain = new Uint8Array(COLS * ROWS);
  obstacles: Obstacle[] = [];
  lights: Light[] = [];
  buildings: Rect[] = [];
  lootSpots: { x: number; y: number }[] = [];
  chunks: HTMLCanvasElement[] = [];
  minimap!: HTMLCanvasElement;
  treeSprites: HTMLCanvasElement[] = [];
  spawn = { x: 1120, y: 3680 };
  extract = { x: 5568, y: 544, r: 92 };
  private grid = new Map<number, Obstacle[]>();
  private qid = 1;
  private nextId = 1;
  private rng = mulberry32(90210);

  constructor() {
    this.generate();
  }

  // ------------------------------------------------------------ spatial
  private bucket(gx: number, gy: number) {
    return gy * 1000 + gx;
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
    for (let i = 0; i < 80; i++) {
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

  private addLight(x: number, y: number, r: number, col: string, flick: number, kind: 'fire' | 'lamp') {
    this.lights.push({ x, y, r, col, flick, kind });
  }

  private generate() {
    const rng = this.rng;
    // --- terrain base
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        this.terrain[r * COLS + c] = vnoise(c * 0.17, r * 0.17, 5) > 0.67 ? T.DIRT : T.GRASS;
      }
    this.setCells(15, 31, 13, 7, T.DIRT); // west farm field
    this.setCells(12, 48, 15, 11, T.DIRT); // south camp clearing
    // 2 major horizontal boulevards + 2 major vertical avenues (full 4-quadrant town!)
    for (const roadRow of [19, 43]) {
      for (let c = 0; c < COLS; c++) {
        this.setCells(c, roadRow - 1, 1, 1, T.SIDEWALK);
        this.setCells(c, roadRow + 2, 1, 1, T.SIDEWALK);
      }
      this.setCells(0, roadRow, COLS, 2, T.ROAD);
    }
    for (const roadCol of [29, 63]) {
      for (let r = 0; r < ROWS; r++) {
        this.setCells(roadCol - 1, r, 1, 1, T.SIDEWALK);
        this.setCells(roadCol + 2, r, 1, 1, T.SIDEWALK);
      }
      this.setCells(roadCol, 0, 2, ROWS, T.ROAD);
    }
    // industrial yards + expanded port + extraction helipad
    this.setCells(39, 30, 20, 10, T.CONCRETE);
    this.setCells(68, 25, 22, 15, T.CONCRETE);
    this.setCells(68, 47, 20, 12, T.CONCRETE);
    this.setCells(83, 4, 8, 8, T.CONCRETE);

    // dirt paths linking outskirts & camp to boulevards
    this.path([[1120, 3680], [1120, 2880]], 2);
    this.path([[1120, 3680], [1920, 3600], [1920, 2900]], 2);
    this.path([[1024, 2330], [1024, 1420]], 2);
    this.path([[608, 600], [620, 900], [900, 1150], [1000, 1300]], 2);
    this.path([[4100, 640], [4700, 700], [5380, 820], [5568, 760]], 2);
    this.path([[1984, 1420], [2000, 2000], [2300, 2260], [2680, 2280]], 2);
    this.path([[4100, 2800], [4100, 3450], [4600, 3600]], 2);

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
      { kinds: ['crate', 'barrel', 'counter'], n: 3 }, 3); // helipad guardhouse

    // --- extraction pad fence & military gate (NE quadrant)
    const px0 = 83 * CELL;
    const px1 = 91 * CELL;
    const py0 = 4 * CELL;
    const py1 = 12 * CELL;
    this.fenceLine(px0, py0, px1, py0);
    this.fenceLine(px0, py1, px1, py1, [[5480, 5650]]);
    this.fenceLine(px0, py0, px0, py1, [[480, 600]]);
    this.fenceLine(px1, py0, px1, py1);
    this.addRect('barrier', 5430, py1 + 20, 70, 24, 20, '#a6a6a0', '#7b7b76');
    this.addRect('barrier', 5640, py1 + 20, 70, 24, 20, '#a6a6a0', '#7b7b76');
    this.addRect('barrier', px0 - 34, 610, 24, 70, 20, '#a6a6a0', '#7b7b76');

    // --- farm fences
    this.fenceLine(15 * CELL, 31 * CELL, 28 * CELL, 31 * CELL, [[960, 1150], [1500, 1620]]);
    this.fenceLine(28 * CELL, 31 * CELL, 28 * CELL, 38 * CELL);

    // --- road ends: barricades across all 4 boulevards/avenues
    const roadYs = [19 * CELL + 20, 43 * CELL + 20];
    const roadXs = [29 * CELL + 10, 63 * CELL + 10];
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

    // --- cars on all 4 roads (54 wrecked/abandoned vehicles)
    for (let i = 0; i < 54; i++) {
      const horiz = Math.random() < 0.55;
      if (horiz) {
        const x = rand(220, MAP_W - 320);
        if (Math.abs(x - 1920) < 240 || Math.abs(x - 4096) < 240) continue;
        const baseY = pick([19 * CELL, 43 * CELL]);
        const y = baseY + pick([10, 76]) + rand(-5, 5);
        this.addCar(x, y, true);
      } else {
        const y = rand(220, MAP_H - 320);
        if (Math.abs(y - 1280) < 240 || Math.abs(y - 2816) < 240) continue;
        const baseX = pick([29 * CELL, 63 * CELL]);
        const x = baseX + pick([12, 80]) + rand(-5, 5);
        this.addCar(x, y, false);
      }
    }
    // intersection wrecks
    this.addCar(1790, 1180, true);
    this.addCar(2010, 1350, false);
    this.addCar(3980, 2720, true);
    this.addCar(4180, 2880, false);

    // --- street lamps lining all boulevards & avenues
    for (const ry of [19 * CELL, 43 * CELL]) {
      for (let x = 260; x < MAP_W - 200; x += 360) {
        if (Math.abs(x - 1920) < 130 || Math.abs(x - 4096) < 130) continue;
        this.addLamp(x + rand(-20, 20), ry - 30);
        this.addLamp(x + rand(-20, 20), ry + 162);
      }
    }
    for (const rx of [29 * CELL, 63 * CELL]) {
      for (let y = 260; y < MAP_H - 200; y += 380) {
        if (Math.abs(y - 1280) < 160 || Math.abs(y - 2816) < 160) continue;
        this.addLamp(rx - 32, y + rand(-20, 20));
        this.addLamp(rx + 160, y + rand(-20, 20));
      }
    }

    // --- campfires across the sprawling town
    for (const [fx, fy] of [[1200, 3640], [5450, 720], [660, 640], [3460, 2500], [4920, 3120], [2620, 3550]]) {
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
    this.addRect('crate', 1236, 3610, 38, 38, 24, '#9a7647', '#6f5230');
    this.addRect('crate', 1160, 3720, 38, 38, 24, '#9a7647', '#6f5230');
    this.addBarrel(1262, 3710);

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

    // --- rocks
    for (let i = 0; i < 120; i++) {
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

    // --- trees
    for (let y = 40; y < MAP_H - 20; y += 68) {
      for (let x = 40; x < MAP_W - 20; x += 68) {
        const tx = x + rand(-26, 26);
        const ty = y + rand(-26, 26);
        const border = Math.min(tx, ty, MAP_W - tx, MAP_H - ty);
        let p: number;
        if (border < 150) p = 0.95;
        else {
          const n = vnoise(tx / 420, ty / 420, 21);
          p = n > 0.58 ? 0.6 : n > 0.5 ? 0.14 : 0.025;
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
          canopy: rand(52, 84),
        });
      }
    }

    // --- visuals
    this.makeTreeSprites();
    this.buildGround();
    this.buildMinimap();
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
    const grass = noiseTex(256, [56, 86, 38], 30, 18, 16, 1);
    const g = grass.canvas.getContext('2d')!;
    const rng = mulberry32(77);
    for (let i = 0; i < 1700; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const a = -Math.PI / 2 + (rng() - 0.5) * 1.2;
      const len = 3 + rng() * 5;
      g.strokeStyle = rng() < 0.5 ? 'rgba(30,60,20,0.5)' : 'rgba(130,170,70,0.35)';
      g.lineWidth = 1;
      for (const ox of [-256, 0, 256])
        for (const oy of [-256, 0, 256]) {
          if (ox !== 0 && x > 12 && x < 244) continue;
          if (oy !== 0 && y > 12 && y < 244) continue;
          g.beginPath();
          g.moveTo(x + ox, y + oy);
          g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
          g.stroke();
        }
    }
    const dirt = noiseTex(256, [104, 80, 56], 28, 18, 18, 2);
    const road = noiseTex(256, [52, 53, 57], 10, 9, 15, 3);
    const rg = road.canvas.getContext('2d')!;
    for (let i = 0; i < 500; i++) {
      rg.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.12)';
      rg.fillRect(rng() * 256, rng() * 256, 2, 2);
    }
    const side = noiseTex(256, [126, 124, 118], 12, 9, 10, 4);
    const sg = side.canvas.getContext('2d')!;
    sg.strokeStyle = 'rgba(0,0,0,0.3)';
    sg.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 32) {
      sg.beginPath();
      sg.moveTo(i, 0);
      sg.lineTo(i, 256);
      sg.moveTo(0, i);
      sg.lineTo(256, i);
      sg.stroke();
    }
    const conc = noiseTex(256, [104, 104, 100], 14, 12, 12, 5);
    const cg = conc.canvas.getContext('2d')!;
    cg.strokeStyle = 'rgba(0,0,0,0.35)';
    cg.lineWidth = 2;
    for (let i = 0; i <= 256; i += 128) {
      cg.beginPath();
      cg.moveTo(i, 0);
      cg.lineTo(i, 256);
      cg.moveTo(0, i);
      cg.lineTo(256, i);
      cg.stroke();
    }
    const wood = noiseTex(256, [116, 82, 50], 14, 10, 10, 6);
    const wg = wood.canvas.getContext('2d')!;
    for (let row = 0; row < 16; row++) {
      const y = row * 16;
      wg.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,220,170'},${0.05 + rng() * 0.08})`;
      wg.fillRect(0, y, 256, 16);
      wg.fillStyle = 'rgba(0,0,0,0.45)';
      wg.fillRect(0, y, 256, 1.5);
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
    const tex = this.makeTextures();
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

    for (let cy = 0; cy < CH_Y; cy++) {
      for (let cx = 0; cx < CH_X; cx++) {
        const cv = mkCanvas(CHUNK, CHUNK);
        const ctx = cv.getContext('2d')!;
        const ox = cx * CHUNK;
        const oy = cy * CHUNK;
        for (let y = 0; y < CHUNK; y += 256)
          for (let x = 0; x < CHUNK; x += 256) ctx.drawImage(tex.grass.canvas, x, y);

        // dirt blend via soft mask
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

        // crisp terrain cells
        const c0 = cx * 8;
        const r0 = cy * 8;
        for (let r = r0; r < Math.min(r0 + 8, ROWS); r++)
          for (let c = c0; c < Math.min(c0 + 8, COLS); c++) {
            const t = this.terrain[r * COLS + c];
            const tx = cellTex[t];
            if (!tx) continue;
            ctx.drawImage(tx.canvas, (c * CELL) % 256, (r * CELL) % 256, CELL, CELL, c * CELL - ox, r * CELL - oy, CELL, CELL);
            // edges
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

        // world-space decorations
        ctx.save();
        ctx.translate(-ox, -oy);
        this.paintMarkings(ctx, ox, oy);
        const r2 = mulberry32(cx * 977 + cy * 131 + 5);
        for (let i = 0; i < 420; i++) {
          const x = ox + r2() * CHUNK;
          const y = oy + r2() * CHUNK;
          const t = this.terrainAt(x, y);
          if (t === T.GRASS) {
            const k = r2();
            if (k < 0.55) {
              ctx.strokeStyle = 'rgba(25,55,18,0.55)';
              ctx.lineWidth = 1.2;
              for (let b = 0; b < 4; b++) {
                const a = -Math.PI / 2 + (r2() - 0.5) * 1.6;
                ctx.beginPath();
                ctx.moveTo(x + b * 1.5, y);
                ctx.lineTo(x + b * 1.5 + Math.cos(a) * 7, y + Math.sin(a) * 7);
                ctx.stroke();
              }
            } else if (k < 0.62) {
              ctx.fillStyle = pick(['#e8e4c8', '#e0c04a', '#c26a8a', '#d8d8f0']);
              ctx.beginPath();
              ctx.arc(x, y, 1.6, 0, TAU);
              ctx.fill();
            } else if (k < 0.75) {
              ctx.fillStyle = 'rgba(70,52,30,0.55)';
              ctx.beginPath();
              ctx.ellipse(x, y, 3, 1.6, r2() * 3, 0, TAU);
              ctx.fill();
            } else {
              ctx.fillStyle = 'rgba(20,40,12,0.15)';
              ctx.beginPath();
              ctx.arc(x, y, 6 + r2() * 12, 0, TAU);
              ctx.fill();
            }
          } else if (t === T.DIRT || t === T.PATH) {
            ctx.fillStyle = r2() < 0.5 ? 'rgba(60,44,30,0.6)' : 'rgba(170,150,120,0.5)';
            ctx.beginPath();
            ctx.ellipse(x, y, 1 + r2() * 2.4, 0.8 + r2() * 1.6, r2() * 3, 0, TAU);
            ctx.fill();
          } else if (t === T.ROAD || t === T.SIDEWALK || t === T.CONCRETE) {
            const k = r2();
            if (k < 0.3) {
              ctx.strokeStyle = 'rgba(0,0,0,0.35)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x, y);
              let cxx = x;
              let cyy = y;
              for (let s = 0; s < 4; s++) {
                cxx += (r2() - 0.4) * 14;
                cyy += (r2() - 0.5) * 14;
                ctx.lineTo(cxx, cyy);
              }
              ctx.stroke();
            } else if (k < 0.45) {
              ctx.fillStyle = 'rgba(10,10,10,0.18)';
              ctx.beginPath();
              ctx.ellipse(x, y, 6 + r2() * 12, 4 + r2() * 8, r2() * 3, 0, TAU);
              ctx.fill();
            } else if (k < 0.5) {
              ctx.fillStyle = pick(['rgba(120,90,40,0.6)', 'rgba(90,70,30,0.6)']);
              ctx.beginPath();
              ctx.ellipse(x, y, 3, 1.8, r2() * 3, 0, TAU);
              ctx.fill();
            }
          }
        }
        ctx.restore();
        this.chunks.push(cv);
      }
    }
  }

  private paintMarkings(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
    const inChunk = (x0: number, y0: number, x1: number, y1: number) => x1 > ox && x0 < ox + CHUNK && y1 > oy && y0 < oy + CHUNK;
    const hRoadCenters = [20 * CELL, 44 * CELL];
    const vRoadCenters = [30 * CELL, 64 * CELL];
    // dashed centre lines
    ctx.fillStyle = 'rgba(214,176,48,0.8)';
    for (const ry of hRoadCenters) {
      for (let x = 0; x < MAP_W; x += 90) {
        if (vRoadCenters.some((vx) => Math.abs(x - vx) < 180)) continue;
        if (inChunk(x, ry - 3, x + 48, ry + 3)) ctx.fillRect(x, ry - 3, 48, 5);
      }
    }
    for (const vx of vRoadCenters) {
      for (let y = 0; y < MAP_H; y += 90) {
        if (hRoadCenters.some((ry) => Math.abs(y - ry) < 160)) continue;
        if (inChunk(vx - 3, y, vx + 3, y + 48)) ctx.fillRect(vx - 3, y, 5, 48);
      }
    }
    // crosswalks at all 4 intersections
    ctx.fillStyle = 'rgba(225,225,215,0.7)';
    for (const vx of vRoadCenters) {
      for (const ry of hRoadCenters) {
        for (let i = 0; i < 9; i++) {
          const sx = vx - 60 + i * 14;
          if (inChunk(sx, ry - 124, sx + 10, ry - 66)) ctx.fillRect(sx + 2, ry - 120, 9, 52);
          if (inChunk(sx, ry + 66, sx + 10, ry + 124)) ctx.fillRect(sx + 2, ry + 70, 9, 52);
        }
      }
    }
    // edge lines
    ctx.fillStyle = 'rgba(220,220,210,0.35)';
    for (const ry of hRoadCenters) {
      for (let x = 0; x < MAP_W; x += 60) {
        if (vRoadCenters.some((vx) => Math.abs(x - vx) < 140)) continue;
        if (inChunk(x, ry - 58, x + 40, ry - 55)) ctx.fillRect(x, ry - 58, 40, 3);
        if (inChunk(x, ry + 55, x + 40, ry + 58)) ctx.fillRect(x, ry + 55, 40, 3);
      }
    }
    // helipad centered on extraction pad
    const e = this.extract;
    const padX0 = 83 * CELL;
    const padY0 = 4 * CELL;
    const padX1 = 91 * CELL;
    const padY1 = 12 * CELL;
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
    const S = 16;
    const c = mkCanvas(MAP_W / S, MAP_H / S);
    const ctx = c.getContext('2d')!;
    const col: Record<number, string> = {
      [T.GRASS]: '#2f4a26',
      [T.DIRT]: '#5a4630',
      [T.PATH]: '#6b5a40',
      [T.ROAD]: '#3b3c40',
      [T.SIDEWALK]: '#6b6a64',
      [T.WOOD]: '#6a4c2e',
      [T.TILE]: '#8e908c',
      [T.CONCRETE]: '#686864',
    };
    for (let r = 0; r < ROWS; r++)
      for (let cc = 0; cc < COLS; cc++) {
        ctx.fillStyle = col[this.terrain[r * COLS + cc]];
        ctx.fillRect((cc * CELL) / S, (r * CELL) / S, CELL / S, CELL / S);
      }
    for (const o of this.obstacles) {
      if (o.kind === 'tree') {
        ctx.fillStyle = 'rgba(20,50,20,0.85)';
        ctx.beginPath();
        ctx.arc(o.x / S, o.y / S, 2.6, 0, TAU);
        ctx.fill();
      } else if (o.kind === 'wall') {
        ctx.fillStyle = '#16171a';
        ctx.fillRect(o.x / S, o.y / S, Math.max(1, o.w / S), Math.max(1, o.h / S));
      } else if (o.kind === 'car') {
        ctx.fillStyle = '#222';
        ctx.fillRect(o.x / S, o.y / S, o.w / S, o.h / S);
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
