import * as THREE from 'three';

/**
 * Exact 4-faction Battleworld blood palette ported from `src/game/blood.ts`
 * directly into 3D Terra Nova:
 * - Humans / Warriors: pure arterial crimson red with glossy wet glint
 * - Beasts / Animals: bright golden yellow
 * - Aliens: neon royal violet purple
 * - Zombies / Undead: toxic acid green
 */
export type BattleBloodKind = 'red' | 'yellow' | 'purple' | 'green';

interface BloodDrop3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  maxLife: number;
  mist: boolean;
  fresh: number;
  kind: BattleBloodKind;
}

interface BloodLobe {
  ox: number;
  oz: number;
  r: number;
  max: number;
  rate: number;
}

interface BloodPool3D {
  x: number;
  z: number;
  lobes: BloodLobe[];
  timer: number;
  glint: number;
  rivs: number;
  age: number;
  kind: BattleBloodKind;
}

interface BloodRivulet3D {
  x: number;
  z: number;
  ang: number;
  speed: number;
  r: number;
  life: number;
  max: number;
  acc: number;
  kind: BattleBloodKind;
}

const CANVAS_SIZE = 1024;
const WORLD_SPAN = 112; // covers full Fort-vs-Fort valley (54m + both forts + flanks)
const PX_PER_M = CANVAS_SIZE / WORLD_SPAN;
const MAX_AIR_DROPS = 900;
const GRAV = 15.5;
const TAU = Math.PI * 2;

const WET_PAL: Record<BattleBloodKind, string[]> = {
  red: Array.from({ length: 16 }, (_, i) => `rgba(${118 + i * 5},${4 + Math.floor(i * 0.5)},${8 + Math.floor(i * 0.5)},0.96)`),
  yellow: Array.from({ length: 16 }, (_, i) => `rgba(${198 + i * 3},${152 + i * 5},${8 + i * 2},0.94)`),
  purple: Array.from({ length: 16 }, (_, i) => `rgba(${128 + i * 6},${22 + i * 2},${176 + i * 5},0.94)`),
  green: Array.from({ length: 16 }, (_, i) => `rgba(${24 + i * 4},${156 + i * 6},${44 + i * 3},0.94)`),
};

const DRY_PAL: Record<BattleBloodKind, string[]> = {
  red: Array.from({ length: 8 }, (_, i) => `rgba(${58 + i * 5},${5 + Math.floor(i * 0.4)},${8 + (i % 3)},0.94)`),
  yellow: Array.from({ length: 8 }, (_, i) => `rgba(${112 + i * 8},${84 + i * 6},${6 + i * 2},0.92)`),
  purple: Array.from({ length: 8 }, (_, i) => `rgba(${64 + i * 6},${14 + i * 2},${92 + i * 6},0.92)`),
  green: Array.from({ length: 8 }, (_, i) => `rgba(${16 + i * 3},${74 + i * 7},${22 + i * 3},0.92)`),
};

const GLINT_COL: Record<BattleBloodKind, string> = {
  red: 'rgba(255,165,155,0.34)',
  yellow: 'rgba(255,248,185,0.44)',
  purple: 'rgba(232,185,255,0.42)',
  green: 'rgba(205,255,205,0.42)',
};

const DROP_HEX: Record<BattleBloodKind, number> = {
  red: 0x990b12,
  yellow: 0xe6b414,
  purple: 0xa62ee8,
  green: 0x26d14a,
};

const MIST_HEX: Record<BattleBloodKind, number> = {
  red: 0x6e060b,
  yellow: 0xc29208,
  purple: 0x7219a8,
  green: 0x16802c,
};

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function toneToBattleBlood(tone?: 'red' | 'green' | 'zombie' | 'demon' | 'yellow' | 'purple'): BattleBloodKind {
  if (tone === 'green' || tone === 'zombie') return 'green';
  if (tone === 'yellow') return 'yellow';
  if (tone === 'purple') return 'purple';
  return 'red';
}

export class BattleBlood3D {
  private dryCanvas: HTMLCanvasElement;
  private dryCtx: CanvasRenderingContext2D;
  private wetCanvas: HTMLCanvasElement;
  private wetCtx: CanvasRenderingContext2D;
  private compCanvas: HTMLCanvasElement;
  private compCtx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private mesh: THREE.Mesh;

