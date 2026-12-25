import * as THREE from 'three';
import { createModel, type Model } from './wars/model';
import { type Team, type UnitType } from './wars/units';
import { enamel, matte } from './wars/forge';
import type { BloodKind } from './blood';
import type { Enemy, LostParts } from './types';
import { clamp } from './util';

export interface WarsHeroOption {
  label: string;
  unit: UnitType;
  team: Team;
}

export const WARS_HERO_OPTIONS: readonly WarsHeroOption[] = [
  { label: 'WARS SAMURAI', unit: 'samurai', team: 'blue' },
  { label: 'WARS KING', unit: 'king', team: 'blue' },
  { label: 'WARS PALADIN', unit: 'paladin', team: 'blue' },
  { label: 'WARS SPARTAN', unit: 'spartan', team: 'red' },
  { label: 'WARS VIKING', unit: 'viking', team: 'blue' },
  { label: 'WARS VALKYRIE', unit: 'valkyrie', team: 'blue' },
  { label: 'WARS NINJA', unit: 'ninja', team: 'blue' },
  { label: 'WARS TEMPLAR', unit: 'templar', team: 'blue' },
  { label: 'WARS RAJPUT', unit: 'rajput', team: 'red' },
  { label: 'WARS WINGED HUSSAR', unit: 'hussar', team: 'red' },
  { label: 'WARS WUKONG', unit: 'wukong', team: 'red' },
  { label: 'WARS THOR', unit: 'thor', team: 'blue' },
  { label: 'WARS CYBORG', unit: 'cyborg', team: 'blue' },
  { label: 'WARS DEMON', unit: 'demon', team: 'red' },
  { label: 'WARS DRAGON KNIGHT', unit: 'dragon', team: 'red' },
];

const BLOOD_HEX: Record<BloodKind, number> = {
  red: 0xbb0c14,
  green: 0x2fd844,
  yellow: 0xe6b414,
  purple: 0xa63bf0,
};

const BLOOD_DARK_HEX: Record<BloodKind, number> = {
  red: 0x520408,
  green: 0x13521b,
  yellow: 0x705406,
  purple: 0x451268,
};

export interface WarsZoneMeshes {
  head: THREE.Object3D[];
  armL: THREE.Object3D[];
  armR: THREE.Object3D[];
  legL: THREE.Object3D[];
  legR: THREE.Object3D[];
  waist: THREE.Object3D[];
  torso: THREE.Object3D[];
}

export interface WarsStumps {
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  waist: THREE.Group;
}

export interface WarsRigInstance {
  unit: UnitType;
  team: Team;
  bloodKind: BloodKind;
  root: THREE.Group;
  model: Model;
  zones: WarsZoneMeshes;
  stumps: WarsStumps;
  enamelMat: THREE.MeshPhongMaterial;
  matteMat: THREE.MeshLambertMaterial;
  enamelBaseEmissive: number;
  baseScale: number;
  prevLostMask: number;
  prevHp: number;
  bloodCoat: number;
  lastUsed: number;
}

function lostMaskOf(lost?: LostParts): number {
  if (!lost) return 0;
  return (
    (lost.head ? 1 : 0) |
    (lost.armL ? 2 : 0) |
    (lost.armR ? 4 : 0) |
    (lost.legL ? 8 : 0) |
    (lost.legR ? 16 : 0) |
    (lost.bisected ? 32 : 0)
  );
}

/**
 * Compact anatomical cross-section stump in Wars meter space (~0.07m - 0.16m)
 * featuring flesh collar, cortical bone, marrow cavity, and twin arteries / double bones!
 */
