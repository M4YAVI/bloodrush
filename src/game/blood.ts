import { CH_X, CH_Y, CHUNK, MAP_H, MAP_W, PROJ, type Obstacle, type World } from './world';
import { clamp, mkCanvas, rand, TAU } from './util';

export type BloodKind = 'red' | 'yellow' | 'purple' | 'green';

interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  mist: boolean;
  fresh: number;
  kind: BloodKind;
}
interface Rivulet {
  x: number;
  y: number;
  a: number;
  speed: number;
  r: number;
  life: number;
  max: number;
  acc: number;
  kind: BloodKind;
}
interface Lobe {
  ox: number;
  oy: number;
  r: number;
  max: number;
  rate: number;
}
interface Pool {
  x: number;
  y: number;
  lobes: Lobe[];
  timer: number;
  glint: number;
  rivs: number;
  age: number;
  kind: BloodKind;
}
interface Puff {
  x: number;
  y: number;
  z: number;
  r: number;
  vr: number;
  life: number;
  max: number;
  vx: number;
  vy: number;
  kind: BloodKind;
}
interface Tile {
  gc: HTMLCanvasElement | null;
  g: CanvasRenderingContext2D | null;
  wc: HTMLCanvasElement | null;
  w: CanvasRenderingContext2D | null;
  wetT: number;
  active: boolean;
}

export interface SprayOpts {
  x: number;
  y: number;
  z?: number;
  ang: number;
  spread: number;
  n: number;
  v0: number;
  v1: number;
  r0: number;
  r1: number;
  vz0?: number;
  vz1?: number;
  fresh?: number;
  pow?: number;
  kind?: BloodKind;
}

const GRAV = 900;
export const WG = 32;
export const WCOLS = MAP_W / WG;
export const WROWS = MAP_H / WG;
const MAX_DROPS = 2600;
const SL = Math.hypot(0.35, 1);
const SLOPE_X = 0.35 / SL;
const SLOPE_Y = 1 / SL;

export class BloodSystem {
  amount = 1;
  liquid = true;
  litres = 0;
  time = 0;
  drops: Drop[] = [];
  puffs: Puff[] = [];
  private rivs: Rivulet[] = [];
  private pools: Pool[] = [];
  private tiles: Tile[] = [];
  private wet = new Float32Array(WCOLS * WROWS);
  private wetPal: string[] = [];
  private dryPal: string[] = [];
  private yellowWetPal: string[] = [];
  private yellowDryPal: string[] = [];
  private purpleWetPal: string[] = [];
  private purpleDryPal: string[] = [];
  private greenWetPal: string[] = [];
  private greenDryPal: string[] = [];
  private fadeTimer = 0;
  private decayTimer = 0;

  constructor(private world: World) {
    for (let i = 0; i < CH_X * CH_Y; i++) {
      this.tiles.push({ gc: null, g: null, wc: null, w: null, wetT: -999, active: false });
    }
    // 1. Humans (modern soldiers, ancient warriors, raiders, player): PURE CRIMSON RED
    for (let i = 0; i < 16; i++) this.wetPal.push(`rgba(${112 + i * 5},${3 + Math.floor(i * 0.5)},${7 + Math.floor(i * 0.5)},0.95)`);
    for (let i = 0; i < 8; i++) this.dryPal.push(`rgba(${54 + i * 5},${6 + Math.floor(i * 0.4)},${8 + (i % 3)},0.92)`);
    // 2. Wild Animals & Dinosaurs: BRIGHT GOLDEN YELLOW
    for (let i = 0; i < 16; i++) this.yellowWetPal.push(`rgba(${198 + i * 3},${152 + i * 5},${8 + i * 2},0.94)`);
    for (let i = 0; i < 8; i++) this.yellowDryPal.push(`rgba(${112 + i * 8},${84 + i * 6},${6 + i * 2},0.92)`);
    // 3. Aliens: NEON ROYAL VIOLET PURPLE
    for (let i = 0; i < 16; i++) this.purpleWetPal.push(`rgba(${128 + i * 6},${22 + i * 2},${176 + i * 5},0.94)`);
    for (let i = 0; i < 8; i++) this.purpleDryPal.push(`rgba(${64 + i * 6},${14 + i * 2},${92 + i * 6},0.92)`);
    // 4. Zombies: TOXIC ACID GREEN
    for (let i = 0; i < 16; i++) this.greenWetPal.push(`rgba(${24 + i * 4},${156 + i * 6},${44 + i * 3},0.94)`);
    for (let i = 0; i < 8; i++) this.greenDryPal.push(`rgba(${16 + i * 3},${74 + i * 7},${22 + i * 3},0.92)`);
  }

