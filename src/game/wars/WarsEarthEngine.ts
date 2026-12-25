import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  Soldier,
  type BloodTone,
  type Burst,
  type PlayerInput,
  type World as WarsWorld,
} from './Soldier';
import { Effects } from './effects';
import { BattleBlood3D, toneToBattleBlood, type BattleBloodKind } from './battleBlood';
import { SoundFX } from './SoundFX';
import { Debris } from './physics';
import { missile } from './armory';
import { cast, clamp, random, vec, Y } from './contact';
import {
  SHOTS,
  UNIT_SPECS,
  UNIT_TYPES,
  WEAPONS as WARS_WEAPONS,
  type Projectile,
  type SoundKind,
  type Team,
  type UnitType,
} from './units';
import {
  EARTH_HALF_D,
  EARTH_HALF_W,
  createWarsEarthWorld,
  earthContinentAtXZ,
  earthKingdomAtXZ,
  earthXZToLonLat,
  isDryLandXZ,
  lonLatToEarthXZ,
  nearestDryLandXZ,
  type EarthWorldHandle,
} from './earthWorld';
import {
  KINGDOMS,
  KINGDOM_ORDER,
  createInitialForts,
  nearestFort,
  pickKingdomWarrior,
  type KingdomFort,
  type KingdomId,
} from './earthKingdoms';
import type { BombKind, Settings, Stats, Status, WeaponId } from '../types';
import { WEAPONS } from '../types';

export type WarPhase = 'muster' | 'battle' | 'victory';
export type ArmyOrder = 'hold' | 'follow' | 'charge';

export interface WarsEarthHudSnap {
  status: Status;
  warPhase: WarPhase;
  armyOrder: ArmyOrder;
  ourFortLabel: string;
  enemyFortLabel: string;
  enemyKingdomName: string;
  enemyKingdomColor: string;
  enemyArmyDist: number;
  ourReinforcements: number;
  enemyReinforcements: number;
  highKingHp: number;
  highKingMaxHp: number;
  highKingAlive: boolean;
  highKingUnderAttack: boolean;
  isControllingHighKing: boolean;
  possessions: number;
  hp: number;
  maxHp: number;
  stamina: number;
  kills: number;
  money: number;
  litres: number;
  time: number;
  perfect: number;
  weapon: WeaponId;
  weaponName: string;
  mag: number;
  reserve: number;
  continent: string;
  kingdomId: KingdomId;
  kingdomName: string;
  kingdomColor: string;
  forts: KingdomFort[];
  fortsOwned: number;
  fortsTotal: number;
  activeFortName: string | null;
  activeFortProgress: number;
  activeFortKingdom: KingdomId | null;
  playerUnitName: string;
  playerUnitRole: string;
  totalWarsUnits: number;
  dayHour: number;
  dayLabel: string;
  flashlight: boolean;
  mapOpen: boolean;
  playerX: number;
  playerZ: number;
  playerLon: number;
  playerLat: number;
  alliesAlive: number;
  enemiesAlive: number;
  bombs: Record<BombKind, number>;
  selectedBomb: BombKind;
  dashCD: number;
  feed: string | null;
  banner: { title: string; sub: string; col: string } | null;
  distExtract: number;
  crosshairGap: number;
  crosshairState: 'idle' | 'enemy' | 'head';
  hitmarker: { kind: 'hit' | 'headshot' | 'kill'; id: number } | null;
  aimTarget: AimTargetSnap | null;
  adsActive: boolean;
  popups: HudPopup[];
}

interface Flight {
  object: THREE.Group;
  velocity: THREE.Vector3;
  team: Team;
  kind: Projectile;
  damage: number;
  penetration: number;
  splash?: number;
  fromPlayer?: boolean;
  age: number;
}

export interface HudPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  kind: 'hit' | 'headshot' | 'kill';
  alpha: number;
}

export interface AimTargetSnap {
  name: string;
  hp: number;
  maxHp: number;
  isHead: boolean;
  dist: number;
}

interface WorldPopup {
  id: number;
  pos: THREE.Vector3;
  text: string;
  kind: 'hit' | 'headshot' | 'kill';
  age: number;
  duration: number;
}

function battleBloodKindForUnit(s: Soldier): BattleBloodKind {
  if (s.type === 'alien' || s.type === 'cyborg') return 'purple';
  if (s.spec.blood === 'zombie' || s.spec.blood === 'green' || s.type === 'skeleton' || s.type === 'witch') return 'green';
  if (s.type === 'bear' || s.type === 'lion' || s.type === 'sabertooth' || s.type === 'direWolf' || s.type === 'elephant') return 'yellow';
  return 'red';
}

interface BombFlight {
  kind: BombKind;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  fuse: number;
}

function weaponIdToProjectile(id: WeaponId): { shot: Projectile; dmg: number; pen: number; splash?: number; sound: SoundKind } {
  switch (id) {
    case 1: return { shot: 'bullet', dmg: 68, pen: 0.84, sound: 'pistolShot' };
    case 2: return { shot: 'ball', dmg: 38, pen: 0.78, sound: 'shot' };
    case 3: return { shot: 'bullet', dmg: 76, pen: 0.88, sound: 'rifleShot' };
    case 4: return { shot: 'bullet', dmg: 220, pen: 0.98, sound: 'rifleShot' };
    case 5: return { shot: 'bullet', dmg: 46, pen: 0.78, sound: 'smgShot' };
    case 6: return { shot: 'bullet', dmg: 82, pen: 0.92, sound: 'rifleShot' };
    case 7: return { shot: 'plasma', dmg: 290, pen: 0.98, splash: 2.4, sound: 'plasma' };
    case 8: return { shot: 'fireball', dmg: 165, pen: 0.92, splash: 3.8, sound: 'fireRoar' };
    case 9: return { shot: 'bullet', dmg: 150, pen: 0.95, sound: 'pistolShot' };
    default: return { shot: 'bullet', dmg: 62, pen: 0.82, sound: 'pistolShot' };
  }
}

const MAX_ACTIVE_SOLDIERS = 36;
const KNIGHT_MAX_HP = 340;
const HIGH_KING_MAX_HP = 600;
const BATTLEFIELD_DIST = 54;

const OUR_MELEE_UNITS: readonly UnitType[] = ['knight', 'paladin', 'swordsman', 'spearman', 'halberdier', 'templar'];
const OUR_RANGED_UNITS: readonly UnitType[] = ['archer', 'arbalist', 'musketeer'];
const OUR_FLANK_UNITS: readonly UnitType[] = ['cavalry', 'samurai', 'king'];

function isRangedUnit(u: UnitType): boolean {
  const s = UNIT_SPECS[u];
  return (
    u === 'archer' || u === 'arbalist' || u === 'musketeer' || u === 'janissary' ||
    u === 'kushite' || u === 'boneArcher' || u === 'slinger' || u === 'napoleonic' ||
    u === 'ww2British' || u === 'ww2German' || u === 'usMarine' || u === 'cowboy' ||
    u === 'elf' || u === 'wizard' || u === 'witch' || u === 'cannon' || u === 'mortar' ||
    u === 'catapult' || u === 'ballista' || u === 'trebuchet' || u === 'hwacha' ||
    u === 'organGun' || u === 'bombard' || s.category === 'siege'
  );
}

function findDryBattlefieldAxis(originX: number, originZ: number): { dx: number; dz: number } {
  // Prefer straight south (matches fort Barbican gate opening), then fan outwards for guaranteed dry land
  const candidateAngles: number[] = [0];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    candidateAngles.push(a, -a);
  }
  let best = { dx: 0, dz: 1 };
  let bestScore = -1;
  for (const ang of candidateAngles) {
    const dx = Math.sin(ang);
    const dz = Math.cos(ang);
    let score = 0;
    let allDry = true;
    for (let dist = 6; dist <= BATTLEFIELD_DIST + 8; dist += 6) {
      const sx = originX + dx * dist;
      const sz = originZ + dz * dist;
      if (Math.abs(sx) > EARTH_HALF_W - 14 || Math.abs(sz) > EARTH_HALF_D - 14) {
        allDry = false;
        break;
      }
      if (isDryLandXZ(sx, sz)) score++;
      else allDry = false;
    }
    if (allDry) return { dx, dz };
    if (score > bestScore) {
      bestScore = score;
      best = { dx, dz };
    }
  }
  return best;
}

/**
 * Terra Nova (New Earth) Engine powered by `kimyoungrise-eng/wars`:
 * - Real-world Fort-vs-Fort War: our Valerion Army musters at our Fort while the opposing army
 *   holds their own forward Fort / War Camp across the valley.
 * - War does NOT start immediately: sound the war horn (Enter), march across the frontier line,
 *   or open fire to launch the battle!
 * - All 113 native Wars warriors live across 10 real-world Kingdoms with 31 walled 3D forts.
 */
export class WarsEarthEngine implements WarsWorld {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly showcase = false;
  readonly bounds = { halfW: EARTH_HALF_W, halfD: EARTH_HALF_D };

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private earth: EarthWorldHandle;
  private effects: Effects;
  private battleBlood: BattleBlood3D;
  private audio = new SoundFX();
  private ro: ResizeObserver;

  // Valorant / WuWa Two-Stage Raycast Aiming, Dynamic Crosshair & Hit Feedback State
  private raycaster = new THREE.Raycaster();
  private aimCenterNdc = new THREE.Vector2(0, 0);
  private aimPointWorld = new THREE.Vector3();
  private aimTargetSoldier: Soldier | null = null;
  private aimTargetZone: 'head' | 'body' | null = null;
  private aimTargetDist = 0;
  private shotBloom = 0;
  private hitmarkerState: { kind: 'hit' | 'headshot' | 'kill'; id: number; until: number } | null = null;
  private hitmarkerSeq = 1;
  private popupSeq = 1;
  private worldPopups: WorldPopup[] = [];
  private pingCtx: AudioContext | null = null;

  private heroUnit: UnitType = 'king';
  private sovereignKing: Soldier | null = null;
  private sovereignRing: THREE.Mesh | null = null;
  private generalRing: THREE.Mesh | null = null;
  private highKingPrevHp = HIGH_KING_MAX_HP;
  private highKingAlertUntil = 0;
  private playerMaxHp = KNIGHT_MAX_HP;
  private possessions = 0;
  private isLastStand = false;

  // Fort-vs-Fort War Staging State (never starts war immediately!)
  private warPhase: WarPhase = 'muster';
  private armyOrder: ArmyOrder = 'hold';
  private ourFortLabel = 'FORT VALERION';
  private enemyFortLabel = 'IRON FRONTIER CAMP';
  private enemyKingdomId: KingdomId = 'frontier';
  private targetFortId: string | null = null;
  private ourFortPos = new THREE.Vector3();
  private enemyCampPos = new THREE.Vector3();
  private frontDir = new THREE.Vector3(0, 0, 1);
  private frontRight = new THREE.Vector3(-1, 0, 0);
  private frontYaw = 0;
  private enemyYaw = Math.PI;
  private ourReinforcementsLeft = 6;
  private enemyReinforcementsLeft = 10;
  private campGroup: THREE.Group | null = null;
  private campBanners: Array<{ mesh: THREE.Mesh; orig: Float32Array; phase: number }> = [];
  private borderLineGroup: THREE.Group | null = null;
  private frontlineAlertShown = false;

  // WuWa-style Lock-On system & 3D spinning golden reticle
  private lockTarget: Soldier | null = null;
  private lockMarker: THREE.Group;

  private forts: KingdomFort[] = createInitialForts();
  private soldiers: Soldier[] = [];
  private blueBuf: Soldier[] = [];
  private redBuf: Soldier[] = [];
  private pieces: Debris[] = [];
  private projectiles: Flight[] = [];
  private bombsFlying: BombFlight[] = [];

  private player: Soldier | null = null;
  private rosterCursor = 0;

  private raf = 0;
  private lastTs = 0;
  private elapsed = 0;
  private playTime = 0;
  private disposed = false;

  status: Status = 'playing';
  settings: Settings;
  goreMul = 1.45;
  litres = 0;
  kills = 0;
  perfect = 0;
  money = 1200;
  dayHour = 9.0;
  flashlight = true;
  mapOpen = false;

  weapon: WeaponId = 0;
  owned: boolean[] = [true, true, true, true, true, false, false, false, false, false];
  mag: number[] = WEAPONS.map((w) => w.mag);
  res: number[] = WEAPONS.map((w) => w.startRes);
  fireCD = 0;
  reloadT = 0;