function buildWarsStump(radius: number, bloodKind: BloodKind, doubleBone = false): THREE.Group {
  const g = new THREE.Group();
  const darkCol = BLOOD_DARK_HEX[bloodKind];
  const brightCol = BLOOD_HEX[bloodKind];
  const fleshMat = new THREE.MeshStandardMaterial({ color: darkCol, roughness: 0.25, metalness: 0.08 });
  const muscleMat = new THREE.MeshStandardMaterial({ color: brightCol, roughness: 0.3, metalness: 0.06 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd4, roughness: 0.5 });

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.1, radius * 1.16, radius * 0.45, 10), fleshMat);
  g.add(collar);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius * 0.94, radius * 0.52, 8), muscleMat);
  disc.position.y = radius * 0.05;
  g.add(disc);

  if (doubleBone) {
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.26, radius * 0.9, 6), boneMat);
      b.position.set(s * radius * 0.32, radius * 0.32, 0);
      g.add(b);
    }
  } else {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.34, radius * 0.4, radius * 0.95, 7), boneMat);
    b.position.y = radius * 0.36;
    g.add(b);
  }
  // Spilling wet blood bead cluster
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const drop = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 6, 6), muscleMat);
    drop.position.set(Math.cos(a) * radius * 0.72, -radius * 0.05, Math.sin(a) * radius * 0.72);
    g.add(drop);
  }
  g.visible = false;
  return g;
}

/**
 * Deterministic pick helper using enemy ID so each warrior keeps their exact unique look forever!
 */
function pickById<T>(arr: readonly T[], id: number): T {
  return arr[((id * 2654435761) >>> 0) % arr.length];
}

/**
 * Map every Crimson Dusk enemy (plus real-world continent on Terra Nova!)
 * to a rich Wars 3D character!
 */
