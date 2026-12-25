import type { Game } from './engine';
import { WG, WCOLS, WROWS } from './blood';
import { BOMB_SPECS, type BombKind, type Enemy, type Pickup, type SeveredPart } from './types';
import { CELL, COLS, MAP_H, MAP_W, T, type Obstacle } from './world';
import { angDiff, clamp, hash2, lerp, mkCanvas, mulberry32, TAU } from './util';

const EYE_H = 50;
const HALF_FOV = (38 * Math.PI) / 180;
const HALF_TAN = Math.tan(HALF_FOV);
const MAX_DIST = 960;
const MIN_Z = 4;

interface Seg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dx: number;
  dy: number;
  len: number;
  topZ: number;
  botZ: number;
  full: boolean;
  isFence: boolean;
  shade: number;
  tex: HTMLCanvasElement;
  tint: string;
  obs: Obstacle;
  horiz: boolean;
}

interface Hit {
  d: number;
  u: number;
  seg: Seg;
}

interface DynLight {
  x: number;
  y: number;
  r: number;
  cr: number;
  cg: number;
  cb: number;
  strength: number;
}

interface SpriteItem {
  d: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

function parseRgb(col: string): [number, number, number] {
  if (col.includes(',')) {
    const parts = col.split(',').map((s) => parseInt(s.trim(), 10));
    return [parts[0] || 255, parts[1] || 200, parts[2] || 140];
  }
  const h = col.replace('#', '');
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  if (h.length === 6) {
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  return [120, 120, 120];
}

function packAbgr(r: number, g: number, b: number, a = 255): number {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function heightFor(o: Obstacle): number {
  switch (o.kind) {
    case 'wall':
      return o.height * 2.45;
    case 'container':
      return o.height * 2.2;
    case 'shelf':
      return o.height * 2.0;
    case 'fence':
      return 64;
    case 'car':
      return 44;
    case 'dumpster':
      return 42;
    case 'crate':
      return Math.max(30, o.height * 1.9);
    case 'counter':
    case 'table':
      return 30;
    case 'barrier':
      return 32;
    case 'bed':
    case 'sofa':
      return 24;
    case 'barrel':
      return 32;
    case 'pump':
      return 52;
    case 'siren':
      return 140;
    case 'fire':
      return 30;
    case 'rock':
      return Math.max(20, o.r * 1.15);
    case 'tree':
      return 112;
    case 'lamp':
      return 128;
    case 'flag':
      return 150;
    case 'tank':
      return 56;
    case 'tent':
      return 62;
    case 'truck':
      return 52;
    case 'watchtower':
      return 160;
    case 'radar':
      return 112;
    default:
      return o.height * 2;
  }
}

export class FpsRenderer {
  private floorCv = mkCanvas(240, 135);
  private floorCtx = this.floorCv.getContext('2d')!;
  private floorImg: ImageData;
  private floorU32: Uint32Array;
  private texMap: Record<string, HTMLCanvasElement> = {};
  private floorTiles: Uint32Array[] = [];
  private stars: { a: number; elev: number; s: number; tw: number }[] = [];
  private skyline: { a: number; w: number; h: number }[] = [];
  private obsBuf: Obstacle[] = [];
  private wallZ = new Float32Array(1);
  private coverZ = new Float32Array(1);
  private coverTopY = new Float32Array(1);

  constructor() {
    this.floorImg = this.floorCtx.createImageData(this.floorCv.width, this.floorCv.height);
    this.floorU32 = new Uint32Array(this.floorImg.data.buffer);
    this.buildTextures();
    this.buildFloorTiles();
    this.buildSkyProps();
  }

  private buildSkyProps() {
    const rng = mulberry32(42077);
    for (let i = 0; i < 110; i++) {
      this.stars.push({
        a: rng() * TAU - Math.PI,
        elev: 0.06 + rng() * 0.48,
        s: rng() < 0.18 ? 2 : 1,
        tw: rng() * TAU,
      });
    }
    let a = -Math.PI;
    while (a < Math.PI) {
      const w = 0.05 + rng() * 0.11;
      const h = 0.04 + (rng() < 0.3 ? rng() * 0.13 : rng() * 0.06);
      this.skyline.push({ a, w, h });
      a += w * (0.72 + rng() * 0.45);
    }
  }

  private buildFloorTiles() {
    // Indexed by T.* (0..7)
    const specs: Array<{ base: [number, number, number]; fn: (x: number, y: number, n: number) => [number, number, number] }> = [
      // GRASS
      {
        base: [36, 48, 28],
        fn: (x, y, n) => {
          const blade = (x * 7 + y * 13) % 5 === 0 ? 8 : 0;
          return [32 + n * 16, 46 + n * 20 + blade, 24 + n * 10];
        },
      },
      // DIRT
      {
        base: [70, 54, 38],
        fn: (_x, _y, n) => [66 + n * 24, 50 + n * 18, 35 + n * 14],
      },
      // ROAD
      {
        base: [38, 40, 44],
        fn: (x, y, n) => {
          const speck = hash2(x, y, 5) > 0.92 ? 12 : 0;
          const stripe = y >= 14 && y <= 17 && x < 18 ? 28 : 0;
          return [36 + n * 12 + speck + stripe, 38 + n * 12 + speck + stripe * 0.85, 42 + n * 12 + speck + stripe * 0.25];
        },
      },
      // SIDEWALK
      {
        base: [96, 94, 88],
        fn: (x, y, n) => {
          const seam = x === 0 || y === 0 || y === 16 ? -24 : 0;
          return [90 + n * 16 + seam, 88 + n * 15 + seam, 82 + n * 14 + seam];
        },
      },
      // WOOD
      {
        base: [86, 62, 42],
        fn: (x, y, n) => {
          const seam = y % 8 === 0 || (x + Math.floor(y / 8) * 11) % 32 === 0 ? -24 : 0;
          const grain = Math.sin(x * 0.45 + y * 0.1) * 5;
          return [84 + n * 14 + seam + grain, 60 + n * 11 + seam + grain * 0.7, 40 + n * 9 + seam + grain * 0.4];
        },
      },
      // TILE
      {
        base: [108, 110, 106],
        fn: (x, y, n) => {
          const checker = ((x >> 4) + (y >> 4)) & 1 ? -14 : 8;
          const grout = x % 16 === 0 || y % 16 === 0 ? -34 : 0;
          return [102 + checker + grout + n * 10, 104 + checker + grout + n * 10, 100 + checker + grout + n * 10];
        },
      },
      // CONCRETE
      {
        base: [78, 80, 82],
        fn: (x, y, n) => {
          const seam = x === 0 || y === 0 ? -16 : 0;
          return [74 + n * 18 + seam, 76 + n * 18 + seam, 78 + n * 18 + seam];
        },
      },
      // PATH
      {
        base: [94, 80, 60],
        fn: (_x, _y, n) => [88 + n * 22, 74 + n * 18, 54 + n * 15],
      },
    ];
    for (let t = 0; t < specs.length; t++) {
      const arr = new Uint32Array(32 * 32);
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const n = hash2(x, y, t * 31 + 3) - 0.5;
          const [r, g, b] = specs[t].fn(x, y, n);
          arr[y * 32 + x] = packAbgr(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255));
        }
      }
      this.floorTiles.push(arr);
    }
  }

