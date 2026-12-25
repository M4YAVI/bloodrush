import { COUNTRIES, COUNTRY_ORDER, MAP_H, MAP_W, PROJ, SECTOR_COLS, SECTOR_ROWS, SOVEREIGN_COUNTRIES, T, World, preloadWorldTextures, type Obstacle } from './world';
import { BloodSystem } from './blood';
import { Sfx } from './audio';
import { defaultPose, drawCorpse, drawHuman, drawSeveredPart, drawShadow, getKnightTopSprite, playerLook, type Pose } from './draw';
import { angDiff, clamp, easeInOut, lerp, lerpAngle, mkCanvas, pick, rand, TAU } from './util';
import type { BaseRole, BombKind, Bullet, BuySnapshot, CountryId, Enemy, EnemyBullet, EnemyCamp, EnemyFaction, EnemyType, ExplosionAnim, Floater, Fx, HazardZone, LimbKind, Pickup, PlanetId, Player, Sector, Settings, SeveredPart, SoundRing, Stats, Status, ThrownBomb, WeaponId } from './types';
import { BOMB_SPECS, WEAPONS } from './types';
import { bloodKindFor, makeEnemy, turnIntoZombie, updateCorpse, updateEnemy, updateWounds } from './enemy';
import { drawHud } from './hud';
import { createGlobeState, focusGlobeOnWorld, screenToWorldOnGlobe, updateGlobe, zoomGlobe, type GlobeState } from './globe';
import { FpsRenderer } from './fps';
import { ThreeRenderer, type ThreeCamStyle } from './three3d';
import {
  boneLabel,
  drawBoneShard,
  drawSkeletonFlash,
  limbToCutPlane,
  spawnBoneShards,
  type BoneShard,
  type CutPlane,
  type SkeletonFlash,
} from './anatomy';
import explosionSheetUrl from '../assets/sprites/explosion.png';
import portalSheetUrl from '../assets/sprites/portal_sheet.png';

export const ROLL_DUR = 0.5;
export const ROLL_COST = 22;
export const DAY_CYCLE_SECS = 180; // 3 real minutes per full 24h day-night cycle
const MAX_WORLD_POP = 1200;
const MAX_FORT_POP = 1400;
const MAX_FOREST_POP = 1300;
const ALERT_BUF: Enemy[] = [];

/**
 * Organized military/fortified factions hold & defend their bases (inside garrison, perimeter guards, and a few scouts).
 * Zombies, Titans, Demons, Witches/Wizards (magic), Wild animals/dinos, Cowboys, and Raiders roam freely across the world.
 */
export function isBaseHoldingFaction(faction: EnemyFaction): boolean {
  return (
    faction === 'axis' ||
    faction === 'ally' ||
    faction === 'modern' ||
    faction === 'ancient' ||
    faction === 'alien'
  );
}

export type DayPhase = 'morning' | 'day' | 'dusk' | 'night';

export interface DayInfo {
  hour: number;
  phase: DayPhase;
  label: string;
  darkMul: number;
  tintR: number;
  tintG: number;
  tintB: number;
  zombiesActive: boolean;
  animalsActive: boolean;
  humanAlienBirthMul: number;
  zombieWildBirthMul: number;
}

export function computeDayInfo(rawHour: number): DayInfo {
  const hour = ((rawHour % 24) + 24) % 24;
  if (hour >= 5 && hour < 10) {
    // Crisp bright golden morning! Even at 05:00 dawn is clearly visible, full daylight by 06:30.
    const t = clamp((hour - 5) / 1.8, 0, 1);
    return {
      hour,
      phase: 'morning',
      label: 'MORNING',
      darkMul: lerp(0.11, 0, t),
      tintR: Math.round(lerp(68, 255, t)),
      tintG: Math.round(lerp(56, 224, t)),
      tintB: Math.round(lerp(82, 168, t)),
      zombiesActive: false,
      animalsActive: false,
      humanAlienBirthMul: 2.6,
      zombieWildBirthMul: 0.15,
    };
  }
  if (hour >= 10 && hour < 17) {
    return {
      hour,
      phase: 'day',
      label: 'DAY',
      darkMul: 0,
      tintR: 255,
      tintG: 248,
      tintB: 224,
      zombiesActive: false,
      animalsActive: false,
      humanAlienBirthMul: 1.35,
      zombieWildBirthMul: 0,
    };
  }
  if (hour >= 17 && hour < 20) {
    const t = (hour - 17) / 3;
    return {
      hour,
      phase: 'dusk',
      label: 'DUSK',
      darkMul: lerp(0.02, 0.74, t * t),
      tintR: Math.round(lerp(180, 12, t)),
      tintG: Math.round(lerp(82, 16, t)),
      tintB: Math.round(lerp(42, 42, t)),
      zombiesActive: false,
      animalsActive: true,
      humanAlienBirthMul: 0.7,
      zombieWildBirthMul: 1.2,
    };
  }
  return {
    hour,
    phase: 'night',
    label: 'NIGHT',
    darkMul: 0.94,
    tintR: 8,
    tintG: 14,
    tintB: 34,
    zombiesActive: true,
    animalsActive: true,
    humanAlienBirthMul: 0.5,
    zombieWildBirthMul: 2.4,
  };
}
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

function isDistalStrike(src: 'slash' | 'heavy' | 'bullet' | 'shotgun' | 'sniper', rx: number, ry: number, r: number): boolean {
  if (src === 'sniper' || src === 'shotgun') return false; // high energy always shatters/severs proximally
  const d = Math.hypot(rx, ry);
  return d > r * 0.58; // edge hits shear elbow (radius+ulna) or shin (tibia+fibula)
}

export function territoryColor(owner: string): string {
  switch (owner) {
    case 'zombie':
      return '#ff4444';
    case 'modern':
      return '#4aff90';
    case 'ancient':
      return '#4cc8ff';
    case 'wild':
      return '#facc15';
    case 'alien':
      return '#c06aff';
    case 'axis':
      return '#ff3b3b';
    case 'ally':
      return '#34f5a8';
    case 'cowboy':
      return '#f59e0b';
    case 'magic':
      return '#a855f7';
    case 'demon':
      return '#ff2e4c';
    default:
      return '#9a9a9a';
  }
}