export function warsUnitForEnemy(e: Enemy, onEarth: boolean, earthContinent?: string): { unit: UnitType; team: Team } {
  const id = e.id;
  // Team color maps visually to friend vs foe
  const team: Team = e.faction === 'ally' || e.faction === 'ancient' || e.faction === 'cowboy' ? 'blue' : 'red';

  switch (e.type) {
    case 'walker':
      return { unit: pickById<UnitType>(['zombie', 'skeleton'], id), team: 'red' };
    case 'runner':
      return { unit: pickById<UnitType>(['zombie', 'werewolf', 'skeleton'], id), team: 'red' };
    case 'brute':
      return { unit: pickById<UnitType>(['troll', 'giant', 'minotaur'], id), team: 'red' };
    case 'raider':
      if (onEarth && earthContinent === 'AFRICA') {
        return { unit: pickById<UnitType>(['zulu', 'masai', 'kushite', 'jungleHunter'], id), team: 'red' };
      }
      if (onEarth && earthContinent === 'SOUTH AMERICA') {
        return { unit: pickById<UnitType>(['jaguar', 'apache', 'amazon'], id), team: 'red' };
      }
      return { unit: pickById<UnitType>(['berserker', 'viking', 'pirate', 'celtic', 'dacian', 'caveman', 'neanderthal', 'thief'], id), team: 'red' };
    case 'gunman':
      return { unit: pickById<UnitType>(['usMarine', 'ww2British', 'musketeer', 'napoleonic', 'janissary'], id), team: 'blue' };
    case 'enforcer':
      return { unit: pickById<UnitType>(['general', 'grenadier', 'flamethrower', 'cyborg'], id), team: 'blue' };
    case 'axis_soldier':
      return { unit: pickById<UnitType>(['ww2German', 'napoleonic', 'grenadier', 'landsknecht', 'janissary'], id), team: 'red' };
    case 'axis_heavy':
      return { unit: pickById<UnitType>(['ww2German', 'flamethrower', 'cannon', 'cataphract'], id), team: 'red' };
    case 'axis_officer':
      return { unit: pickById<UnitType>(['general', 'ww2German', 'hussar'], id), team: 'red' };
    case 'ally_soldier':
      return { unit: pickById<UnitType>(['usMarine', 'ww2British', 'medic', 'paladin'], id), team: 'blue' };
    case 'ally_heavy':
      return { unit: pickById<UnitType>(['paladin', 'templar', 'cyborg', 'cavalry'], id), team: 'blue' };
    case 'footman':
      if (onEarth && (earthContinent === 'JAPAN' || earthContinent === 'ASIA')) {
        return { unit: pickById<UnitType>(['samurai', 'ronin', 'terracotta', 'shaolin', 'mongol'], id), team: 'blue' };
      }
      if (onEarth && earthContinent === 'INDIA') {
        return { unit: pickById<UnitType>(['rajput', 'kalari', 'gurkha'], id), team: 'blue' };
      }
      if (onEarth && earthContinent === 'AFRICA') {
        return { unit: pickById<UnitType>(['pharaoh', 'anubis', 'immortal', 'carthaginian'], id), team: 'blue' };
      }
      return { unit: pickById<UnitType>(['spearman', 'swordsman', 'legionary', 'spartan', 'phalanx', 'iberian', 'assyrian'], id), team: 'blue' };
    case 'knight':
      if (onEarth && earthContinent === 'JAPAN') {
        return { unit: pickById<UnitType>(['samurai', 'oni', 'ronin'], id), team: 'blue' };
      }
      if (onEarth && earthContinent === 'INDIA') {
        return { unit: pickById<UnitType>(['elephant', 'rajput'], id), team: 'blue' };
      }
      if (onEarth && earthContinent === 'EUROPE') {
        return { unit: pickById<UnitType>(['knight', 'templar', 'king', 'varangian', 'hussar', 'cavalry'], id), team: 'blue' };
      }
      return { unit: pickById<UnitType>(['knight', 'templar', 'paladin', 'gladiator', 'chieftain', 'halberdier', 'axeman'], id), team: 'blue' };
    case 'shield':
      return { unit: pickById<UnitType>(['spartan', 'legionary', 'templar', 'viking', 'carthaginian', 'immortal'], id), team: 'blue' };
    case 'archer':
      return { unit: pickById<UnitType>(['archer', 'elf', 'kushite', 'boneArcher', 'slinger', 'scythian'], id), team: 'blue' };
    case 'xbow':
      return { unit: pickById<UnitType>(['arbalist', 'ballista', 'hwacha', 'plagueDoctor'], id), team: 'blue' };
    case 'wolf':
      return { unit: pickById<UnitType>(['direWolf', 'sabertooth'], id), team: 'red' };
    case 'bear':
      return { unit: pickById<UnitType>(['bear', 'lion'], id), team: 'red' };
    case 'raptor':
      return { unit: pickById<UnitType>(['sabertooth', 'lion', 'werewolf'], id), team: 'red' };
    case 'trex':
      return { unit: pickById<UnitType>(['dragon', 'golem', 'elephant'], id), team: 'red' };
    case 'alien':
      return { unit: pickById<UnitType>(['alien', 'cyborg'], id), team: 'red' };
    case 'alienbrute':
      return { unit: pickById<UnitType>(['cyborg', 'golem', 'medusa'], id), team: 'red' };
    case 'cowboy':
      return { unit: pickById<UnitType>(['cowboy', 'boomerang', 'apache'], id), team: 'blue' };
    case 'sheriff':
      return { unit: pickById<UnitType>(['cowboy', 'general', 'cossack'], id), team: 'blue' };
    case 'witch':
      return { unit: pickById<UnitType>(['witch', 'medusa', 'plagueDoctor'], id), team: 'red' };
    case 'wizard':
      return { unit: pickById<UnitType>(['wizard', 'wukong', 'garuda', 'anubis'], id), team: 'blue' };
    case 'swordsman':
      if (onEarth && (earthContinent === 'JAPAN' || earthContinent === 'ASIA')) {
        return { unit: pickById<UnitType>(['samurai', 'ninja', 'ronin', 'shaolin', 'wukong'], id), team: 'blue' };
      }
      return { unit: pickById<UnitType>(['samurai', 'valkyrie', 'ninja', 'assassin', 'maori', 'thor'], id), team: 'blue' };
    case 'imp':
      return { unit: pickById<UnitType>(['oni', 'vampire', 'skeleton'], id), team: 'red' };
    case 'demon':
      return { unit: pickById<UnitType>(['demon', 'reaper', 'minotaur', 'oni'], id), team: 'red' };
    case 'demon_king':
      return { unit: 'dragon', team: 'red' };
    case 'titan_pure':
      return { unit: pickById<UnitType>(['giant', 'golem', 'troll'], id), team: 'red' };
    case 'titan_abnormal':
      return { unit: pickById<UnitType>(['titan', 'minotaur', 'oni'], id), team: 'red' };
    case 'titan_colossus':
      return { unit: 'titan', team: 'red' };
    default:
      return { unit: 'knight', team };
  }
}

