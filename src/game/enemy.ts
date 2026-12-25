import { isBaseHoldingFaction, type Game } from './engine';
import type { BloodKind } from './blood';
import type { Enemy, EnemyFaction, EnemyType, EnemyWeapon, Wound } from './types';
import { creatureLook, humanLook, zombieLook } from './draw';
import { angDiff, clamp, lerpAngle, pick, rand, TAU } from './util';

export function bloodKindFor(faction: EnemyFaction): BloodKind {
  if (faction === 'wild') return 'yellow';
  if (faction === 'alien' || faction === 'magic') return 'purple';
  if (faction === 'zombie') return 'green';
  return 'red';
}

interface Def {
  faction: EnemyFaction;
  hp: number;
  speed: [number, number];
  r: number;
  dmg: number;
  reach: number;
  windup: number;
  lunge: number;
  sight: number;
  mass: number;
}

export const DEFS: Record<EnemyType, Def> = {
  walker: { faction: 'zombie', hp: 72, speed: [62, 98], r: 13, dmg: 14, reach: 34, windup: 0.5, lunge: 255, sight: 480, mass: 1 },
  runner: { faction: 'zombie', hp: 44, speed: [154, 188], r: 12, dmg: 10, reach: 32, windup: 0.28, lunge: 345, sight: 560, mass: 0.8 },
  brute: { faction: 'zombie', hp: 270, speed: [74, 92], r: 20, dmg: 32, reach: 50, windup: 0.8, lunge: 295, sight: 480, mass: 3 },
  raider: { faction: 'raider', hp: 85, speed: [130, 160], r: 13, dmg: 18, reach: 48, windup: 0.38, lunge: 290, sight: 540, mass: 1.05 },
  gunman: { faction: 'modern', hp: 118, speed: [106, 132], r: 13, dmg: 22, reach: 440, windup: 0.42, lunge: 0, sight: 690, mass: 1.1 },
  enforcer: { faction: 'modern', hp: 225, speed: [88, 108], r: 16, dmg: 15, reach: 315, windup: 0.58, lunge: 0, sight: 640, mass: 2.1 },
  // --- Enemy Military Camp Faction (Iron Guard) ---
  axis_soldier: { faction: 'axis', hp: 126, speed: [112, 138], r: 13, dmg: 24, reach: 465, windup: 0.4, lunge: 0, sight: 710, mass: 1.15 },
  axis_heavy: { faction: 'axis', hp: 255, speed: [88, 106], r: 16, dmg: 18, reach: 340, windup: 0.54, lunge: 0, sight: 660, mass: 2.2 },
  axis_officer: { faction: 'axis', hp: 165, speed: [122, 146], r: 13, dmg: 28, reach: 490, windup: 0.36, lunge: 0, sight: 740, mass: 1.2 },
  // --- Recruitable Ally Camp Squadmates ---
  ally_soldier: { faction: 'ally', hp: 165, speed: [165, 195], r: 13, dmg: 26, reach: 470, windup: 0.34, lunge: 0, sight: 700, mass: 1.1 },
  ally_heavy: { faction: 'ally', hp: 290, speed: [148, 174], r: 16, dmg: 22, reach: 360, windup: 0.44, lunge: 0, sight: 680, mass: 2.0 },
  // --- Ancient / Medieval Faction! ---
  footman: { faction: 'ancient', hp: 112, speed: [114, 136], r: 13, dmg: 28, reach: 58, windup: 0.36, lunge: 285, sight: 580, mass: 1.15 },
  knight: { faction: 'ancient', hp: 315, speed: [94, 110], r: 17, dmg: 52, reach: 72, windup: 0.54, lunge: 310, sight: 620, mass: 2.4 },
  shield: { faction: 'ancient', hp: 215, speed: [86, 104], r: 15, dmg: 24, reach: 56, windup: 0.42, lunge: 215, sight: 580, mass: 2.0 },
  archer: { faction: 'ancient', hp: 84, speed: [120, 140], r: 12, dmg: 34, reach: 520, windup: 0.6, lunge: 0, sight: 720, mass: 0.95 },
  xbow: { faction: 'ancient', hp: 108, speed: [96, 114], r: 13, dmg: 68, reach: 495, windup: 0.82, lunge: 0, sight: 700, mass: 1.1 },
  // --- Wild Animals & Dinosaurs! ---
  wolf: { faction: 'wild', hp: 74, speed: [182, 212], r: 13, dmg: 18, reach: 38, windup: 0.28, lunge: 340, sight: 580, mass: 0.95 },
  bear: { faction: 'wild', hp: 295, speed: [94, 112], r: 21, dmg: 42, reach: 52, windup: 0.52, lunge: 270, sight: 520, mass: 3.1 },
  raptor: { faction: 'wild', hp: 130, speed: [204, 232], r: 15, dmg: 30, reach: 46, windup: 0.3, lunge: 380, sight: 640, mass: 1.35 },
  trex: { faction: 'wild', hp: 680, speed: [88, 102], r: 30, dmg: 75, reach: 78, windup: 0.72, lunge: 300, sight: 700, mass: 6.0 },
  // --- Extraterrestrial Aliens! ---
  alien: { faction: 'alien', hp: 128, speed: [124, 148], r: 13, dmg: 24, reach: 470, windup: 0.44, lunge: 0, sight: 700, mass: 1.1 },
  alienbrute: { faction: 'alien', hp: 360, speed: [92, 108], r: 19, dmg: 22, reach: 430, windup: 0.68, lunge: 0, sight: 720, mass: 2.8 },
  // --- Frontier Cowboys! ---
  cowboy: { faction: 'cowboy', hp: 118, speed: [126, 148], r: 13, dmg: 30, reach: 470, windup: 0.36, lunge: 0, sight: 720, mass: 1.1 },
  sheriff: { faction: 'cowboy', hp: 235, speed: [116, 134], r: 15, dmg: 38, reach: 510, windup: 0.32, lunge: 0, sight: 760, mass: 1.6 },
  // --- High Fantasy Magic Order! ---
  witch: { faction: 'magic', hp: 115, speed: [116, 138], r: 13, dmg: 26, reach: 495, windup: 0.5, lunge: 0, sight: 720, mass: 1.0 },
  wizard: { faction: 'magic', hp: 160, speed: [104, 124], r: 14, dmg: 38, reach: 540, windup: 0.64, lunge: 0, sight: 760, mass: 1.15 },
  swordsman: { faction: 'magic', hp: 265, speed: [152, 178], r: 15, dmg: 44, reach: 68, windup: 0.38, lunge: 390, sight: 660, mass: 1.8 },
  // --- Infernal Demons & THE DEMON KING BOSS! ---
  imp: { faction: 'demon', hp: 82, speed: [176, 204], r: 11, dmg: 18, reach: 380, windup: 0.42, lunge: 0, sight: 680, mass: 0.85 },
  demon: { faction: 'demon', hp: 380, speed: [118, 136], r: 19, dmg: 48, reach: 72, windup: 0.52, lunge: 325, sight: 680, mass: 3.1 },
  demon_king: { faction: 'demon', hp: 1400, speed: [102, 118], r: 28, dmg: 68, reach: 96, windup: 0.64, lunge: 360, sight: 860, mass: 8.0 },
  // --- Towering Colossal Titans! (weak point: nape/back of neck) ---
  titan_pure: { faction: 'titan', hp: 620, speed: [86, 106], r: 30, dmg: 52, reach: 92, windup: 0.68, lunge: 275, sight: 820, mass: 9.0 },
  titan_abnormal: { faction: 'titan', hp: 480, speed: [152, 184], r: 27, dmg: 44, reach: 88, windup: 0.44, lunge: 410, sight: 900, mass: 7.5 },
  titan_colossus: { faction: 'titan', hp: 1950, speed: [74, 88], r: 42, dmg: 85, reach: 132, windup: 0.88, lunge: 260, sight: 1100, mass: 18.0 },
};