  private ensureTile(tx: number, ty: number): Tile {
    const t = this.tiles[ty * CH_X + tx];
    if (!t.gc) {
      t.gc = this.world.ensureChunk(tx, ty);
      t.g = t.gc.getContext('2d')!;
    }
    return t;
  }

  // ------------------------------------------------------------ stamping
  private stamp(
    x: number,
    y: number,
    rx: number,
    ry: number,
    ang: number,
    fresh: number,
    hl: boolean,
    dryOnly = false,
    ga = 1,
    kind: BloodKind = 'red',
  ) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
    const m = Math.max(rx, ry) + 1.5;
    const tx0 = Math.max(0, Math.floor((x - m) / CHUNK));
    const tx1 = Math.min(CH_X - 1, Math.floor((x + m) / CHUNK));
    const ty0 = Math.max(0, Math.floor((y - m) / CHUNK));
    const ty1 = Math.min(CH_Y - 1, Math.floor((y + m) / CHUNK));
    const wi = clamp(Math.floor(fresh * 15), 0, 15);
    const di = dryOnly ? 1 : Math.floor(Math.random() * 6);
    const dryCol =
      kind === 'yellow'
        ? this.yellowDryPal[di]
        : kind === 'purple'
          ? this.purpleDryPal[di]
          : kind === 'green'
            ? this.greenDryPal[di]
            : this.dryPal[di];
    const wetCol =
      kind === 'yellow'
        ? this.yellowWetPal[wi]
        : kind === 'purple'
          ? this.purpleWetPal[wi]
          : kind === 'green'
            ? this.greenWetPal[wi]
            : this.wetPal[wi];
    const hlCol =
      kind === 'yellow'
        ? 'rgba(255,248,185,0.42)'
        : kind === 'purple'
          ? 'rgba(232,185,255,0.40)'
          : kind === 'green'
            ? 'rgba(205,255,205,0.40)'
            : 'rgba(255,165,155,0.30)';
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = this.ensureTile(tx, ty);
        const g = t.g!;
        const lx = x - tx * CHUNK;
        const ly = y - ty * CHUNK;
        if (ga < 1) g.globalAlpha = ga;
        g.fillStyle = dryCol;
        g.beginPath();
        g.ellipse(lx, ly, rx, ry, ang, 0, TAU);
        g.fill();
        if (ga < 1) g.globalAlpha = 1;
        if (!dryOnly) {
          if (!t.wc) {
            t.wc = mkCanvas(CHUNK, CHUNK);
            t.w = t.wc.getContext('2d')!;
          }
          const w = t.w!;
          if (ga < 1) w.globalAlpha = ga;
          w.fillStyle = wetCol;
          w.beginPath();
          w.ellipse(lx, ly, rx, ry, ang, 0, TAU);
          w.fill();
          if (hl && rx > 2.2) {
            w.fillStyle = hlCol;
            w.beginPath();
            w.ellipse(lx - rx * 0.25, ly - ry * 0.3, rx * 0.38, ry * 0.24, ang - 0.5, 0, TAU);
            w.fill();
          }
          if (ga < 1) w.globalAlpha = 1;
          t.wetT = this.time;
          t.active = true;
        }
      }
    }
    if (!dryOnly) this.addWet(x, y, Math.max(rx, ry) * ga);
  }

  private glint(x: number, y: number, r: number) {
    const tx = Math.floor(x / CHUNK);
    const ty = Math.floor(y / CHUNK);
    if (tx < 0 || ty < 0 || tx >= CH_X || ty >= CH_Y) return;
    const t = this.tiles[ty * CH_X + tx];
    if (!t.w) return;
    t.w.fillStyle = 'rgba(255,175,165,0.20)';
    t.w.beginPath();
    t.w.ellipse(x - tx * CHUNK - r * 0.25, y - ty * CHUNK - r * 0.3, r * 0.45, r * 0.22, -0.6, 0, TAU);
    t.w.fill();
  }

  private addWet(x: number, y: number, r: number) {
    const rc = Math.min(3, Math.ceil(r / WG));
    const cx = Math.floor(x / WG);
    const cy = Math.floor(y / WG);
    const amt = clamp(r / 7, 0.14, 1) * 0.6;
    for (let dy = -rc; dy <= rc; dy++)
      for (let dx = -rc; dx <= rc; dx++) {
        if (dx * dx + dy * dy > rc * rc + 1) continue;
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx < 0 || gy < 0 || gx >= WCOLS || gy >= WROWS) continue;
        const i = gy * WCOLS + gx;
        this.wet[i] = Math.min(1, this.wet[i] + amt);
      }
  }

  wetAt(x: number, y: number) {
    const gx = Math.floor(x / WG);
    const gy = Math.floor(y / WG);
    if (gx < 0 || gy < 0 || gx >= WCOLS || gy >= WROWS) return 0;
    return this.wet[gy * WCOLS + gx];
  }

  get wetGrid(): Float32Array {
    return this.wet;
  }

  // ------------------------------------------------------------ emitters
  spray(o: SprayOpts) {
    const n = Math.round(o.n * this.amount);
    const z0 = o.z ?? 20;
    const kind: BloodKind = o.kind ?? 'red';
    for (let i = 0; i < n && this.drops.length < MAX_DROPS; i++) {
      const a = o.ang + (Math.random() + Math.random() - 1) * o.spread;
      const k = Math.pow(Math.random(), o.pow ?? 2.2);
      const r = o.r0 + k * (o.r1 - o.r0);
      const sp = rand(o.v0, o.v1) * (1.1 - (r / (o.r1 + 0.01)) * 0.35);
      // spawn each droplet a random fraction of a frame down its path so the burst starts as a spread streak, not a clump
      const t0 = Math.random() * 0.045;
      const vz = rand(o.vz0 ?? 20, o.vz1 ?? 160);
      this.drops.push({
        x: o.x + rand(-2, 2) + Math.cos(a) * sp * t0,
        y: o.y + rand(-2, 2) + Math.sin(a) * sp * t0,
        z: z0 + rand(-6, 8) + vz * t0,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz,
        r,
        life: 1,
        mist: false,
        fresh: o.fresh ?? rand(0.4, 1),
        kind,
      });
      this.litres += r * r * r * 0.00007;
    }
  }

  mist(x: number, y: number, z: number, ang: number, n: number, kind: BloodKind = 'red') {
    const c = Math.round(n * this.amount);
    for (let i = 0; i < c && this.drops.length < MAX_DROPS; i++) {
      const a = ang + (Math.random() + Math.random() - 1) * 1.0;
      const sp = rand(40, 240);
      this.drops.push({
        x,
        y,
        z: z + rand(-4, 6),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: rand(0, 90),
        r: rand(0.5, 1.0),
        life: rand(0.3, 0.7),
        mist: true,
        fresh: 1,
        kind,
      });
    }
    const pc = Math.min(4, Math.round(2 * this.amount));
    for (let i = 0; i < pc; i++) {
      const a = ang + rand(-0.6, 0.6);
      const sp = rand(30, 90);
      this.puffs.push({ x, y, z: z + rand(-4, 4), r: rand(5, 9), vr: rand(30, 60), life: rand(0.35, 0.6), max: 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind });
    }
  }

  /** arterial spurt */
  spurt(x: number, y: number, z: number, ang: number, power: number, kind: BloodKind = 'red') {
    this.spray({ x, y, z, ang, spread: 0.14, n: 12 * power, v0: 180, v1: 380, r0: 1.3, r1: 3.4, vz0: 70, vz1: 190, fresh: 1, pow: 1.4, kind });
  }

  drip(x: number, y: number, z: number, kind: BloodKind = 'red') {
    if (this.drops.length >= MAX_DROPS) return;
    this.drops.push({ x, y, z, vx: rand(-14, 14), vy: rand(-14, 14), vz: rand(-10, 20), r: rand(1.2, 2.3), life: 1, mist: false, fresh: rand(0.5, 1), kind });
  }

  /** immediate heavy splash on the floor */
  groundSplat(x: number, y: number, ang: number, size: number, kind: BloodKind = 'red') {
    const n = Math.round((3 + size * 3) * this.amount);
    for (let i = 0; i < n; i++) {
      const d = rand(0, 26 * size);
      const px = x + Math.cos(ang) * d + rand(-8, 8);
      const py = y + Math.sin(ang) * d + rand(-8, 8);
      const r = rand(3, 8) * Math.sqrt(size);
      this.stamp(px, py, r * rand(1.1, 1.8), r * rand(0.6, 1), ang + rand(-0.4, 0.4), rand(0.6, 1), true, false, 1, kind);
      if (Math.random() < 0.6) {
        const dd = rand(10, 40) * size;
        this.stamp(px + Math.cos(ang) * dd, py + Math.sin(ang) * dd, rand(0.8, 2.2), rand(0.7, 1.6), ang, 0.8, true, false, 1, kind);
      }
    }
    this.litres += size * 0.02;
  }

  addPool(x: number, y: number, size: number, dry = false, kind: BloodKind = 'red') {
    const lobes: Lobe[] = [];
    const n = 5 + Math.floor(size * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * 14 * size;
      lobes.push({ ox: Math.cos(a) * d, oy: Math.sin(a) * d, r: 2, max: rand(11, 24) * size, rate: rand(5, 10) * (0.6 + size * 0.4) });
    }
    if (dry) {
      for (const l of lobes) {
        for (let k = 0; k < 3; k++) {
          this.stamp(x + l.ox + rand(-2, 2), y + l.oy + rand(-2, 2), l.max * rand(0.7, 1), l.max * rand(0.65, 0.95), rand(0, 3), 0.2, false, true, 1, kind);
        }
      }
      return;
    }
    this.pools.push({ x, y, lobes, timer: 0, glint: 0.3, rivs: 0, age: 0, kind });
  }

  addRivulet(x: number, y: number, ang?: number, kind: BloodKind = 'red') {
    if (this.rivs.length > 70) return;
    const a = ang ?? Math.atan2(SLOPE_Y, SLOPE_X) + rand(-0.9, 0.9);
    const life = rand(2.5, 6);
    this.rivs.push({ x, y, a, speed: rand(14, 30), r: rand(1.4, 2.6), life, max: life, acc: 0, kind });
  }

  smear(x0: number, y0: number, x1: number, y1: number, w: number, fresh = 0.8, ga = 1, kind: BloodKind = 'red') {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 0.5) return;
    const a = Math.atan2(y1 - y0, x1 - x0);
    const n = Math.max(1, Math.ceil(d / 3));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.stamp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 3.4, w * rand(0.85, 1.1), a, fresh, false, false, ga, kind);
    }
  }

  footprint(x: number, y: number, ang: number, alpha: number, side: number) {
    const px = x + Math.cos(ang + Math.PI / 2) * side * 4.5;
    const py = y + Math.sin(ang + Math.PI / 2) * side * 4.5;
    const ga = clamp(alpha, 0.1, 0.95);
    this.stamp(px + Math.cos(ang) * 2, py + Math.sin(ang) * 2, 5.4, 3, ang, 0.75, false, false, ga);
    this.stamp(px - Math.cos(ang) * 5.5, py - Math.sin(ang) * 5.5, 2.4, 2.2, ang, 0.75, false, false, ga);
  }

  // ------------------------------------------------------------ simulation
  update(dt: number) {
    if (dt <= 0) return;
    this.time += dt;

    // wet layer fading (liquid slowly dries into dark matte)
    this.fadeTimer += dt;
    if (this.fadeTimer > 0.1) {
      this.fadeTimer = 0;
      for (const t of this.tiles) {
        if (!t.active || !t.w) continue;
        if (this.time - t.wetT > 15) {
          t.w.clearRect(0, 0, CHUNK, CHUNK);
          t.active = false;
        } else {
          t.w.globalCompositeOperation = 'destination-out';
          t.w.fillStyle = 'rgba(0,0,0,0.03)';
          t.w.fillRect(0, 0, CHUNK, CHUNK);
          t.w.globalCompositeOperation = 'source-over';
        }
      }
    }
    this.decayTimer += dt;
    if (this.decayTimer > 0.3) {
      this.decayTimer = 0;
      const w = this.wet;
      for (let i = 0; i < w.length; i++) if (w[i] > 0) w[i] = w[i] < 0.012 ? 0 : w[i] * 0.972;
    }

    // droplets
    const ds = this.drops;
    for (let i = ds.length - 1; i >= 0; i--) {
      const d = ds[i];
      d.vz -= GRAV * dt;
      const drag = Math.max(0, 1 - (d.mist ? 3.5 : 0.55) * dt);
      d.vx *= drag;
      d.vy *= drag;
      const px = d.x;
      const py = d.y;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      let remove = false;
      if (d.z < 50 && (d.vx !== 0 || d.vy !== 0)) {
        const o = this.world.solidAt(d.x, d.y);
        if (o && d.z < o.height) {
          this.hitObstacle(d, o, px, py);
          remove = true;
        }
      }
      if (!remove && d.z <= 0) {
        this.land(d);
        remove = true;
      }
      if (!remove && d.mist) {
        d.life -= dt;
        if (d.life <= 0) {
          this.stamp(d.x, d.y, rand(0.6, 1.1), rand(0.5, 0.9), 0, 0.8, false, false, 0.6, d.kind);
          remove = true;
        }
      }
      if (!remove && (d.x < 0 || d.y < 0 || d.x > MAP_W || d.y > MAP_H)) remove = true;
      if (remove) {
        ds[i] = ds[ds.length - 1];
        ds.pop();
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      p.r += p.vr * dt;
      p.vr *= 1 - 2.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
      p.z += 10 * dt;
      if (p.life <= 0) {
        this.puffs[i] = this.puffs[this.puffs.length - 1];
        this.puffs.pop();
      }
    }

    // pools
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.age += dt;
      p.timer -= dt;
      if (p.timer > 0) continue;
      p.timer = 0.07;
      let grown = false;
      for (const l of p.lobes) {
        if (l.r < l.max) {
          const g = l.rate * 0.07 * (1 - (l.r / l.max) * 0.75) + 0.06;
          l.r = Math.min(l.max, l.r + g);
          this.stamp(p.x + l.ox + rand(-0.8, 0.8), p.y + l.oy + rand(-0.8, 0.8), l.r * rand(0.96, 1.05), l.r * rand(0.9, 1.0), rand(0, 3), 0.5, false, false, 1, p.kind);
          this.litres += g * l.r * 0.0007;
          grown = true;
        }
      }
      p.glint -= 0.07;
      if (p.glint <= 0 && grown) {
        p.glint = 0.3;
        const l = p.lobes[Math.floor(Math.random() * p.lobes.length)];
        this.glint(p.x + l.ox, p.y + l.oy, l.r);
      }
      if (p.age > 1.2 && p.rivs < 3 && Math.random() < 0.06) {
        const l = p.lobes[Math.floor(Math.random() * p.lobes.length)];
        this.addRivulet(p.x + l.ox, p.y + l.oy, undefined, p.kind);
        p.rivs++;
      }
      if (!grown) {
        this.pools[i] = this.pools[this.pools.length - 1];
        this.pools.pop();
      }
    }

    // rivulets (blood running across the floor)
    for (let i = this.rivs.length - 1; i >= 0; i--) {
      const r = this.rivs[i];
      r.life -= dt;
      const k = Math.max(0, r.life / r.max);
      const sp = r.speed * k;
      // wobble + gentle slope pull
      r.a += (Math.random() - 0.5) * 3 * dt;
      const sa = Math.atan2(SLOPE_Y, SLOPE_X);
      r.a += Math.sin(sa - r.a) * 0.9 * dt;
      const nx = r.x + Math.cos(r.a) * sp * dt;
      const ny = r.y + Math.sin(r.a) * sp * dt;
      if (r.life <= 0 || this.world.solidAt(nx, ny)) {
        this.stamp(r.x, r.y, r.r * 1.5, r.r * 1.3, 0, 0.6, true, false, 1, r.kind);
        this.rivs[i] = this.rivs[this.rivs.length - 1];
        this.rivs.pop();
        continue;
      }
      r.acc += Math.hypot(nx - r.x, ny - r.y);
      r.x = nx;
      r.y = ny;
      if (r.acc > 2) {
        r.acc = 0;
        const rr = r.r * (0.55 + 0.45 * k);
        this.stamp(r.x, r.y, rr * 1.4, rr, r.a, 0.55, false, false, 1, r.kind);
      }
    }
  }

  private hitObstacle(d: Drop, o: Obstacle, px: number, py: number) {
    const faceKinds = o.kind !== 'tree' && o.kind !== 'barrel' && o.kind !== 'rock' && o.kind !== 'lamp' && o.kind !== 'fire' && o.kind !== 'fence';
    if (!o.circle && faceKinds && py >= o.y + o.h - 0.01 && d.vy < 0 && !d.mist) {
      const faceH = o.height * PROJ;
      const v = clamp(faceH - d.z * PROJ, 1.5, Math.max(2, faceH - 1));
      if (o.splats.length < 40) o.splats.push({ u: clamp(d.x - o.x, 2, o.w - 2), v, r: d.r * 0.9 + 0.4 });
      this.stamp(d.x, o.y + o.h + 2, d.r * 1.3, d.r * 0.8, 0, d.fresh, true, false, 1, d.kind);
    } else if (!d.mist) {
      this.stamp(px, py, d.r * 1.3, d.r * 0.9, Math.atan2(d.vy, d.vx), d.fresh, true, false, 1, d.kind);
    }
  }

  private land(d: Drop) {
    const sp = Math.hypot(d.vx, d.vy);
    const ang = Math.atan2(d.vy, d.vx);
    if (d.mist) {
      this.stamp(d.x, d.y, rand(0.6, 1.2), rand(0.5, 0.9), ang, 0.8, false, false, 0.7, d.kind);
      return;
    }
    const stretch = 1 + Math.min(sp / 170, 3.2);
    const R = d.r * 1.35;
    const rx = R * Math.sqrt(stretch);
    const ry = (R / Math.sqrt(stretch)) * 1.05;
    this.stamp(d.x, d.y, rx, ry, ang, d.fresh, true, false, 1, d.kind);
    if (d.r > 2.2 && sp > 130) {
      const n = Math.min(4, Math.floor(d.r * 0.9));
      for (let k = 0; k < n; k++) {
        const dd = rand(rx, rx * 2.6 + 6);
        this.stamp(d.x + Math.cos(ang) * dd + rand(-3, 3), d.y + Math.sin(ang) * dd + rand(-3, 3), rand(0.6, 1.5), rand(0.5, 1.1), ang, d.fresh, false, false, 1, d.kind);
      }
    }
    if (d.r > 3 && Math.random() < 0.18) this.addRivulet(d.x, d.y, ang + rand(-0.5, 0.5), d.kind);
  }

  // ------------------------------------------------------------ rendering
  drawGround(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
    const cx0 = clamp(Math.floor(x0 / CHUNK), 0, CH_X - 1);
    const cx1 = clamp(Math.floor(x1 / CHUNK), 0, CH_X - 1);
    const cy0 = clamp(Math.floor(y0 / CHUNK), 0, CH_Y - 1);
    const cy1 = clamp(Math.floor(y1 / CHUNK), 0, CH_Y - 1);
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const t = this.ensureTile(cx, cy);
        ctx.drawImage(t.gc!, cx * CHUNK, cy * CHUNK);
        if (t.wc && t.active) ctx.drawImage(t.wc, cx * CHUNK, cy * CHUNK);
      }
  }

  /** Draws airborne blood. Small droplets + mist on `ctx`, larger droplets on the gooey liquid layer `goo`. Returns number of goo drops. */
  drawAir(ctx: CanvasRenderingContext2D, goo: CanvasRenderingContext2D | null, x0: number, y0: number, x1: number, y1: number) {
    ctx.lineCap = 'round';
    for (const p of this.puffs) {
      const sy = p.y - p.z * PROJ;
      if (p.x < x0 - 30 || p.x > x1 + 30 || sy < y0 - 30 || sy > y1 + 30) continue;
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1) * 0.22;
      ctx.fillStyle =
        p.kind === 'yellow'
          ? 'rgb(250,208,32)'
          : p.kind === 'purple'
            ? 'rgb(176,54,240)'
            : p.kind === 'green'
              ? 'rgb(42,224,78)'
              : 'rgb(170,14,20)';
      ctx.beginPath();
      ctx.arc(p.x, sy, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    let nGoo = 0;
    if (goo) goo.lineCap = 'round';
    ctx.strokeStyle = 'rgb(132,8,14)';
    for (const d of this.drops) {
      const sy = d.y - d.z * PROJ;
      if (d.x < x0 - 30 || d.x > x1 + 30 || sy < y0 - 30 || sy > y1 + 30) continue;
      const vsx = d.vx;
      const vsy = d.vy - d.vz * PROJ;
      const sp = Math.hypot(vsx, vsy);
      const len = Math.min(sp * 0.022, 26);
      const nx = sp > 1 ? vsx / sp : 0;
      const ny = sp > 1 ? vsy / sp : 0;
      const ax = d.x - nx * len;
      const ay = sy - ny * len;
      if (d.kind === 'yellow' || d.kind === 'purple' || d.kind === 'green') {
        // Strict per-faction airborne droplets: zero red cross-contamination!
        ctx.globalAlpha = d.mist ? clamp(d.life * 2.2, 0, 0.85) : 0.96;
        ctx.strokeStyle =
          d.kind === 'yellow'
            ? d.fresh > 0.7 ? '#ffe038' : '#c99408'
            : d.kind === 'purple'
              ? d.fresh > 0.7 ? '#cc4aff' : '#7e1cb8'
              : d.fresh > 0.7 ? '#42f568' : '#1b9c3a';
        ctx.lineWidth = d.r * 2.1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(d.x, sy);
        ctx.stroke();
        if (d.r > 2 && !d.mist) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = d.kind === 'yellow' ? '#fffbd0' : d.kind === 'purple' ? '#f3d8ff' : '#d6ffde';
          ctx.beginPath();
          ctx.arc(d.x - d.r * 0.3, sy - d.r * 0.35, d.r * 0.34, 0, TAU);
          ctx.fill();
        }
      } else if (d.mist) {
        ctx.strokeStyle = 'rgb(132,8,14)';
        ctx.globalAlpha = clamp(d.life * 2.2, 0, 0.85);
        ctx.lineWidth = d.r * 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(d.x, sy);
        ctx.stroke();
      } else if (goo && d.r >= 1.7) {
        goo.lineWidth = d.r * 2.1;
        goo.strokeStyle = d.fresh > 0.75 ? '#8e0a10' : '#74080d';
        goo.beginPath();
        goo.moveTo(ax, ay);
        goo.lineTo(d.x, sy);
        goo.stroke();
        nGoo++;
      } else {
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = d.r * 2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(d.x, sy);
        ctx.stroke();
        if (d.r > 2 && !goo) {
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = '#ffb0a8';
          ctx.beginPath();
          ctx.arc(d.x - d.r * 0.3, sy - d.r * 0.35, d.r * 0.32, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    return nGoo;
  }
}