/**
 * Scale factor converting Wars meters (1 unit ≈ 1.8m) to Crimson Dusk Three.js world units (human ≈ 62 units)
 */
export function warsScaleForUnit(unit: UnitType, enemy?: Enemy): number {
  let base = 32;
  if (unit === 'dragon') base = 24;
  else if (unit === 'elephant') base = 24;
  else if (unit === 'titan') base = 36;
  else if (unit === 'giant' || unit === 'golem') base = 34;
  else if (unit === 'cavalry' || unit === 'hussar' || unit === 'cataphract' || unit === 'horseArcher') base = 29;
  else if (unit === 'catapult' || unit === 'ballista' || unit === 'cannon' || unit === 'trebuchet' || unit === 'siegeTower') base = 26;

  if (enemy) {
    if (enemy.type === 'titan_colossus') return 58;
    if (enemy.type === 'titan_pure' || enemy.type === 'titan_abnormal') return 42;
    if (enemy.type === 'demon_king') return 38;
    if (enemy.type === 'trex') return 34;
    if (enemy.type === 'brute' || enemy.type === 'bear') return base * 1.18;
  }
  return base;
}

/**
 * Construct a playable, dismemberable, blood-reactive Wars 3D character rig!
 */
export function createWarsRig(unit: UnitType, team: Team, bloodKind: BloodKind, scale: number): WarsRigInstance {
  const model = createModel(unit, team);
  const root = new THREE.Group();
  root.add(model.root);
  model.root.scale.setScalar(scale);
  // Wars models face +Z; Crimson Dusk rigs face +X, so rotate -PI/2 around Y!
  model.root.rotation.y = Math.PI / 2;

  // Per-rig cloned lightweight materials so hit flash & blood coating stay strictly per-character!
  const enamelMat = enamel.clone();
  const matteMat = matte.clone();
  const enamelBaseEmissive = 0x000000;

  const zones: WarsZoneMeshes = {
    head: [],
    armL: [],
    armR: [],
    legL: [],
    legR: [],
    waist: [],
    torso: [],
  };

  model.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (obj.material === enamel) obj.material = enamelMat;
    else if (obj.material === matte) obj.material = matteMat;

    const n = obj.name;
    if (n === 'head') zones.head.push(obj);
    else if (n === 'armL' || n === 'foreL') zones.armL.push(obj);
    else if (n === 'armR' || n === 'foreR') zones.armR.push(obj);
    else if (n === 'legL' || n === 'shinL') zones.legL.push(obj);
    else if (n === 'legR' || n === 'shinR') zones.legR.push(obj);
    else if (n === 'waist') zones.waist.push(obj);
    else if (n === 'torso') zones.torso.push(obj);
  });

  // Also ensure weapon/shield detach cleanly when arm is severed!
  zones.armR.push(model.main);
  if (model.off) zones.armL.push(model.off);

  // Build & attach anatomical cross-section gore stumps at the exact Wars joint nodes!
  const stumps: WarsStumps = {
    head: buildWarsStump(0.085, bloodKind, false),
    armL: buildWarsStump(0.068, bloodKind, true),
    armR: buildWarsStump(0.068, bloodKind, true),
    legL: buildWarsStump(0.078, bloodKind, true),
    legR: buildWarsStump(0.078, bloodKind, true),
    waist: buildWarsStump(0.16, bloodKind, false),
  };

  model.neck.add(stumps.head);
  model.L.shoulder.add(stumps.armL);
  model.R.shoulder.add(stumps.armR);
  model.L.hip.add(stumps.legL);
  model.R.hip.add(stumps.legR);
  model.hips.add(stumps.waist);

  return {
    unit,
    team,
    bloodKind,
    root,
    model,
    zones,
    stumps,
    enamelMat,
    matteMat,
    enamelBaseEmissive,
    baseScale: scale,
    prevLostMask: 0,
    prevHp: -1,
    bloodCoat: 0,
    lastUsed: 0,
  };
}

/**
 * Sync Crimson Dusk dismemberment (`LostParts`) onto the Wars 3D mesh + anatomical gore stumps!
 */
