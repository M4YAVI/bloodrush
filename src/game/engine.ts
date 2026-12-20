import { World, MAP_H, MAP_W, PROJ, T, type Obstacle } from './world';
import { BloodSystem } from './blood';
import { Sfx } from './audio';
import { defaultPose, drawCorpse, drawHuman, drawSeveredPart, drawShadow, playerLook, type Pose } from './draw';
import { angDiff, clamp, easeInOut, lerp, lerpAngle, mkCanvas, pick, rand, TAU } from './util';
import type { Bullet, Enemy, EnemyType, Floater, Fx, LimbKind, Pickup, Player, Settings, SeveredPart, Stats, Status, WeaponId } from './types';
import { WEAPONS } from './types';
import { makeEnemy, updateCorpse, updateEnemy, updateWounds } from './enemy';
import { drawHud } from './hud';
import { FpsRenderer } from './fps';

export const ROLL_DUR = 0.5;
export const ROLL_COST = 22;
const SW: [number, number][] = [
  [-1.55, 1.35], // 1: Iaijutsu quick-draw horizontal slash
  [1.45, -1.65], // 2: Reverse spinning dash-cut
  [-1.65, 1.05], // 3: Rising uppercut + blade tip glint
  [-2.05, 0.95], // 4: Leaping overhead slam finisher!
];
const GUARD = 0.5;

export function swingRel(idx: number, frac: number) {
  const [a0, a1] = SW[idx] ?? SW[0];
  if (idx === 3) {
    // Leaping overhead slam: coil high in air (0..0.52), slam violently down (0.52..0.72), recover kneel (0.72..1)
    if (frac < 0.52) return lerp(GUARD, a0 - 0.35, easeInOut(frac / 0.52));
    if (frac < 0.72) {
      const t = (frac - 0.52) / 0.2;
      return lerp(a0 - 0.35, a1, 1 - Math.pow(1 - t, 3));
    }
    return lerp(a1, GUARD, easeInOut((frac - 0.72) / 0.28));
  }
  const dir = Math.sign(a1 - a0);
  const anti = a0 - dir * 0.3;
  if (frac < 0.2) return lerp(GUARD, anti, 1 - Math.pow(1 - frac / 0.2, 2));
  if (frac < 0.68) {
    const t = (frac - 0.2) / 0.48;
    return lerp(anti, a1, 1 - Math.pow(1 - t, 2.4));
  }
  return lerp(a1, GUARD, easeInOut((frac - 0.68) / 0.32));
}

interface Drawable {
  y: number;
  o?: Obstacle;
  e?: Enemy;
  p?: boolean;
}

