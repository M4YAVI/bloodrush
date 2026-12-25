import * as THREE from 'three';
import { clamp, random, vec, Y } from './contact';
import type { BloodTone, Burst } from './Soldier';

// Deep, physically grounded arterial/venous crimson tones (never washes out to pink under sun/ACES)
const colors: Record<Burst, number[]> = {
  blood: [0x540307, 0x380104, 0x6b060b],
  bloodMist: [0x470206, 0x5c050a, 0x2c0103],
  bloodGreen: [0x1c9933, 0x0e5c1d, 0x3cc754],
  bloodZombie: [0x304a16, 0x1e300d, 0x456322],
  bloodDemon: [0x8f1207, 0xc9350c, 0x420502],
  dust: [0xc4ad7d, 0xb8a377, 0xd4c294],
  step: [0xcbb86e, 0xd4ca82, 0xc9b579],
  spark: [0xffd045, 0xffa624, 0xfffce0],
  splinter: [0x8c4a2b, 0x633620, 0x3d332d],
  smoke: [0x4a423e, 0x36312f, 0x6e655f],
  trail: [0xffdf62, 0xffefca, 0xffb23d],
  fire: [0xfff099, 0xff8218, 0xff3b08],
  hex: [0xb833ff, 0xe86bff, 0x6e18c9],
  plasma: [0x4cff3d, 0xa4ff78, 0x1fc435],
};

const props: Record<Burst, [number, number, number, number, number]> = {
  // count, initial speed, scale, lifetime, gravity
  blood: [26, 4.15, .019, 1.85, 10.2],
  bloodMist: [10, 1.35, .18, .44, .7],
  bloodGreen: [22, 3.6, .02, 1.75, 10.2],
  bloodZombie: [22, 3.1, .022, 1.75, 10.2],
  bloodDemon: [26, 3.9, .021, 1.6, 8.6],
  dust: [12, 1.15, .09, .58, 1.4],
  step: [4, .531, .036, .315, 1.9],
  spark: [22, 4.6, .022, .38, 7.8],
  splinter: [13, 3.4, .042, .72, 11.2],
  smoke: [14, 1.35, .14, 1.15, -1.4],
  trail: [4, .267, .022, .12, 0],
  fire: [18, 2.8, .18, .56, -2.6],
  hex: [22, 3.2, .085, .56, -1.2],
  plasma: [16, 3.8, .046, .36, 1.2],
};

interface Particle {
  x: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  duration: number;
  width: number;
  kind: Burst;
  color: THREE.Color;
}

interface SpritePuff {
  x: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  duration: number;
  size: number;
  grow: number;
  rot: number;
  spin: number;
  drag: number;
  buoy: number;
  color: THREE.Color;
  kind: 'fire' | 'smoke' | 'mist' | 'hex' | 'plasma';
}