  private centerX = 0;
  private centerZ = 0;
  private dirty = false;
  private fadeTimer = 0;
  private uploadTimer = 0;

  private drops: BloodDrop3D[] = [];
  private pools: BloodPool3D[] = [];
  private rivs: BloodRivulet3D[] = [];

  private dropMesh: THREE.InstancedMesh;
  private mistMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private tmpCol = new THREE.Color();

  litres = 0;
  amount = 1.25;

  constructor(private scene: THREE.Scene) {
    this.dryCanvas = document.createElement('canvas');
    this.dryCanvas.width = this.dryCanvas.height = CANVAS_SIZE;
    this.dryCtx = this.dryCanvas.getContext('2d')!;

    this.wetCanvas = document.createElement('canvas');
    this.wetCanvas.width = this.wetCanvas.height = CANVAS_SIZE;
    this.wetCtx = this.wetCanvas.getContext('2d')!;

    this.compCanvas = document.createElement('canvas');
    this.compCanvas.width = this.compCanvas.height = CANVAS_SIZE;
    this.compCtx = this.compCanvas.getContext('2d')!;

    this.tex = new THREE.CanvasTexture(this.compCanvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;

    const geo = new THREE.PlaneGeometry(WORLD_SPAN, WORLD_SPAN);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = 0.036;
    this.mesh.renderOrder = 2;
    this.scene.add(this.mesh);

    // Glossy 3D airborne blood droplet streaks (Battleworld arterial fountain look!)
    this.dropMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 6, 5),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.16,
        metalness: 0.08,
      }),
      MAX_AIR_DROPS,
    );
    this.dropMesh.frustumCulled = false;
    this.dropMesh.count = 0;
    this.scene.add(this.dropMesh);

    // Soft translucent airborne crimson mist puffs
    this.mistMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.18, 6, 5),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
      260,
    );
    this.mistMesh.frustumCulled = false;
    this.mistMesh.count = 0;
    this.scene.add(this.mistMesh);
  }

  /** Re-center the persistent blood canvas on the active battlefield (clears old battle stains). */
  reset(centerX: number, centerZ: number) {
    this.centerX = centerX;
    this.centerZ = centerZ;
    this.mesh.position.set(centerX, 0.036, centerZ);
    this.dryCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.wetCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.compCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.drops.length = 0;
    this.pools.length = 0;
    this.rivs.length = 0;
    this.dropMesh.count = 0;
    this.mistMesh.count = 0;
    this.tex.needsUpdate = true;
    this.dirty = false;
  }

  private toPX(wx: number, wz: number): [number, number] | null {
    const u = (wx - (this.centerX - WORLD_SPAN * 0.5)) * PX_PER_M;
    const v = (wz - (this.centerZ - WORLD_SPAN * 0.5)) * PX_PER_M;
    if (u < -32 || v < -32 || u > CANVAS_SIZE + 32 || v > CANVAS_SIZE + 32) return null;
    return [u, v];
  }

  private stamp(
    wx: number,
    wz: number,
    rxM: number,
    rzM: number,
    ang: number,
    fresh: number,
    hl: boolean,
    ga = 1,
    kind: BattleBloodKind = 'red',
  ) {
    const pt = this.toPX(wx, wz);
    if (!pt) return;
    const [px, py] = pt;
    const rx = Math.max(1.2, rxM * PX_PER_M);
    const ry = Math.max(1.1, rzM * PX_PER_M);
    const wi = clamp(Math.floor(fresh * 15), 0, 15);
    const di = Math.floor(Math.random() * 7);

    // 1. Permanent deep dry base stain (never vanishes!)
    const g = this.dryCtx;
    if (ga < 1) g.globalAlpha = ga;
    g.fillStyle = DRY_PAL[kind][di];
    g.beginPath();
    g.ellipse(px, py, rx, ry, ang, 0, TAU);
    g.fill();
    if (ga < 1) g.globalAlpha = 1;

    // 2. Glossy wet top arterial layer with specular glint
    const w = this.wetCtx;
    if (ga < 1) w.globalAlpha = ga;
    w.fillStyle = WET_PAL[kind][wi];
    w.beginPath();
    w.ellipse(px, py, rx, ry, ang, 0, TAU);
    w.fill();
    if (hl && rx > 2.4) {
      w.fillStyle = GLINT_COL[kind];
      w.beginPath();
      w.ellipse(px - rx * 0.25, py - ry * 0.3, rx * 0.38, ry * 0.24, ang - 0.5, 0, TAU);
      w.fill();
    }
    if (ga < 1) w.globalAlpha = 1;

    this.dirty = true;
  }

  /** Dramatic 3D Battleworld spray burst (droplet streaks + mist puffs + ground stamps on landing!). */
  spray(pos: THREE.Vector3, dir: THREE.Vector3, strength = 1, kind: BattleBloodKind = 'red') {
    const n = Math.min(48, Math.round(18 * strength * this.amount));
    const baseAng = Math.atan2(dir.z, dir.x);
    for (let i = 0; i < n && this.drops.length < MAX_AIR_DROPS; i++) {
      const spread = (Math.random() + Math.random() - 1) * 0.65;
      const a = baseAng + spread;
      const k = Math.pow(Math.random(), 2.0);
      const r = 0.04 + k * 0.095;
      const spd = rand(1.9, 6.2) * (0.7 + strength * 0.35);
      const vy = rand(1.6, 5.4) * (0.65 + strength * 0.3);
      this.drops.push({
        x: pos.x + rand(-0.1, 0.1),
        y: Math.max(0.2, pos.y + rand(-0.12, 0.18)),
        z: pos.z + rand(-0.1, 0.1),
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        r,
        life: 1.5,
        maxLife: 1.5,
        mist: false,
        fresh: rand(0.55, 1),
        kind,
      });
      this.litres += r * r * 1.4;
    }

    // Soft crimson aerosol mist puffs
    const mc = Math.min(10, Math.round(5 * strength * this.amount));
    for (let i = 0; i < mc && this.drops.length < MAX_AIR_DROPS; i++) {
      const a = baseAng + rand(-0.9, 0.9);
      const spd = rand(0.8, 2.8);
      this.drops.push({
        x: pos.x + rand(-0.12, 0.12),
        y: Math.max(0.25, pos.y + rand(-0.1, 0.18)),
        z: pos.z + rand(-0.12, 0.12),
        vx: Math.cos(a) * spd,
        vy: rand(0.4, 2.1),
        vz: Math.sin(a) * spd,
        r: rand(0.75, 1.45),
        life: rand(0.28, 0.55),
        maxLife: 0.55,
        mist: true,
        fresh: 1,
        kind,
      });
    }
  }

  /** Immediate heavy directional floor splatter (exact Battleworld `groundSplat`). */
  groundSplat(pos: THREE.Vector3, dir: THREE.Vector3, size = 1, kind: BattleBloodKind = 'red') {
    const ang = Math.atan2(dir.z, dir.x);
    const n = Math.round((4 + size * 4) * this.amount);
    for (let i = 0; i < n; i++) {
      const d = rand(0, 1.25 * size);
      const px = pos.x + Math.cos(ang) * d + rand(-0.35, 0.35);
      const pz = pos.z + Math.sin(ang) * d + rand(-0.35, 0.35);
      const r = rand(0.14, 0.38) * Math.sqrt(Math.max(0.3, size));
      this.stamp(px, pz, r * rand(1.15, 1.9), r * rand(0.6, 1.0), ang + rand(-0.4, 0.4), rand(0.65, 1), true, 1, kind);
      if (Math.random() < 0.6) {
        const dd = rand(0.5, 1.9) * size;
        this.stamp(px + Math.cos(ang) * dd, pz + Math.sin(ang) * dd, rand(0.05, 0.13), rand(0.04, 0.1), ang, 0.85, true, 1, kind);
      }
    }
    this.litres += size * 0.08;
  }

  /** Expanding organic multi-lobe blood pool with glossy glint & creeping rivulets! */
  addPool(pos: THREE.Vector3, size = 1, kind: BattleBloodKind = 'red') {
    const lobes: BloodLobe[] = [];
    const n = 5 + Math.floor(size * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * 0.55 * size;
      lobes.push({
        ox: Math.cos(a) * d,
        oz: Math.sin(a) * d,
        r: 0.1,
        max: rand(0.38, 0.85) * Math.sqrt(Math.max(0.4, size)),
        rate: rand(0.28, 0.55) * (0.65 + size * 0.35),
      });
    }
    this.pools.push({ x: pos.x, z: pos.z, lobes, timer: 0, glint: 0.25, rivs: 0, age: 0, kind });
  }

  private addRivulet(x: number, z: number, ang: number, kind: BattleBloodKind) {
    if (this.rivs.length > 55) return;
    const life = rand(2.2, 5.2);
    this.rivs.push({ x, z, ang, speed: rand(0.42, 0.92), r: rand(0.06, 0.11), life, max: life, acc: 0, kind });
  }

  update(dt: number) {
    if (dt <= 0) return;

    // 1. Slow drying fade of the glossy wet layer (dry stain stays permanently!)
    this.fadeTimer += dt;
    if (this.fadeTimer > 0.28) {
      this.fadeTimer = 0;
      this.wetCtx.globalCompositeOperation = 'destination-out';
      this.wetCtx.fillStyle = 'rgba(0,0,0,0.018)';
      this.wetCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.wetCtx.globalCompositeOperation = 'source-over';
      this.dirty = true;
    }

    // 2. Step airborne droplets & mist puffs
    let dIdx = 0;
    let mIdx = 0;
    const ds = this.drops;
    for (let i = ds.length - 1; i >= 0; i--) {
      const d = ds[i];
      if (d.mist) {
        d.life -= dt;
        const drag = Math.exp(-3.2 * dt);
        d.vx *= drag;
        d.vz *= drag;
        d.vy *= Math.exp(-2.2 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.r += dt * 1.1;
        if (d.life <= 0) {
          ds[i] = ds[ds.length - 1];
          ds.pop();
          continue;
        }
        if (mIdx < 260) {
          const s = d.r * (0.45 + 0.55 * (1 - d.life / d.maxLife));
          this.dummy.position.set(d.x, d.y, d.z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(s, s, s);
          this.dummy.updateMatrix();
          this.mistMesh.setMatrixAt(mIdx, this.dummy.matrix);
          this.mistMesh.setColorAt(mIdx, this.tmpCol.setHex(MIST_HEX[d.kind]));
          mIdx++;
        }
      } else {
        d.vy -= GRAV * dt;
        const drag = Math.max(0, 1 - 0.55 * dt);
        d.vx *= drag;
        d.vz *= drag;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;

        if (d.y <= 0.04) {
          const sp = Math.hypot(d.vx, d.vz);
          const ang = Math.atan2(d.vz, d.vx);
          const stretch = 1 + Math.min(sp / 4.2, 2.8);
          const base = d.r * 1.95;
          this.stamp(d.x, d.z, base * Math.sqrt(stretch), base / Math.sqrt(stretch), ang, d.fresh, true, 1, d.kind);
          // Secondary splash satellite drops
          if (d.r > 0.08 && sp > 2.2) {
            for (let k = 0; k < 2; k++) {
              const dd = rand(0.18, 0.65);
              this.stamp(
                d.x + Math.cos(ang) * dd + rand(-0.12, 0.12),
                d.z + Math.sin(ang) * dd + rand(-0.12, 0.12),
                rand(0.05, 0.11),
                rand(0.04, 0.09),
                ang,
                0.85,
                false,
                1,
                d.kind,
              );
            }
          }
          if (d.r > 0.11 && Math.random() < 0.2) this.addRivulet(d.x, d.z, ang + rand(-0.4, 0.4), d.kind);
          ds[i] = ds[ds.length - 1];
          ds.pop();
          continue;
        }

        if (dIdx < MAX_AIR_DROPS) {
          const sp = Math.hypot(d.vx, d.vy, d.vz);
          const s = clamp(d.r * 16, 0.55, 2.1);
          this.dummy.position.set(d.x, d.y, d.z);
          this.dummy.lookAt(d.x + d.vx, d.y + d.vy, d.z + d.vz);
          this.dummy.scale.set(s * 0.68, s * 0.68, s * clamp(1 + sp * 0.25, 1.2, 3.6));
          this.dummy.updateMatrix();
          this.dropMesh.setMatrixAt(dIdx, this.dummy.matrix);
          this.dropMesh.setColorAt(dIdx, this.tmpCol.setHex(DROP_HEX[d.kind]));
          dIdx++;
        }
      }
    }
    this.dropMesh.count = dIdx;
    this.dropMesh.instanceMatrix.needsUpdate = true;
    if (this.dropMesh.instanceColor) this.dropMesh.instanceColor.needsUpdate = true;
    this.mistMesh.count = mIdx;
    this.mistMesh.instanceMatrix.needsUpdate = true;
    if (this.mistMesh.instanceColor) this.mistMesh.instanceColor.needsUpdate = true;

    // 3. Expand multi-lobe blood pools
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.age += dt;
      p.timer -= dt;
      if (p.timer > 0) continue;
      p.timer = 0.08;
      let grown = false;
      for (const l of p.lobes) {
        if (l.r < l.max) {
          const g = l.rate * 0.08 * (1 - (l.r / l.max) * 0.72) + 0.008;
          l.r = Math.min(l.max, l.r + g);
          this.stamp(
            p.x + l.ox + rand(-0.04, 0.04),
            p.z + l.oz + rand(-0.04, 0.04),
            l.r * rand(0.95, 1.06),
            l.r * rand(0.9, 1.02),
            rand(0, TAU),
            0.72,
            p.glint <= 0,
            1,
            p.kind,
          );
          grown = true;
        }
      }
      if (p.glint <= 0) p.glint = 0.35;
      else p.glint -= 0.08;
      if (p.age > 0.9 && p.rivs < 3 && Math.random() < 0.09) {
        const l = p.lobes[Math.floor(Math.random() * p.lobes.length)];
        this.addRivulet(p.x + l.ox, p.z + l.oz, rand(0, TAU), p.kind);
        p.rivs++;
      }
      if (!grown) {
        this.pools[i] = this.pools[this.pools.length - 1];
        this.pools.pop();
      }
    }

    // 4. Step creeping blood rivulets
    for (let i = this.rivs.length - 1; i >= 0; i--) {
      const r = this.rivs[i];
      r.life -= dt;
      const k = Math.max(0, r.life / r.max);
      r.ang += (Math.random() - 0.5) * 2.8 * dt;
      const nx = r.x + Math.cos(r.ang) * r.speed * k * dt;
      const nz = r.z + Math.sin(r.ang) * r.speed * k * dt;
      r.acc += Math.hypot(nx - r.x, nz - r.z);
      r.x = nx;
      r.z = nz;
      if (r.life <= 0) {
        this.stamp(r.x, r.z, r.r * 1.4, r.r * 1.25, 0, 0.72, true, 1, r.kind);
        this.rivs[i] = this.rivs[this.rivs.length - 1];
        this.rivs.pop();
        continue;
      }
      if (r.acc > 0.09) {
        r.acc = 0;
        const rr = r.r * (0.55 + 0.45 * k);
        this.stamp(r.x, r.z, rr * 1.35, rr, r.ang, 0.65, false, 1, r.kind);
      }
    }

    // 5. Composite dry + wet canvas onto GPU texture at smooth ~25Hz cap when dirty
    this.uploadTimer += dt;
    if (this.dirty && this.uploadTimer >= 0.04) {
      this.uploadTimer = 0;
      this.dirty = false;
      this.compCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.compCtx.drawImage(this.dryCanvas, 0, 0);
      this.compCtx.drawImage(this.wetCanvas, 0, 0);
      this.tex.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.scene.remove(this.dropMesh);
    this.scene.remove(this.mistMesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
    this.dropMesh.geometry.dispose();
    (this.dropMesh.material as THREE.Material).dispose();
    this.mistMesh.geometry.dispose();
    (this.mistMesh.material as THREE.Material).dispose();
  }
}