export class Game {
  ctx: CanvasRenderingContext2D;
  gctx: CanvasRenderingContext2D;
  hctx: CanvasRenderingContext2D;
  lightCv = mkCanvas(2, 2);
  lctx: CanvasRenderingContext2D;
  lightMask: HTMLCanvasElement;
  flashMask: HTMLCanvasElement;
  flashSpillMask: HTMLCanvasElement;
  private flashMotes: Array<{ u: number; v: number; sp: number; r: number; ph: number }> = [];
  private countryTick = 0;
  private skirmishFeedCD = 0;
  private lastPlayerCountry: CountryId = 'ally';
  private lastPlayerSectorId = -1;
  currentSector: Sector | null = null;
  countrySkirmishes = 0;
  sfx = new Sfx();
  world!: World;
  blood!: BloodSystem;
  settings: Settings = { blood: 1, liquid: true, shake: 1, volume: 0.7, darkness: 0.6 };
  status: Status = 'menu';
  player!: Player;
  enemies: Enemy[] = [];
  corpses: Enemy[] = [];
  parts: SeveredPart[] = [];
  boneShards: BoneShard[] = [];
  skelFlashes: SkeletonFlash[] = [];
  soundRings: SoundRing[] = [];
  explosions: ExplosionAnim[] = [];
  bullets: Bullet[] = [];
  enemyBullets: EnemyBullet[] = [];
  pickups: Pickup[] = [];
  fx: Fx[] = [];
  floaters: Floater[] = [];
  trail: { x0: number; y0: number; x1: number; y1: number; t: number }[] = [];
  explosionImg: HTMLImageElement | null = null;
  portalImg: HTMLImageElement | null = null;
  lastBladeBlood: 'red' | 'yellow' | 'purple' | 'green' = 'red';
  playerNoise = 0;
  playerNoiseR = 0;
  soldierKills = 0;
  mapOpen = false;
  globe: GlobeState = createGlobeState();
  private globeDownX = 0;
  private globeDownY = 0;
  private globeDragged = false;
  private respawnRandom = false;
  private spawnedCampIds = new Set<number>();
  private campStreamT = 0;
  private nextCampSquadId = 9000;
  phoneOpen = false;
  radarOpen = false;
  buyOpen = false;
  money = 1000;
  bombs: Record<BombKind, number> = { he: 1, flash: 1, smoke: 1, molotov: 0, c4: 0 };
  selectedBomb: BombKind = 'he';
  bombEquipped = false;
  bombThrowT = 0;
  bombThrowKind: BombKind = 'he';
  thrownBombs: ThrownBomb[] = [];
  zones: HazardZone[] = [];
  private nextBombId = 1;
  private alarmObs: Obstacle[] = [];
  private noiseBuf: Enemy[] = [];
  private drawList: Drawable[] = [];
  enemyById = new Map<number, Enemy>();
  factionCounts = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, raider: 0, axis: 0, ally: 0, cowboy: 0, magic: 0, demon: 0, titan: 0 };
  factionReserves = { zombie: 10000, modern: 10000, ancient: 10000, wild: 10000, alien: 10000, raider: 10000, axis: 10000, ally: 10000, cowboy: 10000, magic: 10000, demon: 10000, titan: 1000 };
  territoryCounts = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, axis: 0, cowboy: 0, magic: 0, demon: 0, neutral: 0 };
  private cachedCampCountsWorld: World | null = null;
  private cachedCampCounts = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, axis: 0, cowboy: 0, magic: 0, demon: 0 };
  alliesFollowing = 0;
  totalInfected = 0;
  turnedCount = 0;
  births = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, axis: 0, cowboy: 0, magic: 0, demon: 0, titan: 0 };
  liveFeed: Array<{ msg: string; col: string; t: number }> = [];
  dayHour = 6;
  dayInfo: DayInfo = computeDayInfo(6);
  private lastDayPhase: DayPhase = 'morning';
  private terrTick = 0;
  private entGrid = new Map<number, Enemy[]>();
  private entBucketPool: Enemy[][] = [];
  private entBulletBuf: Enemy[] = [];
  private readonly ENT_CELL = 160;
  private lastSurvivorAlerted = false;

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
  jetpackOn = false;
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
  threeMode = false;
  threeCamStyle: ThreeCamStyle = 'tps';
  planet: PlanetId = 'earth';
  fpsPitch = 0;
  fpsRoll = 0;
  fpsPointerLocked = false;
  private fpsLastMouseX: number | null = null;
  private fpsLastMouseY: number | null = null;
  private fpsRenderer = new FpsRenderer();
  private threeRenderer: ThreeRenderer | null = null;

  get isLookAim(): boolean {
    return this.fpsMode || (this.threeMode && this.threeCamStyle === 'tps');
  }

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
    private glCanvas?: HTMLCanvasElement,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.gctx = goo.getContext('2d')!;
    this.hctx = hud.getContext('2d')!;
    this.lctx = this.lightCv.getContext('2d')!;
    this.onStatus = onStatus;
    if (this.glCanvas) this.glCanvas.style.display = 'none';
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

    // Pre-baked flashlight volumetric beam mask (zero per-frame gradient allocations!)
    const fm = mkCanvas(512, 256);
    const fmc = fm.getContext('2d')!;
    const fg = fmc.createRadialGradient(0, 128, 6, 0, 128, 512);
    fg.addColorStop(0, 'rgba(255,250,224,1)');
    fg.addColorStop(0.22, 'rgba(255,244,200,0.82)');
    fg.addColorStop(0.55, 'rgba(218,236,255,0.36)');
    fg.addColorStop(0.84, 'rgba(180,218,255,0.10)');
    fg.addColorStop(1, 'rgba(180,218,255,0)');
    fmc.fillStyle = fg;
    fmc.beginPath();
    fmc.moveTo(0, 128);
    fmc.arc(0, 128, 512, -0.44, 0.44);
    fmc.closePath();
    fmc.fill();
    this.flashMask = fm;

    // Pre-baked soft wide outer spill cone
    const fs = mkCanvas(384, 256);
    const fsc = fs.getContext('2d')!;
    const fsg = fsc.createRadialGradient(0, 128, 8, 0, 128, 384);
    fsg.addColorStop(0, 'rgba(255,245,205,0.45)');
    fsg.addColorStop(0.5, 'rgba(220,235,255,0.14)');
    fsg.addColorStop(1, 'rgba(220,235,255,0)');
    fsc.fillStyle = fsg;
    fsc.beginPath();
    fsc.moveTo(0, 128);
    fsc.arc(0, 128, 384, -0.68, 0.68);
    fsc.closePath();
    fsc.fill();
    this.flashSpillMask = fs;

    // Ambient floating dust motes inside the flashlight beam
    for (let i = 0; i < 24; i++) {
      this.flashMotes.push({
        u: rand(0.1, 0.94),
        v: rand(-0.72, 0.72),
        sp: rand(0.15, 0.45),
        r: rand(1.1, 2.5),
        ph: rand(0, TAU),
      });
    }
    const exImg = new Image();
    exImg.onload = () => {
      this.explosionImg = exImg;
    };
    exImg.src = explosionSheetUrl;
    const ptImg = new Image();
    ptImg.onload = () => {
      this.portalImg = ptImg;
    };
    ptImg.src = portalSheetUrl;
    void preloadWorldTextures();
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
    this.threeRenderer?.dispose();
    this.threeRenderer = null;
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

  switchPlanet(next?: PlanetId) {
    const target: PlanetId = next ?? (this.planet === 'earth' ? 'battleworld' : 'earth');
    this.planet = target;
    const wasMap = this.mapOpen;
    this.threeRenderer?.reset();
    this.start(this.settings, target);
    if (wasMap) {
      this.mapOpen = true;
      this.canvas.style.cursor = 'crosshair';
      this.globe.zoom = 1.0;
      focusGlobeOnWorld(this.globe, this.player.x, this.player.y, true);
    }
    this.floater(
      target === 'earth' ? 'TERRA NOVA · NEW EARTH' : 'BATTLEWORLD PLANET',
      target === 'earth' ? 'REAL CONTINENTS · WARS 3D + OUR BLOOD' : 'CONTINENTAL WARFRONT · P TO SWITCH',
      target === 'earth' ? '#38bdf8' : '#f59e0b',
    );
  }

  start(s: Settings, planet?: PlanetId) {
    this.sfx.init();
    this.settings = { ...s };
    this.sfx.setVolume(s.volume);
    if (planet) this.planet = planet;
    this.threeRenderer?.reset();
    this.world = new World(this.planet);
    this.blood = new BloodSystem(this.world);
    this.blood.amount = s.blood;
    this.blood.liquid = s.liquid;
    this.enemies = [];
    this.corpses = [];
    this.parts = [];
    this.boneShards = [];
    this.skelFlashes = [];
    this.soundRings = [];
    this.explosions = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.pickups = [];
    this.fx = [];
    this.floaters = [];
    this.trail = [];
    this.playerNoise = 0;
    this.playerNoiseR = 0;
    this.soldierKills = 0;
    this.mapOpen = false;
    this.canvas.style.cursor = '';
    this.globe.dragging = false;
    this.globe.zoom = 1.0;
    this.globeDragged = false;
    this.spawnedCampIds.clear();
    this.campStreamT = 0;
    this.nextCampSquadId = 9000;
    this.phoneOpen = false;
    this.radarOpen = false;
    this.buyOpen = false;
    if (!this.respawnRandom) {
      this.money = 1000;
      this.factionReserves = { zombie: 10000, modern: 10000, ancient: 10000, wild: 10000, alien: 10000, raider: 10000, axis: 10000, ally: 10000, cowboy: 10000, magic: 10000, demon: 10000, titan: 1000 };
    }
    this.bombs = { he: 1, flash: 1, smoke: 1, molotov: 0, c4: 0 };
    this.selectedBomb = 'he';
    this.bombEquipped = false;
    this.bombThrowT = 0;
    this.thrownBombs = [];
    this.zones = [];
    this.alliesFollowing = 0;
    this.totalInfected = 0;
    this.turnedCount = 0;
    this.births = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, axis: 0, cowboy: 0, magic: 0, demon: 0, titan: 0 };
    this.liveFeed = [];
    this.dayHour = 7;
    this.dayInfo = computeDayInfo(7);
    this.lastDayPhase = 'morning';
    this.lastSurvivorAlerted = false;
    this.countryTick = 0;
    this.skirmishFeedCD = 0;
    this.currentSector = this.world.sectorAt(this.world.spawn.x, this.world.spawn.y);
    this.lastPlayerCountry = this.currentSector?.owner ?? 'ally';
    this.lastPlayerSectorId = this.currentSector?.id ?? -1;
    this.countrySkirmishes = 0;
    this.entGrid.clear();
    this.enemyById.clear();
    this.alarmObs = this.world.obstacles.filter((o) => Boolean(o.alarmArmed));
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
    this.currentSector = this.world.sectorAt(this.player.x, this.player.y);
    this.lastPlayerCountry = this.currentSector?.owner ?? 'ally';
    this.lastPlayerSectorId = this.currentSector?.id ?? -1;
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
    this.cam.zoom = this.cam.zoomT = 1;
    this.populate();
    this.seedGore();
    this.spawnTitans();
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

  private lockTarget(): HTMLCanvasElement {
    return this.threeMode && this.glCanvas ? this.glCanvas : this.canvas;
  }

  private requestPointerLock() {
    try {
      const target = this.lockTarget();
      const fn = target.requestPointerLock;
      if (typeof fn === 'function') {
        const res = fn.call(target) as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      /* pointer lock unavailable in this browser/context */
    }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement === this.canvas || (this.glCanvas && document.pointerLockElement === this.glCanvas)) {
        const res = document.exitPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }

  private onPointerLock = () => {
    this.fpsPointerLocked =
      document.pointerLockElement === this.canvas || Boolean(this.glCanvas && document.pointerLockElement === this.glCanvas);
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;
  };

  private ensureThreeRenderer(): ThreeRenderer | null {
    if (!this.glCanvas) return null;
    if (!this.threeRenderer) {
      this.threeRenderer = new ThreeRenderer(this.glCanvas);
      this.threeRenderer.camStyle = this.threeCamStyle;
      this.threeRenderer.resize(this.W, this.H);
    }
    return this.threeRenderer;
  }

  toggleThreeCamStyle() {
    if (!this.threeMode) return;
    this.threeCamStyle = this.threeCamStyle === 'tps' ? 'iso' : 'tps';
    if (this.threeRenderer) this.threeRenderer.camStyle = this.threeCamStyle;
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;
    if (this.threeCamStyle === 'tps') {
      if (this.status === 'playing') this.requestPointerLock();
      this.floater('3D VICE CITY CAM', '3RD-PERSON · PRESS G FOR ANGLED 3D', '#ffd37a');
    } else {
      this.exitPointerLock();
      this.floater('3D TACTICAL CAM', 'ANGLED TOP-DOWN · PRESS G FOR TPS', '#7dd3fc');
    }
  }

  toggleFpsMode() {
    if (!this.player || !this.world) return;
    this.fpsPitch = 0;
    this.fpsRoll = 0;
    this.fpsLastMouseX = null;
    this.fpsLastMouseY = null;

    // Cycle: Top-Down 2D -> 3D (Three.js) -> FPS 2.5D -> Top-Down 2D
    if (!this.threeMode && !this.fpsMode && this.glCanvas) {
      this.threeMode = true;
      this.fpsMode = false;
      this.player.ang = this.player.aim;
      this.player.headAng = this.player.aim;
      this.gctx.setTransform(1, 0, 0, 1, 0, 0);
      this.gctx.clearRect(0, 0, this.W, this.H);
      this.goo.style.visibility = 'hidden';
      this.gooVisible = false;
      this.glCanvas.style.display = 'block';
      this.filterStr = '';
      this.canvas.style.filter = '';
      const tr = this.ensureThreeRenderer();
      if (tr) {
        tr.camStyle = this.threeCamStyle;
        tr.pitch = -0.22;
      }
      if (this.threeCamStyle === 'tps' && this.status === 'playing') this.requestPointerLock();
      this.floater('3D WEBGL MODE', 'G: TPS/ISO · H: HERO · ALT: FPS', '#38bdf8');
      return;
    }

    if (this.threeMode) {
      this.threeMode = false;
      this.fpsMode = true;
      if (this.glCanvas) {
        this.glCanvas.style.display = 'none';
        this.glCanvas.style.filter = '';
      }
      this.filterStr = '';
      this.player.ang = this.player.aim;
      this.player.headAng = this.player.aim;
      this.gctx.setTransform(1, 0, 0, 1, 0, 0);
      this.gctx.clearRect(0, 0, this.W, this.H);
      this.goo.style.visibility = 'hidden';
      this.gooVisible = false;
      if (this.status === 'playing') this.requestPointerLock();
      this.floater('FPS VIEW', 'PRESS ALT FOR TOP-DOWN', '#ffd37a');
      return;
    }

    this.fpsMode = false;
    this.threeMode = false;
    if (this.glCanvas) this.glCanvas.style.display = 'none';
    this.exitPointerLock();
    this.mouse.x = this.W * 0.5 + Math.cos(this.player.ang) * 140;
    this.mouse.y = this.H * 0.5 + Math.sin(this.player.ang) * 140;
    this.floater('TOP-DOWN VIEW', 'PRESS ALT FOR 3D MODE', '#9fe7ff');
  }

  private makePlayer(): Player {
    const w = this.world;
    const spawnPt = this.respawnRandom
      ? this.findSafeSpotNear(rand(1200, MAP_W - 1200), rand(1200, MAP_H - 1200))
      : { x: w.spawn.x, y: w.spawn.y };
    return {
      x: spawnPt.x,
      y: spawnPt.y,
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
      mag: WEAPONS.map((sp) => sp.mag),
      res: WEAPONS.map((sp) => sp.startRes),
      owned: [true, true, true, true, true, false, false, false, false, false],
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
    const spawn = { x: w.spawn.x, y: w.spawn.y, d: 780 };
    const rollType = (): EnemyType => {
      const r = Math.random();
      if (r < 0.45) return 'walker';
      if (r < 0.62) return 'runner';
      if (r < 0.72) return 'brute';
      if (r < 0.84) return 'raider';
      if (r < 0.95) return 'gunman';
      return 'enforcer';
    };
    const add = (type: EnemyType, x: number, y: number, aggro = false, squadId = 0) => {
      const e = makeEnemy(type, x, y, aggro, squadId);
      this.enemies.push(e);
      return e;
    };
    const addBaseUnit = (
      type: EnemyType,
      homeX: number,
      homeY: number,
      homeR: number,
      role: BaseRole,
      x: number,
      y: number,
      squadId: number,
    ) => {
      const spot = w.isFree(x, y, 22) ? { x, y } : this.findSafeSpotNear(x, y);
      const e = add(type, spot.x, spot.y, false, squadId);
      return this.assignBasePost(e, homeX, homeY, homeR, role, spot.x, spot.y);
    };

    // Military Checkpoint Compounds (inside courtyard garrison + outer gate perimeter guards + recon scouts!)
    let squad = 1;
    for (const cp of w.checkpoints) {
      const sq = squad++;
      const cpR = 265;
      // Inside checkpoint compound
      addBaseUnit('enforcer', cp.x, cp.y, cpR, 'inside', cp.x - 65, cp.y - 24, sq);
      addBaseUnit('enforcer', cp.x, cp.y, cpR, 'inside', cp.x + 65, cp.y + 18, sq);
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'inside', cp.x - 135, cp.y + 24, sq);
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'inside', cp.x + 125, cp.y - 30, sq);
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'inside', cp.x, cp.y + 42, sq);
      // Perimeter guards stationed outside all 4 gates & roadblocks
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'guard', cp.x - 325, cp.y - 12, sq);
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'guard', cp.x + 318, cp.y + 12, sq);
      addBaseUnit('enforcer', cp.x, cp.y, cpR, 'guard', cp.x - 10, cp.y - 190, sq);
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'guard', cp.x + 18, cp.y + 185, sq);
      // 1-2 roving scouts patrolling approaches outside the checkpoint
      addBaseUnit('gunman', cp.x, cp.y, cpR, 'scout', cp.x + 380, cp.y - 140, sq);
      if (Math.random() < 0.7) {
        addBaseUnit('gunman', cp.x, cp.y, cpR, 'scout', cp.x - 380, cp.y + 150, sq);
      }
      // Spawn a zombie horde outside the checkpoint perimeter so the world is ALIVE with gunfire!
      const hCount = cp.x === 1920 && cp.y === 3960 ? 7 : 5 + Math.floor(Math.random() * 4);
      for (let i = 0; i < hCount; i++) {
        const a = Math.random() * TAU;
        const d = rand(370, 520);
        const zx = cp.x + Math.cos(a) * d;
        const zy = cp.y + Math.sin(a) * d;
        if (w.isFree(zx, zy, 22)) {
          add(i === 0 && Math.random() < 0.3 ? 'brute' : Math.random() < 0.35 ? 'runner' : 'walker', zx, zy, true);
        }
      }
    }

    // Immediate LARGE allied soldier escort near player spawn road!
    for (let i = 0; i < 6; i++) {
      add('gunman', w.spawn.x + 140 + (i % 3) * 55, w.spawn.y - 110 - Math.floor(i / 3) * 45, false, 99);
    }
    add('enforcer', w.spawn.x + 260, w.spawn.y - 130, false, 99);
    add('enforcer', w.spawn.x + 120, w.spawn.y - 150, false, 99);
    for (let i = 0; i < 4; i++) {
      add('footman', w.spawn.x + 165 + i * 40, w.spawn.y - 190, false, 100);
      add('shield', w.spawn.x + 185 + i * 40, w.spawn.y - 225, false, 100);
    }
    add('archer', w.spawn.x + 135, w.spawn.y - 250, false, 100);
    add('archer', w.spawn.x + 215, w.spawn.y - 250, false, 100);
    add('xbow', w.spawn.x + 295, w.spawn.y - 250, false, 100);
    for (let i = 0; i < 6; i++) {
      const zx = w.spawn.x + 340 + rand(-40, 140);
      const zy = w.spawn.y - 360 + rand(-60, 60);
      if (w.isFree(zx, zy, 22)) add(i === 0 ? 'runner' : 'walker', zx, zy, true);
    }

    // ANCIENT STONE FORTRESS GARRISONS (Inside keep knights/archers + outside gate guards + roving outrider scouts!)
    for (const fort of w.fortresses) {
      const sq = squad++;
      const fR = 450;
      // Inside keep courtyard
      addBaseUnit('knight', fort.x, fort.y, fR, 'inside', fort.x, fort.y - 30, sq);
      addBaseUnit('knight', fort.x, fort.y, fR, 'inside', fort.x - 55, fort.y + 45, sq);
      addBaseUnit('knight', fort.x, fort.y, fR, 'inside', fort.x + 60, fort.y + 40, sq);
      addBaseUnit('shield', fort.x, fort.y, fR, 'inside', fort.x - 110, fort.y - 80, sq);
      addBaseUnit('shield', fort.x, fort.y, fR, 'inside', fort.x + 110, fort.y - 80, sq);
      addBaseUnit('archer', fort.x, fort.y, fR, 'inside', fort.x - 160, fort.y, sq);
      addBaseUnit('archer', fort.x, fort.y, fR, 'inside', fort.x + 160, fort.y, sq);
      addBaseUnit('xbow', fort.x, fort.y, fR, 'inside', fort.x - 45, fort.y - 140, sq);
      addBaseUnit('xbow', fort.x, fort.y, fR, 'inside', fort.x + 45, fort.y - 140, sq);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        addBaseUnit('footman', fort.x, fort.y, fR, 'inside', fort.x + Math.cos(a) * 155, fort.y + Math.sin(a) * 155, sq);
      }
      // Outside gate guards holding the 4 approaches
      addBaseUnit('shield', fort.x, fort.y, fR, 'guard', fort.x - 36, fort.y - 475, sq);
      addBaseUnit('footman', fort.x, fort.y, fR, 'guard', fort.x + 36, fort.y - 475, sq);
      addBaseUnit('shield', fort.x, fort.y, fR, 'guard', fort.x - 36, fort.y + 475, sq);
      addBaseUnit('footman', fort.x, fort.y, fR, 'guard', fort.x + 36, fort.y + 475, sq);
      addBaseUnit('footman', fort.x, fort.y, fR, 'guard', fort.x - 635, fort.y - 25, sq);
      addBaseUnit('archer', fort.x, fort.y, fR, 'guard', fort.x + 635, fort.y + 25, sq);
      // 2-3 scouts patrolling the outer approaches
      addBaseUnit('footman', fort.x, fort.y, fR, 'scout', fort.x + 710, fort.y - 220, sq);
      addBaseUnit('archer', fort.x, fort.y, fR, 'scout', fort.x - 710, fort.y + 220, sq);
      addBaseUnit('knight', fort.x, fort.y, fR, 'scout', fort.x + 240, fort.y + 560, sq);
      // Incoming zombie siege outside the stone gates!
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + rand(-0.2, 0.2);
        const d = rand(560, 780);
        const zx = fort.x + Math.cos(a) * d;
        const zy = fort.y + Math.sin(a) * d;
        if (w.isFree(zx, zy, 22)) {
          add(i % 5 === 0 ? 'brute' : i % 3 === 0 ? 'runner' : 'walker', zx, zy, true);
        }
      }
    }

    // ALIEN UFO OUTPOST GARRISONS (Inside perimeter brutes/troopers + outer gate sentries + alien scouts!)
    for (const site of w.alienSites) {
      const sq = squad++;
      const aR = 310;
      // Inside alien compound around UFO
      addBaseUnit('alienbrute', site.x, site.y, aR, 'inside', site.x - 95, site.y + 45, sq);
      addBaseUnit('alienbrute', site.x, site.y, aR, 'inside', site.x + 95, site.y - 40, sq);
      addBaseUnit('alien', site.x, site.y, aR, 'inside', site.x - 140, site.y - 95, sq);
      addBaseUnit('alien', site.x, site.y, aR, 'inside', site.x + 145, site.y + 95, sq);
      // Outer perimeter guards watching all 4 lanes
      addBaseUnit('alien', site.x, site.y, aR, 'guard', site.x - 365, site.y, sq);
      addBaseUnit('alien', site.x, site.y, aR, 'guard', site.x + 365, site.y, sq);
      addBaseUnit('alien', site.x, site.y, aR, 'guard', site.x, site.y - 265, sq);
      addBaseUnit('alien', site.x, site.y, aR, 'guard', site.x, site.y + 265, sq);
      // 2 alien scouts roaming outside the outpost
      addBaseUnit('alien', site.x, site.y, aR, 'scout', site.x + 430, site.y - 180, sq);
      addBaseUnit('alien', site.x, site.y, aR, 'scout', site.x - 430, site.y + 180, sq);
      // Lurking zombies swarming around the UFO crater!
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * TAU;
        const d = rand(430, 600);
        const zx = site.x + Math.cos(a) * d;
        const zy = site.y + Math.sin(a) * d;
        if (w.isFree(zx, zy, 22)) add(i === 0 ? 'brute' : 'walker', zx, zy, true);
      }
    }

    // 3 WILD DINO & ANIMAL RESERVES (Wolves, Bears, Velociraptors & COLOSSAL T-REX BOSS!)
    for (const dz of w.dinoZones) {
      add('trex', dz.x, dz.y, false, squad++);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        add('raptor', dz.x + Math.cos(a) * 150, dz.y + Math.sin(a) * 150, false);
      }
      add('bear', dz.x - 160, dz.y + 110, false);
      add('bear', dz.x + 160, dz.y - 110, false);
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * TAU;
        add('wolf', dz.x + Math.cos(a) * rand(120, 260), dz.y + Math.sin(a) * rand(120, 260), false);
      }
    }

    // Early taste of Battleworld RIGHT near spawn camp: Wolves + Alien scout + Zombies vs Modern & Ancient!
    add('wolf', w.spawn.x + 420, w.spawn.y - 240, true);
    add('raptor', w.spawn.x + 510, w.spawn.y - 290, true);
    add('alien', w.spawn.x + 440, w.spawn.y - 420, true);

    // Zombie horde clusters & roaming faction patrols across the gigantic 35840x12800 Battleworld!
    for (let c = 0; c < 26; c++) {
      const base = w.randomFree(24, spawn);
      if (!base) continue;
      const roll = Math.random();
      if (roll < 0.16) {
        // Allied modern soldier patrol
        const sq = squad++;
        const n = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
          const x = base.x + rand(-65, 65);
          const y = base.y + rand(-65, 65);
          if (w.isFree(x, y, 22)) add(i === 0 && Math.random() < 0.45 ? 'enforcer' : 'gunman', x, y, false, sq);
        }
      } else if (roll < 0.34) {
        // Allied ancient medieval patrol (knight, shield, footman, archer, xbow!)
        const sq = squad++;
        const n = 3 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
          const x = base.x + rand(-75, 75);
          const y = base.y + rand(-75, 75);
          if (w.isFree(x, y, 22)) {
            const k = pick<EnemyType>(['footman', 'knight', 'shield', 'archer', 'xbow']);
            add(k, x, y, false, sq);
          }
        }
      } else if (roll < 0.48) {
        // Hostile raider gang
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const x = base.x + rand(-70, 70);
          const y = base.y + rand(-70, 70);
          if (w.isFree(x, y, 22)) add('raider', x, y);
        }
      } else {
        // Massive zombie horde pack
        const n = 4 + Math.floor(Math.random() * 5);
        for (let i = 0; i < n; i++) {
          const x = base.x + rand(-95, 95);
          const y = base.y + rand(-95, 95);
          if (w.isFree(x, y, 22)) add(Math.random() < 0.68 ? 'walker' : Math.random() < 0.85 ? 'runner' : 'brute', x, y);
        }
      }
    }
    // loners
    for (let i = 0; i < 16; i++) {
      const pnt = w.randomFree(24, spawn);
      if (pnt) add(rollType(), pnt.x, pnt.y);
    }
    // indoor infected & raiders
    for (const b of w.buildings) {
      if (Math.hypot(b.x - w.spawn.x, b.y - w.spawn.y) < 820) continue;
      if (Math.random() < 0.72) {
        for (let t = 0; t < 12; t++) {
          const x = rand(b.x + 50, b.x + b.w - 50);
          const y = rand(b.y + 50, b.y + b.h - 50);
          if (w.isFree(x, y, 22)) {
            const r = Math.random();
            add(r < 0.56 ? 'walker' : r < 0.78 ? 'runner' : 'raider', x, y);
            break;
          }
        }
      }
    }
    // extraction pad defenders (allied soldiers vs incoming zombie siege!)
    const e = w.extract;
    const exSq = squad++;
    add('enforcer', e.x - 50, e.y + 40, false, exSq);
    add('gunman', e.x + 70, e.y + 20, false, exSq);
    add('gunman', e.x - 10, e.y - 70, false, exSq);
    add('brute', e.x - 210, e.y + 180, true);
    add('walker', e.x + 220, e.y + 190, true);
    add('runner', e.x - 180, e.y + 240, true);

    // --- GREEN RECRUITMENT SPOTS: No free allies at start! Pay $500 at a beacon to hire a random guild. ---

    // --- LAZY STREAMING FOR 1,200+ CAMPS: spawn nearby garrisons now; stream the rest on approach or teleport! ---
    this.nextCampSquadId = squad + 100;
    this.streamCampsAround(this.player.x, this.player.y, 2900, true);

    // Seed initial standing armies at every Sovereign Nation Capital & Frontier Fort!
    for (const fort of w.allForts) {
      const garrison = fort.isCapital ? 8 : 5;
      const fortR = fort.isCapital ? 340 : 250;
      for (let i = 0; i < garrison; i++) {
        const a = (i / garrison) * TAU;
        const ut = this.unitTypeForNation(fort.owner, fort.tier);
        const role: BaseRole = i < Math.ceil(garrison * 0.45) ? 'inside' : i < Math.ceil(garrison * 0.82) ? 'guard' : 'scout';
        const dist = role === 'inside' ? rand(55, fortR * 0.65) : role === 'guard' ? rand(fortR * 0.98, fortR * 1.25) : rand(fortR * 1.35, fortR * 1.75);
        const sx = clamp(fort.x + Math.cos(a) * dist, 140, MAP_W - 140);
        const sy = clamp(fort.y + Math.sin(a) * dist, 140, MAP_H - 140);
        if (!w.isFree(sx, sy, 22)) continue;
        const unit = makeEnemy(ut, sx, sy, false, fort.id);
        if (isBaseHoldingFaction(unit.faction)) {
          this.assignBasePost(unit, fort.x, fort.y, fortR, role, sx, sy);
        } else {
          unit.tx = sx + rand(-500, 500);
          unit.ty = sy + rand(-500, 500);
        }
        this.enemies.push(unit);
      }
    }

    // Seed initial Total Infected counter from spawned zombies!
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].faction === 'zombie') this.totalInfected++;
    }
    this.pushFeed('BATTLEWORLD LIVE · 5 EMPIRES CLASH', '#ffd37a');
  }

  pushFeed(msg: string, col: string) {
    this.liveFeed.unshift({ msg, col, t: this.playTime });
    if (this.liveFeed.length > 6) this.liveFeed.length = 6;
  }

  private spawnTitans() {
    const w = this.world;
    const placed: Array<{ x: number; y: number }> = [];
    const farEnough = (x: number, y: number, minD: number) => {
      for (let i = 0; i < placed.length; i++) {
        if (Math.hypot(x - placed[i].x, y - placed[i].y) < minD) return false;
      }
      return true;
    };

    // 1. Guaranteed Colossal Titan boss + 1 escort north of spawn for quick testing
    const cx = clamp(w.spawn.x + rand(-900, 900), 220, MAP_W - 220);
    const cy = clamp(w.spawn.y + rand(-1100, -700), 220, MAP_H - 220);
    const bossPos = w.isFree(cx, cy, 48) ? { x: cx, y: cy } : w.randomFree(48, { x: w.spawn.x, y: w.spawn.y, d: 800 });
    if (bossPos) {
      this.enemies.push(makeEnemy('titan_colossus', bossPos.x, bossPos.y, false, 991));
      placed.push(bossPos);
      const tx = clamp(bossPos.x + rand(180, 260), 180, MAP_W - 180);
      const ty = clamp(bossPos.y + rand(-120, 120), 180, MAP_H - 180);
      if (w.isFree(tx, ty, 34)) this.enemies.push(makeEnemy('titan_abnormal', tx, ty, false, 991));
    }

    // 2. Up to 3 rare distant Colossal Titan bosses hidden in dense forests (far apart!)
    let extraColossi = 0;
    const forestSectors = w.sectors.filter((s) => s.isForest && s.forestDensity > 0.58);
    for (let i = forestSectors.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = forestSectors[i];
      forestSectors[i] = forestSectors[j];
      forestSectors[j] = tmp;
    }
    for (let i = 0; i < forestSectors.length && extraColossi < 3; i++) {
      const sec = forestSectors[i];
      const fx = clamp(sec.x + sec.w * 0.5 + rand(-300, 300), 400, MAP_W - 400);
      const fy = clamp(sec.y + sec.h * 0.5 + rand(-300, 300), 400, MAP_H - 400);
      if (Math.hypot(fx - w.spawn.x, fy - w.spawn.y) < 4200) continue;
      if (!farEnough(fx, fy, 18000)) continue;
      if (!w.isFree(fx, fy, 46)) continue;
      this.enemies.push(makeEnemy('titan_colossus', fx, fy, false, 992 + i));
      placed.push({ x: fx, y: fy });
      extraColossi++;
    }

    // 3. 12 spaced-out Pure/Abnormal Titans roaming forests & open lands across the entire globe
    let roamCount = 0;
    for (let attempt = 0; attempt < 240 && roamCount < 12; attempt++) {
      const pt = w.randomFree(38, { x: w.spawn.x, y: w.spawn.y, d: 1800 });
      if (!pt) continue;
      if (!farEnough(pt.x, pt.y, 7500)) continue;
      const t = makeEnemy(Math.random() < 0.42 ? 'titan_abnormal' : 'titan_pure', pt.x, pt.y, false, 1100 + roamCount);
      t.tx = clamp(pt.x + rand(-900, 900), 260, MAP_W - 260);
      t.ty = clamp(pt.y + rand(-900, 900), 260, MAP_H - 260);
      this.enemies.push(t);
      placed.push(pt);
      roamCount++;
    }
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
      this.blood.addPool(e.x, e.y, size, true, 'green');
      // drag trail
      const a = rand(0, TAU);
      for (let k = 1; k < 5; k++) this.blood.addPool(e.x + Math.cos(a) * k * 24, e.y + Math.sin(a) * k * 24, 0.35, true, 'green');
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
    this.threeRenderer?.resize(this.W, this.H);
    this.lightCv.width = Math.ceil(this.W / 2);
    this.lightCv.height = Math.ceil(this.H / 2);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.buyOpen) return;
    if (e.code === 'Escape') {
      if (this.mapOpen) {
        this.mapOpen = false;
        this.globe.dragging = false;
        return;
      }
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
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'CapsLock'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    const p = this.player;
    switch (e.code) {
      case 'Space':
        p.dodgeBuf = 0.2;
        break;
      case 'KeyR':
        if (this.mapOpen) {
          focusGlobeOnWorld(this.globe, this.player.x, this.player.y, false);
        } else {
          this.startReload();
        }
        break;
      case 'KeyQ':
        if (this.bombEquipped) this.setWeapon(p.weapon);
        else this.setWeapon(p.weapon === 0 ? p.lastGun : 0);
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
      case 'Digit6':
        this.setWeapon(5);
        break;
      case 'Digit7':
        this.setWeapon(6);
        break;
      case 'Digit8':
        this.setWeapon(7);
        break;
      case 'Digit9':
        this.setWeapon(8);
        break;
      case 'Digit0':
        this.setWeapon(9);
        break;
      case 'KeyZ':
        this.throwBomb('he');
        break;
      case 'KeyX':
        this.throwBomb('flash');
        break;
      case 'KeyC':
        this.throwBomb('smoke');
        break;
      case 'KeyV':
        this.swapBomb();
        break;
      case 'KeyT':
        this.jetpackOn = !this.jetpackOn;
        this.sfx.reload(0);
        this.pushFeed(
          this.jetpackOn ? 'JETPACK: ON (PRESS T TO DESCEND)' : 'JETPACK: OFF (DESCENDING)',
          this.jetpackOn ? '#38bdf8' : '#94a3b8'
        );
        break;
      case 'KeyF':
        this.flashlight = !this.flashlight;
        this.sfx.reload(0);
        this.pushFeed(this.flashlight ? 'FLASHLIGHT: ON' : 'FLASHLIGHT: OFF', this.flashlight ? '#fef08a' : '#94a3b8');
        break;
      case 'KeyE':
        if (this.mapOpen) {
          focusGlobeOnWorld(this.globe, this.world.extract.x, this.world.extract.y, false);
        } else {
          this.shadowDash();
        }
        break;
      case 'KeyG':
        if (this.threeMode) this.toggleThreeCamStyle();
        break;
      case 'KeyH':
        if (this.threeMode && this.threeRenderer) {
          const label = this.threeRenderer.toggleHeroModel();
          this.floater('HERO MODEL SWAPPED', label, '#a5f3fc');
        }
        break;
      case 'KeyJ':
        if (this.threeMode && this.threeRenderer) {
          const on = this.threeRenderer.toggleWarsCharacters();
          this.floater(
            on ? 'WARS 3D CHARACTERS: ON' : 'WARS 3D CHARACTERS: OFF',
            on ? '100+ WARRIORS · FULL BLOOD & GORE' : 'CLASSIC GLB MODELS',
            on ? '#fbbf24' : '#94a3b8',
          );
        }
        break;
      case 'KeyP':
        this.switchPlanet();
        break;
      case 'KeyM':
        this.mapOpen = !this.mapOpen;
        this.canvas.style.cursor = this.mapOpen ? 'crosshair' : '';
        this.globe.dragging = false;
        if (this.mapOpen) {
          this.exitPointerLock();
          this.mouseDown = [false, false, false];
          this.globe.zoom = 1.0;
          focusGlobeOnWorld(this.globe, this.player.x, this.player.y, true);
        }
        break;
      case 'Tab':
        this.phoneOpen = !this.phoneOpen;
        break;
      case 'CapsLock':
        this.radarOpen = !this.radarOpen;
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
    if (this.mapOpen) {
      const rect = this.canvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * this.W;
      const my = ((e.clientY - rect.top) / rect.height) * this.H;
      if (this.globe.dragging) {
        const dx = mx - this.globe.lastX;
        const dy = my - this.globe.lastY;
        if (Math.hypot(mx - this.globeDownX, my - this.globeDownY) > 7) {
          this.globeDragged = true;
        }
        const u = Math.max(0.5, this.H / 900);
        const sens = 0.0038 / (u * this.globe.zoom);
        this.globe.targetYaw = null;
        this.globe.targetPitch = null;
        const dYaw = -dx * sens;
        const dPitch = dy * sens;
        this.globe.yaw += dYaw;
        this.globe.pitch = clamp(this.globe.pitch + dPitch, -1.08, 1.08);
        this.globe.velYaw = dYaw * 36;
        this.globe.velPitch = dPitch * 36;
      }
      this.globe.lastX = mx;
      this.globe.lastY = my;
      this.mouse.x = mx;
      this.mouse.y = my;
      return;
    }
    if (this.isLookAim && this.status === 'playing' && this.player && !this.player.dead) {
      let dx = 0;
      let dy = 0;
      const locked = document.pointerLockElement === this.canvas || Boolean(this.glCanvas && document.pointerLockElement === this.glCanvas);
      if (locked) {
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
      if (this.threeMode && this.threeRenderer) {
        this.threeRenderer.pitch = clamp(this.threeRenderer.pitch - dy * 0.0018, -0.58, 0.35);
      } else {
        this.fpsPitch = clamp(this.fpsPitch - dy * 0.0014, -0.26, 0.26);
      }
      this.player.aim = this.player.ang;
      this.player.headAng = this.player.ang;
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * this.W;
    this.mouse.y = ((e.clientY - rect.top) / rect.height) * this.H;
  };
  private onMouseDown = (e: MouseEvent) => {
    if (this.buyOpen) return;
    if (this.mapOpen) {
      const rect = this.canvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * this.W;
      const my = ((e.clientY - rect.top) / rect.height) * this.H;
      this.globeDownX = mx;
      this.globeDownY = my;
      this.globeDragged = false;
      this.globe.dragging = e.button === 0;
      this.globe.velYaw = 0;
      this.globe.velPitch = 0;
      this.globe.lastX = mx;
      this.globe.lastY = my;
      if (e.button === 2) {
        e.preventDefault();
        this.tryGlobeTeleport(mx, my);
      }
      return;
    }
    const locked = document.pointerLockElement === this.canvas || Boolean(this.glCanvas && document.pointerLockElement === this.glCanvas);
    if (this.isLookAim && this.status === 'playing' && !locked) {
      this.requestPointerLock();
    } else if (!this.isLookAim) {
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
    if (e.button === 0) {
      if (this.mapOpen && this.globe.dragging && !this.globeDragged) {
        const rect = this.canvas.getBoundingClientRect();
        const mx = ((e.clientX - rect.left) / rect.width) * this.W;
        const my = ((e.clientY - rect.top) / rect.height) * this.H;
        this.tryGlobeTeleport(mx, my);
      }
      this.globe.dragging = false;
    }
  };
  private onContext = (e: Event) => {
    e.preventDefault();
  };
  private onWheel = (e: WheelEvent) => {
    if (this.status !== 'playing' || this.buyOpen || Math.abs(e.deltaY) < 4) return;
    if (this.mapOpen) {
      zoomGlobe(this.globe, e.deltaY);
      return;
    }
    const dir = e.deltaY > 0 ? 1 : -1;
    for (let step = 1; step <= WEAPONS.length; step++) {
      const next = ((this.player.weapon + dir * step + WEAPONS.length * 2) % WEAPONS.length) as WeaponId;
      if (this.player.owned[next]) {
        this.setWeapon(next);
        break;
      }
    }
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
  noise(x: number, y: number, r: number, col = 'rgba(255,210,120,0.65)', label?: string, fromPlayer = false) {
    if (fromPlayer) {
      this.playerNoise = Math.max(this.playerNoise, clamp(r / 1700, 0.08, 1));
      this.playerNoiseR = Math.max(this.playerNoiseR, r);
    }
    // Visible propagating sound wave ring in world & minimap for loud events!
    if (r >= 260) {
      this.soundRings.push({
        x,
        y,
        r: 18,
        maxR: Math.min(r, 1400),
        t: 0,
        maxT: clamp(r / 1100, 0.48, 1.35),
        col,
        label,
      });
      if (this.soundRings.length > 28) this.soundRings.shift();
    }
    // O(nearby) spatial-hash noise check instead of scanning every entity on the 35,840px map!
    const near = this.queryEnemies(x, y, Math.min(r * 1.15, 1650), this.noiseBuf);
    for (let i = 0; i < near.length; i++) {
      const e = near[i];
      if (e.aggro && e.canSee) continue;
      if (e.faction === 'ally') continue;
      if (e.faction === 'zombie' && !this.dayInfo.zombiesActive) continue;
      // Base garrison & perimeter guards hold their compound unless the noise is right near their base!
      if (isBaseHoldingFaction(e.faction) && e.baseRole !== 'scout' && e.homeX !== undefined && e.homeY !== undefined) {
        const baseHearingR = Math.max(420, (e.homeR ?? 280) + 320);
        if (Math.hypot(x - e.homeX, y - e.homeY) > baseHearingR) continue;
      }
      const d = Math.hypot(e.x - x, e.y - y);
      const hearingMul = e.faction === 'zombie' ? 1.15 : e.faction === 'modern' || e.faction === 'ancient' ? 0.68 : 0.85;
      const effR = r * hearingMul;
      if (d < effR && Math.random() < (1 - d / effR) * 0.92 + 0.14) {
        e.aggro = true;
        e.tx = x + rand(-35, 35);
        e.ty = y + rand(-35, 35);
        e.lostT = 0;
        if (isBaseHoldingFaction(e.faction) && e.baseRole !== 'scout') {
          e.baseAlertT = Math.max(e.baseAlertT ?? 0, 10);
        }
        if (e.state === 'idle') e.state = 'chase';
      }
    }
  }

  triggerAlarm(o: Obstacle) {
    if (!o.alarmArmed || (o.alarmCool ?? 0) > 0 || (o.alarmT ?? 0) > 0) return;
    const isSiren = o.kind === 'siren';
    o.alarmT = isSiren ? 18 : 13;
    o.alarmTick = 0.05;
    o.alarmCool = isSiren ? 28 : 24;
    const ax = o.circle ? o.x : o.x + o.w / 2;
    const ay = o.circle ? o.y : o.y + o.h / 2;
    this.sfx.alarm(this.volFor(ax, ay) * 0.95 + 0.25, this.panFor(ax), isSiren);
    this.noise(ax, ay, isSiren ? 2100 : 1750, isSiren ? 'rgba(255,60,60,0.85)' : 'rgba(255,180,50,0.8)', isSiren ? 'SIREN' : 'ALARM');
    this.floater(isSiren ? 'SIREN TRIGGERED!' : 'CAR ALARM!', 'ZOMBIE HORDE INCOMING!', isSiren ? '#ff4444' : '#ffb840');
  }

  private updateAlarms(dt: number) {
    for (let i = 0; i < this.alarmObs.length; i++) {
      const o = this.alarmObs[i];
      if ((o.alarmCool ?? 0) > 0) o.alarmCool = (o.alarmCool ?? 0) - dt;
      if ((o.alarmT ?? 0) <= 0) continue;
      o.alarmT = (o.alarmT ?? 0) - dt;
      o.alarmTick = (o.alarmTick ?? 0) - dt;
      if (o.alarmTick <= 0) {
        const isSiren = o.kind === 'siren';
        o.alarmTick = isSiren ? 1.55 : 1.25;
        const ax = o.circle ? o.x : o.x + o.w / 2;
        const ay = o.circle ? o.y : o.y + o.h / 2;
        const v = this.volFor(ax, ay);
        if (v > 0.04) this.sfx.alarm(v * 0.9, this.panFor(ax), isSiren);
        this.noise(ax, ay, isSiren ? 2100 : 1750, isSiren ? 'rgba(255,60,60,0.85)' : 'rgba(255,180,50,0.8)', isSiren ? 'SIREN' : 'ALARM');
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
    if (!p.owned[w] || p.rolling) return;
    if (p.weapon === w && !this.bombEquipped) return;
    this.bombEquipped = false;
    if (p.weapon === w) {
      this.sfx.reload(0, WEAPONS[w].sfx);
      return;
    }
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
    if (this.bombEquipped) return;
    const p = this.player;
    const spec = WEAPONS[p.weapon];
    if (spec.melee || p.reloadT > 0 || p.mag[p.weapon] >= spec.mag || p.res[p.weapon] <= 0) return;
    p.reloadDur = spec.reloadDur;
    p.reloadT = spec.reloadDur;
    this.sfx.reload(0, spec.sfx);
  }
  floater(text: string, sub: string, col: string) {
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
    this.render(rdt);
  };

  private rebuildEntityGrid() {
    for (const arr of this.entGrid.values()) {
      arr.length = 0;
      this.entBucketPool.push(arr);
    }
    this.entGrid.clear();
    this.enemyById.clear();
    this.alarmObs = this.world.obstacles.filter((o) => Boolean(o.alarmArmed));
    const fc = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, raider: 0, axis: 0, ally: 0, cowboy: 0, magic: 0, demon: 0, titan: 0 };
    let followingCount = 0;
    const CS = this.ENT_CELL;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      this.enemyById.set(e.id, e);
      fc[e.faction]++;
      if (e.faction === 'ally' && e.following && !e.dead) followingCount++;
      const k = Math.floor(e.y / CS) * 4096 + Math.floor(e.x / CS);
      let b = this.entGrid.get(k);
      if (!b) {
        b = this.entBucketPool.pop() ?? [];
        this.entGrid.set(k, b);
      }
      b.push(e);
    }
    this.factionCounts = fc;
    this.alliesFollowing = followingCount;
    // Alert player once when only ONE faction remains alive across the multiverse battlefield!
    const alive =
      (fc.zombie > 0 ? 1 : 0) +
      (fc.modern > 0 ? 1 : 0) +
      (fc.ancient > 0 ? 1 : 0) +
      (fc.wild > 0 ? 1 : 0) +
      (fc.alien > 0 ? 1 : 0) +
      (fc.raider > 0 ? 1 : 0) +
      (fc.axis > 0 ? 1 : 0);
    if (alive === 1 && !this.lastSurvivorAlerted && this.playTime > 8) {
      this.lastSurvivorAlerted = true;
      const last = this.lastFactionStanding();
      this.floater('LAST FACTION!', `${(last ?? 'ALL').toUpperCase()} NOW HUNTING YOU!`, '#ff3c3c');
    }
  }

  queryEnemies(x: number, y: number, r: number, out: Enemy[]): Enemy[] {
    out.length = 0;
    const CS = this.ENT_CELL;
    const x0 = Math.floor((x - r) / CS);
    const x1 = Math.floor((x + r) / CS);
    const y0 = Math.floor((y - r) / CS);
    const y1 = Math.floor((y + r) / CS);
    for (let gy = y0; gy <= y1; gy++) {
      const row = gy * 4096;
      for (let gx = x0; gx <= x1; gx++) {
        const b = this.entGrid.get(row + gx);
        if (!b) continue;
        for (let i = 0; i < b.length; i++) out.push(b[i]);
      }
    }
    return out;
  }

  lastFactionStanding(): 'zombie' | 'modern' | 'ancient' | 'wild' | 'alien' | 'raider' | 'axis' | null {
    const fc = this.factionCounts;
    const alive: Array<'zombie' | 'modern' | 'ancient' | 'wild' | 'alien' | 'raider' | 'axis'> = [];
    if (fc.zombie > 0) alive.push('zombie');
    if (fc.modern > 0) alive.push('modern');
    if (fc.ancient > 0) alive.push('ancient');
    if (fc.wild > 0) alive.push('wild');
    if (fc.alien > 0) alive.push('alien');
    if (fc.raider > 0) alive.push('raider');
    if (fc.axis > 0) alive.push('axis');
    return alive.length === 1 ? alive[0] : null;
  }

  pickTerritoryGoal(faction: string, x: number, y: number): { x: number; y: number } | null {
    const ts = this.world.territories;
    let bestD = Infinity;
    let best: { x: number; y: number } | null = null;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t.owner === faction) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private updateTerritories(dt: number) {
    this.terrTick -= dt;
    const ts = this.world.territories;
    const tc = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, axis: 0, cowboy: 0, magic: 0, demon: 0, titan: 0, neutral: 0 };
    const counts: Record<string, number> = {};
    const buf: Enemy[] = [];
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t.owner === 'raider' || t.owner === 'ally') tc.neutral++;
      else tc[t.owner]++;

      // Capture progress tally every 0.35s for butter-smooth 60 FPS!
      if (this.terrTick <= 0) {
        counts.zombie = counts.modern = counts.ancient = counts.wild = counts.alien = counts.axis = counts.cowboy = counts.magic = counts.demon = counts.titan = 0;
        const near = this.queryEnemies(t.x, t.y, t.r, buf);
        for (let k = 0; k < near.length; k++) {
          const e = near[k];
          if (e.dead || e.faction === 'raider' || e.faction === 'ally') continue;
          if (Math.hypot(e.x - t.x, e.y - t.y) <= t.r) counts[e.faction]++;
        }
        let dom: 'zombie' | 'modern' | 'ancient' | 'wild' | 'alien' | 'axis' | 'cowboy' | 'magic' | 'demon' | 'neutral' = 'neutral';
        let maxC = 0;
        let second = 0;
        for (const f of ['zombie', 'modern', 'ancient', 'wild', 'alien', 'axis', 'cowboy', 'magic', 'demon'] as const) {
          const c = counts[f];
          if (c > maxC) {
            second = maxC;
            maxC = c;
            dom = f;
          } else if (c > second) {
            second = c;
          }
        }
        if (dom !== 'neutral' && maxC > second) {
          if (dom === t.owner) {
            t.progress = Math.max(0, t.progress - 0.14);
            t.capturer = 'neutral';
          } else {
            if (t.capturer !== dom) {
              t.capturer = dom;
              t.progress = 0.08;
            } else {
              t.progress += 0.14 * Math.min(3, maxC - second);
              if (t.progress >= 1) {
                t.owner = dom;
                t.capturer = 'neutral';
                t.progress = 0;
                t.reinforceT = 12;
                this.pushFeed(`${dom.toUpperCase()} CAPTURED ${t.name}`, territoryColor(dom));
                if (Math.hypot(t.x - this.player.x, t.y - this.player.y) < 1600) {
                  this.floater(`${dom.toUpperCase()} CAPTURED`, t.name, territoryColor(dom));
                }
              }
            }
          }
        }
      }

      // Organic Births / Recruitment / Hatching / Alien Beam-Ins inside owned territories!
      const owner = t.owner;
      const birthMul =
        owner === 'zombie' || owner === 'wild' || owner === 'demon'
          ? this.dayInfo.zombieWildBirthMul
          : owner === 'modern' || owner === 'axis' || owner === 'ancient' || owner === 'alien' || owner === 'cowboy' || owner === 'magic'
            ? this.dayInfo.humanAlienBirthMul
            : 1;
      t.reinforceT -= dt * birthMul;
      if (birthMul > 0 && t.reinforceT <= 0 && owner !== 'neutral' && owner !== 'raider' && owner !== 'ally') {
        t.reinforceT = rand(7, 13);
        if (this.enemies.length < MAX_WORLD_POP) {
          const spawnType = (): EnemyType => {
            if (owner === 'modern') return Math.random() < 0.25 ? 'enforcer' : 'gunman';
            if (owner === 'axis') return Math.random() < 0.2 ? 'axis_heavy' : Math.random() < 0.35 ? 'axis_officer' : 'axis_soldier';
            if (owner === 'ancient') return pick<EnemyType>(['footman', 'knight', 'shield', 'archer', 'xbow']);
            if (owner === 'wild') return Math.random() < 0.14 ? 'trex' : pick<EnemyType>(['wolf', 'bear', 'raptor']);
            if (owner === 'alien') return Math.random() < 0.28 ? 'alienbrute' : 'alien';
            if (owner === 'cowboy') return Math.random() < 0.24 ? 'sheriff' : 'cowboy';
            if (owner === 'magic') return pick<EnemyType>(['witch', 'wizard', 'swordsman']);
            if (owner === 'demon') return Math.random() < 0.32 ? 'demon' : 'imp';
            return Math.random() < 0.18 ? 'brute' : Math.random() < 0.4 ? 'runner' : 'walker';
          };
          const batch = this.enemies.length < MAX_WORLD_POP * 0.8 ? 2 : 1;
          for (let bi = 0; bi < batch; bi++) {
            const a = Math.random() * TAU;
            const d = rand(40, 145);
            const sx = t.x + Math.cos(a) * d;
            const sy = t.y + Math.sin(a) * d;
            if (this.world.isFree(sx, sy, 24)) {
              const ut = spawnType();
              const baseFaction = owner === 'modern' || owner === 'axis' || owner === 'ancient' || owner === 'alien';
              const spawned = makeEnemy(ut, sx, sy, !baseFaction);
              if (baseFaction) {
                const roleRoll = Math.random();
                const role: BaseRole = roleRoll < 0.45 ? 'inside' : roleRoll < 0.83 ? 'guard' : 'scout';
                const homeR = Math.max(240, t.r);
                const postD = role === 'inside' ? rand(45, homeR * 0.65) : role === 'guard' ? rand(homeR * 1.0, homeR * 1.25) : rand(homeR * 1.35, homeR * 1.8);
                const gx = clamp(t.x + Math.cos(a) * postD, 140, MAP_W - 140);
                const gy = clamp(t.y + Math.sin(a) * postD, 140, MAP_H - 140);
                this.assignBasePost(spawned, t.x, t.y, homeR, role, gx, gy);
              }
              this.enemies.push(spawned);
              this.births[owner]++;
              if (owner === 'zombie') {
                this.totalInfected++;
              } else if (owner === 'wild' && spawned.type === 'trex') {
                this.pushFeed(`T-REX HATCHED AT ${t.name}!`, '#facc15');
              }
            }
          }
        }
      }
    }
    if (this.cachedCampCountsWorld !== this.world) {
      this.cachedCampCountsWorld = this.world;
      const cc = { zombie: 0, modern: 0, ancient: 0, wild: 0, alien: 0, axis: 0, cowboy: 0, magic: 0, demon: 0 };
      for (let i = 0; i < this.world.enemyCamps.length; i++) {
        const k = this.world.enemyCamps[i].kind;
        if (k in cc) cc[k as keyof typeof cc]++;
      }
      this.cachedCampCounts = cc;
    }
    tc.zombie = Math.max(tc.zombie, this.cachedCampCounts.zombie);
    tc.modern = Math.max(tc.modern, this.cachedCampCounts.modern);
    tc.ancient = Math.max(tc.ancient, this.cachedCampCounts.ancient);
    tc.wild = Math.max(tc.wild, this.cachedCampCounts.wild);
    tc.alien = Math.max(tc.alien, this.cachedCampCounts.alien);
    tc.axis = Math.max(tc.axis, this.cachedCampCounts.axis);
    tc.cowboy = Math.max(tc.cowboy, this.cachedCampCounts.cowboy);
    tc.magic = Math.max(tc.magic, this.cachedCampCounts.magic);
    tc.demon = Math.max(tc.demon, this.cachedCampCounts.demon);
    if (this.terrTick <= 0) this.terrTick = 0.35;
    this.territoryCounts = tc;
  }

  private forestThreatT = 6;

  private unitTypeForNation(cid: CountryId, tier = 1): EnemyType {
    switch (cid) {
      case 'ally':
        return tier >= 2 || Math.random() < 0.25 ? 'ally_heavy' : 'ally_soldier';
      case 'axis':
        return Math.random() < 0.2 ? 'axis_officer' : Math.random() < 0.35 ? 'axis_heavy' : 'axis_soldier';
      case 'ancient':
        return pick<EnemyType>(['footman', 'knight', 'shield', 'archer', 'xbow']);
      case 'cowboy':
        return Math.random() < 0.25 ? 'sheriff' : 'cowboy';
      case 'magic':
        return pick<EnemyType>(['witch', 'wizard', 'swordsman']);
      case 'alien':
        return Math.random() < 0.3 ? 'alienbrute' : 'alien';
      case 'demon':
        return Math.random() < 0.35 ? 'demon' : 'imp';
      default:
        return 'walker';
    }
  }

  private updateSocieties(stepDt: number) {
    const w = this.world;
    for (const cid of SOVEREIGN_COUNTRIES) {
      const n = w.nations[cid];
      if (!n) continue;
      const owned = w.countryCounts[cid] || 1;

      // Economy & population grow peacefully, dip slightly during all-out war exhaustion
      const warDrag = n.status === 'all_out_war' ? 0.55 : n.status === 'border_clash' ? 0.85 : 1.15;
      n.economy = clamp(n.economy + (0.09 * warDrag + owned * 0.002 - n.warExhaustion * 0.004) * stepDt, 15, 100);
      n.population = Math.max(8500, n.population + (n.economy * 1.45 * warDrag - (n.status === 'all_out_war' ? 42 : 6)) * stepDt);

      // Popularity / prestige rises with land, forts, economy, and peace/wins
      const targetPop = clamp(32 + owned * 0.36 + n.forts.length * 4.2 + n.economy * 0.22 - n.warExhaustion * 0.35, 10, 100);
      n.popularity = lerp(n.popularity, targetPop, clamp(stepDt * 0.04, 0, 1));

      if (n.status === 'all_out_war') {
        n.warExhaustion = clamp(n.warExhaustion + 0.95 * stepDt, 0, 100);
        n.warTimer -= stepDt;
        if (n.warExhaustion >= 78 || n.warTimer <= 0) {
          const oldTarget = n.warTarget;
          n.status = 'peace';
          n.warTarget = null;
          n.warTimer = rand(22, 40);
          if (oldTarget && w.nations[oldTarget]?.warTarget === cid) {
            w.nations[oldTarget]!.status = 'peace';
            w.nations[oldTarget]!.warTarget = null;
            w.nations[oldTarget]!.warTimer = rand(18, 34);
          }
          const def = COUNTRIES[cid];
          this.pushFeed(`🕊 ${def.short} SIGNED A PEACE TREATY`, '#e2e8f0');
        }
      } else {
        n.warExhaustion = Math.max(0, n.warExhaustion - 0.85 * stepDt);
        n.warTimer -= stepDt;
        // High-popularity powerful nation declares ALL-OUT WAR on a neighboring rival!
        if (n.warTimer <= 0 && n.popularity >= 68 && n.warExhaustion < 32) {
          const neighbors = new Set<CountryId>();
          for (const e of w.frontierEdges) {
            if (e.c1 === cid && SOVEREIGN_COUNTRIES.includes(e.c2)) neighbors.add(e.c2);
            if (e.c2 === cid && SOVEREIGN_COUNTRIES.includes(e.c1)) neighbors.add(e.c1);
          }
          if (neighbors.size > 0) {
            const arr = Array.from(neighbors);
            const target = pick(arr);
            n.status = 'all_out_war';
            n.warTarget = target;
            n.warTimer = rand(28, 48);
            const tNation = w.nations[target];
            if (tNation) {
              tNation.status = 'all_out_war';
              tNation.warTarget = cid;
              tNation.warTimer = n.warTimer;
            }
            const aDef = COUNTRIES[cid];
            const bDef = COUNTRIES[target];
            this.pushFeed(`⚔ ${aDef.short} DECLARED ALL-OUT WAR ON ${bDef.short}!`, aDef.color);
            this.floater(`ALL-OUT WAR!`, `${aDef.short} VS ${bDef.short}`, aDef.color);
          } else {
            n.warTimer = rand(12, 22);
          }
        }
      }

      // Build new frontier forts when economy is strong & border sectors exist!
      n.buildT -= stepDt;
      if (n.buildT <= 0 && n.forts.length < 7 && n.economy >= 55) {
        n.buildT = rand(28, 48);
        const candidates = w.frontierEdges.filter((e) => e.c1 === cid || e.c2 === cid);
        if (candidates.length > 0) {
          const edge = pick(candidates);
          const midX = (edge.ax + edge.bx) * 0.5;
          const midY = (edge.ay + edge.by) * 0.5;
          const insideSec = edge.c1 === cid ? w.sectors[edge.s1] : w.sectors[edge.s2];
          if (insideSec) {
            const fx = lerp(insideSec.x + insideSec.w * 0.5, midX, 0.5);
            const fy = lerp(insideSec.y + insideSec.h * 0.5, midY, 0.5);
            const tooClose = n.forts.some((f) => Math.hypot(f.x - fx, f.y - fy) < 2100);
            if (!tooClose) {
              const built = w.addNationFort(cid, fx, fy);
              if (built) {
                n.economy = Math.max(20, n.economy - 14);
                this.pushFeed(`🏰 ${COUNTRIES[cid].short} BUILT ${built.name.toUpperCase()}`, COUNTRIES[cid].color);
              }
            }
          }
        }
      }

      // Births happen SPECIFICALLY AT FORTS!
      const birthRateMul = n.status === 'all_out_war' ? 1.65 : n.status === 'border_clash' ? 1.15 : 0.75;
      for (const fort of n.forts) {
        if (fort.birthPulse > 0) fort.birthPulse = Math.max(0, fort.birthPulse - stepDt * 0.7);
        fort.birthT -= stepDt * birthRateMul;
        if (fort.birthT <= 0) {
          fort.birthT = fort.isCapital ? rand(5.5, 9.5) : rand(8.0, 13.5);
          fort.birthPulse = 1;
          n.population += fort.isCapital ? 160 : 80;
          // Spawn real physical unit across all nations (below active entity cap)
          const dPlayer = Math.hypot(fort.x - this.player.x, fort.y - this.player.y);
          if (dPlayer > 260 && this.enemies.length < MAX_FORT_POP) {
            const fortR = fort.isCapital ? 340 : 250;
            const ut = this.unitTypeForNation(cid, fort.tier);
            const a = Math.random() * TAU;
            const roleRoll = Math.random();
            const role: BaseRole = roleRoll < 0.45 ? 'inside' : roleRoll < 0.83 ? 'guard' : 'scout';
            const dist = role === 'inside' ? rand(50, fortR * 0.65) : role === 'guard' ? rand(fortR * 0.98, fortR * 1.25) : rand(fortR * 1.35, fortR * 1.75);
            const sx = clamp(fort.x + Math.cos(a) * dist, 120, MAP_W - 120);
            const sy = clamp(fort.y + Math.sin(a) * dist, 120, MAP_H - 120);
            const unit = makeEnemy(ut, sx, sy, false, fort.id);
            if (isBaseHoldingFaction(unit.faction)) {
              this.assignBasePost(unit, fort.x, fort.y, fortR, role, sx, sy);
            } else {
              unit.tx = sx + rand(-700, 700);
              unit.ty = sy + rand(-700, 700);
            }
            this.enemies.push(unit);
            if (cid !== 'ally') this.births[cid]++;
          }
        }
      }
    }

    // EVERY country has forests containing wild animals, zombies & occasional stray demons!
    this.forestThreatT -= stepDt;
    if (this.forestThreatT <= 0 && this.enemies.length < MAX_FOREST_POP) {
      this.forestThreatT = rand(4.5, 8.5);
      const pSec = w.sectorAt(this.player.x, this.player.y);
      if (pSec && pSec.isForest) {
        const ang = rand(0, TAU);
        const dist = rand(650, 1250);
        const sx = clamp(this.player.x + Math.cos(ang) * dist, 160, MAP_W - 160);
        const sy = clamp(this.player.y + Math.sin(ang) * dist, 160, MAP_H - 160);
        const roll = Math.random();
        const type: EnemyType =
          roll < 0.34
            ? pick<EnemyType>(['wolf', 'wolf', 'bear', 'raptor'])
            : roll < 0.72
              ? pick<EnemyType>(['walker', 'walker', 'runner', 'brute'])
              : roll < 0.88
                ? pick<EnemyType>(['titan_pure', 'titan_abnormal'])
                : roll < 0.9
                  ? 'titan_colossus'
                  : pick<EnemyType>(['imp', 'demon']);
        const spawned = makeEnemy(type, sx, sy, false);
        this.enemies.push(spawned);
        if (spawned.faction === 'zombie') {
          this.births.zombie++;
          this.totalInfected++;
        } else if (spawned.faction === 'wild') {
          this.births.wild++;
        } else if (spawned.faction === 'demon') {
          this.births.demon++;
        } else if (spawned.faction === 'titan') {
          this.births.titan++;
          this.pushFeed(
            spawned.type === 'titan_colossus'
              ? `COLOSSAL TITAN EMERGED IN ${pSec.name}!`
              : `TITAN SPOTTED IN ${pSec.name}!`,
            '#ffd28a',
          );
        }
      }
    }
  }

  private updateCountries(dt: number) {
    const w = this.world;
    if (!w.sectors.length) return;
    // Track player crossing borders between countries / forest sectors
    const pSec = w.sectorAt(this.player.x, this.player.y);
    if (pSec && pSec.id !== this.lastPlayerSectorId) {
      const prevCountry = this.lastPlayerCountry;
      this.lastPlayerSectorId = pSec.id;
      this.currentSector = pSec;
      if (pSec.owner !== prevCountry) {
        this.lastPlayerCountry = pSec.owner;
        const def = COUNTRIES[pSec.owner];
        this.floater(
          `ENTERING ${def.name}`,
          pSec.isForest ? `FOREST FRONT · ${pSec.name}` : pSec.name,
          def.color,
        );
        this.pushFeed(`${def.emblem} ENTERED ${def.name}${pSec.isForest ? ' (FOREST)' : ''}`, def.color);
      }
    }

    this.skirmishFeedCD = Math.max(0, this.skirmishFeedCD - dt);
    this.countryTick -= dt;
    if (this.countryTick > 0) return;
    this.countryTick = 0.42;

    const di = this.dayInfo;
    this.updateSocieties(0.42);
    let activeContests = 0;
    let changed = false;

    // 1. Decay contest flashes & compute real nearby entity push inside the player's local sectors
    const localCounts = new Map<number, Partial<Record<CountryId, number>>>();
    for (let i = 0; i < w.sectors.length; i++) {
      const s = w.sectors[i];
      if (s.contestFlash > 0) s.contestFlash = Math.max(0, s.contestFlash - 0.14);
      if (s.progress > 0.04) activeContests++;
    }
    const pNear = this.queryEnemies(this.player.x, this.player.y, 2600, this.noiseBuf);
    for (let i = 0; i < pNear.length; i++) {
      const e = pNear[i];
      if (e.dead || e.faction === 'raider') continue;
      const sec = w.sectorAt(e.x, e.y);
      if (!sec) continue;
      let m = localCounts.get(sec.id);
      if (!m) {
        m = {};
        localCounts.set(sec.id, m);
      }
      const cid = e.faction as CountryId;
      m[cid] = (m[cid] ?? 0) + (e.type === 'demon_king' || e.type === 'trex' || e.type === 'titan_colossus' ? 3 : 1);
    }

    // Apply real-entity pressure to local sectors
    for (const [sid, counts] of localCounts) {
      const s = w.sectors[sid];
      if (!s) continue;
      let best: CountryId | null = null;
      let bestN = 0;
      let secondN = 0;
      for (const cid of COUNTRY_ORDER) {
        const n = counts[cid] ?? 0;
        if (n > bestN) {
          secondN = bestN;
          bestN = n;
          best = cid;
        } else if (n > secondN) {
          secondN = n;
        }
      }
      if (best && best !== s.owner && bestN > secondN) {
        s.capturer = best;
        s.progress += 0.055 * Math.min(3, bestN - secondN);
        s.contestFlash = 1;
        if (s.progress >= 1) {
          const old = s.owner;
          s.owner = best;
          s.progress = 0;
          s.capturer = null;
          s.skirmishT = 6;
          changed = true;
          const bDef = COUNTRIES[best];
          const oDef = COUNTRIES[old];
          this.pushFeed(
            `${bDef.short} TOOK ${s.name}${s.isForest ? ' [FOREST]' : ''} FROM ${oDef.short}`,
            bDef.color,
          );
          if (Math.hypot(s.x + s.w * 0.5 - this.player.x, s.y + s.h * 0.5 - this.player.y) < 2800) {
            this.floater(`${bDef.short} ANNEXED`, `${s.name}${s.isForest ? ' · FOREST' : ''}`, bDef.color);
          }
        }
      }
    }

    // 2. Strategic continental war director: countries actively compete to annex adjacent FOREST border sectors!
    const dirOffsets: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < w.sectors.length; i++) {
      const s = w.sectors[i];
      s.skirmishT -= 0.42;
      if (s.skirmishT > 0) continue;

      // Collect rival border neighbors — clashes happen ONLY at shared borders!
      let rival: CountryId | null = null;
      let rivalScore = 0;
      const ownerNation = w.nations[s.owner];
      for (const [dc, dr] of dirOffsets) {
        const nb = w.getSector(s.col + dc, s.row + dr);
        if (!nb || nb.owner === s.owner) continue;
        const nbNation = w.nations[nb.owner];
        // Skip attacking across borders where both nations are actively at PEACE
        if (ownerNation?.status === 'peace' && nbNation?.status === 'peace' && Math.random() > 0.12) continue;

        const isAllOutWar = nbNation?.status === 'all_out_war' && nbNation.warTarget === s.owner;
        const warMul = isAllOutWar ? 2.2 : 1.0;
        const popMul = nbNation ? 0.7 + (nbNation.popularity / 100) * 0.65 : 1.0;
        const countrySize = w.countryCounts[nb.owner] || 1;
        // Rubber-band balance so no single country wipes everyone out instantly
        const rubberBand = countrySize < 16 ? 1.7 : countrySize > 110 ? 0.55 : 1.0;
        const score = (0.65 + Math.random() * 1.1) * warMul * popMul * rubberBand;
        if (score > rivalScore) {
          rivalScore = score;
          rival = nb.owner;
        }
      }
      if (!rival) {
        s.skirmishT = rand(4, 8);
        continue;
      }

      // Forest border sectors & all-out-war fronts clash much faster!
      const nbNat = w.nations[rival];
      const allOut = nbNat?.status === 'all_out_war' && nbNat.warTarget === s.owner;
      const isFrontForest = s.isForest;
      const pushChance = allOut ? 0.85 : isFrontForest ? 0.52 : 0.28;
      s.skirmishT = allOut ? rand(1.4, 3.0) : rand(isFrontForest ? 3.2 : 5.5, isFrontForest ? 6.5 : 10.0);
      if (Math.random() > pushChance) continue;

      s.contestFlash = 1;
      if (s.capturer !== rival) {
        s.capturer = rival;
        s.progress = Math.max(s.progress * 0.5, 0.16);
      } else {
        s.progress += isFrontForest ? rand(0.24, 0.42) : rand(0.14, 0.28);
      }

      if (s.progress >= 1) {
        const old = s.owner;
        s.owner = rival;
        s.capturer = null;
        s.progress = 0;
        s.skirmishT = rand(5, 10);
        changed = true;
        // Reward player if standing inside a forest border that flipped to Liberty Union (ally)!
        if (rival === 'ally' && pSec && pSec.id === s.id) {
          this.money += s.isForest ? 250 : 120;
          this.floater(`BORDER WON! +$${s.isForest ? 250 : 120}`, s.name, '#34f5a8');
        }
        if (this.skirmishFeedCD <= 0) {
          this.skirmishFeedCD = 4.5;
          const rDef = COUNTRIES[rival];
          const oDef = COUNTRIES[old];
          this.pushFeed(
            `${rDef.short} SEIZED ${s.name}${s.isForest ? ' [FOREST]' : ''} (${oDef.short})`,
            rDef.color,
          );
        }
      }
    }

    this.countrySkirmishes = activeContests;
    void di;
    if (changed || w.countryDirty) {
      w.rebuildCountryVisuals();
    }
  }

  setBuyOpen(open: boolean) {
    this.buyOpen = open;
    if (open) {
      this.exitPointerLock();
      this.mouseDown = [false, false, false];
      this.keys.clear();
    } else if (this.isLookAim && this.status === 'playing') {
      this.requestPointerLock();
    }
  }

  buySnapshot(): BuySnapshot {
    const p = this.player;
    return {
      money: this.money,
      hp: p ? p.hp : 100,
      maxHp: p ? p.maxHp : 100,
      owned: p ? [...p.owned] : [true, true, true, true, true, false, false, false, false, false],
      bombs: { ...this.bombs },
      selectedBomb: this.selectedBomb,
      bombEquipped: this.bombEquipped,
      activeWeapon: p ? p.weapon : 0,
    };
  }

  buyWeapon(id: WeaponId): boolean {
    const p = this.player;
    const sp = WEAPONS[id];
    if (!p || !sp) return false;
    if (p.owned[id]) {
      this.setWeapon(id);
      return true;
    }
    if (this.money < sp.price) {
      this.sfx.denied();
      return false;
    }
    this.money -= sp.price;
    p.owned[id] = true;
    p.mag[id] = sp.mag;
    p.res[id] = sp.startRes;
    this.setWeapon(id);
    this.sfx.pickup();
    this.floater(`BOUGHT ${sp.short}!`, `-$${sp.price} · EQUIPPED`, '#38bdf8');
    return true;
  }

  buyBomb(kind: BombKind): boolean {
    const sp = BOMB_SPECS.find((b) => b.kind === kind);
    if (!sp) return false;
    if (this.bombs[kind] >= sp.maxCarry || this.money < sp.price) {
      if (this.bombs[kind] > 0) {
        this.selectedBomb = kind;
        this.bombEquipped = true;
        this.sfx.reload(0);
        this.floater(sp.name, `EQUIPPED · LMB THROW · x${this.bombs[kind]}`, sp.color);
        return true;
      }
      this.sfx.denied();
      return false;
    }
    this.money -= sp.price;
    this.bombs[kind]++;
    this.selectedBomb = kind;
    this.bombEquipped = true;
    this.sfx.pickup();
    this.floater(`+1 ${sp.short}`, sp.key ? `-$${sp.price} · EQUIPPED · LMB / ${sp.key}` : `-$${sp.price} · EQUIPPED · LMB THROW`, sp.color);
    return true;
  }

  buyGear(kind: 'ammo' | 'med' | 'allies'): boolean {
    const p = this.player;
    if (!p || p.dead) return false;
    if (kind === 'ammo') {
      if (this.money < 300) {
        this.sfx.denied();
        return false;
      }
      this.money -= 300;
      for (let i = 1; i < WEAPONS.length; i++) {
        if (!p.owned[i]) continue;
        p.res[i] += WEAPONS[i].pickupAmt * 2;
      }
      p.reserve = p.res[p.weapon];
      this.sfx.pickup();
      this.floater('+FULL AMMO!', '-$300', '#ffd37a');
      return true;
    }
    if (kind === 'med') {
      if (this.money < 350 || (p.hp >= p.maxHp && p.wounds.length === 0)) {
        this.sfx.denied();
        return false;
      }
      this.money -= 350;
      p.hp = Math.min(p.maxHp, p.hp + 60);
      p.wounds.length = 0;
      this.sfx.pickup();
      this.floater('+60 HP MEDKIT', '-$350 · BLEED STOPPED', '#34f5a8');
      return true;
    }
    // Recruit +2 allied squadmates right beside you!
    if (this.money < 750) {
      this.sfx.denied();
      return false;
    }
    this.money -= 750;
    let slot = this.alliesFollowing;
    for (let i = 0; i < 2; i++) {
      const a = p.ang + (i === 0 ? -1.4 : 1.4);
      const ax = clamp(p.x + Math.cos(a) * 85, 80, MAP_W - 80);
      const ay = clamp(p.y + Math.sin(a) * 85, 80, MAP_H - 80);
      if (this.world.isFree(ax, ay, 22)) {
        const ally = makeEnemy(i === 0 ? 'ally_heavy' : 'ally_soldier', ax, ay, false, 888);
        ally.following = true;
        ally.followSlot = slot++;
        this.enemies.push(ally);
      }
    }
    this.sfx.perfect();
    this.floater('+2 ALLY ESCORT!', '-$750 · FOLLOWING YOU', '#34f5a8');
    return true;
  }

  inSmoke(x: number, y: number): boolean {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.kind !== 'smoke') continue;
      const dx = x - z.x;
      const dy = y - z.y;
      if (dx * dx + dy * dy <= z.r * z.r) return true;
    }
    return false;
  }

  private nextOwnedBomb(from: BombKind): BombKind | null {
    const start = BOMB_SPECS.findIndex((b) => b.kind === from);
    for (let step = 1; step <= BOMB_SPECS.length; step++) {
      const candidate = BOMB_SPECS[(start + step) % BOMB_SPECS.length];
      if (this.bombs[candidate.kind] > 0) return candidate.kind;
    }
    return null;
  }

  swapBomb() {
    const p = this.player;
    if (!p || p.dead || p.rolling) return;
    const next = this.nextOwnedBomb(this.selectedBomb);
    if (!next) {
      this.bombEquipped = false;
      this.sfx.denied();
      this.floater('NO BOMBS', 'PRESS B TO BUY', '#94a3b8');
      return;
    }
    this.selectedBomb = next;
    this.bombEquipped = true;
    p.atkBuf = 0;
    p.atkT = -1;
    p.reloadT = 0;
    const sp = BOMB_SPECS.find((b) => b.kind === next);
    this.sfx.reload(0);
    if (sp) this.floater(sp.name, `LMB THROW · x${this.bombs[next]}`, sp.color);
  }

  throwBomb(kind: BombKind) {
    const p = this.player;
    if (!p || p.dead || this.bombs[kind] <= 0) {
      if (p && !p.dead) this.sfx.denied();
      return;
    }
    this.bombs[kind]--;
    this.selectedBomb = kind;
    this.bombThrowT = 0.3;
    this.bombThrowKind = kind;
    if (this.bombEquipped && this.bombs[kind] <= 0) {
      const next = this.nextOwnedBomb(kind);
      if (next) this.selectedBomb = next;
      else this.bombEquipped = false;
    }
    const isC4 = kind === 'c4';
    const spd = isC4 ? 0 : kind === 'molotov' ? 490 : kind === 'he' ? 520 : 470;
    const fuse = isC4 ? 4.0 : kind === 'flash' ? 1.05 : kind === 'smoke' ? 1.15 : kind === 'molotov' ? 2.2 : 1.3;
    const a = this.isLookAim ? p.ang : p.aim;
    this.thrownBombs.push({
      id: this.nextBombId++,
      kind,
      x: p.x + Math.cos(a) * (isC4 ? 18 : 22),
      y: p.y + Math.sin(a) * (isC4 ? 18 : 22),
      z: isC4 ? 2 : 24,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: isC4 ? 0 : 195,
      fuse,
      maxFuse: fuse,
      beepT: 0.05,
      bounced: 0,
    });
    this.sfx.reload(0);
    if (isC4) {
      this.floater('C4 PLANTED!', 'RUN! 4.0s TO DETONATION', '#ff2e4c');
      this.noise(p.x, p.y, 480, 'rgba(255,46,76,0.75)', 'C4');
    }
  }

  private updateBombs(dt: number) {
    if (this.bombThrowT > 0) this.bombThrowT = Math.max(0, this.bombThrowT - dt);
    for (let i = this.thrownBombs.length - 1; i >= 0; i--) {
      const b = this.thrownBombs[i];
      b.fuse -= dt;
      if (b.kind === 'c4') {
        b.beepT -= dt;
        if (b.beepT <= 0) {
          const frac = clamp(b.fuse / b.maxFuse, 0, 1);
          b.beepT = Math.max(0.08, frac * 0.62);
          this.sfx.reload(1);
        }
      } else {
        const ox = b.x;
        const oy = b.y;
        b.vz -= 640 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        const hit = this.world.solidAt(b.x, b.y);
        if (hit && hit.kind !== 'fence' && hit.kind !== 'fire') {
          if (b.kind === 'molotov') {
            this.detonateBomb(b);
            this.thrownBombs.splice(i, 1);
            continue;
          }
          b.x = ox;
          b.y = oy;
          b.vx *= -0.45;
          b.vy *= -0.45;
          this.sfx.step(0.6, 2);
        }
        if (b.z <= 0) {
          b.z = 0;
          if (b.kind === 'molotov') {
            this.detonateBomb(b);
            this.thrownBombs.splice(i, 1);
            continue;
          }
          if (Math.abs(b.vz) > 70 && b.bounced < 3) {
            b.bounced++;
            b.vz = -b.vz * 0.42;
            b.vx *= 0.66;
            b.vy *= 0.66;
            this.sfx.step(0.65, 2);
          } else {
            b.vz = 0;
            b.vx *= Math.exp(-5.5 * dt);
            b.vy *= Math.exp(-5.5 * dt);
          }
        }
      }
      if (b.fuse <= 0) {
        this.detonateBomb(b);
        this.thrownBombs.splice(i, 1);
      }
    }
  }

  private detonateBomb(b: ThrownBomb) {
    const bx = b.x;
    const by = b.y;
    if (b.kind === 'he' || b.kind === 'c4') {
      const isC4 = b.kind === 'c4';
      const rad = isC4 ? 380 : 230;
      const dmg = isC4 ? 620 : 260;
      this.sfx.gun('sniper');
      this.sfx.thud(isC4 ? 1.8 : 1.35);
      this.shake(isC4 ? 30 : 20);
      this.flashScreen = Math.max(this.flashScreen, isC4 ? 0.85 : 0.48);
      this.noise(bx, by, isC4 ? 2600 : 1850, isC4 ? 'rgba(255,46,76,0.95)' : 'rgba(255,140,40,0.9)', isC4 ? 'C4 BLAST' : 'FRAG');
      this.explosions.push({ x: bx, y: by, scale: isC4 ? 4.2 : 2.2, t: 0, dur: isC4 ? 0.88 : 0.72 });
      this.fx.push({ kind: 'ring', x: bx, y: by, z: 0, vx: 0, vy: 0, vz: 0, r: 24, life: 0.4, max: 0.4, rot: 0 });
      for (let k = 0; k < (isC4 ? 28 : 16); k++) {
        const sa = rand(0, TAU);
        this.fx.push({ kind: 'spark', x: bx, y: by, z: 12, vx: Math.cos(sa) * rand(140, 480), vy: Math.sin(sa) * rand(140, 480), vz: rand(60, 260), r: 2.5, life: rand(0.18, 0.42), max: 0.42, rot: 0 });
      }
      for (const e of [...this.enemies]) {
        if (e.following) continue;
        const d = Math.hypot(e.x - bx, e.y - by);
        if (d < rad) {
          this.hurtEnemy(e, (1 - d / (rad + 40)) * dmg, Math.atan2(e.y - by, e.x - bx), isC4 ? 'sniper' : 'heavy', e.x, e.y);
        }
      }
      // Chain-detonate barrels/pumps and set off alarms!
      const nearObs = this.world.queryRect(bx - rad, by - rad, bx + rad, by + rad, []);
      for (const no of nearObs) {
        if (no.solid && ((no.kind === 'barrel' && no.c1 === '#8a2f27') || no.kind === 'pump') && Math.hypot(no.x - bx, no.y - by) < rad * 0.82) {
          this.explodeBarrel(no);
        }
        if (no.solid && (no.kind === 'car' || no.kind === 'siren') && no.alarmArmed && Math.hypot(no.x - bx, no.y - by) < rad * 1.2) {
          this.triggerAlarm(no);
        }
      }
      if (isC4) this.floater('C4 DETONATED!', 'MASSIVE CAMP BLAST', '#ff2e4c');
    } else if (b.kind === 'flash') {
      this.sfx.perfect();
      this.flashScreen = Math.max(this.flashScreen, 0.72);
      this.shake(8);
      this.noise(bx, by, 950, 'rgba(220,245,255,0.9)', 'FLASH');
      this.fx.push({ kind: 'ring', x: bx, y: by, z: 0, vx: 0, vy: 0, vz: 0, r: 20, life: 0.32, max: 0.32, rot: 0 });
      let blinded = 0;
      for (const e of this.enemies) {
        if (e.following || e.dead) continue;
        if (Math.hypot(e.x - bx, e.y - by) < 480) {
          e.flashBlindT = 3.8;
          blinded++;
        }
      }
      this.floater('FLASHED!', `${blinded} ENEMIES BLINDED`, '#e0f6ff');
    } else if (b.kind === 'smoke') {
      this.sfx.step(1.2, 0);
      this.zones.push({ kind: 'smoke', x: bx, y: by, r: 165, life: 11, maxLife: 11, burnTick: 0 });
      this.floater('SMOKE OUT', 'ENEMY SIGHT BLOCKED', '#cbd5e1');
    } else if (b.kind === 'molotov') {
      this.sfx.thud(0.8);
      this.zones.push({ kind: 'fire', x: bx, y: by, r: 125, life: 8.5, maxLife: 8.5, burnTick: 0.1 });
      this.noise(bx, by, 850, 'rgba(255,155,40,0.85)', 'FIRE');
      for (let k = 0; k < 14; k++) {
        const sa = rand(0, TAU);
        this.fx.push({ kind: 'spark', x: bx, y: by, z: 8, vx: Math.cos(sa) * rand(90, 260), vy: Math.sin(sa) * rand(90, 260), vz: rand(60, 180), r: 2, life: rand(0.2, 0.45), max: 0.45, rot: 0 });
      }
      this.floater('MOLOTOV!', 'BURN ZONE ACTIVE', '#ff9d2e');
    }
  }

  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      if (z.life <= 0) {
        this.zones.splice(i, 1);
        continue;
      }
      if (z.kind === 'fire') {
        z.burnTick -= dt;
        if (z.burnTick <= 0) {
          z.burnTick = 0.25;
          const near = this.queryEnemies(z.x, z.y, z.r + 20, this.noiseBuf);
          for (let k = 0; k < near.length; k++) {
            const e = near[k];
            if (e.following || e.dead) continue;
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.r) {
              this.hurtEnemy(e, 14, Math.random() * TAU, 'slash', e.x, e.y, true);
            }
          }
        }
      }
    }
  }

  assignBasePost(
    e: Enemy,
    homeX: number,
    homeY: number,
    homeR: number,
    role: BaseRole,
    guardX = e.x,
    guardY = e.y,
  ): Enemy {
    e.homeX = homeX;
    e.homeY = homeY;
    e.homeR = homeR;
    e.baseRole = role;
    e.guardX = guardX;
    e.guardY = guardY;
    e.baseAlertT = 0;
    return e;
  }

  /**
   * Triggers a base-wide counter-attack sortie when a garrisoned soldier, knight, or alien is attacked
   * or spots a hostile at their compound: inside defenders & perimeter guards sally out together!
   */
  alertBaseDefenders(origin: Enemy, threatX: number, threatY: number) {
    if (!isBaseHoldingFaction(origin.faction) || origin.following) return;
    const hx = origin.homeX ?? origin.x;
    const hy = origin.homeY ?? origin.y;
    const hr = origin.homeR ?? 280;
    const radius = Math.max(480, hr + 380);
    const nearby = this.queryEnemies(hx, hy, radius, ALERT_BUF);
    for (let i = 0; i < nearby.length; i++) {
      const d = nearby[i];
      if (d.dead || d.following || d.faction !== origin.faction) continue;
      // Only alert defenders belonging to this base (or nearby same-faction guards)
      if (d.homeX !== undefined && d.homeY !== undefined) {
        if (Math.hypot(d.homeX - hx, d.homeY - hy) > hr + 280) continue;
      }
      d.baseAlertT = Math.max(d.baseAlertT ?? 0, 16);
      d.aggro = true;
      if (!d.canSee) {
        d.tx = threatX;
        d.ty = threatY;
        d.lostT = 0;
      }
      if (d.state === 'idle') d.state = 'chase';
    }
  }

  private spawnCampGarrison(ec: EnemyCamp, sq: number) {
    const w = this.world;
    const spawnPost = (type: EnemyType, role: BaseRole, x: number, y: number, homeR: number) => {
      if (!w.isFree(x, y, 22)) return;
      const u = makeEnemy(type, x, y, false, sq);
      this.assignBasePost(u, ec.x, ec.y, homeR, role, x, y);
      this.enemies.push(u);
    };
    if (ec.kind === 'axis') {
      const baseR = Math.max(250, ec.r * 0.88);
      const isMajorBase = ec.r >= 350;
      // Inside compound: officer, heavy gunners & courtyard garrison
      spawnPost('axis_officer', 'inside', ec.x - 24, ec.y + 18, baseR);
      spawnPost('axis_heavy', 'inside', ec.x - 95, ec.y + 12, baseR);
      spawnPost('axis_heavy', 'inside', ec.x + 95, ec.y - 12, baseR);
      const insideCount = isMajorBase ? 4 : 2;
      for (let i = 0; i < insideCount; i++) {
        const a = (i / insideCount) * TAU + 0.4;
        spawnPost('axis_soldier', 'inside', ec.x + Math.cos(a) * rand(65, baseR * 0.52), ec.y + Math.sin(a) * rand(45, baseR * 0.42), baseR);
      }
      // Perimeter guards stationed outside the 4 gates & outer sandbags
      const guardPts: Array<[number, number]> = isMajorBase
        ? [
            [ec.x - 432, ec.y - 16],
            [ec.x + 422, ec.y + 18],
            [ec.x - 18, ec.y - 262],
            [ec.x + 22, ec.y + 258],
          ]
        : [
            [ec.x - baseR * 1.05, ec.y],
            [ec.x + baseR * 1.05, ec.y],
            [ec.x, ec.y - baseR * 0.95],
          ];
      for (const [gx, gy] of guardPts) {
        spawnPost('axis_soldier', 'guard', gx, gy, baseR);
      }
      // 1-2 roving scouts patrolling outside the base perimeter
      spawnPost('axis_soldier', 'scout', ec.x + baseR * 1.35, ec.y - baseR * 0.45, baseR);
      if (isMajorBase) {
        spawnPost('axis_soldier', 'scout', ec.x - baseR * 1.35, ec.y + baseR * 0.45, baseR);
      }
    } else if (ec.kind === 'ancient') {
      const baseR = Math.max(220, ec.r * 0.9);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const role: BaseRole = i < 3 ? 'inside' : i < 6 ? 'guard' : 'scout';
        const dist = role === 'inside' ? rand(45, baseR * 0.55) : role === 'guard' ? rand(baseR * 0.95, baseR * 1.2) : rand(baseR * 1.35, baseR * 1.65);
        const type: EnemyType = i === 0 ? 'knight' : i < 3 ? 'archer' : i < 5 ? 'shield' : 'footman';
        spawnPost(type, role, ec.x + Math.cos(a) * dist, ec.y + Math.sin(a) * dist, baseR);
      }
    } else if (ec.kind === 'alien') {
      const baseR = Math.max(220, ec.r * 0.9);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const role: BaseRole = i < 3 ? 'inside' : i < 6 ? 'guard' : 'scout';
        const dist = role === 'inside' ? rand(45, baseR * 0.55) : role === 'guard' ? rand(baseR * 0.95, baseR * 1.2) : rand(baseR * 1.35, baseR * 1.65);
        spawnPost(i === 0 ? 'alienbrute' : 'alien', role, ec.x + Math.cos(a) * dist, ec.y + Math.sin(a) * dist, baseR);
      }
    } else if (ec.kind === 'wild') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const sx = ec.x + Math.cos(a) * rand(80, 155);
        const sy = ec.y + Math.sin(a) * rand(75, 135);
        if (w.isFree(sx, sy, 22)) this.enemies.push(makeEnemy(i === 0 ? 'bear' : i < 3 ? 'raptor' : 'wolf', sx, sy, false, sq));
      }
    } else if (ec.kind === 'cowboy') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const sx = ec.x + Math.cos(a) * rand(80, 150);
        const sy = ec.y + Math.sin(a) * rand(75, 130);
        if (w.isFree(sx, sy, 22)) this.enemies.push(makeEnemy(i === 0 ? 'sheriff' : 'cowboy', sx, sy, false, sq));
      }
    } else if (ec.kind === 'magic') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const sx = ec.x + Math.cos(a) * rand(80, 155);
        const sy = ec.y + Math.sin(a) * rand(75, 135);
        if (w.isFree(sx, sy, 22)) {
          const mt: EnemyType = i === 0 ? 'wizard' : i === 1 ? 'swordsman' : i % 2 === 0 ? 'witch' : 'wizard';
          this.enemies.push(makeEnemy(mt, sx, sy, false, sq));
        }
      }
    } else if (ec.kind === 'demon') {
      const isBossCamp = ec.name.includes('CITADEL');
      if (isBossCamp) this.enemies.push(makeEnemy('demon_king', ec.x, ec.y - 10, false, sq));
      const dCount = isBossCamp ? 10 : 6;
      for (let i = 0; i < dCount; i++) {
        const a = (i / dCount) * TAU;
        const sx = ec.x + Math.cos(a) * rand(90, 185);
        const sy = ec.y + Math.sin(a) * rand(85, 165);
        if (w.isFree(sx, sy, 24)) this.enemies.push(makeEnemy(i < 2 ? 'demon' : 'imp', sx, sy, false, sq));
      }
    } else {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const sx = ec.x + Math.cos(a) * rand(75, 170);
        const sy = ec.y + Math.sin(a) * rand(75, 155);
        if (w.isFree(sx, sy, 22)) this.enemies.push(makeEnemy(i === 0 ? 'brute' : i % 3 === 0 ? 'runner' : 'walker', sx, sy, false, sq));
      }
    }
  }

  private streamCampsAround(px: number, py: number, radius: number, force: boolean) {
    const r2 = radius * radius;
    const maxPerTick = force ? 20 : 6;
    const maxActiveEnemies = 1650;
    let spawned = 0;
    for (let i = 0; i < this.world.enemyCamps.length; i++) {
      if (spawned >= maxPerTick) break;
      if (!force && this.enemies.length >= maxActiveEnemies) break;
      const ec = this.world.enemyCamps[i];
      if (this.spawnedCampIds.has(ec.id)) continue;
      const dx = ec.x - px;
      const dy = ec.y - py;
      if (dx * dx + dy * dy <= r2) {
        this.spawnedCampIds.add(ec.id);
        this.spawnCampGarrison(ec, this.nextCampSquadId++);
        spawned++;
      }
    }
  }

  private findSafeSpotNear(wx: number, wy: number): { x: number; y: number } {
    const cx = clamp(wx, 240, MAP_W - 240);
    const cy = clamp(wy, 240, MAP_H - 240);
    if (this.world.isFree(cx, cy, 24)) return { x: cx, y: cy };
    for (let r = 40; r <= 420; r += 40) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const tx = clamp(cx + Math.cos(a) * r, 240, MAP_W - 240);
        const ty = clamp(cy + Math.sin(a) * r, 240, MAP_H - 240);
        if (this.world.isFree(tx, ty, 24)) return { x: tx, y: ty };
      }
    }
    return { x: cx, y: cy };
  }

  private tryGlobeTeleport(sx: number, sy: number) {
    if (this.player.dead) return;
    const u = Math.max(0.01, this.H / 900);
    const lw = this.W / u;
    const lh = 900;
    const pt = screenToWorldOnGlobe(this.globe, sx / u, sy / u, lw, lh);
    if (!pt) return;
    this.teleportTo(pt.x, pt.y);
  }

  teleportTo(wx: number, wy: number) {
    const p = this.player;
    const dest = this.findSafeSpotNear(wx, wy);
    p.x = dest.x;
    p.y = dest.y;
    p.vx = 0;
    p.vy = 0;
    this.cam.x = p.x;
    this.cam.y = p.y;
    this.mapOpen = false;
    this.canvas.style.cursor = '';
    this.globe.dragging = false;
    this.globeDragged = false;

    // Bring hired following guild squadmates along in tight formation
    let fi = 0;
    for (const e of this.enemies) {
      if (e.following && !e.dead) {
        const a = (fi / 4) * TAU;
        const spot = this.findSafeSpotNear(p.x + Math.cos(a) * 58, p.y + Math.sin(a) * 58);
        e.x = spot.x;
        e.y = spot.y;
        e.kx = 0;
        e.ky = 0;
        fi++;
      }
    }

    this.fx.push({ kind: 'ring', x: p.x, y: p.y, z: 0, vx: 0, vy: 0, vz: 0, r: 16, life: 0.45, max: 0.45, rot: 0 });
    this.noise(p.x, p.y, 460, 'rgba(56,189,248,0.85)', 'WARP');
    this.sfx.perfect();
    this.floater('TELEPORTED!', `${Math.round(p.x / 10)}m · ${Math.round(p.y / 10)}m`, '#38bdf8');
    this.streamCampsAround(p.x, p.y, 2600, true);
  }

  private updateAllyCamps(dt: number) {
    const p = this.player;
    if (p.dead) return;
    const recruitCost = 500;
    const guilds: Array<{ name: string; types: EnemyType[] }> = [
      { name: 'ANCIENT KNIGHTS', types: ['knight', 'footman', 'archer', 'xbow'] },
      { name: 'MODERN SQUAD', types: ['enforcer', 'gunman', 'gunman', 'gunman'] },
      { name: 'IRON GUARD', types: ['axis_officer', 'axis_heavy', 'axis_soldier', 'axis_soldier'] },
      { name: 'FRONTIER COWBOYS', types: ['sheriff', 'cowboy', 'cowboy', 'cowboy'] },
      { name: 'ARCANE ORDER', types: ['wizard', 'swordsman', 'witch', 'witch'] },
      { name: 'ALIEN MERCENARIES', types: ['alienbrute', 'alien', 'alien', 'alien'] },
      { name: 'GREEN LEGION', types: ['ally_heavy', 'ally_soldier', 'ally_soldier', 'ally_soldier'] },
    ];
    for (const camp of this.world.allyCamps) {
      if (camp.activated) continue;
      const d = Math.hypot(p.x - camp.beaconX, p.y - camp.beaconY);
      if (d <= camp.beaconR && this.money >= recruitCost) {
        camp.progress = Math.min(1, camp.progress + dt / 1.15);
        if (camp.progress >= 1) {
          camp.activated = true;
          this.money -= recruitCost;
          const guild = pick(guilds);
          let recruited = 0;
          let slot = this.alliesFollowing;
          const offsets: Array<[number, number]> = [
            [-58, -38],
            [56, -32],
            [-54, 62],
            [58, 64],
          ];
          guild.types.forEach((t, idx) => {
            const [ox, oy] = offsets[idx % offsets.length];
            const ux = camp.beaconX + ox;
            const uy = camp.beaconY + oy;
            if (!this.world.isFree(ux, uy, 18)) return;
            const ally = makeEnemy(t, ux, uy, false, camp.squadId);
            ally.faction = 'ally';
            ally.allyCampId = camp.id;
            ally.followSlot = slot++;
            ally.following = true;
            ally.aggro = false;
            this.enemies.push(ally);
            recruited++;
          });
          p.hp = Math.min(p.maxHp, p.hp + 20);
          this.sfx.perfect();
          this.noise(camp.beaconX, camp.beaconY, 420, 'rgba(52,245,168,0.85)', 'SQUAD');
          this.pushFeed(`${camp.name}: HIRED ${guild.name} (+${recruited})`, '#34f5a8');
          this.floater(`${guild.name} HIRED!`, `-$${recruitCost} · +${recruited} FOLLOWING · +20 HP`, '#34f5a8');
        }
      } else {
        camp.progress = Math.max(0, camp.progress - dt * 0.6);
      }
    }
  }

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
    if (this.mapOpen) updateGlobe(this.globe, rdt);

    if (dt > 0) {
      this.time += dt;
      if (this.status === 'playing') this.playTime += rdt;
      this.rebuildEntityGrid();
      this.updatePlayer(dt);
      // Only simulate enemies inside the active combat range around the player.
      // Distant enemies stay dormant (no fighting, no AI queries) until the player moves into range.
      const px = p.x;
      const py = p.y;
      const activeRange = 1050;
      const activeRange2 = activeRange * activeRange;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - px;
        const dy = e.y - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < activeRange2 || (e.faction === 'ally' && e.following)) {
          updateEnemy(this, e, dt);
        } else if (e.aimLine > 0 || e.state === 'windup' || e.state === 'strike') {
          e.aimLine = 0;
          e.state = 'idle';
          e.move = 0;
        }
      }
      for (const c of this.corpses) if (c.deadT < 40) updateCorpse(this, c, dt);
      this.updateBullets(dt);
      this.updateEnemyBullets(dt);
      this.updateBombs(dt);
      this.updateZones(dt);
      this.updatePickups(dt);
      this.updateDayCycle(dt);
      this.updateSpawns(dt);
      this.updateTerritories(dt);
      this.updateCountries(dt);
      this.updateAllyCamps(dt);
      this.campStreamT -= dt;
      if (this.campStreamT <= 0) {
        this.campStreamT = 0.4;
        this.streamCampsAround(p.x, p.y, 2300, false);
      }
      this.updateAlarms(dt);
      this.playerNoise = Math.max(0, this.playerNoise - dt * 0.85);
      if (this.playerNoise < 0.05) this.playerNoiseR = 0;
      // trail fade
      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].t -= dt;
        if (this.trail[i].t <= 0) this.trail.splice(i, 1);
      }
      for (let i = this.soundRings.length - 1; i >= 0; i--) {
        const sr = this.soundRings[i];
        sr.t += dt;
        sr.r = lerp(18, sr.maxR, clamp(sr.t / sr.maxT, 0, 1));
        if (sr.t >= sr.maxT) this.soundRings.splice(i, 1);
      }
      for (let i = this.explosions.length - 1; i >= 0; i--) {
        const ex = this.explosions[i];
        ex.t += dt;
        if (ex.t >= ex.dur) this.explosions.splice(i, 1);
      }
    }
    // fx, blood, bone shards, skeleton flashes & severed parts continue during hit-stop!
    this.blood.update(fxDt);
    this.updateParts(fxDt);
    this.updateBoneShards(fxDt);
    for (let i = this.skelFlashes.length - 1; i >= 0; i--) {
      this.skelFlashes[i].t += rdt;
      if (this.skelFlashes[i].t >= this.skelFlashes[i].max) this.skelFlashes.splice(i, 1);
    }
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
      if (this.deadDelay > 2.6) {
        this.respawnRandom = true;
        this.setStatus('dead');
      }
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
    if (this.jetpackOn) {
      p.z = Math.min(220, p.z + (220 - p.z) * Math.min(1, dt * 4.5) + 45 * dt);
    } else if (p.z > 0) {
      p.z = Math.max(0, p.z - Math.max(140, p.z * 3.2) * dt);
    }
    if (p.staminaDelay > 0) p.staminaDelay -= dt;
    else p.stamina = Math.min(p.maxStamina, p.stamina + (p.exhausted ? 16 : 30) * dt);
    if (p.exhausted && p.stamina > 30) p.exhausted = false;

    // mouse / FPS / 3D aim
    if (this.isLookAim) {
      this.fpsRoll *= Math.exp(-9 * dt);
      if (!p.frozen) {
        if (this.kd('ArrowLeft')) p.ang -= 2.4 * dt;
        if (this.kd('ArrowRight')) p.ang += 2.4 * dt;
      }
      p.aim = p.ang;
      p.headAng = p.ang;
      this.mouseWorld.x = p.x + Math.cos(p.ang) * 200;
      this.mouseWorld.y = p.y + Math.sin(p.ang) * 200;
    } else if (this.threeMode && this.threeRenderer) {
      const ndcX = (this.mouse.x / Math.max(1, this.W)) * 2 - 1;
      const ndcY = -((this.mouse.y / Math.max(1, this.H)) * 2 - 1);
      const hit = this.threeRenderer.screenToWorldXZ(ndcX, ndcY);
      if (hit) {
        this.mouseWorld.x = hit.x;
        this.mouseWorld.y = hit.y;
        p.aim = Math.atan2(hit.y - p.y, hit.x - p.x);
      }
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
    if (this.isLookAim) {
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
      if (!this.isLookAim) {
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
          this.noise(p.x, p.y, 320, 'rgba(200,220,255,0.35)', undefined, true);
        } else this.noise(p.x, p.y, 120, 'rgba(200,220,255,0.2)', undefined, true);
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
      if (this.bombEquipped) {
        if (p.atkBuf > 0) {
          p.atkBuf = 0;
          this.throwBomb(this.selectedBomb);
        }
      } else if (curSpec.melee) this.updateMelee(dt);
      else if ((p.atkBuf > 0 || (curSpec.auto && this.mouseDown[0])) && p.fireCD <= 0 && p.reloadT <= 0) this.fire();
    }
    if (!this.bombEquipped && !curSpec.melee && p.mag[p.weapon] <= 0 && p.res[p.weapon] > 0 && p.reloadT <= 0) this.startReload();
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
          if (e.following || p.atkHit.has(e.id)) continue;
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
          this.blood.spray({ x: tipx, y: tipy, z: 18, ang: dirT, spread: 0.2, n: 3, v0: 180, v1: 420, r0: 0.8, r1: 2.4, vz0: 0, vz1: 60, kind: this.lastBladeBlood });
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
      if (e.following || p.atkHit.has(e.id)) continue;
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
    const m = this.playerMuzzleWorld();
    const mx = m.x;
    const my = m.y;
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
    this.noise(p.x, p.y, spec.noise, 'rgba(255,215,110,0.6)', 'GUNSHOT', true);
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
          if ((o.kind === 'barrel' && o.c1 === '#8a2f27') || o.kind === 'pump') {
            this.explodeBarrel(o);
            break;
          }
          if ((o.kind === 'car' || o.kind === 'siren') && o.alarmArmed) {
            this.triggerAlarm(o);
          }
          for (let k = 0; k < 4; k++) {
            const sa = Math.atan2(-b.vy, -b.vx) + rand(-1, 1);
            this.fx.push({ kind: 'spark', x: b.x, y: b.y, z: 0, vx: Math.cos(sa) * rand(100, 300), vy: Math.sin(sa) * rand(100, 300), vz: 0, r: 1, life: rand(0.08, 0.2), max: 0.2, rot: 0 });
          }
          this.sfx.step(0.5, 2);
          break;
        }
        const near = this.queryEnemies(b.x, b.y, 40, this.entBulletBuf);
        for (let ei = 0; ei < near.length; ei++) {
          const e = near[ei];
          if (e.following || b.hitIds.has(e.id)) continue;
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
            // Arcane Fire Staff explodes in a blazing magic fireball blast!
            if (b.weapon === 8) {
              this.explosions.push({ x: b.x, y: b.y, scale: 0.9, t: 0, dur: 0.45 });
              this.zones.push({ kind: 'fire', x: b.x, y: b.y, r: 68, life: 2.8, maxLife: 2.8, burnTick: 0.2 });
              this.sfx.fireballCast(0.75, this.panFor(b.x));
              const splash = this.queryEnemies(b.x, b.y, 105, this.noiseBuf);
              for (let k = 0; k < splash.length; k++) {
                const se = splash[k];
                if (se.id === e.id || se.dead || se.following) continue;
                this.hurtEnemy(se, 55, Math.atan2(se.y - b.y, se.x - b.x), 'bullet', se.x, se.y, true);
              }
            }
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
  hurtEnemy(
    e: Enemy,
    dmg: number,
    dir: number,
    src: 'slash' | 'heavy' | 'bullet' | 'shotgun' | 'sniper',
    hx: number,
    hy: number,
    fromPlayer = true,
    byZombie = false,
    fromAlly = false,
  ) {
    if (e.following && (fromPlayer || fromAlly)) return;
    const p = this.player;
    const onScreen = Math.hypot(p.x - e.x, p.y - e.y) < 1350;
    // Shieldbearer frontal block! (blocks 82% damage from frontal 125° cone with iron sparks & real clang SFX!)
    if (e.hasShield && !e.lost.armL && Math.abs(angDiff(dir + Math.PI, e.ang)) < 1.1 && src !== 'sniper') {
      dmg *= 0.18;
      e.blockT = 0.24;
      if (onScreen) {
        const sx = e.x + Math.cos(e.ang) * 14;
        const sy = e.y + Math.sin(e.ang) * 14;
        for (let i = 0; i < 6; i++) {
          const sa = dir + Math.PI + rand(-0.7, 0.7);
          this.fx.push({ kind: 'spark', x: sx, y: sy, z: 16, vx: Math.cos(sa) * rand(140, 320), vy: Math.sin(sa) * rand(140, 320), vz: rand(40, 120), r: 1.5, life: rand(0.08, 0.2), max: 0.2, rot: 0 });
        }
        const v = this.volFor(sx, sy);
        if (fromPlayer || v > 0.1) this.sfx.shieldClang(fromPlayer ? 1 : v * 0.8, this.panFor(sx));
      }
      if (fromPlayer && e.hp - dmg > 0) {
        e.hp -= dmg;
        e.kx += Math.cos(dir) * 140;
        e.ky += Math.sin(dir) * 140;
        this.floater('BLOCKED!', 'FLANK THE SHIELD!', '#9fe7ff');
        return;
      }
    }
    // Titan NAPE WEAK-POINT hit! (2.5x damage when striking from behind the neck!)
    if (e.faction === 'titan' && Math.abs(angDiff(dir, e.ang)) < 1.15) {
      dmg *= 2.5;
      if (fromPlayer && onScreen) {
        this.floater('NAPE CRIT! 2.5x', 'STEAMING SEVER!', '#ffd28a');
        this.dust(hx, hy, 7, 160);
      }
    }
    const kill = e.hp - dmg <= 0;
    e.hp -= dmg;
    e.flash = 1;
    e.headSnap = 1;
    e.snapDir = Math.random() < 0.5 ? -1 : 1;
    if (!e.aggro && fromPlayer) {
      e.aggro = true;
      e.tx = p.x;
      e.ty = p.y;
    }
    // Base-defense alarm: attacking a base soldier/knight/alien rallies inside & perimeter defenders to sally out!
    if (isBaseHoldingFaction(e.faction) && !e.following) {
      const threatX = fromPlayer ? p.x : hx - Math.cos(dir) * 180;
      const threatY = fromPlayer ? p.y : hy - Math.sin(dir) * 180;
      this.alertBaseDefenders(e, threatX, threatY);
    }
    const isGun = src === 'bullet' || src === 'shotgun' || src === 'sniper';
    const resist =
      e.type === 'titan_colossus'
        ? 0.12
        : e.faction === 'titan'
          ? 0.24
          : e.type === 'brute'
            ? 0.35
            : e.type === 'enforcer' || e.type === 'knight'
              ? 0.6
              : 1;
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
    // Off-screen fights resolve instantly without blowing up particle/SFX budgets (60 FPS smooth!)
    if (!onScreen) {
      if (kill) {
        if (byZombie && e.faction !== 'zombie' && !e.lost.head) turnIntoZombie(this, e);
        else this.killEnemy(e, dir, fromPlayer, fromAlly);
      }
      return;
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
    // Deep torso slash exposes real curved white ribs & sternum!
    if ((src === 'slash' || src === 'heavy' || src === 'shotgun') && Math.abs(ly) < 7) {
      e.chestOpen = true;
    }

    // --- blood: PURPLE for zombies, NEON GREEN for aliens, CRIMSON RED for humans/animals/dinos!
    const bk = bloodKindFor(e.faction);
    if (fromPlayer && !isGun) this.lastBladeBlood = bk;
    const bp = pw * (fromPlayer ? 1 : 0.68);
    this.blood.spray({ x: hx, y: hy, z: 20, ang: dir, spread: 0.5, n: 32 * bp, v0: 140, v1: 580, r0: 0.9, r1: 3.6, vz0: 20, vz1: 170, kind: bk });
    this.blood.spray({ x: hx, y: hy, z: 22, ang: dir, spread: 0.7, n: 3 * bp, v0: 60, v1: 260, r0: 3.6, r1: 5.6, vz0: 40, vz1: 190, pow: 1, kind: bk });
    this.blood.spray({ x: hx, y: hy, z: 20, ang: dir + Math.PI, spread: 0.9, n: 9 * bp, v0: 60, v1: 280, r0: 0.8, r1: 2.7, vz0: 10, vz1: 120, kind: bk });
    this.blood.mist(hx, hy, 20, dir, 14 * bp, bk);
    this.blood.groundSplat(e.x + Math.cos(dir) * 10, e.y + Math.sin(dir) * 10, dir, 0.9 * bp, bk);
    if (isGun) {
      const exitMul = src === 'sniper' ? 1.7 : src === 'shotgun' ? 0.85 : 1;
      this.blood.spray({ x: e.x + Math.cos(dir) * e.r, y: e.y + Math.sin(dir) * e.r, z: 18, ang: dir, spread: 0.34, n: 30 * exitMul * (fromPlayer ? 1 : 0.65), v0: 300, v1: 940, r0: 1, r1: 3.5, vz0: 10, vz1: 140, kind: bk });
      this.blood.groundSplat(e.x + Math.cos(dir) * 44, e.y + Math.sin(dir) * 44, dir, 1.0 * exitMul, bk);
    }
    const pan = this.panFor(hx);
    const vol = this.volFor(hx, hy);
    if (fromPlayer) {
      const pd = Math.hypot(p.x - hx, p.y - hy);
      if (!isGun && pd < 120) {
        p.bloodiness = Math.min(1, p.bloodiness + 0.08);
        if (p.stains.length < 12) p.stains.push({ x: rand(-4, 5), y: rand(-12, 12), r: rand(1.8, 4) });
      }
      if (isGun) this.sfx.bulletHit(pan);
      else this.sfx.hitFlesh(src === 'heavy' ? 1.3 : 1, pan);

      this.hitmarkerT = kill ? 0.24 : 0.14;
      this.hitmarkerKill = kill;
      this.hitStop = Math.max(this.hitStop, kill ? 0.1 : src === 'heavy' || src === 'sniper' ? 0.085 : src === 'shotgun' ? 0.04 : src === 'bullet' ? 0.025 : 0.06);
      this.shake(kill ? 13 : src === 'heavy' || src === 'sniper' ? 12 : src === 'shotgun' ? 7 : src === 'bullet' ? 4.5 : 8, dir);
      this.flashScreen = Math.max(this.flashScreen, kill || src === 'heavy' || src === 'sniper' ? 0.35 : 0.15);
      if (src === 'heavy' || src === 'sniper' || kill) this.cam.zoom = Math.min(1.08, this.cam.zoom + 0.015);
    } else if (vol > 0.14) {
      if (isGun) this.sfx.bulletHit(pan);
      else this.sfx.hitFlesh(0.55 * vol, pan);
    }

    // Only human factions (modern/ancient/raider/axis) turn into zombies on zombie kill!
    if (kill && byZombie && (e.faction === 'modern' || e.faction === 'ancient' || e.faction === 'raider' || e.faction === 'axis') && !e.lost.head) {
      turnIntoZombie(this, e);
      return;
    }

    // ANGLE & IMPACT DRIVEN ANATOMICAL DISMEMBERMENT!
    this.tryDismember(e, dir, src, kill, hx, hy, fromPlayer);

    if (kill) this.killEnemy(e, dir, fromPlayer, fromAlly);
  }

  private tryDismember(
    e: Enemy,
    dir: number,
    src: 'slash' | 'heavy' | 'bullet' | 'shotgun' | 'sniper',
    kill: boolean,
    hx: number,
    hy: number,
    fromPlayer = true,
  ) {
    const l = e.lost;
    const rx = hx - e.x;
    const ry = hy - e.y;
    const sideDot = -rx * Math.sin(e.ang) + ry * Math.cos(e.ang);
    const preferRight = sideDot >= 0;
    const relAng = angDiff(dir, e.ang);
    const lateralSweep = Math.abs(Math.sin(relAng)); // 1 = clean side cleave across spine/neck/waist!
    const distalCut = isDistalStrike(src, rx, ry, e.r);
    const cutAng = dir - e.ang;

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
      if (fromPlayer) this.hitmarkerKill = true;
      if (src === 'sniper' || (src === 'shotgun' && Math.random() < 0.65)) {
        // High-energy skull shatter or lumbar bisection!
        if (!l.head && Math.random() < 0.68) {
          this.severLimb(e, 'head', dir, 1.5, 'skull', cutAng, fromPlayer);
          const arm = pickSideArm();
          if (arm && Math.random() < 0.55) this.severLimb(e, arm, dir + rand(-0.4, 0.4), 1.25, limbToCutPlane(arm, distalCut), cutAng, fromPlayer);
        } else if (!l.bisected) {
          this.severLimb(e, 'torso', dir, 1.45, 'lumbar', cutAng, fromPlayer);
        }
      } else if (lateralSweep > 0.62 && (src === 'slash' || src === 'heavy')) {
        // Clean horizontal/oblique blade sweep -> cervical decapitation or lumbar bisection!
        if (!l.head && Math.random() < 0.62) {
          this.severLimb(e, 'head', dir, 1.35, 'cervical', cutAng, fromPlayer);
        } else if (!l.bisected) {
          this.severLimb(e, 'torso', dir, 1.35, 'lumbar', cutAng, fromPlayer);
        }
      } else {
        const limb = pickSideArm() ?? pickSideLeg();
        if (limb) this.severLimb(e, limb, dir, 1.2, limbToCutPlane(limb, distalCut), cutAng, fromPlayer);
        else if (!l.head) this.severLimb(e, 'head', dir, 1.2, 'cervical', cutAng, fromPlayer);
      }
      return;
    }

    // Non-lethal impact: sever limbs according to strike angle (even zombie attacks on soldiers!)
    if (!fromPlayer && Math.random() > 0.24) return;
    const arm = pickSideArm();
    const leg = pickSideLeg();
    if (src === 'slash' || src === 'heavy' || src === 'sniper') {
      const chosen = !fromPlayer ? arm ?? leg : lateralSweep < 0.48 && leg ? leg : arm ?? leg;
      if (chosen) {
        this.severLimb(e, chosen, dir, src === 'heavy' || src === 'sniper' ? 1.25 : 1.08, limbToCutPlane(chosen, distalCut), cutAng, fromPlayer);
        if (fromPlayer) this.hitmarkerKill = true;
      }
    } else if (src === 'shotgun' || src === 'bullet') {
      const chosen = arm ?? leg;
      if (chosen && Math.random() < (fromPlayer ? 0.62 : 0.3)) {
        this.severLimb(e, chosen, dir, src === 'shotgun' ? 1.28 : 1.05, limbToCutPlane(chosen, distalCut), cutAng, fromPlayer);
        if (fromPlayer) this.hitmarkerKill = true;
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
    const ang = this.isLookAim ? p.ang : p.aim;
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
        if (e.following || hitSet.has(e.id)) continue;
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
    this.noise(bx, by, 2100, 'rgba(255,140,40,0.9)', 'EXPLOSION');
    this.explosions.push({ x: bx, y: by, scale: o.kind === 'pump' ? 2.5 : 1.9, t: 0, dur: 0.72 });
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
      if (no !== o && no.solid && ((no.kind === 'barrel' && no.c1 === '#8a2f27') || no.kind === 'pump') && Math.hypot(no.x - bx, no.y - by) < 185) {
        this.explodeBarrel(no);
      }
      if (no.solid && (no.kind === 'car' || no.kind === 'siren') && no.alarmArmed && Math.hypot(no.x - bx, no.y - by) < 320) {
        this.triggerAlarm(no);
      }
    }
    this.floater('BOOM!', o.kind === 'pump' ? 'GAS PUMP DETONATED' : 'FUEL BARREL DETONATED', '#ff9030');
  }

  private severLimb(
    e: Enemy,
    kind: LimbKind,
    dir: number,
    force: number,
    cutPlane: CutPlane = limbToCutPlane(kind, false),
    cutAng = 0,
    fromPlayer = true,
  ) {
    const l = e.lost;
    if (kind === 'head') {
      if (l.head) return;
      l.head = true;
      l.headCut = cutPlane;
    } else if (kind === 'armL') {
      if (l.armL) return;
      l.armL = true;
      l.armLCut = cutPlane;
    } else if (kind === 'armR') {
      if (l.armR) return;
      l.armR = true;
      l.armRCut = cutPlane;
    } else if (kind === 'legL') {
      if (l.legL || l.bisected) return;
      l.legL = true;
      l.legLCut = cutPlane;
      if (e.faction === 'zombie') e.crawling = true;
    } else if (kind === 'legR') {
      if (l.legR || l.bisected) return;
      l.legR = true;
      l.legRCut = cutPlane;
      if (e.faction === 'zombie') e.crawling = true;
    } else if (kind === 'torso') {
      if (l.bisected) return;
      l.bisected = true;
    }

    const bk = bloodKindFor(e.faction);
    const a = dir + rand(-0.38, 0.38);
    const sp = (kind === 'torso' ? rand(95, 165) : rand(170, 320)) * force;
    const z0 = kind === 'head' ? 28 : kind === 'armL' || kind === 'armR' ? 21 : kind === 'torso' ? 12 : 8;
    const vz = (kind === 'torso' ? rand(110, 175) : rand(180, 310)) * force;
    this.parts.push({
      kind,
      cutPlane,
      cutAng,
      bloodKind: bk,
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

    // Anatomical bone shards (strictly tagged with victim's exact blood color!)
    spawnBoneShards(this.boneShards, e.x, e.y, z0, dir, cutPlane, force, bk);

    // Dramatic 0.11s X-ray human bone shatter flash on critical dismemberments!
    if (fromPlayer || cutPlane === 'skull' || cutPlane === 'cervical' || cutPlane === 'lumbar') {
      this.skelFlashes.push({
        x: e.x,
        y: e.y,
        ang: e.ang,
        scale: e.look.scale,
        cutPlane,
        cutAngle: cutAng,
        side: kind === 'armL' || kind === 'legL' ? -1 : kind === 'armR' || kind === 'legR' ? 1 : 0,
        t: 0,
        max: cutPlane === 'skull' || cutPlane === 'lumbar' ? 0.18 : 0.12,
      });
    }

    // gushing arterial fountain from severed socket! (exact faction color: red/yellow/purple/green!)
    const jointX = kind === 'head' ? 5 : kind === 'torso' ? -5 : 1;
    const jointY = kind === 'armL' ? -11 : kind === 'armR' ? 11 : kind === 'legL' ? -6 : kind === 'legR' ? 6 : 0;
    const wt = rand(3.2, 5.4);
    if (e.wounds.length < 7) e.wounds.push({ x: jointX, y: jointY, t: wt, total: wt, beat: 0.05, power: kind === 'head' || kind === 'torso' ? 1.85 : 1.45 });
    const count = kind === 'head' || kind === 'torso' ? 58 : 34;
    this.blood.spray({ x: e.x, y: e.y, z: z0, ang: dir, spread: 0.85, n: count, v0: 140, v1: 580, r0: 1.0, r1: 4.4, vz0: 50, vz1: 240, kind: bk });
    this.blood.mist(e.x, e.y, z0, dir, kind === 'head' || kind === 'torso' ? 24 : 12, bk);
    this.blood.groundSplat(e.x, e.y, dir, kind === 'head' || kind === 'torso' ? 1.35 : 0.9, bk);
    const v = this.volFor(e.x, e.y);
    if (fromPlayer || v > 0.12) {
      this.sfx.sever(kind, this.panFor(e.x));
    }
    if (fromPlayer) {
      this.shake(kind === 'head' || kind === 'torso' ? 15 : 10, dir);
      this.hitStop = Math.max(this.hitStop, kind === 'head' || kind === 'torso' ? 0.14 : 0.08);
      const sub = boneLabel(cutPlane);
      if (kind === 'head') this.floater(cutPlane === 'skull' ? 'SKULL SHATTERED' : 'DECAPITATED', sub, '#ff4a4a');
      else if (kind === 'torso') this.floater('BISECTED', sub, '#ff3838');
      else if (kind === 'armR' && e.faction !== 'zombie' && e.weapon !== 'none') this.floater('DISARMED!', sub, '#ffb84d');
      else if (kind === 'armL' || kind === 'armR') this.floater('DISMEMBERED', sub, '#ff8060');
      else this.floater('CRIPPLED', sub, '#ff9860');
    }
  }

  private updateBoneShards(dt: number) {
    for (let i = this.boneShards.length - 1; i >= 0; i--) {
      const b = this.boneShards[i];
      if (b.settled) {
        b.life -= dt;
        if (b.life <= 0) this.boneShards.splice(i, 1);
        continue;
      }
      b.vz -= 960 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.ang += b.vAng * dt;
      if (this.world.solidAt(b.x, b.y)) {
        b.vx *= -0.45;
        b.vy *= -0.45;
      }
      if (b.z <= 0) {
        b.z = 0;
        if (Math.abs(b.vz) > 75 && b.bounced < 3) {
          b.bounced++;
          b.vz = -b.vz * 0.38;
          b.vx *= 0.6;
          b.vy *= 0.6;
          b.vAng *= 0.65;
          this.blood.drip(b.x, b.y, 4, b.bloodKind);
        } else {
          b.vz = 0;
          b.vx *= Math.exp(-7 * dt);
          b.vy *= Math.exp(-7 * dt);
          b.vAng *= Math.exp(-7 * dt);
          if (Math.hypot(b.vx, b.vy) < 16) b.settled = true;
        }
      }
    }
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
        this.blood.groundSplat(pt.x, pt.y, Math.atan2(pt.vy, pt.vx), 0.35, pt.bloodKind);
      }

      // trail blood droplets while flying through the air (exact limb blood color!)
      pt.bleedT -= dt;
      if (pt.bleedT <= 0 && (pt.z > 2 || Math.hypot(pt.vx, pt.vy) > 40)) {
        pt.bleedT = pt.z > 2 ? 0.045 : 0.08;
        this.blood.drip(pt.x, pt.y, Math.max(2, pt.z), pt.bloodKind);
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
          this.blood.groundSplat(pt.x, pt.y, Math.atan2(pt.vy, pt.vx), 0.45, pt.bloodKind);
          this.sfx.gibBounce(clamp(speed / 260, 0.25, 0.9) * this.volFor(pt.x, pt.y), this.panFor(pt.x));
        } else {
          pt.vz = 0;
          pt.vx *= Math.exp(-6.5 * dt);
          pt.vy *= Math.exp(-6.5 * dt);
          pt.vAng *= Math.exp(-7 * dt);
          if (speed > 20) this.blood.smear(ox, oy, pt.x, pt.y, 4.2, 0.72, 0.8, pt.bloodKind);
          else {
            pt.settled = true;
            this.blood.addPool(pt.x, pt.y, pt.kind === 'torso' ? 0.9 : 0.45, false, pt.bloodKind);
          }
        }
      }
    }
  }

  private killBounty(e: Enemy): number {
    return e.type === 'titan_colossus'
      ? 3000
      : e.faction === 'titan'
        ? 950
        : e.type === 'trex'
          ? 1500
      : e.type === 'knight' || e.type === 'axis_officer' || e.type === 'bear' || e.type === 'alienbrute'
        ? 450
        : e.type === 'brute' || e.type === 'enforcer' || e.type === 'axis_heavy' || e.type === 'shield' || e.type === 'xbow' || e.type === 'raptor' || e.type === 'alien'
          ? 300
          : e.faction === 'zombie' || e.type === 'wolf'
            ? 100
            : 175;
  }

  private killEnemy(e: Enemy, dir: number, fromPlayer = true, fromAlly = false) {
    const idx = this.enemies.indexOf(e);
    if (idx >= 0) this.enemies.splice(idx, 1);
    e.dead = true;
    e.deadT = 0;
    if (this.factionReserves[e.faction] > 0) this.factionReserves[e.faction]--;
    e.deadAng = dir + rand(-0.4, 0.4);
    e.state = 'idle';
    if (fromPlayer) {
      this.kills++;
      this.streak++;
      this.streakT = 4.2;
      const bounty = this.killBounty(e);
      this.money += bounty;
      if (this.streak === 2) this.floater('DOUBLE KILL', `+$${bounty} · 2X STREAK`, '#ffd37a');
      else if (this.streak === 3) this.floater('TRIPLE KILL', `+$${bounty} · +STAMINA`, '#ff9b42');
      else if (this.streak === 5) this.floater('BLOODBATH!', `+$${bounty} · 5X RAMPAGE`, '#ff3b3b');
      else if (this.streak >= 8 && this.streak % 3 === 2) this.floater(`${this.streak}X GODLIKE!`, `+$${bounty} · UNSTOPPABLE`, '#ff2868');
      if (this.streak >= 3) this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 18);
    } else if (fromAlly) {
      const bounty = this.killBounty(e);
      this.money += bounty;
      if (Math.hypot(this.player.x - e.x, this.player.y - e.y) < 1350) {
        this.pushFeed(`ALLY KILL +$${bounty}`, '#34f5a8');
      }
      if (e.faction === 'zombie') this.soldierKills++;
    } else if (e.faction === 'zombie') {
      this.soldierKills++;
    }
    // guaranteed second wound at the neck
    if (e.wounds.length < 5) {
      const t = rand(3, 5);
      e.wounds.push({ x: 6, y: rand(-3, 3), t, total: t, beat: 0.1, power: 1.5 });
    }
    // big burst (purple pool for zombies, neon green for aliens, red for humans/animals/dinos!)
    const bk = bloodKindFor(e.faction);
    this.blood.spray({ x: e.x, y: e.y, z: 22, ang: dir, spread: 0.9, n: 55, v0: 120, v1: 520, r0: 1, r1: 4.2, vz0: 40, vz1: 220, kind: bk });
    this.blood.spray({ x: e.x, y: e.y, z: 26, ang: dir, spread: 1.2, n: 5, v0: 40, v1: 220, r0: 4, r1: 6, vz0: 60, vz1: 240, pow: 1, kind: bk });
    this.blood.addPool(e.x, e.y, e.type === 'brute' || e.type === 'trex' ? 1.9 : e.type === 'enforcer' || e.type === 'alienbrute' ? 1.4 : e.type === 'runner' ? 0.95 : 1.2, false, bk);
    const vol = this.volFor(e.x, e.y);
    if (fromPlayer || vol > 0.08) this.sfx.death(this.panFor(e.x), e.type === 'brute');
    this.corpses.push(e);
    if (this.corpses.length > 96) this.corpses.shift();
    // drops (soldiers & raiders drop generous ammo/medkits!)
    const r = Math.random();
    if (e.faction !== 'zombie') {
      if (r < 0.28) this.pickups.push({ x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), kind: Math.random() < 0.45 ? 'med' : 'bandage', t: 0 });
      else if (r < 0.72) this.pickups.push({ x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), kind: 'ammo', t: 0 });
    } else {
      if (r < 0.14) this.pickups.push({ x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), kind: Math.random() < 0.5 ? 'med' : 'bandage', t: 0 });
      else if (r < 0.34) this.pickups.push({ x: e.x + rand(-14, 14), y: e.y + rand(-14, 14), kind: 'ammo', t: 0 });
    }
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
        for (let wi = 1; wi < WEAPONS.length; wi++) {
          if (p.owned[wi]) p.res[wi] += WEAPONS[wi].pickupAmt;
        }
        p.reserve = p.res[p.weapon];
        this.floater('+AMMO PACK', 'ALL OWNED GUNS RESUPPLIED', '#ffd37a');
      }
      this.sfx.pickup();
      this.pickups.splice(i, 1);
    }
  }

  demonKingNova(dk: Enemy) {
    const v = this.volFor(dk.x, dk.y);
    if (v > 0.05) this.sfx.demonRoar(v, this.panFor(dk.x), true);
    this.shake(18);
    this.explosions.push({ x: dk.x, y: dk.y, scale: 1.5, t: 0, dur: 0.6 });
    this.zones.push({ kind: 'fire', x: dk.x, y: dk.y, r: 105, life: 3.6, maxLife: 3.6, burnTick: 0.22 });
    const count = 8;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + this.time * 0.4;
      this.enemyBullets.push({
        x: dk.x + Math.cos(a) * 32,
        y: dk.y + Math.sin(a) * 32,
        vx: Math.cos(a) * 520,
        vy: Math.sin(a) * 520,
        life: 1.25,
        dmg: 28,
        shooterId: dk.id,
        shooterFaction: dk.faction,
        fromPlayerProvoked: true,
        kind: 'fireball',
      });
    }
  }

  titanStomp(t: Enemy) {
    const isColossus = t.type === 'titan_colossus';
    const v = this.volFor(t.x, t.y);
    if (v > 0.05) this.sfx.dinoRoar(true, v * (isColossus ? 1.0 : 0.78), this.panFor(t.x));
    this.shake(isColossus ? 18 : 10);
    this.dust(t.x, t.y, isColossus ? 18 : 10, isColossus ? 210 : 140);
    // Rising hot steam smoke ring for the Colossal Titan stomp!
    if (isColossus) {
      this.zones.push({ kind: 'smoke', x: t.x, y: t.y, r: 125, life: 3.4, maxLife: 3.4, burnTick: 0.4 });
    }
    const stompR = isColossus ? 215 : 130;
    const p = this.player;
    if (!p.dead) {
      const pdx = p.x - t.x;
      const pdy = p.y - t.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd > 1 && pd < stompR && !this.rollIframes()) {
        const push = (1 - pd / stompR) * (isColossus ? 420 : 240);
        p.vx += (pdx / pd) * push;
        p.vy += (pdy / pd) * push;
      }
    }
  }

  fireEnemyBullet(e: Enemy) {
    const s = e.look.scale;
    const isBow = e.weapon === 'bow';
    const isXbow = e.weapon === 'xbow';
    const isPlasma = e.weapon === 'plasma' || e.weapon === 'plasmacannon';
    const isPlasmaHeavy = e.weapon === 'plasmacannon';
    const isRevolver = e.weapon === 'revolver';
    const isHex = e.weapon === 'hex';
    const isFireball = e.weapon === 'fireball';
    const isHellbolt = e.weapon === 'hellbolt';
    const barrelLen = isBow || isXbow ? 28 : isPlasma || isHex || isFireball ? 34 : e.weapon === 'pistol' || isRevolver ? 32 : 40;
    const mx = e.x + Math.cos(e.ang) * barrelLen * s;
    const my = e.y + Math.sin(e.ang) * barrelLen * s;
    const isShot = e.weapon === 'shotgun';
    const isRifle = e.weapon === 'rifle';
    const pellets = isPlasmaHeavy ? 3 : isShot ? 5 : isHex ? 2 : 1;
    const spread = isPlasmaHeavy ? 0.14 : isShot ? 0.19 : isHex ? 0.1 : isXbow ? 0.025 : isBow ? 0.045 : isPlasma ? 0.04 : isRifle ? 0.08 : 0.05;
    const spd = isFireball ? 640 : isHex ? 740 : isHellbolt ? 690 : isRevolver ? 960 : isPlasma ? 980 : isXbow ? 940 : isBow ? 760 : isShot ? 690 : isRifle ? 860 : 760;
    const kind: NonNullable<EnemyBullet['kind']> = isFireball
      ? 'fireball'
      : isHex
        ? 'hex'
        : isHellbolt
          ? 'hellbolt'
          : isPlasma
            ? 'plasma'
            : isXbow
              ? 'bolt'
              : isBow
                ? 'arrow'
                : 'bullet';
    for (let i = 0; i < pellets; i++) {
      const a = e.ang + rand(-spread, spread);
      this.enemyBullets.push({
        x: mx,
        y: my,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: isShot ? 0.5 : isBow || isXbow || isFireball ? 1.25 : 1.05,
        dmg: e.dmg,
        shooterId: e.id,
        shooterFaction: e.faction,
        fromPlayerProvoked: !e.following, // Only hired following guild squadmates never damage player!
        kind,
      });
    }
    const v = this.volFor(e.x, e.y);
    if (isFireball) {
      if (v > 0.05) this.sfx.fireballCast(v * 0.9, this.panFor(e.x));
      this.noise(e.x, e.y, 760, 'rgba(255,140,40,0.55)');
      return;
    }
    if (isHex) {
      if (v > 0.05) this.sfx.magicCast(v * 0.85, this.panFor(e.x));
      this.noise(e.x, e.y, 620, 'rgba(168,85,247,0.5)');
      return;
    }
    if (isHellbolt) {
      if (v > 0.05) this.sfx.fireballCast(v * 0.6, this.panFor(e.x));
      this.noise(e.x, e.y, 580, 'rgba(255,46,76,0.5)');
      return;
    }
    if (isBow || isXbow) {
      if (v > 0.05) this.sfx.bowShot(isXbow, v, this.panFor(e.x));
      this.noise(e.x, e.y, isXbow ? 320 : 210, 'rgba(200,240,180,0.35)');
      return;
    }
    if (isPlasma) {
      if (v > 0.05) this.sfx.alienLaser(isPlasmaHeavy, v, this.panFor(e.x));
      this.noise(e.x, e.y, isPlasmaHeavy ? 900 : 620, 'rgba(185,90,255,0.5)');
      return;
    }
    e.muzzleT = 0.08;
    if (v > 0.05) this.sfx.gun(isRevolver ? 'revolver' : isShot ? 'shotgun' : isRifle ? 'rifle' : 'pistol');
    this.noise(e.x, e.y, isShot ? 1050 : 880, 'rgba(130,225,255,0.45)');
    // muzzle spark & smoke
    for (let i = 0; i < (isShot ? 6 : 3); i++) {
      const sa = e.ang + rand(-0.45, 0.45);
      this.fx.push({ kind: 'spark', x: mx, y: my, z: 0, vx: Math.cos(sa) * rand(140, 320), vy: Math.sin(sa) * rand(140, 320), vz: 0, r: 1, life: rand(0.05, 0.12), max: 0.12, rot: 0 });
    }
    this.fx.push({ kind: 'smoke', x: mx, y: my, z: 0, vx: Math.cos(e.ang) * 35, vy: Math.sin(e.ang) * 35, vz: 0, r: 4, life: 0.45, max: 0.45, rot: 0 });
  }

  private updateEnemyBullets(dt: number) {
    const w = this.world;
    const p = this.player;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      let dead = b.life <= 0;
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 14));
      for (let s = 0; s < steps && !dead; s++) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;
        const o = w.solidAt(b.x, b.y);
        if (o && o.kind !== 'fence' && o.kind !== 'fire') {
          dead = true;
          if ((o.kind === 'car' || o.kind === 'siren') && o.alarmArmed && Math.random() < 0.25) {
            this.triggerAlarm(o);
          }
          if (o.kind === 'pump' && Math.random() < 0.35) {
            this.explodeBarrel(o);
            break;
          }
          for (let k = 0; k < 3; k++) {
            const sa = Math.atan2(-b.vy, -b.vx) + rand(-1, 1);
            this.fx.push({ kind: 'spark', x: b.x, y: b.y, z: 0, vx: Math.cos(sa) * rand(90, 220), vy: Math.sin(sa) * rand(90, 220), vz: 0, r: 1, life: rand(0.06, 0.16), max: 0.16, rot: 0 });
          }
          break;
        }
        // Fast O(1) spatial hash check against opposing NPCs (modern vs ancient vs zombies vs raiders!)
        const near = this.queryEnemies(b.x, b.y, 40, this.entBulletBuf);
        for (let ti = 0; ti < near.length; ti++) {
          const target = near[ti];
          if (target.id === b.shooterId || target.dead) continue;
          if (target.faction === b.shooterFaction) continue;
          if (Math.abs(target.x - b.x) > target.r + 5 || Math.abs(target.y - b.y) > target.r + 5) continue;
          if (Math.hypot(target.x - b.x, target.y - b.y) < target.r + 3) {
            dead = true;
            const ang = Math.atan2(b.vy, b.vx);
            const src = b.kind === 'bolt' ? 'sniper' : b.kind === 'arrow' ? 'slash' : 'bullet';
            this.hurtEnemy(target, b.dmg, ang, src, b.x, b.y, false, false, b.shooterFaction === 'ally');
            break;
          }
        }
        if (dead) break;
        // Player hit (only by hostile raiders or provoked soldiers!)
        if (b.fromPlayerProvoked && !p.dead && Math.hypot(p.x - b.x, p.y - b.y) < p.r + 4) {
          dead = true;
          const ang = Math.atan2(b.vy, b.vx);
          if (this.rollIframes()) {
            this.floater('DODGED!', 'BULLET GRAZED', '#9fe7ff');
            this.perfects++;
          } else {
            this.hurtPlayer(b.dmg, ang);
          }
          break;
        }
      }
      if (dead || b.x < 0 || b.y < 0 || b.x > MAP_W || b.y > MAP_H) {
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  private updateDayCycle(dt: number) {
    this.dayHour = (this.dayHour + (dt / DAY_CYCLE_SECS) * 24) % 24;
    this.dayInfo = computeDayInfo(this.dayHour);
    if (this.dayInfo.phase !== this.lastDayPhase) {
      this.lastDayPhase = this.dayInfo.phase;
      if (this.dayInfo.phase === 'morning') {
        this.pushFeed('MORNING: HUMANS & ALIENS SURGING', '#fbbf24');
        this.floater('MORNING · DAWN', 'HUMANS & ALIENS SURGING · ZOMBIES DORMANT', '#fbbf24');
      } else if (this.dayInfo.phase === 'day') {
        this.pushFeed('DAYTIME: ZOMBIES NON-ACTIVE', '#fde047');
        this.floater('DAYTIME', 'ZOMBIES NON-ACTIVE · SAFE TO ADVANCE', '#fde047');
      } else if (this.dayInfo.phase === 'dusk') {
        this.pushFeed('DUSK: ANIMALS STIRRING', '#fb923c');
        this.floater('DUSK · SUNSET', 'ANIMALS STIRRING · NIGHTFALL SOON', '#fb923c');
      } else {
        this.pushFeed('NIGHT: ZOMBIES & ANIMALS ACTIVE!', '#f87171');
        this.floater('NIGHTTIME', 'ZOMBIES & ANIMALS ACTIVE!', '#f87171');
      }
    }
  }

  private updateSpawns(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.player.dead) return;
    const di = this.dayInfo;
    this.spawnT =
      di.phase === 'morning'
        ? rand(4.8, 7.6)
        : di.phase === 'night'
          ? rand(6.2, 9.6)
          : rand(9, 13.5);
    const cap = 750 + Math.min(MAX_WORLD_POP - 750, Math.floor(this.time / 20));
    if (this.enemies.length >= cap) return;
    const n = di.phase === 'morning' ? 5 + Math.floor(Math.random() * 4) : 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const pt = this.world.randomFree(24, { x: this.player.x, y: this.player.y, d: 720 }, 1180);
      if (!pt) continue;
      let type: EnemyType;
      if (di.phase === 'morning' || di.phase === 'day') {
        // Morning & Day: boosted human & alien births, no zombie spawns!
        type = pick<EnemyType>([
          'raider',
          'axis_soldier',
          'axis_heavy',
          'gunman',
          'enforcer',
          'cowboy',
          'cowboy',
          'sheriff',
          'witch',
          'wizard',
          'swordsman',
          'footman',
          'knight',
          'shield',
          'archer',
          'xbow',
          'alien',
          'alien',
          'alienbrute',
        ]);
      } else if (di.phase === 'night') {
        // Night: surge of active zombies, demons & wild animals!
        const r = Math.random();
        type =
          r < 0.24
            ? 'walker'
            : r < 0.36
              ? 'runner'
              : r < 0.44
                ? 'brute'
                : r < 0.56
                  ? 'imp'
                  : r < 0.65
                    ? 'demon'
                    : r < 0.76
                      ? 'wolf'
                      : r < 0.84
                        ? 'bear'
                        : r < 0.9
                          ? 'raptor'
                          : r < 0.93
                            ? 'trex'
                            : pick<EnemyType>(['cowboy', 'witch', 'wizard', 'swordsman']);
      } else {
        // Dusk transition: animals & demons stirring + fantasy wanderers
        type = pick<EnemyType>(['wolf', 'bear', 'raptor', 'imp', 'cowboy', 'witch', 'wizard', 'swordsman']);
      }
      const e = makeEnemy(type, pt.x, pt.y, Math.random() < (di.phase === 'night' ? 0.65 : 0.45));
      e.tx = this.player.x;
      e.ty = this.player.y;
      this.enemies.push(e);
      if (e.faction === 'zombie') {
        this.totalInfected++;
        this.births.zombie++;
      } else if (e.faction === 'modern') this.births.modern++;
      else if (e.faction === 'axis') this.births.axis++;
      else if (e.faction === 'ancient') this.births.ancient++;
      else if (e.faction === 'wild') this.births.wild++;
      else if (e.faction === 'alien') this.births.alien++;
      else if (e.faction === 'cowboy') this.births.cowboy++;
      else if (e.faction === 'magic') this.births.magic++;
      else if (e.faction === 'demon') this.births.demon++;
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
    po.sway = this.time * 3 + e.id;
    po.flash = e.flash;
    po.stains = e.stains;
    po.lost = e.lost;
    po.chestOpen = e.chestOpen;
    po.crawling = e.crawling;
    po.blockT = e.blockT ?? 0;
    po.bloodKind = bloodKindFor(e.faction);
    po.blade = 0.35;
    if (e.look.creature) {
      po.arms = e.faction === 'alien' ? 'plasma' : 'melee';
      po.raise = e.state === 'windup' ? clamp(e.stateT / e.windup, 0, 1) : e.state === 'strike' ? 1 : 0;
    } else if (e.faction !== 'zombie') {
      if (e.hasShield) {
        po.arms = 'shield';
        po.weapon = 'spear';
        po.raise = e.state === 'strike' ? clamp(e.stateT / 0.18, 0, 1) : 0;
        po.weaponAng = e.state === 'windup' ? -0.5 : 0.2;
      } else if (e.weapon === 'bow') {
        po.arms = 'bow';
        po.weapon = 'bow';
        po.raise = e.state === 'windup' ? clamp(e.stateT / e.windup, 0, 1) : 0;
      } else if (e.weapon === 'xbow') {
        po.arms = 'xbow';
        po.weapon = 'xbow';
        po.raise = e.state === 'recover' ? 0.6 : 0;
      } else if (e.weapon === 'machete' || e.weapon === 'sword' || e.weapon === 'greatsword' || e.weapon === 'spear' || e.weapon === 'runeblade' || e.weapon === 'hellblade' || e.lost.armR) {
        po.arms = e.lost.armR && e.lost.armL ? 'idle' : 'melee';
        po.weapon =
          e.weapon === 'runeblade' || e.weapon === 'hellblade' || e.weapon === 'sword' || e.weapon === 'greatsword' || e.weapon === 'spear' || e.weapon === 'machete'
            ? e.weapon
            : 'machete';
        const f = e.state === 'windup' ? clamp(e.stateT / e.windup, 0, 1) : e.state === 'strike' ? clamp(e.stateT / 0.2, 0, 1) : 0;
        po.weaponAng = e.state === 'windup' ? lerp(0.5, -1.45, f) : e.state === 'strike' ? lerp(-1.45, 1.35, f) : 0.45 + Math.sin(this.time * 2.5 + e.id) * 0.06;
      } else if (e.weapon === 'pistol' || e.weapon === 'revolver' || e.weapon === 'hex' || e.weapon === 'fireball' || e.weapon === 'hellbolt') {
        po.arms = 'pistol';
        po.weapon = e.weapon === 'revolver' ? 'revolver' : e.weapon === 'hex' ? 'wand' : e.weapon === 'fireball' || e.weapon === 'hellbolt' ? 'staff' : 'pistol';
        po.raise = e.muzzleT > 0 || e.state === 'windup' ? 1 : 0;
      } else if (e.weapon === 'shotgun' || e.weapon === 'rifle') {
        po.arms = 'rifle';
        po.weapon = e.weapon;
        po.raise = e.muzzleT > 0 ? 1 : 0;
      } else {
        po.arms = 'zombie';
      }
    } else {
      po.arms = 'zombie';
      po.raise = e.state === 'windup' ? clamp(e.stateT / e.windup, 0, 1) : e.state === 'strike' ? 1 : e.state === 'recover' ? 0.3 : 0;
    }
    if (e.state === 'windup') {
      const wf = clamp(e.stateT / e.windup, 0, 1);
      if (e.faction === 'zombie') {
        po.x += rand(-1, 1) * wf * 1.2;
        po.y += rand(-1, 1) * wf * 1.2;
      }
      po.lean = e.faction !== 'zombie' && e.weapon !== 'machete' ? 1 : -3 * wf;
    }
    if (e.state === 'strike') po.lean = e.faction !== 'zombie' && e.weapon !== 'machete' ? -2 : 4;
    if (e.state === 'stagger') po.lean = -3;
    return po;
  }

  private playerMuzzleWorld(): { x: number; y: number } {
    const p = this.player;
    const s = p.look.scale;
    const barrelLen = (
      [0, 41, 51, 53, 62, 39, 57, 60, 50, 45] as const
    )[p.weapon];
    const side = 7.5 * s;
    const cos = Math.cos(p.aim);
    const sin = Math.sin(p.aim);
    return {
      x: p.x + cos * barrelLen * s - sin * side,
      y: p.y + sin * barrelLen * s + cos * side,
    };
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
    po.weapon = (['katana', 'pistol', 'shotgun', 'rifle', 'sniper', 'smg', 'lmg', 'railgun', 'staff', 'revolver'] as const)[p.weapon];
    if (p.rolling) {
      const f = p.rollT / ROLL_DUR;
      po.arms = 'roll';
      po.sx = 0.72 + 0.3 * Math.abs(Math.cos(f * Math.PI * 2));
      po.sy = 0.88;
      po.move = 0;
    } else if (this.bombEquipped || this.bombThrowT > 0) {
      po.arms = 'bomb';
      po.bomb = this.bombThrowT > 0 ? this.bombThrowKind : this.selectedBomb;
      po.raise = this.bombThrowT > 0 ? clamp(1 - this.bombThrowT / 0.3, 0, 1) : 0;
      po.glint = 0;
    } else if (p.weapon === 0) {
      po.arms = 'melee';
      po.weaponAng = p.atkT >= 0 ? swingRel(p.atkIdx, Math.min(1, p.atkT / p.atkDur)) : GUARD + Math.sin(this.time * 2) * 0.05 + Math.sin(p.step) * 0.08 * po.move;
    } else {
      po.arms = p.weapon === 1 || p.weapon === 8 || p.weapon === 9 ? 'pistol' : 'rifle';
      po.raise = p.recoil;
      po.move = Math.min(0.8, po.move);
    }
    return po;
  }

  private render(rdt = 1 / 60) {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const p = this.player;
    if (this.threeMode && this.glCanvas) {
      if (this.gooVisible) {
        this.gctx.setTransform(1, 0, 0, 1, 0, 0);
        this.gctx.clearRect(0, 0, W, H);
        this.goo.style.visibility = 'hidden';
        this.gooVisible = false;
      }
      const tr = this.ensureThreeRenderer();
      tr?.render(this, rdt);
      let f = '';
      if (this.slowT > 0) f = 'saturate(0.6) contrast(1.15) brightness(1.06)';
      else if (p.hp < 35 || p.dead) f = `saturate(${(0.45 + (p.dead ? 0 : p.hp / 35) * 0.55).toFixed(2)}) contrast(1.08)`;
      if (f !== this.filterStr) {
        this.glCanvas.style.filter = f;
        this.filterStr = f;
      }
      this.hctx.setTransform(1, 0, 0, 1, 0, 0);
      this.hctx.clearRect(0, 0, W, H);
      drawHud(this, this.hctx, W, H);
      return;
    }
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
    ctx.fillStyle = '#243522';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    this.blood.drawGround(ctx, x0, y0, x1, y1);

    // Sovereign Country Territories, Forest Borders & Animated Frontline Lines!
    {
      const c0 = Math.max(0, Math.floor(x0 / 1600));
      const c1 = Math.min(SECTOR_COLS - 1, Math.floor(x1 / 1600));
      const r0 = Math.max(0, Math.floor(y0 / 1600));
      const r1 = Math.min(SECTOR_ROWS - 1, Math.floor(y1 / 1600));
      for (let sr = r0; sr <= r1; sr++) {
        for (let sc2 = c0; sc2 <= c1; sc2++) {
          const sec = w.getSector(sc2, sr);
          if (!sec) continue;
          const def = COUNTRIES[sec.owner];
          ctx.fillStyle = def.color;
          ctx.globalAlpha = sec.progress > 0.08 ? 0.11 + sec.progress * 0.08 : sec.isForest ? 0.055 : 0.032;
          ctx.fillRect(sec.x, sec.y, sec.w, sec.h);

          // Subtle ground-painted country watermark at sector center
          const cx = sec.x + sec.w * 0.5;
          const cy = sec.y + sec.h * 0.5;
          if (cx > x0 - 400 && cx < x1 + 400 && cy > y0 - 200 && cy < y1 + 200) {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.fillStyle = def.color;
            ctx.globalAlpha = 0.16;
            ctx.font = "700 48px 'Oswald','Arial Narrow',sans-serif";
            ctx.fillText(def.name, cx, cy - 8);
            ctx.font = "600 18px 'Oswald','Arial Narrow',sans-serif";
            ctx.globalAlpha = 0.18;
            ctx.fillText(sec.isForest ? `🌲 ${sec.name} · FOREST` : sec.name, cx, cy + 20);
            ctx.restore();
          }
        }
      }
      ctx.globalAlpha = 1;
      // Crisp double-stroked frontier border lines (only where two countries meet!)
      for (let i = 0; i < w.frontierEdges.length; i++) {
        const fe = w.frontierEdges[i];
        const minX = Math.min(fe.ax, fe.bx);
        const maxX = Math.max(fe.ax, fe.bx);
        const minY = Math.min(fe.ay, fe.by);
        const maxY = Math.max(fe.ay, fe.by);
        if (maxX < x0 - 30 || minX > x1 + 30 || maxY < y0 - 30 || minY > y1 + 30) continue;
        const secA = w.sectors[fe.s1];
        const secB = w.sectors[fe.s2];
        const activeWar = (secA && secA.progress > 0.08) || (secB && secB.progress > 0.08) || (secA && secA.contestFlash > 0.1) || (secB && secB.contestFlash > 0.1);
        const pulse = 0.6 + 0.4 * Math.sin(this.time * 6 + i);
        ctx.save();
        // Dark crisp outer casing
        ctx.strokeStyle = 'rgba(0,0,0,0.62)';
        ctx.lineWidth = activeWar ? 16 : 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fe.ax, fe.ay);
        ctx.lineTo(fe.bx, fe.by);
        ctx.stroke();

        // Colored country border line (side A glow)
        ctx.strokeStyle = activeWar ? '#fef08a' : COUNTRIES[fe.c1].color;
        ctx.globalAlpha = activeWar ? 0.55 + pulse * 0.35 : 0.78;
        ctx.lineWidth = activeWar ? 7 : 5;
        ctx.setLineDash([28, 16]);
        ctx.lineDashOffset = activeWar ? -this.time * 55 : 0;
        ctx.beginPath();
        ctx.moveTo(fe.ax, fe.ay);
        ctx.lineTo(fe.bx, fe.by);
        ctx.stroke();

        // Opposite country accent stroke offset by 4px for true dual-nation border look!
        ctx.setLineDash([28, 16]);
        ctx.lineDashOffset = activeWar ? -this.time * 55 + 22 : 22;
        ctx.strokeStyle = COUNTRIES[fe.c2].color;
        ctx.beginPath();
        ctx.moveTo(fe.ax, fe.ay);
        ctx.lineTo(fe.bx, fe.by);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    // Battleworld Territory Control Rings & Live Capture Progress!
    for (const tr of w.territories) {
      if (tr.x < x0 - tr.r - 40 || tr.x > x1 + tr.r + 40 || tr.y < y0 - tr.r - 40 || tr.y > y1 + tr.r + 40) continue;
      const col = territoryColor(tr.owner);
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      if (tr.progress > 0.01 && tr.capturer !== 'neutral') {
        ctx.strokeStyle = territoryColor(tr.capturer);
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r - 8, -Math.PI / 2, -Math.PI / 2 + tr.progress * TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // --- ALLY CAMP GLOWING RECRUITMENT LIGHT BEACONS! ---
    for (const ac of w.allyCamps) {
      if (ac.beaconX < x0 - 200 || ac.beaconX > x1 + 200 || ac.beaconY < y0 - 240 || ac.beaconY > y1 + 200) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4 + ac.id);
      ctx.save();
      if (!ac.activated) {
        // Warm glowing ground light disc
        const gr = ctx.createRadialGradient(ac.beaconX, ac.beaconY, 4, ac.beaconX, ac.beaconY, ac.beaconR + 18);
        gr.addColorStop(0, `rgba(180,255,225,${(0.42 + pulse * 0.2).toFixed(2)})`);
        gr.addColorStop(0.55, `rgba(52,245,168,${(0.24 + pulse * 0.14).toFixed(2)})`);
        gr.addColorStop(1, 'rgba(52,245,168,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(ac.beaconX, ac.beaconY, ac.beaconR + 18, 0, TAU);
        ctx.fill();

        // Translucent vertical light beam column shooting upward!
        const beam = ctx.createLinearGradient(0, ac.beaconY - 220, 0, ac.beaconY);
        beam.addColorStop(0, 'rgba(52,245,168,0)');
        beam.addColorStop(1, `rgba(120,255,205,${(0.22 + pulse * 0.12).toFixed(2)})`);
        ctx.fillStyle = beam;
        ctx.fillRect(ac.beaconX - 38, ac.beaconY - 220, 76, 220);

        // Rotating dashed recruitment circle
        ctx.strokeStyle = `rgba(110,255,200,${(0.65 + pulse * 0.3).toFixed(2)})`;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = -this.time * 28;
        ctx.beginPath();
        ctx.arc(ac.beaconX, ac.beaconY, ac.beaconR, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);

        // Activation progress ring when standing on the light!
        if (ac.progress > 0.01) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(ac.beaconX, ac.beaconY, ac.beaconR - 8, -Math.PI / 2, -Math.PI / 2 + ac.progress * TAU);
          ctx.stroke();
        }

        // Waving black flag with white skull marking this separate Guild camp (squad of 4)
        const flagX = ac.beaconX - ac.beaconR * 0.72;
        const flagY = ac.beaconY - ac.beaconR * 0.25;
        const wave = Math.sin(this.time * 5 + ac.id) * 2.5;
        ctx.strokeStyle = '#d4d4d8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(flagX, flagY + 26);
        ctx.lineTo(flagX, flagY - 34);
        ctx.stroke();
        ctx.fillStyle = '#0a0a0c';
        ctx.strokeStyle = '#52525b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(flagX + 1.5, flagY - 34);
        ctx.lineTo(flagX + 42, flagY - 28 + wave);
        ctx.lineTo(flagX + 38, flagY - 4 + wave);
        ctx.lineTo(flagX + 1.5, flagY - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f4f4f5';
        ctx.fillText('☠', flagX + 21, flagY - 17 + wave * 0.5);
        ctx.textBaseline = 'alphabetic';

        // Crisp world label above beacon
        ctx.font = "700 12px 'Oswald','Arial Narrow',sans-serif";
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(ac.beaconX - 112, ac.beaconY - ac.beaconR - 30, 224, 18);
        ctx.fillStyle = ac.progress > 0.01 ? '#ffffff' : this.money >= 500 ? '#f4f4f5' : '#fca5a5';
        ctx.fillText(
          ac.progress > 0.01
            ? 'HIRING GUILD SQUAD (4)…'
            : this.money >= 500
              ? '☠ $500 · HIRE GUILD SQUAD (4)'
              : '☠ NEED $500 · GUILD SQUAD (4)',
          ac.beaconX,
          ac.beaconY - ac.beaconR - 17,
        );
      } else {
        // Subtle calm ring once camp squad has been recruited
        ctx.strokeStyle = 'rgba(52,245,168,0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ac.beaconX, ac.beaconY, ac.beaconR * 0.72, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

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
      drawCorpse(ctx, c.look, c.x, c.y, c.deadAng, c.deadT / 0.45, c.stains, c.soak, c.lost, bloodKindFor(c.faction));
    }
    if (p.dead) drawCorpse(ctx, p.look, p.x, p.y, p.deadAng, p.deadT / 0.45, p.stains, Math.min(0.9, p.deadT * 0.3));

    // severed body parts & settled bone shards lying on the ground
    for (const bs of this.boneShards) {
      if (bs.z > 2 || bs.x < x0 - 40 || bs.x > x1 + 40 || bs.y < y0 - 40 || bs.y > y1 + 40) continue;
      drawBoneShard(ctx, bs, PROJ);
    }
    for (const pt of this.parts) {
      if (pt.z > 2 || pt.x < x0 - 60 || pt.x > x1 + 60 || pt.y < y0 - 60 || pt.y > y1 + 60) continue;
      drawSeveredPart(ctx, pt, PROJ);
    }

    // expanding sound-trigger wave rings on the ground
    for (const sr of this.soundRings) {
      const k = clamp(1 - sr.t / sr.maxT, 0, 1);
      ctx.strokeStyle = sr.col;
      ctx.globalAlpha = k * 0.55;
      ctx.lineWidth = 1.8 + k * 2.8;
      ctx.beginPath();
      ctx.arc(sr.x, sr.y, sr.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // obstacles (reuse obsBuf directly — zero per-frame array allocation!)
    const obs = w.queryRect(x0 - 140, y0 - 120, x1 + 140, y1 + 220, this.obsBuf);
    for (const o of obs) w.drawShadow(ctx, o);
    // entity shadows
    for (const e of this.enemies) {
      if (e.x < x0 - 60 || e.x > x1 + 60 || e.y < y0 - 60 || e.y > y1 + 60) continue;
      drawShadow(ctx, e.x, e.y, e.look.scale * 0.8);
    }
    if (!p.dead) drawShadow(ctx, p.x, p.y, p.look.scale * 0.8 * (p.rolling ? 0.8 : Math.max(0.45, 1 - p.z / 80)));

    // windup telegraph (red arc for melee, laser sight for armed soldiers!)
    for (const e of this.enemies) {
      if (e.state !== 'windup') continue;
      const f = clamp(e.stateT / e.windup, 0, 1);
      if (e.faction !== 'zombie' && (e.weapon === 'pistol' || e.weapon === 'rifle' || e.weapon === 'shotgun') && !e.lost.armR) {
        const len = Math.min(e.reach, 460);
        const mx = e.x + Math.cos(e.ang) * 28;
        const my = e.y + Math.sin(e.ang) * 28;
        const isModern = e.faction === 'modern';
        const isAncient = e.faction === 'ancient';
        ctx.strokeStyle = isModern
          ? `rgba(255,190,65,${0.25 + f * 0.55})`
          : isAncient
            ? `rgba(110,225,255,${0.22 + f * 0.5})`
            : `rgba(255,${Math.floor(70 - f * 40)},40,${0.25 + f * 0.65})`;
        ctx.lineWidth = 1.2 + f * 1.4;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(e.x + Math.cos(e.ang) * len, e.y + Math.sin(e.ang) * len);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = `rgba(200,20,20,${0.1 + f * 0.25})`;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.arc(e.x, e.y, e.reach + 22, e.ang - 0.7, e.ang + 0.7);
        ctx.closePath();
        ctx.fill();
      }
    }

    const list = this.drawList;
    list.length = 0;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (o.kind === 'tree' || o.kind === 'lamp' || o.kind === 'fire' || o.kind === 'fence' || o.kind === 'rock') {
        if (o.x < x0 - 100 || o.x > x1 + 100) continue;
      }
      list.push({ y: o.sortY, o });
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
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
        // Toxic viral pulse ring on bitten soldiers/knights about to turn into zombies!
        if ((d.e.infectedT ?? 0) > 0 && d.e.faction !== 'zombie') {
          const ip = 0.5 + 0.5 * Math.sin(this.time * 16);
          ctx.strokeStyle = `rgba(145,255,60,${(0.35 + ip * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(d.e.x, d.e.y, d.e.r + 6 + ip * 3, 0, TAU);
          ctx.stroke();
        } else if ((d.e.turningFlash ?? 0) > 0.05) {
          ctx.fillStyle = `rgba(155,255,65,${(d.e.turningFlash! * 0.55).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(d.e.x, d.e.y, d.e.r + 18, 0, TAU);
          ctx.fill();
        }
        drawHuman(ctx, d.e.look, this.enemyPose(d.e));
        // Dormant daytime zombie indicator
        if (d.e.faction === 'zombie' && !this.dayInfo.zombiesActive) {
          const zoff = (this.time * 1.4 + d.e.id * 0.7) % 1;
          ctx.save();
          ctx.font = "700 11px 'Oswald','Arial Narrow',sans-serif";
          ctx.textAlign = 'center';
          ctx.fillStyle = `rgba(186,230,253,${(1 - zoff * 0.75).toFixed(2)})`;
          ctx.fillText('z', d.e.x + 8 + Math.sin(this.time * 2 + d.e.id) * 2, d.e.y - 26 - zoff * 12);
          ctx.restore();
        }
        // Flashbang blind dizzy ring!
        if ((d.e.flashBlindT ?? 0) > 0) {
          ctx.save();
          ctx.strokeStyle = `rgba(230,248,255,${clamp(d.e.flashBlindT!, 0, 1).toFixed(2)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(d.e.x, d.e.y - 34, 10, 4.5, this.time * 4, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
        // UK flag (Union Jack) above Valerion army soldiers; subtle ring only for hired guild squadmates
        if (d.e.faction === 'ally') {
          ctx.save();
          if (d.e.following) {
            ctx.strokeStyle = 'rgba(244,244,245,0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(d.e.x, d.e.y, d.e.r + 5, 0, TAU);
            ctx.stroke();
          } else {
            // Waving UK flag (Union Jack) above soldier
            const fx = d.e.x - 10;
            const fy = d.e.y - 46;
            const fw = 20;
            const fh = 12;
            // Flagpole
            ctx.strokeStyle = '#d4d4d8';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(fx, fy + fh + 6);
            ctx.lineTo(fx, fy - 1);
            ctx.stroke();
            // Navy blue field
            ctx.fillStyle = '#012169';
            ctx.fillRect(fx, fy, fw, fh);
            // White diagonal saltire
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx + fw, fy + fh);
            ctx.moveTo(fx + fw, fy);
            ctx.lineTo(fx, fy + fh);
            ctx.stroke();
            // Red diagonal saltire
            ctx.strokeStyle = '#c8102e';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx + fw, fy + fh);
            ctx.moveTo(fx + fw, fy);
            ctx.lineTo(fx, fy + fh);
            ctx.stroke();
            // White central cross
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(fx, fy + fh * 0.5 - 2, fw, 4);
            ctx.fillRect(fx + fw * 0.5 - 2, fy, 4, fh);
            // Red central cross
            ctx.fillStyle = '#c8102e';
            ctx.fillRect(fx, fy + fh * 0.5 - 1.1, fw, 2.2);
            ctx.fillRect(fx + fw * 0.5 - 1.1, fy, 2.2, fh);
            // Crisp border
            ctx.strokeStyle = 'rgba(0,0,0,0.55)';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(fx, fy, fw, fh);
          }
          ctx.restore();
        } else if (d.e.type === 'axis_officer') {
          ctx.save();
          const by = d.e.y - 40;
          ctx.fillStyle = '#ff3838';
          ctx.beginPath();
          ctx.moveTo(d.e.x, by - 5);
          ctx.lineTo(d.e.x + 6, by + 2);
          ctx.lineTo(d.e.x, by + 9);
          ctx.lineTo(d.e.x - 6, by + 2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (d.p) {
        drawHuman(ctx, p.look, this.playerPose());
      }
    }

    // airborne severed body parts & bone shards tumbling above characters!
    for (const bs of this.boneShards) {
      if (bs.z <= 2 || bs.x < x0 - 40 || bs.x > x1 + 40 || bs.y < y0 - 40 || bs.y > y1 + 40) continue;
      drawBoneShard(ctx, bs, PROJ);
    }
    for (const pt of this.parts) {
      if (pt.z <= 2 || pt.x < x0 - 60 || pt.x > x1 + 60 || pt.y < y0 - 60 || pt.y > y1 + 60) continue;
      drawSeveredPart(ctx, pt, PROJ);
    }
    // Brief X-ray anatomical human bone shatter flash on brutal dismemberments!
    for (const fl of this.skelFlashes) {
      drawSkeletonFlash(ctx, fl);
    }
    // Real CC0 animated explosion sprite sheets (10 cols x 5 rows)!
    if (this.explosionImg && this.explosions.length > 0) {
      const fw = this.explosionImg.width / 10;
      const fh = this.explosionImg.height / 5;
      for (const ex of this.explosions) {
        const frame = Math.min(49, Math.floor((ex.t / ex.dur) * 50));
        const col = frame % 10;
        const row = Math.floor(frame / 10);
        const sz = 140 * ex.scale;
        ctx.drawImage(this.explosionImg, col * fw, row * fh, fw, fh, ex.x - sz / 2, ex.y - sz * 0.62, sz, sz);
      }
    }

    // Shadow Dash cyan afterimages (using the real Armored Knight silhouette!)
    const knightSp = getKnightTopSprite();
    for (const ai of this.afterimages) {
      const a = clamp(ai.t / 0.32, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.55;
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.ang + 0.08);
      if (knightSp) {
        ctx.filter = 'brightness(1.6) saturate(2) hue-rotate(165deg)';
        ctx.drawImage(knightSp, -56, -56, 112, 112);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = '#38d4ff';
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 18, 0, 0, TAU);
        ctx.fill();
      }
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
    // bullets (tracers + electric cyan Railgun beam!)
    ctx.lineCap = 'round';
    for (const b of this.bullets) {
      const l = Math.hypot(b.vx, b.vy);
      if (b.weapon === 8) {
        // Player's glowing Arcane Fire Staff Fireball!
        ctx.fillStyle = 'rgba(255,110,24,0.85)';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 14 * PROJ, 11, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 14 * PROJ, 5.5, 0, TAU);
        ctx.fill();
      } else if (b.weapon === 7) {
        ctx.strokeStyle = 'rgba(56,232,255,0.88)';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(b.x - (b.vx / l) * 95, b.y - (b.vy / l) * 95 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
        ctx.strokeStyle = '#e8ffff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(b.x - (b.vx / l) * 80, b.y - (b.vy / l) * 80 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
      } else {
        ctx.strokeStyle = b.weapon === 5 ? 'rgba(255,220,120,0.9)' : b.weapon === 6 ? 'rgba(255,180,80,0.95)' : 'rgba(255,230,160,0.9)';
        ctx.lineWidth = b.weapon === 6 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(b.x - (b.vx / l) * 38, b.y - (b.vy / l) * 38 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
      }
    }
    // Bomb aim preview while holding a selected bomb (top-down)
    if (this.bombEquipped && !p.dead && !p.rolling) {
      const kind = this.selectedBomb;
      const sp = BOMB_SPECS.find((b) => b.kind === kind);
      const col = sp?.color ?? '#ffb840';
      const a = p.aim;
      ctx.save();
      if (kind === 'c4') {
        const px0 = p.x + Math.cos(a) * 18;
        const py0 = p.y + Math.sin(a) * 18;
        const pulse = 1 + Math.sin(this.time * 9) * 0.14;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px0, py0, 14 * pulse, 0, TAU);
        ctx.stroke();
      } else {
        const spd = kind === 'molotov' ? 490 : kind === 'he' ? 520 : 470;
        const maxDist = spd * 0.71;
        let endX = p.x + Math.cos(a) * 22;
        let endY = p.y + Math.sin(a) * 22;
        const steps = 16;
        for (let i = 1; i <= steps; i++) {
          const tx = p.x + Math.cos(a) * (22 + (maxDist * i) / steps);
          const ty = p.y + Math.sin(a) * (22 + (maxDist * i) / steps);
          const hit = this.world.solidAt(tx, ty);
          if (hit && hit.kind !== 'fence' && hit.kind !== 'fire') break;
          endX = tx;
          endY = ty;
        }
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22 - 10 * PROJ);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.arc(endX, endY, 10, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
    // High Fantasy Animated CC0 Portals (Wizard Sanctums & Demon Hellgates!)
    if (this.portalImg) {
      const pf = Math.floor(this.time * 8) % 5;
      const pw = this.portalImg.width / 5;
      const ph = this.portalImg.height;
      for (const ms of w.magicSites) {
        if (ms.x < x0 - 160 || ms.x > x1 + 160 || ms.y < y0 - 160 || ms.y > y1 + 160) continue;
        const mg = ctx.createRadialGradient(ms.x, ms.y, 12, ms.x, ms.y, 120);
        mg.addColorStop(0, 'rgba(168,85,247,0.45)');
        mg.addColorStop(0.55, 'rgba(56,189,248,0.2)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(ms.x, ms.y, 120, 0, TAU);
        ctx.fill();
        ctx.drawImage(this.portalImg, pf * pw, 0, pw, ph, ms.x - 42, ms.y - 54, 84, 84);
      }
      for (const ds of w.demonSites) {
        if (ds.x < x0 - 200 || ds.x > x1 + 200 || ds.y < y0 - 200 || ds.y > y1 + 200) continue;
        const r = ds.boss ? 175 : 130;
        const dg = ctx.createRadialGradient(ds.x, ds.y, 16, ds.x, ds.y, r);
        dg.addColorStop(0, 'rgba(255,60,20,0.58)');
        dg.addColorStop(0.5, 'rgba(185,28,28,0.25)');
        dg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(ds.x, ds.y, r, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.filter = 'hue-rotate(250deg) saturate(2.2)';
        const sz = ds.boss ? 116 : 88;
        ctx.drawImage(this.portalImg, pf * pw, 0, pw, ph, ds.x - sz / 2, ds.y - sz * 0.65, sz, sz);
        ctx.restore();
      }
    }
    // CS2 thrown bombs & planted C4 with blinking red LED!
    for (const b of this.thrownBombs) {
      const by = b.y - b.z * PROJ;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 3, b.kind === 'c4' ? 10 : 6, 4, 0, 0, TAU);
      ctx.fill();
      if (b.kind === 'c4') {
        const blink = Math.sin(this.time * (12 + (1 - b.fuse / b.maxFuse) * 28)) > 0;
        ctx.fillStyle = '#383d3b';
        ctx.fillRect(b.x - 10, by - 7, 20, 14);
        ctx.strokeStyle = '#ff2e4c';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x - 10, by - 7, 20, 14);
        ctx.fillStyle = blink ? '#ff2030' : '#4a0c12';
        ctx.beginPath();
        ctx.arc(b.x + 5, by - 2, 3.5, 0, TAU);
        ctx.fill();
        ctx.font = "700 11px 'Oswald','Arial Narrow',sans-serif";
        ctx.fillStyle = '#ffdee2';
        ctx.textAlign = 'center';
        ctx.fillText(b.fuse.toFixed(1), b.x, by - 12);
      } else {
        ctx.fillStyle = b.kind === 'he' ? '#3d4f3a' : b.kind === 'flash' ? '#d8e4ec' : b.kind === 'smoke' ? '#64748b' : '#b45309';
        ctx.beginPath();
        ctx.arc(b.x, by, 6, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = b.kind === 'he' ? '#ff6438' : b.kind === 'flash' ? '#ffffff' : b.kind === 'smoke' ? '#cbd5e1' : '#ffb840';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    // CS2 Smoke clouds & Molotov fire pools!
    for (const z of this.zones) {
      const fade = clamp(z.life / 1.8, 0, 1);
      if (z.kind === 'smoke') {
        const sg = ctx.createRadialGradient(z.x, z.y, 12, z.x, z.y, z.r);
        sg.addColorStop(0, `rgba(186,198,210,${(0.92 * fade).toFixed(2)})`);
        sg.addColorStop(0.65, `rgba(130,142,155,${(0.76 * fade).toFixed(2)})`);
        sg.addColorStop(1, 'rgba(90,102,115,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r, 0, TAU);
        ctx.fill();
      } else {
        const flick = 0.85 + 0.15 * Math.sin(this.time * 16 + z.x);
        const fg = ctx.createRadialGradient(z.x, z.y, 10, z.x, z.y, z.r * flick);
        fg.addColorStop(0, `rgba(255,245,140,${(0.78 * fade).toFixed(2)})`);
        fg.addColorStop(0.45, `rgba(255,115,24,${(0.65 * fade).toFixed(2)})`);
        fg.addColorStop(1, 'rgba(200,30,10,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r * flick, 0, TAU);
        ctx.fill();
      }
    }
    // hostile & allied projectiles (bullets, feathered arrows, steel crossbow bolts!)
    for (const b of this.enemyBullets) {
      const l = Math.hypot(b.vx, b.vy) || 1;
      const nx = b.vx / l;
      const ny = b.vy / l;
      if (b.kind === 'fireball') {
        ctx.fillStyle = 'rgba(255,95,20,0.88)';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 14 * PROJ, 9.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 14 * PROJ, 4.5, 0, TAU);
        ctx.fill();
      } else if (b.kind === 'hex') {
        ctx.fillStyle = 'rgba(168,85,247,0.92)';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 14 * PROJ, 6.5, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#f3e8ff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (b.kind === 'hellbolt') {
        ctx.strokeStyle = 'rgba(255,46,76,0.95)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 24, b.y - ny * 24 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
        ctx.fillStyle = '#ffedd5';
        ctx.beginPath();
        ctx.arc(b.x, b.y - 14 * PROJ, 3.2, 0, TAU);
        ctx.fill();
      } else if (b.kind === 'plasma') {
        // Glowing neon alien plasma bolt!
        ctx.strokeStyle = 'rgba(180,65,255,0.88)';
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 28, b.y - ny * 28 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(85,255,170,0.98)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 18, b.y - ny * 18 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
      } else if (b.kind === 'arrow' || b.kind === 'bolt') {
        const len = b.kind === 'bolt' ? 22 : 28;
        const bx = b.x - nx * len;
        const by = b.y - ny * len - 14 * PROJ;
        const tx = b.x;
        const ty = b.y - 14 * PROJ;
        // Shaft
        ctx.strokeStyle = b.kind === 'bolt' ? '#d4dde6' : '#a87c4a';
        ctx.lineWidth = b.kind === 'bolt' ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        // Fletching feathers & bright arrowhead
        ctx.strokeStyle = b.kind === 'bolt' ? '#ff9840' : '#f4f8fc';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + nx * 6, by + ny * 6);
        ctx.stroke();
        ctx.fillStyle = '#e8f0f6';
        ctx.beginPath();
        ctx.arc(tx, ty, b.kind === 'bolt' ? 2.8 : 2.2, 0, TAU);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,95,45,0.96)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 30, b.y - ny * 30 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,240,180,0.95)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 14, b.y - ny * 14 - 14 * PROJ);
        ctx.lineTo(b.x, b.y - 14 * PROJ);
        ctx.stroke();
      }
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

  /** Build a ray-occluded flashlight cone polygon against nearby solid walls/vehicles so shadows look razor-sharp! */
  private buildFlashPolygon(ox: number, oy: number, aim: number, range: number, halfSpread: number): Array<[number, number]> {
    const rays = 40;
    const pts: Array<[number, number]> = [[ox, oy]];
    const obs = this.world.queryRect(ox - range, oy - range, ox + range, oy + range, this.obsBuf);
    const blockers: Obstacle[] = [];
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (!o.solid) continue;
      if (o.kind === 'tree' || o.kind === 'fence' || o.kind === 'fire' || o.kind === 'lamp' || o.kind === 'barrier' || o.kind === 'siren') continue;
      blockers.push(o);
    }

    for (let ri = 0; ri <= rays; ri++) {
      const a = aim - halfSpread + (ri / rays) * (halfSpread * 2);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let best = range;
      for (let bi = 0; bi < blockers.length; bi++) {
        const o = blockers[bi];
        if (o.circle) {
          const fx = ox - o.x;
          const fy = oy - o.y;
          const b = fx * dx + fy * dy;
          if (b >= 0) continue;
          const c = fx * fx + fy * fy - o.r * o.r;
          const disc = b * b - c;
          if (disc <= 0) continue;
          const t = -b - Math.sqrt(disc);
          if (t > 12 && t < best) best = t;
        } else {
          // Slab ray-AABB intersection
          const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
          const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
          const t1 = (o.x - ox) * invX;
          const t2 = (o.x + o.w - ox) * invX;
          const t3 = (o.y - oy) * invY;
          const t4 = (o.y + o.h - oy) * invY;
          const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
          const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
          if (tmax >= 0 && tmin <= tmax && tmin > 12 && tmin < best) best = tmin;
        }
      }
      pts.push([ox + dx * best, oy + dy * best]);
    }
    return pts;
  }

  private drawVolumetricFlashlight(
    ctx: CanvasRenderingContext2D,
    sc: number,
    x0: number,
    y0: number,
    darkAmt: number,
    cachedPoly?: Array<[number, number]>,
  ) {
    const p = this.player;
    if (!this.flashlight || p.dead) return;
    const aim = p.aim;
    const ox = p.x + Math.cos(aim) * 16;
    const oy = p.y + Math.sin(aim) * 16;
    const range = 760;
    const poly = cachedPoly ?? this.buildFlashPolygon(ox, oy, aim, range, 0.44);
    const strength = clamp(0.18 + darkAmt * 0.65, 0.18, 0.72);

    ctx.save();
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    ctx.globalCompositeOperation = 'lighter';

    // Clip to ray-casted shadow polygon so walls & cars block the beam cleanly!
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.clip();

    // Soft outer wide scatter cone
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(aim);
    ctx.globalAlpha = strength * 0.55;
    ctx.drawImage(this.flashSpillMask, -8, -220, range * 0.92, 440);
    // Hot halogen center volumetric beam
    ctx.globalAlpha = strength;
    ctx.drawImage(this.flashMask, -6, -185, range, 370);
    // Crisp high-intensity core lance
    ctx.globalAlpha = strength * 0.62;
    ctx.drawImage(this.flashMask, -4, -90, range * 0.74, 180);
    ctx.restore();

    // Drifting glowing dust motes caught inside the light beam!
    ctx.fillStyle = '#fff9d6';
    for (let i = 0; i < this.flashMotes.length; i++) {
      const m = this.flashMotes[i];
      const u = ((m.u + this.time * m.sp * 0.05) % 0.88) + 0.08;
      const dist = u * range * 0.82;
      const spreadA = aim + m.v * 0.38 + Math.sin(this.time * 1.4 + m.ph) * 0.04;
      const mx = ox + Math.cos(spreadA) * dist;
      const my = oy + Math.sin(spreadA) * dist;
      const tw = 0.45 + 0.55 * Math.sin(this.time * 3.2 + m.ph);
      ctx.globalAlpha = tw * strength * (1 - u * 0.7) * 0.55;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, TAU);
      ctx.fill();
    }

    ctx.restore();

    // Small crisp emitter bulb glare right on the weapon/light mount!
    ctx.save();
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(0.45 + darkAmt * 0.4, 0.45, 0.85);
    ctx.drawImage(this.lightMask, ox - 20, oy - 20, 40, 40);
    ctx.restore();
  }

  private renderLighting(sc: number, x0: number, y0: number) {
    const ctx = this.ctx;
    const w = this.world;
    const p = this.player;
    const L = this.lctx;
    const lw = this.lightCv.width;
    const lh = this.lightCv.height;
    const di = this.dayInfo;
    const nightDark = clamp(0.18 + 0.68 * this.settings.darkness, 0.25, 0.86);
    const dark = nightDark * di.darkMul;

    if (dark <= 0.04) {
      // Bright golden morning / crisp daytime sunlight sheen + subtle drifting sunbeams!
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (di.phase === 'morning') {
        const sun = ctx.createLinearGradient(0, 0, this.W * 0.85, this.H * 0.85);
        sun.addColorStop(0, 'rgba(255,228,150,0.14)');
        sun.addColorStop(0.5, 'rgba(255,212,130,0.06)');
        sun.addColorStop(1, 'rgba(255,190,110,0.0)');
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, this.W, this.H);
        // Subtle morning light shafts
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const sx = this.W * (0.08 + i * 0.32 + Math.sin(this.time * 0.12 + i) * 0.03);
          const grad = ctx.createLinearGradient(sx, 0, sx + this.W * 0.22, this.H);
          grad.addColorStop(0, 'rgba(255,235,175,0.055)');
          grad.addColorStop(1, 'rgba(255,235,175,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx + this.W * 0.11, 0);
          ctx.lineTo(sx + this.W * 0.34, this.H);
          ctx.lineTo(sx + this.W * 0.14, this.H);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.fillStyle = 'rgba(255,248,220,0.035)';
        ctx.fillRect(0, 0, this.W, this.H);
      }
      ctx.restore();

      // Still show crisp tactical flashlight beam even in bright morning / day!
      this.drawVolumetricFlashlight(ctx, sc, x0, y0, dark);
      return;
    }

    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, lw, lh);
    L.fillStyle = `rgba(${di.tintR},${di.tintG},${di.tintB},${dark.toFixed(3)})`;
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
    for (const ac of w.allyCamps) {
      if (ac.activated) continue;
      if (ac.beaconX < vis.x0 - 260 || ac.beaconX > vis.x1 + 260 || ac.beaconY < vis.y0 - 260 || ac.beaconY > vis.y1 + 260) continue;
      lightAt(ac.beaconX, ac.beaconY, 260, 1);
    }
    let flashPoly: Array<[number, number]> | undefined;
    if (!p.dead) {
      lightAt(p.x, p.y, 240, 0.95);
      if (this.flashlight) {
        const aim = p.aim;
        const ox = p.x + Math.cos(aim) * 16;
        const oy = p.y + Math.sin(aim) * 16;
        flashPoly = this.buildFlashPolygon(ox, oy, aim, 760, 0.44);
        L.save();
        L.beginPath();
        L.moveTo(flashPoly[0][0], flashPoly[0][1]);
        for (let i = 1; i < flashPoly.length; i++) L.lineTo(flashPoly[i][0], flashPoly[i][1]);
        L.closePath();
        L.clip();
        L.translate(ox, oy);
        L.rotate(aim);
        L.globalAlpha = 1;
        L.drawImage(this.flashMask, -10, -290, 820, 580);
        L.drawImage(this.flashSpillMask, -10, -230, 560, 460);
        L.restore();
        // Close bounce spill around player when flashlight is ON
        lightAt(ox + Math.cos(aim) * 80, oy + Math.sin(aim) * 80, 260, 0.72);
      }
    }
    if (this.muzzle > 0) lightAt(p.x + Math.cos(p.aim) * 40, p.y + Math.sin(p.aim) * 40, 360, 1);
    if (this.flashScreen > 0.25) lightAt(p.x, p.y, 520, 0.6);
    L.globalAlpha = 1;
    L.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lightCv, 0, 0, this.W, this.H);

    // Volumetric ray-shadowed flashlight beam + dust motes on top of darkness!
    this.drawVolumetricFlashlight(ctx, sc, x0, y0, dark, flashPoly);

    // warm additive glow for lamps, fires, and muzzle flashes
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
      const m = this.playerMuzzleWorld();
      const mx = m.x;
      const my = m.y;
      const isRail = p.weapon === 7;
      const isStaff = p.weapon === 8;
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, isRail ? 140 : 120);
      if (isRail) {
        g.addColorStop(0, 'rgba(200,245,255,0.92)');
        g.addColorStop(1, 'rgba(14,165,233,0)');
      } else if (isStaff) {
        g.addColorStop(0, 'rgba(255,230,120,0.88)');
        g.addColorStop(1, 'rgba(255,80,10,0)');
      } else {
        g.addColorStop(0, 'rgba(255,220,150,0.75)');
        g.addColorStop(1, 'rgba(255,150,50,0)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(mx - 140, my - 140, 280, 280);
      ctx.fillStyle = isRail ? 'rgba(224,242,254,0.96)' : 'rgba(255,240,200,0.95)';
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(p.aim - 0.25) * 34, my + Math.sin(p.aim - 0.25) * 34);
      ctx.lineTo(mx + Math.cos(p.aim) * (isRail ? 74 : 56), my + Math.sin(p.aim) * (isRail ? 74 : 56));
      ctx.lineTo(mx + Math.cos(p.aim + 0.25) * 34, my + Math.sin(p.aim + 0.25) * 34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