let NEXT_ID = 1;

export function makeEnemy(type: EnemyType, x: number, y: number, aggro = false, squadId = 0): Enemy {
  const d = DEFS[type];
  const weapon: EnemyWeapon =
    type === 'raider'
      ? 'machete'
      : type === 'gunman' || type === 'axis_soldier' || type === 'ally_soldier'
        ? pick<EnemyWeapon>(['rifle', 'rifle', 'pistol'])
        : type === 'enforcer' || type === 'axis_heavy' || type === 'ally_heavy'
          ? 'shotgun'
          : type === 'axis_officer'
            ? 'pistol'
            : type === 'footman'
            ? pick<EnemyWeapon>(['spear', 'sword'])
            : type === 'knight'
              ? 'greatsword'
              : type === 'shield'
                ? 'spear'
                : type === 'archer'
                  ? 'bow'
                  : type === 'xbow'
                    ? 'xbow'
                    : type === 'alien'
                      ? 'plasma'
                      : type === 'alienbrute'
                        ? 'plasmacannon'
                        : type === 'cowboy' || type === 'sheriff'
                          ? 'revolver'
                          : type === 'witch'
                            ? 'hex'
                            : type === 'wizard'
                              ? 'fireball'
                              : type === 'swordsman'
                                ? 'runeblade'
                                : type === 'imp'
                                  ? 'hellbolt'
                                  : type === 'demon' || type === 'demon_king'
                                    ? 'hellblade'
                                    : type === 'titan_colossus'
                                      ? 'titan_stomp'
                                      : type === 'titan_pure' || type === 'titan_abnormal'
                                        ? 'titan_slam'
                                        : 'none';
  const look =
    d.faction === 'zombie'
      ? zombieLook(type as 'walker' | 'runner' | 'brute')
      : type === 'wolf' || type === 'bear' || type === 'raptor' || type === 'trex' || type === 'alien' || type === 'alienbrute'
        ? creatureLook(type)
        : humanLook(
            type as
              | 'raider'
              | 'gunman'
              | 'enforcer'
              | 'axis_soldier'
              | 'axis_heavy'
              | 'axis_officer'
              | 'ally_soldier'
              | 'ally_heavy'
              | 'footman'
              | 'knight'
              | 'shield'
              | 'archer'
              | 'xbow'
              | 'cowboy'
              | 'sheriff'
              | 'witch'
              | 'wizard'
              | 'swordsman'
              | 'imp'
              | 'demon'
              | 'demon_king'
              | 'titan_pure'
              | 'titan_abnormal'
              | 'titan_colossus',
          );
  return {
    id: NEXT_ID++,
    faction: d.faction,
    type,
    weapon,
    x,
    y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    r: d.r,
    hp: d.hp,
    maxHp: d.hp,
    ang: rand(0, TAU),
    headAng: 0,
    state: aggro ? 'chase' : 'idle',
    stateT: 0,
    speed: rand(d.speed[0], d.speed[1]),
    dmg: d.dmg,
    reach: d.reach,
    windup: d.windup,
    lunge: d.lunge,
    sight: d.sight,
    mass: d.mass,
    look,
    step: rand(0, 6),
    move: 0,
    stains: [],
    wounds: [],
    dead: false,
    deadT: 0,
    deadAng: 0,
    flash: 0,
    stagger: 0,
    aggro,
    tx: x,
    ty: y,
    seeT: rand(0, 0.25),
    canSee: false,
    lostT: 0,
    wanderA: rand(0, TAU),
    wanderT: rand(0.5, 4),
    idleMove: false,
    stuck: 0,
    side: 0,
    sideT: 0,
    groanT: rand(2, 11),
    hitDone: false,
    perfectGiven: false,
    cool: 0,
    soak: 0,
    headSnap: 0,
    snapDir: 1,
    feet: 0,
    lastStep: 0,
    lost: { head: false, armL: false, armR: false, legL: false, legR: false, bisected: false },
    aimLine: 0,
    muzzleT: 0,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    strafeT: rand(1.1, 2.5),
    targetId: null,
    targetT: rand(0, 0.25),
    provoked: true, // Everyone fights to kill us when we're in their priority window!
    squadId,
    crawling: false,
    chestOpen: false,
    hasShield: type === 'shield',
    blockT: 0,
    infectedT: 0,
    turningFlash: 0,
    turned: false,
  };
}

