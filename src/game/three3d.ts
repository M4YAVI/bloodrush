import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  GlbCharacterPool,
  modelKeyForEnemy,
  scaleMulForEnemy,
  tintForEnemy,
  type GlbInstance,
} from './glbPool';
import {
  WARS_HERO_OPTIONS,
  animateWarsRig,
  applyWarsBloodAndFlash,
  applyWarsLostParts,
  createWarsRig,
  disposeWarsRig,
  warsScaleForUnit,
  warsUnitForEnemy,
  type WarsRigInstance,
} from './warsBridge';
import type { Game } from './engine';
import { computeDayInfo } from './engine';
import { CH_X, CH_Y, CHUNK, type Obstacle, type World } from './world';
import type { BloodKind } from './blood';
import type { BombKind, Enemy, LostParts, SeveredPart, WeaponId } from './types';
import { clamp, lerp } from './util';
import type { Look } from './draw';
import type { BoneShard, CutPlane } from './anatomy';
import concreteTexUrl from '../assets/tex/concrete.jpg';
import woodTexUrl from '../assets/tex/wood.jpg';
import dirtTexUrl from '../assets/tex/dirt.jpg';
import asphaltTexUrl from '../assets/tex/asphalt.jpg';
import grassTexUrl from '../assets/tex/grass.jpg';

export type ThreeCamStyle = 'tps' | 'iso';

interface CharRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Object3D;
  pelvis: THREE.Object3D;
  head: THREE.Object3D;
  armLPivot: THREE.Group;
  armRPivot: THREE.Group;
  legLPivot: THREE.Group;
  legRPivot: THREE.Group;
  stumpHead: THREE.Object3D;
  stumpArmL: THREE.Object3D;
  stumpArmR: THREE.Object3D;
  stumpLegL: THREE.Object3D;
  stumpLegR: THREE.Object3D;
  stumpWaist: THREE.Object3D;
  weaponGroup: THREE.Group;
  weaponKey: string;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  tail?: THREE.Object3D;
  jaw?: THREE.Object3D;
  slashArc?: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  baseEmissive: number[];
  scale: number;
  creature?: Look['creature'];
  isPlayer?: boolean;
  lastUsed: number;
  prevLostMask: number;
  prevHp: number;
}

interface GoreDrop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  maxLife: number;
  color: number;
  mist: boolean;
  mesh: THREE.Mesh;
}

interface HitRing3D {
  x: number;
  y: number;
  z: number;
  t: number;
  dur: number;
  color: number;
  mesh: THREE.Mesh;
}

interface SeveredEntry {
  key: SeveredPart;
  group: THREE.Group;
  lastUsed: number;
}

interface ChunkEntry {
  mesh: THREE.Mesh;
  tex: THREE.CanvasTexture;
  lastUsed: number;
}

interface ObsEntry {
  obj: THREE.Object3D;
  lastUsed: number;
  flame?: THREE.Mesh;
  beacon?: THREE.Mesh;
  radar?: THREE.Object3D;
}

interface PortalEntry {
  group: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  core: THREE.Mesh;
  x: number;
  y: number;
  demon: boolean;
}

const BLOOD_HEX: Record<BloodKind, number> = {
  red: 0xc80f18,
  green: 0x3be04f,
  yellow: 0xf0be18,
  purple: 0xb142f5,
};

const BLOOD_DARK_HEX: Record<BloodKind, number> = {
  red: 0x5c050a,
  green: 0x165e20,
  yellow: 0x7a5c08,
  purple: 0x4d1575,
};

const BOMB_HEX: Record<BombKind, number> = {
  he: 0xff6438,
  flash: 0xe6f6ff,
  smoke: 0x94a3b8,
  molotov: 0xff9d2e,
  c4: 0xff2e4c,
};

function parseHexColor(col: string | null | undefined, fallback = 0x808080): number {
  if (!col) return fallback;
  const c = col.trim();
  if (c.startsWith('#')) {
    const h = c.slice(1);
    if (h.length === 3) {
      return parseInt(h[0] + h[0] + h[1] + h[1] + h[2] + h[2], 16);
    }
    if (h.length === 6) return parseInt(h, 16);
  }
  return fallback;
}

function lostMask(lost?: LostParts): number {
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
 * Anatomically detailed 3D gore cross-section stump matching anatomy.ts cut planes:
 *  - cervical: vertebra + spinal canal + trachea ring + twin red carotid arteries
 *  - elbow/shin: double bones (radius+ulna / tibia+fibula)
 *  - lumbar: vertebra + curved lower rib tips + spilling viscera loops
 *  - femur/shoulder/skull: thick cortical bone + marrow cavity + shredded meat rim
 */
function makeAnatomicalStump(plane: CutPlane, radius: number, bloodKind: BloodKind = 'red'): THREE.Group {
  const g = new THREE.Group();
  const darkCol = BLOOD_DARK_HEX[bloodKind];
  const brightCol = BLOOD_HEX[bloodKind];

  const fleshMat = new THREE.MeshStandardMaterial({ color: darkCol, roughness: 0.28, metalness: 0.08 });
  const muscleMat = new THREE.MeshStandardMaterial({ color: brightCol, roughness: 0.32, metalness: 0.05 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xf2e9d2, roughness: 0.52, metalness: 0.04 });
  const marrowMat = new THREE.MeshStandardMaterial({ color: 0x6b0c12, roughness: 0.35 });

  // Outer bruised skin/flesh collar
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 1.18, 2.4, 12), fleshMat);
  g.add(outer);
  // Inner glistening muscle fiber disc
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 0.96, 2.75, 10), muscleMat);
  inner.position.y = 0.25;
  g.add(inner);

  const addBone = (x: number, z: number, br: number, h: number, tiltX = 0, tiltZ = 0) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(br * 0.88, br, h, 8), boneMat);
    b.position.set(x, h * 0.38, z);
    b.rotation.set(tiltX, 0, tiltZ);
    g.add(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(br * 0.44, br * 0.44, h + 0.35, 6), marrowMat);
    m.position.set(x, h * 0.38 + 0.08, z);
    m.rotation.set(tiltX, 0, tiltZ);
    g.add(m);
  };

  if (plane === 'cervical') {
    // Cervical spine posteriorly + anterior trachea cartilage + twin carotid arteries
    addBone(-radius * 0.28, 0, radius * 0.3, 4.4);
    const trachea = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.22, radius * 0.08, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0xcbc0c4, roughness: 0.55 }),
    );
    trachea.rotation.x = Math.PI / 2;
    trachea.position.set(radius * 0.34, 1.5, 0);
    g.add(trachea);
    const carL = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.13, radius * 0.13, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0xf21e28, roughness: 0.2 }));
    carL.position.set(radius * 0.08, 1.2, -radius * 0.48);
    const carR = carL.clone();
    carR.position.z = radius * 0.48;
    g.add(carL, carR);
  } else if (plane === 'elbow' || plane === 'shin') {
    // Double-bone forearm (radius+ulna) or lower leg (tibia+fibula)
    addBone(radius * 0.12, -radius * 0.34, radius * 0.28, 4.8, -0.08, 0.06);
    addBone(-radius * 0.12, radius * 0.36, radius * 0.2, 4.2, 0.07, -0.08);
  } else if (plane === 'lumbar') {
    // Massive vertebral body + flanking curved rib tips + spilling glossy viscera coils
    addBone(-radius * 0.32, 0, radius * 0.24, 5.2);
    for (const s of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, radius * 0.09, 6, 10, Math.PI * 0.55), boneMat);
      rib.position.set(-radius * 0.1, 1.6, s * radius * 0.2);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = s > 0 ? -0.35 : Math.PI - 0.35;
      g.add(rib);
    }
    const gutMat = new THREE.MeshStandardMaterial({ color: darkCol === 0x5c050a ? 0x8f2836 : brightCol, roughness: 0.2, metalness: 0.12 });
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.22 + i * 0.4, radius * 0.13, 7, 10, Math.PI * 1.15), gutMat);
      coil.position.set(radius * 0.22 + (i % 2) * 1.6, 1.8 + i * 0.5, (i - 1.5) * radius * 0.34);
      coil.rotation.set(0.7 + i * 0.3, i * 0.6, 0.3);
      g.add(coil);
    }
  } else {
    // Femur / shoulder / skull single thick shaft + jagged splinter
    addBone(0, 0, radius * 0.44, 5.0);
    const splinter = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.22, 3.6, 5), boneMat);
    splinter.position.set(radius * 0.28, 2.2, radius * 0.15);
    splinter.rotation.z = -0.35;
    g.add(splinter);
  }

  // Hanging wet gore shreds around the rim
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const flap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.22, radius * 0.85, 5), fleshMat);
    flap.position.set(Math.cos(a) * radius * 0.88, -0.5, Math.sin(a) * radius * 0.88);
    flap.rotation.z = Math.PI + (i % 2 === 0 ? 0.28 : -0.28);
    g.add(flap);
  }

  g.visible = false;
  return g;
}

function buildWeaponMesh(weapon: string): THREE.Group {
  const wg = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xbac6d4, metalness: 0.88, roughness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.58, roughness: 0.42 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a84c, metalness: 0.82, roughness: 0.28 });

  switch (weapon) {
    case 'katana':
    case 'greatsword':
    case 'sword':
    case 'runeblade':
    case 'hellblade':
    case 'machete': {
      const len = weapon === 'greatsword' || weapon === 'hellblade' ? 50 : weapon === 'katana' ? 44 : weapon === 'machete' ? 28 : 34;
      const thick = weapon === 'greatsword' || weapon === 'hellblade' ? 3.2 : weapon === 'machete' ? 2.6 : 1.7;
      const bladeColor =
        weapon === 'runeblade' ? 0x74eeff : weapon === 'hellblade' ? 0xff4924 : weapon === 'greatsword' ? 0xcbd5e1 : 0xedf4fa;
      const emissive = weapon === 'runeblade' ? 0x0ea5e9 : weapon === 'hellblade' ? 0xa31600 : 0x000000;
      const bMat = new THREE.MeshStandardMaterial({ color: bladeColor, emissive, emissiveIntensity: emissive ? 0.9 : 0, metalness: 0.9, roughness: 0.14 });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, thick), bMat);
      blade.position.set(len * 0.5 + 4, 0, 0);
      blade.castShadow = true;
      wg.add(blade);
      // Tapered razor tip
      const tip = new THREE.Mesh(new THREE.ConeGeometry(thick * 0.58, 9, 4), bMat);
      tip.rotation.z = -Math.PI / 2;
      tip.scale.set(0.35, 1, 1);
      tip.position.set(len + 8, 0, 0);
      wg.add(tip);
      // Blood-stained edge strip on greatsword / machete
      if (weapon === 'greatsword' || weapon === 'machete') {
        const bloodEdge = new THREE.Mesh(
          new THREE.BoxGeometry(len * 0.72, 1.15, 0.7),
          new THREE.MeshStandardMaterial({ color: 0x99121a, roughness: 0.25, metalness: 0.2 }),
        );
        bloodEdge.position.set(len * 0.58 + 4, 0, thick * 0.42);
        wg.add(bloodEdge);
      }
      const guard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, weapon === 'katana' ? 6.5 : 10), goldMat);
      guard.position.set(4, 0, 0);
      wg.add(guard);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 12, 8), darkMat);
      hilt.rotation.z = Math.PI / 2;
      hilt.position.set(-2, 0, 0);
      wg.add(hilt);
      const pommel = new THREE.Mesh(new THREE.SphereGeometry(2.1, 8, 8), goldMat);
      pommel.position.set(-8.5, 0, 0);
      wg.add(pommel);
      break;
    }
    case 'spear': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 58, 8), woodMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.set(18, 0, 0);
      wg.add(shaft);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.5, 4, 8), goldMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(45, 0, 0);
      wg.add(collar);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(3.2, 14, 4), steelMat);
      tip.rotation.z = -Math.PI / 2;
      tip.position.set(52, 0, 0);
      wg.add(tip);
      break;
    }
    case 'pistol':
    case 'revolver': {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(4, 7, 2.6), weapon === 'revolver' ? woodMat : darkMat);
      grip.position.set(2, -2.2, 0);
      grip.rotation.z = 0.22;
      wg.add(grip);
      const body = new THREE.Mesh(new THREE.BoxGeometry(12, 3.2, 2.8), weapon === 'revolver' ? steelMat : darkMat);
      body.position.set(7, 1.8, 0);
      wg.add(body);
      if (weapon === 'revolver') {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 4.2, 8), darkMat);
        cyl.rotation.z = Math.PI / 2;
        cyl.position.set(7, 2.0, 0);
        wg.add(cyl);
      }
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 11, 8), steelMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(16, 2.4, 0);
      wg.add(barrel);
      break;
    }
    case 'shotgun': {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 3.2), woodMat);
      stock.position.set(1, 0.2, 0);
      stock.rotation.z = -0.14;
      wg.add(stock);
      const recv = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 3.4), darkMat);
      recv.position.set(12, 1.4, 0);
      wg.add(recv);
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 9, 8), woodMat);
      pump.rotation.z = Math.PI / 2;
      pump.position.set(22, 0.4, 0);
      wg.add(pump);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 26, 8), steelMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(26, 2.2, 0);
      wg.add(barrel);
      break;
    }
    case 'rifle':
    case 'lmg':
    case 'smg': {
      const len = weapon === 'lmg' ? 34 : weapon === 'smg' ? 19 : 28;
      const body = new THREE.Mesh(new THREE.BoxGeometry(len * 0.62, 4.4, 3.4), darkMat);
      body.position.set(len * 0.26, 1.2, 0);
      wg.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, len * 0.68, 8), steelMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(len * 0.72, 1.8, 0);
      wg.add(barrel);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(12, 3.8, 2.8), weapon === 'rifle' ? woodMat : darkMat);
      stock.position.set(-3, 0.5, 0);
      wg.add(stock);
      const mag =
        weapon === 'lmg'
          ? new THREE.Mesh(new THREE.BoxGeometry(7.5, 7, 7), new THREE.MeshStandardMaterial({ color: 0x4b5838, roughness: 0.75 }))
          : new THREE.Mesh(new THREE.BoxGeometry(3.2, 8.5, 2.2), darkMat);
      mag.position.set(len * 0.36, -3.6, 0);
      mag.rotation.z = weapon === 'rifle' ? -0.25 : 0;
      wg.add(mag);
      break;
    }
    case 'sniper': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(28, 3.4, 3), woodMat);
      body.position.set(7, 0.8, 0);
      wg.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 36, 8), steelMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(32, 1.8, 0);
      wg.add(barrel);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.45, 16, 10), darkMat);
      scope.rotation.z = Math.PI / 2;
      scope.position.set(14, 4.7, 0);
      wg.add(scope);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(1.4, 10), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
      lens.rotation.y = Math.PI / 2;
      lens.position.set(22.1, 4.7, 0);
      wg.add(lens);
      break;
    }
    case 'railgun':
    case 'plasma':
    case 'plasmacannon': {
      const isHeavy = weapon === 'railgun' || weapon === 'plasmacannon';
      const glowColor = weapon === 'railgun' ? 0x4de8ff : 0xe879f9;
      const body = new THREE.Mesh(new THREE.BoxGeometry(isHeavy ? 34 : 21, 5, isHeavy ? 5.6 : 4), darkMat);
      body.position.set(isHeavy ? 14 : 9, 1.2, 0);
      wg.add(body);
      const gMat = new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 1.9, roughness: 0.15 });
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(isHeavy ? 32 : 16, 1.2, 1.2), steelMat);
      railTop.position.set(isHeavy ? 24 : 14, 2.8, -1.6);
      const railBot = railTop.clone();
      railBot.position.z = 1.6;
      const core = new THREE.Mesh(new THREE.BoxGeometry(isHeavy ? 30 : 14, 1.4, 1.6), gMat);
      core.position.set(isHeavy ? 24 : 14, 2.0, 0);
      wg.add(railTop, railBot, core);
      break;
    }
    case 'staff':
    case 'wand': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.35, 44, 8), woodMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.set(16, 0, 0);
      wg.add(shaft);
      const claw = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.85, 6, 10), goldMat);
      claw.position.set(39, 0, 0);
      wg.add(claw);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(3.8, 1),
        new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff4d00, emissiveIntensity: 2.2, roughness: 0.15 }),
      );
      orb.position.set(39, 0, 0);
      wg.add(orb);
      break;
    }
    case 'bow':
    case 'xbow': {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(12, 1.15, 6, 12, Math.PI), woodMat);
      arc.rotation.y = Math.PI / 2;
      arc.rotation.z = -Math.PI / 2;
      arc.position.set(13, 0, 0);
      wg.add(arc);
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 24, 4), new THREE.MeshBasicMaterial({ color: 0xe5e7eb }));
      string.rotation.x = Math.PI / 2;
      string.position.set(13, 0, 0);
      wg.add(string);
      break;
    }
    default:
      break;
  }
  return wg;
}