  private mkTex(draw: (ctx: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
    const s = 64;
    const c = mkCanvas(s, s);
    draw(c.getContext('2d')!, s);
    return c;
  }

  private buildTextures() {
    // Brick wall
    this.texMap.wall0 = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#5c342e';
      ctx.fillRect(0, 0, s, s);
      for (let row = 0; row < 8; row++) {
        const y = row * 8;
        const off = (row % 2) * 8;
        for (let col = -1; col < 5; col++) {
          const x = col * 16 + off;
          const v = (hash2(col + 10, row, 1) - 0.5) * 28;
          ctx.fillStyle = `rgb(${clamp(112 + v, 50, 150)},${clamp(62 + v * 0.6, 30, 95)},${clamp(52 + v * 0.5, 25, 85)})`;
          ctx.fillRect(x + 1, y + 1, 14, 6);
        }
      }
      this.addGrime(ctx, s);
    });
    // Plaster / concrete wall
    this.texMap.wall1 = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#8b857b';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const v = (hash2(x, y, 19) - 0.5) * 24;
          ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 245 : 0},${Math.abs(v) / 140})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 31, s, 2);
      ctx.fillRect(0, s - 6, s, 6);
      this.addGrime(ctx, s);
    });
    // Wood siding wall
    this.texMap.wall2 = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#6c5038';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 8) {
        const v = (hash2(x, 3, 7) - 0.5) * 22;
        ctx.fillStyle = `rgb(${clamp(108 + v, 60, 150)},${clamp(80 + v * 0.8, 40, 120)},${clamp(56 + v * 0.6, 28, 90)})`;
        ctx.fillRect(x, 0, 7, s);
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(x + 7, 0, 1, s);
      }
      this.addGrime(ctx, s);
    });
    // Corrugated metal wall
    this.texMap.wall3 = this.mkTex((ctx, s) => {
      for (let x = 0; x < s; x++) {
        const wave = Math.sin((x / 6) * TAU) * 18;
        ctx.fillStyle = `rgb(${clamp(92 + wave, 50, 130)},${clamp(98 + wave, 54, 136)},${clamp(104 + wave, 58, 144)})`;
        ctx.fillRect(x, 0, 1, s);
      }
      this.addGrime(ctx, s);
    });
    // Crate
    this.texMap.crate = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#8b6840';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 8) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y, s, 1);
      }
      ctx.strokeStyle = '#5a4024';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, s - 6, s - 6);
      ctx.beginPath();
      ctx.moveTo(4, 4);
      ctx.lineTo(s - 4, s - 4);
      ctx.moveTo(s - 4, 4);
      ctx.lineTo(4, s - 4);
      ctx.stroke();
    });
    // Container
    this.texMap.container = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#5c7282';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 8) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, 0, 3, s);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 3, 0, 2, s);
      }
      this.addGrime(ctx, s);
    });
    // Car body
    this.texMap.car = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#6b7078';
      ctx.fillRect(0, 0, s, s);
      // roof line & tinted windows
      ctx.fillStyle = '#18222d';
      ctx.fillRect(8, 8, s - 16, 20);
      ctx.fillStyle = 'rgba(180,210,235,0.2)';
      ctx.fillRect(10, 10, s - 24, 5);
      // door seam
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(s / 2, 28, 2, s - 30);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, 30, s, 2);
      // trim & tire dark bottom
      ctx.fillStyle = '#161618';
      ctx.fillRect(0, s - 10, s, 10);
      // headlights/tail accents
      ctx.fillStyle = 'rgba(240,220,160,0.55)';
      ctx.fillRect(0, 36, 4, 8);
      ctx.fillStyle = 'rgba(210,40,30,0.7)';
      ctx.fillRect(s - 4, 36, 4, 8);
    });
    // Barrier
    this.texMap.barrier = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#8b8a84';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#b43428';
      for (let x = 0; x < s; x += 16) ctx.fillRect(x, 6, 8, 12);
      ctx.fillStyle = '#dcd9cf';
      for (let x = 8; x < s; x += 16) ctx.fillRect(x, 6, 8, 12);
      this.addGrime(ctx, s);
    });
    // Shelf
    this.texMap.shelf = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#3c342e';
      ctx.fillRect(0, 0, s, s);
      const colors = ['#a84038', '#428868', '#3c74a8', '#c8a840', '#8c5898', '#c8c4bc'];
      for (let row = 0; row < 4; row++) {
        const y = row * 16;
        ctx.fillStyle = '#5e4c3a';
        ctx.fillRect(0, y + 13, s, 3);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = colors[(row * 5 + i * 3) % colors.length];
          ctx.fillRect(3 + i * 10, y + 3 + (i % 2) * 2, 7, 10 - (i % 2) * 2);
        }
      }
    });
    // Fence (chain-link with transparency)
    this.texMap.fence = this.mkTex((ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(155,165,175,0.68)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = -s; i < s * 2; i += 10) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.moveTo(i, s);
        ctx.lineTo(i + s, 0);
      }
      ctx.stroke();
      ctx.fillStyle = '#687078';
      ctx.fillRect(0, 0, s, 4);
      ctx.fillRect(0, 0, 3, s);
      ctx.fillRect(s - 3, 0, 3, s);
    });
    // Generic prop
    this.texMap.prop = this.mkTex((ctx, s) => {
      ctx.fillStyle = '#787874';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, 0, s, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, s - 8, s, 8);
      this.addGrime(ctx, s);
    });
  }

  private addGrime(ctx: CanvasRenderingContext2D, s: number) {
    const gr = ctx.createLinearGradient(0, s * 0.55, 0, s);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(12,8,8,0.48)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(0, 0, s, 2);
  }

  private texFor(o: Obstacle): HTMLCanvasElement {
    switch (o.kind) {
      case 'wall':
        return this.texMap[`wall${o.variant % 4}`] || this.texMap.wall1;
      case 'crate':
        return this.texMap.crate;
      case 'container':
        return this.texMap.container;
      case 'car':
        return this.texMap.car;
      case 'barrier':
        return this.texMap.barrier;
      case 'shelf':
        return this.texMap.shelf;
      case 'fence':
        return this.texMap.fence;
      default:
        return this.texMap.prop;
    }
  }

  private buildSegments(g: Game, px: number, py: number): Seg[] {
    const segs: Seg[] = [];
    const obs = g.world.queryRect(px - MAX_DIST, py - MAX_DIST, px + MAX_DIST, py + MAX_DIST, this.obsBuf);
    for (const o of obs) {
      if (!o.solid || o.circle) continue;
      const topZ = heightFor(o);
      const tex = this.texFor(o);
      const full = (o.kind === 'wall' && topZ >= 68) || (o.kind === 'container' && topZ >= 64);
      const isFence = o.kind === 'fence';
      const x0 = o.x;
      const y0 = o.y;
      const x1 = o.x + o.w;
      const y1 = o.y + o.h;
      const tint = o.kind === 'wall' && o.variant === 0 ? '' : o.c2;

      // Top face (normal 0, -1): visible if py < y0
      if (py < y0) {
        segs.push({ x0, y0, x1, y1: y0, dx: o.w, dy: 0, len: o.w, topZ, botZ: 0, full, isFence, shade: 0.94, tex, tint, obs: o, horiz: true });
      }
      // Bottom face (normal 0, +1): visible if py > y1
      if (py > y1) {
        segs.push({ x0: x1, y0: y1, x1: x0, y1, dx: -o.w, dy: 0, len: o.w, topZ, botZ: 0, full, isFence, shade: 1.0, tex, tint, obs: o, horiz: true });
      }
      // Left face (normal -1, 0): visible if px < x0
      if (px < x0) {
        segs.push({ x0, y0: y1, x1: x0, y1: y0, dx: 0, dy: -o.h, len: o.h, topZ, botZ: 0, full, isFence, shade: 0.78, tex, tint, obs: o, horiz: false });
      }
      // Right face (normal +1, 0): visible if px > x1
      if (px > x1) {
        segs.push({ x0: x1, y0, x1, y1, dx: 0, dy: o.h, len: o.h, topZ, botZ: 0, full, isFence, shade: 0.84, tex, tint, obs: o, horiz: false });
      }
    }
    return segs;
  }

  private collectLights(g: Game, px: number, py: number): DynLight[] {
    const out: DynLight[] = [];
    for (const l of g.world.lights) {
      const d = Math.hypot(l.x - px, l.y - py);
      if (d > MAX_DIST + l.r) continue;
      const fl = l.kind === 'fire' ? 1 + Math.sin(g.time * 11 + l.x) * l.flick * 0.45 : 1;
      const [cr, cg, cb] = parseRgb(l.col);
      out.push({ x: l.x, y: l.y, r: l.r * fl, cr, cg, cb, strength: l.kind === 'fire' ? 0.8 : 0.55 });
    }
    if (g.muzzle > 0) {
      out.push({ x: px + Math.cos(g.player.ang) * 32, y: py + Math.sin(g.player.ang) * 32, r: 340, cr: 255, cg: 215, cb: 135, strength: 1.1 });
    }
    return out;
  }

  render(g: Game, ctx: CanvasRenderingContext2D, W: number, H: number) {
    const p = g.player;
    const ang = p.ang;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const rx = -fy;
    const ry = fx;

    const bob = p.dead ? 0 : Math.sin(p.step * 2) * 2.1 * Math.min(1, p.moveAmt);
    const rollDrop = p.rolling ? Math.sin((p.rollT / 0.5) * Math.PI) * 26 : 0;
    const deadDrop = p.dead ? Math.min(36, p.deadT * 36) : 0;
    const eyeZ = Math.max(12, EYE_H + p.z * 1.85 - rollDrop - deadDrop + bob);

    const projDist = (W * 0.5) / HALF_TAN;
    const horizon = clamp(H * 0.5 + g.fpsPitch * H, H * 0.16, H * 0.84);

    // Subtle camera roll during dodge roll or hit stagger
    const rollTilt = p.rolling ? Math.sin((p.rollT / 0.5) * Math.PI) * 0.11 : g.fpsRoll;
    const shakeX = g.cam.ox * 1.4;
    const shakeY = g.cam.oy * 1.4;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#09070e';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (Math.abs(rollTilt) > 0.001 || Math.abs(shakeX) > 0.1 || Math.abs(shakeY) > 0.1) {
      ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
      ctx.rotate(rollTilt);
      ctx.translate(-W / 2, -H / 2);
    }

    const dark = clamp(0.18 + 0.62 * g.settings.darkness, 0.25, 0.84) * g.dayInfo.darkMul;
    const lights = this.collectLights(g, p.x, p.y);

    // 1. Sky + Sun/Moon + Stars + Distant Skyline (dynamic day/night cycle)
    this.drawSky(ctx, W, H, horizon, ang, g.time, g.dayInfo);

    // 2. Textured perspective floor with live blood wetness
    this.drawFloor(g, ctx, W, H, horizon, projDist, p.x, p.y, fx, fy, rx, ry, eyeZ, dark);

    // 3. Raycast walls & solid obstacles (multi-height cover + full walls + splats)
    const colW = Math.max(2, Math.floor(W / 360));
    const nCols = Math.ceil(W / colW);
    if (this.wallZ.length !== nCols) {
      this.wallZ = new Float32Array(nCols);
      this.coverZ = new Float32Array(nCols);
      this.coverTopY = new Float32Array(nCols);
    }
    const segs = this.buildSegments(g, p.x, p.y);
    const hitsBuf: Hit[] = [];

    for (let c = 0; c < nCols; c++) {
      const sx = c * colW;
      const centerX = sx + colW * 0.5;
      const camU = (centerX - W * 0.5) / projDist;
      const dirX = fx + rx * camU;
      const dirY = fy + ry * camU;
      const invLen = 1 / Math.hypot(dirX, dirY);
      const centerCone = Math.abs(camU) / HALF_TAN;

      hitsBuf.length = 0;
      let nearestFull = MAX_DIST;

      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const denom = dirX * s.dy - dirY * s.dx;
        if (Math.abs(denom) < 1e-6) continue;
        const qx = s.x0 - p.x;
        const qy = s.y0 - p.y;
        const t = (qx * s.dy - qy * s.dx) / denom;
        if (t <= 0.01 || t >= nearestFull) continue;
        const u = (qx * dirY - qy * dirX) / denom;
        if (u < 0 || u > 1) continue;
        if (s.full) nearestFull = t;
        hitsBuf.push({ d: t, u, seg: s });
      }

      this.wallZ[c] = nearestFull;
      let bestCoverZ = nearestFull;
      let bestCoverY = H;

      if (hitsBuf.length > 1) hitsBuf.sort((a, b) => b.d - a.d);

      for (let i = 0; i < hitsBuf.length; i++) {
        const h = hitsBuf[i];
        if (h.d > nearestFull) continue;
        const s = h.seg;
        const d = Math.max(MIN_Z, h.d);
        const topY = horizon - ((s.topZ - eyeZ) / d) * projDist;
        const botY = horizon - ((s.botZ - eyeZ) / d) * projDist;
        const drawH = botY - topY;
        if (drawH <= 0.5 || botY < 0 || topY > H) continue;

        if (!s.full && !s.isFence && h.d < bestCoverZ) {
          bestCoverZ = h.d;
          bestCoverY = topY;
        }

        // Sample texture column
        const texCoord = ((h.u * s.len) % 64 + 64) % 64;
        const tx = Math.min(63, Math.floor(texCoord));
        ctx.drawImage(s.tex, tx, 0, 1, 64, sx, topY, colW, drawH);

        // Optional tint from obstacle color (subtle blend for variety)
        if (s.tint && !s.isFence) {
          ctx.fillStyle = s.tint;
          ctx.globalAlpha = s.obs.kind === 'wall' ? 0.3 : 0.45;
          ctx.fillRect(sx, topY, colW, drawH);
          ctx.globalAlpha = 1;
        }

        // Blood splats sprayed on wall faces in 2D or FPS!
        const spList = s.obs.splats;
        if (spList.length > 0 && !s.isFence) {
          const hitU = s.horiz ? (s.dx > 0 ? h.u * s.len : s.len - h.u * s.len) : h.u * s.len;
          ctx.fillStyle = 'rgba(115,6,12,0.88)';
          for (let k = 0; k < spList.length; k++) {
            const sp = spList[k];
            const diff = Math.abs(hitU - sp.u);
            if (diff < sp.r * 1.4) {
              const frac = clamp(sp.v / Math.max(12, s.obs.height * 0.62), 0.1, 0.9);
              const sy = topY + drawH * frac;
              const sr = Math.max(1.5, (sp.r * 2.2 * projDist) / d);
              ctx.fillRect(sx, sy - sr * 0.5, colW, sr);
            }
          }
        }

        // Shading: fog, ambient dusk, corner shade, flashlight cone, dynamic warm lights
        const worldD = h.d / invLen;
        const fog = clamp(worldD / MAX_DIST, 0, 1);
        const flashAmt = g.flashlight && !p.dead ? clamp(1 - centerCone * 1.15, 0, 1) * clamp(1 - d / 760, 0, 1) : 0;
        let shadeAlpha = clamp(1 - s.shade * 0.92 + dark * 0.68 + fog * 0.78 - flashAmt * 0.78, 0.02, 0.94);

        // Warm light reduction
        const hx = p.x + dirX * h.d;
        const hy = p.y + dirY * h.d;
        let lr = 0;
        let lg = 0;
        let lb = 0;
        for (let li = 0; li < lights.length; li++) {
          const lt = lights[li];
          const ld = Math.hypot(hx - lt.x, hy - lt.y);
          if (ld < lt.r) {
            const w = (1 - ld / lt.r) * lt.strength;
            shadeAlpha = Math.max(0.02, shadeAlpha - w * 0.6);
            lr += lt.cr * w;
            lg += lt.cg * w;
            lb += lt.cb * w;
          }
        }

        if (!s.isFence) {
          ctx.fillStyle = `rgba(14,8,16,${shadeAlpha.toFixed(3)})`;
          ctx.fillRect(sx, topY, colW, drawH);
          if (lr > 15 || lg > 15 || lb > 15) {
            const la = clamp((lr + lg + lb) / 900, 0, 0.42);
            ctx.fillStyle = `rgba(${clamp(lr, 0, 255)},${clamp(lg, 0, 255)},${clamp(lb, 0, 255)},${la.toFixed(3)})`;
            ctx.fillRect(sx, topY, colW, drawH);
          }
          // Subtle flashlight highlight rim
          if (flashAmt > 0.25) {
            ctx.fillStyle = `rgba(255,248,225,${(flashAmt * 0.14).toFixed(3)})`;
            ctx.fillRect(sx, topY, colW, drawH);
          }
          // Low cover top highlight lip for crisp 3D depth reading
          if (!s.full && topY > 0) {
            ctx.fillStyle = s.obs.c1;
            ctx.globalAlpha = clamp(1 - fog * 0.85, 0.15, 0.75);
            ctx.fillRect(sx, topY, colW, Math.max(2, Math.min(6, (3.5 * projDist) / d)));
            ctx.globalAlpha = 1;
          }
        }
      }

      this.coverZ[c] = bestCoverZ;
      this.coverTopY[c] = bestCoverY;
    }

    // 4. Depth-sorted sprites: enemies, corpses, pickups, circular props (trees/barrels/lamps/fire/rocks), beacon, bullets, blood drops
    const sprites: SpriteItem[] = [];
    const obs = g.world.queryRect(p.x - MAX_DIST, p.y - MAX_DIST, p.x + MAX_DIST, p.y + MAX_DIST, this.obsBuf);
    for (const o of obs) {
      if (!o.circle) continue;
      const dx = o.x - p.x;
      const dy = o.y - p.y;
      const cz = dx * fx + dy * fy;
      if (cz <= MIN_Z || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      if (Math.abs(cx) > cz * HALF_TAN + 120) continue;
      const sx = W * 0.5 + (cx / cz) * projDist;
      sprites.push({
        d: cz,
        draw: (c) => this.drawCircleProp(c, o, sx, cz, horizon, projDist, eyeZ, g.time, colW, nCols, dark, W, H),
      });
    }

    // Extraction beacon beam
    {
      const e = g.world.extract;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const cz = dx * fx + dy * fy;
      if (cz > 10 && cz < 7500) {
        const cx = dx * rx + dy * ry;
        const sx = W * 0.5 + (cx / cz) * projDist;
        const colIdx = Math.floor(sx / colW);
        if (colIdx >= 0 && colIdx < nCols && cz < this.wallZ[colIdx] + 80) {
          sprites.push({
            d: cz,
            draw: (c) => {
              const pulse = 0.5 + 0.5 * Math.sin(g.time * 3.5);
              const bw = clamp((e.r * 1.1 * projDist) / cz, 12, W * 0.5);
              const gr = c.createLinearGradient(sx - bw * 0.5, 0, sx + bw * 0.5, 0);
              gr.addColorStop(0, 'rgba(80,255,150,0)');
              gr.addColorStop(0.5, `rgba(110,255,165,${0.22 + pulse * 0.16})`);
              gr.addColorStop(1, 'rgba(80,255,150,0)');
              c.save();
              c.globalCompositeOperation = 'lighter';
              c.fillStyle = gr;
              c.fillRect(sx - bw * 0.5, 0, bw, horizon + (eyeZ / cz) * projDist);
              c.restore();
            },
          });
        }
      }
    }

    // Pickups
    for (const k of g.pickups) {
      const dx = k.x - p.x;
      const dy = k.y - p.y;
      const cz = dx * fx + dy * fy;
      if (cz <= MIN_Z || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      if (Math.abs(cx) > cz * HALF_TAN + 40) continue;
      const sx = W * 0.5 + (cx / cz) * projDist;
      if (!this.isVisible(sx, cz, colW, nCols, 0)) continue;
      sprites.push({
        d: cz,
        draw: (c) => this.drawPickupSprite(c, k, sx, cz, horizon, projDist, eyeZ, g.time),
      });
    }

    // Corpses
    for (const cp of g.corpses) {
      const dx = cp.x - p.x;
      const dy = cp.y - p.y;
      const cz = dx * fx + dy * fy;
      if (cz <= MIN_Z || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      if (Math.abs(cx) > cz * HALF_TAN + 50) continue;
      const sx = W * 0.5 + (cx / cz) * projDist;
      if (!this.isVisible(sx, cz, colW, nCols, 0)) continue;
      sprites.push({
        d: cz,
        draw: (c) => this.drawCorpseSprite(c, cp, sx, cz, horizon, projDist, eyeZ, dark),
      });
    }

    // Severed body parts (flying in 3D or resting on the ground!)
    for (const pt of g.parts) {
      const dx = pt.x - p.x;
      const dy = pt.y - p.y;
      const cz = dx * fx + dy * fy;
      if (cz <= MIN_Z || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      if (Math.abs(cx) > cz * HALF_TAN + 40) continue;
      const sx = W * 0.5 + (cx / cz) * projDist;
      if (!this.isVisible(sx, cz, colW, nCols, 0)) continue;
      sprites.push({
        d: cz,
        draw: (c) => this.drawSeveredPartSprite(c, pt, sx, cz, horizon, projDist, eyeZ, dark),
      });
    }

    // Enemies
    for (const e of g.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const cz = dx * fx + dy * fy;
      if (cz <= MIN_Z || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      if (Math.abs(cx) > cz * HALF_TAN + 80) continue;
      const sx = W * 0.5 + (cx / cz) * projDist;
      const hWorld = e.type === 'brute' ? 76 : e.type === 'enforcer' ? 68 : e.type === 'runner' ? 54 : 58;
      const topY = horizon - ((hWorld - eyeZ) / cz) * projDist;
      const botY = horizon - ((0 - eyeZ) / cz) * projDist;
      const wPx = ((e.type === 'brute' ? 48 : e.type === 'enforcer' ? 38 : 30) * projDist) / cz;
      const clipBot = this.spriteClipBottom(sx, wPx, cz, botY, colW, nCols);
      if (clipBot === null || clipBot <= topY + 2) continue;
      const flashBoost = g.flashlight && !p.dead ? clamp(1 - Math.abs(cx) / (cz * HALF_TAN * 0.85), 0, 1) * clamp(1 - cz / 580, 0, 1) : 0;
      sprites.push({
        d: cz,
        draw: (c) => {
          c.save();
          c.beginPath();
          c.rect(sx - wPx * 1.1, Math.max(0, topY - 24), wPx * 2.2, clipBot - Math.max(0, topY - 24));
          c.clip();
          this.drawEnemySprite(c, e, sx, topY, botY, wPx, cz, ang, g.time, dark, flashBoost);
          c.restore();
        },
      });
    }

    sprites.sort((a, b) => b.d - a.d);
    for (let i = 0; i < sprites.length; i++) sprites[i].draw(ctx);

    // 5. 3D Projected Airborne Blood Drops, Mist, Bullets, Sparks & Smoke
    this.drawProjectilesAndBlood(g, ctx, W, H, horizon, projDist, p.x, p.y, fx, fy, rx, ry, eyeZ, colW, nCols);

    ctx.restore();

    // 6. First-person volumetric flashlight beam wash & muzzle flash overlay
    if (g.flashlight && !p.dead) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(W * 0.52, H * 0.58, H * 0.04, W * 0.5, H * 0.54, Math.max(W, H) * 0.44);
      const a0 = clamp(0.08 + dark * 0.22, 0.08, 0.24);
      fg.addColorStop(0, `rgba(255,248,210,${a0.toFixed(3)})`);
      fg.addColorStop(0.45, `rgba(215,235,255,${(a0 * 0.36).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (g.muzzle > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,190,90,${(g.muzzle / 0.07) * 0.22})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 7. First-person weapon viewmodel
    if (!p.dead) this.drawViewmodel(g, ctx, W, H);
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    horizon: number,
    ang: number,
    time: number,
    di: Game['dayInfo'],
  ) {
    const gr = ctx.createLinearGradient(0, 0, 0, Math.max(10, horizon));
    if (di.phase === 'day') {
      gr.addColorStop(0, '#2a6cb5');
      gr.addColorStop(0.58, '#66a8e0');
      gr.addColorStop(1, '#cfe7fa');
    } else if (di.phase === 'morning') {
      gr.addColorStop(0, '#3e7ec4');
      gr.addColorStop(0.46, '#8fb8df');
      gr.addColorStop(0.78, '#ffd49b');
      gr.addColorStop(1, '#fff0c4');
    } else if (di.phase === 'dusk') {
      gr.addColorStop(0, '#16112d');
      gr.addColorStop(0.52, '#6d2a4a');
      gr.addColorStop(0.84, '#cc5b2e');
      gr.addColorStop(1, '#f09446');
    } else {
      gr.addColorStop(0, '#05040a');
      gr.addColorStop(0.55, '#190b19');
      gr.addColorStop(0.88, '#3a1019');
      gr.addColorStop(1, '#59161e');
    }
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));

    // Stars (fade out in bright daylight)
    const starA = clamp(di.darkMul * 1.15 - 0.15, 0, 1);
    if (starA > 0.02) {
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        const da = angDiff(st.a, ang);
        if (Math.abs(da) > HALF_FOV + 0.1) continue;
        const sx = W * 0.5 + (da / HALF_FOV) * (W * 0.5);
        const sy = horizon - st.elev * H * 1.15;
        if (sy < 0 || sy > horizon) continue;
        const tw = 0.45 + 0.55 * Math.sin(time * 2.2 + st.tw);
        ctx.fillStyle = `rgba(255,235,230,${(tw * 0.65 * starA).toFixed(3)})`;
        ctx.fillRect(sx, sy, st.s, st.s);
      }
    }

    // Sun during morning/day/dusk, blood-tinted moon at night
    const isNight = di.phase === 'night';
    const orbDa = angDiff(isNight ? -1.15 : 0.85, ang);
    if (Math.abs(orbDa) < HALF_FOV + 0.35) {
      const mx = W * 0.5 + (orbDa / HALF_FOV) * (W * 0.5);
      const dayArc = isNight ? 0.3 : Math.sin(clamp((di.hour - 5) / 15, 0, 1) * Math.PI) * 0.32 + 0.08;
      const my = horizon - H * dayArc;
      const mr = Math.max(18, H * (isNight ? 0.048 : 0.056));
      const glow = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.2);
      glow.addColorStop(0, isNight ? 'rgba(255,140,120,0.28)' : 'rgba(255,236,165,0.48)');
      glow.addColorStop(1, isNight ? 'rgba(180,40,40,0)' : 'rgba(255,190,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 4.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = isNight ? '#f2c8be' : '#fff5c2';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, TAU);
      ctx.fill();
    }

    // Distant silhouette skyline
    ctx.fillStyle = di.phase === 'day' ? '#2c4158' : di.phase === 'morning' ? '#566478' : di.phase === 'dusk' ? '#211220' : '#0c070f';
    for (let i = 0; i < this.skyline.length; i++) {
      const b = this.skyline[i];
      const da = angDiff(b.a, ang);
      if (Math.abs(da) > HALF_FOV + b.w) continue;
      const bx = W * 0.5 + ((da - b.w * 0.5) / HALF_FOV) * (W * 0.5);
      const bw = (b.w / HALF_FOV) * (W * 0.5);
      const bh = b.h * H;
      ctx.fillRect(bx, horizon - bh, bw + 1, bh + 2);
    }
  }

  private drawFloor(
    g: Game,
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    horizon: number,
    projDist: number,
    px: number,
    py: number,
    fx: number,
    fy: number,
    rx: number,
    ry: number,
    eyeZ: number,
    dark: number,
  ) {
    const FW = this.floorCv.width;
    const FH = this.floorCv.height;
    const data = this.floorU32;
    const terrain = g.world.terrain;
    const wet = g.blood.wetGrid;
    const floorStartY = Math.max(0, Math.floor(horizon));
    const screenFloorH = H - floorStartY;
    if (screenFloorH <= 1) return;

    const rayL_X = fx - rx * HALF_TAN;
    const rayL_Y = fy - ry * HALF_TAN;
    const rayR_X = fx + rx * HALF_TAN;
    const rayR_Y = fy + ry * HALF_TAN;
    const amb = clamp(1.05 - dark * 0.72, 0.25, 1.0);
    const hasFlash = g.flashlight && !g.player.dead;

    for (let y = 0; y < FH; y++) {
      const scrOffset = ((y + 0.5) / FH) * screenFloorH;
      const rowDenom = Math.max(0.5, scrOffset);
      const rowDist = (eyeZ * projDist) / rowDenom;
      const fog = clamp(rowDist / MAX_DIST, 0, 1);
      const invFog = 1 - fog;
      const wxStart = px + rayL_X * rowDist;
      const wyStart = py + rayL_Y * rowDist;
      const stepX = ((rayR_X - rayL_X) * rowDist) / FW;
      const stepY = ((rayR_Y - rayL_Y) * rowDist) / FW;
      let wx = wxStart;
      let wy = wyStart;
      const rowBase = y * FW;
      const baseLit = amb * (0.28 + 0.72 * invFog);
      const flashDist = hasFlash ? clamp(1 - rowDist / 500, 0, 1) * 0.58 : 0;

      for (let x = 0; x < FW; x++) {
        if (wx < 0 || wy < 0 || wx >= MAP_W || wy >= MAP_H) {
          data[rowBase + x] = packAbgr(12, 7, 13);
        } else {
          const tc = Math.floor(wx / CELL);
          const tr = Math.floor(wy / CELL);
          const tt = terrain[tr * COLS + tc] ?? T.GRASS;
          const tile = this.floorTiles[tt] || this.floorTiles[0];
          const tx = Math.floor(wx) & 31;
          const ty = Math.floor(wy) & 31;
          const col = tile[ty * 32 + tx];
          let r = col & 255;
          let gg = (col >> 8) & 255;
          let b = (col >> 16) & 255;

          // Blood pool overlay directly from live BloodSystem wet grid!
          const wgx = Math.floor(wx / WG);
          const wgy = Math.floor(wy / WG);
          const wVal = wgx >= 0 && wgy >= 0 && wgx < WCOLS && wgy < WROWS ? wet[wgy * WCOLS + wgx] : 0;
          if (wVal > 0.04) {
            const ba = clamp(wVal * 0.92, 0, 0.88);
            const br = 128 + (wVal > 0.5 ? 28 : 0);
            r = r * (1 - ba) + br * ba;
            gg = gg * (1 - ba) + 8 * ba;
            b = b * (1 - ba) + 12 * ba;
          }

          let lit = baseLit;
          if (flashDist > 0.01) {
            const u = Math.abs(x / FW - 0.5) * 2;
            if (u < 0.72) lit += flashDist * (1 - u / 0.72);
          }
          lit = Math.min(1.25, lit);
          r = r * lit + 14 * fog;
          gg = gg * lit + 7 * fog;
          b = b * lit + 15 * fog;
          data[rowBase + x] = packAbgr(clamp(r, 0, 255), clamp(gg, 0, 255), clamp(b, 0, 255));
        }
        wx += stepX;
        wy += stepY;
      }
    }

    this.floorCtx.putImageData(this.floorImg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.floorCv, 0, floorStartY, W, screenFloorH);
  }

  private isVisible(sx: number, d: number, colW: number, nCols: number, minHeightCheck: number): boolean {
    const c = clamp(Math.floor(sx / colW), 0, nCols - 1);
    return d < this.wallZ[c] + minHeightCheck;
  }

  private spriteClipBottom(sx: number, wPx: number, d: number, botY: number, colW: number, nCols: number): number | null {
    const cMid = clamp(Math.floor(sx / colW), 0, nCols - 1);
    const cL = clamp(Math.floor((sx - wPx * 0.35) / colW), 0, nCols - 1);
    const cR = clamp(Math.floor((sx + wPx * 0.35) / colW), 0, nCols - 1);
    const visM = d < this.wallZ[cMid];
    const visL = d < this.wallZ[cL];
    const visR = d < this.wallZ[cR];
    if (!visM && !visL && !visR) return null;
    let clipY = botY;
    if (d >= this.coverZ[cMid]) clipY = Math.min(clipY, this.coverTopY[cMid]);
    return clipY;
  }

  private drawCircleProp(
    ctx: CanvasRenderingContext2D,
    o: Obstacle,
    sx: number,
    d: number,
    horizon: number,
    projDist: number,
    eyeZ: number,
    time: number,
    colW: number,
    nCols: number,
    dark: number,
    W: number,
    H: number,
  ) {
    const cIdx = clamp(Math.floor(sx / colW), 0, nCols - 1);
    if (d >= this.wallZ[cIdx]) return;
    void W;
    void H;
    const fog = clamp(d / MAX_DIST, 0, 1);
    const botY = horizon - ((0 - eyeZ) / d) * projDist;

    if (o.kind === 'tree') {
      const trunkR = Math.max(2, (o.r * 0.9 * projDist) / d);
      const trunkH = (92 * projDist) / d;
      const topY = botY - trunkH;
      ctx.fillStyle = '#3b2b1e';
      ctx.fillRect(sx - trunkR, topY, trunkR * 2, trunkH);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(sx, topY, trunkR, trunkH);
      // Canopy foliage cluster
      const cr = Math.max(8, ((o.canopy || 58) * projDist) / d);
      ctx.fillStyle = '#1f361e';
      ctx.beginPath();
      ctx.arc(sx, topY + cr * 0.1, cr * 0.95, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2d4c28';
      ctx.beginPath();
      ctx.arc(sx - cr * 0.28, topY - cr * 0.12, cr * 0.65, 0, TAU);
      ctx.arc(sx + cr * 0.25, topY - cr * 0.05, cr * 0.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(14,8,16,${clamp(fog * 0.8 + dark * 0.35, 0, 0.85)})`;
      ctx.beginPath();
      ctx.arc(sx, topY + cr * 0.1, cr * 0.95, 0, TAU);
      ctx.fill();
    } else if (o.kind === 'barrel' || o.kind === 'fire') {
      const rad = Math.max(3, (o.r * 1.1 * projDist) / d);
      const bh = (32 * projDist) / d;
      const topY = botY - bh;
      ctx.fillStyle = o.kind === 'fire' ? '#3a2c24' : o.c1;
      ctx.fillRect(sx - rad, topY, rad * 2, bh);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(sx - rad, topY + bh * 0.35, rad * 2, Math.max(1, bh * 0.08));
      ctx.fillRect(sx - rad, topY + bh * 0.72, rad * 2, Math.max(1, bh * 0.08));
      if (o.kind === 'fire') {
        const fl = 0.8 + 0.35 * Math.sin(time * 13 + o.seed);
        const fh = bh * 1.25 * fl;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(sx, topY - fh * 0.3, 2, sx, topY - fh * 0.3, rad * 3.5);
        gr.addColorStop(0, 'rgba(255,210,100,0.75)');
        gr.addColorStop(0.5, 'rgba(255,95,20,0.3)');
        gr.addColorStop(1, 'rgba(255,50,0,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(sx, topY - fh * 0.3, rad * 3.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ff9820';
        ctx.beginPath();
        ctx.moveTo(sx - rad * 0.8, topY);
        ctx.quadraticCurveTo(sx - rad * 0.2, topY - fh, sx + Math.sin(time * 18 + o.id) * rad * 0.35, topY - fh);
        ctx.quadraticCurveTo(sx + rad * 0.4, topY - fh * 0.5, sx + rad * 0.8, topY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (o.kind === 'siren') {
      const pw = Math.max(3, (5 * projDist) / d);
      const lh = (140 * projDist) / d;
      const topY = botY - lh;
      ctx.fillStyle = '#2d323a';
      ctx.fillRect(sx - pw * 0.5, topY, pw, lh);
      const active = (o.alarmT ?? 0) > 0;
      const flashRed = active ? Math.floor(time * 12) % 2 === 0 : Math.floor(time * 1.4 + o.seed) % 2 === 0;
      const lr = Math.max(5, (16 * projDist) / d);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = flashRed ? 'rgba(255,40,30,0.65)' : 'rgba(60,150,255,0.65)';
      ctx.beginPath();
      ctx.arc(sx, topY, active ? lr * 2.6 : lr * 1.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (o.kind === 'lamp') {
      const pw = Math.max(2, (3.2 * projDist) / d);
      const lh = (128 * projDist) / d;
      const topY = botY - lh;
      ctx.fillStyle = '#26282e';
      ctx.fillRect(sx - pw * 0.5, topY, pw, lh);
      const lr = Math.max(4, (14 * projDist) / d);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(sx, topY, 1, sx, topY, lr * 3.8);
      gr.addColorStop(0, 'rgba(255,235,170,0.85)');
      gr.addColorStop(0.45, 'rgba(255,190,90,0.28)');
      gr.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(sx, topY, lr * 3.8, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (o.kind === 'rock') {
      const rw = Math.max(4, (o.r * 1.15 * projDist) / d);
      const rh = Math.max(4, (o.r * 1.1 * projDist) / d);
      ctx.fillStyle = o.c2;
      ctx.beginPath();
      ctx.ellipse(sx, botY - rh * 0.42, rw, rh * 0.52, 0, Math.PI, TAU);
      ctx.lineTo(sx + rw, botY);
      ctx.lineTo(sx - rw, botY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(14,8,16,${clamp(fog * 0.78 + dark * 0.3, 0, 0.85)})`;
      ctx.fill();
    }
  }

  private drawPickupSprite(
    ctx: CanvasRenderingContext2D,
    k: Pickup,
    sx: number,
    d: number,
    horizon: number,
    projDist: number,
    eyeZ: number,
    time: number,
  ) {
    const bob = Math.sin(time * 3.5 + k.t) * 3;
    const botY = horizon - ((6 + bob - eyeZ) / d) * projDist;
    const s = clamp((16 * projDist) / d, 4, 90);
    // Glow halo
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = k.kind === 'ammo' ? 'rgba(255,215,90,0.28)' : 'rgba(110,255,155,0.28)';
    ctx.beginPath();
    ctx.arc(sx, botY - s * 0.5, s * 1.1, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (k.kind === 'med') {
      ctx.fillStyle = '#ecece8';
      ctx.fillRect(sx - s * 0.6, botY - s * 0.9, s * 1.2, s * 0.85);
      ctx.fillStyle = '#c82020';
      ctx.fillRect(sx - s * 0.14, botY - s * 0.78, s * 0.28, s * 0.62);
      ctx.fillRect(sx - s * 0.34, botY - s * 0.58, s * 0.68, s * 0.22);
    } else if (k.kind === 'bandage') {
      ctx.fillStyle = '#dcd6c4';
      ctx.beginPath();
      ctx.ellipse(sx, botY - s * 0.45, s * 0.55, s * 0.38, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c82020';
      ctx.fillRect(sx - s * 0.08, botY - s * 0.62, s * 0.16, s * 0.34);
    } else {
      ctx.fillStyle = '#4e5f36';
      ctx.fillRect(sx - s * 0.55, botY - s * 0.75, s * 1.1, s * 0.7);
      ctx.fillStyle = '#e0b848';
      for (let i = 0; i < 3; i++) ctx.fillRect(sx - s * 0.36 + i * s * 0.28, botY - s * 0.62, s * 0.16, s * 0.42);
    }
  }

  private drawCorpseSprite(
    ctx: CanvasRenderingContext2D,
    cp: Enemy,
    sx: number,
    d: number,
    horizon: number,
    projDist: number,
    eyeZ: number,
    dark: number,
  ) {
    const botY = horizon - ((0 - eyeZ) / d) * projDist;
    const s = clamp((cp.look.scale * 34 * projDist) / d, 5, 160);
    const fog = clamp(d / MAX_DIST, 0, 1);
    // Blood pool beneath corpse
    ctx.fillStyle = `rgba(98,6,10,${clamp(0.75 * (1 - fog * 0.65), 0.1, 0.8)})`;
    ctx.beginPath();
    ctx.ellipse(sx, botY + 1, s * 0.95, Math.max(2, s * 0.22), 0, 0, TAU);
    ctx.fill();
    // Fallen torso lump (shorter if bisected)
    ctx.fillStyle = cp.look.shirtless ? cp.look.skin : cp.look.shirt;
    ctx.beginPath();
    ctx.ellipse(sx, botY - s * 0.12, s * (cp.lost.bisected ? 0.44 : 0.62), Math.max(2, s * 0.18), 0, 0, TAU);
    ctx.fill();
    if (cp.lost.bisected) {
      // ragged crimson waist & spine bone
      ctx.fillStyle = '#9e1018';
      ctx.beginPath();
      ctx.ellipse(sx - s * 0.42, botY - s * 0.12, Math.max(2, s * 0.14), Math.max(2, s * 0.16), 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ede5d2';
      ctx.beginPath();
      ctx.arc(sx - s * 0.45, botY - s * 0.12, Math.max(1.2, s * 0.06), 0, TAU);
      ctx.fill();
    }
    // Head (or decapitated neck stump!)
    if (cp.lost.head) {
      ctx.fillStyle = '#9e1018';
      ctx.beginPath();
      ctx.arc(sx + s * 0.36, botY - s * 0.15, Math.max(2, s * 0.11), 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ede5d2';
      ctx.beginPath();
      ctx.arc(sx + s * 0.38, botY - s * 0.15, Math.max(1.2, s * 0.05), 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = cp.look.skin;
      ctx.beginPath();
      ctx.arc(sx + s * 0.42, botY - s * 0.16, Math.max(2, s * 0.15), 0, TAU);
      ctx.fill();
    }
    if (fog > 0.1 || dark > 0.3) {
      ctx.fillStyle = `rgba(14,8,16,${clamp(fog * 0.72 + dark * 0.28, 0, 0.82)})`;
      ctx.beginPath();
      ctx.ellipse(sx, botY - s * 0.12, s * 0.68, Math.max(2, s * 0.22), 0, 0, TAU);
      ctx.fill();
    }
  }

  private drawSeveredPartSprite(
    ctx: CanvasRenderingContext2D,
    pt: SeveredPart,
    sx: number,
    d: number,
    horizon: number,
    projDist: number,
    eyeZ: number,
    dark: number,
  ) {
    const sy = horizon - ((pt.z * 2.1 + 4 - eyeZ) / d) * projDist;
    const s = clamp((pt.look.scale * 22 * projDist) / d, 3, 140);
    const fog = clamp(d / MAX_DIST, 0, 1);
    const alpha = clamp(1 - fog * 0.65 - dark * 0.18, 0.25, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx, sy);
    ctx.rotate(pt.ang);
    const look = pt.look;
    if (pt.kind === 'head') {
      ctx.fillStyle = '#8c0c14';
      ctx.beginPath();
      ctx.arc(0, s * 0.38, s * 0.32, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ede5d2';
      ctx.beginPath();
      ctx.arc(0, s * 0.48, s * 0.14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = look.skin;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.42, 0, TAU);
      ctx.fill();
      if (look.hat) {
        ctx.fillStyle = look.hat;
        ctx.fillRect(-s * 0.48, -s * 0.45, s * 0.96, s * 0.34);
      } else if (look.hairStyle !== 2) {
        ctx.fillStyle = look.hair;
        ctx.beginPath();
        ctx.arc(0, -s * 0.08, s * 0.42, Math.PI, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#d8e0b8';
      ctx.beginPath();
      ctx.arc(-s * 0.14, -s * 0.02, Math.max(1, s * 0.08), 0, TAU);
      ctx.arc(s * 0.14, -s * 0.02, Math.max(1, s * 0.08), 0, TAU);
      ctx.fill();
    } else if (pt.kind === 'armL' || pt.kind === 'armR') {
      ctx.fillStyle = '#9e1018';
      ctx.beginPath();
      ctx.arc(-s * 0.48, 0, s * 0.22, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ede5d2';
      ctx.beginPath();
      ctx.arc(-s * 0.56, 0, s * 0.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = look.shirtless ? look.skin : look.shirt2;
      ctx.fillRect(-s * 0.45, -s * 0.16, s * 0.9, s * 0.32);
      ctx.fillStyle = look.skin;
      ctx.beginPath();
      ctx.arc(s * 0.48, 0, s * 0.18, 0, TAU);
      ctx.fill();
    } else if (pt.kind === 'legL' || pt.kind === 'legR') {
      ctx.fillStyle = '#9e1018';
      ctx.beginPath();
      ctx.arc(-s * 0.58, 0, s * 0.24, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ede5d2';
      ctx.beginPath();
      ctx.arc(-s * 0.66, 0, s * 0.11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = look.pants;
      ctx.fillRect(-s * 0.55, -s * 0.2, s * 1.1, s * 0.4);
      ctx.fillStyle = look.shoes;
      ctx.fillRect(s * 0.45, -s * 0.22, s * 0.34, s * 0.44);
    } else {
      // bisected lower body (pants + spine!)
      ctx.fillStyle = '#8c0c14';
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.36, s * 0.56, s * 0.24, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ede5d2';
      ctx.beginPath();
      ctx.arc(0, -s * 0.38, s * 0.14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = look.pants;
      ctx.fillRect(-s * 0.52, -s * 0.25, s * 0.42, s * 0.95);
      ctx.fillRect(s * 0.1, -s * 0.25, s * 0.42, s * 0.95);
      ctx.fillStyle = look.shoes;
      ctx.fillRect(-s * 0.54, s * 0.62, s * 0.46, s * 0.24);
      ctx.fillRect(s * 0.08, s * 0.62, s * 0.46, s * 0.24);
    }
    ctx.restore();
  }

  private drawEnemySprite(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    sx: number,
    topY: number,
    botY: number,
    wPx: number,
    d: number,
    camAng: number,
    time: number,
    dark: number,
    flashBoost: number,
  ) {
    const h = botY - topY;
    if (h < 4) return;
    const look = e.look;
    const bob = Math.abs(Math.sin(e.step)) * h * 0.04 * Math.min(1, e.move);
    const swing = Math.sin(e.step) * wPx * 0.24 * Math.min(1, e.move);
    const windup = e.state === 'windup' ? clamp(e.stateT / e.windup, 0, 1) : 0;
    const strike = e.state === 'strike' ? 1 : 0;
    const stagger = e.state === 'stagger' ? 1 : 0;
    const lean = stagger ? -wPx * 0.14 : strike ? wPx * 0.1 : e.type === 'runner' ? wPx * 0.06 : 0;
    const facingMe = Math.abs(angDiff(e.ang + Math.PI, camAng)) < 1.9;
    const fog = clamp(d / MAX_DIST, 0, 1);

    // Distance fog / darkness (applied as clean alpha fade with no box halo)
    const shade = clamp(fog * 0.65 + dark * 0.28 - flashBoost * 0.42, 0, 0.75);
    const bodyAlpha = clamp(1 - shade * 0.7, 0.35, 1);

    const drawTaperedLimb = (
      x0: number,
      y0: number,
      xm: number,
      ym: number,
      x1: number,
      y1: number,
      wTop: number,
      wBot: number,
      col: string,
    ) => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = col;
      ctx.lineWidth = wTop;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(xm, ym);
      ctx.stroke();
      ctx.lineWidth = wBot;
      ctx.beginPath();
      ctx.moveTo(xm, ym);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      // subtle dark contour shading along right edge
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = Math.max(1, wBot * 0.35);
      ctx.beginPath();
      ctx.moveTo(x0 + wTop * 0.25, y0);
      ctx.quadraticCurveTo(xm + wTop * 0.2, ym, x1 + wBot * 0.2, y1);
      ctx.stroke();
    };

    const drawStump = (jx: number, jy: number, rad: number) => {
      ctx.fillStyle = '#520408';
      ctx.beginPath();
      ctx.ellipse(jx, jy, rad * 1.3, rad * 1.1, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#b4121c';
      ctx.beginPath();
      ctx.arc(jx, jy, rad * 0.85, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#efe7d4';
      ctx.beginPath();
      ctx.arc(jx, jy + rad * 0.1, rad * 0.38, 0, TAU);
      ctx.fill();
    };

    ctx.save();
    ctx.globalAlpha = bodyAlpha;

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(sx, botY, wPx * 0.56, Math.max(2, h * 0.05), 0, 0, TAU);
    ctx.fill();

    // --- ORGANIC ARTICULATED LEGS (thigh -> knee -> shin -> boot) ---
    const hipY = topY + h * 0.55 - bob;
    const kneeY = topY + h * 0.77 - bob * 0.5;
    const thighW = Math.max(2.5, wPx * (e.type === 'brute' ? 0.28 : 0.2));
    const shinW = thighW * 0.76;
    if (!e.lost.bisected) {
      if (!e.lost.legL) {
        const lx0 = sx - wPx * 0.18 + lean;
        const lxm = lx0 - wPx * 0.05 + swing * 0.25;
        const lx1 = lx0 - wPx * 0.03 + swing * 0.4;
        drawTaperedLimb(lx0, hipY, lxm, kneeY, lx1, botY - h * 0.04, thighW, shinW, look.pants);
        ctx.fillStyle = look.shoes;
        ctx.beginPath();
        ctx.ellipse(lx1 - wPx * 0.02, botY - h * 0.03, shinW * 0.75, Math.max(2, h * 0.038), 0, 0, TAU);
        ctx.fill();
      } else {
        drawStump(sx - wPx * 0.18 + lean, hipY + h * 0.04, Math.max(2.5, thighW * 0.5));
      }
      if (!e.lost.legR) {
        const rx0 = sx + wPx * 0.18 + lean;
        const rxm = rx0 + wPx * 0.05 - swing * 0.25;
        const rx1 = rx0 + wPx * 0.03 - swing * 0.4;
        drawTaperedLimb(rx0, hipY, rxm, kneeY, rx1, botY - h * 0.04, thighW, shinW, look.pants);
        ctx.fillStyle = look.shoes;
        ctx.beginPath();
        ctx.ellipse(rx1 + wPx * 0.02, botY - h * 0.03, shinW * 0.75, Math.max(2, h * 0.038), 0, 0, TAU);
        ctx.fill();
      } else {
        drawStump(sx + wPx * 0.18 + lean, hipY + h * 0.04, Math.max(2.5, thighW * 0.5));
      }
    }

    // --- SCULPTED ANATOMICAL TORSO (broad shoulders tapering to waist + tattered hem) ---
    const torsoTop = topY + h * 0.22 - bob;
    const torsoBot = hipY + h * 0.05;
    const torsoH = torsoBot - torsoTop;
    const shW = e.type === 'brute' ? wPx * 0.54 : e.type === 'runner' ? wPx * 0.34 : wPx * 0.4;
    const waistW = shW * (e.type === 'brute' ? 0.76 : 0.68);
    const tg = ctx.createLinearGradient(sx - shW + lean, torsoTop, sx + shW + lean, torsoTop);
    tg.addColorStop(0, look.shirtless ? look.skin : look.shirt);
    tg.addColorStop(0.6, look.shirtless ? look.skin : look.shirt2);
    tg.addColorStop(1, look.shirtless ? look.skinDark : '#1a1618');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(sx - shW + lean, torsoTop + torsoH * 0.12);
    ctx.quadraticCurveTo(sx + lean, torsoTop - torsoH * 0.08, sx + shW + lean, torsoTop + torsoH * 0.12);
    ctx.quadraticCurveTo(sx + shW * 0.92 + lean, torsoTop + torsoH * 0.55, sx + waistW + lean, torsoBot);
    // tattered cloth hem
    ctx.lineTo(sx + waistW * 0.35 + lean, torsoBot + h * 0.03);
    ctx.lineTo(sx + lean, torsoBot - h * 0.01);
    ctx.lineTo(sx - waistW * 0.4 + lean, torsoBot + h * 0.035);
    ctx.lineTo(sx - waistW + lean, torsoBot);
    ctx.quadraticCurveTo(sx - shW * 0.92 + lean, torsoTop + torsoH * 0.55, sx - shW + lean, torsoTop + torsoH * 0.12);
    ctx.closePath();
    ctx.fill();

    // Anatomical details: collarbone / pecs / exposed bloody ribs / belt
    if (look.shirtless) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(sx - shW * 0.38 + lean, torsoTop + torsoH * 0.3, shW * 0.3, torsoH * 0.12, 0.1, 0, TAU);
      ctx.ellipse(sx + shW * 0.38 + lean, torsoTop + torsoH * 0.3, shW * 0.3, torsoH * 0.12, -0.1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,12,14,0.45)';
      ctx.lineWidth = Math.max(1, h * 0.014);
      ctx.beginPath();
      for (let r = 0; r < 3; r++) {
        const ry = torsoTop + torsoH * (0.5 + r * 0.13);
        ctx.moveTo(sx - waistW * 0.65 + lean, ry);
        ctx.quadraticCurveTo(sx + lean, ry + torsoH * 0.04, sx + waistW * 0.65 + lean, ry);
      }
      ctx.stroke();
    } else {
      // Torn collar & dark belt
      ctx.fillStyle = look.skinDark;
      ctx.beginPath();
      ctx.moveTo(sx - shW * 0.24 + lean, torsoTop + torsoH * 0.02);
      ctx.lineTo(sx + shW * 0.24 + lean, torsoTop + torsoH * 0.02);
      ctx.lineTo(sx + lean, torsoTop + torsoH * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(15,12,12,0.55)';
      ctx.fillRect(sx - waistW + lean, torsoBot - torsoH * 0.12, waistW * 2, torsoH * 0.1);
    }

    // Real-time blood stains soaked into torso
    if (e.stains.length > 0) {
      ctx.fillStyle = 'rgba(130,6,12,0.88)';
      const cnt = Math.min(5, e.stains.length);
      for (let i = 0; i < cnt; i++) {
        const st = e.stains[i];
        ctx.beginPath();
        ctx.arc(sx + lean + (st.x / 12) * shW, torsoTop + torsoH * 0.48 + (st.y / 18) * torsoH * 0.38, Math.max(1.5, (st.r / 16) * wPx), 0, TAU);
        ctx.fill();
      }
    }

    if (look.vest) {
      // tactical ballistic vest / plate carrier
      ctx.fillStyle = look.vest;
      ctx.beginPath();
      ctx.roundRect(sx - shW * 0.86 + lean, torsoTop + torsoH * 0.14, shW * 1.72, torsoH * 0.72, Math.max(2, wPx * 0.08));
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(sx - shW * 0.65 + lean, torsoTop + torsoH * 0.22, shW * 1.3, torsoH * 0.08);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(sx - shW * 0.58 + lean, torsoTop + torsoH * 0.52, shW * 0.44, torsoH * 0.24);
      ctx.fillRect(sx + shW * 0.14 + lean, torsoTop + torsoH * 0.52, shW * 0.44, torsoH * 0.24);
      if (look.helmet) {
        // riot armor shoulder pads
        ctx.fillStyle = '#2c323b';
        ctx.beginPath();
        ctx.ellipse(sx - shW * 0.9 + lean, torsoTop + torsoH * 0.18, shW * 0.34, torsoH * 0.2, 0.2, 0, TAU);
        ctx.ellipse(sx + shW * 0.9 + lean, torsoTop + torsoH * 0.18, shW * 0.34, torsoH * 0.2, -0.2, 0, TAU);
        ctx.fill();
      }
    }

    // --- ORGANIC ARTICULATED ARMS (shoulder -> bent elbow -> clawed bloody hands) ---
    const armTopW = Math.max(2, wPx * (e.type === 'brute' ? 0.21 : 0.145));
    const armBotW = armTopW * 0.72;
    const armRaise = windup * h * 0.24 + strike * h * 0.16;
    const sway = Math.sin(time * 4 + e.id) * wPx * 0.06;
    const armCol = look.shirtless ? look.skin : look.shirt2;

    if (!e.lost.armL) {
      const shX = sx - shW * 0.92 + lean;
      const shY = torsoTop + torsoH * 0.14;
      const elX = shX - wPx * 0.12 + sway;
      const elY = shY + h * 0.14 - armRaise * 0.55;
      const haX = elX + wPx * (0.06 + strike * 0.12) + sway;
      const haY = elY + h * 0.14 - armRaise * 0.65;
      drawTaperedLimb(shX, shY, elX, elY, haX, haY, armTopW, armBotW, armCol);
      ctx.fillStyle = e.state === 'windup' || e.state === 'strike' ? '#8c0c12' : look.skinDark;
      ctx.beginPath();
      ctx.ellipse(haX, haY, Math.max(2, armBotW * 0.65), Math.max(2, armBotW * 0.8), 0.2, 0, TAU);
      ctx.fill();
    } else {
      drawStump(sx - shW * 0.92 + lean, torsoTop + torsoH * 0.15, Math.max(2.5, armTopW * 0.65));
    }
    if (!e.lost.armR) {
      const shX = sx + shW * 0.92 + lean;
      const shY = torsoTop + torsoH * 0.14;
      const elX = shX + wPx * 0.12 - sway;
      const elY = shY + h * 0.14 - armRaise * 0.55;
      const haX = elX - wPx * (0.06 + strike * 0.12) - sway;
      const haY = elY + h * 0.14 - armRaise * 0.65;
      drawTaperedLimb(shX, shY, elX, elY, haX, haY, armTopW, armBotW, armCol);
      const isHuman = e.faction !== 'zombie';
      ctx.fillStyle = !isHuman && (e.state === 'windup' || e.state === 'strike') ? '#8c0c12' : look.skinDark;
      ctx.beginPath();
      ctx.ellipse(haX, haY, Math.max(2, armBotW * 0.65), Math.max(2, armBotW * 0.8), -0.2, 0, TAU);
      ctx.fill();
      // Held weapon for armed human enemies (machete / pistol / rifle / shotgun)!
      if (isHuman && e.weapon !== 'none') {
        if (e.weapon === 'machete') {
          ctx.strokeStyle = '#c8d0d8';
          ctx.lineWidth = Math.max(2, wPx * 0.08);
          ctx.beginPath();
          ctx.moveTo(haX, haY);
          ctx.lineTo(haX + wPx * 0.18, haY - h * 0.24);
          ctx.stroke();
          ctx.strokeStyle = '#8c0c12';
          ctx.lineWidth = Math.max(1.5, wPx * 0.05);
          ctx.beginPath();
          ctx.moveTo(haX + wPx * 0.1, haY - h * 0.12);
          ctx.lineTo(haX + wPx * 0.18, haY - h * 0.24);
          ctx.stroke();
        } else {
          const gx = haX - wPx * 0.14;
          const gy = haY - h * 0.02;
          ctx.fillStyle = '#20242a';
          ctx.fillRect(gx - wPx * 0.14, gy - h * 0.04, wPx * 0.34, Math.max(3, h * 0.08));
          if (e.weapon === 'shotgun' || e.weapon === 'rifle') {
            ctx.fillStyle = '#623d22';
            ctx.fillRect(gx - wPx * 0.12, gy + h * 0.02, wPx * 0.26, Math.max(2, h * 0.035));
          }
          // Glowing red aim dot when lining up shot
          if (windup > 0.1) {
            ctx.fillStyle = `rgba(255,40,30,${0.45 + windup * 0.55})`;
            ctx.beginPath();
            ctx.arc(gx - wPx * 0.02, gy, Math.max(2, wPx * 0.09 * (0.6 + windup * 0.8)), 0, TAU);
            ctx.fill();
          }
          // Bright muzzle flash when firing!
          if (e.muzzleT > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = 'rgba(255,215,110,0.92)';
            ctx.beginPath();
            ctx.arc(gx - wPx * 0.02, gy, Math.max(4, wPx * 0.32), 0, TAU);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    } else {
      drawStump(sx + shW * 0.92 + lean, torsoTop + torsoH * 0.15, Math.max(2.5, armTopW * 0.65));
    }

    // --- SCULPTED HORROR HEAD (oval cranium, gaunt jaw, sunken sockets, gaping bloody mouth) ---
    const headRx = Math.max(3, wPx * (e.type === 'brute' ? 0.25 : 0.21));
    const headRy = headRx * 1.18;
    const headSnapX = e.headSnap > 0 ? e.snapDir * e.headSnap * wPx * 0.22 : 0;
    const headY = topY + h * 0.125 - bob;
    if (e.lost.head) {
      drawStump(sx + lean, torsoTop + h * 0.01, headRx * 0.65);
    } else {
      // Hunched neck
      ctx.fillStyle = look.skinDark;
      ctx.fillRect(sx - headRx * 0.42 + lean, headY + headRy * 0.55, headRx * 0.84, torsoTop - headY);
      // Cranium & gaunt cheeks with 3D radial shading
      const hx = sx + lean + headSnapX;
      const hg = ctx.createRadialGradient(hx - headRx * 0.3, headY - headRy * 0.25, headRx * 0.1, hx, headY, headRy * 1.1);
      hg.addColorStop(0, look.skin);
      hg.addColorStop(0.75, look.skin);
      hg.addColorStop(1, look.skinDark);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(hx, headY, headRx, headRy, 0, 0, TAU);
      ctx.fill();

      // Helmet, hat, or hair
      if (look.helmet) {
        ctx.fillStyle = '#1e232b';
        ctx.beginPath();
        ctx.ellipse(hx, headY - headRy * 0.28, headRx * 1.18, headRy * 0.82, 0, Math.PI * 0.92, TAU + 0.2);
        ctx.fill();
        if (look.visor) {
          ctx.fillStyle = 'rgba(130,205,245,0.52)';
          ctx.fillRect(hx - headRx * 0.86, headY - headRy * 0.36, headRx * 1.72, headRy * 0.44);
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(hx - headRx * 0.68, headY - headRy * 0.3, headRx * 0.32, headRy * 0.28);
        }
      } else if (look.hat) {
        ctx.fillStyle = look.hat;
        ctx.beginPath();
        ctx.ellipse(hx, headY - headRy * 0.45, headRx * 1.15, headRy * 0.52, 0, Math.PI, TAU);
        ctx.fill();
        ctx.fillRect(hx - headRx * 1.2, headY - headRy * 0.48, headRx * 2.4, headRy * 0.2);
      } else if (look.hairStyle !== 2) {
        ctx.fillStyle = look.hair;
        ctx.beginPath();
        ctx.ellipse(hx, headY - headRy * 0.22, headRx * 1.06, headRy * 0.88, 0, Math.PI * 0.92, TAU + 0.25);
        ctx.fill();
      }

      if (facingMe && h > 16) {
        const eyeY = headY - headRy * 0.06;
        if (e.faction !== 'zombie') {
          // Focused living human eyes + tactical mask/bandana
          if (!look.visor) {
            ctx.fillStyle = '#f2f0ec';
            ctx.beginPath();
            ctx.ellipse(hx - headRx * 0.34, eyeY, headRx * 0.19, headRy * 0.1, 0, 0, TAU);
            ctx.ellipse(hx + headRx * 0.34, eyeY, headRx * 0.19, headRy * 0.1, 0, 0, TAU);
            ctx.fill();
            ctx.fillStyle = '#1d1c1b';
            ctx.beginPath();
            ctx.arc(hx - headRx * 0.34, eyeY, Math.max(1, headRx * 0.08), 0, TAU);
            ctx.arc(hx + headRx * 0.34, eyeY, Math.max(1, headRx * 0.08), 0, TAU);
            ctx.fill();
          }
          if (look.mask) {
            ctx.fillStyle = look.mask;
            ctx.beginPath();
            ctx.ellipse(hx, headY + headRy * 0.42, headRx * 0.84, headRy * 0.48, 0, 0, TAU);
            ctx.fill();
          } else {
            ctx.fillStyle = '#5a2d28';
            ctx.fillRect(hx - headRx * 0.26, headY + headRy * 0.42, headRx * 0.52, Math.max(1.5, headRy * 0.1));
          }
        } else {
          // Deep sunken dark eye sockets (zombie)
          ctx.fillStyle = 'rgba(18,12,16,0.72)';
          ctx.beginPath();
          ctx.ellipse(hx - headRx * 0.36, eyeY, headRx * 0.24, headRy * 0.16, 0.12, 0, TAU);
          ctx.ellipse(hx + headRx * 0.36, eyeY, headRx * 0.24, headRy * 0.16, -0.12, 0, TAU);
          ctx.fill();
          // Glowing infected irises
          ctx.fillStyle = e.state === 'windup' || e.state === 'strike' ? '#ff3030' : e.aggro ? '#f26a4b' : '#dce6b8';
          ctx.beginPath();
          ctx.arc(hx - headRx * 0.36, eyeY, Math.max(1.1, headRx * 0.13), 0, TAU);
          ctx.arc(hx + headRx * 0.36, eyeY, Math.max(1.1, headRx * 0.13), 0, TAU);
          ctx.fill();
          // Gaunt hollow nose & gaping bloody screaming mouth
          ctx.fillStyle = 'rgba(20,10,12,0.55)';
          ctx.beginPath();
          ctx.arc(hx, headY + headRy * 0.14, Math.max(1, headRx * 0.1), 0, TAU);
          ctx.fill();
          const open = e.state === 'windup' || e.state === 'strike' ? 0.34 : 0.18;
          ctx.fillStyle = '#380508';
          ctx.beginPath();
          ctx.ellipse(hx, headY + headRy * 0.45, headRx * 0.36, Math.max(1.5, headRy * open), 0, 0, TAU);
          ctx.fill();
          // Blood streaks dripping down chin
          ctx.fillStyle = 'rgba(130,8,14,0.75)';
          ctx.fillRect(hx - headRx * 0.2, headY + headRy * 0.56, headRx * 0.14, headRy * 0.32);
          ctx.fillRect(hx + headRx * 0.08, headY + headRy * 0.58, headRx * 0.12, headRy * 0.26);
        }
      }
    }

    // Red windup attack warning halo
    if (windup > 0.05) {
      ctx.strokeStyle = `rgba(255,40,40,${0.35 + windup * 0.6})`;
      ctx.lineWidth = Math.max(2, wPx * 0.055);
      ctx.beginPath();
      ctx.arc(sx + lean, headY, headRx * (1.35 + windup * 0.35), 0, TAU);
      ctx.stroke();
    }

    // Hit flash
    if (e.flash > 0.05) {
      ctx.fillStyle = `rgba(255,245,240,${clamp(e.flash * 0.68, 0, 0.72)})`;
      ctx.beginPath();
      ctx.ellipse(sx + lean, topY + h * 0.42 - bob, shW * 0.9, h * 0.42, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Minimal health bar when damaged
    if (e.hp < e.maxHp && d < 620) {
      const bw = Math.max(16, wPx * 0.72);
      const bh = Math.max(2, h * 0.032);
      const by = topY - bh - 6 - bob;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(sx - bw * 0.5, by, bw, bh);
      ctx.fillStyle =
        e.faction === 'zombie'
          ? '#e0282e'
          : e.faction === 'modern'
            ? '#34d399'
            : e.faction === 'ancient'
              ? '#38bdf8'
              : e.faction === 'wild'
                ? '#facc15'
                : e.faction === 'alien'
                  ? '#c06aff'
                  : '#f59e0b';
      ctx.fillRect(sx - bw * 0.5, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
    }
  }

  private drawProjectilesAndBlood(
    g: Game,
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    horizon: number,
    projDist: number,
    px: number,
    py: number,
    fx: number,
    fy: number,
    rx: number,
    ry: number,
    eyeZ: number,
    colW: number,
    nCols: number,
  ) {
    // Airborne blood drops
    for (let i = 0; i < g.blood.drops.length; i++) {
      const dr = g.blood.drops[i];
      const dx = dr.x - px;
      const dy = dr.y - py;
      const cz = dx * fx + dy * fy;
      if (cz <= 6 || cz > 640) continue;
      const cx = dx * rx + dy * ry;
      if (Math.abs(cx) > cz * HALF_TAN + 20) continue;
      const sx = W * 0.5 + (cx / cz) * projDist;
      const colIdx = clamp(Math.floor(sx / colW), 0, nCols - 1);
      if (cz >= this.wallZ[colIdx]) continue;
      const sy = horizon - ((dr.z * 2.1 - eyeZ) / cz) * projDist;
      if (sy < -10 || sy > H + 10) continue;
      const sr = clamp((dr.r * 1.9 * projDist) / cz, 1, 16);
      ctx.fillStyle = dr.mist ? 'rgba(150,12,18,0.48)' : dr.fresh > 0.65 ? 'rgba(165,10,16,0.92)' : 'rgba(105,6,12,0.88)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }

    // Bullets (bright tracers)
    ctx.lineCap = 'round';
    for (const b of g.bullets) {
      const dx = b.x - px;
      const dy = b.y - py;
      const cz = dx * fx + dy * fy;
      if (cz <= 8 || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      const sx = W * 0.5 + (cx / cz) * projDist;
      const sy = horizon - ((42 - eyeZ) / cz) * projDist;
      const colIdx = clamp(Math.floor(sx / colW), 0, nCols - 1);
      if (cz >= this.wallZ[colIdx]) continue;
      const sr = clamp((3.2 * projDist) / cz, 1.5, 10);
      ctx.fillStyle = '#ffe8a0';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }
    // Hostile human bullets (bright orange-red tracers in 3D!)
    for (const b of g.enemyBullets) {
      const dx = b.x - px;
      const dy = b.y - py;
      const cz = dx * fx + dy * fy;
      if (cz <= 8 || cz > MAX_DIST) continue;
      const cx = dx * rx + dy * ry;
      const sx = W * 0.5 + (cx / cz) * projDist;
      const sy = horizon - ((42 - eyeZ) / cz) * projDist;
      const colIdx = clamp(Math.floor(sx / colW), 0, nCols - 1);
      if (cz >= this.wallZ[colIdx]) continue;
      const sr = clamp((4.2 * projDist) / cz, 2.2, 13);
      ctx.fillStyle = '#ff4a20';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 0.45, 0, TAU);
      ctx.fill();
    }

    // Sparks, Smoke & Slam Debris chunks in 3D!
    for (const f of g.fx) {
      if (f.kind !== 'debris') continue;
      const dx = f.x - px;
      const dy = f.y - py;
      const cz = dx * fx + dy * fy;
      if (cz <= 6 || cz > 640) continue;
      const cx = dx * rx + dy * ry;
      const sx = W * 0.5 + (cx / cz) * projDist;
      const sy = horizon - ((f.z * 2.0 + 2 - eyeZ) / cz) * projDist;
      const colIdx = clamp(Math.floor(sx / colW), 0, nCols - 1);
      if (cz >= this.wallZ[colIdx]) continue;
      const sr = clamp((f.r * 2.6 * projDist) / cz, 2, 24);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(f.rot);
      ctx.fillStyle = '#18181f';
      ctx.fillRect(-sr, -sr * 0.7, sr * 2, sr * 1.4);
      ctx.fillStyle = '#4c5260';
      ctx.fillRect(-sr * 0.6, -sr * 0.5, sr, sr * 0.6);
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of g.fx) {
      if (f.kind !== 'spark' && f.kind !== 'smoke') continue;
      const dx = f.x - px;
      const dy = f.y - py;
      const cz = dx * fx + dy * fy;
      if (cz <= 8 || cz > 640) continue;
      const cx = dx * rx + dy * ry;
      const sx = W * 0.5 + (cx / cz) * projDist;
      const sy = horizon - ((40 + f.z - eyeZ) / cz) * projDist;
      const colIdx = clamp(Math.floor(sx / colW), 0, nCols - 1);
      if (cz >= this.wallZ[colIdx]) continue;
      const a = clamp(f.life / f.max, 0, 1);
      if (f.kind === 'spark') {
        ctx.fillStyle = `rgba(255,${Math.floor(170 + a * 80)},90,${a})`;
        const sr = clamp((2.4 * projDist) / cz, 1, 7);
        ctx.fillRect(sx - sr * 0.5, sy - sr * 0.5, sr, sr);
      } else {
        ctx.fillStyle = `rgba(180,180,185,${a * 0.16})`;
        const sr = clamp((f.r * 1.4 * projDist) / cz, 3, 45);
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawViewmodel(g: Game, ctx: CanvasRenderingContext2D, W: number, H: number) {
    const p = g.player;
    const u = H / 900;
    const bobX = Math.cos(p.step) * 14 * Math.min(1, p.moveAmt) * u;
    const bobY = Math.abs(Math.sin(p.step)) * 18 * Math.min(1, p.moveAmt) * u + (p.rolling ? 220 * u : 0);
    const breath = Math.sin(g.time * 2.1) * 5 * u;

    ctx.save();
    if ((g.bombEquipped || g.bombThrowT > 0) && !p.dead) {
      this.drawBombViewmodel(g, ctx, W, H, bobX, bobY, breath, u);
      ctx.restore();
      return;
    }
    if (p.weapon === 0) {
      // --- 4-HIT SAMURAI KATANA VIEWMODEL (MATCHING REFERENCE CHOREOGRAPHY!) ---
      let swingX = 0;
      let swingY = 0;
      let swingRot = -0.35;
      let showArc = false;
      let arcStyle: 'hRight' | 'hLeft' | 'rise' | 'slam' = 'hRight';
      let arcFrac = 0;
      let tipGlint = 0;

      if (p.atkT >= 0) {
        const frac = clamp(p.atkT / p.atkDur, 0, 1);
        arcFrac = frac;
        if (p.atkIdx === 0) {
          // Hit 1: Iaijutsu quick-draw horizontal cyan slash (left -> right sweep!)
          arcStyle = 'hRight';
          if (frac < 0.2) {
            const t = frac / 0.2;
            swingX = lerp(0, -460, t);
            swingY = lerp(0, 120, t);
            swingRot = lerp(-0.35, -1.85, t);
          } else if (frac < 0.65) {
            const t = (frac - 0.2) / 0.45;
            showArc = true;
            swingX = lerp(-460, 190, t);
            swingY = lerp(120, -40, t);
            swingRot = lerp(-1.85, 0.85, t);
          } else {
            const t = (frac - 0.65) / 0.35;
            swingX = lerp(190, 0, t);
            swingY = lerp(-40, 0, t);
            swingRot = lerp(0.85, -0.35, t);
          }
        } else if (p.atkIdx === 1) {
          // Hit 2: Reverse spinning wrap-around cut (right -> left!)
          arcStyle = 'hLeft';
          if (frac < 0.2) {
            const t = frac / 0.2;
            swingX = lerp(0, 160, t);
            swingY = lerp(0, -140, t);
            swingRot = lerp(-0.35, 0.65, t);
          } else if (frac < 0.65) {
            const t = (frac - 0.2) / 0.45;
            showArc = true;
            swingX = lerp(160, -520, t);
            swingY = lerp(-140, 110, t);
            swingRot = lerp(0.65, -1.9, t);
          } else {
            const t = (frac - 0.65) / 0.35;
            swingX = lerp(-520, 0, t);
            swingY = lerp(110, 0, t);
            swingRot = lerp(-1.9, -0.35, t);
          }
        } else if (p.atkIdx === 2) {
          // Hit 3: Rising skyward uppercut + sparkling white blade tip glint!
          arcStyle = 'rise';
          if (frac < 0.18) {
            const t = frac / 0.18;
            swingX = lerp(0, -320, t);
            swingY = lerp(0, 260, t);
            swingRot = lerp(-0.35, -1.45, t);
          } else if (frac < 0.54) {
            const t = (frac - 0.18) / 0.36;
            showArc = true;
            swingX = lerp(-320, -140, t);
            swingY = lerp(260, -240, t);
            swingRot = lerp(-1.45, 0.04, t);
          } else {
            const t = (frac - 0.54) / 0.46;
            tipGlint = Math.sin(t * Math.PI);
            swingX = lerp(-140, 0, Math.max(0, (t - 0.45) / 0.55));
            swingY = lerp(-240, 0, Math.max(0, (t - 0.45) / 0.55));
            swingRot = lerp(0.04, -0.35, Math.max(0, (t - 0.45) / 0.55));
          }
        } else {
          // Hit 4: LEAPING OVERHEAD WATERFALL SLAM!
          arcStyle = 'slam';
          if (frac < 0.48) {
            const t = frac / 0.48;
            swingX = lerp(0, -190, t);
            swingY = lerp(0, -360, t);
            swingRot = lerp(-0.35, 0.12, t);
          } else if (frac < 0.72) {
            const t = (frac - 0.48) / 0.24;
            showArc = true;
            swingX = lerp(-190, -160, t);
            swingY = lerp(-360, 320, t);
            swingRot = lerp(0.12, -1.45, t);
          } else {
            const t = (frac - 0.72) / 0.28;
            swingX = lerp(-160, 0, t);
            swingY = lerp(320, 0, t);
            swingRot = lerp(-1.45, -0.35, t);
          }
        }
      }

      if (showArc) {
        const peak = arcStyle === 'slam' ? 0.6 : arcStyle === 'rise' ? 0.36 : 0.42;
        const a = clamp(1 - Math.abs(arcFrac - peak) * 3.8, 0, 1);
        ctx.save();
        ctx.lineCap = 'round';
        // Outer luminous ice-cyan crescent
        ctx.strokeStyle = `rgba(42,206,255,${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = (arcStyle === 'slam' ? 68 : arcStyle === 'rise' ? 48 : 38) * u;
        ctx.beginPath();
        if (arcStyle === 'slam') {
          ctx.moveTo(W * 0.56, H * 0.06);
          ctx.quadraticCurveTo(W * 0.48, H * 0.48, W * 0.44, H * 0.94);
        } else if (arcStyle === 'rise') {
          ctx.moveTo(W * 0.28, H * 0.86);
          ctx.quadraticCurveTo(W * 0.56, H * 0.46, W * 0.54, H * 0.12);
        } else if (arcStyle === 'hRight') {
          ctx.moveTo(W * 0.12, H * 0.62);
          ctx.quadraticCurveTo(W * 0.5, H * 0.44, W * 0.88, H * 0.42);
        } else {
          ctx.moveTo(W * 0.86, H * 0.36);
          ctx.quadraticCurveTo(W * 0.48, H * 0.48, W * 0.12, H * 0.68);
        }
        ctx.stroke();
        // Razor white inner core flash
        ctx.strokeStyle = `rgba(232,253,255,${(a * 0.95).toFixed(3)})`;
        ctx.lineWidth = (arcStyle === 'slam' ? 22 : 14) * u;
        ctx.stroke();
        ctx.restore();
      }

      // --- KATANA FIRST-PERSON VIEWMODEL ---
      const hx = W * 0.77 + bobX + swingX * u;
      const hy = H * 0.94 + bobY + breath + swingY * u;
      ctx.translate(hx, hy);
      ctx.rotate(swingRot);
      ctx.scale(u, u);

      // Crimson Samurai Sleeve & Black Shinobi Gauntlet!
      ctx.fillStyle = '#9e2422';
      ctx.beginPath();
      ctx.roundRect(-30, 32, 94, 225, 20);
      ctx.fill();
      ctx.fillStyle = '#18181d';
      ctx.beginPath();
      ctx.roundRect(-22, -26, 74, 82, 18);
      ctx.fill();

      // Tsuka wrapped handle
      ctx.fillStyle = '#1b1412';
      ctx.beginPath();
      ctx.roundRect(-12, -98, 32, 134, 7);
      ctx.fill();
      ctx.fillStyle = '#b42626';
      for (let i = 0; i < 5; i++) ctx.fillRect(-12, -84 + i * 22, 32, 8);

      // Brass tsuba guard
      ctx.fillStyle = '#c89e44';
      ctx.beginPath();
      ctx.roundRect(-38, -110, 84, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#2c2214';
      ctx.fillRect(-26, -106, 60, 10);

      // Gleaming curved katana blade
      const bg = ctx.createLinearGradient(-20, -520, 32, -106);
      bg.addColorStop(0, '#f4f8fc');
      bg.addColorStop(0.5, '#b6c0c8');
      bg.addColorStop(1, '#687179');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-16, -110);
      ctx.quadraticCurveTo(-24, -330, -10, -530);
      ctx.lineTo(24, -552);
      ctx.quadraticCurveTo(22, -320, 18, -110);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-14, -114);
      ctx.quadraticCurveTo(-21, -330, -8, -526);
      ctx.stroke();

      // Real-time blood coating on blade!
      if (p.blade > 0.03) {
        const bLen = clamp(p.blade, 0, 1) * 410;
        ctx.fillStyle = 'rgba(136,6,12,0.94)';
        ctx.beginPath();
        ctx.moveTo(-11, -532);
        ctx.lineTo(-17, -110 - (410 - bLen));
        ctx.lineTo(19, -110 - (410 - bLen));
        ctx.lineTo(24, -552);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,145,135,0.32)';
        ctx.fillRect(-8, -510, 9, bLen * 0.45);
      }

      // Sparkling 4-point white star-glint on blade tip (Hit 3 Rising Uppercut!)
      if (tipGlint > 0.05) {
        ctx.save();
        ctx.translate(16, -544);
        const gr = 56 * tipGlint;
        ctx.fillStyle = `rgba(56,214,255,${(tipGlint * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, gr * 0.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(240,253,255,${tipGlint.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -gr);
        ctx.lineTo(gr * 0.18, -gr * 0.18);
        ctx.lineTo(gr, 0);
        ctx.lineTo(gr * 0.18, gr * 0.18);
        ctx.lineTo(0, gr);
        ctx.lineTo(-gr * 0.18, gr * 0.18);
        ctx.lineTo(-gr, 0);
        ctx.lineTo(-gr * 0.18, -gr * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (p.weapon === 1) {
      // --- 9MM PISTOL FIRST-PERSON VIEWMODEL ---
      const rc = p.recoil;
      const reloadDrop = p.reloadT > 0 ? Math.sin((p.reloadT / p.reloadDur) * Math.PI) * 280 : 0;
      const reloadTilt = p.reloadT > 0 ? Math.sin((p.reloadT / p.reloadDur) * Math.PI) * 0.45 : 0;
      const gx = W * 0.64 + bobX * 0.7;
      const gy = H * 0.94 + bobY * 0.7 + breath + (reloadDrop + rc * 55) * u;

      if (g.muzzle > 0) this.drawMuzzleFlash(ctx, gx - 20 * u, gy - 265 * u, 175 * u);

      ctx.translate(gx, gy);
      ctx.rotate(-0.04 - rc * 0.14 + reloadTilt);
      ctx.scale(u, u);

      ctx.fillStyle = '#364d3a';
      ctx.beginPath();
      ctx.roundRect(-34, 14, 118, 220, 26);
      ctx.fill();
      ctx.fillStyle = '#d4a384';
      ctx.beginPath();
      ctx.roundRect(-42, -94, 108, 128, 24);
      ctx.fill();
      ctx.fillStyle = '#191a1d';
      ctx.beginPath();
      ctx.moveTo(-26, -24);
      ctx.lineTo(38, -24);
      ctx.lineTo(54, -148);
      ctx.lineTo(-10, -148);
      ctx.closePath();
      ctx.fill();
      const slideBack = rc * 22 + (p.ammo === 0 && p.reloadT <= 0 ? 16 : 0);
      ctx.fillStyle = '#2d3138';
      ctx.beginPath();
      ctx.roundRect(-52, -238 + slideBack * 0.4, 72, 122, 8);
      ctx.fill();
      ctx.fillStyle = '#535862';
      ctx.fillRect(-44, -232 + slideBack * 0.4, 56, 78);
      ctx.fillStyle = '#090a0c';
      ctx.beginPath();
      ctx.arc(-16, -236 + slideBack * 0.4, 10, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#98ffbe';
      ctx.fillRect(-40, -158 + slideBack * 0.4, 10, 10);
      ctx.fillRect(0, -158 + slideBack * 0.4, 10, 10);
      ctx.fillRect(-20, -234 + slideBack * 0.4, 8, 8);
    } else if (p.weapon === 2) {
      // --- 12G MOSSBERG PUMP SHOTGUN VIEWMODEL ---
      const rc = p.recoil;
      const pumpPhase = p.fireCD > 0.1 && p.fireCD < 0.46 ? Math.sin(((p.fireCD - 0.1) / 0.36) * Math.PI) : 0;
      const reloadDrop = p.reloadT > 0 ? Math.sin((p.reloadT / p.reloadDur) * Math.PI) * 260 : 0;
      const gx = W * 0.66 + bobX * 0.65;
      const gy = H * 0.96 + bobY * 0.65 + breath + (reloadDrop + rc * 85) * u;

      if (g.muzzle > 0) this.drawMuzzleFlash(ctx, gx - 58 * u, gy - 360 * u, 260 * u);

      ctx.translate(gx, gy);
      ctx.rotate(-0.14 - rc * 0.22 + pumpPhase * 0.08);
      ctx.scale(u, u);

      // Receiver & stock
      ctx.fillStyle = '#5a361d';
      ctx.fillRect(-16, -60, 88, 220);
      ctx.fillStyle = '#23262c';
      ctx.beginPath();
      ctx.roundRect(-34, -195, 84, 160, 10);
      ctx.fill();
      // Heavy steel barrel + under-barrel magazine tube
      ctx.fillStyle = '#383d45';
      ctx.fillRect(-22, -390, 42, 220);
      ctx.fillStyle = '#5a616c';
      ctx.fillRect(-14, -390, 16, 215);
      // Glowing red bead sight
      ctx.fillStyle = '#ff4430';
      ctx.beginPath();
      ctx.arc(-2, -386, 6, 0, TAU);
      ctx.fill();
      // Ribbed wooden pump forend + gripping left hand!
      const pumpOff = pumpPhase * 52;
      ctx.fillStyle = '#7b4c28';
      ctx.beginPath();
      ctx.roundRect(-38, -285 + pumpOff, 76, 105, 14);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      for (let y = -270; y < -190; y += 16) ctx.fillRect(-36, y + pumpOff, 72, 4);
      ctx.fillStyle = '#d4a384';
      ctx.beginPath();
      ctx.roundRect(-56, -245 + pumpOff, 42, 66, 16);
      ctx.fill();
    } else if (p.weapon === 3) {
      // --- AK-47 ASSAULT RIFLE VIEWMODEL ---
      const rc = p.recoil;
      const reloadDrop = p.reloadT > 0 ? Math.sin((p.reloadT / p.reloadDur) * Math.PI) * 290 : 0;
      const gx = W * 0.65 + bobX * 0.6 + (rc > 0.3 ? (Math.random() - 0.5) * 14 * u : 0);
      const gy = H * 0.96 + bobY * 0.6 + breath + (reloadDrop + rc * 46) * u;

      if (g.muzzle > 0) this.drawMuzzleFlash(ctx, gx - 55 * u, gy - 365 * u, 225 * u);

      ctx.translate(gx, gy);
      ctx.rotate(-0.13 - rc * 0.1);
      ctx.scale(u, u);

      // Wooden buttstock & stamped steel receiver
      ctx.fillStyle = '#6c4122';
      ctx.fillRect(-10, -45, 76, 210);
      ctx.fillStyle = '#202328';
      ctx.beginPath();
      ctx.roundRect(-34, -205, 78, 175, 8);
      ctx.fill();
      // Dust cover rib
      ctx.fillStyle = '#363b42';
      ctx.fillRect(-22, -195, 50, 115);
      // Iconic wooden handguard
      ctx.fillStyle = '#845029';
      ctx.beginPath();
      ctx.roundRect(-30, -315, 62, 116, 10);
      ctx.fill();
      ctx.fillStyle = '#5c3418';
      ctx.fillRect(-30, -262, 62, 10);
      // Gas tube, barrel & hooded front sight post
      ctx.fillStyle = '#2d3138';
      ctx.fillRect(-16, -402, 26, 95);
      ctx.fillStyle = '#15171b';
      ctx.fillRect(-28, -396, 50, 12);
      ctx.fillRect(-6, -412, 8, 22);
      // Left support hand
      ctx.fillStyle = '#d4a384';
      ctx.beginPath();
      ctx.roundRect(-52, -265, 38, 64, 16);
      ctx.fill();
    } else {
      // --- MOSIN NAGANT SNIPER RIFLE VIEWMODEL ---
      const rc = p.recoil;
      const reloadDrop = p.reloadT > 0 ? Math.sin((p.reloadT / p.reloadDur) * Math.PI) * 300 : 0;
      const gx = W * 0.67 + bobX * 0.55;
      const gy = H * 0.97 + bobY * 0.55 + breath + (reloadDrop + rc * 105) * u;

      if (g.muzzle > 0) this.drawMuzzleFlash(ctx, gx - 65 * u, gy - 410 * u, 290 * u);

      ctx.translate(gx, gy);
      ctx.rotate(-0.15 - rc * 0.24);
      ctx.scale(u, u);

      // Long walnut rifle stock
      ctx.fillStyle = '#5b371c';
      ctx.beginPath();
      ctx.roundRect(-24, -335, 62, 480, 14);
      ctx.fill();
      // Steel receiver + bolt handle knob
      ctx.fillStyle = '#292d34';
      ctx.fillRect(-18, -210, 48, 128);
      ctx.fillStyle = '#9aa4ae';
      ctx.fillRect(28, -148, 36, 12);
      ctx.beginPath();
      ctx.arc(66, -142, 12, 0, TAU);
      ctx.fill();
      // Long heavy blued barrel
      ctx.fillStyle = '#333840';
      ctx.fillRect(-12, -455, 24, 248);
      ctx.fillStyle = '#181a1f';
      ctx.fillRect(-16, -455, 32, 22);
      // Telescopic sniper scope with tinted glass lens!
      ctx.fillStyle = '#14161a';
      ctx.beginPath();
      ctx.roundRect(-24, -278, 52, 178, 22);
      ctx.fill();
      ctx.fillStyle = '#2b313a';
      ctx.fillRect(-20, -245, 44, 18);
      ctx.fillRect(-20, -152, 44, 18);
      ctx.fillStyle = 'rgba(110,190,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(2, -104, 20, 14, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBombViewmodel(
    g: Game,
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    bobX: number,
    bobY: number,
    breath: number,
    u: number,
  ) {
    const kind: BombKind = g.bombThrowT > 0 ? g.bombThrowKind : g.selectedBomb;
    const sp = BOMB_SPECS.find((b) => b.kind === kind);
    const f = g.bombThrowT > 0 ? clamp(1 - g.bombThrowT / 0.3, 0, 1) : 0;
    const wind = f === 0 ? 0 : f < 0.25 ? -f / 0.25 : f < 0.58 ? -1 + ((f - 0.25) / 0.33) * 2.4 : 1.4 - ((f - 0.58) / 0.42) * 1.4;
    const gx = W * 0.64 + bobX * 0.6 - wind * 150 * u;
    const gy = H * 0.8 + bobY * 0.6 + breath - wind * 170 * u;
    if (f >= 0.42 && f <= 0.92) return;

    ctx.translate(gx, gy);
    ctx.rotate(-0.14 - wind * 0.45);
    ctx.scale(u, u);

    // Forearm + gloved samurai hand holding bomb
    ctx.fillStyle = '#1f232b';
    ctx.beginPath();
    ctx.roundRect(10, 42, 74, 210, 24);
    ctx.fill();
    ctx.fillStyle = '#d1a887';
    ctx.beginPath();
    ctx.roundRect(-24, -18, 86, 82, 26);
    ctx.fill();

    if (kind === 'c4') {
      ctx.fillStyle = '#383d3b';
      ctx.fillRect(-70, -118, 128, 92);
      ctx.strokeStyle = '#ff2e4c';
      ctx.lineWidth = 6;
      ctx.strokeRect(-70, -118, 128, 92);
      ctx.fillStyle = '#101418';
      ctx.fillRect(-52, -98, 92, 34);
      ctx.fillStyle = '#ff5a6e';
      ctx.font = "700 22px 'Oswald','Arial Narrow',sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('7355608', -6, -73);
      ctx.fillStyle = Math.sin(g.time * 16) > 0 ? '#ff2030' : '#4a0c12';
      ctx.beginPath();
      ctx.arc(36, -42, 10, 0, TAU);
      ctx.fill();
    } else if (kind === 'molotov') {
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.ellipse(-6, -68, 42, 62, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-20, -158, 28, 44);
      ctx.fillStyle = '#e5d5b7';
      ctx.fillRect(-16, -186, 20, 32);
      const flick = 1 + Math.sin(g.time * 24) * 0.16;
      ctx.fillStyle = '#ff7b18';
      ctx.beginPath();
      ctx.arc(-6, -196, 24 * flick, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath();
      ctx.arc(-6, -196, 12 * flick, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = kind === 'he' ? '#3d4f3a' : kind === 'flash' ? '#d8e4ec' : '#64748b';
      ctx.beginPath();
      ctx.roundRect(-48, -138, 86, 122, 34);
      ctx.fill();
      ctx.fillStyle = sp?.color ?? '#ff6438';
      ctx.fillRect(-48, -94, 86, 18);
      ctx.fillStyle = '#1e242b';
      ctx.fillRect(-26, -162, 42, 26);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(28, -152, 18, 0, TAU);
      ctx.stroke();
    }
  }

  private drawMuzzleFlash(ctx: CanvasRenderingContext2D, mx: number, my: number, r: number) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(mx, my, 4, mx, my, r);
    gr.addColorStop(0, 'rgba(255,252,220,0.98)');
    gr.addColorStop(0.32, 'rgba(255,190,70,0.72)');
    gr.addColorStop(1, 'rgba(255,95,20,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