  bombs: Record<BombKind, number> = { he: 2, flash: 1, smoke: 1, molotov: 1, c4: 0 };
  selectedBomb: BombKind = 'he';
  dashCD = 0;

  private keys = new Set<string>();
  private mouseDown = false;
  private rightDown = false;
  private attackQ = false;
  private dodgeQ = false;
  private jumpQ = false;

  private camYaw = Math.PI * 0.5;
  private camPitch = 0.22;
  private targetYaw = Math.PI * 0.5;
  private targetPitch = 0.22;
  private camDist = 6.2;
  private camMode = 0; // 0 = Balanced TPS, 1 = Close Over-The-Shoulder, 2 = Wide Tactical
  private camSmoothPos = new THREE.Vector3();
  private camSmoothLook = new THREE.Vector3();
  private camInit = false;
  private smoothMoveX = 0;
  private smoothMoveZ = 0;
  private rightDownAt = 0;
  private stepDist = 0;
  private lastStepPos = new THREE.Vector3();
  private contactShadows: THREE.InstancedMesh | null = null;
  private shadowDummy = new THREE.Object3D();
  private shakeAmt = 0;
  private slowMoT = 0;
  private slowMoScale = 1;
  private hitStop = 0;
  private pointerLocked = false;
  private lastMouse: { x: number; y: number } | null = null;

  private feed: { msg: string; until: number } | null = null;
  private banner: { title: string; sub: string; col: string; until: number } | null = null;
  private activeFortName: string | null = null;
  private activeFortProgress = 0;
  private activeFortKingdom: KingdomId | null = null;
  private spawnT = 3.0;
  private borderWarT = 6.0;
  private lastHudPush = 0;
  private onHud: (snap: WarsEarthHudSnap) => void;
  private onStats: (s: Stats) => void;

  private extractPos = lonLatToEarthXZ(128, 61);

  constructor(
    container: HTMLElement,
    settings: Settings,
    onHud: (snap: WarsEarthHudSnap) => void,
    onStats: (s: Stats) => void,
  ) {
    this.settings = { ...settings };
    this.goreMul = Math.max(0.6, settings.blood * 1.4);
    this.onHud = onHud;
    this.onStats = onStats;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 980);