function playerWeaponKey(id: WeaponId): string {
  switch (id) {
    case 0:
      return 'greatsword';
    case 1:
      return 'pistol';
    case 2:
      return 'shotgun';
    case 3:
      return 'rifle';
    case 4:
      return 'sniper';
    case 5:
      return 'smg';
    case 6:
      return 'lmg';
    case 7:
      return 'railgun';
    case 8:
      return 'staff';
    case 9:
      return 'revolver';
    default:
      return 'none';
  }
}

function buildSlashRibbon(): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(24, 72, 24, 1, -1.25, 2.5),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  const core = new THREE.Mesh(
    new THREE.RingGeometry(42, 66, 24, 1, -1.05, 2.1),
    new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  outer.rotation.x = -Math.PI / 2;
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.5;
  g.add(outer, core);
  g.position.set(12, 34, 0);
  g.visible = false;
  return g;
}

export class ThreeRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private flashlight: THREE.SpotLight;
  private flashTarget: THREE.Object3D;
  private fog: THREE.FogExp2;

  private texLoader = new THREE.TextureLoader();
  private texCache: Record<string, THREE.Texture> = {};
  private sharedGeo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
    sphere: new THREE.SphereGeometry(1, 10, 10),
    cone: new THREE.ConeGeometry(1, 1, 8),
    ring: new THREE.RingGeometry(0.62, 1, 20),
  };

  private chunks = new Map<string, ChunkEntry>();
  private obstacles = new Map<number, ObsEntry>();
  private portals: PortalEntry[] = [];
  private worldRef: World | null = null;

  private bloodCanvas: HTMLCanvasElement;
  private bloodCtx: CanvasRenderingContext2D;
  private bloodTex: THREE.CanvasTexture;
  private bloodMesh: THREE.Mesh;
  private bloodCenterX = -99999;
  private bloodCenterY = -99999;
  private bloodTimer = 0;

  // Real armored-knight.glb hero model!
  private knightGlbTemplate: THREE.Group | null = null;
  private knightGlbLoading = false;
  private knightGlbHolder: THREE.Group | null = null;
  private knightGlbSlash: THREE.Group | null = null;
  private knightGlbGunMount: THREE.Group | null = null;
  private knightGlbGunKey = '';
  private knightGlbMats: THREE.MeshStandardMaterial[] = [];

  // Real CC0/MIT rigged skeleton-animated GLB pool (soldiers, knights, skeletons/zombies, mages, rogues, barbarians!)
  private glbPool = new GlbCharacterPool();
  private playerGlb: GlbInstance | null = null;
  private playerGlbSlash: THREE.Group | null = null;
  useRiggedHero = true; // true = skeleton-animated knight.glb, false = uploaded armored-knight.glb (toggle with H!)
  heroModeIdx = 0; // 0 = KayKit Knight, 1 = Armored Knight GLB, 2..N = WARS_HERO_OPTIONS
  useWarsCharacters = true; // Full Wars 3D character roster with Crimson Dusk blood & dismemberment!
  private playerWarsRig: WarsRigInstance | null = null;
  private playerWarsSlash: THREE.Group | null = null;
  private playerWarsUnitKey = '';
  private enemyWarsRigs = new Map<number, WarsRigInstance>();
  private corpseWarsRigs = new Map<number, WarsRigInstance>();
  private enemyGlbs = new Map<number, { inst: GlbInstance; stumps: Record<string, THREE.Object3D> }>();
  private corpseGlbs = new Map<number, { inst: GlbInstance; stumps: Record<string, THREE.Object3D> }>();

  private playerRig: CharRig | null = null;
  private enemyRigs = new Map<number, CharRig>();
  private corpseRigs = new Map<number, CharRig>();
  private severedMap = new Map<SeveredPart, SeveredEntry>();
  private bonePool: THREE.Mesh[] = [];
  private bulletPool: THREE.Mesh[] = [];
  private bombPool: THREE.Mesh[] = [];
  private zonePool: THREE.Mesh[] = [];
  private pickupPool: THREE.Group[] = [];
  private expPool: THREE.Mesh[] = [];
  private goreDrops: GoreDrop[] = [];
  private hitRings: HitRing3D[] = [];

  private obsQuery: Obstacle[] = [];
  private frameNo = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camInit = false;
  camStyle: ThreeCamStyle = 'tps';
  pitch = -0.22;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f2836);
    this.fog = new THREE.FogExp2(0x1f2836, 0.00052);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(58, 16 / 9, 4, 3400);

    this.hemi = new THREE.HemisphereLight(0xc2dcff, 0x3b3126, 0.8);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 60;
    this.sun.shadow.camera.far = 2100;
    const sd = 700;
    this.sun.shadow.camera.left = -sd;
    this.sun.shadow.camera.right = sd;
    this.sun.shadow.camera.top = sd;
    this.sun.shadow.camera.bottom = -sd;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Subtle cool rim light so sculpted armor, zombies & gore edges pop!
    this.rimLight = new THREE.DirectionalLight(0x88b4ff, 0.55);
    this.rimLight.position.set(300, 260, 280);
    this.scene.add(this.rimLight);

    this.flashlight = new THREE.SpotLight(0xfff5d6, 0, 960, Math.PI / 5.2, 0.55, 1.1);
    this.flashlight.castShadow = false;
    this.flashTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashTarget);
    this.flashlight.target = this.flashTarget;

    // Preload real world textures for 3D walls & props
    this.loadTileTex('concrete', concreteTexUrl, 2, 2);
    this.loadTileTex('wood', woodTexUrl, 2, 2);
    this.loadTileTex('dirt', dirtTexUrl, 2, 2);
    this.loadTileTex('asphalt', asphaltTexUrl, 2, 2);
    this.loadTileTex('grass', grassTexUrl, 2, 2);

    // Live world-aligned blood decal overlay reusing BloodSystem.drawGround!
    this.bloodCanvas = document.createElement('canvas');
    this.bloodCanvas.width = 512;
    this.bloodCanvas.height = 512;
    this.bloodCtx = this.bloodCanvas.getContext('2d')!;
    this.bloodTex = new THREE.CanvasTexture(this.bloodCanvas);
    this.bloodTex.colorSpace = THREE.SRGBColorSpace;
    this.bloodMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshBasicMaterial({ map: this.bloodTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    this.bloodMesh.rotation.x = -Math.PI / 2;
    this.bloodMesh.position.y = 0.55;
    this.scene.add(this.bloodMesh);

    this.loadKnightGlb();
    this.glbPool.preloadAll();
  }

  toggleHeroModel(): string {
    const total = 2 + WARS_HERO_OPTIONS.length;
    this.heroModeIdx = (this.heroModeIdx + 1) % total;
    this.useRiggedHero = this.heroModeIdx === 0;
    if (this.heroModeIdx === 0) return 'RIGGED KNIGHT.GLB (FULL SKELETON)';
    if (this.heroModeIdx === 1) return 'UPLOADED ARMORED-KNIGHT.GLB';
    const w = WARS_HERO_OPTIONS[this.heroModeIdx - 2];
    return `${w.label} (3D WARS)`;
  }

  toggleWarsCharacters(): boolean {
    this.useWarsCharacters = !this.useWarsCharacters;
    return this.useWarsCharacters;
  }

  private loadKnightGlb() {
    if (this.knightGlbLoading || this.knightGlbTemplate) return;
    this.knightGlbLoading = true;
    const loader = new GLTFLoader();
    loader.load(
      '/models/armored-knight.glb',
      (gltf) => {
        const raw = gltf.scene;
        const box = new THREE.Box3().setFromObject(raw);
        const size = new THREE.Vector3();
        box.getSize(size);
        const targetH = 66;
        const scale = targetH / Math.max(0.01, size.y);
        raw.scale.setScalar(scale);
        raw.position.y = -box.min.y * scale;
        // Align model front to +X forward axis
        raw.rotation.y = Math.PI / 2;

        const mats: THREE.MeshStandardMaterial[] = [];
        raw.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            const std = m.material as THREE.MeshStandardMaterial;
            if (std && std.isMeshStandardMaterial) {
              std.roughness = Math.min(0.65, std.roughness || 0.45);
              std.metalness = Math.max(0.45, std.metalness || 0.65);
              mats.push(std);
            }
          }
        });

        const holder = new THREE.Group();
        holder.add(raw);
        const slash = buildSlashRibbon();
        holder.add(slash);
        const gunMount = new THREE.Group();
        gunMount.position.set(14, 38, 12);
        holder.add(gunMount);

        this.knightGlbTemplate = raw;
        this.knightGlbHolder = holder;
        this.knightGlbSlash = slash;
        this.knightGlbGunMount = gunMount;
        this.knightGlbMats = mats;
        this.scene.add(holder);

        // Hide fallback procedural player rig once real armored-knight.glb is ready!
        if (this.playerRig) {
          this.playerRig.root.visible = false;
        }
      },
      undefined,
      () => {
        this.knightGlbLoading = false;
      },
    );
  }

  private loadTileTex(name: string, url: string, rx: number, ry: number) {
    const tex = this.texLoader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texCache[name] = tex;
  }

  resize(w: number, h: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(Math.max(2, Math.floor(w / dpr)), Math.max(2, Math.floor(h / dpr)), false);
    this.camera.aspect = Math.max(0.2, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
  }

  reset() {
    for (const c of this.chunks.values()) {
      this.scene.remove(c.mesh);
      c.tex.dispose();
      c.mesh.geometry.dispose();
      (c.mesh.material as THREE.Material).dispose();
    }
    this.chunks.clear();
    for (const o of this.obstacles.values()) this.scene.remove(o.obj);
    this.obstacles.clear();
    for (const p of this.portals) this.scene.remove(p.group);
    this.portals.length = 0;
    for (const r of this.enemyRigs.values()) this.scene.remove(r.root);
    this.enemyRigs.clear();
    for (const r of this.corpseRigs.values()) this.scene.remove(r.root);
    this.corpseRigs.clear();
    for (const w of this.enemyWarsRigs.values()) {
      this.scene.remove(w.root);
      disposeWarsRig(w);
    }
    this.enemyWarsRigs.clear();
    for (const w of this.corpseWarsRigs.values()) {
      this.scene.remove(w.root);
      disposeWarsRig(w);
    }
    this.corpseWarsRigs.clear();
    if (this.playerWarsRig) {
      this.scene.remove(this.playerWarsRig.root);
      disposeWarsRig(this.playerWarsRig);
      this.playerWarsRig = null;
      this.playerWarsSlash = null;
      this.playerWarsUnitKey = '';
    }
    for (const g of this.enemyGlbs.values()) this.scene.remove(g.inst.root);
    this.enemyGlbs.clear();
    for (const g of this.corpseGlbs.values()) this.scene.remove(g.inst.root);
    this.corpseGlbs.clear();
    if (this.playerGlb) {
      this.scene.remove(this.playerGlb.root);
      this.playerGlb = null;
      this.playerGlbSlash = null;
    }
    for (const s of this.severedMap.values()) this.scene.remove(s.group);
    this.severedMap.clear();
    for (const d of this.goreDrops) this.scene.remove(d.mesh);
    this.goreDrops.length = 0;
    for (const hr of this.hitRings) this.scene.remove(hr.mesh);
    this.hitRings.length = 0;
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig = null;
    }
    this.worldRef = null;
    this.camInit = false;
    this.bloodCenterX = -99999;
  }

  dispose() {
    this.reset();
    if (this.knightGlbHolder) {
      this.scene.remove(this.knightGlbHolder);
      this.knightGlbHolder = null;
    }
    this.bloodTex.dispose();
    this.renderer.dispose();
  }

  /** Erupt a dramatic 3D fountain of arterial blood droplets, mist, and an impact shock ring! */
  private spawnBloodBurst(x: number, y: number, z: number, bloodKind: BloodKind, count: number, power = 1, dirAng?: number) {
    const col = BLOOD_HEX[bloodKind];
    const dark = BLOOD_DARK_HEX[bloodKind];
    const maxDrops = 260;

    for (let i = 0; i < count; i++) {
      if (this.goreDrops.length >= maxDrops) {
        const oldest = this.goreDrops.shift()!;
        this.scene.remove(oldest.mesh);
      }
      const mist = i % 5 === 0;
      const a = dirAng !== undefined ? dirAng + (Math.random() - 0.5) * 1.15 : Math.random() * Math.PI * 2;
      const spd = (mist ? 28 + Math.random() * 55 : 80 + Math.random() * 210) * power;
      const r = mist ? 4.8 + Math.random() * 5.2 : 1.4 + Math.random() * 2.5;
      const mat = new THREE.MeshBasicMaterial({
        color: mist ? col : i % 3 === 0 ? dark : col,
        transparent: mist,
        opacity: mist ? 0.52 : 1,
        depthWrite: !mist,
      });
      const mesh = new THREE.Mesh(this.sharedGeo.sphere, mat);
      mesh.position.set(x, z, y);
      mesh.scale.setScalar(r);
      this.scene.add(mesh);

      this.goreDrops.push({
        x,
        y: z,
        z: y,
        vx: Math.cos(a) * spd,
        vy: (mist ? 35 + Math.random() * 45 : 70 + Math.random() * 195) * power,
        vz: Math.sin(a) * spd,
        r,
        life: mist ? 0.42 + Math.random() * 0.25 : 0.72 + Math.random() * 0.65,
        maxLife: mist ? 0.65 : 1.2,
        color: col,
        mist,
        mesh,
      });
    }

    if (power >= 1.15 && this.hitRings.length < 24) {
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(this.sharedGeo.ring, mat);
      mesh.position.set(x, z, y);
      mesh.rotation.x = -Math.PI / 2;
      this.scene.add(mesh);
      this.hitRings.push({ x, y: z, z: y, t: 0, dur: 0.34, color: col, mesh });
    }
  }

  private updateGoreParticles(dt: number) {
    for (let i = this.goreDrops.length - 1; i >= 0; i--) {
      const d = this.goreDrops[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.goreDrops.splice(i, 1);
        continue;
      }
      if (d.mist) {
        d.vx *= Math.exp(-3.5 * dt);
        d.vz *= Math.exp(-3.5 * dt);
        d.vy *= Math.exp(-2.8 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        const k = d.life / d.maxLife;
        d.mesh.scale.setScalar(d.r * (1.8 - k * 0.8));
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = k * 0.5;
      } else {
        d.vy -= 620 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < 1.2) {
          d.y = 1.2;
          d.vx *= 0.25;
          d.vz *= 0.25;
          d.vy = Math.abs(d.vy) > 40 ? -d.vy * 0.22 : 0;
          d.mesh.scale.set(d.r * 2.1, 0.65, d.r * 2.1);
        } else {
          // Stretch blood droplets along velocity vector for visceral motion!
          const sp = Math.hypot(d.vx, d.vy, d.vz);
          const stretch = clamp(1 + sp / 240, 1, 2.6);
          d.mesh.scale.set(d.r * 0.85, d.r * stretch, d.r * 0.85);
        }
      }
      d.mesh.position.set(d.x, d.y, d.z);
    }

    for (let i = this.hitRings.length - 1; i >= 0; i--) {
      const hr = this.hitRings[i];
      hr.t += dt;
      if (hr.t >= hr.dur) {
        this.scene.remove(hr.mesh);
        (hr.mesh.material as THREE.Material).dispose();
        this.hitRings.splice(i, 1);
        continue;
      }
      const k = hr.t / hr.dur;
      hr.mesh.scale.setScalar(8 + k * 48);
      (hr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
    }
  }

  /** Build sculpted, anatomical multi-part 3D character rig (NO plain blocky boxes!). */
  private buildCharRig(look: Look, weapon: string, isPlayer = false, bloodKind: BloodKind = 'red'): CharRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const materials: THREE.MeshStandardMaterial[] = [];
    const baseEmissive: number[] = [];
    const mkMat = (color: number, roughness = 0.65, metalness = 0.08, emissive = 0x000000) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive });
      materials.push(m);
      baseEmissive.push(emissive);
      return m;
    };

    const s = (look.scale || 1) * (isPlayer ? 1.12 : 1.04);
    const creature = look.creature;
    const isQuad = creature === 'wolf' || creature === 'bear';
    const isDino = creature === 'raptor' || creature === 'trex';
    const isZombie = Boolean(look.infected) || bloodKind === 'green';
    const isBrute = s >= 1.38 && isZombie;

    const skinCol = parseHexColor(look.skin, 0x9fb08e);
    const skinDarkCol = parseHexColor(look.skinDark, 0x5c6950);
    const shirtCol = isPlayer ? 0x8f9aa6 : look.shirtless ? skinCol : parseHexColor(look.shirt, 0x555b66);
    const pantsCol = isPlayer ? 0x4b535e : parseHexColor(look.pants, 0x2d3340);
    const hairCol = parseHexColor(look.hair, 0x1d1510);
    const shoeCol = parseHexColor(look.shoes, 0x1f1d1c);
    const armored = isPlayer || look.medieval === 'knight' || look.medieval === 'footman' || look.medieval === 'shield';

    const skinMat = mkMat(skinCol, 0.68, 0.04);
    const skinDarkMat = mkMat(skinDarkCol, 0.72, 0.04);
    const shirtMat = mkMat(shirtCol, armored ? 0.28 : 0.78, armored ? 0.78 : 0.06);
    const pantsMat = mkMat(pantsCol, armored ? 0.32 : 0.85, armored ? 0.58 : 0.04);
    const shoeMat = mkMat(shoeCol, 0.72, 0.12);
    const steelMat = mkMat(0xbac4cf, 0.25, 0.84);
    const fleshWoundMat = mkMat(BLOOD_DARK_HEX[bloodKind], 0.26, 0.1);
    const goreBrightMat = mkMat(BLOOD_HEX[bloodKind], 0.28, 0.06);
    const boneMat = mkMat(0xf0e6ce, 0.52, 0.04);

    const torso = new THREE.Group();
    const pelvis = new THREE.Group();
    const head = new THREE.Group();
    const armLPivot = new THREE.Group();
    const armRPivot = new THREE.Group();
    const legLPivot = new THREE.Group();
    const legRPivot = new THREE.Group();

    const stumpHead = makeAnatomicalStump('cervical', 4.3, bloodKind);
    const stumpArmL = makeAnatomicalStump('shoulder', 3.6, bloodKind);
    const stumpArmR = makeAnatomicalStump('shoulder', 3.6, bloodKind);
    const stumpLegL = makeAnatomicalStump('femur', 3.8, bloodKind);
    const stumpLegR = makeAnatomicalStump('femur', 3.8, bloodKind);
    const stumpWaist = makeAnatomicalStump('lumbar', 7.8, bloodKind);

    let wingL: THREE.Object3D | undefined;
    let wingR: THREE.Object3D | undefined;
    let tail: THREE.Object3D | undefined;
    let jaw: THREE.Object3D | undefined;
    let slashArc: THREE.Group | undefined;

    if (isQuad) {
      // Sculpted Wolf / Bear quadruped with barrel ribcage, haunches, wedge head & ears
      const bear = creature === 'bear';
      const len = bear ? 32 : 26;
      const rChest = bear ? 10.5 : 6.4;
      const chest = new THREE.Mesh(new THREE.CapsuleGeometry(rChest, len * 0.45, 6, 12), skinMat);
      chest.rotation.z = Math.PI / 2;
      chest.position.set(2, rChest + 9, 0);
      chest.castShadow = true;
      torso.add(chest);

      const rump = new THREE.Mesh(new THREE.SphereGeometry(rChest * 0.88, 10, 10), skinDarkMat);
      rump.position.set(-len * 0.34, rChest + 8, 0);
      rump.castShadow = true;
      pelvis.add(rump);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(rChest * 0.56, rChest * 0.72, 10, 10), skinMat);
      neck.rotation.z = -1.05;
      neck.position.set(len * 0.4, rChest + 11.5, 0);
      torso.add(neck);

      const cranium = new THREE.Mesh(new THREE.SphereGeometry(bear ? 7.6 : 5.5, 10, 10), skinMat);
      cranium.scale.set(1.22, 0.96, 1.0);
      cranium.position.set(len * 0.54, rChest + 13.5, 0);
      cranium.castShadow = true;
      head.add(cranium);

      const snout = new THREE.Mesh(new THREE.ConeGeometry(bear ? 4.4 : 3.1, bear ? 10 : 9.5, 8), skinDarkMat);
      snout.rotation.z = -Math.PI / 2;
      snout.position.set(len * 0.54 + 7.5, rChest + 12, 0);
      head.add(snout);

      // Ears & fierce glowing eyes
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(bear ? 2.1 : 1.7, bear ? 3.5 : 4.2, 6), skinDarkMat);
        ear.position.set(len * 0.5, rChest + 18.8, side * (bear ? 4.8 : 3.4));
        head.add(ear);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.95, 6, 6), mkMat(0xffc93c, 0.2, 0, 0xdd6b00));
        eye.position.set(len * 0.54 + 4.4, rChest + 15.2, side * (bear ? 3.2 : 2.3));
        head.add(eye);
      }

      const mkQuadLeg = (x: number, z: number, pivot: THREE.Group) => {
        pivot.position.set(x, rChest + 4, z);
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(bear ? 3.4 : 2.1, bear ? 7 : 6.5, 5, 8), skinMat);
        upper.position.y = -4.5;
        upper.castShadow = true;
        const paw = new THREE.Mesh(new THREE.SphereGeometry(bear ? 3.4 : 2.2, 8, 8), skinDarkMat);
        paw.scale.set(1.35, 0.65, 1.0);
        paw.position.set(1.2, -rChest - 2.6, 0);
        pivot.add(upper, paw);
      };
      mkQuadLeg(len * 0.28, -rChest * 0.62, armLPivot);
      mkQuadLeg(len * 0.28, rChest * 0.62, armRPivot);
      mkQuadLeg(-len * 0.3, -rChest * 0.6, legLPivot);
      mkQuadLeg(-len * 0.3, rChest * 0.6, legRPivot);

      const t = new THREE.Mesh(new THREE.ConeGeometry(bear ? 2.4 : 1.9, bear ? 6 : 15, 7), skinDarkMat);
      t.rotation.z = Math.PI / 2 + 0.3;
      t.position.set(-len * 0.58 - (bear ? 0 : 4), rChest + 10.5, 0);
      tail = t;
      torso.add(t);

      stumpHead.position.set(len * 0.45, rChest + 12, 0);
      stumpHead.rotation.z = -Math.PI / 2;
    } else if (isDino) {
      // Sculpted Raptor / T-Rex with curved spine, muscular drumsticks, toothed jaws & articulated tail
      const big = creature === 'trex';
      const sc = big ? 1.55 : 0.98;
      const bodyGeo = new THREE.CapsuleGeometry(8.5 * sc, 14 * sc, 6, 12);
      const tMesh = new THREE.Mesh(bodyGeo, skinMat);
      tMesh.rotation.z = Math.PI / 2 - 0.32;
      tMesh.position.set(0, 26 * sc, 0);
      tMesh.castShadow = true;
      torso.add(tMesh);

      // Curved neck
      const neck = new THREE.Mesh(new THREE.CapsuleGeometry(5.2 * sc, 10 * sc, 5, 10), skinMat);
      neck.rotation.z = -0.58;
      neck.position.set(11 * sc, 33 * sc, 0);
      torso.add(neck);

      // Sculpted upper skull + brow ridge
      const skull = new THREE.Mesh(new THREE.SphereGeometry(6.8 * sc, 10, 10), skinMat);
      skull.scale.set(1.65, 0.85, 0.92);
      skull.position.set(19 * sc, 38.5 * sc, 0);
      skull.castShadow = true;
      head.add(skull);

      // Hinged lower jaw + rows of white teeth!
      const jawGrp = new THREE.Group();
      jawGrp.position.set(14 * sc, 36.2 * sc, 0);
      const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(13.5 * sc, 3.2 * sc, 6.2 * sc), skinDarkMat);
      lowerJaw.position.set(6.5 * sc, -1.6 * sc, 0);
      jawGrp.add(lowerJaw);
      for (let ti = 0; ti < 4; ti++) {
        for (const sgn of [-1, 1]) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.65 * sc, 2.3 * sc, 4), boneMat);
          tooth.position.set((3.5 + ti * 2.7) * sc, 0.4 * sc, sgn * 2.6 * sc);
          jawGrp.add(tooth);
        }
      }
      jaw = jawGrp;
      head.add(jawGrp);

      // Piercing predator eyes
      const eyeMat = mkMat(0xffd43b, 0.15, 0, 0xd97706);
      for (const sgn of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(1.3 * sc, 8, 8), eyeMat);
        eye.position.set(17.5 * sc, 40.5 * sc, sgn * 4.4 * sc);
        head.add(eye);
      }

      // Tapering whip tail
      const tTail = new THREE.Mesh(new THREE.ConeGeometry(5.6 * sc, 34 * sc, 8), skinMat);
      tTail.rotation.z = Math.PI / 2 + 0.12;
      tTail.position.set(-25 * sc, 24.5 * sc, 0);
      tail = tTail;
      torso.add(tTail);

      // Powerful muscular legs + clawed feet
      const mkDinoLeg = (z: number, pivot: THREE.Group) => {
        pivot.position.set(-2 * sc, 21 * sc, z);
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(4.4 * sc, 8 * sc, 5, 10), skinMat);
        thigh.position.set(1 * sc, -5.5 * sc, 0);
        thigh.rotation.z = 0.25;
        thigh.castShadow = true;
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(2.6 * sc, 8 * sc, 5, 8), skinDarkMat);
        shin.position.set(-1.5 * sc, -13.5 * sc, 0);
        shin.rotation.z = -0.22;
        const foot = new THREE.Mesh(new THREE.SphereGeometry(3.4 * sc, 8, 8), skinDarkMat);
        foot.scale.set(1.6, 0.5, 1.15);
        foot.position.set(2.5 * sc, -19.5 * sc, 0);
        pivot.add(thigh, shin, foot);
      };
      mkDinoLeg(-6.2 * sc, legLPivot);
      mkDinoLeg(6.2 * sc, legRPivot);

      // Tiny clawed forelimbs
      for (const [z, pivot] of [
        [-6.5 * sc, armLPivot],
        [6.5 * sc, armRPivot],
      ] as const) {
        pivot.position.set(8.5 * sc, 27 * sc, z);
        const a = new THREE.Mesh(new THREE.CapsuleGeometry(1.4 * sc, 4.5 * sc, 4, 6), skinMat);
        a.position.set(2.8 * sc, -2 * sc, 0);
        a.rotation.z = 0.9;
        pivot.add(a);
      }
      stumpHead.position.set(12 * sc, 34 * sc, 0);
    } else {
      // Sculpted anatomical Humanoid / Knight / Zombie / Brute / Demon / Alien!
      const bulk = isBrute ? 1.28 : 1.0;

      // Contoured pelvis & belt
      const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(5.6 * bulk, 6.2 * bulk, 5, 10), pantsMat);
      hipMesh.rotation.x = Math.PI / 2;
      hipMesh.position.y = 22.8;
      hipMesh.castShadow = true;
      pelvis.add(hipMesh);

      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(6.3 * bulk, 6.2 * bulk, 2.8, 12),
        mkMat(0x2e2118, 0.65, armored ? 0.5 : 0.15),
      );
      belt.scale.set(0.95, 1, 1.48);
      belt.position.y = 26.2;
      pelvis.add(belt);

      // Sculpted abdomen tapering up to muscular ribcage / chestplate!
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(7.2 * bulk, 5.8 * bulk, 11, 12), shirtMat);
      waist.scale.set(0.84, 1, 1.32);
      waist.position.y = 31.4;
      waist.castShadow = true;
      torso.add(waist);

      const chest = new THREE.Mesh(new THREE.CapsuleGeometry(6.8 * bulk, 7.6 * bulk, 6, 12), armored ? steelMat : shirtMat);
      chest.rotation.x = Math.PI / 2;
      chest.scale.set(0.92, 1.08, 1.15);
      chest.position.set(0.6, 39.2, 0);
      chest.castShadow = true;
      torso.add(chest);

      // Zombie exposed chest wounds + protruding white ribs!
      if (isZombie) {
        const wound = new THREE.Mesh(new THREE.SphereGeometry(4.4 * bulk, 8, 8), fleshWoundMat);
        wound.scale.set(0.45, 0.9, 1.0);
        wound.position.set(6.5 * bulk, 37.5, -1.2);
        torso.add(wound);
        for (let ri = 0; ri < 3; ri++) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(2.6 * bulk, 0.48, 5, 8, Math.PI * 0.8), boneMat);
          rib.position.set(6.8 * bulk, 35.4 + ri * 2.2, -1.2);
          rib.rotation.y = Math.PI / 2;
          torso.add(rib);
        }
        if (isBrute) {
          // Mutated bulging trapezius / dorsal bumps on Brute zombie!
          const hump = new THREE.Mesh(new THREE.SphereGeometry(7.5, 10, 10), goreBrightMat);
          hump.scale.set(0.9, 0.72, 1.15);
          hump.position.set(-4.2, 45.2, 0);
          torso.add(hump);
        }
      }

      if (look.vest) {
        const vest = new THREE.Mesh(new THREE.CylinderGeometry(7.8 * bulk, 7.4 * bulk, 16.5, 12), mkMat(parseHexColor(look.vest, 0x3b4436), 0.7, 0.2));
        vest.scale.set(0.86, 1, 1.38);
        vest.position.y = 36.2;
        torso.add(vest);
      }

      // Layered armor pauldrons for Knights / Player
      if (armored) {
        for (const sgn of [-1, 1]) {
          const pauldron = new THREE.Mesh(new THREE.SphereGeometry(5.8 * bulk, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), steelMat);
          pauldron.position.set(0, 42.8, sgn * 10.6 * bulk);
          pauldron.rotation.x = sgn * -0.4;
          pauldron.castShadow = true;
          torso.add(pauldron);
        }
      }

      // Flowing cape
      if (isPlayer || look.cape) {
        const cape = new THREE.Mesh(
          new THREE.BoxGeometry(2.0, 29, 16),
          mkMat(parseHexColor(look.cape, isPlayer ? 0x7f131b : 0x6b1414), 0.88),
        );
        cape.position.set(-7.6, 30.5, 0);
        cape.rotation.z = -0.22;
        torso.add(cape);
      }

      // Articulated webbed bat wings for Demons / Demon King!
      if (look.wings) {
        const wMat = mkMat(parseHexColor(look.wings, 0x380c12), 0.55, 0.12, 0x260006);
        const mkWing = (sgn: number) => {
          const wg = new THREE.Group();
          wg.position.set(-6.5, 42, sgn * 5.5);
          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 24, 6), wMat);
          strut.rotation.x = sgn * 1.1;
          strut.position.set(-4, 9, sgn * 11);
          const mem = new THREE.Mesh(new THREE.ConeGeometry(13, 24, 3), wMat);
          mem.scale.set(0.18, 1, 1.25);
          mem.position.set(-6, 4, sgn * 14);
          mem.rotation.x = sgn * 1.3;
          wg.add(strut, mem);
          return wg;
        };
        wingL = mkWing(-1);
        wingR = mkWing(1);
        torso.add(wingL, wingR);
      }

      // Sculpted head + neck + jaw + eyes + brows!
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.2 * bulk, 3.8 * bulk, 5.8, 10), skinDarkMat);
      neck.position.y = 46.2;
      head.add(neck);

      const cranium = new THREE.Mesh(
        new THREE.SphereGeometry(creature === 'alien' || creature === 'alienbrute' ? 7.4 : 6.2, 12, 12),
        skinMat,
      );
      if (creature === 'alien' || creature === 'alienbrute') {
        cranium.scale.set(1.25, 1.32, 0.92);
        cranium.position.set(-1.0, 53.8, 0);
      } else {
        cranium.scale.set(1.06, 1.12, 0.96);
        cranium.position.set(0, 52.8, 0);
      }
      cranium.castShadow = true;
      head.add(cranium);

      // Sculpted jaw & chin
      const chin = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 7.6), isZombie ? skinDarkMat : skinMat);
      chin.position.set(2.2, 49.4, 0);
      head.add(chin);

      // Recessed eye sockets + eyes
      const isGlowingEyes = creature === 'alien' || creature === 'alienbrute' || Boolean(look.aura) || isZombie;
      const eyeCol = creature === 'alien' || creature === 'alienbrute' ? 0xe879f9 : isZombie ? 0xa3e635 : look.aura ? 0xff3b2f : 0x111111;
      const eMat = mkMat(eyeCol, 0.18, 0, isGlowingEyes ? eyeCol : 0x000000);
      for (const sgn of [-1, 1]) {
        const sock = new THREE.Mesh(new THREE.SphereGeometry(1.45, 7, 7), skinDarkMat);
        sock.position.set(5.1, 52.8, sgn * 2.3);
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(creature === 'alien' || creature === 'alienbrute' ? 1.5 : 0.95, 7, 7),
          eMat,
        );
        eye.position.set(5.85, 52.9, sgn * 2.3);
        head.add(sock, eye);
      }

      if (isPlayer || look.helmet) {
        const hCol = isPlayer ? 0xc2ccd6 : parseHexColor(look.helmetTint, 0x454f44);
        const helmMat = mkMat(hCol, 0.24, 0.82);
        const helm = new THREE.Mesh(new THREE.SphereGeometry(7.1, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), helmMat);
        helm.position.set(0, 53.6, 0);
        helm.castShadow = true;
        head.add(helm);
        if (isPlayer || look.visor) {
          const visor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.0, 9.8), mkMat(0x0c0f15, 0.18, 0.9));
          visor.position.set(6.2, 52.8, 0);
          head.add(visor);
        }
        if (isPlayer) {
          const plume = new THREE.Mesh(new THREE.CapsuleGeometry(1.8, 9.5, 4, 8), mkMat(0xc81c28, 0.78));
          plume.rotation.z = Math.PI / 2 - 0.3;
          plume.position.set(-2.8, 61.5, 0);
          head.add(plume);
        }
      } else if (look.fantasyHat === 'horns' || look.fantasyHat === 'crown') {
        const hMat = mkMat(look.fantasyHat === 'crown' ? 0xf5b942 : 0xede6d6, 0.3, look.fantasyHat === 'crown' ? 0.85 : 0.1);
        for (const sgn of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(2.0, 12, 8), hMat);
          horn.position.set(1.5, 61.2, sgn * 5.2);
          horn.rotation.set(sgn * 0.45, 0, 0.28);
          head.add(horn);
        }
        if (look.fantasyHat === 'crown') {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.9, 6, 12), hMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 58.2;
          head.add(ring);
        }
      } else if (look.fantasyHat === 'witch' || look.fantasyHat === 'wizard') {
        const wMat = mkMat(look.fantasyHat === 'witch' ? 0x2c1b3e : 0x3b2a7d, 0.72);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 1.2, 12), wMat);
        brim.position.y = 57.6;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(6.0, 16, 10), wMat);
        cone.position.set(-0.6, 65.8, 0);
        cone.rotation.z = 0.15;
        head.add(brim, cone);
      } else if (look.fantasyHat === 'cowboy' || look.fantasyHat === 'sheriff') {
        const cMat = mkMat(look.fantasyHat === 'sheriff' ? 0x3e2a1b : 0x7c4f2b, 0.78);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 10.8, 1.0, 12), cMat);
        brim.position.y = 58.0;
        const top = new THREE.Mesh(new THREE.CapsuleGeometry(4.2, 3.6, 4, 8), cMat);
        top.rotation.z = Math.PI / 2;
        top.position.y = 60.6;
        head.add(brim, top);
      } else if (creature !== 'alien' && creature !== 'alienbrute') {
        const hair = new THREE.Mesh(new THREE.SphereGeometry(6.6, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), mkMat(hairCol, 0.88));
        hair.position.set(-0.8, 54.0, 0);
        head.add(hair);
      }

      // Sculpted multi-segment arms (deltoid -> bicep -> elbow -> forearm -> hand/claws!)
      const mkArm = (sgn: number, pivot: THREE.Group) => {
        pivot.position.set(0, 42.2, sgn * 10.8 * bulk);
        const delt = new THREE.Mesh(new THREE.SphereGeometry(3.4 * bulk, 8, 8), shirtMat);
        const bicep = new THREE.Mesh(new THREE.CapsuleGeometry(2.55 * bulk, 5.8, 5, 8), isZombie ? skinMat : shirtMat);
        bicep.position.y = -4.5;
        bicep.castShadow = true;
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(2.3 * bulk, 7, 7), skinDarkMat);
        elbow.position.y = -8.4;
        const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(2.2 * bulk, 6.2, 5, 8), armored ? steelMat : skinMat);
        forearm.position.set(0.4, -12.6, 0);
        forearm.castShadow = true;
        const hand = new THREE.Mesh(new THREE.SphereGeometry(2.45 * bulk, 8, 8), armored ? steelMat : skinDarkMat);
        hand.scale.set(1.25, 0.9, 0.85);
        hand.position.set(0.8, -16.8, 0);
        pivot.add(delt, bicep, elbow, forearm, hand);
        if (isZombie) {
          for (let ci = -1; ci <= 1; ci++) {
            const claw = new THREE.Mesh(new THREE.ConeGeometry(0.45 * bulk, 3.8 * bulk, 4), boneMat);
            claw.position.set(1.8, -19.2, ci * 1.15 * bulk);
            claw.rotation.z = Math.PI + 0.15;
            pivot.add(claw);
          }
        }
      };
      mkArm(-1, armLPivot);
      mkArm(1, armRPivot);

      // Sculpted multi-segment legs (thigh -> knee guard -> calf -> leather/steel boot!)
      const mkLeg = (sgn: number, pivot: THREE.Group) => {
        pivot.position.set(0, 20.5, sgn * 4.5 * bulk);
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(3.2 * bulk, 6.4, 5, 8), pantsMat);
        thigh.position.y = -4.8;
        thigh.castShadow = true;
        const knee = new THREE.Mesh(new THREE.SphereGeometry(2.6 * bulk, 7, 7), armored ? steelMat : pantsMat);
        knee.position.set(0.6, -9.8, 0);
        const calf = new THREE.Mesh(new THREE.CapsuleGeometry(2.6 * bulk, 6.4, 5, 8), armored ? steelMat : pantsMat);
        calf.position.y = -14.2;
        calf.castShadow = true;
        const boot = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.4, 4.8 * bulk), armored ? steelMat : shoeMat);
        boot.position.set(1.8, -18.5, 0);
        boot.castShadow = true;
        pivot.add(thigh, knee, calf, boot);
      };
      mkLeg(-1, legLPivot);
      mkLeg(1, legRPivot);

      // Cut stumps positioned on exact anatomical joints!
      stumpHead.position.set(0, 46.2, 0);
      stumpArmL.position.set(0, 42.2, -9.4 * bulk);
      stumpArmL.rotation.x = -Math.PI / 2;
      stumpArmR.position.set(0, 42.2, 9.4 * bulk);
      stumpArmR.rotation.x = Math.PI / 2;
      stumpLegL.position.set(0, 19.6, -4.5 * bulk);
      stumpLegR.position.set(0, 19.6, 4.5 * bulk);
      stumpWaist.position.set(0, 27.4, 0);
    }

    const weaponGroup = buildWeaponMesh(weapon);
    weaponGroup.position.set(isQuad || isDino ? 0 : 1.5, isQuad || isDino ? 0 : -15.5, 0);
    armRPivot.add(weaponGroup);

    if (isPlayer) {
      slashArc = buildSlashRibbon();
      body.add(slashArc);
    }

    body.add(torso, pelvis, head, armLPivot, armRPivot, legLPivot, legRPivot);
    body.add(stumpHead, stumpArmL, stumpArmR, stumpLegL, stumpLegR, stumpWaist);
    body.scale.setScalar(s);
    this.scene.add(root);

    return {
      root,
      body,
      torso,
      pelvis,
      head,
      armLPivot,
      armRPivot,
      legLPivot,
      legRPivot,
      stumpHead,
      stumpArmL,
      stumpArmR,
      stumpLegL,
      stumpLegR,
      stumpWaist,
      weaponGroup,
      weaponKey: weapon,
      wingL,
      wingR,
      tail,
      jaw,
      slashArc,
      materials,
      baseEmissive,
      scale: s,
      creature,
      isPlayer,
      lastUsed: this.frameNo,
      prevLostMask: 0,
      prevHp: -1,
    };
  }

  /** Build a realistic sculpted flying severed limb/head/torso mesh! */
  private buildSeveredPartMesh(sp: SeveredPart): THREE.Group {
    const g = new THREE.Group();
    const skinCol = parseHexColor(sp.look.skin, 0x9fb08e);
    const pantsCol = parseHexColor(sp.look.pants, 0x2d3340);
    const shirtCol = parseHexColor(sp.look.shirt, 0x555b66);
    const skinMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: parseHexColor(sp.look.hair, 0x1e1510), roughness: 0.85 });
    const bloodMat = new THREE.MeshStandardMaterial({ color: BLOOD_HEX[sp.bloodKind], roughness: 0.25 });

    if (sp.kind === 'head') {
      const skull = new THREE.Mesh(new THREE.SphereGeometry(6.2, 10, 10), skinMat);
      skull.scale.set(1.06, 1.12, 0.96);
      skull.castShadow = true;
      g.add(skull);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(6.6, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      hair.position.set(-0.7, 1.4, 0);
      g.add(hair);
      // Dead sunken eyes
      for (const sgn of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.95, 6, 6), bloodMat);
        e.position.set(5.4, 0.6, sgn * 2.3);
        g.add(e);
      }
      const cap = makeAnatomicalStump('cervical', 4.0, sp.bloodKind);
      cap.visible = true;
      cap.position.y = -6.0;
      cap.rotation.x = Math.PI;
      g.add(cap);
    } else if (sp.kind === 'torso') {
      const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(5.8, 6.2, 5, 10), new THREE.MeshStandardMaterial({ color: pantsCol, roughness: 0.82 }));
      pelvis.rotation.x = Math.PI / 2;
      pelvis.castShadow = true;
      g.add(pelvis);
      const cap = makeAnatomicalStump('lumbar', 7.2, sp.bloodKind);
      cap.visible = true;
      cap.position.y = 4.2;
      g.add(cap);
    } else if (sp.kind === 'armL' || sp.kind === 'armR') {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(2.3, 12, 5, 8), new THREE.MeshStandardMaterial({ color: shirtCol, roughness: 0.78 }));
      arm.rotation.z = Math.PI / 2;
      arm.castShadow = true;
      g.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 8), skinMat);
      hand.position.x = 7.5;
      g.add(hand);
      const cap = makeAnatomicalStump(sp.cutPlane, 3.0, sp.bloodKind);
      cap.visible = true;
      cap.position.x = -7.2;
      cap.rotation.z = Math.PI / 2;
      g.add(cap);
    } else {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(2.9, 14, 5, 8), new THREE.MeshStandardMaterial({ color: pantsCol, roughness: 0.82 }));
      leg.rotation.z = Math.PI / 2;
      leg.castShadow = true;
      g.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 4.6), new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.7 }));
      boot.position.set(8.6, 1.0, 0);
      g.add(boot);
      const cap = makeAnatomicalStump(sp.cutPlane, 3.4, sp.bloodKind);
      cap.visible = true;
      cap.position.x = -8.2;
      cap.rotation.z = Math.PI / 2;
      g.add(cap);
    }
    return g;
  }

  private applyLostParts(rig: CharRig, lost?: LostParts) {
    const h = Boolean(lost?.head);
    const aL = Boolean(lost?.armL);
    const aR = Boolean(lost?.armR);
    const lL = Boolean(lost?.legL);
    const lR = Boolean(lost?.legR);
    const bi = Boolean(lost?.bisected);

    rig.head.visible = !h;
    rig.stumpHead.visible = h;
    rig.armLPivot.visible = !aL;
    rig.stumpArmL.visible = aL;
    rig.armRPivot.visible = !aR;
    rig.stumpArmR.visible = aR;
    rig.legLPivot.visible = !lL && !bi;
    rig.legRPivot.visible = !lR && !bi;
    rig.pelvis.visible = !bi;
    rig.stumpLegL.visible = lL && !bi;
    rig.stumpLegR.visible = lR && !bi;
    rig.stumpWaist.visible = bi;
  }

  private setRigFlash(rig: CharRig, flash: number) {
    const f = clamp(flash, 0, 1);
    for (let i = 0; i < rig.materials.length; i++) {
      const m = rig.materials[i];
      if (f > 0.04) {
        m.emissive.setHex(0xffd0c8);
        m.emissiveIntensity = f * 0.9;
      } else {
        m.emissive.setHex(rig.baseEmissive[i]);
        m.emissiveIntensity = rig.baseEmissive[i] ? 1.0 : 0;
      }
    }
  }

  private buildObstacleMesh(o: Obstacle): ObsEntry {
    const group = new THREE.Group();
    const c1 = parseHexColor(o.c1, 0x7a7268);
    const c2 = parseHexColor(o.c2, 0x4b4640);
    let flame: THREE.Mesh | undefined;
    let beacon: THREE.Mesh | undefined;
    let radar: THREE.Object3D | undefined;

    const addBox = (w: number, h: number, d: number, color: number, y: number, tex?: THREE.Texture, rough = 0.82, metal = 0.08, x = 0, z = 0) => {
      const m = new THREE.Mesh(
        this.sharedGeo.box,
        new THREE.MeshStandardMaterial({ color: tex ? 0xffffff : color, map: tex ?? null, roughness: rough, metalness: metal }),
      );
      if (tex) m.material.color.setHex(c1).lerp(new THREE.Color(0xffffff), 0.55);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      m.castShadow = h > 22;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };

    const cx = o.circle ? o.x : o.x + o.w * 0.5;
    const cz = o.circle ? o.y : o.y + o.h * 0.5;
    group.position.set(cx, 0, cz);

    switch (o.kind) {
      case 'wall': {
        const h = Math.max(48, o.height * 2.55);
        const tex = o.variant % 3 === 0 ? this.texCache.concrete : o.variant % 3 === 1 ? this.texCache.wood : undefined;
        addBox(o.w, h, o.h, c1, h * 0.5, tex, 0.88, 0.05);
        break;
      }
      case 'container': {
        const h = Math.max(54, o.height * 2.25);
        addBox(o.w, h, o.h, c1, h * 0.5, undefined, 0.55, 0.45);
        addBox(o.w + 2, 4, o.h + 2, c2, h - 2, undefined, 0.5, 0.5);
        break;
      }
      case 'crate':
      case 'shelf':
      case 'table':
      case 'counter':
      case 'bed':
      case 'sofa':
      case 'dumpster':
      case 'barrier': {
        const h = o.kind === 'shelf' ? Math.max(46, o.height * 2) : o.kind === 'crate' ? Math.max(28, o.height * 1.45) : Math.max(22, o.height * 1.35);
        addBox(o.w, h, o.h, c1, h * 0.5, o.kind === 'crate' || o.kind === 'table' ? this.texCache.wood : undefined, 0.82);
        break;
      }
      case 'fence': {
        const h = 42;
        const m = new THREE.Mesh(
          this.sharedGeo.box,
          new THREE.MeshStandardMaterial({ color: 0x8b98a6, transparent: true, opacity: 0.45, metalness: 0.65, roughness: 0.4 }),
        );
        m.scale.set(o.w, h, o.h);
        m.position.y = h * 0.5;
        group.add(m);
        break;
      }
      case 'car': {
        const bodyH = 22;
        const cabH = 18;
        const horiz = o.w >= o.h;
        const col = o.carStyle === 'police' ? 0x1d2633 : o.carStyle === 'ambulance' ? 0xe9eef4 : o.carStyle === 'taxi' ? 0xf2bf24 : c1;
        addBox(o.w, bodyH, o.h, col, 14, undefined, 0.3, 0.62);
        addBox(horiz ? o.w * 0.52 : o.w * 0.84, cabH, horiz ? o.h * 0.84 : o.h * 0.52, o.carStyle === 'police' ? 0xeff3f7 : col, 32, undefined, 0.25, 0.45);
        addBox(horiz ? o.w * 0.56 : o.w * 0.88, cabH * 0.55, horiz ? o.h * 0.88 : o.h * 0.56, 0x121a24, 31, undefined, 0.1, 0.88);
        // 4 real round wheels
        const wMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 });
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 5.5, 10), wMat);
            wh.position.set(sx * (o.w * (horiz ? 0.3 : 0.46)), 8.5, sz * (o.h * (horiz ? 0.46 : 0.3)));
            if (horiz) wh.rotation.x = Math.PI / 2;
            else wh.rotation.z = Math.PI / 2;
            group.add(wh);
          }
        }
        if (o.carStyle === 'police' || o.carStyle === 'ambulance') {
          beacon = new THREE.Mesh(
            new THREE.BoxGeometry(8, 5, 14),
            new THREE.MeshStandardMaterial({ color: 0xff2b38, emissive: 0xff2b38, emissiveIntensity: 1.6 }),
          );
          beacon.position.y = 44;
          group.add(beacon);
        }
        break;
      }
      case 'truck': {
        addBox(o.w, 34, o.h, c1, 20, undefined, 0.55, 0.4);
        addBox(o.w * 0.82, 22, o.h * 0.86, c2, 46, undefined, 0.72, 0.2);
        break;
      }
      case 'tank': {
        addBox(o.w, 26, o.h, c1, 14, undefined, 0.65, 0.45);
        const turret = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(o.w, o.h) * 0.28, Math.min(o.w, o.h) * 0.32, 18, 10), new THREE.MeshStandardMaterial({ color: c2, metalness: 0.55, roughness: 0.5 }));
        turret.position.y = 35;
        turret.castShadow = true;
        group.add(turret);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, Math.max(o.w, o.h) * 0.62, 8), new THREE.MeshStandardMaterial({ color: 0x3b4139, metalness: 0.65, roughness: 0.4 }));
        barrel.rotation.z = Math.PI / 2;
        barrel.position.set(Math.max(o.w, o.h) * 0.38, 36, 0);
        group.add(barrel);
        break;
      }
      case 'tent': {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.max(o.w, o.h) * 0.58, 56, 4), new THREE.MeshStandardMaterial({ color: c1, roughness: 0.92 }));
        cone.rotation.y = Math.PI / 4;
        cone.position.y = 34;
        cone.castShadow = true;
        group.add(cone);
        addBox(o.w * 0.92, 16, o.h * 0.92, c2, 8, undefined, 0.95);
        break;
      }
      case 'watchtower': {
        addBox(o.w, 128, o.h, c2, 64, this.texCache.wood, 0.88);
        addBox(o.w * 1.25, 22, o.h * 1.25, c1, 136, this.texCache.wood, 0.82);
        break;
      }
      case 'radar': {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.65, o.r * 0.8, 38, 8), new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.5, roughness: 0.5 }));
        base.position.y = 19;
        group.add(base);
        const dish = new THREE.Mesh(new THREE.BoxGeometry(o.r * 1.7, 14, 4), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 }));
        dish.position.y = 44;
        radar = dish;
        group.add(dish);
        break;
      }
      case 'tree': {
        const r = Math.max(12, o.r);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.38, 56, 8), new THREE.MeshStandardMaterial({ color: 0x523925, roughness: 0.95 }));
        trunk.position.y = 28;
        trunk.castShadow = true;
        group.add(trunk);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 1.48, 1), new THREE.MeshStandardMaterial({ color: c1 || 0x2f5a2c, roughness: 0.88 }));
        crown.position.y = 74 + (o.seed % 16);
        crown.castShadow = true;
        group.add(crown);
        const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 1.0, 1), new THREE.MeshStandardMaterial({ color: c2 || 0x3f7038, roughness: 0.88 }));
        crown2.position.set(r * 0.35, 95, -r * 0.2);
        group.add(crown2);
        break;
      }
      case 'rock': {
        const r = Math.max(12, o.r);
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: c1, roughness: 0.95 }));
        rock.scale.set(1.1, 0.72, 1.0);
        rock.position.y = r * 0.38;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
        break;
      }
      case 'barrel': {
        const r = Math.max(9, o.r);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 28, 12), new THREE.MeshStandardMaterial({ color: c1 || 0x9b2c2c, metalness: 0.48, roughness: 0.48 }));
        b.position.y = 14;
        b.castShadow = true;
        group.add(b);
        break;
      }
      case 'lamp':
      case 'siren':
      case 'flag': {
        const poleH = o.kind === 'flag' ? 120 : 96;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, poleH, 8), new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.7, roughness: 0.4 }));
        pole.position.y = poleH * 0.5;
        group.add(pole);
        if (o.kind === 'lamp') {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(5.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff0b3 }));
          bulb.position.y = poleH;
          group.add(bulb);
        } else if (o.kind === 'flag') {
          const cloth = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 1.6), new THREE.MeshStandardMaterial({ color: c1, roughness: 0.85 }));
          cloth.position.set(14, poleH - 10, 0);
          group.add(cloth);
        } else {
          beacon = new THREE.Mesh(new THREE.SphereGeometry(7, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
          beacon.position.y = poleH + 3;
          group.add(beacon);
        }
        break;
      }
      case 'fire': {
        const logs = new THREE.Mesh(new THREE.CylinderGeometry(12, 16, 8, 8), new THREE.MeshStandardMaterial({ color: 0x3c2718, roughness: 1 }));
        logs.position.y = 4;
        group.add(logs);
        flame = new THREE.Mesh(new THREE.ConeGeometry(12, 30, 8), new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.9 }));
        flame.position.y = 19;
        group.add(flame);
        break;
      }
      case 'pump': {
        addBox(o.w, 46, o.h, 0xc83e2b, 23, undefined, 0.4, 0.3);
        break;
      }
      case 'ufo': {
        const hull = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.55, o.r, 18, 20), new THREE.MeshStandardMaterial({ color: 0x8b95a5, metalness: 0.88, roughness: 0.22 }));
        hull.position.y = 18;
        hull.castShadow = true;
        group.add(hull);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.42, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 1.4, roughness: 0.12 }));
        dome.position.y = 26;
        group.add(dome);
        break;
      }
    }

    this.scene.add(group);
    return { obj: group, lastUsed: this.frameNo, flame, beacon, radar };
  }

  private ensurePortals(w: World) {
    if (this.portals.length > 0) return;
    const addPortal = (x: number, y: number, demon: boolean) => {
      const group = new THREE.Group();
      group.position.set(x, 42, y);
      const col = demon ? 0xff2e4c : 0xa855f7;
      const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(demon ? 48 : 34, 4.5, 10, 26), new THREE.MeshBasicMaterial({ color: col }));
      const ringInner = new THREE.Mesh(new THREE.TorusGeometry(demon ? 34 : 24, 2.5, 8, 20), new THREE.MeshBasicMaterial({ color: demon ? 0xffa62b : 0x67e8f9 }));
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(demon ? 32 : 22, 20),
        new THREE.MeshBasicMaterial({ color: demon ? 0x6e0a16 : 0x3b1363, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
      );
      group.add(ringOuter, ringInner, core);
      this.scene.add(group);
      this.portals.push({ group, ringOuter, ringInner, core, x, y, demon });
    };
    for (const ms of w.magicSites) addPortal(ms.x, ms.y, false);
    for (const ds of w.demonSites) addPortal(ds.x, ds.y, true);
  }

  private syncTerrain(w: World, px: number, py: number) {
    const cx0 = Math.max(0, Math.floor(px / CHUNK) - 3);
    const cx1 = Math.min(CH_X - 1, Math.floor(px / CHUNK) + 3);
    const cy0 = Math.max(0, Math.floor(py / CHUNK) - 3);
    const cy1 = Math.min(CH_Y - 1, Math.floor(py / CHUNK) + 3);

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cy}`;
        const existing = this.chunks.get(key);
        if (existing) {
          existing.lastUsed = this.frameNo;
          continue;
        }
        const cv = w.ensureChunk(cx, cy);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        const geo = new THREE.PlaneGeometry(CHUNK, CHUNK);
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0.02 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(cx * CHUNK + CHUNK * 0.5, 0, cy * CHUNK + CHUNK * 0.5);
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.chunks.set(key, { mesh, tex, lastUsed: this.frameNo });
      }
    }

    for (const [key, entry] of this.chunks) {
      if (this.frameNo - entry.lastUsed > 90) {
        this.scene.remove(entry.mesh);
        entry.tex.dispose();
        entry.mesh.geometry.dispose();
        (entry.mesh.material as THREE.Material).dispose();
        this.chunks.delete(key);
      }
    }
  }

  private syncBloodOverlay(g: Game, px: number, py: number, dt: number) {
    this.bloodTimer += dt;
    const moved = Math.hypot(px - this.bloodCenterX, py - this.bloodCenterY);
    if (moved < 180 && this.bloodTimer < 0.2) return;
    this.bloodTimer = 0;
    const span = 1600;
    const snapX = Math.round(px / 128) * 128;
    const snapY = Math.round(py / 128) * 128;
    this.bloodCenterX = snapX;
    this.bloodCenterY = snapY;
    this.bloodMesh.position.set(snapX, 0.55, snapY);

    const ctx = this.bloodCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 512, 512);
    const sc = 512 / span;
    const x0 = snapX - span * 0.5;
    const y0 = snapY - span * 0.5;
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    g.blood.drawGround(ctx, x0, y0, x0 + span, y0 + span);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.bloodTex.needsUpdate = true;
  }

  private syncObstacles(w: World, px: number, py: number, t: number) {
    const r = 1350;
    const list = w.queryRect(px - r, py - r, px + r, py + r, this.obsQuery);
    for (const o of list) {
      let entry = this.obstacles.get(o.id);
      if (!entry) {
        entry = this.buildObstacleMesh(o);
        this.obstacles.set(o.id, entry);
      }
      entry.lastUsed = this.frameNo;
      if (entry.flame) {
        const s = 0.85 + Math.sin(t * 14 + o.id) * 0.18;
        entry.flame.scale.set(s, 0.9 + Math.cos(t * 19 + o.id) * 0.25, s);
      }
      if (entry.beacon) {
        const mat = entry.beacon.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
        const on = Math.sin(t * 11 + o.id) > 0;
        mat.color.setHex(on ? 0xff2b38 : 0x2b7fff);
      }
      if (entry.radar) {
        entry.radar.rotation.y = t * 1.1 + o.id;
      }
    }
    for (const [id, entry] of this.obstacles) {
      if (this.frameNo - entry.lastUsed > 45) {
        this.scene.remove(entry.obj);
        this.obstacles.delete(id);
      }
    }
  }

  private syncPlayer(g: Game, t: number, dt: number) {
    const p = g.player;
    const wKey = playerWeaponKey(p.weapon);
    const attacking = p.weapon === 0 && p.atkT >= 0;

    // 0) Playable Wars 3D Hero Character (Samurai, King, Paladin, Spartan, Viking, Valkyrie, etc.)
    if (this.heroModeIdx >= 2) {
      const opt = WARS_HERO_OPTIONS[this.heroModeIdx - 2];
      const key = `${opt.unit}:${opt.team}`;
      if (!this.playerWarsRig || this.playerWarsUnitKey !== key) {
        if (this.playerWarsRig) {
          this.scene.remove(this.playerWarsRig.root);
          disposeWarsRig(this.playerWarsRig);
        }
        const rig = createWarsRig(opt.unit, opt.team, 'red', warsScaleForUnit(opt.unit));
        this.playerWarsSlash = buildSlashRibbon();
        rig.root.add(this.playerWarsSlash);
        this.scene.add(rig.root);
        this.playerWarsRig = rig;
        this.playerWarsUnitKey = key;
      }
      if (this.playerGlb) this.playerGlb.root.visible = false;
      if (this.knightGlbHolder) this.knightGlbHolder.visible = false;
      if (this.playerRig) this.playerRig.root.visible = false;
      const wr = this.playerWarsRig;
      wr.root.visible = true;
      wr.root.position.set(p.x, p.z * 0.85, p.y);
      wr.root.rotation.set(0, -p.ang, 0);
      const atkFrac = attacking ? clamp(p.atkT / Math.max(0.05, p.atkDur), 0, 1) : 0;
      animateWarsRig(wr, {
        time: t,
        moving: p.moveAmt,
        step: p.step,
        attacking: atkFrac,
        dead: p.dead,
        deadT: p.deadT,
        rolling: p.rolling,
      });
      applyWarsBloodAndFlash(wr, p.invuln > 0.2 ? 0.55 : 0, p.hp / Math.max(1, p.maxHp));
      if (this.playerWarsSlash) {
        if (attacking) {
          const swing = (p.atkIdx % 2 === 0 ? 1 : -1) * lerp(-1.25, 1.35, atkFrac);
          this.playerWarsSlash.visible = true;
          this.playerWarsSlash.rotation.y = swing * 0.85;
          this.playerWarsSlash.scale.setScalar(0.85 + Math.sin(atkFrac * Math.PI) * 0.45);
        } else {
          this.playerWarsSlash.visible = false;
        }
      }
      return;
    } else if (this.playerWarsRig) {
      this.playerWarsRig.root.visible = false;
    }

    // 1) Fully skeleton-animated KayKit Knight.glb (default — real running, walking, slashing & death bones!)
    if (this.useRiggedHero) {
      if (!this.playerGlb) {
        const inst = this.glbPool.instantiate('knight', 1.06, { color: 0xdbeafe, mix: 0.08 });
        if (inst) {
          this.playerGlbSlash = buildSlashRibbon();
          inst.root.add(this.playerGlbSlash);
          this.scene.add(inst.root);
          this.playerGlb = inst;
        }
      }
      if (this.playerGlb) {
        const inst = this.playerGlb;
        inst.root.visible = true;
        inst.root.position.set(p.x, p.z * 0.85, p.y);
        inst.root.rotation.set(0, -p.ang, 0);
        if (this.knightGlbHolder) this.knightGlbHolder.visible = false;
        if (this.playerRig) this.playerRig.root.visible = false;

        if (p.dead) {
          this.glbPool.playState(inst, 'death', 1.0);
        } else if (attacking) {
          this.glbPool.playState(inst, 'attack', 2.0);
        } else if (p.weapon > 0 && p.recoil > 0.1) {
          this.glbPool.playState(inst, 'ranged', 1.4);
        } else if (p.moveAmt > 0.55) {
          this.glbPool.playState(inst, 'run', 1.15);
        } else if (p.moveAmt > 0.12) {
          this.glbPool.playState(inst, 'walk', 1.1);
        } else {
          this.glbPool.playState(inst, 'idle', 1.0);
        }
        inst.mixer.update(dt);

        if (p.rolling) {
          const rp = clamp(p.rollT / 0.5, 0, 1);
          inst.root.rotation.z = -rp * Math.PI * 2;
          inst.root.position.y = Math.sin(rp * Math.PI) * 16;
        }
        if (this.playerGlbSlash) {
          if (attacking) {
            const k = clamp(p.atkT / Math.max(0.05, p.atkDur), 0, 1);
            const swing = (p.atkIdx % 2 === 0 ? 1 : -1) * lerp(-1.25, 1.35, k);
            this.playerGlbSlash.visible = true;
            this.playerGlbSlash.rotation.y = swing * 0.85;
            this.playerGlbSlash.scale.setScalar(0.85 + Math.sin(k * Math.PI) * 0.45);
          } else {
            this.playerGlbSlash.visible = false;
          }
        }
        this.glbPool.setFlash(inst, p.invuln > 0.2 ? 0.55 : 0);
        return;
      }
    }

    // 2) User's uploaded armored-knight.glb Hero Model (toggle with H!)
    if (this.knightGlbHolder) {
      if (this.playerGlb) this.playerGlb.root.visible = false;
      const h = this.knightGlbHolder;
      h.visible = true;
      h.position.set(p.x, p.z * 0.85, p.y);
      h.rotation.set(0, -p.ang, 0);

      if (p.dead) {
        h.rotation.z = Math.PI * 0.48;
        h.position.y = 12;
      } else if (p.rolling) {
        const rp = clamp(p.rollT / 0.5, 0, 1);
        h.rotation.z = -rp * Math.PI * 2;
        h.position.y = Math.sin(rp * Math.PI) * 16;
      } else {
        const bob = Math.abs(Math.sin(p.step)) * 3.0 * p.moveAmt + Math.sin(t * 2.4) * 0.8;
        const lean = p.moveAmt * -0.09;
        const twist = attacking ? Math.sin(clamp(p.atkT / Math.max(0.05, p.atkDur), 0, 1) * Math.PI) * (p.atkIdx % 2 === 0 ? -0.35 : 0.35) : 0;
        h.rotation.y = -p.ang + twist;
        h.rotation.z = lean;
        h.position.y = bob;
      }

      if (this.knightGlbSlash) {
        if (attacking) {
          const k = clamp(p.atkT / Math.max(0.05, p.atkDur), 0, 1);
          const swing = (p.atkIdx % 2 === 0 ? 1 : -1) * lerp(-1.25, 1.35, k);
          this.knightGlbSlash.visible = true;
          this.knightGlbSlash.rotation.y = swing * 0.85;
          const sc = 0.8 + Math.sin(k * Math.PI) * 0.48;
          this.knightGlbSlash.scale.setScalar(sc);
        } else {
          this.knightGlbSlash.visible = false;
        }
      }

      if (this.knightGlbGunMount) {
        if (p.weapon > 0) {
          if (this.knightGlbGunKey !== wKey) {
            this.knightGlbGunMount.clear();
            this.knightGlbGunMount.add(buildWeaponMesh(wKey));
            this.knightGlbGunKey = wKey;
          }
          this.knightGlbGunMount.visible = true;
          this.knightGlbGunMount.position.set(14 - p.recoil * 4, 38, 13);
        } else {
          this.knightGlbGunMount.visible = false;
        }
      }

      for (const m of this.knightGlbMats) {
        if (p.invuln > 0.2) {
          m.emissive.setHex(0xffd0c8);
          m.emissiveIntensity = 0.55;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
      if (this.playerRig) this.playerRig.root.visible = false;
      return;
    }

    // Fallback sculpted procedural knight rig while GLB loads
    if (!this.playerRig) this.playerRig = this.buildCharRig(p.look, wKey, true);
    const rig = this.playerRig;
    rig.root.visible = true;
    if (rig.weaponKey !== wKey) {
      rig.armRPivot.remove(rig.weaponGroup);
      rig.weaponGroup = buildWeaponMesh(wKey);
      rig.weaponGroup.position.set(1.5, -15.5, 0);
      rig.armRPivot.add(rig.weaponGroup);
      rig.weaponKey = wKey;
    }
    rig.root.position.set(p.x, p.z * 0.85, p.y);
    rig.root.rotation.y = -p.ang;
    const stride = Math.sin(p.step) * 0.65 * p.moveAmt;
    rig.legLPivot.rotation.z = stride;
    rig.legRPivot.rotation.z = -stride;
    if (rig.slashArc) rig.slashArc.visible = attacking;
  }

  private bloodKindForEnemy(e: Enemy): BloodKind {
    if (e.faction === 'wild') return 'yellow';
    if (e.faction === 'alien' || e.faction === 'magic') return 'purple';
    if (e.faction === 'zombie') return 'green';
    return 'red';
  }

  private animateEnemyRig(rig: CharRig, e: Enemy, t: number) {
    rig.root.position.set(e.x, 0, e.y);
    rig.root.rotation.y = -e.ang;

    const bk = this.bloodKindForEnemy(e);
    const curMask = lostMask(e.lost);
    // Detect NEW dismemberment -> erupt HUGE 3D arterial blood fountain + mist + shock ring!
    if (rig.prevLostMask !== curMask && rig.prevLostMask !== -1) {
      const newlyLost = curMask & ~rig.prevLostMask;
      if (newlyLost) {
        const yCut = newlyLost & 1 ? 50 : newlyLost & 32 ? 27 : 38;
        this.spawnBloodBurst(e.x, e.y, yCut * rig.scale, bk, 26, 1.55, e.ang + Math.PI);
      }
    }
    rig.prevLostMask = curMask;

    // Detect fresh bullet / sword hit -> snappy 3D blood spray!
    if (rig.prevHp >= 0 && e.hp < rig.prevHp - 2) {
      const dmg = rig.prevHp - e.hp;
      this.spawnBloodBurst(e.x, e.y, 34 * rig.scale, bk, Math.min(18, Math.max(6, Math.round(dmg * 0.25))), 0.95);
    }
    rig.prevHp = e.hp;

    if (e.dead) {
      rig.body.rotation.z = Math.PI * 0.48;
      rig.body.position.y = 5.5;
      rig.legLPivot.rotation.z = 0;
      rig.legRPivot.rotation.z = 0;
      this.applyLostParts(rig, e.lost);
      this.setRigFlash(rig, 0);
      return;
    }

    const crawl = (e.lost.legL && e.lost.legR) || e.lost.bisected;
    if (crawl) {
      rig.body.rotation.z = 0.85;
      rig.body.position.y = -13 + Math.sin(e.step * 2) * 1.2;
    } else {
      rig.body.rotation.z = 0;
      rig.body.position.y = Math.abs(Math.sin(e.step)) * 2.4 * e.move;
    }

    const stride = Math.sin(e.step) * 0.7 * e.move;
    rig.legLPivot.rotation.z = stride;
    rig.legRPivot.rotation.z = -stride;

    if (e.faction === 'titan') {
      if (e.state === 'windup') {
        rig.armLPivot.rotation.z = 2.65;
        rig.armRPivot.rotation.z = 2.65;
        rig.torso.rotation.z = 0.22;
      } else if (e.state === 'strike') {
        rig.armLPivot.rotation.z = 0.65;
        rig.armRPivot.rotation.z = 0.65;
        rig.torso.rotation.z = -0.35;
      } else {
        rig.armLPivot.rotation.z = -stride * 0.65 + 0.2;
        rig.armRPivot.rotation.z = stride * 0.65 + 0.2;
        rig.torso.rotation.z = -0.1 + Math.sin(t * 2 + e.id) * 0.05;
      }
      // Subtle hunched sway for towering Titans
      rig.body.rotation.x = Math.sin(e.step) * 0.06 * e.move;
    } else if (e.faction === 'zombie') {
      const lunge = e.state === 'windup' || e.state === 'strike' ? 0.42 : 0;
      rig.armLPivot.rotation.z = 1.42 + lunge + Math.sin(t * 4.5 + e.id) * 0.12;
      rig.armRPivot.rotation.z = 1.42 + lunge - Math.sin(t * 4.5 + e.id) * 0.12;
      rig.torso.rotation.z = -0.14;
    } else if (e.state === 'windup' || e.state === 'strike') {
      rig.armRPivot.rotation.z = e.weapon === 'none' ? 1.6 : 1.75;
      rig.armLPivot.rotation.z = -stride * 0.45;
    } else if (e.weapon !== 'none' && e.weapon !== 'sword' && e.weapon !== 'greatsword' && e.weapon !== 'spear' && e.weapon !== 'machete') {
      rig.armRPivot.rotation.z = 1.42;
      rig.armLPivot.rotation.z = 1.05;
    } else {
      rig.armLPivot.rotation.z = -stride * 0.55;
      rig.armRPivot.rotation.z = stride * 0.55 + 0.3;
    }

    if (rig.wingL && rig.wingR) {
      const flap = Math.sin(t * 7.5 + e.id) * 0.42;
      rig.wingL.rotation.x = flap;
      rig.wingR.rotation.x = -flap;
    }
    if (rig.tail) {
      rig.tail.rotation.y = Math.sin(t * 4.2 + e.id) * 0.28;
    }
    if (rig.jaw) {
      rig.jaw.rotation.z = e.state === 'windup' || e.state === 'strike' ? -0.42 : -0.08 - Math.abs(Math.sin(t * 2 + e.id)) * 0.08;
    }

    this.applyLostParts(rig, e.lost);
    this.setRigFlash(rig, e.flash);
  }

  private makeGlbStumps(root: THREE.Group, bk: BloodKind, scale: number): Record<string, THREE.Object3D> {
    const head = makeAnatomicalStump('cervical', 4.3, bk);
    head.position.set(0, 44 * scale, 0);
    const armL = makeAnatomicalStump('shoulder', 3.6, bk);
    armL.position.set(0, 38 * scale, -10.5 * scale);
    armL.rotation.x = -Math.PI / 2;
    const armR = makeAnatomicalStump('shoulder', 3.6, bk);
    armR.position.set(0, 38 * scale, 10.5 * scale);
    armR.rotation.x = Math.PI / 2;
    const legL = makeAnatomicalStump('femur', 3.8, bk);
    legL.position.set(0, 19 * scale, -4.5 * scale);
    const legR = makeAnatomicalStump('femur', 3.8, bk);
    legR.position.set(0, 19 * scale, 4.5 * scale);
    const waist = makeAnatomicalStump('lumbar', 7.6, bk);
    waist.position.set(0, 26 * scale, 0);
    root.add(head, armL, armR, legL, legR, waist);
    return { head, armL, armR, legL, legR, waist };
  }

  private animateEnemyGlb(
    entry: { inst: GlbInstance; stumps: Record<string, THREE.Object3D> },
    e: Enemy,
    dt: number,
  ) {
    const { inst, stumps } = entry;
    inst.root.position.set(e.x, 0, e.y);
    inst.root.rotation.set(0, -e.ang, 0);

    const bk = this.bloodKindForEnemy(e);
    const curMask = lostMask(e.lost);
    if (inst.prevLostMask !== curMask) {
      const newlyLost = curMask & ~inst.prevLostMask;
      if (newlyLost) {
        const yCut = newlyLost & 1 ? 48 : newlyLost & 32 ? 26 : 36;
        this.spawnBloodBurst(e.x, e.y, yCut * inst.scale, bk, 28, 1.6, e.ang + Math.PI);
      }
      inst.prevLostMask = curMask;
    }
    if (inst.prevHp >= 0 && e.hp < inst.prevHp - 2) {
      const dmg = inst.prevHp - e.hp;
      this.spawnBloodBurst(e.x, e.y, 33 * inst.scale, bk, Math.min(18, Math.max(6, Math.round(dmg * 0.25))), 0.95);
    }
    inst.prevHp = e.hp;

    if (e.dead) {
      if (inst.actions.death) {
        this.glbPool.playState(inst, 'death', 1.15);
      } else {
        inst.root.rotation.z = Math.PI * 0.48;
        inst.root.position.y = 6;
      }
      this.glbPool.setFlash(inst, 0);
    } else if (e.state === 'windup' || e.state === 'strike') {
      const ranged = e.weapon !== 'none' && e.weapon !== 'sword' && e.weapon !== 'greatsword' && e.weapon !== 'spear' && e.weapon !== 'machete';
      if (e.weapon === 'fireball' || e.weapon === 'hex' || e.weapon === 'hellbolt') {
        this.glbPool.playState(inst, 'cast', 1.35);
      } else if (ranged) {
        this.glbPool.playState(inst, 'ranged', 1.25);
      } else {
        this.glbPool.playState(inst, 'attack', 1.45);
      }
      this.glbPool.setFlash(inst, e.flash);
    } else if (e.move > 0.62) {
      this.glbPool.playState(inst, 'run', e.type === 'runner' ? 1.45 : 1.05);
      this.glbPool.setFlash(inst, e.flash);
    } else if (e.move > 0.12) {
      this.glbPool.playState(inst, 'walk', 1.05);
      this.glbPool.setFlash(inst, e.flash);
    } else {
      this.glbPool.playState(inst, 'idle', 1.0);
      this.glbPool.setFlash(inst, e.flash);
    }

    inst.mixer.update(dt);
    this.glbPool.applyLostParts(inst, e.lost);

    // Show anatomical bone stumps right on the severed joints!
    stumps.head.visible = e.lost.head;
    stumps.armL.visible = e.lost.armL;
    stumps.armR.visible = e.lost.armR;
    stumps.legL.visible = e.lost.legL && !e.lost.bisected;
    stumps.legR.visible = e.lost.legR && !e.lost.bisected;
    stumps.waist.visible = e.lost.bisected;
  }

  private syncEnemiesAndCorpses(g: Game, px: number, py: number, t: number, dt: number) {
    const viewR = 1350;
    const onEarth = g.world.planet === 'earth';
    const useWars = this.useWarsCharacters || onEarth;
    const syncList = (
      list: Enemy[],
      warsMap: Map<number, WarsRigInstance>,
      glbMap: Map<number, { inst: GlbInstance; stumps: Record<string, THREE.Object3D> }>,
      rigMap: Map<number, CharRig>,
    ) => {
      for (const e of list) {
        if (Math.abs(e.x - px) > viewR || Math.abs(e.y - py) > viewR) continue;

        // Primary: Wars 3D Characters with full Crimson Dusk blood, dismemberment & anatomical stumps!
        if (useWars) {
          let wr = warsMap.get(e.id);
          if (!wr) {
            const continent = onEarth ? g.world.earthContinentAt(e.x, e.y) : undefined;
            const picked = warsUnitForEnemy(e, onEarth, continent);
            const bk = this.bloodKindForEnemy(e);
            wr = createWarsRig(picked.unit, picked.team, bk, warsScaleForUnit(picked.unit, e));
            wr.prevLostMask = lostMask(e.lost);
            wr.prevHp = e.hp;
            this.scene.add(wr.root);
            warsMap.set(e.id, wr);
            // Drop any legacy rig if toggled live
            const oldG = glbMap.get(e.id);
            if (oldG) {
              this.scene.remove(oldG.inst.root);
              glbMap.delete(e.id);
            }
            const oldR = rigMap.get(e.id);
            if (oldR) {
              this.scene.remove(oldR.root);
              rigMap.delete(e.id);
            }
          }
          wr.lastUsed = this.frameNo;
          wr.root.position.set(e.x, 0, e.y);
          wr.root.rotation.set(0, -e.ang, 0);

          // Live Crimson Dusk blood bursts + dismemberment reactions on every Wars character!
          const curMask = lostMask(e.lost);
          if (curMask !== wr.prevLostMask) {
            const added = curMask & ~wr.prevLostMask;
            if (added) {
              this.spawnBloodBurst(e.x, e.y, 38, wr.bloodKind, 26, 1.35);
            }
            wr.prevLostMask = curMask;
          }
          if (wr.prevHp >= 0 && e.hp < wr.prevHp - 2) {
            const dmg = wr.prevHp - e.hp;
            this.spawnBloodBurst(e.x, e.y, 33, wr.bloodKind, Math.min(18, Math.max(6, Math.round(dmg * 0.25))), 0.95);
          }
          wr.prevHp = e.hp;

          const attacking = e.state === 'strike';
          const atkFrac = attacking ? clamp(e.stateT * 3.2, 0, 1) : 0;
          animateWarsRig(wr, {
            time: t + (e.id % 17) * 0.13,
            moving: e.move,
            step: e.step,
            attacking: atkFrac,
            windup: e.state === 'windup',
            dead: e.dead,
            deadT: e.deadT,
            crawling: e.crawling,
          });
          applyWarsLostParts(wr, e.lost);
          applyWarsBloodAndFlash(wr, e.flash, e.hp / Math.max(1, e.maxHp));
          continue;
        }

        const mKey = modelKeyForEnemy(e);
        if (mKey) {
          let ge = glbMap.get(e.id);
          if (!ge) {
            const sc = scaleMulForEnemy(e);
            const inst = this.glbPool.instantiate(mKey, sc, tintForEnemy(e));
            if (inst) {
              inst.prevLostMask = lostMask(e.lost);
              inst.prevHp = e.hp;
              const stumps = this.makeGlbStumps(inst.root, this.bloodKindForEnemy(e), sc);
              this.scene.add(inst.root);
              ge = { inst, stumps };
              glbMap.set(e.id, ge);
              // Drop procedural fallback if one existed while loading
              const oldRig = rigMap.get(e.id);
              if (oldRig) {
                this.scene.remove(oldRig.root);
                rigMap.delete(e.id);
              }
            }
          }
          if (ge) {
            ge.inst.lastUsed = this.frameNo;
            this.animateEnemyGlb(ge, e, dt);
            continue;
          }
        }
        // Fallback procedural sculpted rig (for dinosaurs, wolves, bears, aliens, or while GLB loads)
        let rig = rigMap.get(e.id);
        if (!rig) {
          rig = this.buildCharRig(e.look, e.weapon, false, this.bloodKindForEnemy(e));
          rig.prevLostMask = lostMask(e.lost);
          rig.prevHp = e.hp;
          rigMap.set(e.id, rig);
        }
        rig.lastUsed = this.frameNo;
        this.animateEnemyRig(rig, e, t);
      }

      for (const [id, wr] of warsMap) {
        if (this.frameNo - wr.lastUsed > 4) {
          this.scene.remove(wr.root);
          disposeWarsRig(wr);
          warsMap.delete(id);
        }
      }
      for (const [id, ge] of glbMap) {
        if (this.frameNo - ge.inst.lastUsed > 4) {
          this.scene.remove(ge.inst.root);
          glbMap.delete(id);
        }
      }
      for (const [id, rig] of rigMap) {
        if (this.frameNo - rig.lastUsed > 4) {
          this.scene.remove(rig.root);
          rigMap.delete(id);
        }
      }
    };

    syncList(g.enemies, this.enemyWarsRigs, this.enemyGlbs, this.enemyRigs);
    syncList(g.corpses, this.corpseWarsRigs, this.corpseGlbs, this.corpseRigs);
  }

  private syncSevered(parts: SeveredPart[], px: number, py: number) {
    const alive = new Set<SeveredPart>();
    for (const sp of parts) {
      if (Math.abs(sp.x - px) > 1250 || Math.abs(sp.y - py) > 1250) continue;
      alive.add(sp);
      let entry = this.severedMap.get(sp);
      if (!entry) {
        const group = this.buildSeveredPartMesh(sp);
        this.scene.add(group);
        entry = { key: sp, group, lastUsed: this.frameNo };
        this.severedMap.set(sp, entry);
      }
      entry.lastUsed = this.frameNo;
      entry.group.position.set(sp.x, Math.max(4, sp.z * 0.85 + 4), sp.y);
      if (sp.settled) {
        entry.group.rotation.set(0, -sp.ang, sp.kind === 'head' ? 0.3 : Math.PI * 0.5);
      } else {
        entry.group.rotation.set(sp.ang * 0.45, -sp.ang, sp.ang * 0.72);
      }
    }
    for (const [sp, entry] of this.severedMap) {
      if (!alive.has(sp)) {
        this.scene.remove(entry.group);
        this.severedMap.delete(sp);
      }
    }
  }

  private syncBoneShards(shards: BoneShard[], px: number, py: number) {
    let idx = 0;
    for (const s of shards) {
      if (Math.abs(s.x - px) > 1000 || Math.abs(s.y - py) > 1000) continue;
      let m = this.bonePool[idx];
      if (!m) {
        m = new THREE.Mesh(this.sharedGeo.box, new THREE.MeshStandardMaterial({ color: 0xf2e9d2, roughness: 0.55 }));
        this.scene.add(m);
        this.bonePool.push(m);
      }
      m.visible = true;
      m.position.set(s.x, Math.max(1.8, s.z * 0.85 + 1.8), s.y);
      m.rotation.set(s.ang, s.ang * 0.7, s.settled ? 0 : s.ang);
      const col = s.kind === 'meat' ? BLOOD_HEX[s.bloodKind] : 0xf2e9d2;
      (m.material as THREE.MeshStandardMaterial).color.setHex(col);
      const sz = Math.max(2.2, s.size * 1.55);
      if (s.kind === 'rib') m.scale.set(sz * 2.1, sz * 0.45, sz * 0.45);
      else if (s.kind === 'skull') m.scale.set(sz * 1.5, sz * 0.45, sz * 1.3);
      else m.scale.set(sz * 1.5, sz * 0.58, sz * 0.7);
      idx++;
    }
    for (let i = idx; i < this.bonePool.length; i++) this.bonePool[i].visible = false;
  }

  private syncProjectilesAndFx(g: Game, px: number, py: number, t: number) {
    let bIdx = 0;
    const putBullet = (x: number, y: number, vx: number, vy: number, color: number, len: number, r: number) => {
      let m = this.bulletPool[bIdx];
      if (!m) {
        m = new THREE.Mesh(this.sharedGeo.box, new THREE.MeshBasicMaterial({ color: 0xffe48f }));
        this.scene.add(m);
        this.bulletPool.push(m);
      }
      m.visible = true;
      m.position.set(x, 33, y);
      m.rotation.y = -Math.atan2(vy, vx);
      m.scale.set(len, r, r);
      (m.material as THREE.MeshBasicMaterial).color.setHex(color);
      bIdx++;
    };

    for (const b of g.bullets) {
      if (Math.abs(b.x - px) > 1300 || Math.abs(b.y - py) > 1300) continue;
      const col = b.weapon === 7 ? 0x4de8ff : b.weapon === 8 ? 0xff7b24 : 0xffe58a;
      putBullet(b.x, b.y, b.vx, b.vy, col, b.weapon === 7 ? 46 : b.weapon === 8 ? 14 : 24, b.weapon === 8 ? 8 : 2.8);
    }
    for (const b of g.enemyBullets) {
      if (Math.abs(b.x - px) > 1300 || Math.abs(b.y - py) > 1300) continue;
      const col = b.kind === 'plasma' ? 0xe879f9 : b.kind === 'fireball' ? 0xff6b22 : b.kind === 'hex' ? 0x38f2ff : b.kind === 'hellbolt' ? 0xff2e4c : 0xffb347;
      putBullet(b.x, b.y, b.vx, b.vy, col, b.kind === 'fireball' ? 14 : 18, b.kind === 'fireball' ? 7 : 3);
    }
    for (let i = bIdx; i < this.bulletPool.length; i++) this.bulletPool[i].visible = false;

    let bmIdx = 0;
    for (const bm of g.thrownBombs) {
      let m = this.bombPool[bmIdx];
      if (!m) {
        m = new THREE.Mesh(this.sharedGeo.sphere, new THREE.MeshStandardMaterial({ color: 0xff6438, emissive: 0x330800, roughness: 0.4 }));
        this.scene.add(m);
        this.bombPool.push(m);
      }
      m.visible = true;
      m.position.set(bm.x, Math.max(4, bm.z * 0.9 + 4), bm.y);
      m.scale.setScalar(bm.kind === 'c4' ? 8 : 5);
      (m.material as THREE.MeshStandardMaterial).color.setHex(BOMB_HEX[bm.kind]);
      bmIdx++;
    }
    for (let i = bmIdx; i < this.bombPool.length; i++) this.bombPool[i].visible = false;

    let zIdx = 0;
    for (const z of g.zones) {
      if (Math.abs(z.x - px) > 1400 || Math.abs(z.y - py) > 1400) continue;
      let m = this.zonePool[zIdx];
      if (!m) {
        m = new THREE.Mesh(this.sharedGeo.cyl, new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45, depthWrite: false }));
        this.scene.add(m);
        this.zonePool.push(m);
      }
      const lifeRatio = clamp(z.life / Math.max(0.1, z.maxLife), 0, 1);
      m.visible = true;
      m.position.set(z.x, z.kind === 'smoke' ? 42 : 4, z.y);
      m.scale.set(z.r * 0.95, z.kind === 'smoke' ? 84 : 8, z.r * 0.95);
      const mat = m.material as THREE.MeshBasicMaterial;
      if (z.kind === 'smoke') {
        mat.color.setHex(0x8c98a8);
        mat.opacity = Math.min(0.62, lifeRatio * 0.9);
      } else {
        mat.color.setHex(Math.sin(t * 18 + z.x) > 0 ? 0xff7b24 : 0xff4019);
        mat.opacity = Math.min(0.68, lifeRatio * 0.9);
      }
      zIdx++;
    }
    for (let i = zIdx; i < this.zonePool.length; i++) this.zonePool[i].visible = false;

    let eIdx = 0;
    for (const ex of g.explosions) {
      let m = this.expPool[eIdx];
      if (!m) {
        m = new THREE.Mesh(this.sharedGeo.sphere, new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9, depthWrite: false }));
        this.scene.add(m);
        this.expPool.push(m);
      }
      const k = clamp(ex.t / Math.max(0.05, ex.dur), 0, 1);
      m.visible = true;
      m.position.set(ex.x, 22 + k * 24, ex.y);
      const rad = ex.scale * (18 + Math.sin(k * Math.PI) * 52);
      m.scale.setScalar(Math.max(4, rad));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(k < 0.35 ? 0xfff3a8 : k < 0.68 ? 0xff7a1a : 0x453b38);
      mat.opacity = (1 - k) * 0.88;
      eIdx++;
    }
    for (let i = eIdx; i < this.expPool.length; i++) this.expPool[i].visible = false;

    let pIdx = 0;
    for (const pk of g.pickups) {
      if (Math.abs(pk.x - px) > 1000 || Math.abs(pk.y - py) > 1000) continue;
      let grp = this.pickupPool[pIdx];
      if (!grp) {
        grp = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 14), new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x064e3b, roughness: 0.35 }));
        grp.add(box);
        this.scene.add(grp);
        this.pickupPool.push(grp);
      }
      grp.visible = true;
      grp.position.set(pk.x, 10 + Math.sin(t * 4 + pk.t) * 3.5, pk.y);
      grp.rotation.y = t * 1.6 + pk.t;
      const mat = (grp.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (pk.kind === 'med') {
        mat.color.setHex(0xef4444);
        mat.emissive.setHex(0x7f1d1d);
      } else if (pk.kind === 'bandage') {
        mat.color.setHex(0xf1f5f9);
        mat.emissive.setHex(0x334155);
      } else {
        mat.color.setHex(0xfbbf24);
        mat.emissive.setHex(0x78350f);
      }
      pIdx++;
    }
    for (let i = pIdx; i < this.pickupPool.length; i++) this.pickupPool[i].visible = false;
  }

  private updateLighting(g: Game, px: number, py: number) {
    const day = computeDayInfo(g.dayHour);
    const night = clamp(day.darkMul * g.settings.darkness, 0, 0.92);

    const skyCol = new THREE.Color(0x7aa6d6);
    if (day.phase === 'morning') skyCol.setHex(0xd69f6b).lerp(new THREE.Color(0x8bb6df), 1 - day.darkMul * 3);
    else if (day.phase === 'dusk') skyCol.setHex(0x8e4b3a).lerp(new THREE.Color(0x161b2e), day.darkMul);
    else if (day.phase === 'night') skyCol.setHex(0x0c1324);

    this.scene.background = skyCol;
    this.fog.color.copy(skyCol);
    this.fog.density = lerp(0.00036, 0.00084, night);

    this.hemi.intensity = lerp(0.95, 0.28, night);
    this.sun.intensity = lerp(2.05, 0.36, night);
    this.sun.color.setHex(day.phase === 'dusk' || day.phase === 'morning' ? 0xffb97a : day.phase === 'night' ? 0x9cb9ff : 0xfff5e0);

    this.sun.position.set(px - 280, 520, py - 240);
    this.sun.target.position.set(px, 0, py);

    const p = g.player;
    this.flashlight.intensity = g.flashlight ? (night > 0.2 ? 5.6 : 1.7) : 0;
    this.flashlight.position.set(p.x + Math.cos(p.ang) * 14, 44, p.y + Math.sin(p.ang) * 14);
    this.flashTarget.position.set(p.x + Math.cos(p.ang) * 300, 12, p.y + Math.sin(p.ang) * 300);
  }

  private updateCamera(g: Game, dt: number) {
    const p = g.player;
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    const pyOff = p.z * 0.85;
    if (this.camStyle === 'tps') {
      const dist = p.rolling ? 160 : 185;
      const height = 92 + pyOff + clamp(-this.pitch * 130, -35, 95);
      const sideOffset = 20;
      const fx = Math.cos(p.ang);
      const fz = Math.sin(p.ang);
      const rx = -fz;
      const rz = fx;
      desiredPos.set(p.x - fx * dist + rx * sideOffset, height, p.y - fz * dist + rz * sideOffset);
      desiredLook.set(p.x + fx * 190, 42 + pyOff + this.pitch * 90, p.y + fz * 190);
    } else {
      const aimOff = 95;
      desiredPos.set(p.x + Math.cos(p.aim) * aimOff * 0.25, 420 + pyOff, p.y + 340 + Math.sin(p.aim) * aimOff * 0.25);
      desiredLook.set(p.x + Math.cos(p.aim) * aimOff * 0.45, 18 + pyOff, p.y + Math.sin(p.aim) * aimOff * 0.45);
    }

    const sk = g.cam.shake * g.settings.shake * 0.85;
    if (sk > 0.2) {
      desiredPos.x += (Math.random() - 0.5) * sk;
      desiredPos.y += (Math.random() - 0.5) * sk * 0.65;
      desiredPos.z += (Math.random() - 0.5) * sk;
    }

    if (!this.camInit) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camInit = true;
    } else {
      const k = 1 - Math.exp(-dt * (this.camStyle === 'tps' ? 14 : 9));
      this.camPos.lerp(desiredPos, k);
      this.camLook.lerp(desiredLook, k);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  screenToWorldXZ(ndcX: number, ndcY: number): { x: number; y: number } | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -26);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: clamp(hit.x, 0, 131072), y: clamp(hit.z, 0, 16384) };
  }

  render(g: Game, dt: number) {
    if (!g.world || !g.player) return;
    if (this.worldRef !== g.world) {
      this.reset();
      this.worldRef = g.world;
      this.ensurePortals(g.world);
    }
    this.frameNo++;

    const px = g.player.x;
    const py = g.player.y;
    const t = g.time;

    this.syncTerrain(g.world, px, py);
    this.syncBloodOverlay(g, px, py, dt);
    this.syncObstacles(g.world, px, py, t);
    this.syncPlayer(g, t, dt);
    this.syncEnemiesAndCorpses(g, px, py, t, dt);
    this.syncSevered(g.parts, px, py);
    this.syncBoneShards(g.boneShards, px, py);
    this.syncProjectilesAndFx(g, px, py, t);
    this.updateGoreParticles(dt);

    for (const pt of this.portals) {
      if (Math.abs(pt.x - px) > 1500 || Math.abs(pt.y - py) > 1500) {
        pt.group.visible = false;
        continue;
      }
      pt.group.visible = true;
      pt.ringOuter.rotation.z = t * 1.4;
      pt.ringInner.rotation.z = -t * 2.3;
      pt.group.lookAt(this.camera.position);
    }

    this.updateLighting(g, px, py);
    this.updateCamera(g, dt);
    this.renderer.render(this.scene, this.camera);
  }
}