/** Transforms a bitten modern/ancient soldier or raider into an undead zombie keeping their armor & helmet! */
export function turnIntoZombie(g: Game, e: Enemy) {
  if (e.dead || e.faction === 'zombie' || e.lost.head) return;
  const near = g.volFor(e.x, e.y) > 0.08;
  e.faction = 'zombie';
  e.turned = true;
  e.infectedT = 0;
  e.turningFlash = 1.0;
  e.weapon = 'none';
  e.hasShield = false;
  e.reach = 36;
  e.windup = 0.42;
  e.lunge = 265;
  e.speed = Math.max(88, Math.min(138, e.speed));
  e.hp = Math.max(60, Math.round(e.maxHp * 0.85));
  e.dmg = Math.max(14, Math.min(26, e.dmg));
  e.aimLine = 0;
  e.state = 'chase';
  e.targetId = null;
  e.seeT = 0;
  // Clone look so we don't mutate shared skins, shifting flesh to rotting undead olive-green!
  e.look = {
    ...e.look,
    skin: '#889e74',
    skinDark: '#627652',
    infected: true,
  };
  e.stains.length = 0;
  g.totalInfected++;
  g.turnedCount++;
  g.births.zombie++;
  g.pushFeed(e.look.medieval ? 'KNIGHT BITTEN → ZOMBIE!' : 'SOLDIER BITTEN → ZOMBIE!', '#42f568');
  if (near) {
    g.blood.mist(e.x, e.y, 20, e.ang, 14, 'green');
    g.sfx.roar(g.volFor(e.x, e.y) * 0.9, g.panFor(e.x));
    g.floater('TURNED!', e.look.medieval ? 'ZOMBIE KNIGHT RISES!' : 'SOLDIER INFECTED!', '#42f568');
  }
}

interface WoundOwner {
  x: number;
  y: number;
  ang: number;
  wounds: Wound[];
}

/** Bleeding wounds: arterial spurts in heartbeat rhythm + dripping (crimson human/animal, purple zombie, green alien!) */
export function updateWounds(g: Game, o: WoundOwner, dt: number, scale: number, dead: boolean, bloodKind: BloodKind = 'red') {
  const c = Math.cos(o.ang);
  const s = Math.sin(o.ang);
  let alive = 0;
  for (const w of o.wounds) {
    if (w.t <= 0) continue;
    alive++;
    w.t -= dt;
    w.beat -= dt;
    const k = clamp(w.t / w.total, 0, 1);
    const wx = o.x + (w.x * c - w.y * s) * scale;
    const wy = o.y + (w.x * s + w.y * c) * scale;
    if (w.beat <= 0) {
      w.beat = rand(0.42, 0.56);
      const out = o.ang + Math.atan2(w.y, w.x) + rand(-0.6, 0.6);
      g.blood.spurt(wx, wy, dead ? 7 : 20, out, w.power * (0.3 + 0.7 * k), bloodKind);
    } else if (Math.random() < dt * 12 * (0.3 + k)) {
      g.blood.drip(wx, wy, dead ? 5 : 16, bloodKind);
    }
  }
  if (alive === 0 && o.wounds.length > 0) o.wounds.length = 0;
}

export function updateCorpse(g: Game, e: Enemy, dt: number) {
  e.deadT += dt;
  const bk = bloodKindFor(e.faction);
  const sp = Math.hypot(e.kx, e.ky);
  if (sp > 8) {
    const ox = e.x;
    const oy = e.y;
    e.x += e.kx * dt;
    e.y += e.ky * dt;
    g.world.resolve(e, 10);
    const k = Math.exp(-4.2 * dt);
    e.kx *= k;
    e.ky *= k;
    g.blood.smear(ox, oy, e.x, e.y, 5.5, 0.8, 1, bk);
  }
  e.soak = Math.min(0.9, e.deadT * 0.22);
  updateWounds(g, e, dt, e.look.scale, true, bk);
}

interface TargetInfo {
  x: number;
  y: number;
  r: number;
  d: number;
  ang: number;
  enemy: Enemy | null; // null === player
}

// Reusable buffer avoids GC stutter at 150+ entities
const NEAR_BUF: Enemy[] = [];

/**
 * Exact 4-Faction Multiverse Battlefield Priority:
 *  - ZOMBIE: attacks closest living target (modern, ancient, raider, or player).
 *  - MODERN / ANCIENT:
 *      Priority 1: Zombies in range (clear the undead horde first!)
 *      Priority 2: Player (if in range!)
 *      Priority 3: Opposing human faction (modern <-> ancient <-> raider!)
 *      Fallback: if player is the last faction standing, hunt player across the map!
 *  - RAIDER: attacks closest living target.
 */