interface Pool {
  x: number;
  z: number;
  size: number;
  age: number;
  id: number;
  freshHex: number;
  driedHex: number;
  angle: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

interface SlashRibbon {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

interface FlashLight {
  light: THREE.PointLight;
  age: number;
  duration: number;
  peak: number;
}

interface FlashSprite {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  scale0: number;
  scale1: number;
}

export interface BurnZone {
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  spawnTimer: number;
  smokeTimer: number;
  lightTimer: number;
  team: 'blue' | 'red' | 'neutral';
  dps: number;
}

// Turbulent multi-lobe volumetric flame texture (zero harsh edges or blocky shapes)
function createFlameTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  // Layer 7 offset soft radial puffs to form a billowing organic fireball/flame kernel
  const puffs = [
    [64, 64, 46, 0.92],
    [52, 54, 34, 0.65],
    [78, 58, 32, 0.6],
    [60, 76, 34, 0.58],
    [70, 44, 28, 0.55],
    [48, 72, 26, 0.45],
    [64, 60, 26, 0.98],
  ];
  for (const [cx, cy, r, a] of puffs) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.38, `rgba(255,235,205,${a * 0.72})`);
    g.addColorStop(0.72, `rgba(255,160,90,${a * 0.25})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Fluffy billowing volumetric smoke cloud texture
function createSmokeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const lobes = [
    [64, 64, 52, 0.44],
    [46, 56, 34, 0.34],
    [82, 58, 32, 0.32],
    [56, 76, 34, 0.3],
    [72, 46, 30, 0.28],
    [64, 60, 28, 0.35],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0, `rgba(235,230,225,${a})`);
    g.addColorStop(0.45, `rgba(180,174,170,${a * 0.72})`);
    g.addColorStop(0.78, `rgba(110,104,100,${a * 0.25})`);
    g.addColorStop(1, 'rgba(60,55,52,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Charred radial blast crater / soot scorch ground decal
function createScorchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  const cx = 128, cy = 128;

  const soot = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
  soot.addColorStop(0, 'rgba(14,10,8,0.92)');
  soot.addColorStop(0.42, 'rgba(26,18,14,0.78)');
  soot.addColorStop(0.72, 'rgba(42,32,26,0.4)');
  soot.addColorStop(1, 'rgba(30,24,20,0)');
  ctx.fillStyle = soot;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const rad = 96 + Math.sin(a * 5 + 0.4) * 14 + Math.cos(a * 8 - 0.7) * 9;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Radial soot blast rays
  ctx.strokeStyle = 'rgba(18,12,10,0.45)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.14 : -0.1);
    const len = 84 + (i % 3) * 18;
    ctx.lineWidth = 4 + (i % 3) * 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Star-shaped intense muzzle flash sprite
function createFlashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const cx = 64, cy = 64;

  // Bright central core
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 48);
  core.addColorStop(0, 'rgba(255,255,245,1)');
  core.addColorStop(0.28, 'rgba(255,220,110,0.9)');
  core.addColorStop(0.65, 'rgba(255,120,25,0.35)');
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fill();

  // Sharp incandescent flash spikes
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.15;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 62, 0);
    g.addColorStop(0, 'rgba(255,255,225,0.95)');
    g.addColorStop(0.45, 'rgba(255,190,65,0.55)');
    g.addColorStop(1, 'rgba(255,80,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(62, 0);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Layer 1: Realistic organic coagulating blood pool (thick dark core + translucent wet edge)
function createPoolTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  const cx = 256, cy = 256;

  const rim = ctx.createRadialGradient(cx, cy, 40, cx, cy, 224);
  rim.addColorStop(0, 'rgba(215, 215, 215, 0.96)');
  rim.addColorStop(0.55, 'rgba(205, 205, 205, 0.92)');
  rim.addColorStop(0.82, 'rgba(185, 185, 185, 0.58)');
  rim.addColorStop(0.95, 'rgba(160, 160, 160, 0.16)');
  rim.addColorStop(1, 'rgba(140, 140, 140, 0)');

  ctx.fillStyle = rim;
  ctx.beginPath();
  const lobes = 48;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const r = 172
      + Math.sin(a * 2 + 0.7) * 26
      + Math.cos(a * 3 - 0.5) * 20
      + Math.sin(a * 5 + 1.2) * 14
      + Math.cos(a * 7 - 0.8) * 7;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const core = ctx.createRadialGradient(cx - 10, cy - 8, 8, cx, cy, 138);
  core.addColorStop(0, 'rgba(115, 115, 115, 0.95)');
  core.addColorStop(0.65, 'rgba(155, 155, 155, 0.55)');
  core.addColorStop(1, 'rgba(180, 180, 180, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 138, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Layer 2: Directional high-velocity impact splatter fan
function createStreakTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const ox = 256, oy = 408;
  const rays = [
    { ang: 0, len: 310, w: 22 },
    { ang: -0.14, len: 270, w: 16 },
    { ang: 0.13, len: 285, w: 17 },
    { ang: -0.28, len: 220, w: 12 },
    { ang: 0.26, len: 235, w: 13 },
    { ang: -0.44, len: 155, w: 9 },
    { ang: 0.42, len: 168, w: 9 },
    { ang: -0.06, len: 345, w: 10 },
    { ang: 0.07, len: 335, w: 11 },
  ];

  const baseGrad = ctx.createRadialGradient(ox, oy, 6, ox, oy, 54);
  baseGrad.addColorStop(0, 'rgba(155,155,155,0.95)');
  baseGrad.addColorStop(0.7, 'rgba(185,185,185,0.72)');
  baseGrad.addColorStop(1, 'rgba(185,185,185,0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.ellipse(ox, oy, 46, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const r of rays) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(r.ang);
    const g = ctx.createLinearGradient(0, 0, 0, -r.len);
    g.addColorStop(0, 'rgba(165,165,165,0.92)');
    g.addColorStop(0.55, 'rgba(195,195,195,0.78)');
    g.addColorStop(0.88, 'rgba(205,205,205,0.45)');
    g.addColorStop(1, 'rgba(205,205,205,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-r.w * 0.5, 0);
    ctx.quadraticCurveTo(-r.w * 0.25, -r.len * 0.55, -r.w * 0.12, -r.len);
    ctx.arc(0, -r.len, r.w * 0.14, Math.PI, 0, false);
    ctx.quadraticCurveTo(r.w * 0.25, -r.len * 0.55, r.w * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(0, -r.len - 18, r.w * 0.24, r.w * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,190,190,0.76)';
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDropTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 52);
  g.addColorStop(0, 'rgba(150,150,150,0.94)');
  g.addColorStop(0.6, 'rgba(185,185,185,0.78)');
  g.addColorStop(0.88, 'rgba(195,195,195,0.28)');
  g.addColorStop(1, 'rgba(195,195,195,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const rad = 42 + Math.sin(a * 3 + 0.5) * 7 + Math.cos(a * 5) * 4;
    const x = 64 + Math.cos(a) * rad;
    const y = 64 + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.45, 'rgba(245,245,245,0.34)');
  g.addColorStop(0.78, 'rgba(220,220,220,0.1)');
  g.addColorStop(1, 'rgba(200,200,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const dummy = new THREE.Object3D();
const vec3 = vec();
const qRot = new THREE.Quaternion();
const limit = 3800;
const fireLimit = 1100;
const smokeLimit = 900;
const mistLimit = 420;
const maxPools = 240;
const maxStreaks = 320;
const maxTinyDrops = 900;
const maxScorches = 110;
const tmpColor = new THREE.Color();
const tmpDried = new THREE.Color();

// Blackbody fire ramp colors (incandescent white-yellow -> hot gold -> orange -> deep red -> off)
const cWhiteHot = new THREE.Color(0xfffbe0);
const cGold = new THREE.Color(0xffbe2e);
const cOrange = new THREE.Color(0xff5a0c);
const cRedHot = new THREE.Color(0x9e1804);
const cBlack = new THREE.Color(0x050100);

// Arcane / plasma ramps
const cHexHot = new THREE.Color(0xffbeff);
const cHexMid = new THREE.Color(0xb82bff);
const cHexDark = new THREE.Color(0x280652);

const cPlasmaHot = new THREE.Color(0xe6ffd1);
const cPlasmaMid = new THREE.Color(0x4dff38);
const cPlasmaDark = new THREE.Color(0x0c4212);

// Smoke temperature colors (ash illuminated by fire -> dark charcoal soot)
const cAshWarm = new THREE.Color(0x6e5346);
const cSoot = new THREE.Color(0x282321);

function poolPalette(tone: BloodTone, id: number): [number, number] {
  if (tone === 'green') return [0x147a27, 0x093b12];
  if (tone === 'zombie') return [0x2b4214, 0x152109];
  if (tone === 'demon') return [0x7d1007, 0x2b0402];
  return [id % 2 ? 0x590307 : 0x470205, 0x1b0102];
}

export class Effects {
  intensity = 1;
  private scene: THREE.Scene;
  private flashTex = createFlashTexture();
  private sparks = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    limit,
  );
  // Real additive-blended volumetric billboarded flames (zero blocky icosahedrons!)
  private fireMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: createFlameTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    fireLimit,
  );
  // Real volumetric rolling smoke clouds (gunsmoke, explosion columns, burning fires)
  private smokeMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: createSmokeTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    smokeLimit,
  );
  // Soft volumetric blood mist puffs
  private mistMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: createMistTexture(),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    mistLimit,
  );
  // Charred blast crater decals stamped permanently beneath explosions
  private scorchMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createScorchTexture(),
      transparent: true,
      roughness: 0.94,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    maxScorches,
  );
  // Layer 1: Expanding coagulating dark-crimson pools
  private poolMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.15, 2.15).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createPoolTexture(),
      transparent: true,
      roughness: 0.28,
      metalness: 0.04,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    maxPools,
  );
  // Layer 2: Directional impact spray streaks
  private streakMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.75, 2.25).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createStreakTexture(),
      transparent: true,
      roughness: 0.34,
      metalness: 0.03,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    maxStreaks,
  );
  // Layer 3: Fine ground splatter drops from landed 3D arcs
  private tinyMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createDropTexture(),
      transparent: true,
      roughness: 0.36,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    maxTinyDrops,
  );

  private particles: Particle[] = [];
  private fires: SpritePuff[] = [];
  private smokes: SpritePuff[] = [];
  private mists: SpritePuff[] = [];
  private pools: Pool[] = [];
  private rings: ShockRing[] = [];
  private slashes: SlashRibbon[] = [];
  private flashes: FlashSprite[] = [];
  private lightPool: FlashLight[] = [];
  readonly burnZones: BurnZone[] = [];

  private ringGeo = new THREE.RingGeometry(0.72, 1.0, 32);
  private slashGeo = new THREE.PlaneGeometry(1, 1);
  private flashGeo = new THREE.PlaneGeometry(1, 1);
  private nextPoolId = 0;
  private nextStreakId = 0;
  private nextTinyId = 0;
  private nextScorchId = 0;
  private n = 0;
  private fireN = 0;
  private smokeN = 0;
  private mistN = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (const mesh of [this.scorchMesh, this.poolMesh, this.streakMesh, this.tinyMesh]) {
      mesh.receiveShadow = true;
    }
    this.fireMesh.renderOrder = 6;
    this.smokeMesh.renderOrder = 5;
    for (const mesh of [this.sparks, this.fireMesh, this.smokeMesh, this.mistMesh, this.scorchMesh, this.poolMesh, this.streakMesh, this.tinyMesh]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      scene.add(mesh);
    }
    // Pool of 6 reusable dynamic point lights for REAL orange light on armor/walls during explosions & gunfire!
    for (let i = 0; i < 6; i++) {
      const light = new THREE.PointLight(0xff8a24, 0, 18, 1.6);
      light.visible = false;
      scene.add(light);
      this.lightPool.push({ light, age: 1, duration: 1, peak: 0 });
    }
  }

  private flashLight(point: THREE.Vector3, colorHex: number, intensity: number, distance: number, duration: number) {
    // Pick an idle light or the oldest active one
    let pick = this.lightPool.find(l => !l.light.visible);
    if (!pick) {
      pick = this.lightPool.reduce((best, cur) => (cur.age / cur.duration > best.age / best.duration ? cur : best));
    }
    pick.light.color.setHex(colorHex);
    pick.light.position.copy(point);
    pick.light.position.y = Math.max(0.35, pick.light.position.y);
    pick.light.distance = distance;
    pick.light.intensity = intensity;
    pick.light.visible = true;
    pick.age = 0;
    pick.duration = duration;
    pick.peak = intensity;
  }

  private spawnFlashSprite(point: THREE.Vector3, colorHex: number, scale0: number, scale1: number, duration: number) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      map: this.flashTex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.flashGeo, mat);
    mesh.position.copy(point);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(scale0);
    mesh.renderOrder = 8;
    this.scene.add(mesh);
    this.flashes.push({ mesh, mat, age: 0, duration, scale0, scale1 });
  }

  private stampScorch(point: THREE.Vector3, radius: number) {
    const id = this.nextScorchId++ % maxScorches;
    this.scorchMesh.count = Math.min(maxScorches, this.nextScorchId);
    const s = clamp(radius * 0.72, 0.55, 2.4);
    dummy.position.set(point.x, 0.011 + 0.00001 * id, point.z);
    dummy.scale.set(s * random(0.92, 1.12), 1, s * random(0.92, 1.12));
    dummy.rotation.set(0, random(0, Math.PI * 2), 0);
    dummy.updateMatrix();
    this.scorchMesh.setMatrixAt(id, dummy.matrix);
    this.scorchMesh.instanceMatrix.needsUpdate = true;
  }

  private pushFire(
    pt: THREE.Vector3,
    vx: number, vy: number, vz: number,
    size: number, grow: number, duration: number,
    kind: 'fire' | 'hex' | 'plasma' = 'fire',
    buoy = 2.8, drag = 2.4,
  ) {
    if (this.fireN >= fireLimit) return;
    const f = this.fires[this.fireN] ??= {
      x: vec(), v: vec(), life: 0, duration: 1, size: 1, grow: 1, rot: 0, spin: 0, drag: 2, buoy: 2, color: new THREE.Color(), kind: 'fire',
    };
    this.fireN++;
    f.x.copy(pt);
    f.v.set(vx, vy, vz);
    f.life = f.duration = duration;
    f.size = size;
    f.grow = grow;
    f.rot = Math.random() * Math.PI * 2;
    f.spin = random(-3.2, 3.2);
    f.drag = drag;
    f.buoy = buoy;
    f.kind = kind;
    f.color.setHex(kind === 'hex' ? 0xffbeff : kind === 'plasma' ? 0xdcffc4 : 0xfffbe0);
  }

  private pushSmoke(
    pt: THREE.Vector3,
    vx: number, vy: number, vz: number,
    size: number, grow: number, duration: number,
    hex = 0x3b3430, buoy = 1.6, drag = 2.2,
  ) {
    if (this.smokeN >= smokeLimit) return;
    const s = this.smokes[this.smokeN] ??= {
      x: vec(), v: vec(), life: 0, duration: 1, size: 1, grow: 1, rot: 0, spin: 0, drag: 2, buoy: 1.5, color: new THREE.Color(), kind: 'smoke',
    };
    this.smokeN++;
    s.x.copy(pt);
    s.v.set(vx, vy, vz);
    s.life = s.duration = duration;
    s.size = size;
    s.grow = grow;
    s.rot = Math.random() * Math.PI * 2;
    s.spin = random(-1.1, 1.1);
    s.drag = drag;
    s.buoy = buoy;
    s.kind = 'smoke';
    s.color.setHex(hex);
  }

  muzzleFlash(origin: THREE.Vector3, dir: THREE.Vector3, caliber: 'pistol' | 'rifle' | 'smg' | 'musket' | 'cannon' = 'rifle') {
    const isCannon = caliber === 'cannon';
    const isMusket = caliber === 'musket';
    const isPistol = caliber === 'pistol' || caliber === 'smg';
    const scale = isCannon ? 1.85 : isMusket ? 0.92 : isPistol ? 0.44 : 0.62;
    const p = vec3.copy(origin).addScaledVector(dir, isCannon ? 0.25 : 0.08);

    // 1. Crisp directional muzzle flash star + dynamic warm light flash
    this.spawnFlashSprite(p, 0xffe494, scale * 0.75, scale * 1.45, isCannon ? 0.14 : 0.075);
    this.flashLight(p, 0xffaa38, isCannon ? 28 : isMusket ? 14 : 8, isCannon ? 16 : 9, isCannon ? 0.22 : 0.09);

    // 2. Short directional jet of incandescent flame puffs
    const flameCount = isCannon ? 9 : isMusket ? 5 : 2;
    for (let i = 0; i < flameCount; i++) {
      const spd = random(2.5, isCannon ? 11 : 6.5);
      const sp = isCannon ? 0.36 : 0.14;
      this.pushFire(
        p,
        dir.x * spd + random(-sp, sp) * spd * 0.45,
        dir.y * spd + random(-sp, sp) * spd * 0.35 + 0.4,
        dir.z * spd + random(-sp, sp) * spd * 0.45,
        random(0.16, 0.34) * scale * 1.4,
        1.8,
        random(0.11, isCannon ? 0.32 : 0.16),
        'fire',
        1.8,
        7.5,
      );
    }

    // 3. Billowing gunsmoke plume (thick white-grey cloud for black-powder musket & cannon!)
    const smokeCount = isCannon ? 14 : isMusket ? 9 : 3;
    for (let i = 0; i < smokeCount; i++) {
      const spd = random(1.2, isCannon ? 7.5 : isMusket ? 4.4 : 2.2);
      this.pushSmoke(
        p,
        dir.x * spd + random(-0.9, 0.9),
        dir.y * spd + random(0.15, 1.3),
        dir.z * spd + random(-0.9, 0.9),
        random(0.22, 0.48) * scale * 1.35,
        isCannon ? 3.2 : 2.6,
        random(0.65, isCannon ? 2.1 : isMusket ? 1.5 : 0.72),
        isMusket || isCannon ? 0xaba49c : 0x807975,
        isCannon ? 1.6 : 1.15,
        2.8,
      );
    }

    // 4. Incandescent burning gunpowder sparks flying out the barrel
    this.emit('spark', p, dir, isCannon ? 1.65 : isMusket ? 0.95 : 0.42);
  }

  // Full multi-stage cinematic explosion with dynamic light, crater decal, rolling fireball, smoke column, debris & persistent ground fire!
  explode(
    point: THREE.Vector3,
    radius: number,
    kind: 'fire' | 'hex' | 'plasma' | 'dragon' = 'fire',
    team: 'blue' | 'red' | 'neutral' = 'neutral',
  ) {
    const r = clamp(radius, 1.2, 5.0);
    const base = point.clone();
    const isHex = kind === 'hex';
    const isPlasma = kind === 'plasma';
    const isDragon = kind === 'dragon';
    const fireKind = isHex ? 'hex' : isPlasma ? 'plasma' : 'fire';

    // 1. Instant blind-bright core flash & REAL dynamic PointLight illumination on nearby armor/terrain!
    const lightHex = isHex ? 0xc24aff : isPlasma ? 0x5cff4a : 0xff8a24;
    this.flashLight(base.clone().add(vec(0, 0.65, 0)), lightHex, 24 + r * 8, 12 + r * 4, 0.55 + r * 0.08);
    this.spawnFlashSprite(base.clone().add(vec(0, 0.35, 0)), isHex ? 0xf2b5ff : isPlasma ? 0xd9ffbe : 0xfff5c4, r * 0.85, r * 2.1, 0.22);

    // 2. Permanent charred scorch crater decal on ground
    if (base.y < 1.2) this.stampScorch(base, r);

    // 3. Expanding dual supersonic shockwave rings
    this.ring(vec(base.x, 0.08, base.z), isHex ? 0xd46bff : isPlasma ? 0x6dff52 : 0xffb336, r * 1.15, 0.34);
    this.ring(vec(base.x, 0.05, base.z), isHex ? 0x5c2478 : isPlasma ? 0x267526 : 0xc4b08e, r * 1.55, 0.48);

    // 4. Rolling volumetric fireball erupting upward & outward (white-yellow -> orange -> crimson)
    const fireCount = Math.round(clamp(16 + r * 9, 18, 52));
    for (let i = 0; i < fireCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = random(0.8, r * 2.25);
      const lift = random(1.8, 3.6 + r * 1.45);
      this.pushFire(
        vec(base.x + Math.cos(a) * random(0, r * 0.22), Math.max(0.18, base.y + random(0, 0.35)), base.z + Math.sin(a) * random(0, r * 0.22)),
        Math.cos(a) * spd,
        lift,
        Math.sin(a) * spd,
        random(0.45, 0.95) * (0.65 + r * 0.22),
        random(2.1, 3.4),
        random(0.42, 0.92 + r * 0.1),
        fireKind,
        isDragon ? 3.8 : 3.2,
        2.5,
      );
    }

    // 5. Dense billowing dark smoke mushroom plume rising above the flames
    const smokeCount = Math.round(clamp(14 + r * 7, 16, 40));
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = random(0.6, r * 1.9);
      this.pushSmoke(
        vec(base.x + Math.cos(a) * random(0, r * 0.28), Math.max(0.25, base.y + random(0.1, 0.7)), base.z + Math.sin(a) * random(0, r * 0.28)),
        Math.cos(a) * spd,
        random(1.9, 3.8 + r * 0.95),
        Math.sin(a) * spd,
        random(0.55, 1.15) * (0.7 + r * 0.22),
        random(2.4, 3.9),
        random(1.25, 2.85),
        isHex ? 0x2c1b3b : isPlasma ? 0x223026 : (i % 3 === 0 ? 0x52423a : 0x24201f),
        2.1,
        1.7,
      );
    }

    // 6. Blazing high-velocity sparks, flying embers & dark dirt/shrapnel chunks
    this.emit(isHex ? 'hex' : isPlasma ? 'plasma' : 'spark', base.clone().add(vec(0, 0.28, 0)), Y, clamp(r * 0.85, 1.1, 2.8));
    this.emit('splinter', base.clone().add(vec(0, 0.18, 0)), Y, clamp(r * 0.65, 0.8, 2.1));
    this.emit('dust', base.clone().add(vec(0, 0.12, 0)), Y, clamp(r * 0.6, 0.8, 1.8));

    // 7. Spawn persistent burning ground fire patch for fiery explosions!
    if (!isHex && !isPlasma && base.y < 1.8) {
      this.burnZones.push({
        x: base.x,
        z: base.z,
        radius: clamp(r * 0.52, 0.85, 2.2),
        life: isDragon ? 5.8 : 3.6 + r * 0.35,
        maxLife: isDragon ? 5.8 : 3.6 + r * 0.35,
        spawnTimer: 0,
        smokeTimer: 0,
        lightTimer: 0.08,
        team,
        dps: isDragon ? 14 : 9,
      });
      if (this.burnZones.length > 18) this.burnZones.shift();
    }
  }

  ring(point: THREE.Vector3, colorHex = 0xffdf52, maxScale = 1.65, duration = 0.28) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(point);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(0.18);
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, age: 0, duration, maxScale });
  }

  slash(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0xfff0b8, width = 0.14) {
    const len = from.distanceTo(to);
    if (len < 0.05) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.lerpVectors(from, to, 0.5);
    const dir = vec3.subVectors(to, from).normalize();
    mesh.quaternion.setFromUnitVectors(Y, dir);
    mesh.scale.set(width, len * 1.15, 1);
    this.scene.add(mesh);
    this.slashes.push({ mesh, mat, age: 0, duration: 0.13 });
  }

  emit(kind: Burst, pt: THREE.Vector3, dir = Y, mult = 1) {
    const isBlood = kind === 'blood' || kind === 'bloodMist' || kind === 'bloodGreen' || kind === 'bloodZombie' || kind === 'bloodDemon';
    if (isBlood && !this.intensity) return;

    // Real volumetric billowing fire puffs!
    if (kind === 'fire' || kind === 'hex' || kind === 'plasma') {
      const count = Math.round(clamp((kind === 'fire' ? 6 : 5) * mult, 1, 22));
      for (let i = 0; i < count; i++) {
        const spread = kind === 'fire' ? 0.9 : 0.7;
        const fwd = dir === Y ? 0 : 1.5;
        this.pushFire(
          vec(pt.x + random(-0.08, 0.08), pt.y + random(-0.06, 0.08), pt.z + random(-0.08, 0.08)),
          random(-spread, spread) + (dir !== Y ? dir.x * fwd : 0),
          random(0.4, 1.8) + (dir !== Y ? dir.y * fwd : 0),
          random(-spread, spread) + (dir !== Y ? dir.z * fwd : 0),
          random(0.24, 0.52) * clamp(mult, 0.55, 1.8),
          random(1.4, 2.2),
          random(0.26, 0.52),
          kind,
          kind === 'fire' ? 2.8 : 1.2,
          2.8,
        );
      }
      if (kind === 'fire' && mult >= 0.45 && Math.random() < 0.75) {
        this.pushSmoke(
          pt,
          random(-0.5, 0.5),
          random(1.1, 2.2),
          random(-0.5, 0.5),
          random(0.28, 0.58) * clamp(mult, 0.5, 1.6),
          2.4,
          random(0.85, 1.6),
          0x2d2825,
          1.6,
          2.1,
        );
      }
      // Small bright spark accents for plasma/hex
      if (kind !== 'fire') {
        const [pCount, speed, size, life] = props[kind];
        const amt = Math.round(pCount * mult * 0.4);
        for (let i = 0; i < amt && this.n < limit; i++) {
          const b = this.particles[this.n] ??= { x: vec(), v: vec(), life, duration: life, width: size, kind, color: new THREE.Color() };
          this.n++;
          b.kind = kind;
          b.x.copy(pt);
          b.v.set(random(-1, 1), random(-0.2, 1.1), random(-1, 1)).multiplyScalar(speed * random(0.4, 1.3));
          b.width = size * random(0.5, 1.3);
          b.life = b.duration = life * random(0.5, 1.2);
          b.color.setHex(colors[kind][i % 3]);
        }
      }
      return;
    }

    // Real volumetric smoke puffs!
    if (kind === 'smoke') {
      const count = Math.round(clamp(5 * mult, 1, 18));
      for (let i = 0; i < count; i++) {
        this.pushSmoke(
          vec(pt.x + random(-0.1, 0.1), pt.y + random(-0.08, 0.1), pt.z + random(-0.1, 0.1)),
          random(-0.85, 0.85) + (dir !== Y ? dir.x * 1.4 : 0),
          random(0.75, 2.1) + (dir !== Y ? dir.y * 0.8 : 0),
          random(-0.85, 0.85) + (dir !== Y ? dir.z * 1.4 : 0),
          random(0.28, 0.6) * clamp(mult, 0.45, 1.8),
          random(2.1, 3.2),
          random(0.9, 1.9),
          i % 2 ? 0x6b635c : 0x3b3532,
          1.5,
          2.0,
        );
      }
      return;
    }

    if (kind === 'bloodMist') {
      const amount = Math.round(props.bloodMist[0] * mult * this.intensity);
      for (let i = 0; i < amount && this.mistN < mistLimit; i++) {
        const m = this.mists[this.mistN] ??= {
          x: vec(), v: vec(), life: .44, duration: .44, size: .2, grow: 1.5, rot: 0, spin: 0, drag: 4.2, buoy: -.7, color: new THREE.Color(), kind: 'mist',
        };
        this.mistN++;
        m.x.copy(pt);
        m.v.set(random(-1, 1), random(-.15, .85), random(-1, 1)).multiplyScalar(.85);
        if (dir !== Y) m.v.addScaledVector(dir, 1.45);
        m.v.multiplyScalar(random(.4, 1.35));
        m.size = random(.18, .38) * Math.min(1.8, Math.max(.7, mult));
        m.life = m.duration = random(.28, .52);
        m.rot = Math.random() * Math.PI * 2;
        m.spin = random(-1.2, 1.2);
        m.color.setHex(colors.bloodMist[i % 3]);
      }
      return;
    }

    const [count, speed, size, life] = props[kind];
    const amount = Math.round(count * mult * (isBlood ? this.intensity : 1));
    for (let i = 0; i < amount && this.n < limit; i++) {
      const b = this.particles[this.n] ??= { x: vec(), v: vec(), life, duration: life, width: size, kind, color: new THREE.Color() };
      this.n++;
      b.kind = kind;
      b.x.copy(pt);
      const arterial = kind === 'blood' || kind === 'bloodGreen' || kind === 'bloodZombie' || kind === 'bloodDemon';
      const spray = arterial ? .62 : .967;
      b.v.set(random(-1, 1), random(arterial ? -.08 : -.25, 1.12), random(-1, 1)).multiplyScalar(spray);
      if (dir !== Y) b.v.addScaledVector(dir, arterial ? 1.68 : .95);
      b.v.multiplyScalar(random(.35, 1.45) * speed);
      b.width = size * random(.45, 1.48);
      b.life = b.duration = life * random(.58, 1.26);
      b.color.setHex(colors[kind][i % 3]);
    }
    if (kind === 'blood' && mult >= .35) this.emit('bloodMist', pt, dir, mult * .85);
    if (kind === 'bloodDemon' && mult >= .6) this.emit('fire', pt, dir, mult * .35);
  }

  streak(pt: THREE.Vector3, dir: THREE.Vector3, size: number, tone: BloodTone = 'red') {
    if (!this.intensity) return;
    const id = this.nextStreakId++ % maxStreaks;
    this.streakMesh.count = Math.min(maxStreaks, this.nextStreakId);
    const s = size * clamp(this.intensity, .65, 1.55);
    const [freshHex] = poolPalette(tone, id);
    const yaw = Math.atan2(dir.x, dir.z);
    dummy.position.set(pt.x + dir.x * s * .42, .016 + .00001 * id, pt.z + dir.z * s * .42);
    dummy.scale.set(s * .85, 1, s * 1.15);
    dummy.rotation.set(0, yaw + Math.PI, 0);
    dummy.updateMatrix();
    this.streakMesh.setMatrixAt(id, dummy.matrix);
    tmpColor.setHex(freshHex);
    this.streakMesh.setColorAt(id, tmpColor);
    this.streakMesh.instanceMatrix.needsUpdate = true;
    if (this.streakMesh.instanceColor) this.streakMesh.instanceColor.needsUpdate = true;
  }

  spot(pt: THREE.Vector3, size: number, grow = false, tone: BloodTone = 'red') {
    if (!this.intensity) return;
    if (grow) {
      const id = this.nextPoolId++ % maxPools;
      const old = this.pools.findIndex(p => p.id === id);
      if (old >= 0) this.pools.splice(old, 1);
      this.poolMesh.count = Math.min(maxPools, this.nextPoolId);
      const scaled = size * clamp(this.intensity, .65, 1.45);
      const [freshHex, driedHex] = poolPalette(tone, id);
      const angle = random(0, Math.PI * 2);
      this.pools.push({ x: pt.x, z: pt.z, age: 0, size: scaled, id, freshHex, driedHex, angle });
      this.paintPool(pt.x, pt.z, .04, id, freshHex, 0, driedHex, angle);
      return;
    }
    const id = this.nextTinyId++ % maxTinyDrops;
    this.tinyMesh.count = Math.min(maxTinyDrops, this.nextTinyId);
    const r = clamp(size * clamp(this.intensity, .6, 1.35), .04, .24);
    const [freshHex, driedHex] = poolPalette(tone, id);
    dummy.position.set(pt.x, .018 + .000008 * id, pt.z);
    dummy.scale.set(r * random(.85, 1.35), 1, r * random(.8, 1.25));
    dummy.rotation.set(0, random(0, Math.PI * 2), 0);
    dummy.updateMatrix();
    this.tinyMesh.setMatrixAt(id, dummy.matrix);
    tmpColor.setHex(freshHex).lerp(tmpDried.setHex(driedHex), random(.15, .55));
    this.tinyMesh.setColorAt(id, tmpColor);
    this.tinyMesh.instanceMatrix.needsUpdate = true;
    if (this.tinyMesh.instanceColor) this.tinyMesh.instanceColor.needsUpdate = true;
  }

  private paintPool(x: number, z: number, r: number, id: number, colorHex: number, mix: number, driedHex: number, angle: number) {
    dummy.position.set(x, .013 + .000014 * id, z);
    dummy.scale.set(r * 1.15, 1, r * .96);
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    this.poolMesh.setMatrixAt(id, dummy.matrix);
    tmpColor.setHex(colorHex);
    if (mix > 0) tmpColor.lerp(tmpDried.setHex(driedHex), mix);
    this.poolMesh.setColorAt(id, tmpColor);
    this.poolMesh.instanceMatrix.needsUpdate = true;
    if (this.poolMesh.instanceColor) this.poolMesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, camera?: THREE.Camera) {
    // Coagulating blood pools
    for (const p of this.pools) {
      if (p.age > 8.5) continue;
      p.age += dt;
      const spread = p.size * (1 - Math.exp(-p.age * .88));
      const coagulate = clamp(p.age / 8.2, 0, 1);
      this.paintPool(p.x, p.z, spread, p.id, p.freshHex, coagulate, p.driedHex, p.angle);
    }

    // Dynamic PointLight flashes decaying realistically
    for (const fl of this.lightPool) {
      if (!fl.light.visible) continue;
      fl.age += dt;
      const t = fl.age / fl.duration;
      if (t >= 1) {
        fl.light.visible = false;
        fl.light.intensity = 0;
        continue;
      }
      // Subtle realistic flicker on firelight
      const flick = 0.85 + Math.sin(fl.age * 52) * 0.15;
      fl.light.intensity = fl.peak * Math.pow(1 - t, 2.2) * flick;
    }

    // Persistent flickering ground fire patches!
    for (let i = this.burnZones.length - 1; i >= 0; i--) {
      const bz = this.burnZones[i];
      bz.life -= dt;
      if (bz.life <= 0) {
        this.burnZones.splice(i, 1);
        continue;
      }
      const fade = clamp(bz.life / Math.min(1.5, bz.maxLife), 0, 1);
      bz.spawnTimer -= dt;
      if (bz.spawnTimer <= 0) {
        bz.spawnTimer = 0.055;
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * bz.radius;
        this.pushFire(
          vec(bz.x + Math.cos(a) * d, 0.12, bz.z + Math.sin(a) * d),
          random(-0.35, 0.35),
          random(1.3, 2.7) * fade,
          random(-0.35, 0.35),
          random(0.28, 0.56) * fade,
          1.45,
          random(0.32, 0.58),
          'fire',
          2.6,
          2.2,
        );
        // Occasional rising glowing ember spark
        if (Math.random() < 0.35 && this.n < limit) {
          const b = this.particles[this.n] ??= { x: vec(), v: vec(), life: 0.9, duration: 0.9, width: 0.02, kind: 'spark', color: new THREE.Color() };
          this.n++;
          b.kind = 'spark';
          b.x.set(bz.x + Math.cos(a) * d, 0.25, bz.z + Math.sin(a) * d);
          b.v.set(random(-0.8, 0.8), random(2.1, 4.2), random(-0.8, 0.8));
          b.width = random(0.015, 0.028);
          b.life = b.duration = random(0.45, 0.95);
          b.color.setHex(Math.random() < 0.5 ? 0xffae24 : 0xffe970);
        }
      }
      bz.smokeTimer -= dt;
      if (bz.smokeTimer <= 0) {
        bz.smokeTimer = 0.18;
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * bz.radius * 0.7;
        this.pushSmoke(
          vec(bz.x + Math.cos(a) * d, 0.48, bz.z + Math.sin(a) * d),
          random(-0.3, 0.3),
          random(1.4, 2.4),
          random(-0.3, 0.3),
          random(0.45, 0.78) * (0.45 + 0.55 * fade),
          2.3,
          random(1.2, 2.2),
          0x262220,
          1.5,
          1.5,
        );
      }
      bz.lightTimer -= dt;
      if (bz.lightTimer <= 0) {
        bz.lightTimer = 0.24;
        this.flashLight(vec(bz.x, 0.65, bz.z), 0xff7b1c, 12 * fade, 9, 0.26);
      }
    }

    // Muzzle / blast core flash sprites
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.age += dt;
      const t = fl.age / fl.duration;
      if (t >= 1) {
        fl.mesh.removeFromParent();
        fl.mat.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      if (camera) fl.mesh.quaternion.copy(camera.quaternion);
      fl.mesh.rotateZ(fl.age * 3.5);
      const s = fl.scale0 + (fl.scale1 - fl.scale0) * (1 - Math.pow(1 - t, 2));
      fl.mesh.scale.setScalar(s);
      fl.mat.opacity = Math.pow(1 - t, 1.8);
    }

    // Shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        r.mesh.removeFromParent();
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.18 + r.maxScale * ease);
      r.mat.opacity = 0.85 * (1 - t);
    }

    // Weapon slash ribbons
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      const t = s.age / s.duration;
      if (t >= 1) {
        s.mesh.removeFromParent();
        s.mat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      s.mat.opacity = 0.72 * (1 - t);
    }

    const camQ = camera?.quaternion;

    // Volumetric additive-blended fire clouds with real blackbody color ramp!
    for (let i = 0; i < this.fireN; i++) {
      const f = this.fires[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.fires[i] = this.fires[--this.fireN];
        this.fires[this.fireN] = f;
        i--;
        continue;
      }
      const drag = Math.exp(-dt * f.drag);
      f.v.x *= drag;
      f.v.z *= drag;
      f.v.y += f.buoy * dt;
      f.v.y *= Math.exp(-dt * 1.15);
      f.x.addScaledVector(f.v, dt);
      f.rot += f.spin * dt;
      const age = 1 - f.life / f.duration; // 0 = born, 1 = dead

      if (f.kind === 'hex') {
        if (age < 0.35) f.color.lerpColors(cHexHot, cHexMid, age / 0.35);
        else f.color.lerpColors(cHexMid, cHexDark, (age - 0.35) / 0.65);
        if (age > 0.72) f.color.lerp(cBlack, (age - 0.72) / 0.28);
      } else if (f.kind === 'plasma') {
        if (age < 0.3) f.color.lerpColors(cPlasmaHot, cPlasmaMid, age / 0.3);
        else f.color.lerpColors(cPlasmaMid, cPlasmaDark, (age - 0.3) / 0.7);
        if (age > 0.72) f.color.lerp(cBlack, (age - 0.72) / 0.28);
      } else {
        if (age < 0.16) f.color.lerpColors(cWhiteHot, cGold, age / 0.16);
        else if (age < 0.42) f.color.lerpColors(cGold, cOrange, (age - 0.16) / 0.26);
        else if (age < 0.72) f.color.lerpColors(cOrange, cRedHot, (age - 0.42) / 0.3);
        else f.color.lerpColors(cRedHot, cBlack, (age - 0.72) / 0.28);
      }

      const sc = f.size * (0.65 + (f.grow - 0.65) * Math.sin(Math.min(1, age * 1.15) * Math.PI * 0.5)) * (age > 0.75 ? 1 - (age - 0.75) * 1.6 : 1);
      dummy.position.copy(f.x);
      if (camQ) dummy.quaternion.copy(camQ);
      else dummy.quaternion.identity();
      dummy.rotateZ(f.rot);
      dummy.scale.set(Math.max(0.01, sc), Math.max(0.01, sc * (1.05 + age * 0.2)), 1);
      dummy.updateMatrix();
      this.fireMesh.setMatrixAt(i, dummy.matrix);
      this.fireMesh.setColorAt(i, f.color);
    }
    this.fireMesh.count = this.fireN;
    this.fireMesh.instanceMatrix.needsUpdate = true;
    if (this.fireMesh.instanceColor) this.fireMesh.instanceColor.needsUpdate = true;

    // Volumetric billowing smoke clouds
    for (let i = 0; i < this.smokeN; i++) {
      const s = this.smokes[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.smokes[i] = this.smokes[--this.smokeN];
        this.smokes[this.smokeN] = s;
        i--;
        continue;
      }
      const drag = Math.exp(-dt * s.drag);
      s.v.x *= drag;
      s.v.z *= drag;
      s.v.y += s.buoy * dt;
      s.v.y *= Math.exp(-dt * 1.3);
      s.x.addScaledVector(s.v, dt);
      s.rot += s.spin * dt;
      const age = 1 - s.life / s.duration;
      const fadeEnv = age < 0.12 ? 0.55 + age * 3.7 : age > 0.65 ? Math.max(0.01, 1 - (age - 0.65) / 0.35) : 1;
      const sc = s.size * (0.6 + age * s.grow) * fadeEnv;
      // Warm ash early -> cool soot late
      if (age < 0.25 && s.color.r > 0.25 && s.color.g < 0.25) s.color.lerpColors(cAshWarm, cSoot, age / 0.25);
      dummy.position.copy(s.x);
      if (camQ) dummy.quaternion.copy(camQ);
      else dummy.quaternion.identity();
      dummy.rotateZ(s.rot);
      dummy.scale.set(sc, sc, 1);
      dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, dummy.matrix);
      this.smokeMesh.setColorAt(i, s.color);
    }
    this.smokeMesh.count = this.smokeN;
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;

    // Volumetric crimson aerosol mist puffs
    for (let i = 0; i < this.mistN; i++) {
      const m = this.mists[i];
      m.v.multiplyScalar(Math.exp(-dt * 4.2));
      m.v.y -= 0.7 * dt;
      m.x.addScaledVector(m.v, dt);
      m.life -= dt;
      if (m.life <= 0) {
        this.mists[i] = this.mists[--this.mistN];
        this.mists[this.mistN] = m;
        i--;
        continue;
      }
      const t = m.life / m.duration;
      const sc = m.size * (1.85 - t * 0.9) * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5);
      dummy.position.copy(m.x);
      if (camQ) dummy.quaternion.copy(camQ);
      else dummy.quaternion.identity();
      dummy.scale.set(sc, sc, 1);
      dummy.updateMatrix();
      this.mistMesh.setMatrixAt(i, dummy.matrix);
      this.mistMesh.setColorAt(i, m.color);
    }
    this.mistMesh.count = this.mistN;
    this.mistMesh.instanceMatrix.needsUpdate = true;
    if (this.mistMesh.instanceColor) this.mistMesh.instanceColor.needsUpdate = true;

    // 3D particles: blood arcs, sparks, burning embers, shrapnel, splinters & dust
    for (let i = 0; i < this.n; i++) {
      const b = this.particles[i];
      b.v.y -= props[b.kind][4] * dt;
      b.x.addScaledVector(b.v, dt);
      b.life -= dt;
      if (b.life <= 0 || b.x.y < .01) {
        const droplet = b.kind === 'blood' || b.kind === 'bloodGreen' || b.kind === 'bloodZombie' || b.kind === 'bloodDemon';
        if (droplet && b.x.y < .01 && Math.random() < .52) {
          const tone: BloodTone = b.kind === 'bloodGreen' ? 'green' : b.kind === 'bloodZombie' ? 'zombie' : b.kind === 'bloodDemon' ? 'demon' : 'red';
          this.spot(b.x, b.width * random(3.2, 7.2), false, tone);
        }
        // Sparks bounce once lightly off the ground
        if (b.kind === 'spark' && b.x.y < .01 && b.life > 0.08 && b.v.y < -1.2) {
          b.x.y = 0.02;
          b.v.y = -b.v.y * 0.35;
          b.v.x *= 0.65;
          b.v.z *= 0.65;
        } else {
          this.particles[i] = this.particles[--this.n];
          this.particles[this.n] = b;
          i--;
          continue;
        }
      }
      const t = b.life / b.duration;
      const isDroplet = b.kind === 'blood' || b.kind === 'bloodGreen' || b.kind === 'bloodZombie' || b.kind === 'bloodDemon';
      const stretch = b.kind === 'spark' || b.kind === 'splinter' || b.kind === 'plasma' || b.kind === 'trail';
      const size = b.width * (isDroplet ? .86 + .24 * t : t);
      dummy.position.copy(b.x);
      const speedLen = b.v.length();
      const sy = isDroplet ? size * clamp(1.6 + speedLen * .55, 1.6, 5.2) : stretch ? size * clamp(2.8 + speedLen * .4, 3.2, 6.5) : size;
      dummy.scale.set(size, sy, size);
      if (speedLen > .001) {
        qRot.setFromUnitVectors(Y, vec3.copy(b.v).divideScalar(speedLen));
        dummy.quaternion.copy(qRot);
      }
      dummy.updateMatrix();
      this.sparks.setMatrixAt(i, dummy.matrix);
      this.sparks.setColorAt(i, b.color);
    }
    this.sparks.count = this.n;
    this.sparks.instanceMatrix.needsUpdate = true;
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
  }

  clear() {
    this.n = this.fireN = this.smokeN = this.mistN = 0;
    this.sparks.count = this.fireMesh.count = this.smokeMesh.count = this.mistMesh.count = 0;
    this.nextPoolId = this.nextStreakId = this.nextTinyId = this.nextScorchId = 0;
    this.poolMesh.count = this.streakMesh.count = this.tinyMesh.count = this.scorchMesh.count = 0;
    this.pools.length = 0;
    this.burnZones.length = 0;
    for (const r of this.rings) { r.mesh.removeFromParent(); r.mat.dispose(); }
    this.rings.length = 0;
    for (const s of this.slashes) { s.mesh.removeFromParent(); s.mat.dispose(); }
    this.slashes.length = 0;
    for (const fl of this.flashes) { fl.mesh.removeFromParent(); fl.mat.dispose(); }
    this.flashes.length = 0;
    for (const l of this.lightPool) { l.light.visible = false; l.light.intensity = 0; }
  }
}