export function applyWarsLostParts(inst: WarsRigInstance, lost?: LostParts) {
  const m = lostMaskOf(lost);
  if (m === inst.prevLostMask) return;
  inst.prevLostMask = m;

  const show = (objs: THREE.Object3D[], visible: boolean) => {
    for (let i = 0; i < objs.length; i++) objs[i].visible = visible;
  };

  const headLost = Boolean(lost?.head);
  const armLLost = Boolean(lost?.armL);
  const armRLost = Boolean(lost?.armR);
  const legLLost = Boolean(lost?.legL);
  const legRLost = Boolean(lost?.legR);
  const bisected = Boolean(lost?.bisected);

  show(inst.zones.head, !headLost);
  inst.model.eyes.visible = !headLost;
  inst.model.pupils.visible = !headLost;
  inst.model.tuft.visible = !headLost;
  inst.stumps.head.visible = headLost;

  show(inst.zones.armL, !armLLost);
  inst.stumps.armL.visible = armLLost;

  show(inst.zones.armR, !armRLost);
  inst.stumps.armR.visible = armRLost;

  show(inst.zones.legL, !legLLost && !bisected);
  inst.stumps.legL.visible = legLLost && !bisected;

  show(inst.zones.legR, !legRLost && !bisected);
  inst.stumps.legR.visible = legRLost && !bisected;

  show(inst.zones.waist, !bisected);
  inst.stumps.waist.visible = bisected;
}

/**
 * Apply crimson/green/yellow/purple blood coating + white impact flash onto Wars materials!
 */
export function applyWarsBloodAndFlash(inst: WarsRigInstance, flash: number, hpRatio: number) {
  const woundCoat = clamp((1 - hpRatio) * 0.85, 0, 0.85);
  inst.bloodCoat = Math.max(inst.bloodCoat, woundCoat);
  const f = clamp(flash, 0, 1);

  if (f > 0.04) {
    const col = f > 0.45 ? 0xffffff : BLOOD_HEX[inst.bloodKind];
    inst.enamelMat.emissive.setHex(col);
    inst.enamelMat.emissiveIntensity = 0.55 * f;
    inst.matteMat.emissive.setHex(col);
    inst.matteMat.emissiveIntensity = 0.45 * f;
  } else if (inst.bloodCoat > 0.12) {
    inst.enamelMat.emissive.setHex(BLOOD_DARK_HEX[inst.bloodKind]);
    inst.enamelMat.emissiveIntensity = inst.bloodCoat * 0.34;
    inst.matteMat.emissive.setHex(BLOOD_DARK_HEX[inst.bloodKind]);
    inst.matteMat.emissiveIntensity = inst.bloodCoat * 0.28;
  } else {
    inst.enamelMat.emissive.setHex(inst.enamelBaseEmissive);
    inst.enamelMat.emissiveIntensity = 0;
    inst.matteMat.emissive.setHex(0);
    inst.matteMat.emissiveIntensity = 0;
  }
}

export interface WarsAnimState {
  time: number;
  moving: number; // 0..1
  step: number;
  attacking: number; // 0..1
  windup?: boolean;
  dead: boolean;
  deadT?: number;
  rolling?: boolean;
  crawling?: boolean;
}

/**
 * Lightweight articulated procedural animator driving every Wars rig (humanoid, winged, mounted, siege!)
 * directly from Crimson Dusk's live combat state!
 */