function findTarget(g: Game, e: Enemy): TargetInfo | null {
  const p = g.player;
  const sight =
    e.sight *
    (e.faction === 'zombie' && g.flashlight ? 1.12 : 1.0) *
    (e.faction === 'wild' ? (g.dayInfo.animalsActive ? 1.22 : 0.45) : 1.0);
  const pdx = p.x - e.x;
  const pdy = p.y - e.y;
  const playerDist = Math.hypot(pdx, pdy);
  const nearPlayer = playerDist < 1350;

  const isBaseDefender =
    isBaseHoldingFaction(e.faction) &&
    !e.following &&
    e.homeX !== undefined &&
    e.homeY !== undefined &&
    e.baseRole !== 'scout';
  const homeX = e.homeX ?? e.x;
  const homeY = e.homeY ?? e.y;
  const homeR = e.homeR ?? 260;
  const maxEngageFromHome = isBaseDefender
    ? (e.baseAlertT ?? 0) > 0
      ? homeR + 720
      : e.baseRole === 'inside'
        ? homeR + 240
        : homeR + 460
    : Infinity;

  let bestZombie: TargetInfo | null = null;
  let bestZombieD = Infinity;
  let bestOther: TargetInfo | null = null;
  let bestOtherD = Infinity;

  // Query ONLY nearby spatial hash buckets (O(1) instead of O(N)!)
  const nearby = g.queryEnemies(e.x, e.y, sight, NEAR_BUF);
  for (let i = 0; i < nearby.length; i++) {
    const o = nearby[i];
    if (o.id === e.id || o.dead || o.faction === e.faction) continue;
    if (isBaseDefender && Math.hypot(o.x - homeX, o.y - homeY) > maxEngageFromHome) continue;
    const dx = o.x - e.x;
    const dy = o.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d >= sight) continue;
    if (o.faction === 'zombie') {
      if (d < bestZombieD && (!nearPlayer || d < 120 || g.world.clearLine(e.x, e.y, o.x, o.y))) {
        bestZombieD = d;
        bestZombie = { x: o.x, y: o.y, r: o.r, d, ang: Math.atan2(dy, dx), enemy: o };
      }
    } else {
      if (d < bestOtherD && (!nearPlayer || d < 120 || g.world.clearLine(e.x, e.y, o.x, o.y))) {
        bestOtherD = d;
        bestOther = { x: o.x, y: o.y, r: o.r, d, ang: Math.atan2(dy, dx), enemy: o };
      }
    }
  }

  let playerInfo: TargetInfo | null = null;
  const playerWithinBase = !isBaseDefender || Math.hypot(p.x - homeX, p.y - homeY) <= maxEngageFromHome;
  if (!p.dead && !e.following && playerWithinBase) {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const zoom = Math.max(0.4, g.cam?.zoom || 1);
    const viewHalfW = ((g.W || 1280) / dpr) * 0.46 / zoom;
    const viewHalfH = ((g.H || 720) / dpr) * 0.46 / zoom;
    const onPlayerScreen =
      Math.abs(e.x - (g.cam?.x ?? p.x)) < viewHalfW &&
      Math.abs(e.y - (g.cam?.y ?? p.y)) < viewHalfH;
    const playerSight = e.aggro ? sight : Math.min(sight, 420);
    if ((e.aggro || onPlayerScreen) && playerDist < playerSight) {
      const pa = Math.atan2(pdy, pdx);
      const inCone = Math.abs(angDiff(pa, e.ang)) < 1.9 || e.aggro || playerDist < 190;
      if (inCone && (playerDist < 120 || g.world.clearLine(e.x, e.y, p.x, p.y))) {
        playerInfo = { x: p.x, y: p.y, r: p.r, d: playerDist, ang: pa, enemy: null };
      }
    }
  }

  // Only recruited/following allies never target player — they hunt closest hostile enemy!
  if (e.following) {
    let best: TargetInfo | null = bestOther;
    if (bestZombie && (!best || bestZombie.d < best.d)) best = bestZombie;
    return best;
  }

  if (
    e.faction === 'ally' ||
    e.faction === 'zombie' ||
    e.faction === 'raider' ||
    e.faction === 'wild' ||
    e.faction === 'alien' ||
    e.faction === 'axis' ||
    e.faction === 'cowboy' ||
    e.faction === 'magic' ||
    e.faction === 'demon'
  ) {
    // Pick closest living target (including player!)
    let best: TargetInfo | null = playerInfo;
    if (bestZombie && (!best || bestZombie.d < best.d)) best = bestZombie;
    if (bestOther && (!best || bestOther.d < best.d)) best = bestOther;
    return best;
  }

  // MODERN & ANCIENT SOLDIERS:
  // 1) ZOMBIES FIRST!
  if (bestZombie) return bestZombie;
  // 2) PLAYER SECOND (if in range!)
  if (playerInfo) return playerInfo;
  // 3) OPPOSING HUMAN FACTION (modern <-> ancient <-> raider!)
  if (bestOther) return bestOther;
  // 4) If ONLY this faction survives in the battle, hunt the player (unless holding a base post)!
  if (!p.dead && !isBaseDefender && g.lastFactionStanding() === e.faction) {
    return { x: p.x, y: p.y, r: p.r, d: playerDist, ang: Math.atan2(pdy, pdx), enemy: null };
  }
  return null;
}

function resolveTarget(g: Game, e: Enemy): TargetInfo | null {
  if (e.targetId === 'player') {
    if (e.following) return null;
    const p = g.player;
    if (p.dead) return null;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    return { x: p.x, y: p.y, r: p.r, d: Math.hypot(dx, dy), ang: Math.atan2(dy, dx), enemy: null };
  }
  if (typeof e.targetId === 'number') {
    const o = g.enemyById.get(e.targetId);
    if (o && !o.dead && o.faction !== e.faction) {
      const dx = o.x - e.x;
      const dy = o.y - e.y;
      return { x: o.x, y: o.y, r: o.r, d: Math.hypot(dx, dy), ang: Math.atan2(dy, dx), enemy: o };
    }
  }
  return null;
}