    // Real Three.js Post-Processing Pipeline (ACES + crisp selective UnrealBloom + OutputPass!)
    // Threshold > 1.35 prevents bright white armor plates & ground rings from glowing like bulbs!
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.28, 1.45);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Build real Three.js PBR New Earth with GLSL ocean, GPU grass, nature GLTFs & masonry forts!
    this.earth = createWarsEarthWorld(this.scene, this.renderer, this.forts);
    this.effects = new Effects(this.scene);
    this.effects.intensity = Math.max(0.55, settings.blood * 0.95);
    this.battleBlood = new BattleBlood3D(this.scene);
    this.battleBlood.amount = Math.max(0.75, settings.blood * 1.25);

    // Ground marker rings distinguishing our Real High King (gold) from our General-King (teal)
    this.sovereignRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.18, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.sovereignRing.visible = false;
    this.scene.add(this.sovereignRing);

    this.generalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 0.98, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    this.generalRing.visible = false;
    this.scene.add(this.generalRing);

    // WuWa-style spinning golden lock-on diamond reticle
    this.lockMarker = new THREE.Group();
    const lRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 4),
      new THREE.MeshBasicMaterial({ color: 0xffdf55, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false }),
    );
    const lDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 1.0, depthTest: false }),
    );
    lRing.renderOrder = 999;
    lDot.renderOrder = 1000;
    this.lockMarker.add(lRing, lDot);
    this.lockMarker.visible = false;
    this.scene.add(this.lockMarker);

    // Soft radial ground contact shadows anchoring every warrior & Knight firmly to the terrain!
    const shCv = document.createElement('canvas');
    shCv.width = shCv.height = 64;
    const shCtx = shCv.getContext('2d')!;
    const shG = shCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    shG.addColorStop(0, 'rgba(0,0,0,0.52)');
    shG.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    shG.addColorStop(1, 'rgba(0,0,0,0)');
    shCtx.fillStyle = shG;
    shCtx.fillRect(0, 0, 64, 64);
    const shTex = new THREE.CanvasTexture(shCv);
    this.contactShadows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.65, 1.65).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
      MAX_ACTIVE_SOLDIERS + 12,
    );
    this.contactShadows.frustumCulled = false;
    this.scene.add(this.contactShadows);

    this.audio.enabled = settings.volume > 0.01;
    this.audio.unlock();

    this.ro = new ResizeObserver(() => this.resize(container));
    this.ro.observe(container);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    // Spawn at FORT VALERION with our army staged neatly at our fort and the enemy army across the valley!
    const homeFort = this.forts.find((f) => f.name === 'FORT VALERION') ?? this.forts[0];
    this.stageFortBattle(homeFort, 'frontier');

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private resize(container: HTMLElement) {
    if (this.disposed) return;
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  applySettings(s: Settings) {
    this.settings = { ...s };
    this.goreMul = Math.max(0.55, s.blood * 0.95);
    this.effects.intensity = Math.max(0.55, s.blood * 0.95);
    this.battleBlood.amount = Math.max(0.75, s.blood * 1.25);
    this.audio.enabled = s.volume > 0.01;
  }

  /**
   * Player uses NATIVE Wars GitHub character models directly — zero chibi / GLB override!
   */
  private spawnPlayerWarrior(x: number, z: number, unit: UnitType) {
    const wasHighKing = this.player !== null && this.player === this.sovereignKing;
    if (this.player) {
      this.scene.remove(this.player.root);
      this.soldiers = this.soldiers.filter((s) => s !== this.player);
    }
    this.heroUnit = unit;
    const warrior = new Soldier('blue', unit, this, x, z, this.camYaw);
    warrior.controlled = true;
    const boostedHp = wasHighKing ? HIGH_KING_MAX_HP : Math.max(KNIGHT_MAX_HP, warrior.spec.hp);
    warrior.hp = boostedHp;
    this.playerMaxHp = boostedHp;
    if (wasHighKing) {
      warrior.isSovereignKing = true;
      this.sovereignKing = warrior;
    }
    this.player = warrior;
    this.soldiers.push(warrior);
    this.scene.add(warrior.root);
  }

  /** Roll a random native Wars warrior (all 113 incl. Dragon!) or jump directly to any chosen unit! */
  rollRandomWarrior(forceUnit?: UnitType) {
    if (!this.player) return;
    const px = this.player.root.position.x;
    const pz = this.player.root.position.z;
    const next = forceUnit ?? UNIT_TYPES[Math.floor(Math.random() * UNIT_TYPES.length)];
    this.spawnPlayerWarrior(px, pz, next);
    const sp = UNIT_SPECS[next];
    this.showBanner(sp.name.toUpperCase(), `${sp.role.toUpperCase()} · ${sp.era.toUpperCase()}`, '#fbbf24');
    this.sound('horn', 0.6);
    this.pushHud(true);
  }

  /** Spawn ANY of the 113 Wars warriors right next to the player as an ally or enemy! */
  spawnUnitNearPlayer(unit: UnitType, team: Team) {
    if (!this.player) return;
    const p = this.player.root.position;
    const dist = team === 'blue' ? 4.2 : 10.5;
    const a = this.camYaw + (Math.random() - 0.5) * 0.9;
    const spot = nearestDryLandXZ(p.x + Math.sin(a) * dist, p.z + Math.cos(a) * dist);
    this.spawnSoldier(team, unit, spot.x, spot.z, a + Math.PI);
    const sp = UNIT_SPECS[unit];
    this.pushFeed(`${team === 'blue' ? 'ALLY' : 'FOE'} SPAWNED: ${sp.name.toUpperCase()}`);
    this.sound('horn', 0.45);
  }

  private toggleLockOn() {
    if (!this.player) return;
    if (this.lockTarget) {
      this.lockTarget = null;
      this.pushFeed('LOCK-ON RELEASED');
      return;
    }
    let best: Soldier | null = null;
    let bestD = 20;
    const p = this.player.root.position;
    for (const s of this.soldiers) {
      if (s.team !== 'red' || s.dead) continue;
      const d = s.root.position.distanceTo(p);
      if (d < bestD) { bestD = d; best = s; }
    }
    this.lockTarget = best;
    if (best) {
      this.sound('dash', 0.45);
      this.pushFeed(`LOCKED: ${best.name.toUpperCase()}`);
    }
  }

  private spawnSoldier(team: Team, unit: UnitType, x: number, z: number, yaw = random(0, Math.PI * 2)): Soldier {
    const s = new Soldier(team, unit, this, x, z, yaw);
    this.soldiers.push(s);
    this.scene.add(s.root);
    return s;
  }

  private clearStageProps() {
    if (this.campGroup) {
      this.scene.remove(this.campGroup);
      this.campGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      this.campGroup = null;
      this.campBanners = [];
    }
    if (this.borderLineGroup) {
      this.scene.remove(this.borderLineGroup);
      this.borderLineGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      this.borderLineGroup = null;
    }
  }

  /**
   * Builds a visible forward fort/war-camp structure (timber palisade, flanking towers,
   * glowing blooming braziers, waving banners & capture ring) for whichever side holds a field camp.
   */
  private buildCampProps(pos: THREE.Vector3, facingYaw: number, colorHex: number, isEnemyCamp: boolean) {
    const grp = new THREE.Group();
    grp.position.set(pos.x, 0, pos.z);
    grp.rotation.y = facingYaw;

    const woodMat = new THREE.MeshStandardMaterial({ color: isEnemyCamp ? 0x4b2f22 : 0x5c4632, roughness: 0.88, metalness: 0.08 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: isEnemyCamp ? 0x3b3336 : 0x5f6772, roughness: 0.82, metalness: 0.12 });
    const trimMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55, metalness: 0.25 });
    const flameMat = new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: isEnemyCamp ? 0xff4411 : 0x22d3ee, emissiveIntensity: 2.6, roughness: 0.35 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b1f18, roughness: 0.85 });

    // Front flanking palisade wings (wide 6.4m center gate opening straight along +Z local!)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 0.7), woodMat);
      wing.position.set(side * 6.6, 1.1, 0);
      wing.castShadow = true;
      wing.receiveShadow = true;
      grp.add(wing);

      // Palisade pointed stakes along top
      for (let i = 0; i < 6; i++) {
        const stake = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 5), woodMat);
        stake.position.set(side * (3.7 + i * 1.15), 2.55, 0);
        grp.add(stake);
      }

      // Gatehouse flanking watchtower
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 4.2, 8), stoneMat);
      tower.position.set(side * 3.35, 2.1, 0.4);
      tower.castShadow = true;
      tower.receiveShadow = true;
      grp.add(tower);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.5, 8), trimMat);
      cap.position.set(side * 3.35, 4.95, 0.4);
      grp.add(cap);

      // Blazing gatehouse brazier
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 1.25, 6), stoneMat);
      bowl.position.set(side * 3.35, 0.62, 2.2);
      grp.add(bowl);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), flameMat);
      flame.position.set(side * 3.35, 1.48, 2.2);
      grp.add(flame);

      // Back war tent behind palisade
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.8, 4), trimMat);
      tent.position.set(side * 5.2, 1.4, -4.8);
      tent.rotation.y = Math.PI * 0.25;
      tent.castShadow = true;
      grp.add(tent);
    }

    // Tall fluttering faction banners
    for (const bx of [-8.8, -3.35, 3.35, 8.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 5.6, 6), poleMat);
      pole.position.set(bx, 2.8, bx === -3.35 || bx === 3.35 ? 0.9 : 0);
      grp.add(pole);

      const fGeo = new THREE.PlaneGeometry(1.9, 1.0, 8, 2);
      fGeo.translate(0.95, 4.95, 0);
      const fMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide });
      const flag = new THREE.Mesh(fGeo, fMat);
      flag.position.set(bx, 0, bx === -3.35 || bx === 3.35 ? 0.9 : 0);
      grp.add(flag);
      const posAttr = fGeo.getAttribute('position');
      this.campBanners.push({ mesh: flag, orig: new Float32Array(posAttr.array as Float32Array), phase: bx * 0.7 });
    }

    // Ground capture / muster ring inside the camp
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 5.1, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.68 }),
    );
    ring.position.set(0, 0.06, -1.5);
    grp.add(ring);

    this.scene.add(grp);
    this.campGroup = grp;
  }

  /**
   * Subtle golden-red frontier line midway between our Fort and the Enemy Army so the player
   * can literally see where no-man's-land begins.
   */
  private buildFrontierLine(midPos: THREE.Vector3, facingYaw: number, enemyColorHex: number) {
    const grp = new THREE.Group();
    grp.position.set(midPos.x, 0, midPos.z);
    grp.rotation.y = facingYaw;

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 0.42).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }),
    );
    line.position.y = 0.05;
    grp.add(line);

    // Low wooden frontier pennant markers along the border
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.85 });
    const penMat = new THREE.MeshBasicMaterial({ color: enemyColorHex, side: THREE.DoubleSide });
    for (let x = -15; x <= 15; x += 7.5) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.9, 5), poleMat);
      pole.position.set(x, 0.95, 0);
      grp.add(pole);
      const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.36), penMat);
      pen.position.set(x + 0.38, 1.65, 0);
      grp.add(pen);
    }

    this.scene.add(grp);
    this.borderLineGroup = grp;
  }

  /**
   * Remove all existing AI soldiers and stage a clean, authentic Fort-vs-Fort standoff:
   * - Our Valerion Army stands in neat battle ranks AT OUR FORT.
   * - Enemy Army stands in neat battle ranks ON THE OTHER SIDE (~48m away across dry land).
   * - War starts in `muster` phase — NOBODY fights until the player blows the war horn (Enter),
   *   advances past the frontier line, or attacks!
   */
  private stageFortBattle(fort: KingdomFort, forceEnemyKingdom?: KingdomId) {
    this.clearStageProps();
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      this.scene.remove(this.soldiers[i].root);
    }
    this.soldiers.length = 0;
    this.player = null;
    this.lockTarget = null;
    for (const p of this.projectiles) this.scene.remove(p.object);
    this.projectiles.length = 0;
    for (const b of this.bombsFlying) this.scene.remove(b.mesh);
    this.bombsFlying.length = 0;

    const rawFp = lonLatToEarthXZ(fort.lon, fort.lat);
    const fortDry = nearestDryLandXZ(rawFp.x, rawFp.z);
    const axis = findDryBattlefieldAxis(fortDry.x, fortDry.z);

    const fortIsAllied = KINGDOMS[fort.kingdom].allied;
    if (fortIsAllied) {
      // Defending / launching from our own real 3D Fort! Enemy sets up a forward camp across the valley.
      this.ourFortPos.set(fortDry.x, 0, fortDry.z);
      this.frontDir.set(axis.dx, 0, axis.dz).normalize();
      this.enemyCampPos.set(
        clamp(fortDry.x + this.frontDir.x * BATTLEFIELD_DIST, -EARTH_HALF_W + 14, EARTH_HALF_W - 14),
        0,
        clamp(fortDry.z + this.frontDir.z * BATTLEFIELD_DIST, -EARTH_HALF_D + 14, EARTH_HALF_D - 14),
      );
      this.enemyKingdomId = forceEnemyKingdom ?? 'frontier';
      this.ourFortLabel = fort.name;
      this.enemyFortLabel = `${KINGDOMS[this.enemyKingdomId].short} CAMP`;
      this.targetFortId = null;
    } else {
      // Assaulting a REAL 3D enemy fort! Their army holds THAT fort; our army stages our siege camp across the valley!
      this.enemyCampPos.set(fortDry.x, 0, fortDry.z);
      this.frontDir.set(-axis.dx, 0, -axis.dz).normalize();
      this.ourFortPos.set(
        clamp(fortDry.x - this.frontDir.x * BATTLEFIELD_DIST, -EARTH_HALF_W + 14, EARTH_HALF_W - 14),
        0,
        clamp(fortDry.z - this.frontDir.z * BATTLEFIELD_DIST, -EARTH_HALF_D + 14, EARTH_HALF_D - 14),
      );
      this.enemyKingdomId = fort.kingdom;
      this.ourFortLabel = 'VALERION SIEGE CAMP';
      this.enemyFortLabel = fort.name;
      this.targetFortId = fort.id;
    }

    this.frontRight.set(-this.frontDir.z, 0, this.frontDir.x);
    this.frontYaw = Math.atan2(this.frontDir.x, this.frontDir.z);
    this.enemyYaw = Math.atan2(-this.frontDir.x, -this.frontDir.z);

    // Visual camp prop on whichever end doesn't already have a real 3D stone fort
    if (fortIsAllied) {
      this.buildCampProps(this.enemyCampPos, this.enemyYaw, KINGDOMS[this.enemyKingdomId].colorHex, true);
    } else {
      this.buildCampProps(this.ourFortPos, this.frontYaw, KINGDOMS.valerion.colorHex, false);
    }

    // Clear any nature props/boulders inside the active battle valley & enemy camp!
    this.earth.clearBattlefieldCorridor(this.ourFortPos, this.enemyCampPos, 17);

    // Visual frontier line halfway between the two armies
    const mid = this.ourFortPos.clone().lerp(this.enemyCampPos, 0.5);
    this.buildFrontierLine(mid, this.frontYaw, KINGDOMS[this.enemyKingdomId].colorHex);
    this.battleBlood.reset(mid.x, mid.z);

    // Reset royal hierarchy for this battle
    this.sovereignKing = null;
    this.possessions = 0;
    this.isLastStand = false;
    this.highKingPrevHp = HIGH_KING_MAX_HP;
    this.highKingAlertUntil = 0;
    this.weapon = 0;

    // 1. Place our REAL HIGH KING inside our Fort courtyard with 2 loyal Royal Guards!
    const kingBackDist = fortIsAllied ? 2.6 : -2.6;
    const kingPos = this.ourFortPos.clone().addScaledVector(this.frontDir, kingBackDist);
    const highKing = this.spawnSoldier('blue', 'king', kingPos.x, kingPos.z, this.frontYaw);
    highKing.isSovereignKing = true;
    highKing.hp = HIGH_KING_MAX_HP;
    highKing.holdActive = true;
    highKing.holdPost = kingPos.clone();
    highKing.holdYaw = this.frontYaw;
    highKing.defendRadius = 15.0;
    this.sovereignKing = highKing;

    for (const side of [-1, 1]) {
      const gx = kingPos.x + this.frontDir.x * 1.4 + this.frontRight.x * (side * 2.1);
      const gz = kingPos.z + this.frontDir.z * 1.4 + this.frontRight.z * (side * 2.1);
      const guard = this.spawnSoldier('blue', side < 0 ? 'paladin' : 'templar', gx, gz, this.frontYaw);
      guard.isRoyalGuard = true;
      guard.holdActive = true;
      guard.holdPost = new THREE.Vector3(gx, 0, gz);
      guard.holdYaw = this.frontYaw;
      guard.defendRadius = 16.0;
    }

    // 2. Place US — the GENERAL-KING — leading the field army outside our fort gate!
    const gateClear = fortIsAllied ? (fort.isCapital ? 15.6 : 11.4) : 5.6;
    const playerSpawn = this.ourFortPos.clone().addScaledVector(this.frontDir, gateClear + 2.6);
    this.camYaw = this.frontYaw;
    this.targetYaw = this.frontYaw;
    this.camPitch = 0.14;
    this.targetPitch = 0.14;
    this.camDist = 6.8;
    this.camInit = false;
    this.heroUnit = 'king';
    this.spawnPlayerWarrior(playerSpawn.x, playerSpawn.z, this.heroUnit);

    // 3. Spawn OUR FIELD ARMY in crisp battle lines at our Fort (holding formation!)
    this.spawnFormationArmy('blue', 'valerion', this.ourFortPos, this.frontDir, this.frontYaw, gateClear);

    // 4. Spawn ENEMY ARMY in crisp battle lines across the valley at their Fort/Camp (holding formation!)
    const enemyGateClear = !fortIsAllied ? (fort.isCapital ? 15.6 : 11.4) : 5.6;
    this.spawnFormationArmy('red', this.enemyKingdomId, this.enemyCampPos, this.frontDir.clone().negate(), this.enemyYaw, enemyGateClear);

    this.warPhase = 'muster';
    this.armyOrder = 'hold';
    this.ourReinforcementsLeft = 6;
    this.enemyReinforcementsLeft = fort.isCapital ? 12 : 8;
    this.frontlineAlertShown = false;

    const ekd = KINGDOMS[this.enemyKingdomId];
    this.showBanner(
      `${this.ourFortLabel} VS ${this.enemyFortLabel}`,
      `YOU ARE GENERAL-KING · HIGH KING SAFE IN FORT · ENTER FOR WAR`,
      ekd.color,
    );
    this.pushHud(true);
  }

  private spawnFormationArmy(
    team: Team,
    kingdomId: KingdomId,
    fortPos: THREE.Vector3,
    outDir: THREE.Vector3,
    faceYaw: number,
    gateClear: number,
  ) {
    const right = new THREE.Vector3(-outDir.z, 0, outDir.x);
    const isBlue = team === 'blue';
    const meleePool = isBlue
      ? OUR_MELEE_UNITS
      : KINGDOMS[kingdomId].warriors.filter((u) => !isRangedUnit(u));
    const rangedPool = isBlue
      ? OUR_RANGED_UNITS
      : KINGDOMS[kingdomId].warriors.filter((u) => isRangedUnit(u));
    const flankPool = isBlue ? OUR_FLANK_UNITS : KINGDOMS[kingdomId].warriors;

    const safeMelee = meleePool.length > 0 ? meleePool : KINGDOMS[kingdomId].warriors;
    const safeRanged = rangedPool.length > 0 ? rangedPool : KINGDOMS[kingdomId].warriors;

    const place = (unit: UnitType, forwardOff: number, lateralOff: number) => {
      const px = fortPos.x + outDir.x * forwardOff + right.x * lateralOff;
      const pz = fortPos.z + outDir.z * forwardOff + right.z * lateralOff;
      const s = this.spawnSoldier(team, unit, px, pz, faceYaw);
      s.holdActive = true;
      s.holdPost = new THREE.Vector3(px, 0, pz);
      s.holdYaw = faceYaw;
      s.followLeader = null;
      s.followOffset = null;
    };

    // Row 1: Shielded Infantry Front Line (6 warriors spaced cleanly across 11m!)
    const row1Count = isBlue ? 5 : 6;
    for (let i = 0; i < row1Count; i++) {
      const lat = (i - (row1Count - 1) * 0.5) * 2.15;
      if (isBlue && Math.abs(lat) < 0.6) continue; // keep clear center aisle for our Player Knight!
      const unit = safeMelee[(i + this.rosterCursor++) % safeMelee.length];
      place(unit, gateClear + 0.5, lat);
    }

    // Row 2: Archers / Musketeers / Ranged Support Line right behind Row 1
    const row2Count = 3;
    for (let i = 0; i < row2Count; i++) {
      const lat = (i - (row2Count - 1) * 0.5) * 2.8;
      const unit = safeRanged[(i + this.rosterCursor++) % safeRanged.length];
      place(unit, gateClear - 2.2, lat);
    }

    // Left & Right Wings: Mounted / Elite Champions flanking the formation!
    for (const side of [-1, 1]) {
      const unit = flankPool[(side > 0 ? 1 : 0) % flankPool.length];
      place(unit, gateClear + 0.2, side * 7.8);
    }
  }

  /**
   * Launch the real war! Both armies sound horns and march across the valley to clash.
   */
  startBattle() {
    if (this.warPhase === 'battle') return;
    if (this.warPhase === 'victory') {
      this.nextWave();
      return;
    }
    this.warPhase = 'battle';
    this.armyOrder = 'charge';
    this.spawnT = 5.5;
    for (const s of this.soldiers) {
      if (s === this.player || s.isSovereignKing || s.isRoyalGuard) continue;
      s.holdActive = false;
      s.followLeader = null;
      s.followOffset = null;
    }
    this.sound('horn', 1.0);
    this.shake(0.35);
    this.showBanner('WAR BEGINS — CHARGE!', 'F1 HOLD · F2 FOLLOW · F3 CHARGE', '#facc15');
    this.pushHud(true);
  }

  setArmyOrder(order: ArmyOrder) {
    this.armyOrder = order;
    if (!this.player) return;
    let idx = 0;
    for (const s of this.soldiers) {
      if (s === this.player || s.team !== 'blue' || s.dead || s.isSovereignKing || s.isRoyalGuard) continue;
      if (order === 'hold') {
        s.holdActive = true;
        s.holdPost = s.root.position.clone().setY(0);
        s.holdYaw = this.frontYaw;
        s.followLeader = null;
        s.followOffset = null;
      } else if (order === 'follow') {
        s.holdActive = false;
        s.followLeader = this.player;
        const side = idx % 2 === 0 ? -1 : 1;
        const row = Math.floor(idx / 2) + 1;
        s.followOffset = new THREE.Vector3(
          -this.frontDir.x * (2.2 * row) + this.frontRight.x * (side * 2.1),
          0,
          -this.frontDir.z * (2.2 * row) + this.frontRight.z * (side * 2.1),
        );
        idx++;
      } else {
        s.holdActive = false;
        s.followLeader = null;
        s.followOffset = null;
        if (this.warPhase === 'muster') this.startBattle();
      }
    }
    this.sound('horn', 0.48);
    this.pushFeed(order === 'hold' ? 'ARMY ORDER: HOLD LINE' : order === 'follow' ? 'ARMY ORDER: FOLLOW ME' : 'ARMY ORDER: CHARGE!');
    this.pushHud(true);
  }

  /**
   * Muster a fresh wave of the opposing Kingdom's army at their fort without chaos.
   */
  nextWave() {
    if (!this.player) return;
    const isRealEnemyFort = this.targetFortId !== null;
    const gateClear = isRealEnemyFort ? 11.2 : 5.2;
    this.spawnFormationArmy('red', this.enemyKingdomId, this.enemyCampPos, this.frontDir.clone().negate(), this.enemyYaw, gateClear);
    this.enemyReinforcementsLeft = 10;
    this.ourReinforcementsLeft = 6;
    this.warPhase = 'muster';
    this.armyOrder = 'hold';
    for (const s of this.soldiers) {
      if (s === this.player || s.team !== 'blue' || s.dead || s.isSovereignKing || s.isRoyalGuard) continue;
      s.holdActive = true;
      if (!s.holdPost) s.holdPost = s.root.position.clone().setY(0);
      s.holdYaw = this.frontYaw;
    }
    this.showBanner('ENEMY ARMY REGROUPED', 'PRESS ENTER WHEN READY FOR NEXT BATTLE', KINGDOMS[this.enemyKingdomId].color);
    this.pushHud(true);
  }

  /**
   * Teleport your Armored Knight straight to any Kingdom, Fort, or coordinate on real Earth!
   * ALWAYS stages a proper Fort-vs-Fort standoff in peaceful `muster` phase.
   */
  teleportLonLat(lon: number, lat: number, label?: string) {
    if (!this.player) return;
    this.mapOpen = false;
    const targetFort = nearestFort(this.forts, lon, lat);
    if (targetFort) {
      const dist = Math.hypot(targetFort.lon - lon, targetFort.lat - lat);
      if (dist < 18) {
        this.stageFortBattle(targetFort);
        if (label) {
          this.showBanner(`${label}`, `ARMY STAGED · PRESS ENTER TO SOUND WAR HORN`, KINGDOMS[this.enemyKingdomId].color);
        }
        this.sound('dash', 0.65);
        return;
      }
    }
    // Otherwise stage against the local kingdom's nearest fort!
    const kid = earthKingdomAtXZ(...Object.values(lonLatToEarthXZ(lon, lat)) as [number, number]);
    const fallbackFort = this.forts.find((f) => f.kingdom === kid) ?? this.forts[0];
    this.stageFortBattle(fallbackFort, KINGDOMS[kid].allied ? 'frontier' : kid);
    this.sound('dash', 0.65);
  }

  toggleMap() {
    this.mapOpen = !this.mapOpen;
    if (this.mapOpen) this.exitPointerLock();
    this.pushHud(true);
  }

  toggleDayNight() {
    const h = this.dayHour;
    this.dayHour = h < 12 ? 18.2 : h < 20 ? 23.0 : 9.0;
    const lbl = this.dayHour >= 20 ? 'NIGHT · UNDEAD INVASION' : this.dayHour >= 17 ? 'DUSK' : 'DAYLIGHT';
    this.showBanner(lbl, this.dayHour >= 20 ? 'F: FLASHLIGHT · ZOMBIES & VAMPIRES RISING!' : 'CLEAR VISIBILITY', this.dayHour >= 20 ? '#84cc16' : '#fde047');
    this.pushHud(true);
  }

  stats(): Stats {
    return {
      status: this.status,
      kills: this.kills,
      time: this.playTime,
      litres: this.litres,
      dodges: this.perfect,
      perfect: this.perfect,
    };
  }

  // ---- Input Handlers
  private requestPointerLock() {
    try {
      if (typeof this.renderer.domElement.requestPointerLock === 'function') {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch { /* ignore */ }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    } catch { /* ignore */ }
  }

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onWheel = (e: WheelEvent) => {
    if (this.mapOpen) return;
    this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 0.9, 3.8, 16);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.status !== 'playing' || this.mapOpen) return;
    this.audio.unlock();
    if (!this.pointerLocked) this.requestPointerLock();
    if (e.button === 0) {
      this.mouseDown = true;
      this.attackQ = true;
      if (this.weapon > 0) this.fireGun();
    } else if (e.button === 1) {
      e.preventDefault();
      this.toggleLockOn();
    } else if (e.button === 2) {
      this.rightDown = true;
      this.rightDownAt = performance.now();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
    if (e.button === 2) {
      // Quick tap RMB = Dodge Roll; Hold RMB = Raise Heater Shield Guard/Parry!
      if (this.rightDown && performance.now() - this.rightDownAt < 210) {
        this.dodgeQ = true;
      }
      this.rightDown = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.status !== 'playing' || this.mapOpen) return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this.lastMouse) {
      const rx = e.clientX - this.lastMouse.x;
      const ry = e.clientY - this.lastMouse.y;
      if (Math.abs(rx) < 90 && Math.abs(ry) < 90) {
        dx = rx;
        dy = ry;
      }
    }
    this.lastMouse = { x: e.clientX, y: e.clientY };
    const ads = this.isAdsActive();
    const sensX = ads ? 0.0012 : 0.0021;
    const sensY = ads ? 0.0011 : 0.0018;
    this.targetYaw -= dx * sensX;
    this.targetPitch = clamp(this.targetPitch + dy * sensY, -0.22, 0.85);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Enter') {
      e.preventDefault();
      if (this.warPhase === 'muster') this.startBattle();
      else if (this.warPhase === 'victory') this.nextWave();
      return;
    }
    if (e.code === 'F1') { e.preventDefault(); this.setArmyOrder('hold'); return; }
    if (e.code === 'F2') { e.preventDefault(); this.setArmyOrder('follow'); return; }
    if (e.code === 'F3') { e.preventDefault(); this.setArmyOrder('charge'); return; }
    if (e.code === 'KeyM') { this.toggleMap(); return; }
    if (e.code === 'KeyN') { this.toggleDayNight(); return; }
    if (e.code === 'KeyH') { this.rollRandomWarrior(); return; }
    if (e.code === 'Tab') { e.preventDefault(); this.toggleLockOn(); return; }
    if (e.code === 'KeyF') {
      this.flashlight = !this.flashlight;
      this.pushFeed(this.flashlight ? 'FLASHLIGHT: ON' : 'FLASHLIGHT: OFF');
      return;
    }
    if (e.code === 'Space') this.jumpQ = true;
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') { this.dodgeQ = true; return; }
    if (e.code === 'KeyG') {
      this.camMode = (this.camMode + 1) % 3;
      this.camDist = this.camMode === 0 ? 6.2 : this.camMode === 1 ? 4.1 : 10.8;
      this.pushFeed(this.camMode === 0 ? 'CAM: THIRD-PERSON' : this.camMode === 1 ? 'CAM: OVER-SHOULDER' : 'CAM: TACTICAL WIDE');
      return;
    }
    if (e.code === 'KeyE') { this.shadowDash(); return; }
    if (e.code === 'KeyR' && this.weapon > 0) { this.startReload(); return; }
    if (e.code === 'KeyZ') { this.throwBomb('he'); return; }
    if (e.code === 'KeyX') { this.throwBomb('flash'); return; }
    if (e.code === 'KeyC') { this.throwBomb('smoke'); return; }
    if (e.code === 'KeyT') { this.throwBomb('molotov'); return; }
    if (e.code === 'KeyV') { this.throwBomb('c4'); return; }

    const digit = e.code.startsWith('Digit') ? parseInt(e.code.slice(5), 10) : -1;
    if (digit >= 0 && digit <= 9) {
      const idx = (digit === 0 ? 9 : digit - 1) as WeaponId;
      if (this.owned[idx]) {
        this.weapon = idx;
        this.pushFeed(WEAPONS[idx].name);
      }
    } else if (e.code === 'KeyQ') {
      this.weapon = this.weapon === 0 ? 1 : 0;
      this.pushFeed(WEAPONS[this.weapon].name);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private startReload() {
    const w = WEAPONS[this.weapon];
    if (w.melee || this.reloadT > 0 || this.mag[this.weapon] >= w.mag || this.res[this.weapon] <= 0) return;
    this.reloadT = w.reloadDur;
    this.sound('rifleReload', 0.55);
  }

  private isAdsActive(): boolean {
    if (!this.rightDown || !this.player || this.player.dead) return false;
    if (this.weapon > 0) return true;
    return 'projectile' in WARS_WEAPONS[this.player.gear];
  }

  /**
   * Valorant-style crisp Web Audio hit / headshot / kill confirm pings!
   */
  private playHitPing(kind: 'hit' | 'headshot' | 'kill') {
    if (this.settings.volume <= 0.01) return;
    try {
      if (!this.pingCtx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.pingCtx = new AC();
      }
      if (this.pingCtx.state === 'suspended') this.pingCtx.resume().catch(() => {});
      const ctx = this.pingCtx;
      const now = ctx.currentTime;
      const vol = this.settings.volume * 0.24;

      const tone = (freq: number, endFreq: number, dur: number, delay: number, type: OscillatorType, gainMul = 1) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + dur);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(vol * gainMul, now + delay + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      };

      if (kind === 'headshot') {
        tone(1480, 1340, 0.11, 0, 'triangle', 1.35);
        tone(2240, 1980, 0.09, 0.004, 'sine', 0.9);
      } else if (kind === 'kill') {
        tone(880, 820, 0.09, 0, 'triangle', 1.1);
        tone(1320, 1260, 0.16, 0.055, 'sine', 1.25);
      } else {
        tone(420, 190, 0.055, 0, 'triangle', 0.85);
      }
    } catch { /* ignore audio errors */ }
  }

  private pushHitFeedback(point: THREE.Vector3, damage: number, kind: 'hit' | 'headshot' | 'kill') {
    this.hitmarkerState = { kind, id: this.hitmarkerSeq++, until: this.elapsed + (kind === 'hit' ? 0.18 : 0.28) };
    const label = kind === 'kill' ? `KILL ${Math.round(damage)}` : kind === 'headshot' ? `${Math.round(damage)}!` : `${Math.round(damage)}`;
    this.worldPopups.push({
      id: this.popupSeq++,
      pos: point.clone().add(vec(random(-0.22, 0.22), 0.35, random(-0.22, 0.22))),
      text: label,
      kind,
      age: 0,
      duration: kind === 'hit' ? 0.55 : 0.85,
    });
    if (this.worldPopups.length > 18) this.worldPopups.shift();
    this.playHitPing(kind);
  }

  /**
   * Two-Stage TPS Aiming (Stage 1: exact screen-center camera raycast -> world target & body zone).
   * Eliminates ALL over-the-shoulder parallax error so bullets, arrows, and bolts land dead-center!
   */
  private computeCrosshairTarget() {
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.aimCenterNdc, this.camera);
    const rayOrigin = this.raycaster.ray.origin;
    const rayDir = this.raycaster.ray.direction;
    const farPoint = rayOrigin.clone().addScaledVector(rayDir, 120);

    let bestT = 120;
    if (rayDir.y < -0.001) {
      const gt = -rayOrigin.y / rayDir.y;
      if (gt > 1.5 && gt < bestT) bestT = gt;
    }

    let bestSoldier: Soldier | null = null;
    let bestZone: 'head' | 'body' | null = null;
    let bestPoint: THREE.Vector3 | null = null;

    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      if (s.team !== 'red' || s.dead) continue;
      const hit = cast(rayOrigin, farPoint, 0.14, s.boxes.entries, null, s.type);
      if (!hit) continue;
      const d = hit.point.distanceTo(rayOrigin);
      if (d < 1.2 || d >= bestT) continue;
      bestT = d;
      bestSoldier = s;
      bestPoint = hit.point.clone();
      bestZone = hit.zone === 'head' || hit.zone === 'mountHead' ? 'head' : 'body';
    }

    if (bestSoldier && bestPoint) {
      this.aimTargetSoldier = bestSoldier;
      this.aimTargetZone = bestZone;
      this.aimTargetDist = this.player ? Math.round(bestPoint.distanceTo(this.player.root.position)) : Math.round(bestT);
      this.aimPointWorld.copy(bestPoint);
    } else {
      this.aimTargetSoldier = null;
      this.aimTargetZone = null;
      this.aimTargetDist = Math.round(bestT);
      this.aimPointWorld.copy(rayOrigin).addScaledVector(rayDir, bestT);
    }
  }

  private fireGun() {
    if (!this.player || this.player.dead || this.fireCD > 0 || this.reloadT > 0) return;
    const spec = WEAPONS[this.weapon];
    if (spec.melee) return;
    if (this.mag[this.weapon] <= 0) { this.startReload(); return; }
    if (this.warPhase === 'muster') this.startBattle();
    this.mag[this.weapon]--;
    this.fireCD = spec.fireCD;

    // Recompute exact screen-center crosshair convergence right on the shot frame!
    this.computeCrosshairTarget();

    const info = weaponIdToProjectile(this.weapon);
    const origin = this.player.root.position.clone().add(vec(0, 1.46, 0));
    const toTarget = this.aimPointWorld.clone().sub(origin);
    const baseDir = toTarget.lengthSq() > 0.01 ? toTarget.normalize() : vec(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    this.player.root.rotation.y = Math.atan2(baseDir.x, baseDir.z);
    origin.addScaledVector(baseDir, 0.72);

    this.muzzleFlash(origin, baseDir, this.weapon === 1 || this.weapon === 9 ? 'pistol' : this.weapon === 5 ? 'smg' : 'rifle');
    this.sound(info.sound, 0.78);
    this.shake(spec.shake * 0.032);

    // Valorant-style tight first-shot accuracy with dynamic bloom under movement / spraying
    const ads = this.isAdsActive();
    const moveMag = Math.hypot(this.smoothMoveX, this.smoothMoveZ);
    const effectiveSpread = spec.pellets > 1
      ? spec.spread
      : (ads ? 0.0018 : 0.0055) + moveMag * (ads ? 0.008 : 0.018) + this.shotBloom * 0.012;
    this.shotBloom = Math.min(1.0, this.shotBloom + (spec.auto ? 0.22 : 0.34));

    const dist = Math.max(2, this.aimPointWorld.distanceTo(origin));
    for (let i = 0; i < spec.pellets; i++) {
      const targetPt = this.aimPointWorld.clone();
      if (effectiveSpread > 0.0005) {
        const off = dist * effectiveSpread;
        targetPt.x += random(-off, off);
        targetPt.y += random(-off * 0.75, off * 0.75);
        targetPt.z += random(-off, off);
      }
      this.shoot(this.player, info.shot, origin, targetPt, info.dmg, info.pen, info.splash);
    }
  }

  private throwBomb(kind: BombKind) {
    if (!this.player || this.player.dead || this.bombs[kind] <= 0) return;
    this.bombs[kind]--;
    this.selectedBomb = kind;
    if (this.warPhase === 'muster') this.startBattle();
    const col = kind === 'he' ? 0xff5a28 : kind === 'flash' ? 0xe0f6ff : kind === 'smoke' ? 0x94a3b8 : kind === 'molotov' ? 0xff9d2e : 0xff2244;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 }),
    );
    mesh.position.copy(this.player.root.position).add(vec(0, 1.5, 0));
    this.scene.add(mesh);
    const fwd = vec(Math.sin(this.camYaw), 0.48, Math.cos(this.camYaw)).normalize();
    this.bombsFlying.push({ kind, mesh, vel: fwd.multiplyScalar(14.5), fuse: kind === 'c4' ? 2.4 : 1.15 });
    this.sound('grenadeThrow', 0.65);
    this.pushFeed(`THREW ${kind.toUpperCase()}!`);
  }

  private shadowDash() {
    if (!this.player || this.player.dead || this.dashCD > 0) return;
    this.dashCD = 2.4;
    const fwd = vec(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    this.ring(this.player.root.position, 0x38e8ff, 3.6, 0.36);
    this.player.root.position.addScaledVector(fwd, 5.4);
    this.player.root.position.x = clamp(this.player.root.position.x, -EARTH_HALF_W + 2, EARTH_HALF_W - 2);
    this.player.root.position.z = clamp(this.player.root.position.z, -EARTH_HALF_D + 2, EARTH_HALF_D - 2);
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.55);
    this.ring(this.player.root.position, 0x38e8ff, 3.8, 0.42);
    this.sound('dash', 0.72);
    this.pushFeed('SHADOW DASH!');
  }

  private pushFeed(msg: string) {
    this.feed = { msg, until: this.elapsed + 2.4 };
  }

  private showBanner(title: string, sub: string, col: string) {
    this.banner = { title, sub, col, until: this.elapsed + 3.0 };
  }

  // ---- Wars `World` interface wired directly to Battleworld's layered glossy liquid blood!
  sound(kind: SoundKind, gain = 1, pan = 0) {
    this.audio.play(kind, gain * this.settings.volume, pan);
  }

  effect(kind: Burst, point: THREE.Vector3, dir?: THREE.Vector3, strength = 1) {
    const isBlood = kind === 'blood' || kind === 'bloodMist' || kind === 'bloodGreen' || kind === 'bloodZombie' || kind === 'bloodDemon';
    if (isBlood) {
      const bk: BattleBloodKind =
        kind === 'bloodGreen' || kind === 'bloodZombie' ? 'green' : 'red';
      const d = dir ?? Y;
      this.battleBlood.spray(point, d, Math.max(0.5, strength * 0.9), bk);
      if (strength >= 0.65) this.battleBlood.groundSplat(point, d, Math.min(1.6, strength * 0.8), bk);
      this.litres = this.battleBlood.litres;
      return;
    }
    this.effects.emit(kind, point, dir, strength);
  }

  muzzleFlash(origin: THREE.Vector3, dir: THREE.Vector3, caliber?: 'pistol' | 'rifle' | 'smg' | 'musket' | 'cannon') {
    this.effects.muzzleFlash(origin, dir, caliber);
  }

  explode(point: THREE.Vector3, radius: number, kind: 'fire' | 'hex' | 'plasma' | 'dragon' = 'fire', team?: Team) {
    this.effects.explode(point, radius, kind, team);
    this.sound('explosion', 0.85);
    this.shake(0.6);
    for (const s of this.soldiers) {
      const d = s.root.position.distanceTo(point);
      if (d > radius + 1.2 || s.dead) continue;
      if (s === this.player && s.invulnTimer > 0) continue;
      const falloff = clamp(1 - d / (radius + 1.2), 0.2, 1);
      const pushDir = s.root.position.clone().sub(point).setY(0.35).normalize();
      s.receive(
        { t: 0, zone: 'torso', part: 'rider', point: s.root.position.clone().add(vec(0, 1.1, 0)), normal: pushDir.clone().negate() },
        { damage: 155 * falloff, force: 8.8 * falloff, penetration: 0.9, kind: 'blunt', dir: pushDir, sever: falloff > 0.52 },
      );
      const bk = battleBloodKindForUnit(s);
      this.battleBlood.spray(s.root.position.clone().add(vec(0, 1.0, 0)), pushDir, 1.4 * falloff, bk);
      this.battleBlood.addPool(s.root.position, 1.15 * falloff, bk);
      this.litres = this.battleBlood.litres;
    }
  }

  spill(pos: THREE.Vector3, size: number, tone: BloodTone = 'red') {
    const bk = toneToBattleBlood(tone);
    this.battleBlood.addPool(pos, Math.max(0.45, size * 0.85), bk);
    this.litres = this.battleBlood.litres;
  }

  streak(pos: THREE.Vector3, dir: THREE.Vector3, size: number, tone: BloodTone = 'red') {
    const bk = toneToBattleBlood(tone);
    this.battleBlood.groundSplat(pos, dir, Math.max(0.4, size * 0.9), bk);
    this.litres = this.battleBlood.litres;
  }

  ring(point: THREE.Vector3, colorHex = 0xffffff, maxScale = 2.5, duration = 0.4) {
    this.effects.ring(point, colorHex, maxScale, duration);
  }

  slash(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0xffffff, width = 0.14) {
    this.effects.slash(from, to, colorHex, width);
  }

  event(team: Team, text: string) {
    this.pushFeed(text);
    if (team === 'blue' && /slain|killed|down|severed/i.test(text)) {
      this.litres += 0.24 * this.goreMul;
    }
  }

  impact(amount: number) {
    this.hitStop = Math.max(this.hitStop, Math.min(0.08, amount * 0.04));
    this.shake(Math.min(0.45, amount * 0.18));
  }

  drop(object: THREE.Object3D, dir: THREE.Vector3, flesh: boolean, power: number) {
    const piece = new Debris(object, dir, flesh, power);
    this.pieces.push(piece);
    this.scene.add(object);
    if (flesh) {
      this.litres += 0.36 * this.goreMul;
      this.effects.spot(object.position, 1.25 * this.goreMul, true, 'red');
    }
  }

  toppleMount(object: THREE.Object3D, side: number, restY: number, duration = 0.85, slideDist = 0.28) {
    const piece = Debris.topple(object, side, restY, duration, slideDist);
    this.pieces.push(piece);
    this.scene.add(object);
  }

  shoot(shooter: Soldier, kind: Projectile, origin: THREE.Vector3, aim: THREE.Vector3, damage: number, penetration: number, splash?: number) {
    const obj = missile(this.scene, kind, shooter.team);
    obj.position.copy(origin);

    // Bright tracer streak on bullets/balls/plasma so every shot is razor-readable!
    if (kind === 'bullet' || kind === 'ball' || kind === 'plasma') {
      const col = kind === 'plasma' ? 0x5cf2ff : shooter.team === 'blue' ? 0xffe596 : 0xff9b71;
      const tracer = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.032, kind === 'bullet' ? 1.85 : 1.05),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }),
      );
      tracer.position.set(0, 0, kind === 'bullet' ? -0.9 : -0.5);
      obj.add(tracer);
    }

    const baseSpeed = SHOTS[kind]?.speed ?? 38;
    const speed = shooter === this.player && (kind === 'bullet' || kind === 'ball' || kind === 'plasma')
      ? Math.max(baseSpeed, 115)
      : shooter === this.player && (kind === 'arrow' || kind === 'bolt')
        ? Math.max(baseSpeed, 46)
        : baseSpeed;

    // FIX CRITICAL BUG: `aim` is a 3D WORLD TARGET POINT (from Soldier.ts AND fireGun()),
    // NOT a direction vector! Subtract `origin` and add exact ballistic gravity compensation!
    const delta = aim.clone().sub(origin);
    const flatDist = Math.hypot(delta.x, delta.z);
    const flightT = flatDist / Math.max(1, speed);
    const g = kind === 'bullet' ? 0.35 : kind === 'plasma' ? 0.1 : kind === 'ball' ? 0.9 : (SHOTS[kind]?.gravity ?? 9.81);
    const dir = delta.clone();
    if (kind === 'arrow' || kind === 'bolt' || kind === 'harpoon' || kind === 'boulder' || kind === 'cannonball' || kind === 'grenade' || kind === 'fireball') {
      dir.y += 0.5 * g * flightT * flightT;
    }
    if (dir.lengthSq() < 1e-5) dir.set(0, 0, 1);
    dir.normalize();
    const vel = dir.multiplyScalar(speed);
    if (vel.lengthSq() > 0.01) obj.lookAt(origin.clone().add(vel));

    this.projectiles.push({
      object: obj,
      velocity: vel,
      team: shooter.team,
      kind,
      damage,
      penetration,
      splash,
      fromPlayer: shooter === this.player,
      age: 0,
    });
  }

  shake(amount: number) {
    this.shakeAmt = Math.max(this.shakeAmt, amount * Math.max(0.2, this.settings.shake));
  }

  recoil(amount: number) {
    this.camPitch = clamp(this.camPitch - amount * 0.02, -0.18, 0.95);
  }

  slowMo(duration: number, scale: number) {
    this.slowMoT = Math.max(this.slowMoT, duration);
    this.slowMoScale = scale;
  }

  damagePopup(_point: THREE.Vector3, _text: string, _kind: 'normal' | 'headshot' | 'crit' | 'block' | 'parry') {}

  onPlayerFeedback(kind: 'hit' | 'headshot' | 'parry' | 'dodge' | 'ult' | 'rampage') {
    if (this.warPhase === 'muster' && (kind === 'hit' || kind === 'headshot')) {
      this.startBattle();
    }
    if (kind === 'dodge') {
      this.perfect++;
      this.pushFeed('PERFECT DODGE! SLOW-MO');
      this.slowMo(0.45, 0.35);
    } else if (kind === 'headshot') {
      this.pushFeed('HEADSHOT!');
      this.shake(0.3);
    } else if (kind === 'parry') {
      this.pushFeed('SHIELD PARRY!');
    }
  }

  onRampage(_soldier: Soldier) {}

  allies(team: Team): Soldier[] {
    return this.soldiers.filter((s) => s.team === team && !s.dead);
  }

  // ---- Main Loop
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    if (this.status === 'playing' && !this.mapOpen) {
      if (this.hitStop > 0) this.hitStop -= rawDt;
      else {
        const dtScale = this.slowMoT > 0 ? this.slowMoScale : 1;
        if (this.slowMoT > 0) this.slowMoT -= rawDt;
        const dt = rawDt * dtScale;
        this.elapsed += rawDt;
        this.playTime += rawDt;
        this.dayHour = (this.dayHour + rawDt * (24 / 420)) % 24;
        this.stepSimulation(dt);
      }
    }

    this.updateCamera(rawDt);
    this.earth.syncForts(this.forts, this.elapsed);
    if (this.player) {
      this.earth.update(this.elapsed, this.dayHour, this.camera.position, this.player.root.position, this.camYaw, this.flashlight);
    }
    this.composer.render();

    if (now - this.lastHudPush > 75) {
      this.pushHud(false);
      this.lastHudPush = now;
    }
  };

  private stepFortCaptures(dt: number) {
    if (!this.player || this.player.dead) return;
    const p = this.player.root.position;
    const { lon, lat } = earthXZToLonLat(p.x, p.z);
    const nf = nearestFort(this.forts, lon, lat);

    this.activeFortName = null;
    this.activeFortProgress = 0;
    this.activeFortKingdom = null;

    for (const ft of this.forts) {
      ft.contested = Math.max(0, ft.contested - dt * 0.25);
    }

    if (!nf) return;
    const rawFp = lonLatToEarthXZ(nf.lon, nf.lat);
    const fp = nearestDryLandXZ(rawFp.x, rawFp.z);
    const d = Math.hypot(p.x - fp.x, p.z - fp.z);
    const capR = nf.isCapital ? 6.2 : 4.2;

    if (d <= capR) {
      this.activeFortName = nf.name;
      this.activeFortKingdom = nf.kingdom;
      this.activeFortProgress = nf.captureProgress;

      if (nf.kingdom !== 'valerion') {
        nf.contested = 1;
        const defenders = this.soldiers.filter((s) => s.team === 'red' && !s.dead && Math.hypot(s.root.position.x - fp.x, s.root.position.z - fp.z) < 6.5).length;
        if (defenders === 0) {
          nf.captureProgress = clamp(nf.captureProgress + dt * 0.34, 0, 1);
          this.activeFortProgress = nf.captureProgress;
          if (nf.captureProgress >= 1) {
            const oldName = KINGDOMS[nf.kingdom].name;
            nf.kingdom = 'valerion';
            this.money += nf.isCapital ? 1400 : 800;
            this.player.hp = Math.min(this.playerMaxHp, this.player.hp + 120);
            this.sound('horn', 0.85);
            this.ring(vec(fp.x, 0.1, fp.z), 0x2dd4bf, 6.2, 0.8);
            this.showBanner(`CAPTURED ${nf.name}!`, `SEIZED FROM ${oldName} · +$${nf.isCapital ? 1400 : 800}`, '#2dd4bf');
            // Deploy allied Knight defenders to hold the captured fort!
            for (let i = 0; i < 3; i++) {
              this.spawnSoldier('blue', i === 0 ? 'knight' : 'paladin', fp.x + random(-2, 2), fp.z + random(-2, 2));
            }
          }
        }
      }
    }
  }

  private stepSimulation(dt: number) {
    if (this.fireCD > 0) this.fireCD -= dt;
    if (this.dashCD > 0) this.dashCD -= dt;
    if (this.shotBloom > 0) this.shotBloom = Math.max(0, this.shotBloom - dt * 2.8);
    this.battleBlood.update(dt);
    for (let i = this.worldPopups.length - 1; i >= 0; i--) {
      const wp = this.worldPopups[i];
      wp.age += dt;
      wp.pos.y += dt * 1.1;
      if (wp.age >= wp.duration) this.worldPopups.splice(i, 1);
    }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const spec = WEAPONS[this.weapon];
        const need = spec.mag - this.mag[this.weapon];
        const take = Math.min(need, this.res[this.weapon]);
        this.mag[this.weapon] += take;
        this.res[this.weapon] -= take;
        this.pushFeed('RELOADED');
      }
    }
    if (this.mouseDown && this.weapon > 0 && WEAPONS[this.weapon].auto) this.fireGun();

    if (this.player && !this.player.dead) {
      let rawF = 0;
      let rawR = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawF += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawF -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawR += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawR -= 1;

      // TRUE camera-relative WASD steering! (cross(fwd, up) = (-cos, +sin))
      const fwdX = Math.sin(this.camYaw);
      const fwdZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);
      let goalX = fwdX * rawF + rightX * rawR;
      let goalZ = fwdZ * rawF + rightZ * rawR;
      const gLen = Math.hypot(goalX, goalZ);
      if (gLen > 1) {
        goalX /= gLen;
        goalZ /= gLen;
      }

      // Weighty armored-knight inertia smoothing so walking & stopping look real!
      const accel = gLen > 0.05 ? 9.5 : 13.0;
      const blend = 1 - Math.exp(-dt * accel);
      this.smoothMoveX += (goalX - this.smoothMoveX) * blend;
      this.smoothMoveZ += (goalZ - this.smoothMoveZ) * blend;

      // Two-stage Valorant/WuWa raycast straight through screen center (0, 0)!
      this.computeCrosshairTarget();

      const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.rightDown && gLen > 0.1;
      const isRangedHeld = this.weapon > 0 || 'projectile' in WARS_WEAPONS[this.player.gear];
      const input: PlayerInput = {
        moveX: this.smoothMoveX,
        moveZ: this.smoothMoveZ,
        sprint: sprinting,
        attack: this.weapon === 0 && (this.attackQ || this.mouseDown),
        attackHold: this.weapon === 0 && this.mouseDown,
        dodge: this.dodgeQ,
        jump: this.jumpQ,
        skill: false,
        ult: false,
        block: !isRangedHeld && this.rightDown,
        zoomAim: isRangedHeld && this.rightDown,
        aimYaw: this.camYaw,
        aimPitch: this.camPitch,
        aimPoint: this.aimPointWorld.clone(),
        aimZone: this.aimTargetZone === 'head' ? 'head' : this.aimTargetZone === 'body' ? 'torso' : null,
        aimTarget: this.aimTargetSoldier ?? this.lockTarget,
        lockTarget: this.lockTarget,
      };
      this.player.setPlayerInput(input);
      this.attackQ = false;
      this.dodgeQ = false;
      this.jumpQ = false;

      // Grounded armored Knight footstep dust & muffled step audio synced to real stride!
      const moved = Math.hypot(
        this.player.root.position.x - this.lastStepPos.x,
        this.player.root.position.z - this.lastStepPos.z,
      );
      if (moved < 2.5 && this.player.jumpY < 0.05) {
        this.stepDist += moved;
        const stride = sprinting ? 1.55 : 1.18;
        if (this.stepDist >= stride) {
          this.stepDist = 0;
          this.effects.emit('step', this.player.root.position.clone().setY(0.05), Y, sprinting ? 1.1 : 0.65);
          this.sound('step', sprinting ? 0.34 : 0.2);
        }
      }
      this.lastStepPos.copy(this.player.root.position);

      // Spin glowing Lock-On diamond above target
      if (this.lockTarget) {
        if (this.lockTarget.dead || this.lockTarget.root.position.distanceTo(this.player.root.position) > 26) {
          this.lockTarget = null;
        } else {
          this.lockMarker.visible = true;
          this.lockMarker.position.copy(this.lockTarget.root.position).add(vec(0, 1.45, 0));
          this.lockMarker.lookAt(this.camera.position);
          this.lockMarker.children[0].rotation.z = this.elapsed * 3.2;
        }
      } else {
        this.lockMarker.visible = false;
      }

      // Clamp player cleanly within Earth bounds & update dry-land spawn waves!
      this.player.root.position.x = clamp(this.player.root.position.x, -EARTH_HALF_W + 2, EARTH_HALF_W - 2);
      this.player.root.position.z = clamp(this.player.root.position.z, -EARTH_HALF_D + 2, EARTH_HALF_D - 2);

      // Win condition: seize Siberia Rift capital stronghold!
      const sib = this.forts.find((f) => f.name === 'SIBERIA RIFT');
      if (sib && sib.kingdom === 'valerion') {
        this.status = 'won';
        this.exitPointerLock();
        this.onStats(this.stats());
        this.pushHud(true);
      }
    }

    this.stepFortCaptures(dt);

    // Zero-allocation per-frame team buffers (huge FPS & GC speedup!)
    this.blueBuf.length = 0;
    this.redBuf.length = 0;
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      if (s.dead) continue;
      if (s.team === 'blue') this.blueBuf.push(s);
      else this.redBuf.push(s);
    }
    const prevAliveRed = this.redBuf.length;
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      s.animate(dt, true, s.team === 'blue' ? this.redBuf : this.blueBuf);
    }
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      s.resolve(dt, s.team === 'blue' ? this.redBuf : this.blueBuf);
    }
    let nowAliveRed = 0;
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];
      if (s.dead) {
        if (s.fallTime > 12) {
          this.scene.remove(s.root);
          this.soldiers.splice(i, 1);
        }
      } else if (s.team === 'red') {
        nowAliveRed++;
      }
    }
    if (nowAliveRed < prevAliveRed) {
      const gained = prevAliveRed - nowAliveRed;
      this.kills += gained;
      this.money += gained * 150;
      this.litres += gained * 0.48 * this.goreMul;
    }

    // Step flying projectiles with exact gravity matching launch compensation & Valorant headshots!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const f = this.projectiles[i];
      f.age += dt;
      const g = f.kind === 'bullet' ? 0.35 : f.kind === 'plasma' ? 0.1 : f.kind === 'ball' ? 0.9 : (SHOTS[f.kind]?.gravity ?? 9.81);
      const prev = f.object.position.clone();
      f.velocity.y -= g * dt;
      f.object.position.addScaledVector(f.velocity, dt);
      if (f.velocity.lengthSq() > 0.01) f.object.lookAt(f.object.position.clone().add(f.velocity));

      let hit = false;
      const hitRadius = f.fromPlayer ? (f.kind === 'bullet' || f.kind === 'ball' ? 0.24 : 0.28) : 0.18;
      for (const s of this.soldiers) {
        if (s.team === f.team || s.dead) continue;
        s.boxes.refresh();
        const hitInfo = cast(prev, f.object.position, hitRadius, s.boxes.entries, f.fromPlayer ? null : s.offhand, s.type);
        if (hitInfo) {
          const isHead = hitInfo.zone === 'head' || hitInfo.zone === 'mountHead';
          const dmgMul = f.fromPlayer && isHead ? 2.5 : f.fromPlayer ? 1.15 : 1.0;
          const finalDmg = f.damage * dmgMul;
          const wasAlive = !s.dead;
          const hitDir = f.velocity.clone().normalize();
          s.receive(hitInfo, {
            damage: finalDmg,
            force: f.kind === 'cannonball' || f.kind === 'boulder' ? 7.5 : isHead ? 5.2 : 3.6,
            penetration: f.fromPlayer ? Math.min(1, f.penetration + (isHead ? 0.18 : 0.08)) : f.penetration,
            kind: f.kind === 'fireball' || f.kind === 'cannonball' || f.kind === 'boulder' ? 'blunt' : 'pierce',
            dir: hitDir,
            projectile: f.kind,
            fromPlayer: f.fromPlayer,
            crit: isHead,
            sever: isHead || finalDmg >= 120,
          });
          const bk = battleBloodKindForUnit(s);
          this.battleBlood.spray(hitInfo.point, hitDir, isHead ? 1.55 : 0.95, bk);
          this.battleBlood.groundSplat(s.root.position, hitDir, isHead ? 1.15 : 0.72, bk);
          if (s.dead && wasAlive) this.battleBlood.addPool(s.root.position, 1.05, bk);
          this.litres = this.battleBlood.litres;

          if (f.fromPlayer) {
            const killed = wasAlive && s.dead;
            this.pushHitFeedback(hitInfo.point, finalDmg, killed ? 'kill' : isHead ? 'headshot' : 'hit');
            if (isHead && !killed) this.shake(0.14);
            if (killed) this.shake(0.2);
          }
          if (f.splash) this.explode(hitInfo.point, f.splash, f.kind === 'plasma' ? 'plasma' : 'fire', f.team);
          hit = true;
          break;
        }
      }

      if (hit || f.object.position.y <= 0 || f.age > 5) {
        if (!hit && f.splash && f.object.position.y <= 0.1) {
          this.explode(f.object.position.setY(0.1), f.splash, f.kind === 'plasma' ? 'plasma' : 'fire', f.team);
        }
        this.scene.remove(f.object);
        this.projectiles.splice(i, 1);
      }
    }

    // Step thrown bombs
    for (let i = this.bombsFlying.length - 1; i >= 0; i--) {
      const b = this.bombsFlying[i];
      b.fuse -= dt;
      b.vel.y -= 18 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.mesh.position.y <= 0.18) {
        b.mesh.position.y = 0.18;
        b.vel.y *= -0.35;
        b.vel.x *= 0.6;
        b.vel.z *= 0.6;
      }
      if (b.fuse <= 0) {
        const pt = b.mesh.position.clone();
        if (b.kind === 'he') this.explode(pt, 5.5, 'fire', 'blue');
        else if (b.kind === 'c4') this.explode(pt, 8.2, 'fire', 'blue');
        else if (b.kind === 'molotov') {
          this.explode(pt, 4.2, 'fire', 'blue');
          this.effects.burnZones.push({
            x: pt.x, z: pt.z, radius: 4.0, life: 7.5, maxLife: 7.5,
            spawnTimer: 0, smokeTimer: 0, lightTimer: 0, team: 'blue', dps: 22,
          });
        } else if (b.kind === 'smoke') {
          for (let k = 0; k < 14; k++) this.effects.emit('smoke', pt.clone().add(vec(random(-1.8, 1.8), random(0.4, 2.2), random(-1.8, 1.8))), Y, 1.6);
        } else if (b.kind === 'flash') {
          this.ring(pt, 0xffffff, 7.5, 0.45);
          this.sound('horn', 0.55);
        }
        this.scene.remove(b.mesh);
        this.bombsFlying.splice(i, 1);
      }
    }

    // Step debris
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.update(dt);
      if (p.age > 18) {
        this.scene.remove(p.object);
        this.pieces.splice(i, 1);
      }
    }

    this.effects.update(dt, this.camera);
    for (const bz of this.effects.burnZones) {
      const r2 = bz.radius * bz.radius;
      for (const s of this.soldiers) {
        if (s.dead || s.isDragon || s.type === 'titan') continue;
        const dx = s.root.position.x - bz.x;
        const dz = s.root.position.z - bz.z;
        if (dx * dx + dz * dz < r2 && s.burnTimer < 1.2) s.burnTimer = 2.1;
      }
    }

    // Animate fluttering camp banners
    for (const b of this.campBanners) {
      const posAttr = b.mesh.geometry.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        const u = posAttr.getX(i);
        posAttr.setZ(i, u * 0.16 * Math.sin(4.4 * u - 3.6 * this.elapsed + b.phase));
        posAttr.setY(i, b.orig[i * 3 + 1] - u * 0.04);
      }
      posAttr.needsUpdate = true;
    }

    // In MUSTER phase: crossing the halfway frontier border naturally begins the war!
    if (this.warPhase === 'muster' && this.player && !this.player.dead) {
      const relX = this.player.root.position.x - this.ourFortPos.x;
      const relZ = this.player.root.position.z - this.ourFortPos.z;
      const along = relX * this.frontDir.x + relZ * this.frontDir.z;
      if (along > BATTLEFIELD_DIST * 0.5) {
        this.startBattle();
      } else if (along > BATTLEFIELD_DIST * 0.38 && !this.frontlineAlertShown) {
        this.frontlineAlertShown = true;
        this.pushFeed('APPROACHING ENEMY BORDER — CROSS LINE OR PRESS ENTER FOR WAR');
      }
    }

    // Frontline Reinforcements (ONLY during active BATTLE phase, marching from THEIR OWN FORT GATES!)
    if (this.warPhase === 'battle' && this.player && !this.player.dead) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 5.4;
        const aliveTotal = this.soldiers.filter((s) => !s.dead).length;
        const aliveRed = this.soldiers.filter((s) => s.team === 'red' && !s.dead).length;
        const aliveBlueField = this.soldiers.filter((s) => s.team === 'blue' && !s.dead && !s.isSovereignKing && !s.isRoyalGuard).length;
        if (aliveTotal < MAX_ACTIVE_SOLDIERS) {
          if (this.enemyReinforcementsLeft > 0 && aliveRed < 12) {
            const isNight = this.dayHour >= 20 || this.dayHour < 5;
            const unit: UnitType = isNight
              ? (Math.random() < 0.4 ? 'skeleton' : 'zombie')
              : pickKingdomWarrior(this.enemyKingdomId, this.rosterCursor++);
            const lat = random(-3.5, 3.5);
            const sx = this.enemyCampPos.x - this.frontDir.x * 6 + this.frontRight.x * lat;
            const sz = this.enemyCampPos.z - this.frontDir.z * 6 + this.frontRight.z * lat;
            const spot = nearestDryLandXZ(sx, sz);
            this.spawnSoldier('red', unit, spot.x, spot.z, this.enemyYaw);
            this.enemyReinforcementsLeft--;
          }
          if (this.ourReinforcementsLeft > 0 && aliveBlueField < 10) {
            const unit = OUR_MELEE_UNITS[this.rosterCursor++ % OUR_MELEE_UNITS.length];
            const lat = random(-3.5, 3.5);
            const sx = this.ourFortPos.x + this.frontDir.x * 6 + this.frontRight.x * lat;
            const sz = this.ourFortPos.z + this.frontDir.z * 6 + this.frontRight.z * lat;
            const spot = nearestDryLandXZ(sx, sz);
            const ally = this.spawnSoldier('blue', unit, spot.x, spot.z, this.frontYaw);
            if (this.armyOrder === 'follow') {
              ally.followLeader = this.player;
              ally.followOffset = new THREE.Vector3(-this.frontDir.x * 3 + this.frontRight.x * lat, 0, -this.frontDir.z * 3 + this.frontRight.z * lat);
            }
            this.ourReinforcementsLeft--;
          }
        }
      }

      // Check Victory: Enemy Army defeated and no enemy reinforcements remaining!
      const redRemaining = this.soldiers.filter((s) => s.team === 'red' && !s.dead).length;
      if (redRemaining === 0 && this.enemyReinforcementsLeft === 0) {
        this.warPhase = 'victory';
        this.money += 1200;
        this.player.hp = Math.min(this.playerMaxHp, this.player.hp + 150);
        if (this.targetFortId) {
          const ft = this.forts.find((f) => f.id === this.targetFortId);
          if (ft && ft.kingdom !== 'valerion') {
            ft.kingdom = 'valerion';
            ft.captureProgress = 1;
            this.showBanner(`CAPTURED ${ft.name}!`, `VICTORY · +$1200 · M FOR NEXT KINGDOM`, '#2dd4bf');
          } else {
            this.showBanner('VICTORY — FRONT SECURED!', '+$1200 · ENTER FOR NEXT WAVE · M FOR MAP', '#2dd4bf');
          }
        } else {
          this.showBanner('VICTORY — ENEMY REPELLED!', '+$1200 · ENTER FOR NEXT WAVE · M FOR MAP', '#2dd4bf');
        }
        this.sound('horn', 1.0);
        this.ring(this.player.root.position, 0x2dd4bf, 6.5, 0.85);
        this.setArmyOrder('hold');
        this.pushHud(true);
      }
    }

    // Background border skirmish pulses across neighboring kingdoms
    this.borderWarT -= dt;
    if (this.borderWarT <= 0) {
      this.borderWarT = 9.0;
      const enemyForts = this.forts.filter((f) => f.kingdom !== 'valerion');
      if (enemyForts.length > 0) {
        const target = enemyForts[Math.floor(Math.random() * enemyForts.length)];
        target.contested = 1;
      }
    }

    // Track High King health & alert when enemies breach the fort!
    if (this.sovereignKing) {
      if (this.sovereignKing.hp < this.highKingPrevHp - 0.5 && !this.sovereignKing.dead) {
        this.highKingAlertUntil = this.elapsed + 3.0;
        this.pushFeed('WARNING: HIGH KING UNDER ATTACK AT THE FORT!');
      }
      this.highKingPrevHp = this.sovereignKing.hp;
      if (this.sovereignKing.dead && this.status === 'playing') {
        this.status = 'dead';
        this.exitPointerLock();
        this.showBanner('DEFEAT — THE HIGH KING HAS FALLEN!', 'YOUR FORT & REALM ARE LOST', '#ef4444');
        this.onStats(this.stats());
        this.pushHud(true);
        return;
      }
    }

    // Update royal aura rings beneath High King (gold) & Player General-King (teal)
    if (this.sovereignRing) {
      if (this.sovereignKing && !this.sovereignKing.dead && this.player !== this.sovereignKing) {
        this.sovereignRing.visible = true;
        this.sovereignRing.position.set(this.sovereignKing.root.position.x, 0.05, this.sovereignKing.root.position.z);
        const pulse = 1 + Math.sin(this.elapsed * 3.0) * 0.06;
        this.sovereignRing.scale.set(pulse, 1, pulse);
      } else {
        this.sovereignRing.visible = false;
      }
    }
    if (this.generalRing) {
      if (this.player && !this.player.dead) {
        this.generalRing.visible = true;
        this.generalRing.position.set(this.player.root.position.x, 0.045, this.player.root.position.z);
        (this.generalRing.material as THREE.MeshBasicMaterial).color.setHex(this.isLastStand ? 0xfbbf24 : 0x2dd4bf);
      } else {
        this.generalRing.visible = false;
      }
    }

    // Succession on death: possess a RANDOM surviving allied field soldier!
    // If zero field soldiers remain, take control of the High King in a Last Stand!
    if (this.player && this.player.dead && this.status === 'playing') {
      this.handlePlayerFallen();
    }
  }

  /**
   * When our General-King (or current vessel) falls in combat, keep the war alive by
   * seamlessly taking control of a RANDOM surviving allied soldier. If no field allies
   * remain, control passes directly to the High King inside the fort for a Last Stand!
   */
  private handlePlayerFallen() {
    const fallen = this.player;
    if (fallen) {
      fallen.controlled = false;
      fallen.setPlayerInput(null);
    }

    // Clear held inputs & lock target so nothing sticks across body switch
    this.mouseDown = false;
    this.rightDown = false;
    this.attackQ = false;
    this.dodgeQ = false;
    this.jumpQ = false;
    this.lockTarget = null;
    this.weapon = 0;

    // 1. Prefer any surviving allied FIELD soldier (never yank the High King off his fort while troops remain!)
    const fieldCandidates = this.soldiers.filter(
      (s) => s.team === 'blue' && !s.dead && s !== fallen && s !== this.sovereignKing && !s.isRoyalGuard,
    );
    const guardCandidates = fieldCandidates.length > 0
      ? fieldCandidates
      : this.soldiers.filter((s) => s.team === 'blue' && !s.dead && s !== fallen && s !== this.sovereignKing);

    let next: Soldier | null = null;
    if (guardCandidates.length > 0) {
      next = guardCandidates[Math.floor(Math.random() * guardCandidates.length)];
      this.isLastStand = false;
      // Grant a fair morale rally floor so you don't insta-die on the exact frame of possession
      const minHp = Math.min(next.spec.hp, Math.round(next.spec.hp * 0.65));
      next.hp = Math.max(next.hp, minHp);
      this.playerMaxHp = Math.max(next.spec.hp, next.hp);
    } else if (this.sovereignKing && !this.sovereignKing.dead && this.sovereignKing !== fallen) {
      next = this.sovereignKing;
      this.isLastStand = true;
      this.playerMaxHp = HIGH_KING_MAX_HP;
    }

    if (!next) {
      this.status = 'dead';
      this.exitPointerLock();
      this.onStats(this.stats());
      this.pushHud(true);
      return;
    }

    next.controlled = true;
    next.holdActive = false;
    next.followLeader = null;
    next.followOffset = null;
    next.invulnTimer = Math.max(next.invulnTimer, 1.2);
    this.player = next;
    this.heroUnit = next.type;
    this.possessions++;

    // Keep camera smoothly gliding onto the newly possessed soldier, facing the enemy front
    const toEnemyYaw = Math.atan2(
      this.enemyCampPos.x - next.root.position.x,
      this.enemyCampPos.z - next.root.position.z,
    );
    this.targetYaw = toEnemyYaw;
    this.slowMo(0.55, 0.35);
    this.ring(next.root.position, this.isLastStand ? 0xfbbf24 : 0x2dd4bf, 5.2, 0.65);
    this.sound('horn', 0.85);

    if (this.isLastStand) {
      this.showBanner(
        'ARMY FALLEN — LAST STAND!',
        'YOU ARE NOW THE HIGH KING · DEFEND THE FORT',
        '#fbbf24',
      );
    } else {
      this.showBanner(
        `FALLEN! NOW LEADING: ${next.name.toUpperCase()}`,
        `${guardCandidates.length} ALLIES LEFT · HIGH KING SAFE IN FORT`,
        '#2dd4bf',
      );
    }
    this.pushHud(true);
  }

  private updateCamera(dt: number) {
    if (!this.player) return;

    // If locked onto an enemy (WuWa style!), smoothly frame BOTH Knight and Target!
    if (this.lockTarget && !this.lockTarget.dead) {
      const lp = this.lockTarget.root.position;
      const pp = this.player.root.position;
      this.targetYaw = Math.atan2(lp.x - pp.x, lp.z - pp.z);
    }

    // Smooth camera orbit damping for buttery, cinematic control
    const rotK = 1 - Math.exp(-dt * 14);
    this.camYaw += (this.targetYaw - this.camYaw) * rotK;
    this.camPitch += (this.targetPitch - this.camPitch) * rotK;

    // Update grounded contact shadows under every active soldier + Knight!
    if (this.contactShadows) {
      let idx = 0;
      const maxS = this.contactShadows.instanceMatrix.count;
      for (let i = 0; i < this.soldiers.length && idx < maxS; i++) {
        const s = this.soldiers[i];
        const sc = s.spec.mount === 'dragon' ? 2.4 : s.spec.mount === 'elephant' ? 2.1 : s.spec.mount === 'horse' ? 1.45 : s.spec.scale * (s.fallen ? 1.25 : 0.92);
        this.shadowDummy.position.set(s.root.position.x, 0.025, s.root.position.z);
        this.shadowDummy.scale.set(sc, 1, sc);
        this.shadowDummy.updateMatrix();
        this.contactShadows.setMatrixAt(idx++, this.shadowDummy.matrix);
      }
      this.contactShadows.count = idx;
      this.contactShadows.instanceMatrix.needsUpdate = true;
    }

    // Subtle organic walk head-bob + dynamic sprint FOV kick!
    const speedMag = Math.hypot(this.smoothMoveX, this.smoothMoveZ);
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.rightDown && speedMag > 0.25;
    const bob = speedMag > 0.15 ? Math.sin(this.elapsed * (sprinting ? 12.5 : 8.2)) * (sprinting ? 0.065 : 0.032) * speedMag : 0;
    const ads = this.isAdsActive();
    const desiredFov = ads ? 33 : this.camMode === 2 ? 52 : sprinting ? 53 : this.rightDown ? 44 : 47;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov += (desiredFov - this.camera.fov) * (1 - Math.exp(-dt * 10));
      this.camera.updateProjectionMatrix();
    }

    // Clean over-the-shoulder TPS framing so the General-King sits in the left third
    // and the screen-center crosshair always has a wide unobstructed sightline!
    const shoulderOffset = ads ? 0.86 : this.camMode === 1 ? 0.96 : this.camMode === 0 ? 1.08 : 0;
    const rightX = -Math.cos(this.camYaw) * shoulderOffset;
    const rightZ = Math.sin(this.camYaw) * shoulderOffset;

    const targetY = ads ? 1.92 : 2.02;
    const target = this.player.root.position.clone().add(vec(rightX, targetY + bob, rightZ));
    const sx = (Math.random() - 0.5) * this.shakeAmt;
    const sy = (Math.random() - 0.5) * this.shakeAmt;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.4);

    const desired = vec(
      target.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
      Math.max(0.85, target.y + Math.sin(this.camPitch) * this.camDist + 0.55),
      target.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
    );

    if (!this.camInit) {
      this.camSmoothPos.copy(desired);
      this.camSmoothLook.copy(target);
      this.camInit = true;
    } else {
      const followK = 1 - Math.exp(-dt * 10);
      this.camSmoothPos.lerp(desired, followK);
      this.camSmoothLook.lerp(target, 1 - Math.exp(-dt * 14));
    }

    this.camera.position.set(this.camSmoothPos.x + sx, this.camSmoothPos.y + sy, this.camSmoothPos.z);
    this.camera.lookAt(this.camSmoothLook);
  }

  private pushHud(force: boolean) {
    if (!this.player && !force) return;
    const px = this.player?.root.position.x ?? 0;
    const pz = this.player?.root.position.z ?? 0;
    const { lon, lat } = earthXZToLonLat(px, pz);
    const cont = earthContinentAtXZ(px, pz);
    const kid = earthKingdomAtXZ(px, pz);
    const kd = KINGDOMS[kid];
    const h = this.dayHour;
    const dayLabel = h >= 20 || h < 5 ? 'NIGHT' : h >= 17 ? 'DUSK' : h >= 10 ? 'DAY' : 'MORNING';
    const alliesAlive = this.soldiers.filter((s) => s.team === 'blue' && !s.dead && !s.isSovereignKing).length;
    const enemiesAlive = this.soldiers.filter((s) => s.team === 'red' && !s.dead).length;
    const fortsOwned = this.forts.filter((f) => f.kingdom === 'valerion').length;
    const distExtract = Math.round(Math.hypot(px - this.extractPos.x, pz - this.extractPos.z));

    const enemyArmyDist = Math.round(Math.hypot(px - this.enemyCampPos.x, pz - this.enemyCampPos.z));
    const ekd = KINGDOMS[this.enemyKingdomId];

    const nativeGear = this.player ? WARS_WEAPONS[this.player.gear].name.toUpperCase() : WEAPONS[this.weapon].name;
    const activeWeaponName = this.weapon === 0 ? nativeGear : WEAPONS[this.weapon].name;
    const displayName = this.isLastStand
      ? 'HIGH KING (LAST STAND)'
      : this.possessions === 0 && this.heroUnit === 'king'
        ? 'GENERAL-KING'
        : UNIT_SPECS[this.heroUnit].name.toUpperCase();
    const displayRole = this.isLastStand
      ? 'SOVEREIGN OF VALERION'
      : this.possessions === 0
        ? 'COMMANDER · FIGHTING FOR HIGH KING'
        : `SUCCESSION #${this.possessions} · ${UNIT_SPECS[this.heroUnit].role}`;

    const adsActive = this.isAdsActive();
    const moveMag = Math.hypot(this.smoothMoveX, this.smoothMoveZ);
    const crosshairGap = Math.round(
      clamp(
        (adsActive ? 2 : 5) + moveMag * (adsActive ? 3 : 8) + this.shotBloom * 10,
        2,
        22,
      ),
    );
    const crosshairState: 'idle' | 'enemy' | 'head' =
      this.aimTargetSoldier && this.aimTargetZone === 'head'
        ? 'head'
        : this.aimTargetSoldier
          ? 'enemy'
          : 'idle';
    const aimTarget: AimTargetSnap | null =
      this.aimTargetSoldier && !this.aimTargetSoldier.dead
        ? {
            name: this.aimTargetSoldier.name.toUpperCase(),
            hp: Math.max(0, Math.round(this.aimTargetSoldier.hp)),
            maxHp: Math.round(this.aimTargetSoldier.spec.hp),
            isHead: this.aimTargetZone === 'head',
            dist: this.aimTargetDist,
          }
        : null;

    const projVec = new THREE.Vector3();
    const popups: HudPopup[] = [];
    for (let i = 0; i < this.worldPopups.length; i++) {
      const wp = this.worldPopups[i];
      projVec.copy(wp.pos).project(this.camera);
      if (projVec.z > 1 || projVec.z < -1) continue;
      popups.push({
        id: wp.id,
        x: (projVec.x * 0.5 + 0.5) * 100,
        y: (-projVec.y * 0.5 + 0.5) * 100,
        text: wp.text,
        kind: wp.kind,
        alpha: clamp(1 - wp.age / wp.duration, 0, 1),
      });
    }

    const hitmarker =
      this.hitmarkerState && this.elapsed < this.hitmarkerState.until
        ? { kind: this.hitmarkerState.kind, id: this.hitmarkerState.id }
        : null;

    void KINGDOM_ORDER;
    this.onHud({
      status: this.status,
      warPhase: this.warPhase,
      armyOrder: this.armyOrder,
      ourFortLabel: this.ourFortLabel,
      enemyFortLabel: this.enemyFortLabel,
      enemyKingdomName: `${ekd.emblem} ${ekd.name}`,
      enemyKingdomColor: ekd.color,
      enemyArmyDist,
      ourReinforcements: this.ourReinforcementsLeft,
      enemyReinforcements: this.enemyReinforcementsLeft,
      highKingHp: Math.max(0, Math.round(this.sovereignKing?.hp ?? 0)),
      highKingMaxHp: HIGH_KING_MAX_HP,
      highKingAlive: !!this.sovereignKing && !this.sovereignKing.dead,
      highKingUnderAttack: this.elapsed < this.highKingAlertUntil,
      isControllingHighKing: this.player !== null && this.player === this.sovereignKing,
      possessions: this.possessions,
      hp: Math.max(0, Math.round(this.player?.hp ?? 0)),
      maxHp: Math.max(1, Math.round(this.playerMaxHp)),
      stamina: Math.round(this.player?.stamina ?? 0),
      kills: this.kills,
      money: this.money,
      litres: this.litres,
      time: this.playTime,
      perfect: this.perfect,
      weapon: this.weapon,
      weaponName: activeWeaponName,
      mag: this.mag[this.weapon],
      reserve: this.res[this.weapon],
      continent: cont,
      kingdomId: kid,
      kingdomName: `${kd.emblem} ${kd.name}`,
      kingdomColor: kd.color,
      forts: this.forts.map((f) => ({ ...f })),
      fortsOwned,
      fortsTotal: this.forts.length,
      activeFortName: this.activeFortName,
      activeFortProgress: this.activeFortProgress,
      activeFortKingdom: this.activeFortKingdom,
      playerUnitName: displayName,
      playerUnitRole: displayRole,
      totalWarsUnits: UNIT_TYPES.length,
      dayHour: this.dayHour,
      dayLabel,
      flashlight: this.flashlight,
      mapOpen: this.mapOpen,
      playerX: px,
      playerZ: pz,
      playerLon: lon,
      playerLat: lat,
      alliesAlive,
      enemiesAlive,
      bombs: { ...this.bombs },
      selectedBomb: this.selectedBomb,
      dashCD: this.dashCD,
      feed: this.feed && this.elapsed < this.feed.until ? this.feed.msg : null,
      banner: this.banner && this.elapsed < this.banner.until ? { title: this.banner.title, sub: this.banner.sub, col: this.banner.col } : null,
      distExtract,
      crosshairGap,
      crosshairState,
      hitmarker,
      aimTarget,
      adsActive,
      popups,
    });
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.exitPointerLock();
    this.ro.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.clearStageProps();
    this.earth.dispose();
    if (this.contactShadows) {
      this.scene.remove(this.contactShadows);
      this.contactShadows.geometry.dispose();
      (this.contactShadows.material as THREE.Material).dispose();
      this.contactShadows = null;
    }
    this.effects.clear();
    this.battleBlood.dispose();
    if (this.pingCtx) {
      this.pingCtx.close().catch(() => {});
      this.pingCtx = null;
    }
    if (this.sovereignRing) {
      this.scene.remove(this.sovereignRing);
      this.sovereignRing.geometry.dispose();
      (this.sovereignRing.material as THREE.Material).dispose();
      this.sovereignRing = null;
    }
    if (this.generalRing) {
      this.scene.remove(this.generalRing);
      this.generalRing.geometry.dispose();
      (this.generalRing.material as THREE.Material).dispose();
      this.generalRing = null;
    }
    this.scene.remove(this.lockMarker);
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