export class Game {
  ctx: CanvasRenderingContext2D;
  gctx: CanvasRenderingContext2D;
  hctx: CanvasRenderingContext2D;
  lightCv = mkCanvas(2, 2);
  lctx: CanvasRenderingContext2D;
  lightMask: HTMLCanvasElement;
  sfx = new Sfx();
  world!: World;
  blood!: BloodSystem;
  settings: Settings = { blood: 1, liquid: true, shake: 1, volume: 0.7, darkness: 0.6 };
  status: Status = 'menu';
  player!: Player;
  enemies: Enemy[] = [];
  corpses: Enemy[] = [];
  parts: SeveredPart[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  fx: Fx[] = [];
  floaters: Floater[] = [];
  trail: { x0: number; y0: number; x1: number; y1: number; t: number }[] = [];

  time = 0;
  timeScale = 1;
  slowT = 0;
  hitStop = 0;
  flashScreen = 0;
  redFlash = 0;
  staminaDeny = 0;
  kills = 0;
  dodges = 0;
  perfects = 0;
  lastPerfect = -10;
  spawnT = 10;
  extractT = 0;
  flashlight = true;
  muzzle = 0;
  heartT = 0;
  hint = 22;
  playTime = 0;
  deadDelay = 0;
  hitmarkerT = 0;
  hitmarkerKill = false;
  dmgDirT = 0;
  dmgDirAng = 0;
  streak = 0;
  streakT = 0;
  dashCD = 0;
  afterimages: { x: number; y: number; ang: number; t: number }[] = [];
  embers: { x: number; y: number; vx: number; vy: number; r: number; a: number }[] = [];

  keys = new Set<string>();
  mouse = { x: 0, y: 0 };
  mouseDown = [false, false, false];
  mouseWorld = { x: 0, y: 0 };
  cam = { x: 0, y: 0, zoom: 1, zoomT: 1, kx: 0, ky: 0, shake: 0, ox: 0, oy: 0, bob: 0 };
  W = 2;
  H = 2;
  sc = 1;
  view = { x0: 0, y0: 0, x1: 1, y1: 1 };
  fpsMode = false;
  fpsPitch = 0;
  fpsRoll = 0;
  fpsPointerLocked = false;
  private fpsLastMouseX: number | null = null;
  private fpsLastMouseY: number | null = null;
  private fpsRenderer = new FpsRenderer();

  private raf = 0;
  private last = 0;
  private disposed = false;
  private gooVisible = true;
  private filterStr = '';
  private obsBuf: Obstacle[] = [];
  private onStatus: (s: Stats) => void;

  constructor(
    private canvas: HTMLCanvasElement,
    private goo: HTMLCanvasElement,
    private hud: HTMLCanvasElement,
    onStatus: (s: Stats) => void,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.gctx = goo.getContext('2d')!;
    this.hctx = hud.getContext('2d')!;
    this.lctx = this.lightCv.getContext('2d')!;
    this.onStatus = onStatus;
    // light mask
    const m = mkCanvas(256, 256);
    const mc = m.getContext('2d')!;
    const g = mc.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.3, 'rgba(0,0,0,0.78)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    mc.fillStyle = g;
    mc.fillRect(0, 0, 256, 256);
    this.lightMask = m;
    this.bind();
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------ lifecycle
  private bind() {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContext);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVis);
    document.addEventListener('pointerlockchange', this.onPointerLock);
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContext);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVis);
    document.removeEventListener('pointerlockchange', this.onPointerLock);
    this.exitPointerLock();
    void this.sfx.ctx?.close();
  }

  applySettings(s: Settings) {
    this.settings = { ...s };
    this.sfx.setVolume(s.volume);
    if (this.blood) {
      this.blood.amount = s.blood;
      this.blood.liquid = s.liquid;
    }
  }

  start(s: Settings) {
    this.sfx.init();
    this.settings = { ...s };
    this.sfx.setVolume(s.volume);
    this.world = new World();
    this.blood = new BloodSystem(this.world);
    this.blood.amount = s.blood;
    this.blood.liquid = s.liquid;
    this.enemies = [];
    this.corpses = [];
    this.parts = [];
    this.bullets = [];
    this.pickups = [];
    this.fx = [];
    this.floaters = [];
    this.trail = [];
    this.time = 0;
    this.playTime = 0;
    this.timeScale = 1;
    this.slowT = 0;
    this.hitStop = 0;
    this.kills = 0;
    this.dodges = 0;
    this.perfects = 0;
    this.spawnT = 12;
    this.extractT = 0;
    this.hint = 22;
    this.deadDelay = 0;
    this.hitmarkerT = 0;
    this.hitmarkerKill = false;
    this.dmgDirT = 0;
    this.streak = 0;
    this.streakT = 0;
    this.dashCD = 0;
    this.afterimages = [];
    this.embers = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: rand(-0.025, -0.006),
      vy: rand(-0.035, -0.01),
      r: rand(1.1, 2.8),
      a: rand(0.25, 0.75),
    }));
    this.redFlash = 0;
    this.flashScreen = 0;
    this.fpsPitch = 0;
    this.fpsRoll = 0;
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;
    this.player = this.makePlayer();
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
    this.cam.zoom = this.cam.zoomT = 1;
    this.populate();
    this.seedGore();
    this.seedLoot();
    this.keys.clear();
    this.mouseDown = [false, false, false];
    this.setStatus('playing');
    this.last = performance.now();
  }

  pause() {
    if (this.status === 'playing') this.setStatus('paused');
  }
  resume() {
    if (this.status === 'paused') {
      this.last = performance.now();
      this.setStatus('playing');
    }
  }

  stats(): Stats {
    return {
      status: this.status,
      kills: this.kills,
      time: this.playTime,
      litres: this.blood ? this.blood.litres : 0,
      dodges: this.dodges,
      perfect: this.perfects,
    };
  }

  private setStatus(s: Status) {
    this.status = s;
    if (s !== 'playing') this.exitPointerLock();
    this.onStatus(this.stats());
  }

  private requestPointerLock() {
    try {
      const fn = this.canvas.requestPointerLock;
      if (typeof fn === 'function') {
        const res = fn.call(this.canvas) as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      /* pointer lock unavailable in this browser/context */
    }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement === this.canvas) {
        const res = document.exitPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }

  private onPointerLock = () => {
    this.fpsPointerLocked = document.pointerLockElement === this.canvas;
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;
  };

  toggleFpsMode() {
    if (!this.player || !this.world) return;
    this.fpsMode = !this.fpsMode;
    this.fpsPitch = 0;
    this.fpsRoll = 0;
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;
    if (this.fpsMode) {
      this.player.ang = this.player.aim;
      this.player.headAng = this.player.aim;
      this.gctx.setTransform(1, 0, 0, 1, 0, 0);
      this.gctx.clearRect(0, 0, this.W, this.H);
      this.goo.style.visibility = 'hidden';
      this.gooVisible = false;
      if (this.status === 'playing') this.requestPointerLock();
      this.floater('FPS VIEW', 'PRESS ALT FOR TOP-DOWN', '#ffd37a');
    } else {
      this.exitPointerLock();
      this.mouse.x = this.W * 0.5 + Math.cos(this.player.ang) * 140;
      this.mouse.y = this.H * 0.5 + Math.sin(this.player.ang) * 140;
      this.floater('TOP-DOWN VIEW', 'PRESS ALT FOR FPS', '#9fe7ff');
    }
  }

  private makePlayer(): Player {
    const w = this.world;
    return {
      x: w.spawn.x,
      y: w.spawn.y,
      vx: 0,
      vy: 0,
      r: 13,
      ang: -Math.PI / 2,
      headAng: -Math.PI / 2,
      aim: -Math.PI / 2,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      exhausted: false,
      staminaDelay: 0,
      weapon: 0,
      lastGun: 1,
      mag: [0, WEAPONS[1].mag, WEAPONS[2].mag, WEAPONS[3].mag, WEAPONS[4].mag],
      res: [0, WEAPONS[1].startRes, WEAPONS[2].startRes, WEAPONS[3].startRes, WEAPONS[4].startRes],
      ammo: WEAPONS[1].mag,
      reserve: WEAPONS[1].startRes,
      reloadT: 0,
      reloadDur: WEAPONS[1].reloadDur,
      fireCD: 0,
      recoil: 0,
      rolling: false,
      rollT: 0,
      rollDx: 0,
      rollDy: 0,
      rollAng: 0,
      rollCool: 0,
      dodgeBuf: 0,
      counterT: 0,
      atkT: -1,
      atkDur: 0.3,
      atkIdx: 0,
      atkHit: new Set<number>(),
      atkPrev: 0,
      atkBuf: 0,
      comboT: 0,
      swished: false,
      slammed: false,
      z: 0,
      lx: 0,
      ly: 0,
      blade: 0,
      invuln: 0,
      stagger: 0,
      step: 0,
      stepDist: 0,
      lastStep: 0,
      moveAmt: 0,
      stains: [],
      wounds: [],
      bloodiness: 0,
      feet: 0,
      dead: false,
      deadT: 0,
      deadAng: 0,
      look: playerLook(),
      frozen: false,
    };
  }

  private populate() {
    const w = this.world;
    const spawn = { x: w.spawn.x, y: w.spawn.y, d: 760 };
    const rollType = (): EnemyType => {
      const r = Math.random();
      return r < 0.7 ? 'walker' : r < 0.9 ? 'runner' : 'brute';
    };
    const add = (type: EnemyType, x: number, y: number, aggro = false) => {
      this.enemies.push(makeEnemy(type, x, y, aggro));
    };
    // clusters (scaled for expanded town)
    for (let c = 0; c < 24; c++) {
      const base = w.randomFree(24, spawn);
      if (!base) continue;
      const n = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const x = base.x + rand(-80, 80);
        const y = base.y + rand(-80, 80);
        if (w.isFree(x, y, 22)) add(rollType(), x, y);
      }
    }
    // loners
    for (let i = 0; i < 32; i++) {
      const pnt = w.randomFree(24, spawn);
      if (pnt) add(rollType(), pnt.x, pnt.y);
    }
    // indoor
    for (const b of w.buildings) {
      if (Math.hypot(b.x - w.spawn.x, b.y - w.spawn.y) < 800) continue;
      if (Math.random() < 0.7) {
        for (let t = 0; t < 12; t++) {
          const x = rand(b.x + 50, b.x + b.w - 50);
          const y = rand(b.y + 50, b.y + b.h - 50);
          if (w.isFree(x, y, 22)) {
            add(Math.random() < 0.8 ? 'walker' : 'runner', x, y);
            break;
          }
        }
      }
    }
    // guards at extraction
    const e = w.extract;
    add('brute', e.x - 70, e.y + 60);
    add('walker', e.x + 90, e.y + 30);
    add('walker', e.x - 20, e.y - 90);
    add('runner', e.x + 40, e.y + 120);
  }

  private seedGore() {
    const w = this.world;
    for (let i = 0; i < 32; i++) {
      const pt = w.randomFree(30, { x: w.spawn.x, y: w.spawn.y, d: 420 });
      if (!pt) continue;
      const e = makeEnemy(pick<EnemyType>(['walker', 'walker', 'runner', 'brute']), pt.x, pt.y);
      e.dead = true;
      e.deadT = 100;
      e.soak = 0.9;
      e.deadAng = rand(0, TAU);
      e.hp = 0;
      for (let k = 0; k < 5; k++) e.stains.push({ x: rand(-6, 6), y: rand(-12, 12), r: rand(2.5, 5) });
      this.corpses.push(e);
      const size = e.type === 'brute' ? 1.6 : 1.1;
      this.blood.addPool(e.x, e.y, size, true);
      // drag trail
      const a = rand(0, TAU);
      for (let k = 1; k < 5; k++) this.blood.addPool(e.x + Math.cos(a) * k * 24, e.y + Math.sin(a) * k * 24, 0.35, true);
    }
    // a few blood sprays on the road etc.
    for (let i = 0; i < 18; i++) {
      const pt = w.randomFree(10, { x: w.spawn.x, y: w.spawn.y, d: 300 });
      if (pt) this.blood.addPool(pt.x, pt.y, rand(0.3, 0.7), true);
    }
  }

  private seedLoot() {
    const w = this.world;
    for (const s of w.lootSpots) {
      const r = Math.random();
      this.pickups.push({ x: s.x, y: s.y, kind: r < 0.3 ? 'med' : r < 0.55 ? 'bandage' : 'ammo', t: rand(0, 6) });
    }
    for (let i = 0; i < 28; i++) {
      const pt = w.randomFree(14);
      if (pt) this.pickups.push({ x: pt.x, y: pt.y, kind: Math.random() < 0.55 ? 'ammo' : 'bandage', t: rand(0, 6) });
    }
    // a little starter kit at camp
    this.pickups.push({ x: w.spawn.x + 40, y: w.spawn.y + 70, kind: 'ammo', t: 0 });
    this.pickups.push({ x: w.spawn.x + 90, y: w.spawn.y + 40, kind: 'bandage', t: 1 });
  }

  // ------------------------------------------------------------ input
  private resize = () => {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.W = Math.max(2, Math.floor(rect.width * dpr));
    this.H = Math.max(2, Math.floor(rect.height * dpr));
    for (const c of [this.canvas, this.goo, this.hud]) {
      c.width = this.W;
      c.height = this.H;
    }
    this.lightCv.width = Math.ceil(this.W / 2);
    this.lightCv.height = Math.ceil(this.H / 2);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      if (this.status === 'playing') this.pause();
      else if (this.status === 'paused') this.resume();
      return;
    }
    if (e.code === 'AltLeft' || e.code === 'AltRight' || e.key === 'Alt') {
      if (this.status === 'playing') {
        e.preventDefault();
        if (!e.repeat) this.toggleFpsMode();
      }
      return;
    }
    if (this.status !== 'playing') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    const p = this.player;
    switch (e.code) {
      case 'Space':
        p.dodgeBuf = 0.2;
        break;
      case 'KeyR':
        this.startReload();
        break;
      case 'KeyQ':
        this.setWeapon(p.weapon === 0 ? p.lastGun : 0);
        break;
      case 'Digit1':
        this.setWeapon(0);
        break;
      case 'Digit2':
        this.setWeapon(1);
        break;
      case 'Digit3':
        this.setWeapon(2);
        break;
      case 'Digit4':
        this.setWeapon(3);
        break;
      case 'Digit5':
        this.setWeapon(4);
        break;
      case 'KeyF':
        this.flashlight = !this.flashlight;
        this.sfx.reload(0);
        break;
      case 'KeyE':
        this.shadowDash();
        break;
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    if ((e.code === 'AltLeft' || e.code === 'AltRight' || e.key === 'Alt') && this.status === 'playing') {
      e.preventDefault();
    }
    this.keys.delete(e.code);
  };
  private onMouseMove = (e: MouseEvent) => {
    if (this.fpsMode && this.status === 'playing' && this.player && !this.player.dead) {
      let dx = 0;
      let dy = 0;
      if (document.pointerLockElement === this.canvas) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else {
        if (this.fpsLastMouseX !== null && this.fpsLastMouseY !== null) {
          const rawX = e.clientX - this.fpsLastMouseX;
          const rawY = e.clientY - this.fpsLastMouseY;
          if (Math.abs(rawX) < 180 && Math.abs(rawY) < 180) {
            dx = rawX;
            dy = rawY;
          }
        }
        this.fpsLastMouseX = e.clientX;
        this.fpsLastMouseY = e.clientY;
      }
      this.player.ang += dx * 0.0028;
      this.fpsPitch = clamp(this.fpsPitch - dy * 0.0014, -0.26, 0.26);
      this.player.aim = this.player.ang;
      this.player.headAng = this.player.ang;
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * this.W;
    this.mouse.y = ((e.clientY - rect.top) / rect.height) * this.H;
  };
  private onMouseDown = (e: MouseEvent) => {
    if (this.fpsMode && this.status === 'playing' && document.pointerLockElement !== this.canvas) {
      this.requestPointerLock();
    } else if (!this.fpsMode) {
      this.onMouseMove(e);
    }
    if (this.status !== 'playing') return;
    this.mouseDown[e.button] = true;
    const p = this.player;
    if (e.button === 0) p.atkBuf = 0.2;
    if (e.button === 2) {
      p.dodgeBuf = 0.2;
      e.preventDefault();
    }
  };
  private onMouseUp = (e: MouseEvent) => {
    this.mouseDown[e.button] = false;
  };
  private onContext = (e: Event) => {
    e.preventDefault();
  };
  private onWheel = (e: WheelEvent) => {
    if (this.status !== 'playing' || Math.abs(e.deltaY) < 4) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    const next = ((this.player.weapon + dir + WEAPONS.length) % WEAPONS.length) as WeaponId;
    this.setWeapon(next);
  };
  private onBlur = () => {
    this.keys.clear();
    this.mouseDown = [false, false, false];
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;
    this.exitPointerLock();
    this.pause();
  };
  private onVis = () => {
    if (document.hidden) this.pause();
  };

  private kd(...codes: string[]) {
    for (const c of codes) if (this.keys.has(c)) return true;
    return false;
  }

  // ------------------------------------------------------------ helpers
  volFor(x: number, y: number) {
    const d = Math.hypot(x - this.player.x, y - this.player.y);
    return Math.pow(clamp(1 - d / 950, 0, 1), 1.6);
  }
  panFor(x: number) {
    return clamp((x - this.player.x) / 600, -0.9, 0.9);
  }
  playerIframes() {
    const p = this.player;
    return p.invuln > 0 || this.rollIframes() || p.frozen;
  }
  /** true only while the dodge-roll invulnerability window is active */
  rollIframes() {
    const p = this.player;
    return p.rolling && p.rollT > 0.03 && p.rollT < 0.36;
  }
  shake(mag: number, ang?: number) {
    const m = mag * this.settings.shake;
    this.cam.shake = Math.max(this.cam.shake, m);
    if (ang !== undefined) {
      this.cam.kx += Math.cos(ang) * m * 1.1;
      this.cam.ky += Math.sin(ang) * m * 1.1;
    }
  }
  noise(x: number, y: number, r: number) {
    for (const e of this.enemies) {
      if (e.aggro && e.canSee) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < r && Math.random() < (1 - d / r) * 0.9 + 0.15) {
        e.aggro = true;
        e.tx = x;
        e.ty = y;
        e.lostT = 0;
        if (e.state === 'idle') e.state = 'chase';
      }
    }
  }
  private dust(x: number, y: number, n: number, spd: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(0.2, 1) * spd;
      this.fx.push({ kind: 'dust', x, y, z: 0, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 0, r: rand(3, 6), life: rand(0.35, 0.7), max: 0.7, rot: 0 });
    }
  }
  private setWeapon(w: WeaponId) {
    const p = this.player;
    if (p.weapon === w || p.rolling) return;
    p.weapon = w;
    if (w !== 0) p.lastGun = w;
    p.ammo = p.mag[w];
    p.reserve = p.res[w];
    p.reloadDur = WEAPONS[w].reloadDur || 1.25;
    p.atkT = -1;
    p.reloadT = 0;
    this.sfx.reload(0, WEAPONS[w].sfx);
  }
  private startReload() {
    const p = this.player;
    const spec = WEAPONS[p.weapon];
    if (spec.melee || p.reloadT > 0 || p.mag[p.weapon] >= spec.mag || p.res[p.weapon] <= 0) return;
    p.reloadDur = spec.reloadDur;
    p.reloadT = spec.reloadDur;
    this.sfx.reload(0, spec.sfx);
  }
  private floater(text: string, sub: string, col: string) {
    this.floaters.push({ text, sub, t: 0, max: 1.7, col });
  }

  // ------------------------------------------------------------ main loop
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rdt = Math.min(0.05, Math.max(0.0001, (now - this.last) / 1000));
    this.last = now;
    if (!this.world) {
      this.hctx.clearRect(0, 0, this.W, this.H);
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(0, 0, this.W, this.H);
      return;
    }
    if (this.status === 'playing' || this.status === 'dead' || this.status === 'won') this.step(rdt);
    this.render();
  };

  private step(rdt: number) {
    const p = this.player;
    // time scale / slow motion / hit stop
    if (this.slowT > 0) this.slowT -= rdt;
    const target = this.slowT > 0 ? 0.28 : 1;
    this.timeScale += (target - this.timeScale) * Math.min(1, rdt * (target < this.timeScale ? 20 : 5));
    let dt = rdt * this.timeScale;
    let fxDt = dt;
    if (this.hitStop > 0) {
      this.hitStop -= rdt;
      dt = 0;
      fxDt = rdt * this.timeScale * 0.2;
    }
    this.flashScreen = Math.max(0, this.flashScreen - rdt * 5);
    this.redFlash = Math.max(0, this.redFlash - rdt * 1.6);
    this.staminaDeny = Math.max(0, this.staminaDeny - rdt * 3);
    this.muzzle = Math.max(0, this.muzzle - rdt);
    this.hitmarkerT = Math.max(0, this.hitmarkerT - rdt);
    this.dmgDirT = Math.max(0, this.dmgDirT - rdt);
    this.dashCD = Math.max(0, this.dashCD - rdt);
    if (this.streakT > 0) {
      this.streakT -= rdt;
      if (this.streakT <= 0) this.streak = 0;
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].t -= rdt;
      if (this.afterimages[i].t <= 0) this.afterimages.splice(i, 1);
    }
    for (const em of this.embers) {
      em.x = (em.x + em.vx * rdt + 1) % 1;
      em.y = (em.y + em.vy * rdt + 1) % 1;
    }
    if (this.hint > 0) this.hint -= rdt;

    if (dt > 0) {
      this.time += dt;
      if (this.status === 'playing') this.playTime += rdt;
      this.updatePlayer(dt);
      for (let i = this.enemies.length - 1; i >= 0; i--) updateEnemy(this, this.enemies[i], dt);
      for (const c of this.corpses) if (c.deadT < 40) updateCorpse(this, c, dt);
      this.updateBullets(dt);
      this.updatePickups(dt);
      this.updateSpawns(dt);
      // trail fade
      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].t -= dt;
        if (this.trail[i].t <= 0) this.trail.splice(i, 1);
      }
    }
    // fx, blood & severed parts continue during hit-stop (in slow-mo flying limbs hang in the air!)
    this.blood.update(fxDt);
    this.updateParts(fxDt);
    this.updateFx(fxDt);
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      this.floaters[i].t += rdt;
      if (this.floaters[i].t > this.floaters[i].max) this.floaters.splice(i, 1);
    }

    // camera
    const c = this.cam;
    const sc = this.sc || 1;
    const lookX = clamp(((this.mouse.x - this.W / 2) / sc) * 0.2, -150, 150);
    const lookY = clamp(((this.mouse.y - this.H / 2) / sc) * 0.2, -110, 110);
    const hw = this.W / sc / 2;
    const hh = this.H / sc / 2;
    const tx = clamp(p.x + (p.dead ? 0 : lookX), Math.min(hw, MAP_W / 2), Math.max(MAP_W - hw, MAP_W / 2));
    const ty = clamp(p.y + (p.dead ? 0 : lookY), Math.min(hh, MAP_H / 2), Math.max(MAP_H - hh, MAP_H / 2));
    const k = Math.min(1, rdt * 6);
    c.x += (tx - c.x) * k;
    c.y += (ty - c.y) * k;
    c.kx *= Math.exp(-13 * rdt);
    c.ky *= Math.exp(-13 * rdt);
    c.shake = Math.max(0, c.shake - rdt * 30);
    c.ox = c.kx + (Math.random() - 0.5) * c.shake;
    c.oy = c.ky + (Math.random() - 0.5) * c.shake;
    c.zoomT = 1 + (p.rolling ? 0.035 : 0) + (this.slowT > 0 ? 0.05 : 0) + (p.dead ? 0.1 : 0);
    c.zoom += (c.zoomT - c.zoom) * Math.min(1, rdt * 7);

    // audio mood
    const low = p.dead ? 0.8 : p.hp < 30 ? (30 - p.hp) / 30 * 0.45 : 0;
    this.sfx.setMuffle(Math.max(low, this.slowT > 0 ? 0.55 : 0));
    if (!p.dead && p.hp < 35 && this.status === 'playing') {
      this.heartT -= rdt;
      if (this.heartT <= 0) {
        this.heartT = lerp(0.5, 1.0, p.hp / 35);
        this.sfx.heartbeat(0.9);
        this.redFlash = Math.max(this.redFlash, 0.25);
      }
    }

    // death
    if (p.dead && this.status === 'playing') {
      this.deadDelay += rdt;
      if (this.deadDelay > 2.6) this.setStatus('dead');
    }
    // extraction
    if (!p.dead && this.status === 'playing') {
      const e = this.world.extract;
      if (Math.hypot(p.x - e.x, p.y - e.y) < e.r) {
        this.extractT += rdt;
        if (this.extractT > 1.6) {
          p.frozen = true;
          this.sfx.win();
          this.setStatus('won');
        }
      } else this.extractT = Math.max(0, this.extractT - rdt * 2);
    }
  }

  // ------------------------------------------------------------ player
  private updatePlayer(dt: number) {
    const p = this.player;
    const w = this.world;
    if (p.dead) {
      p.deadT += dt;
      const ox = p.x;
      const oy = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      w.resolve(p, 10);
      p.vx *= Math.exp(-5 * dt);
      p.vy *= Math.exp(-5 * dt);
      if (Math.hypot(p.vx, p.vy) > 10) this.blood.smear(ox, oy, p.x, p.y, 5.5, 0.8);
      updateWounds(this, { x: p.x, y: p.y, ang: p.deadAng, wounds: p.wounds }, dt, p.look.scale, true);
      return;
    }
    p.invuln = Math.max(0, p.invuln - dt);
    p.stagger = Math.max(0, p.stagger - dt);
    p.fireCD -= dt;
    p.recoil = Math.max(0, p.recoil - dt * 7);
    p.dodgeBuf -= dt;
    p.atkBuf -= dt;
    p.rollCool -= dt;
    p.counterT = Math.max(0, p.counterT - dt);
    p.blade = Math.max(0, p.blade - dt * 0.03);
    p.bloodiness = Math.max(0, p.bloodiness - dt * 0.004);
    if (p.staminaDelay > 0) p.staminaDelay -= dt;
    else p.stamina = Math.min(p.maxStamina, p.stamina + (p.exhausted ? 16 : 30) * dt);
    if (p.exhausted && p.stamina > 30) p.exhausted = false;

    // mouse / FPS aim
    if (this.fpsMode) {
      this.fpsRoll *= Math.exp(-9 * dt);
      if (!p.frozen) {
        if (this.kd('ArrowLeft')) p.ang -= 2.4 * dt;
        if (this.kd('ArrowRight')) p.ang += 2.4 * dt;
      }
      p.aim = p.ang;
      p.headAng = p.ang;
      this.mouseWorld.x = p.x + Math.cos(p.ang) * 200;
      this.mouseWorld.y = p.y + Math.sin(p.ang) * 200;
    } else {
      const sc = this.sc || 1;
      this.mouseWorld.x = this.cam.x + (this.mouse.x - this.W / 2) / sc;
      this.mouseWorld.y = this.cam.y + (this.mouse.y - this.H / 2) / sc;
      p.aim = Math.atan2(this.mouseWorld.y - p.y, this.mouseWorld.x - p.x);
    }

    if (p.frozen) {
      p.vx *= 0.9;
      p.vy *= 0.9;
      return;
    }

    // input
    let ix = 0;
    let iy = 0;
    if (this.fpsMode) {
      const fwd = (this.kd('KeyW', 'ArrowUp') ? 1 : 0) - (this.kd('KeyS', 'ArrowDown') ? 1 : 0);
      const strafe = (this.kd('KeyD') ? 1 : 0) - (this.kd('KeyA') ? 1 : 0);
      const fx = Math.cos(p.ang);
      const fy = Math.sin(p.ang);
      const rx = -fy;
      const ry = fx;
      ix = fx * fwd + rx * strafe;
      iy = fy * fwd + ry * strafe;
    } else {
      ix = (this.kd('KeyD', 'ArrowRight') ? 1 : 0) - (this.kd('KeyA', 'ArrowLeft') ? 1 : 0);
      iy = (this.kd('KeyS', 'ArrowDown') ? 1 : 0) - (this.kd('KeyW', 'ArrowUp') ? 1 : 0);
    }
    const moving = ix !== 0 || iy !== 0;
    if (moving) {
      const l = Math.hypot(ix, iy);
      ix /= l;
      iy /= l;
    }

    // ---- DODGE ROLL (right click) ----
    if (p.dodgeBuf > 0 && !p.rolling && p.rollCool <= 0) {
      if (p.stamina >= ROLL_COST * 0.8 && p.stagger < 0.12) {
        p.rolling = true;
        p.rollT = 0;
        if (moving) {
          p.rollDx = ix;
          p.rollDy = iy;
        } else {
          p.rollDx = -Math.cos(p.aim);
          p.rollDy = -Math.sin(p.aim);
        }
        p.rollAng = Math.atan2(p.rollDy, p.rollDx);
        p.stamina = Math.max(0, p.stamina - ROLL_COST);
        p.staminaDelay = 0.75;
        p.atkT = -1;
        p.reloadT = 0;
        p.dodgeBuf = 0;
        this.dodges++;
        this.sfx.roll();
        this.noise(p.x, p.y, 230);
        this.dust(p.x, p.y, 7, 90);
      } else {
        p.dodgeBuf = 0;
        this.staminaDeny = 1;
        this.sfx.denied();
      }
    }

    let speedNow = 0;
    if (p.rolling) {
      p.rollT += dt;
      const f = p.rollT / ROLL_DUR;
      const sp = 580 * Math.pow(Math.max(0, 1 - f), 1.5) + 120;
      p.vx = p.rollDx * sp;
      p.vy = p.rollDy * sp;
      p.ang = lerpAngle(p.ang, p.rollAng, Math.min(1, dt * 22));
      p.headAng = lerpAngle(p.headAng, p.rollAng, Math.min(1, dt * 22));
      if (Math.random() < dt * 40) this.dust(p.x, p.y, 1, 40);
      if (p.rollT >= ROLL_DUR) {
        p.rolling = false;
        p.rollCool = 0.1;
        this.sfx.step(1.4, 0);
        this.dust(p.x, p.y, 4, 60);
      }
    } else {
      const sprinting = moving && this.kd('ShiftLeft', 'ShiftRight') && !p.exhausted && p.stamina > 0 && p.atkT < 0 && p.stagger <= 0;
      let maxSp = sprinting ? 305 : 185;
      if (p.atkT >= 0) maxSp *= 0.55;
      if (p.hp < 30) maxSp *= 0.88;
      if (p.stagger > 0) maxSp *= 0.3;
      maxSp *= WEAPONS[p.weapon].speedMul;
      const acc = moving ? 11 : 16;
      p.vx += (ix * maxSp - p.vx) * Math.min(1, acc * dt);
      p.vy += (iy * maxSp - p.vy) * Math.min(1, acc * dt);
      if (sprinting) {
        p.stamina -= 17 * dt;
        p.staminaDelay = 0.5;
        if (p.stamina <= 0) {
          p.stamina = 0;
          p.exhausted = true;
          this.sfx.breath(1.4);
        }
      }
      if (p.exhausted && moving) this.sfx.breath(0.8);
      // body turns toward aim with a little lag (human torso inertia)
      if (!this.fpsMode) {
        p.ang = lerpAngle(p.ang, p.aim, Math.min(1, dt * (p.atkT >= 0 ? 14 : 12)));
        p.headAng = lerpAngle(p.headAng, p.aim, Math.min(1, dt * 28));
      }
      speedNow = sprinting ? 2 : 1;
    }
    // melee lunge velocity
    p.lx *= Math.exp(-9 * dt);
    p.ly *= Math.exp(-9 * dt);

    const ox = p.x;
    const oy = p.y;
    p.x += (p.vx + p.lx) * dt;
    p.y += (p.vy + p.ly) * dt;
    const hit = w.resolve(p, p.r);
    if (hit && p.rolling && p.rollT > 0.1 && Math.hypot(p.x - ox, p.y - oy) < 1) p.rollT += dt * 2;

    const speed = Math.hypot(p.x - ox, p.y - oy) / dt;
    p.moveAmt = clamp(speed / 190, 0, 1.5);
    p.stepDist += speed * dt;
    p.step = p.stepDist / 19;
    this.cam.bob = Math.sin(p.step) * Math.min(1, p.moveAmt);

    // bloody smear while rolling through gore
    if (p.rolling) {
      const wet = this.blood.wetAt(p.x, p.y);
      if (wet > 0.3) p.bloodiness = Math.max(p.bloodiness, wet * 0.8);
      if (p.bloodiness > 0.2) this.blood.smear(ox, oy, p.x, p.y, 7, 0.75, clamp(p.bloodiness, 0.2, 0.8));
    }

    // footsteps
    const half = Math.floor(p.step / Math.PI);
    if (half !== p.lastStep) {
      p.lastStep = half;
      if (speed > 40 && !p.rolling) {
        const wet = this.blood.wetAt(p.x, p.y);
        if (wet > 0.3) p.feet = Math.max(p.feet, wet);
        const tt = w.terrainAt(p.x, p.y);
        const surf = tt === T.WOOD ? 1 : tt === T.GRASS || tt === T.DIRT || tt === T.PATH ? 0 : 2;
        this.sfx.step(speedNow === 2 ? 1.3 : 0.75, surf);
        if (p.feet > 0.1) {
          this.blood.footprint(p.x, p.y, Math.atan2(p.vy, p.vx), p.feet * 0.85, half % 2 ? 1 : -1);
          p.feet *= 0.88;
        }
        if (speedNow === 2) {
          this.dust(p.x, p.y, 1, 30);
          this.noise(p.x, p.y, 300);
        } else this.noise(p.x, p.y, 110);
      }
    }
    // bleeding drips from the player
    if (p.bloodiness > 0.3 && Math.random() < dt * 3) this.blood.drip(p.x + rand(-6, 6), p.y + rand(-6, 6), 12);
    updateWounds(this, { x: p.x, y: p.y, ang: p.ang, wounds: p.wounds }, dt, p.look.scale, false);

    // reload
    const curSpec = WEAPONS[p.weapon];
    if (p.reloadT > 0) {
      const before = p.reloadT;
      p.reloadT -= dt;
      const mid = p.reloadDur * 0.42;
      if (before > mid && p.reloadT <= mid) this.sfx.reload(1, curSpec.sfx);
      if (p.reloadT <= 0) {
        const need = curSpec.mag - p.mag[p.weapon];
        const take = Math.min(need, p.res[p.weapon]);
        p.mag[p.weapon] += take;
        p.res[p.weapon] -= take;
        p.ammo = p.mag[p.weapon];
        p.reserve = p.res[p.weapon];
        p.reloadT = 0;
      }
    }

    // ---- ATTACK (left click) ----
    if (!p.rolling && p.stagger <= 0) {
      if (curSpec.melee) this.updateMelee(dt);
      else if ((p.atkBuf > 0 || (curSpec.auto && this.mouseDown[0])) && p.fireCD <= 0 && p.reloadT <= 0) this.fire();
    }
    if (!curSpec.melee && p.mag[p.weapon] <= 0 && p.res[p.weapon] > 0 && p.reloadT <= 0) this.startReload();
  }

  private startSwing() {
    const p = this.player;
    const idx = p.comboT > 0 ? (p.atkIdx + 1) % 4 : 0;
    p.atkIdx = idx;
    p.atkDur = [0.3, 0.32, 0.38, 0.64][idx];
    p.atkT = 0;
    p.atkHit.clear();
    p.swished = false;
    p.slammed = false;
    p.atkBuf = 0;
    p.stamina = Math.max(0, p.stamina - (idx === 3 ? 13 : idx === 2 ? 8 : 6));
    p.staminaDelay = 0.7;
    p.ang = lerpAngle(p.ang, p.aim, 0.75);
    p.atkPrev = p.ang + swingRel(idx, 0);
    if (idx === 3) {
      // Launch upward leap forward!
      p.lx += Math.cos(p.ang) * 260;
      p.ly += Math.sin(p.ang) * 260;
      this.sfx.roll();
    }
    this.noise(p.x, p.y, 280);
  }

  private updateMelee(dt: number) {
    const p = this.player;
    if (p.atkT < 0) {
      p.z = Math.max(0, p.z - dt * 180);
      if (p.comboT > 0) p.comboT -= dt;
      if ((this.mouseDown[0] || p.atkBuf > 0) && p.stamina >= 2) this.startSwing();
      return;
    }
    p.atkT += dt;
    const frac = p.atkT / p.atkDur;
    const rel = swingRel(p.atkIdx, Math.min(frac, 1));
    const wa = p.ang + rel;
    const isSlam = p.atkIdx === 3;
    const heavy = p.atkIdx >= 2;

    if (isSlam) {
      // High samurai leap arc (0 -> 0.56), then slam down to ground!
      p.z = frac < 0.56 ? Math.sin((frac / 0.56) * Math.PI) * 48 : 0;
      if (!p.swished && frac >= 0.48) {
        p.swished = true;
        this.sfx.slash(1.55);
      }
      if (!p.slammed && frac >= 0.56) {
        p.slammed = true;
        const sx = p.x + Math.cos(p.ang) * 56;
        const sy = p.y + Math.sin(p.ang) * 56;
        this.sfx.thud(1.1);
        this.shake(14, p.ang);
        this.dust(sx, sy, 10, 140);
        // Shattering earth/rock debris chunks flying outward (matching the reference slam!)
        for (let i = 0; i < 16; i++) {
          const da = rand(0, TAU);
          const ds = rand(80, 260);
          this.fx.push({
            kind: 'debris',
            x: sx + rand(-14, 14),
            y: sy + rand(-14, 14),
            z: rand(2, 10),
            vx: Math.cos(da) * ds,
            vy: Math.sin(da) * ds,
            vz: rand(160, 340),
            r: rand(2.5, 5.5),
            life: rand(0.45, 0.85),
            max: 0.85,
            rot: rand(0, TAU),
          });
        }
        // Electric cyan shockwave ring
        this.fx.push({ kind: 'ring', x: sx, y: sy, z: 0, vx: 0, vy: 0, vz: 0, r: 16, life: 0.28, max: 0.28, rot: 0 });
        // Massive AoE slam cleave damage!
        for (const e of [...this.enemies]) {
          if (p.atkHit.has(e.id)) continue;
          const d = Math.hypot(e.x - sx, e.y - sy);
          if (d <= 105 + e.r) {
            p.atkHit.add(e.id);
            const ea = Math.atan2(e.y - p.y, e.x - p.x);
            let dmg = 68 * rand(0.95, 1.12);
            if (p.counterT > 0) {
              dmg *= 1.6;
              p.counterT = 0;
            }
            p.blade = Math.min(1, p.blade + 0.35);
            p.bloodiness = Math.min(1, p.bloodiness + 0.08);
            this.hurtEnemy(e, dmg, ea, 'heavy', e.x, e.y);
          }
        }
      }
      if (frac >= 0.48 && frac <= 0.74) {
        const s = p.look.scale;
        const lx = (Math.cos(rel) * 18 + 2) * s;
        const ly = (12.8 + Math.sin(rel) * 16 - 3) * s;
        const c = Math.cos(p.ang);
        const sn = Math.sin(p.ang);
        const hx = p.x + lx * c - ly * sn;
        const hy = p.y + lx * sn + ly * c - p.z * PROJ;
        this.trail.push({ x0: hx + Math.cos(wa) * 18 * s, y0: hy + Math.sin(wa) * 18 * s, x1: hx + Math.cos(wa) * 76 * s, y1: hy + Math.sin(wa) * 76 * s, t: 0.22 });
        this.sweepHits(wa, p.atkPrev);
      }
    } else {
      p.z = 0;
      if (!p.swished && frac >= 0.2) {
        p.swished = true;
        this.sfx.slash(heavy ? 1.35 : 1);
        const sp = p.atkIdx === 1 ? 260 : heavy ? 240 : 195;
        p.lx += Math.cos(p.ang) * sp;
        p.ly += Math.sin(p.ang) * sp;
        this.cam.kx += Math.cos(p.ang) * (heavy ? 4 : 2.2) * this.settings.shake;
        this.cam.ky += Math.sin(p.ang) * (heavy ? 4 : 2.2) * this.settings.shake;
      }
      if (frac >= 0.2 && frac <= 0.68) {
        const s = p.look.scale;
        const lx = (Math.cos(rel) * 17 + 2) * s;
        const ly = (12.8 + Math.sin(rel) * 15 - 3) * s;
        const c = Math.cos(p.ang);
        const sn = Math.sin(p.ang);
        const hx = p.x + lx * c - ly * sn;
        const hy = p.y + lx * sn + ly * c;
        const tipx = hx + Math.cos(wa) * 66 * s;
        const tipy = hy + Math.sin(wa) * 66 * s;
        const bx = hx + Math.cos(wa) * 20 * s;
        const by = hy + Math.sin(wa) * 20 * s;
        this.trail.push({ x0: bx, y0: by, x1: tipx, y1: tipy, t: 0.2 });
        if (p.blade > 0.12 && Math.random() < 0.8) {
          const dirT = wa + Math.sign(SW[p.atkIdx][1] - SW[p.atkIdx][0]) * Math.PI / 2;
          this.blood.spray({ x: tipx, y: tipy, z: 18, ang: dirT, spread: 0.2, n: 3, v0: 180, v1: 420, r0: 0.8, r1: 2.4, vz0: 0, vz1: 60 });
          p.blade = Math.max(0, p.blade - dt * 0.7);
        }
        this.sweepHits(wa, p.atkPrev);
      }
    }
    p.atkPrev = wa;
    if (frac >= 1) {
      p.atkT = -1;
      p.z = 0;
      p.comboT = 0.55;
    }
  }

  private sweepHits(wa: number, prev: number) {
    const p = this.player;
    const heavy = p.atkIdx >= 2;
    const reach = p.atkIdx === 3 ? 102 : heavy ? 94 : 88;
    const delta = angDiff(wa, prev);
    const sweepDir = Math.sign((SW[p.atkIdx] ?? SW[0])[1] - (SW[p.atkIdx] ?? SW[0])[0]);
    const hits: { e: Enemy; ea: number; d: number }[] = [];
    for (const e of this.enemies) {
      if (p.atkHit.has(e.id)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > reach + e.r * 0.5) continue;
      const ea = Math.atan2(dy, dx);
      const tol = Math.atan2(e.r + 6, Math.max(d, 24));
      const rel = angDiff(ea, prev);
      const lo = Math.min(0, delta) - tol;
      const hi = Math.max(0, delta) + tol;
      if (rel >= lo && rel <= hi) hits.push({ e, ea, d });
    }
    for (const h of hits) {
      p.atkHit.add(h.e.id);
      const tang = wa + sweepDir * Math.PI / 2;
      const dir = Math.atan2(0.7 * Math.sin(tang) + 0.3 * Math.sin(h.ea), 0.7 * Math.cos(tang) + 0.3 * Math.cos(h.ea));
      const hx = h.e.x - Math.cos(h.ea) * h.e.r * 0.4;
      const hy = h.e.y - Math.sin(h.ea) * h.e.r * 0.4;
      let dmg = ([28, 30, 44, 64][p.atkIdx] ?? 30) * rand(0.92, 1.1);
      let src: 'slash' | 'heavy' = heavy ? 'heavy' : 'slash';
      if (p.counterT > 0) {
        dmg *= 1.6;
        src = 'heavy';
        p.counterT = 0;
      }
      p.blade = Math.min(1, p.blade + 0.28);
      p.bloodiness = Math.min(1, p.bloodiness + 0.05);
      this.hurtEnemy(h.e, dmg, dir, src, hx, hy);
    }
  }

  private fire() {
    const p = this.player;
    const spec = WEAPONS[p.weapon];
    p.atkBuf = 0;
    if (spec.melee) return;
    if (p.mag[p.weapon] <= 0) {
      this.sfx.empty();
      p.fireCD = 0.25;
      return;
    }
    p.mag[p.weapon]--;
    p.ammo = p.mag[p.weapon];
    p.fireCD = spec.fireCD;
    p.recoil = 1;
    p.ang = p.aim;
    const s = p.look.scale;
    const barrelLen = p.weapon === 1 ? 40 : p.weapon === 4 ? 54 : 48;
    const mx = p.x + Math.cos(p.aim) * barrelLen * s + Math.cos(p.aim + Math.PI / 2) * 2;
    const my = p.y + Math.sin(p.aim) * barrelLen * s + Math.sin(p.aim + Math.PI / 2) * 2;
    for (let i = 0; i < spec.pellets; i++) {
      const spread = spec.pellets > 1 ? rand(-spec.spread, spec.spread) + rand(-0.02, 0.02) : rand(-spec.spread, spec.spread);
      const a = p.aim + spread;
      const spd = spec.speed * (spec.pellets > 1 ? rand(0.92, 1.08) : 1);
      this.bullets.push({
        x: mx,
        y: my,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: p.weapon === 2 ? 0.32 : p.weapon === 4 ? 0.9 : 0.65,
        dmg: spec.dmg,
        pierce: spec.pierce,
        weapon: p.weapon,
        hitIds: new Set<number>(),
      });
    }
    this.sfx.gun(spec.sfx ?? 'pistol');
    this.noise(p.x, p.y, spec.noise);
    this.shake(spec.shake, p.aim + Math.PI);
    if (this.fpsMode) this.fpsPitch = clamp(this.fpsPitch + spec.pitchKick, -0.26, 0.26);
    this.muzzle = p.weapon === 2 || p.weapon === 4 ? 0.095 : 0.068;
    p.vx -= Math.cos(p.aim) * spec.recoilKick;
    p.vy -= Math.sin(p.aim) * spec.recoilKick;
    // casing (red shotgun shell or brass)
    const ca = p.aim + Math.PI / 2 + rand(-0.4, 0.4);
    this.fx.push({ kind: 'casing', x: p.x + Math.cos(p.aim) * 22, y: p.y + Math.sin(p.aim) * 22, z: 14, vx: Math.cos(ca) * rand(70, 140), vy: Math.sin(ca) * rand(70, 140), vz: rand(120, 210), r: p.weapon === 2 ? 3 : 2, life: 4, max: 4, rot: rand(0, TAU) });
    const smokeN = p.weapon === 2 || p.weapon === 4 ? 6 : 3;
    for (let i = 0; i < smokeN; i++) this.fx.push({ kind: 'smoke', x: mx, y: my, z: 0, vx: Math.cos(p.aim) * rand(10, 75) + rand(-14, 14), vy: Math.sin(p.aim) * rand(10, 75) + rand(-14, 14), vz: 0, r: rand(4, 8), life: rand(0.5, 0.95), max: 0.95, rot: 0 });
    const sparkN = p.weapon === 2 ? 11 : p.weapon === 4 ? 9 : 5;
    for (let i = 0; i < sparkN; i++) {
      const sa = p.aim + rand(-0.45, 0.45);
      const ss = rand(220, 560);
      this.fx.push({ kind: 'spark', x: mx, y: my, z: 0, vx: Math.cos(sa) * ss, vy: Math.sin(sa) * ss, vz: 0, r: 1, life: rand(0.05, 0.14), max: 0.14, rot: 0 });
    }
  }

  private updateBullets(dt: number) {
    const w = this.world;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      let dead = b.life <= 0;
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 12));
      for (let s = 0; s < steps && !dead; s++) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;
        const o = w.solidAt(b.x, b.y);
        if (o && o.kind !== 'fence' && o.kind !== 'fire') {
          dead = true;
          if (o.kind === 'barrel' && o.c1 === '#8a2f27') {
            this.explodeBarrel(o);
            break;
          }
          for (let k = 0; k < 4; k++) {
            const sa = Math.atan2(-b.vy, -b.vx) + rand(-1, 1);
            this.fx.push({ kind: 'spark', x: b.x, y: b.y, z: 0, vx: Math.cos(sa) * rand(100, 300), vy: Math.sin(sa) * rand(100, 300), vz: 0, r: 1, life: rand(0.08, 0.2), max: 0.2, rot: 0 });
          }
          this.sfx.step(0.5, 2);
          break;
        }
        for (const e of this.enemies) {
          if (b.hitIds.has(e.id)) continue;
          if (Math.abs(e.x - b.x) > e.r + 5 || Math.abs(e.y - b.y) > e.r + 5) continue;
          if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 3) {
            b.hitIds.add(e.id);
            const ang = Math.atan2(b.vy, b.vx);
            let dmg = b.dmg * rand(0.92, 1.1);
            if (this.player.counterT > 0) {
              dmg *= 1.5;
              this.player.counterT = 0;
            }
            const src = b.weapon === 2 ? 'shotgun' : b.weapon === 4 ? 'sniper' : 'bullet';
            this.hurtEnemy(e, dmg, ang, src, b.x, b.y);
            b.pierce--;
            if (b.pierce <= 0) {
              dead = true;
              break;
            }
          }
        }
      }
      if (dead || b.x < 0 || b.y < 0 || b.x > MAP_W || b.y > MAP_H) {
        this.bullets.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------ damage & gore
  hurtEnemy(e: Enemy, dmg: number, dir: number, src: 'slash' | 'heavy' | 'bullet' | 'shotgun' | 'sniper', hx: number, hy: number) {
    const p = this.player;
    const kill = e.hp - dmg <= 0;
    e.hp -= dmg;
    e.flash = 1;
    e.headSnap = 1;
    e.snapDir = Math.random() < 0.5 ? -1 : 1;
    if (!e.aggro) {
      e.aggro = true;
      e.tx = p.x;
      e.ty = p.y;
    }
    const isGun = src === 'bullet' || src === 'shotgun' || src === 'sniper';
    const resist = e.type === 'brute' ? 0.35 : 1;
    const kb =
      (src === 'sniper' ? 520 : src === 'shotgun' ? 240 : src === 'bullet' ? 175 : src === 'heavy' ? 580 : 370) *
      resist *
      (kill ? 1.4 : 1);
    e.kx += Math.cos(dir) * kb;
    e.ky += Math.sin(dir) * kb;
    if (!kill && (e.type !== 'brute' || src === 'heavy' || src === 'sniper' || src === 'shotgun')) {
      e.state = 'stagger';
      e.stateT = 0;
      e.stagger = src === 'heavy' || src === 'sniper' ? 0.6 : src === 'shotgun' ? 0.32 : src === 'bullet' ? 0.2 : 0.35;
    }
    // wound in local space
    const rx = hx - e.x;
    const ry = hy - e.y;
    const c = Math.cos(e.ang);
    const s = Math.sin(e.ang);
    let lx = (rx * c + ry * s) / e.look.scale;
    let ly = (-rx * s + ry * c) / e.look.scale;
    const q = (lx / 8) ** 2 + (ly / 15) ** 2;
    if (q > 1) {
      const k = 1 / Math.sqrt(q);
      lx *= k;
      ly *= k;
    }
    const pw = src === 'heavy' || src === 'sniper' ? 1.65 : src === 'slash' ? 1.15 : src === 'shotgun' ? 0.65 : 0.85;
    if (e.wounds.length < 6) {
      const t = rand(2.2, 4.0) * (kill ? 1.7 : 1) * (src === 'heavy' || src === 'sniper' ? 1.3 : 1);
      e.wounds.push({ x: lx, y: ly, t, total: t, beat: 0, power: pw });
    }
    for (let i = 0; i < 2; i++) e.stains.push({ x: lx + rand(-4, 4), y: ly + rand(-5, 5), r: rand(2.3, 5.2) });
    if (e.stains.length > 18) e.stains.splice(0, e.stains.length - 18);

    // --- blood: forward cone, big blobs, back-spatter, mist, ground splash
    const bp = pw;
    this.blood.spray({ x: hx, y: hy, z: 20, ang: dir, spread: 0.5, n: 34 * bp, v0: 140, v1: 580, r0: 0.9, r1: 3.6, vz0: 20, vz1: 170 });
    this.blood.spray({ x: hx, y: hy, z: 22, ang: dir, spread: 0.7, n: 3 * bp, v0: 60, v1: 260, r0: 3.6, r1: 5.6, vz0: 40, vz1: 190, pow: 1 });
    this.blood.spray({ x: hx, y: hy, z: 20, ang: dir + Math.PI, spread: 0.9, n: 10 * bp, v0: 60, v1: 280, r0: 0.8, r1: 2.7, vz0: 10, vz1: 120 });
    this.blood.mist(hx, hy, 20, dir, 16 * bp);
    this.blood.groundSplat(e.x + Math.cos(dir) * 10, e.y + Math.sin(dir) * 10, dir, 0.9 * bp);
    if (isGun) {
      // explosive exit wound spray
      const exitMul = src === 'sniper' ? 1.7 : src === 'shotgun' ? 0.85 : 1;
      this.blood.spray({ x: e.x + Math.cos(dir) * e.r, y: e.y + Math.sin(dir) * e.r, z: 18, ang: dir, spread: 0.34, n: 40 * exitMul, v0: 300, v1: 940, r0: 1, r1: 3.5, vz0: 10, vz1: 140 });
      this.blood.groundSplat(e.x + Math.cos(dir) * 44, e.y + Math.sin(dir) * 44, dir, 1.0 * exitMul);
    }
    // back-spatter onto the attacker
    const pd = Math.hypot(p.x - hx, p.y - hy);
    if (!isGun && pd < 120) {
      p.bloodiness = Math.min(1, p.bloodiness + 0.08);
      if (p.stains.length < 12) p.stains.push({ x: rand(-4, 5), y: rand(-12, 12), r: rand(1.8, 4) });
    }
    const pan = this.panFor(hx);
    if (isGun) this.sfx.bulletHit(pan);
    else this.sfx.hitFlesh(src === 'heavy' ? 1.3 : 1, pan);

    // impact feedback: crisp hitmarker, hit-stop, shake, flash
    this.hitmarkerT = kill ? 0.24 : 0.14;
    this.hitmarkerKill = kill;
    this.hitStop = Math.max(this.hitStop, kill ? 0.11 : src === 'heavy' || src === 'sniper' ? 0.095 : src === 'shotgun' ? 0.045 : src === 'bullet' ? 0.03 : 0.065);
    this.shake(kill ? 13 : src === 'heavy' || src === 'sniper' ? 12 : src === 'shotgun' ? 7 : src === 'bullet' ? 4.5 : 8, dir);
    this.flashScreen = Math.max(this.flashScreen, kill || src === 'heavy' || src === 'sniper' ? 0.35 : 0.15);
    if (src === 'heavy' || src === 'sniper' || kill) this.cam.zoom = Math.min(1.08, this.cam.zoom + 0.015);

    // FIRST-IMPACT LOCATIONAL DISMEMBERMENT! (Dead Island 2 / L4D2 / Ghost of Tsushima style)
    this.tryDismember(e, dir, src, kill, hx, hy);

    if (kill) this.killEnemy(e, dir);
  }

  private tryDismember(e: Enemy, dir: number, src: 'slash' | 'heavy' | 'bullet' | 'shotgun' | 'sniper', kill: boolean, hx: number, hy: number) {
    const l = e.lost;
    const rx = hx - e.x;
    const ry = hy - e.y;
    const sideDot = -rx * Math.sin(e.ang) + ry * Math.cos(e.ang);
    const preferRight = sideDot >= 0;

    const pickSideArm = (): LimbKind | null => {
      if (preferRight && !l.armR) return 'armR';
      if (!preferRight && !l.armL) return 'armL';
      if (!l.armR) return 'armR';
      if (!l.armL) return 'armL';
      return null;
    };
    const pickSideLeg = (): LimbKind | null => {
      if (l.bisected) return null;
      if (preferRight && !l.legR) return 'legR';
      if (!preferRight && !l.legL) return 'legL';
      if (!l.legR) return 'legR';
      if (!l.legL) return 'legL';
      return null;
    };

    if (kill) {
      this.hitmarkerKill = true;
      if (src === 'heavy' || src === 'sniper') {
        if (!l.head && Math.random() < 0.65) {
          this.severLimb(e, 'head', dir, 1.45);
          const arm = pickSideArm();
          if (arm && Math.random() < 0.7) this.severLimb(e, arm, dir + rand(-0.4, 0.4), 1.25);
        } else if (!l.bisected) {
          this.severLimb(e, 'torso', dir, 1.4);
        } else {
          const arm = pickSideArm();
          if (arm) this.severLimb(e, arm, dir, 1.25);
        }
      } else if (src === 'shotgun') {
        if (!l.head && Math.random() < 0.6) this.severLimb(e, 'head', dir, 1.5);
        else if (!l.bisected) this.severLimb(e, 'torso', dir, 1.4);
        const arm = pickSideArm();
        if (arm) this.severLimb(e, arm, dir + rand(-0.5, 0.5), 1.35);
      } else {
        if (!l.head && Math.random() < 0.65) this.severLimb(e, 'head', dir, 1.25);
        else if (!l.bisected && Math.random() < 0.55) this.severLimb(e, 'torso', dir, 1.2);
        else {
          const limb = pickSideArm() ?? pickSideLeg();
          if (limb) this.severLimb(e, limb, dir, 1.15);
        }
      }
      return;
    }

    // NON-LETHAL FIRST IMPACT: ALWAYS sever a real body part immediately on impact!
    const arm = pickSideArm();
    const leg = pickSideLeg();
    if (src === 'slash' || src === 'heavy' || src === 'sniper') {
      const chosen = arm ?? leg;
      if (chosen) {
        this.severLimb(e, chosen, dir, src === 'heavy' || src === 'sniper' ? 1.25 : 1.05);
        this.hitmarkerKill = true;
      }
    } else if (src === 'shotgun' || src === 'bullet') {
      const chosen = arm ?? leg;
      if (chosen && Math.random() < 0.65) {
        this.severLimb(e, chosen, dir, src === 'shotgun' ? 1.25 : 1.05);
        this.hitmarkerKill = true;
      }
    }
  }

  /** Samurai Shadow Blink-Dash (E key): slices through every enemy in path with cyan afterimages! */
  private shadowDash() {
    const p = this.player;
    if (p.dead || p.rolling || p.frozen || this.dashCD > 0) return;
    if (p.stamina < 24) {
      this.staminaDeny = 1;
      this.sfx.denied();
      return;
    }
    p.stamina = Math.max(0, p.stamina - 26);
    p.staminaDelay = 0.7;
    this.dashCD = 1.6;
    p.invuln = Math.max(p.invuln, 0.35);
    const ang = this.fpsMode ? p.ang : p.aim;
    p.ang = ang;
    p.headAng = ang;
    const sx = p.x;
    const sy = p.y;
    const steps = 10;
    const dashDist = 210;
    const hitSet = new Set<number>();
    this.sfx.slash(1.6);
    this.sfx.perfect();
    this.shake(11, ang);

    for (let i = 1; i <= steps; i++) {
      const nx = p.x + Math.cos(ang) * (dashDist / steps);
      const ny = p.y + Math.sin(ang) * (dashDist / steps);
      p.x = nx;
      p.y = ny;
      const collided = this.world.resolve(p, p.r);
      if (i % 2 === 0) this.afterimages.push({ x: p.x, y: p.y, ang, t: 0.32 });
      for (const e of [...this.enemies]) {
        if (hitSet.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + 48) {
          hitSet.add(e.id);
          this.hurtEnemy(e, 95, ang, 'heavy', e.x, e.y);
        }
      }
      if (collided) break;
    }
    this.trail.push({ x0: sx, y0: sy, x1: p.x, y1: p.y, t: 0.28 });
    this.fx.push({ kind: 'ring', x: p.x, y: p.y, z: 0, vx: 0, vy: 0, vz: 0, r: 14, life: 0.25, max: 0.25, rot: 0 });
    this.floater('SHADOW DASH', hitSet.size > 0 ? `${hitSet.size} SLICED!` : 'IAIJUTSU BLINK', '#4ce0ff');
  }

  /** Exploding red fuel barrels: fireball, shockwave, chain reactions & instant dismemberment! */
  explodeBarrel(o: Obstacle) {
    if (!o.solid) return;
    o.solid = false;
    const idx = this.world.obstacles.indexOf(o);
    if (idx >= 0) this.world.obstacles.splice(idx, 1);
    const bx = o.x;
    const by = o.y;
    this.sfx.gun('sniper');
    this.sfx.thud(1.5);
    this.shake(22);
    this.flashScreen = 0.55;
    this.noise(bx, by, 1800);
    this.fx.push({ kind: 'ring', x: bx, y: by, z: 0, vx: 0, vy: 0, vz: 0, r: 22, life: 0.34, max: 0.34, rot: 0 });
    for (let i = 0; i < 24; i++) {
      const a = rand(0, TAU);
      const sp = rand(120, 420);
      this.fx.push({ kind: 'spark', x: bx, y: by, z: rand(6, 22), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(60, 220), r: 2.5, life: rand(0.15, 0.38), max: 0.38, rot: 0 });
    }
    for (let i = 0; i < 16; i++) {
      const a = rand(0, TAU);
      const sp = rand(80, 260);
      this.fx.push({ kind: 'debris', x: bx, y: by, z: rand(4, 16), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(160, 360), r: rand(3, 6), life: rand(0.5, 0.9), max: 0.9, rot: rand(0, TAU) });
    }
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU);
      this.fx.push({ kind: 'smoke', x: bx + rand(-20, 20), y: by + rand(-20, 20), z: 10, vx: Math.cos(a) * rand(20, 90), vy: Math.sin(a) * rand(20, 90), vz: 0, r: rand(14, 28), life: rand(0.7, 1.3), max: 1.3, rot: 0 });
    }
    for (const e of [...this.enemies]) {
      const d = Math.hypot(e.x - bx, e.y - by);
      if (d < 210) {
        const ea = Math.atan2(e.y - by, e.x - bx);
        this.hurtEnemy(e, (1 - d / 240) * 260, ea, 'heavy', e.x, e.y);
      }
    }
    const nearObs = this.world.queryRect(bx - 180, by - 180, bx + 180, by + 180, []);
    for (const no of nearObs) {
      if (no !== o && no.solid && no.kind === 'barrel' && no.c1 === '#8a2f27' && Math.hypot(no.x - bx, no.y - by) < 175) {
        this.explodeBarrel(no);
      }
    }
    this.floater('BOOM!', 'FUEL BARREL DETONATED', '#ff9030');
  }

  private severLimb(e: Enemy, kind: LimbKind, dir: number, force: number) {
    const l = e.lost;
    if (kind === 'head') {
      if (l.head) return;
      l.head = true;
    } else if (kind === 'armL') {
      if (l.armL) return;
      l.armL = true;
    } else if (kind === 'armR') {
      if (l.armR) return;
      l.armR = true;
    } else if (kind === 'legL') {
      if (l.legL || l.bisected) return;
      l.legL = true;
    } else if (kind === 'legR') {
      if (l.legR || l.bisected) return;
      l.legR = true;
    } else if (kind === 'torso') {
      if (l.bisected) return;
      l.bisected = true;
    }

    const a = dir + rand(-0.38, 0.38);
    const sp = (kind === 'torso' ? rand(95, 165) : rand(170, 320)) * force;
    const z0 = kind === 'head' ? 28 : kind === 'armL' || kind === 'armR' ? 21 : kind === 'torso' ? 12 : 8;
    const vz = (kind === 'torso' ? rand(110, 175) : rand(180, 310)) * force;
    this.parts.push({
      kind,
      x: e.x,
      y: e.y,
      z: z0,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz,
      ang: e.ang + rand(-0.6, 0.6),
      vAng: (Math.random() < 0.5 ? -1 : 1) * rand(7, 15),
      look: e.look,
      life: 60,
      bounced: 0,
      bleedT: 0,
      settled: false,
      bloodCoat: 0.9,
    });
    if (this.parts.length > 90) this.parts.shift();

    // gushing arterial fountain from severed socket!
    const jointX = kind === 'head' ? 5 : kind === 'torso' ? -5 : 1;
    const jointY = kind === 'armL' ? -11 : kind === 'armR' ? 11 : kind === 'legL' ? -6 : kind === 'legR' ? 6 : 0;
    const wt = rand(3.2, 5.4);
    if (e.wounds.length < 7) e.wounds.push({ x: jointX, y: jointY, t: wt, total: wt, beat: 0.05, power: kind === 'head' || kind === 'torso' ? 1.85 : 1.45 });
    const count = kind === 'head' || kind === 'torso' ? 58 : 34;
    this.blood.spray({ x: e.x, y: e.y, z: z0, ang: dir, spread: 0.85, n: count, v0: 140, v1: 580, r0: 1.0, r1: 4.4, vz0: 50, vz1: 240 });
    this.blood.mist(e.x, e.y, z0, dir, kind === 'head' || kind === 'torso' ? 24 : 12);
    this.blood.groundSplat(e.x, e.y, dir, kind === 'head' || kind === 'torso' ? 1.35 : 0.9);
    this.sfx.sever(kind, this.panFor(e.x));
    this.shake(kind === 'head' || kind === 'torso' ? 15 : 10, dir);
    this.hitStop = Math.max(this.hitStop, kind === 'head' || kind === 'torso' ? 0.14 : 0.08);
    if (kind === 'head') this.floater('DECAPITATED', 'HEAD SEVERED', '#ff4a4a');
    else if (kind === 'torso') this.floater('BISECTED', 'CUT IN HALF', '#ff3838');
    else if (kind === 'armL' || kind === 'armR') this.floater('DISMEMBERED', 'ARM SEVERED', '#ff8060');
    else this.floater('CRIPPLED', 'LEG SEVERED', '#ff9860');
  }

  private updateParts(dt: number) {
    const w = this.world;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const pt = this.parts[i];
      if (pt.settled) {
        pt.life -= dt;
        if (pt.life <= 0) this.parts.splice(i, 1);
        continue;
      }
      const ox = pt.x;
      const oy = pt.y;
      pt.vz -= 980 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.ang += pt.vAng * dt;

      // bounce off walls / solid obstacles
      const hit = w.solidAt(pt.x, pt.y);
      if (hit && hit.kind !== 'fence' && hit.kind !== 'fire') {
        pt.x = ox;
        pt.y = oy;
        pt.vx *= -0.45;
        pt.vy *= -0.45;
        pt.vAng *= 0.6;
        this.blood.groundSplat(pt.x, pt.y, Math.atan2(pt.vy, pt.vx), 0.35);
      }

      // trail blood droplets while flying through the air
      pt.bleedT -= dt;
      if (pt.bleedT <= 0 && (pt.z > 2 || Math.hypot(pt.vx, pt.vy) > 40)) {
        pt.bleedT = pt.z > 2 ? 0.045 : 0.08;
        this.blood.drip(pt.x, pt.y, Math.max(2, pt.z));
      }

      // ground bounce & smear
      if (pt.z <= 0) {
        pt.z = 0;
        const speed = Math.hypot(pt.vx, pt.vy);
        if (Math.abs(pt.vz) > 85 && pt.bounced < 3) {
          pt.bounced++;
          pt.vz = -pt.vz * 0.36;
          pt.vx *= 0.62;
          pt.vy *= 0.62;
          pt.vAng *= 0.65;
          this.blood.groundSplat(pt.x, pt.y, Math.atan2(pt.vy, pt.vx), 0.45);
          this.sfx.gibBounce(clamp(speed / 260, 0.25, 0.9) * this.volFor(pt.x, pt.y), this.panFor(pt.x));
        } else {
          pt.vz = 0;
          pt.vx *= Math.exp(-6.5 * dt);
          pt.vy *= Math.exp(-6.5 * dt);
          pt.vAng *= Math.exp(-7 * dt);
          if (speed > 20) this.blood.smear(ox, oy, pt.x, pt.y, 4.2, 0.72, 0.8);
          else {
            pt.settled = true;
            this.blood.addPool(pt.x, pt.y, pt.kind === 'torso' ? 0.9 : 0.45);
          }
        }
      }
    }
  }

  private killEnemy(e: Enemy, dir: number) {
    const idx = this.enemies.indexOf(e);
    if (idx >= 0) this.enemies.splice(idx, 1);
    e.dead = true;
    e.deadT = 0;
    e.deadAng = dir + rand(-0.4, 0.4);
    e.state = 'idle';
    this.kills++;
    this.streak++;
    this.streakT = 4.2;
    if (this.streak === 2) this.floater('DOUBLE KILL', '2X STREAK', '#ffd37a');
    else if (this.streak === 3) this.floater('TRIPLE KILL', '3X STREAK · +STAMINA', '#ff9b42');
    else if (this.streak === 5) this.floater('BLOODBATH!', '5X SAMURAI RAMPAGE', '#ff3b3b');
    else if (this.streak >= 8 && this.streak % 3 === 2) this.floater(`${this.streak}X GODLIKE!`, 'UNSTOPPABLE', '#ff2868');
    if (this.streak >= 3) this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 18);
    // guaranteed second wound at the neck
    if (e.wounds.length < 5) {
      const t = rand(3, 5);
      e.wounds.push({ x: 6, y: rand(-3, 3), t, total: t, beat: 0.1, power: 1.5 });
    }
    // big burst
    this.blood.spray({ x: e.x, y: e.y, z: 22, ang: dir, spread: 0.9, n: 55, v0: 120, v1: 520, r0: 1, r1: 4.2, vz0: 40, vz1: 220 });
    this.blood.spray({ x: e.x, y: e.y, z: 26, ang: dir, spread: 1.2, n: 5, v0: 40, v1: 220, r0: 4, r1: 6, vz0: 60, vz1: 240, pow: 1 });
    this.blood.addPool(e.x, e.y, e.type === 'brute' ? 1.7 : e.type === 'runner' ? 0.95 : 1.2);
    this.sfx.death(this.panFor(e.x), e.type === 'brute');
    this.corpses.push(e);
    if (this.corpses.length > 80) this.corpses.shift();
    // drops
    const r = Math.random();
    if (r < 0.14) this.pickups.push({ x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), kind: Math.random() < 0.5 ? 'med' : 'bandage', t: 0 });
    else if (r < 0.34) this.pickups.push({ x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), kind: 'ammo', t: 0 });
  }

  perfectDodge(e: Enemy) {
    e.perfectGiven = true;
    if (this.time - this.lastPerfect < 0.6) return;
    this.lastPerfect = this.time;
    const p = this.player;
    this.perfects++;
    p.stamina = Math.min(p.maxStamina, p.stamina + 30);
    p.staminaDelay = 0;
    p.counterT = 2.2;
    this.slowT = 0.8;
    this.sfx.perfect();
    this.floater('PERFECT DODGE', 'COUNTER READY', '#9fe7ff');
    this.cam.zoom = Math.min(1.1, this.cam.zoom + 0.04);
    this.flashScreen = 0.3;
  }

  hurtPlayer(dmg: number, ang: number): boolean {
    const p = this.player;
    if (p.dead || this.playerIframes()) return false;
    p.hp -= dmg;
    p.invuln = 0.6;
    p.stagger = 0.22;
    p.atkT = -1;
    p.reloadT = 0;
    p.vx += Math.cos(ang) * 320;
    p.vy += Math.sin(ang) * 320;
    p.bloodiness = Math.min(1, p.bloodiness + 0.3);
    for (let i = 0; i < 3; i++) p.stains.push({ x: rand(-4, 5), y: rand(-12, 12), r: rand(2.5, 5) });
    if (p.stains.length > 14) p.stains.splice(0, p.stains.length - 14);
    const t = rand(3, 5.5);
    if (p.wounds.length < 4) p.wounds.push({ x: rand(-3, 6), y: rand(-10, 10), t, total: t, beat: 0, power: 1 });
    this.blood.spray({ x: p.x, y: p.y, z: 20, ang, spread: 0.7, n: 42, v0: 120, v1: 480, r0: 0.9, r1: 3.4, vz0: 20, vz1: 150 });
    this.blood.spray({ x: p.x, y: p.y, z: 22, ang, spread: 0.8, n: 3, v0: 60, v1: 220, r0: 3.5, r1: 5.2, vz0: 40, vz1: 160, pow: 1 });
    this.blood.mist(p.x, p.y, 20, ang, 14);
    this.blood.groundSplat(p.x + Math.cos(ang) * 10, p.y + Math.sin(ang) * 10, ang, 0.8);
    this.sfx.hurt();
    this.sfx.hitFlesh(0.8, 0);
    this.shake(15, ang);
    if (this.fpsMode) this.fpsRoll = rand(-0.09, 0.09);
    this.hitStop = Math.max(this.hitStop, 0.1);
    this.redFlash = 1;
    this.dmgDirT = 0.85;
    this.dmgDirAng = ang + Math.PI;
    this.flashScreen = 0.25;
    if (p.hp <= 0) {
      p.hp = 0;
      p.dead = true;
      p.deadT = 0;
      p.deadAng = ang + Math.PI;
      p.vx += Math.cos(ang) * 220;
      p.vy += Math.sin(ang) * 220;
      this.slowT = 1.4;
      this.blood.spray({ x: p.x, y: p.y, z: 22, ang, spread: 1.1, n: 60, v0: 100, v1: 450, r0: 1, r1: 4, vz0: 40, vz1: 200 });
      this.blood.addPool(p.x, p.y, 1.5);
      this.sfx.death(0, false);
      const t2 = rand(4, 6);
      p.wounds.push({ x: 6, y: 0, t: t2, total: t2, beat: 0, power: 1.4 });
    }
    return true;
  }

  // ------------------------------------------------------------ misc updates
  private updatePickups(dt: number) {
    const p = this.player;
    if (p.dead) return;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.t += dt;
      if (Math.hypot(k.x - p.x, k.y - p.y) > 30) continue;
      if (k.kind === 'med') {
        if (p.hp >= p.maxHp) continue;
        p.hp = Math.min(p.maxHp, p.hp + 45);
        this.floater('+45 HEALTH', 'MEDKIT', '#8dffa0');
      } else if (k.kind === 'bandage') {
        if (p.hp >= p.maxHp && p.wounds.length === 0) continue;
        p.hp = Math.min(p.maxHp, p.hp + 20);
        for (const w of p.wounds) w.t = Math.min(w.t, 0.3);
        this.floater('+20 HEALTH', 'BANDAGE · BLEEDING STOPPED', '#8dffa0');
      } else {
        for (let wi = 1; wi < WEAPONS.length; wi++) p.res[wi] += WEAPONS[wi].pickupAmt;
        p.reserve = p.res[p.weapon];
        this.floater('+AMMO PACK', '9MM · 12G · AK-47 · SNIPER', '#ffd37a');
      }
      this.sfx.pickup();
      this.pickups.splice(i, 1);
    }
  }

  private updateSpawns(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.player.dead) return;
    this.spawnT = rand(9, 14);
    const cap = 58 + Math.min(26, Math.floor(this.time / 35));
    if (this.enemies.length >= cap) return;
    const n = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const pt = this.world.randomFree(24, { x: this.player.x, y: this.player.y, d: 700 }, 1100);
      if (!pt) continue;
      const r = Math.random();
      const type: EnemyType = r < 0.6 ? 'walker' : r < 0.9 ? 'runner' : 'brute';
      const e = makeEnemy(type, pt.x, pt.y, Math.random() < 0.55);
      e.tx = this.player.x;
      e.ty = this.player.y;
      this.enemies.push(e);
    }
  }

  private updateFx(dt: number) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.fx[i] = this.fx[this.fx.length - 1];
        this.fx.pop();
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.kind === 'casing' || f.kind === 'debris') {
        f.vz -= 820 * dt;
        f.z += f.vz * dt;
        if (f.z < 0) {
          f.z = 0;
          f.vz = -f.vz * 0.35;
          f.vx *= 0.52;
          f.vy *= 0.52;
          if (Math.abs(f.vz) < 40) f.vz = 0;
        }
        f.rot += dt * 11 * (f.z > 0 ? 1 : 0);
      } else if (f.kind === 'ring') {
        f.r += 420 * dt;
      } else if (f.kind === 'dust' || f.kind === 'smoke') {
        f.r += 22 * dt;
        f.vx *= 1 - 2.2 * dt;
        f.vy *= 1 - 2.2 * dt;
      }
    }
  }

  // ------------------------------------------------------------ rendering
  private enemyPose(e: Enemy): Pose {
    const po = defaultPose();
    po.x = e.x;
    po.y = e.y;
    po.ang = e.ang;
    po.headAng = e.headAng;
    po.step = e.step;
    po.move = e.move;
    po.arms = 'zombie';
    po.raise = e.state === 'windup' ? clamp(e.stateT / e.windup, 0, 1) : e.state === 'strike' ? 1 : e.state === 'recover' ? 0.3 : 0;
    po.sway = this.time * 3 + e.id;
    po.flash = e.flash;
    po.stains = e.stains;
    po.lost = e.lost;
    if (e.state === 'windup') {
      po.x += rand(-1, 1) * po.raise * 1.2;
      po.y += rand(-1, 1) * po.raise * 1.2;
      po.lean = -3 * po.raise;
    }
    if (e.state === 'strike') po.lean = 4;
    if (e.state === 'stagger') po.lean = -3;
    return po;
  }

  private playerPose(): Pose {
    const p = this.player;
    const po = defaultPose();
    po.x = p.x;
    po.y = p.y;
    po.ang = p.ang;
    po.headAng = p.headAng;
    po.step = p.step;
    po.move = Math.min(1, p.moveAmt);
    po.sway = this.time * 3.4;
    po.z = p.z;
    po.samurai = true;
    po.glint = p.weapon === 0 && p.atkT >= 0 && p.atkIdx === 2 && p.atkT / p.atkDur > 0.5 ? Math.sin(((p.atkT / p.atkDur - 0.5) / 0.5) * Math.PI) : 0;
    po.flash = p.invuln > 0.45 ? 1 : 0;
    po.stains = p.stains;
    po.bloodHands = p.bloodiness;
    po.blade = p.blade;
    po.weapon = (['katana', 'pistol', 'shotgun', 'rifle', 'sniper'] as const)[p.weapon];
    if (p.rolling) {
      const f = p.rollT / ROLL_DUR;
      po.arms = 'roll';
      po.sx = 0.72 + 0.3 * Math.abs(Math.cos(f * Math.PI * 2));
      po.sy = 0.88;
      po.move = 0;
    } else if (p.weapon === 0) {
      po.arms = 'melee';
      po.weaponAng = p.atkT >= 0 ? swingRel(p.atkIdx, Math.min(1, p.atkT / p.atkDur)) : GUARD + Math.sin(this.time * 2) * 0.05 + Math.sin(p.step) * 0.08 * po.move;
    } else {
      po.arms = p.weapon === 1 ? 'pistol' : 'rifle';
      po.raise = p.recoil;
      po.move = Math.min(0.8, po.move);
    }
    return po;
  }

  private render() {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const p = this.player;
    if (this.fpsMode) {
      if (this.gooVisible) {
        this.gctx.setTransform(1, 0, 0, 1, 0, 0);
        this.gctx.clearRect(0, 0, W, H);
        this.goo.style.visibility = 'hidden';
        this.gooVisible = false;
      }
      this.fpsRenderer.render(this, ctx, W, H);
      let f = '';
      if (this.slowT > 0) f = 'saturate(0.6) contrast(1.15) brightness(1.06)';
      else if (p.hp < 35 || p.dead) f = `saturate(${(0.45 + (p.dead ? 0 : p.hp / 35) * 0.55).toFixed(2)}) contrast(1.08)`;
      if (f !== this.filterStr) {
        this.canvas.style.filter = f;
        this.filterStr = f;
      }
      this.hctx.setTransform(1, 0, 0, 1, 0, 0);
      this.hctx.clearRect(0, 0, W, H);
      drawHud(this, this.hctx, W, H);
      return;
    }
    const w = this.world;
    const cam = this.cam;
    const sc = (H / 720) * cam.zoom;
    this.sc = sc;
    const bobY = cam.bob * 0.8 * (p.dead ? 0 : 1);
    const tx = Math.round(W / 2 - (cam.x + cam.ox) * sc);
    const ty = Math.round(H / 2 - (cam.y + cam.oy + bobY) * sc);
    const x0 = -tx / sc;
    const y0 = -ty / sc;
    const x1 = x0 + W / sc;
    const y1 = y0 + H / sc;
    this.view = { x0, y0, x1, y1 };
    ctx.setTransform(sc, 0, 0, sc, tx, ty);
    ctx.fillStyle = '#0a0a0b';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    this.blood.drawGround(ctx, x0, y0, x1, y1);

    // extraction beacon
    {
      const e = w.extract;
      if (e.x > x0 - 200 && e.x < x1 + 200 && e.y > y0 - 200 && e.y < y1 + 200) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
        ctx.strokeStyle = `rgba(110,255,150,${0.25 + pulse * 0.3})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        if (this.extractT > 0) {
          ctx.strokeStyle = '#8dffa0';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r - 10, -Math.PI / 2, -Math.PI / 2 + (this.extractT / 1.6) * TAU);
          ctx.stroke();
        }
      }
    }

    // pickups
    for (const k of this.pickups) {
      if (k.x < x0 - 30 || k.x > x1 + 30 || k.y < y0 - 30 || k.y > y1 + 30) continue;
      this.drawPickup(ctx, k);
    }

    // corpses
    for (const c of this.corpses) {
      if (c.x < x0 - 80 || c.x > x1 + 80 || c.y < y0 - 80 || c.y > y1 + 80) continue;
      drawCorpse(ctx, c.look, c.x, c.y, c.deadAng, c.deadT / 0.45, c.stains, c.soak, c.lost);
    }
    if (p.dead) drawCorpse(ctx, p.look, p.x, p.y, p.deadAng, p.deadT / 0.45, p.stains, Math.min(0.9, p.deadT * 0.3));

    // severed body parts lying on the ground
    for (const pt of this.parts) {
      if (pt.z > 2 || pt.x < x0 - 60 || pt.x > x1 + 60 || pt.y < y0 - 60 || pt.y > y1 + 60) continue;
      drawSeveredPart(ctx, pt, PROJ);
    }

    // obstacles
    const obs = w.queryRect(x0 - 140, y0 - 120, x1 + 140, y1 + 220, this.obsBuf).slice();
    for (const o of obs) w.drawShadow(ctx, o);
    // entity shadows
    for (const e of this.enemies) {
      if (e.x < x0 - 60 || e.x > x1 + 60 || e.y < y0 - 60 || e.y > y1 + 60) continue;
      drawShadow(ctx, e.x, e.y, e.look.scale * 0.8);
    }
    if (!p.dead) drawShadow(ctx, p.x, p.y, p.look.scale * 0.8 * (p.rolling ? 0.8 : Math.max(0.45, 1 - p.z / 80)));

    // windup telegraph (red arc under attacking infected)
    for (const e of this.enemies) {
      if (e.state !== 'windup') continue;
      const f = clamp(e.stateT / e.windup, 0, 1);
      ctx.fillStyle = `rgba(200,20,20,${0.1 + f * 0.25})`;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.arc(e.x, e.y, e.reach + 22, e.ang - 0.7, e.ang + 0.7);
      ctx.closePath();
      ctx.fill();
    }

    const list: Drawable[] = [];
    for (const o of obs) {
      if (o.kind === 'tree' || o.kind === 'lamp' || o.kind === 'fire' || o.kind === 'fence' || o.kind === 'rock') {
        if (o.x < x0 - 100 || o.x > x1 + 100) continue;
      }
      list.push({ y: o.sortY, o });
    }
    for (const e of this.enemies) {
      if (e.x < x0 - 80 || e.x > x1 + 80 || e.y < y0 - 80 || e.y > y1 + 80) continue;
      list.push({ y: e.y, e });
    }
    if (!p.dead) list.push({ y: p.y, p: true });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) {
      if (d.o) {
        let fade = 1;
        const o = d.o;
        if (o.kind === 'wall' && !p.dead) {
          const hh = o.height * PROJ;
          if (o.sortY > p.y && p.x > o.x - 18 && p.x < o.x + o.w + 18 && p.y > o.y - hh - 14 && p.y < o.y + o.h) fade = 0.38;
        }
        w.drawObstacle(ctx, o, this.time, fade);
      } else if (d.e) {
        drawHuman(ctx, d.e.look, this.enemyPose(d.e));
      } else if (d.p) {
        drawHuman(ctx, p.look, this.playerPose());
      }
    }

    // airborne severed body parts tumbling through the air above characters!
    for (const pt of this.parts) {
      if (pt.z <= 2 || pt.x < x0 - 60 || pt.x > x1 + 60 || pt.y < y0 - 60 || pt.y > y1 + 60) continue;
      drawSeveredPart(ctx, pt, PROJ);
    }

    // Shadow Dash cyan afterimages!
    for (const ai of this.afterimages) {
      const a = clamp(ai.t / 0.32, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.45;
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.ang);
      ctx.fillStyle = '#38d4ff';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 18, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Luminous ice-cyan samurai crescent blade trail (matching the reference video!)
    if (this.trail.length > 1) {
      ctx.save();
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1];
        const b = this.trail[i];
        if (Math.hypot(a.x1 - b.x1, a.y1 - b.y1) > 140) continue;
        const al = clamp(b.t / 0.22, 0, 1);
        // vibrant cyan outer crescent
        ctx.fillStyle = `rgba(46,204,255,${(al * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x0, a.y0);
        ctx.lineTo(a.x1, a.y1);
        ctx.lineTo(b.x1, b.y1);
        ctx.lineTo(b.x0, b.y0);
        ctx.closePath();
        ctx.fill();
        // razor-bright white inner edge
        ctx.strokeStyle = `rgba(225,252,255,${(al * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, al * 4.5);
        ctx.beginPath();
        ctx.moveTo(a.x1, a.y1);
        ctx.lineTo(b.x1, b.y1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // fx
    for (const f of this.fx) {
      if (f.x < x0 - 20 || f.x > x1 + 20 || f.y < y0 - 20 || f.y > y1 + 20) continue;
      const a = clamp(f.life / f.max, 0, 1);
      if (f.kind === 'dust') {
        ctx.fillStyle = `rgba(140,122,96,${a * 0.28})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      } else if (f.kind === 'smoke') {
        ctx.fillStyle = `rgba(190,190,190,${a * 0.22})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      } else if (f.kind === 'casing') {
        ctx.save();
        ctx.translate(f.x, f.y - f.z * PROJ);
        ctx.rotate(f.rot);
        ctx.fillStyle = '#d9b44a';
        ctx.fillRect(-2, -1, 4, 2);
        ctx.restore();
      } else if (f.kind === 'debris') {
        ctx.save();
        ctx.translate(f.x, f.y - f.z * PROJ);
        ctx.rotate(f.rot);
        ctx.fillStyle = '#18181d';
        ctx.fillRect(-f.r, -f.r * 0.7, f.r * 2, f.r * 1.4);
        ctx.fillStyle = '#484a54';
        ctx.fillRect(-f.r * 0.6, -f.r * 0.5, f.r, f.r * 0.6);
        ctx.restore();
      } else if (f.kind === 'ring') {
        ctx.strokeStyle = `rgba(64,218,255,${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, a * 8);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.stroke();
      }
    }
    // bullets (tracers)
    ctx.lineCap = 'round';
    for (const b of this.bullets) {
      const l = Math.hypot(b.vx, b.vy);
      ctx.strokeStyle = 'rgba(255,230,160,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - (b.vx / l) * 38, b.y - (b.vy / l) * 38 - 14 * PROJ);
      ctx.lineTo(b.x, b.y - 14 * PROJ);
      ctx.stroke();
    }

    // sparks (additive)
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fx) {
      if (f.kind !== 'spark') continue;
      const a = clamp(f.life / f.max, 0, 1);
      ctx.strokeStyle = `rgba(255,${160 + a * 80},90,${a})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // tree canopies
    for (const o of obs) {
      if (o.kind !== 'tree') continue;
      if (o.x < x0 - 120 || o.x > x1 + 120 || o.y < y0 - 140 || o.y > y1 + 120) continue;
      const s = o.canopy * 2.5;
      const d = Math.hypot(p.x - o.x, p.y - (o.y - 28));
      const a = clamp((d - o.canopy * 0.35) / (o.canopy * 0.55), 0.32, 0.97);
      ctx.globalAlpha = a;
      ctx.drawImage(w.treeSprites[o.variant], o.x - s / 2, o.y - 30 - s / 2, s, s);
    }
    ctx.globalAlpha = 1;

    // airborne blood (small drops, mist) and the gooey liquid layer
    const gctx = this.gctx;
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.clearRect(0, 0, W, H);
    gctx.setTransform(sc, 0, 0, sc, tx, ty);
    const nGoo = this.blood.drawAir(ctx, this.settings.liquid ? gctx : null, x0, y0, x1, y1);
    const wantGoo = nGoo > 0;
    if (wantGoo !== this.gooVisible) {
      this.goo.style.visibility = wantGoo ? 'visible' : 'hidden';
      this.gooVisible = wantGoo;
    }

    this.renderLighting(sc, x0, y0);

    // screen-space colour grading via CSS filter (cheap, GPU)
    let f = '';
    if (this.slowT > 0) f = 'saturate(0.6) contrast(1.15) brightness(1.06)';
    else if (p.hp < 35 || p.dead) f = `saturate(${(0.45 + (p.dead ? 0 : p.hp / 35) * 0.55).toFixed(2)}) contrast(1.08)`;
    if (f !== this.filterStr) {
      this.canvas.style.filter = f;
      this.filterStr = f;
    }

    // HUD
    this.hctx.setTransform(1, 0, 0, 1, 0, 0);
    this.hctx.clearRect(0, 0, W, H);
    drawHud(this, this.hctx, W, H);
  }

  private drawPickup(ctx: CanvasRenderingContext2D, k: Pickup) {
    const bob = Math.sin(k.t * 3) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(k.x + 2, k.y + 4, 11, 6, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(k.x, k.y - 4 + bob);
    if (k.kind === 'med') {
      ctx.fillStyle = '#e9e9e4';
      ctx.beginPath();
      ctx.roundRect(-10, -8, 20, 16, 3);
      ctx.fill();
      ctx.fillStyle = '#c42323';
      ctx.fillRect(-2.5, -6, 5, 12);
      ctx.fillRect(-6, -2.5, 12, 5);
    } else if (k.kind === 'bandage') {
      ctx.fillStyle = '#d9d4c0';
      ctx.beginPath();
      ctx.roundRect(-9, -6, 18, 12, 6);
      ctx.fill();
      ctx.fillStyle = '#b8b29a';
      ctx.fillRect(-2, -6, 4, 12);
      ctx.fillStyle = '#c42323';
      ctx.fillRect(-1, -3, 2, 6);
    } else {
      ctx.fillStyle = '#4a5a35';
      ctx.beginPath();
      ctx.roundRect(-10, -7, 20, 14, 2);
      ctx.fill();
      ctx.fillStyle = '#d9b44a';
      for (let i = 0; i < 4; i++) ctx.fillRect(-7 + i * 4.5, -4, 2.6, 8);
    }
    ctx.restore();
    // glow ring
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + 0.1 * Math.sin(k.t * 4)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(k.x, k.y - 2, 15, 0, TAU);
    ctx.stroke();
  }

  private renderLighting(sc: number, x0: number, y0: number) {
    const ctx = this.ctx;
    const w = this.world;
    const p = this.player;
    const L = this.lctx;
    const lw = this.lightCv.width;
    const lh = this.lightCv.height;
    const dark = clamp(0.15 + 0.72 * this.settings.darkness, 0, 0.9);
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, lw, lh);
    L.fillStyle = `rgba(6,9,24,${dark})`;
    L.fillRect(0, 0, lw, lh);
    L.globalCompositeOperation = 'destination-out';
    const ls = sc * (lw / this.W);
    L.setTransform(ls, 0, 0, ls, -x0 * ls, -y0 * ls);
    const mask = this.lightMask;
    const vis = this.view;
    const lightAt = (x: number, y: number, r: number, a: number) => {
      L.globalAlpha = a;
      L.drawImage(mask, x - r, y - r, r * 2, r * 2);
    };
    for (const l of w.lights) {
      if (l.x < vis.x0 - l.r || l.x > vis.x1 + l.r || l.y < vis.y0 - l.r || l.y > vis.y1 + l.r) continue;
      const fl = l.kind === 'fire' ? 1 + Math.sin(this.time * 11 + l.x) * l.flick * 0.5 + (Math.random() - 0.5) * l.flick * 0.4 : 1;
      lightAt(l.x, l.y, l.r * fl, 0.95);
    }
    if (!p.dead) {
      lightAt(p.x, p.y, 210, 0.9);
      if (this.flashlight) {
        const a = p.ang;
        L.save();
        L.beginPath();
        L.moveTo(p.x, p.y);
        L.arc(p.x, p.y, 520, a - 0.36, a + 0.36);
        L.closePath();
        L.clip();
        lightAt(p.x + Math.cos(a) * 150, p.y + Math.sin(a) * 150, 400, 1);
        L.restore();
      }
    }
    if (this.muzzle > 0) lightAt(p.x + Math.cos(p.aim) * 40, p.y + Math.sin(p.aim) * 40, 360, 1);
    // blades of lightning-ish flash on heavy hits
    if (this.flashScreen > 0.25) lightAt(p.x, p.y, 520, 0.6);
    L.globalAlpha = 1;
    L.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lightCv, 0, 0, this.W, this.H);

    // warm additive glow
    ctx.globalCompositeOperation = 'lighter';
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    for (const l of w.lights) {
      if (l.x < vis.x0 - l.r || l.x > vis.x1 + l.r || l.y < vis.y0 - l.r || l.y > vis.y1 + l.r) continue;
      const fl = l.kind === 'fire' ? 1 + Math.sin(this.time * 11 + l.x) * 0.1 : 1;
      const r = l.r * 0.8 * fl;
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
      g.addColorStop(0, `rgba(${l.col},${l.kind === 'fire' ? 0.3 : 0.2})`);
      g.addColorStop(1, `rgba(${l.col},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(l.x - r, l.y - r, r * 2, r * 2);
    }
    if (this.muzzle > 0) {
      const mx = p.x + Math.cos(p.aim) * 42;
      const my = p.y + Math.sin(p.aim) * 42;
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, 120);
      g.addColorStop(0, 'rgba(255,220,150,0.75)');
      g.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(mx - 120, my - 120, 240, 240);
      // flash shape
      ctx.fillStyle = 'rgba(255,240,200,0.95)';
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(p.aim - 0.25) * 34, my + Math.sin(p.aim - 0.25) * 34);
      ctx.lineTo(mx + Math.cos(p.aim) * 56, my + Math.sin(p.aim) * 56);
      ctx.lineTo(mx + Math.cos(p.aim + 0.25) * 34, my + Math.sin(p.aim + 0.25) * 34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