export function updateEnemy(g: Game, e: Enemy, dt: number) {
  const p = g.player;
  const distToPlayer = Math.hypot(p.x - e.x, p.y - e.y);
  const nearPlayer = distToPlayer < 1350;

  e.flash = Math.max(0, e.flash - dt * 5);
  e.headSnap = Math.max(0, e.headSnap - dt * 3.5);
  e.muzzleT = Math.max(0, e.muzzleT - dt);
  e.aimLine = Math.max(0, e.aimLine - dt * 2.5);
  e.blockT = Math.max(0, (e.blockT ?? 0) - dt);
  e.turningFlash = Math.max(0, (e.turningFlash ?? 0) - dt * 1.4);
  e.flashBlindT = Math.max(0, (e.flashBlindT ?? 0) - dt);
  if ((e.baseAlertT ?? 0) > 0) e.baseAlertT = Math.max(0, (e.baseAlertT ?? 0) - dt);
  e.cool -= dt;
  e.groanT -= dt;
  e.seeT -= dt;
  e.strafeT -= dt;
  if (e.strafeT <= 0) {
    e.strafeT = rand(1.1, 2.5);
    e.strafeDir = -e.strafeDir;
  }

  // Live infection countdown -> bitten soldier / knight / archer turns into a ZOMBIE!
  if ((e.infectedT ?? 0) > 0 && e.faction !== 'zombie' && e.faction !== 'ally') {
    e.infectedT = (e.infectedT ?? 0) - dt;
    if (e.infectedT <= 0) {
      turnIntoZombie(g, e);
    }
  }

  if (nearPlayer && e.wounds.length > 0) {
    updateWounds(g, e, dt, e.look.scale, false, bloodKindFor(e.faction));
  }

  // CS2 Flashbang stun: blinded enemies stagger helplessly!
  if ((e.flashBlindT ?? 0) > 0 && e.faction !== 'ally') {
    e.aimLine = 0;
    e.vx *= Math.exp(-5 * dt);
    e.vy *= Math.exp(-5 * dt);
    e.ang += dt * 1.8 * (e.id % 2 === 0 ? 1 : -1);
    return;
  }

  const isZombie = e.faction === 'zombie';
  // Daytime dormancy: zombies stay completely non-active until nightfall!
  if (isZombie && !g.dayInfo.zombiesActive) {
    e.aggro = false;
    e.targetId = null;
    e.canSee = false;
    e.aimLine = 0;
    if (e.state !== 'idle') e.state = 'idle';
    e.vx *= Math.exp(-8 * dt);
    e.vy *= Math.exp(-8 * dt);
    e.move = 0;
    return;
  }
  const isRanged =
    !isZombie &&
    (e.weapon === 'pistol' ||
      e.weapon === 'rifle' ||
      e.weapon === 'shotgun' ||
      e.weapon === 'bow' ||
      e.weapon === 'xbow' ||
      e.weapon === 'plasma' ||
      e.weapon === 'plasmacannon' ||
      e.weapon === 'revolver' ||
      e.weapon === 'hex' ||
      e.weapon === 'fireball' ||
      e.weapon === 'hellbolt') &&
    !e.lost.armR;
  const effReach = e.reach;

  // CS2 Smoke cloud concealment: if enemy is inside smoke, break line-of-sight!
  if (e.faction !== 'ally' && g.inSmoke(e.x, e.y)) {
    e.canSee = false;
    e.targetId = null;
    e.aimLine = 0;
  }

  // Combat range gate: don't fight everywhere across the entire map — only brawl near the player!
  if (distToPlayer > 1850 && !(e.faction === 'ally' && e.following)) {
    e.canSee = false;
    e.targetId = null;
    e.aggro = false;
    e.aimLine = 0;
    if (e.state !== 'idle') {
      e.state = 'idle';
      e.stateT = 0;
    }
    e.vx *= Math.exp(-5 * dt);
    e.vy *= Math.exp(-5 * dt);
    e.move = 0;
    return;
  }

  // Target acquisition (uses spatial hash grid — ultra fast!)
  let tgt: TargetInfo | null = null;
  if (e.seeT <= 0 && !(e.faction !== 'ally' && g.inSmoke(e.x, e.y))) {
    e.seeT = nearPlayer ? 0.16 + Math.random() * 0.14 : 0.42 + Math.random() * 0.25;
    tgt = findTarget(g, e);
    if (tgt) {
      e.canSee = true;
      const newId = tgt.enemy ? tgt.enemy.id : 'player';
      if (!e.aggro || e.targetId !== newId) {
        if (nearPlayer && isZombie && !e.aggro) {
          const v = g.volFor(e.x, e.y);
          if (v > 0.08) {
            if (e.type === 'walker') g.sfx.groan(1, v, g.panFor(e.x));
            else g.sfx.roar(v, g.panFor(e.x));
          }
        }
      }
      e.targetId = newId;
      e.aggro = true;
      e.tx = tgt.x;
      e.ty = tgt.y;
      e.lostT = 0;
      // When a perimeter guard or interior defender spots a threat near the base, rally the garrison to sally out!
      if (
        isBaseHoldingFaction(e.faction) &&
        !e.following &&
        e.homeX !== undefined &&
        e.homeY !== undefined &&
        (e.baseAlertT ?? 0) < 6 &&
        Math.hypot(tgt.x - e.homeX, tgt.y - e.homeY) <= (e.homeR ?? 260) + 340
      ) {
        g.alertBaseDefenders(e, tgt.x, tgt.y);
      }
    } else {
      e.canSee = false;
    }
  } else {
    tgt = resolveTarget(g, e);
    if (tgt && e.canSee) {
      e.tx = tgt.x;
      e.ty = tgt.y;
    } else if (!tgt) {
      e.targetId = null;
      e.canSee = false;
    }
  }

  const d = tgt ? tgt.d : Math.hypot(e.tx - e.x, e.ty - e.y);
  const ta = tgt ? tgt.ang : Math.atan2(e.ty - e.y, e.tx - e.x);

  if (e.aggro && !e.canSee) {
    e.lostT += dt;
    if (Math.hypot(e.tx - e.x, e.ty - e.y) < 48 && e.lostT > 3.2) {
      e.aggro = false;
      e.targetId = null;
      if (e.state === 'chase') e.state = 'idle';
    }
  }

  if (nearPlayer && e.groanT <= 0) {
    e.groanT = rand(4.5, 12);
    const v = g.volFor(e.x, e.y);
    if (v > 0.06) {
      if (isZombie) {
        if (e.type === 'brute') g.sfx.roar(v * 0.72, g.panFor(e.x));
        else g.sfx.groan(e.type === 'runner' ? 1.32 : 1, v * 0.85, g.panFor(e.x));
      } else if (e.type === 'trex' || e.type === 'bear' || e.type === 'raptor') {
        g.sfx.dinoRoar(e.type === 'trex', v * 0.85, g.panFor(e.x));
      } else if (e.type === 'wolf') {
        g.sfx.wolfGrowl(v * 0.78, g.panFor(e.x));
      } else if (e.type === 'witch') {
        g.sfx.witchCackle(v * 0.8, g.panFor(e.x));
      } else if (e.type === 'demon_king') {
        g.sfx.demonRoar(v * 0.95, g.panFor(e.x), true);
      } else if (e.type === 'demon' || e.type === 'imp') {
        g.sfx.demonRoar(v * 0.72, g.panFor(e.x), false);
      } else if (e.faction === 'titan') {
        g.sfx.dinoRoar(true, v * (e.type === 'titan_colossus' ? 1.0 : 0.85), g.panFor(e.x));
      }
    }
  }

  let spd = 0;
  let dirA = e.ang;
  let turn = isZombie ? 7.2 : 10.5;
  let faceA: number | null = null;
  const legMul =
    (e.crawling ? 0.34 : e.lost.legL || e.lost.legR ? 0.52 : 1) *
    (e.faction === 'wild' ? (g.dayInfo.animalsActive ? 1.18 : 0.62) : isZombie ? 1.08 : 1);

  // Following ALLY squadmate formation leash: if too far from player, prioritize regrouping!
  const isFollowingAlly = e.faction === 'ally' && Boolean(e.following) && !p.dead;
  const slotA = (e.followSlot ?? e.id) * 2.1 + p.ang + Math.PI;
  const slotR = 68 + ((e.followSlot ?? 0) % 3) * 28;
  const fxGoal = p.x + Math.cos(slotA) * slotR;
  const fyGoal = p.y + Math.sin(slotA) * slotR;
  const followDist = Math.hypot(fxGoal - e.x, fyGoal - e.y);
  const mustRegroup = isFollowingAlly && distToPlayer > 540;
  if (mustRegroup) {
    tgt = null;
    e.targetId = null;
    e.canSee = false;
    e.aggro = false;
    if (e.state === 'chase' || e.state === 'windup') e.state = 'idle';
  }
  // Soft regroup if hopelessly far behind during fast sprinting across the long map
  if (isFollowingAlly && distToPlayer > 1150) {
    const rx = p.x + Math.cos(slotA) * 90;
    const ry = p.y + Math.sin(slotA) * 90;
    if (g.world.isFree(rx, ry, e.r)) {
      e.x = rx;
      e.y = ry;
    }
  }

  // Base-defense leash: interior garrison & perimeter guards sally out under attack, then return to their base!
  const isBaseDefender =
    isBaseHoldingFaction(e.faction) &&
    !e.following &&
    e.homeX !== undefined &&
    e.homeY !== undefined &&
    e.baseRole !== 'scout';
  if (isBaseDefender) {
    const hx = e.homeX!;
    const hy = e.homeY!;
    const hr = e.homeR ?? 260;
    const leashR = (e.baseAlertT ?? 0) > 0 ? hr + 760 : e.baseRole === 'inside' ? hr + 240 : hr + 480;
    const distFromHome = Math.hypot(e.x - hx, e.y - hy);
    const targetTooFar = tgt ? Math.hypot(tgt.x - hx, tgt.y - hy) > leashR + 120 : false;
    if (distFromHome > leashR || targetTooFar) {
      tgt = null;
      e.targetId = null;
      e.canSee = false;
      e.aggro = false;
      e.aimLine = 0;
      if (e.state === 'chase' || e.state === 'windup') e.state = 'idle';
    }
  }

  switch (e.state) {
    case 'idle': {
      if (isFollowingAlly && followDist > 42) {
        dirA = Math.atan2(fyGoal - e.y, fxGoal - e.x);
        const catchup = followDist > 260 ? 1.55 : followDist > 120 ? 1.22 : 0.85;
        spd = e.speed * catchup * legMul;
        turn = 10;
        if (e.sideT > 0) {
          e.sideT -= dt;
          dirA += e.side * 1.15;
        }
        break;
      }
      if (e.aggro) {
        e.state = 'chase';
        break;
      }
      // Base Garrison ('inside') & Perimeter Sentries ('guard') for Axis, Allied, Modern, Ancient & Alien bases
      if (isBaseDefender) {
        const hx = e.homeX!;
        const hy = e.homeY!;
        const hr = e.homeR ?? 260;
        const gx = e.guardX ?? hx;
        const gy = e.guardY ?? hy;
        const dPost = Math.hypot(gx - e.x, gy - e.y);
        const distHome = Math.hypot(e.x - hx, e.y - hy);
        const mustReturn = (e.baseRole === 'inside' && distHome > hr * 0.88) || dPost > (e.baseRole === 'inside' ? 115 : 145);
        if (mustReturn) {
          dirA = Math.atan2(gy - e.y, gx - e.x);
          spd = e.speed * 0.68 * legMul;
          turn = 6.5;
          if (e.sideT > 0) {
            e.sideT -= dt;
            dirA += e.side * 1.15;
          }
          break;
        }
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = rand(2.2, 4.8);
          const roamR = e.baseRole === 'inside' ? 85 : 105;
          if (Math.random() < (e.baseRole === 'inside' ? 0.44 : 0.4)) {
            const a = rand(0, TAU);
            const r = rand(25, roamR);
            const px = gx + Math.cos(a) * r;
            const py = gy + Math.sin(a) * r;
            e.idleMove = true;
            e.wanderA = Math.atan2(py - e.y, px - e.x);
          } else {
            e.idleMove = false;
            // Guards face outward away from the base center to watch approaching roads & flanks
            const outward = Math.atan2(e.y - hy, e.x - hx);
            e.wanderA = e.baseRole === 'guard' ? outward + rand(-0.65, 0.65) : rand(0, TAU);
          }
        }
        if (e.idleMove) {
          spd = 42 * legMul;
          dirA = e.wanderA;
          turn = 3.5;
        } else {
          faceA = e.wanderA;
        }
        break;
      }
      // Stationed allies without a base post hold guard near their camp light until recruited
      if (e.faction === 'ally' && e.baseRole !== 'scout') {
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = rand(2.5, 5);
          e.wanderA = p.ang + rand(-0.6, 0.6);
        }
        faceA = e.wanderA;
        break;
      }
      // Scouts for base-holding factions patrol a wider recon perimeter around their home base
      if (e.baseRole === 'scout' && e.homeX !== undefined && e.homeY !== undefined) {
        const hx = e.homeX;
        const hy = e.homeY;
        const maxScoutR = Math.max(1250, (e.homeR ?? 260) * 4.0);
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = rand(2.2, 5.0);
          if (Math.hypot(e.x - hx, e.y - hy) > maxScoutR) {
            e.idleMove = true;
            e.wanderA = Math.atan2(hy - e.y, hx - e.x) + rand(-0.4, 0.4);
          } else {
            e.idleMove = Math.random() < 0.82;
            e.wanderA = rand(0, TAU);
          }
        }
        if (e.idleMove) {
          spd = 76 * legMul;
          dirA = e.wanderA;
          turn = 3.5;
        }
        break;
      }
      // Roaming factions: Zombies, Titans, Demons, Witches/Wizards (magic), Wild animals/dinos, Cowboys & Raiders!
      const isRoamer =
        isZombie ||
        e.faction === 'titan' ||
        e.faction === 'demon' ||
        e.faction === 'magic' ||
        e.faction === 'wild' ||
        e.faction === 'cowboy' ||
        e.faction === 'raider';
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = rand(2.2, 5.4);
        // Battleworld Territory War AI: march toward nearest enemy/neutral territory flag or roam freely!
        const goal = g.pickTerritoryGoal(e.faction, e.x, e.y);
        if (goal && Math.random() < 0.72) {
          e.idleMove = true;
          e.wanderA = Math.atan2(goal.y - e.y, goal.x - e.x) + rand(-0.26, 0.26);
        } else {
          e.idleMove = Math.random() < (isRoamer ? 0.82 : 0.55);
          e.wanderA = rand(0, TAU);
        }
      }
      if (e.idleMove) {
        spd = (isZombie ? 38 : e.type === 'trex' ? 58 : e.faction === 'titan' ? 62 : 72) * legMul;
        dirA = e.wanderA;
        turn = 3.0;
      }
      break;
    }
    case 'chase': {
      if (!e.aggro) {
        e.state = 'idle';
        break;
      }
      dirA = Math.atan2(e.ty - e.y, e.tx - e.x);
      spd = e.speed * legMul;
      if (isRanged && tgt && e.canSee) {
        faceA = ta;
        const idealMin = e.type === 'enforcer' ? 135 : 210;
        const idealMax = e.type === 'enforcer' ? 245 : 365;
        if (d < idealMin) {
          dirA = ta + Math.PI + e.strafeDir * 0.3;
          spd = e.speed * 0.78 * legMul;
        } else if (d < idealMax) {
          dirA = ta + (Math.PI / 2) * e.strafeDir;
          spd = e.speed * 0.62 * legMul;
        }
      } else if (!isZombie && tgt && e.canSee && d < 180) {
        dirA = ta + e.strafeDir * 0.24;
      }
      if (e.sideT > 0) {
        e.sideT -= dt;
        dirA += e.side * 1.3;
      }
      if (tgt && e.canSee && d < effReach + tgt.r + 12 && e.cool <= 0) {
        e.state = 'windup';
        e.stateT = 0;
        e.hitDone = false;
        e.perfectGiven = false;
        if (nearPlayer && isZombie && Math.random() < 0.5) {
          const v = g.volFor(e.x, e.y);
          if (v > 0.08) g.sfx.zombieAttack(v * 0.85, g.panFor(e.x));
        }
      }
      break;
    }
    case 'windup': {
      e.stateT += dt;
      dirA = ta;
      faceA = ta;
      turn = isRanged ? 12 : 9;
      spd = isRanged ? e.speed * 0.14 : e.speed * 0.16;
      if (isRanged) e.aimLine = clamp(e.stateT / e.windup, 0, 1);
      if (e.stateT >= e.windup) {
        e.state = 'strike';
        e.stateT = 0;
        e.ang = ta;
        if (isRanged && !e.lost.armR) {
          g.fireEnemyBullet(e);
          e.hitDone = true;
          e.aimLine = 0;
          if (!tgt?.enemy && p.rolling && p.rollT < 0.44 && d < effReach + 40 && !e.perfectGiven) g.perfectDodge(e);
        } else {
          if (!tgt?.enemy && p.rolling && p.rollT < 0.42 && d < effReach + p.r + 120 && !e.perfectGiven) g.perfectDodge(e);
        }
      }
      break;
    }
    case 'strike': {
      e.stateT += dt;
      if (isRanged) {
        spd = 0;
        turn = 0;
        if (e.stateT > 0.12) {
          e.state = 'recover';
          e.stateT = 0;
        }
      } else if (e.stateT < 0.22) {
        dirA = e.ang;
        spd = e.lunge * (e.crawling ? 0.55 : 1);
        turn = 0;
        if (!e.hitDone && tgt && d <= effReach + tgt.r + 10) {
          e.hitDone = true;
          // Demon King unleashes a fiery radial fireball nova on heavy strikes!
          if (e.type === 'demon_king') {
            g.demonKingNova(e);
          } else if (e.faction === 'titan') {
            g.titanStomp(e);
          }
          if (tgt.enemy) {
            const victim = tgt.enemy;
            const dmg = e.dmg * (e.type === 'brute' || e.type === 'knight' ? 1.45 : 1.0);
            const hx = victim.x - Math.cos(e.ang) * victim.r * 0.45;
            const hy = victim.y - Math.sin(e.ang) * victim.r * 0.45;
            // ZOMBIE BITE -> INFECT MODERN/ANCIENT/AXIS SOLDIER (never wild animals/dinos/aliens/allies)!
            if (isZombie && (victim.faction === 'modern' || victim.faction === 'ancient' || victim.faction === 'raider' || victim.faction === 'axis' || victim.faction === 'cowboy')) {
              if ((victim.infectedT ?? 0) <= 0 && !victim.hasShield) {
                victim.infectedT = rand(3.2, 5.2);
              } else if ((victim.infectedT ?? 0) <= 0 && Math.random() < 0.4) {
                victim.infectedT = rand(4.2, 6.2);
              }
            }
            g.hurtEnemy(
              victim,
              dmg,
              e.ang,
              e.type === 'brute' || e.type === 'knight' || e.type === 'trex' || e.type === 'bear' ? 'heavy' : 'slash',
              hx,
              hy,
              false,
              isZombie,
              e.faction === 'ally',
            );
          } else {
            if (g.rollIframes()) {
              if (!e.perfectGiven) g.perfectDodge(e);
            } else g.hurtPlayer(e.dmg, e.ang);
          }
        }
      } else {
        e.state = 'recover';
        e.stateT = 0;
      }
      break;
    }
    case 'recover': {
      e.stateT += dt;
      const recDur = isRanged
        ? e.weapon === 'rifle'
          ? 0.26
          : e.weapon === 'shotgun'
            ? 0.72
            : 0.5
        : e.type === 'runner'
          ? 0.42
          : 0.62;
      if (e.stateT > recDur) {
        e.state = 'chase';
        e.cool = isRanged
          ? e.weapon === 'rifle'
            ? rand(0.12, 0.26)
            : rand(0.28, 0.62)
          : rand(0.18, 0.48);
      }
      break;
    }
    case 'stagger': {
      e.stateT += dt;
      e.aimLine = 0;
      if (e.stateT >= e.stagger) e.state = e.aggro ? 'chase' : 'idle';
      break;
    }
  }

  const moveA = dirA;
  e.ang = turn > 0 ? lerpAngle(e.ang, faceA ?? dirA, Math.min(1, turn * dt)) : e.ang;
  const mvx = Math.cos(moveA) * spd;
  const mvy = Math.sin(moveA) * spd;
  e.vx += (mvx - e.vx) * Math.min(1, dt * 8);
  e.vy += (mvy - e.vy) * Math.min(1, dt * 8);
  const kd = Math.exp(-8 * dt);
  e.kx *= kd;
  e.ky *= kd;
  const ox = e.x;
  const oy = e.y;
  e.x += (e.vx + e.kx) * dt;
  e.y += (e.vy + e.ky) * dt;
  g.world.resolve(e, e.r);

  if (nearPlayer) {
    // Fast O(1) spatial hash separation (only needed on-screen where enemies visually cluster!)
    const sep = g.queryEnemies(e.x, e.y, 44, NEAR_BUF);
    for (let i = 0; i < sep.length; i++) {
      const o = sep[i];
      if (o === e) continue;
      const ddx = e.x - o.x;
      const ddy = e.y - o.y;
      const dd = Math.hypot(ddx, ddy);
      const min = e.r + o.r;
      if (dd < min && dd > 0.01) {
        const push = (((min - dd) * 0.5 * o.mass) / (e.mass + o.mass)) * 2;
        e.x += (ddx / dd) * push;
        e.y += (ddy / dd) * push;
      }
    }
    // Collision with player body
    if (!p.rolling && !p.dead && distToPlayer < 48) {
      const pd = Math.hypot(e.x - p.x, e.y - p.y);
      const min = e.r + p.r - 3;
      if (pd < min && pd > 0.01) {
        const ov = min - pd;
        const nx = (e.x - p.x) / pd;
        const ny = (e.y - p.y) / pd;
        e.x += nx * ov * 0.75;
        e.y += ny * ov * 0.75;
        p.x -= (nx * ov * 0.25) / e.mass;
        p.y -= (ny * ov * 0.25) / e.mass;
      }
    }
    g.world.resolve(e, e.r);
  }

  if (nearPlayer && e.crawling && Math.hypot(e.x - ox, e.y - oy) > 0.5) {
    g.blood.smear(ox, oy, e.x, e.y, 4.8, 0.75, 0.55, bloodKindFor(e.faction));
  }

  const real = Math.hypot(e.x - ox, e.y - oy) / Math.max(dt, 1e-4);
  if ((e.state === 'chase' || (e.state === 'idle' && (isBaseDefender || isFollowingAlly))) && spd > 20) {
    if (real < spd * 0.3) {
      e.stuck += dt;
      if (e.stuck > 0.3) {
        e.side = Math.random() < 0.5 ? 1 : -1;
        e.sideT = rand(0.6, 1.2);
        e.stuck = 0;
      }
    } else e.stuck = Math.max(0, e.stuck - dt);
  }

  e.move = clamp(real / 85, 0, 1);
  e.step += (real * dt) / 17;
  if (nearPlayer) {
    const half = Math.floor(e.step / Math.PI);
    if (half !== e.lastStep) {
      e.lastStep = half;
      const wet = g.blood.wetAt(e.x, e.y);
      if (wet > 0.35) e.feet = Math.max(e.feet, wet);
      if (e.feet > 0.12 && e.move > 0.2 && !e.crawling) {
        g.blood.footprint(e.x, e.y, Math.atan2(e.vy, e.vx), e.feet * 0.8, half % 2 ? 1 : -1);
        e.feet *= 0.88;
      }
    }
  }
  const t = g.time;
  const wob = isZombie ? Math.sin(t * 2.2 + e.id) * 0.28 : 0;
  e.headAng = lerpAngle(e.headAng, e.ang + wob + e.headSnap * 0.9 * e.snapDir, Math.min(1, dt * 14));
}