export function animateWarsRig(inst: WarsRigInstance, s: WarsAnimState) {
  const { model } = inst;
  const t = s.time;
  const mv = clamp(s.moving, 0, 1);
  const sw = Math.sin(s.step) * mv;
  const atk = clamp(s.attacking, 0, 1);

  if (s.dead) {
    const fall = clamp((s.deadT ?? 1) * 3.2, 0, 1);
    model.root.rotation.x = -fall * 1.48;
    model.root.position.y = fall * 6;
    return;
  }

  model.root.rotation.x = 0;
  model.root.position.y = s.crawling ? -12 : s.rolling ? 6 : 0;

  if (s.rolling) {
    model.body.rotation.x = t * 14;
  } else {
    model.body.rotation.x = mv * 0.12 + (s.crawling ? 0.55 : 0);
  }

  // Spine breathing + combat sway
  model.spine.rotation.y = sw * 0.14 + (atk > 0 ? Math.sin(atk * Math.PI) * 0.55 : 0);
  model.spine.rotation.x = Math.sin(t * 2.2) * 0.03 + (s.windup ? -0.22 : atk > 0 ? 0.32 * atk : 0);
  model.head.rotation.y = -model.spine.rotation.y * 0.6;

  // Arms & weapon swing!
  if (s.windup) {
    model.R.shoulder.rotation.set(-2.15, 0, -0.35);
    model.R.elbow.rotation.set(-0.65, 0, 0);
    model.L.shoulder.rotation.set(-0.85, 0, 0.25);
    model.L.elbow.rotation.set(-0.9, 0, 0);
  } else if (atk > 0.01) {
    const slash = Math.sin(atk * Math.PI);
    model.R.shoulder.rotation.set(-1.9 + slash * 2.2, slash * 0.65, -0.28 + slash * 0.55);
    model.R.elbow.rotation.set(-0.4 + slash * 0.25, 0, 0);
    model.L.shoulder.rotation.set(-0.65 + sw * 0.4, 0, 0.22);
    model.L.elbow.rotation.set(-0.7, 0, 0);
  } else {
    model.R.shoulder.rotation.set(-0.35 - sw * 0.55, 0, -0.14);
    model.R.elbow.rotation.set(-0.62, 0, 0);
    model.L.shoulder.rotation.set(-0.25 + sw * 0.55, 0, 0.14);
    model.L.elbow.rotation.set(-0.52, 0, 0);
  }

  // Legs stride
  model.L.hip.rotation.x = sw * 0.62;
  model.R.hip.rotation.x = -sw * 0.62;
  model.L.knee.rotation.x = Math.max(0, -sw * 0.55);
  model.R.knee.rotation.x = Math.max(0, sw * 0.55);

  // Flowing cape
  model.cape.rotation.x = 0.14 + mv * 0.42 + Math.sin(t * 4.2) * 0.09;

  // Back wings (Valkyrie, Demon, Hussar, Garuda)
  if (model.wings) {
    const flap = Math.sin(t * (mv > 0.2 ? 9.5 : 4.2)) * 0.42;
    model.wings[0].rotation.y = -0.25 - flap;
    model.wings[1].rotation.y = 0.25 + flap;
  }

  // Animated Mounts (Horses, Elephants, Dragons, Bears, Lions, Sabertooths, Wolves!)
  if (model.mount) {
    const mt = model.mount;
    const gallop = Math.sin(s.step * 1.15) * mv;
    if (mt.legs.length >= 4) {
      mt.legs[0].rotation.x = gallop * 0.55;
      mt.legs[1].rotation.x = -gallop * 0.55;
      mt.legs[2].rotation.x = -gallop * 0.55;
      mt.legs[3].rotation.x = gallop * 0.55;
    }
    mt.head.rotation.x = Math.sin(t * 2.5) * 0.06 + (atk > 0 ? 0.28 : 0);
    if (mt.wings) {
      const df = Math.sin(t * 6.5) * 0.55;
      mt.wings[0].rotation.z = df;
      mt.wings[1].rotation.z = -df;
    }
    if (mt.tail) {
      mt.tail.rotation.y = Math.sin(t * 3.8) * 0.32;
    }
    if (mt.trunk) {
      mt.trunk.rotation.x = Math.sin(t * 2.2) * 0.2;
    }
  }

  // Animated Siege Engines (wheels spin, catapult arm swings!)
  if (model.siege) {
    const sg = model.siege;
    for (let i = 0; i < sg.wheels.length; i++) {
      sg.wheels[i].rotation.x = s.step * 0.8;
    }
    if (sg.arm) {
      sg.arm.rotation.x = atk > 0 ? Math.sin(atk * Math.PI) * 1.1 : -0.25;
    }
  }
}

export function disposeWarsRig(inst: WarsRigInstance) {
  inst.enamelMat.dispose();
  inst.matteMat.dispose();
  inst.stumps.head.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) o.material.dispose();
  });
}
