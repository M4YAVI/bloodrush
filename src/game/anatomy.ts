import { clamp, rand, TAU } from './util';
import type { LimbKind } from './types';
import type { BloodKind } from './blood';

/**
 * Adult human osteological ratios (normalized to shoulder-width half-span = 1.0,
 * head-height = 1.0 unit ≈ 1/7.75 of stature).
 * Based on anthropometric ratios:
 *  - Stature ≈ 7.75 head lengths
 *  - Spine (vertebral column) ≈ 0.40 stature
 *  - Femur ≈ 0.267 stature; Femur : Tibia ≈ 1.24 : 1
 *  - Humerus : Radius/Ulna ≈ 1.22 : 1
 *  - Intermembral index (Humerus+Radius)/(Femur+Tibia) ≈ 0.72
 */
export const BONE_RATIOS = {
  statureToHead: 7.75,
  spineToStature: 0.4,
  femurToStature: 0.267,
  femurToTibia: 1.24,
  humerusToUlna: 1.22,
  intermembral: 0.72,
  ribPairs: 12,
  cervicalCount: 7,
  thoracicCount: 12,
  lumbarCount: 5,
} as const;

export type CutPlane =
  | 'skull'      // Cranial vault / parietal-frontal fracture
  | 'cervical'   // C1-C7 neck transection (single spine + trachea + carotids)
  | 'shoulder'   // Glenohumeral ball-and-socket (humeral head + scapula edge)
  | 'elbow'      // Mid-forearm / humeroulnar (double bone: radius + ulna)
  | 'lumbar'     // L2-L4 torso bisection (vertebral body + rib tips + viscera)
  | 'femur'      // Mid-femur thigh cut (thickest single cortical bone + marrow)
  | 'shin';      // Below-knee cut (double bone: tibia + lateral fibula)

export interface BoneShard {
  kind: 'rib' | 'skull' | 'splinter' | 'vertebra' | 'meat' | 'tooth';
  bloodKind: BloodKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ang: number;
  vAng: number;
  size: number;
  bounced: number;
  settled: boolean;
  life: number;
}

export interface SkeletonFlash {
  x: number;
  y: number;
  ang: number;
  scale: number;
  cutPlane: CutPlane;
  cutAngle: number;
  side: -1 | 0 | 1;
  t: number;
  max: number;
}

export function limbToCutPlane(kind: LimbKind, distal: boolean): CutPlane {
  switch (kind) {
    case 'head':
      return distal ? 'skull' : 'cervical';
    case 'armL':
    case 'armR':
      return distal ? 'elbow' : 'shoulder';
    case 'legL':
    case 'legR':
      return distal ? 'shin' : 'femur';
    case 'torso':
      return 'lumbar';
  }
}

export function boneLabel(plane: CutPlane): string {
  switch (plane) {
    case 'skull':
      return 'CRANIUM SHATTERED';
    case 'cervical':
      return 'C3–C4 VERTEBRAE SEVERED';
    case 'shoulder':
      return 'GLENOHUMERAL DISARTICULATION';
    case 'elbow':
      return 'RADIUS & ULNA SHEARED';
    case 'lumbar':
      return 'LUMBAR L3–L4 BISECTION';
    case 'femur':
      return 'FEMUR SHAFT FRACTURED';
    case 'shin':
      return 'TIBIA & FIBULA SEVERED';
  }
}

/**
 * Draw an anatomically accurate oblique bone cross-section stump at (x, y).
 * Supports single-bone (cervical, humerus, femur), double-bone (radius+ulna, tibia+fibula),
 * and full thoracic/lumbar cross-section with vertebral ring & rib tips.
 */
export function drawBoneStump(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  plane: CutPlane,
  cutAng = 0,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(cutAng);

  // Dark clotted pooling halo
  ctx.fillStyle = 'rgba(58,2,6,0.88)';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.6, r * 1.38, 0, 0, TAU);
  ctx.fill();

  // Subcutaneous fascia / dermis rim
  ctx.fillStyle = '#c47b74';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.3, r * 1.15, 0, 0, TAU);
  ctx.fill();

  // Deep stripped skeletal muscle cross-section
  ctx.fillStyle = '#6f060c';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.18, r * 1.04, 0, 0, TAU);
  ctx.fill();

  // Bright oxygenated muscle fiber fascicles
  ctx.fillStyle = '#b41923';
  ctx.beginPath();
  ctx.ellipse(-r * 0.14, -r * 0.18, r * 0.62, r * 0.44, -0.3, 0, TAU);
  ctx.ellipse(r * 0.18, r * 0.24, r * 0.56, r * 0.36, 0.25, 0, TAU);
  ctx.fill();

  const drawCorticalBone = (bx: number, by: number, brx: number, bry: number, marrowScale = 0.42) => {
    // Ivory cortical compact bone outer wall
    ctx.fillStyle = '#efe8d5';
    ctx.beginPath();
    ctx.ellipse(bx, by, brx, bry, 0, 0, TAU);
    ctx.fill();
    // Subtle yellow-tan periosteum rim
    ctx.strokeStyle = '#c9b896';
    ctx.lineWidth = Math.max(0.5, r * 0.08);
    ctx.stroke();
    // Red trabecular marrow medullary cavity
    ctx.fillStyle = '#7e1218';
    ctx.beginPath();
    ctx.ellipse(bx, by, brx * marrowScale, bry * marrowScale, 0, 0, TAU);
    ctx.fill();
  };

  switch (plane) {
    case 'skull': {
      // Cracked cranial vault rim + exposed dark-pink cerebral sulci
      ctx.fillStyle = '#efe6d0';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c26973';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#6c1018';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.15);
      ctx.quadraticCurveTo(0, r * 0.28, r * 0.45, -r * 0.22);
      ctx.moveTo(-r * 0.3, r * 0.38);
      ctx.quadraticCurveTo(r * 0.1, 0, r * 0.35, r * 0.32);
      ctx.stroke();
      break;
    }
    case 'cervical': {
      // Vertebral body + spinal canal posteriorly + trachea cartilage ring anteriorly + twin carotids
      drawCorticalBone(-r * 0.2, 0, r * 0.36, r * 0.34, 0.36);
      // Posterior spinal cord ring
      ctx.fillStyle = '#e5dac3';
      ctx.beginPath();
      ctx.arc(-r * 0.45, 0, r * 0.14, 0, TAU);
      ctx.fill();
      // Anterior trachea cartilage C-ring (airway)
      ctx.fillStyle = '#c8bfc2';
      ctx.beginPath();
      ctx.arc(r * 0.38, 0, r * 0.22, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1b060a';
      ctx.beginPath();
      ctx.arc(r * 0.38, 0, r * 0.13, 0, TAU);
      ctx.fill();
      // Twin carotid artery lumina
      ctx.fillStyle = '#d91a24';
      ctx.beginPath();
      ctx.arc(r * 0.12, -r * 0.48, r * 0.14, 0, TAU);
      ctx.arc(r * 0.12, r * 0.48, r * 0.14, 0, TAU);
      ctx.fill();
      break;
    }
    case 'elbow': {
      // Forearm double-bone: Radius (larger lateral) + Ulna (smaller medial)
      drawCorticalBone(r * 0.12, -r * 0.34, r * 0.26, r * 0.22, 0.4);
      drawCorticalBone(-r * 0.08, r * 0.34, r * 0.22, r * 0.2, 0.38);
      break;
    }
    case 'shin': {
      // Lower leg double-bone: large triangular Tibia + thin lateral Fibula
      drawCorticalBone(r * 0.16, -r * 0.2, r * 0.38, r * 0.3, 0.44);
      drawCorticalBone(-r * 0.28, r * 0.44, r * 0.16, r * 0.14, 0.35);
      break;
    }
    case 'lumbar': {
      // Massive lumbar vertebra body + iliac/rib tips + spilling dark viscera
      drawCorticalBone(-r * 0.32, 0, r * 0.34, r * 0.32, 0.35);
      // Lower false rib bone arcs flanking the torso cross-section
      ctx.fillStyle = '#f0e7d4';
      ctx.beginPath();
      ctx.ellipse(r * 0.05, -r * 0.88, r * 0.16, r * 0.28, 0.3, 0, TAU);
      ctx.ellipse(r * 0.05, r * 0.88, r * 0.16, r * 0.28, -0.3, 0, TAU);
      ctx.fill();
      // Abdominal aorta & vena cava
      ctx.fillStyle = '#dc1e26';
      ctx.beginPath();
      ctx.arc(r * 0.1, -r * 0.22, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#601222';
      ctx.beginPath();
      ctx.arc(r * 0.12, r * 0.26, r * 0.18, 0, TAU);
      ctx.fill();
      break;
    }
    case 'shoulder': {
      // Humeral head ball + clavicle splinter edge
      drawCorticalBone(r * 0.08, 0, r * 0.44, r * 0.38, 0.46);
      ctx.fillStyle = '#e8dfd0';
      ctx.beginPath();
      ctx.ellipse(-r * 0.4, -r * 0.35, r * 0.18, r * 0.12, 0.5, 0, TAU);
      ctx.fill();
      break;
    }
    case 'femur': {
      // Thickest single human cortical bone shaft with prominent medullary marrow
      drawCorticalBone(r * 0.06, 0, r * 0.48, r * 0.42, 0.48);
      // Femoral artery
      ctx.fillStyle = '#e02026';
      ctx.beginPath();
      ctx.arc(r * 0.56, r * 0.32, r * 0.14, 0, TAU);
      ctx.fill();
      break;
    }
  }

  // Wet specular highlight
  ctx.fillStyle = 'rgba(255,195,185,0.34)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, -r * 0.35, r * 0.32, r * 0.18, -0.4, 0, TAU);
  ctx.fill();

  ctx.restore();
}

/**
 * Brief dramatic anatomical X-ray bone flash at the exact moment of a brutal sever.
 * Shows real human bone arrangement (skull, cervical spine, clavicles, 12-pair ribcage,
 * humerus, radius/ulna, pelvis, femur, tibia/fibula) breaking at the actual cut plane.
 */
export function drawSkeletonFlash(ctx: CanvasRenderingContext2D, fl: SkeletonFlash) {
  const k = clamp(1 - fl.t / fl.max, 0, 1);
  if (k <= 0.01) return;
  const s = fl.scale * 1.15;
  const split = (1 - k) * 9;

  ctx.save();
  ctx.translate(fl.x, fl.y);
  ctx.rotate(fl.ang);
  ctx.scale(s, s);
  ctx.globalAlpha = k * 0.92;

  // Dark flash silhouette backing so ivory bones pop razor-sharp
  ctx.fillStyle = `rgba(14,2,4,${(k * 0.68).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 20, 0, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = '#fff9ea';
  ctx.fillStyle = '#f5eedb';
  ctx.lineCap = 'round';

  // Spine (cervical -> thoracic -> lumbar)
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(i * 2.1, 0, i === 0 ? 2.1 : 1.7, 0, TAU);
    ctx.fill();
  }
  // Ribcage (overhead arcs representing clavicle + thoracic cage)
  ctx.lineWidth = 1.6;
  for (const ry of [-12, -8.5, -5, 5, 8.5, 12]) {
    ctx.beginPath();
    ctx.moveTo(-4, ry * 0.25);
    ctx.quadraticCurveTo(2, ry, 7, ry * 0.72);
    ctx.stroke();
  }
  // Clavicles
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(4, -13);
  ctx.lineTo(4, 13);
  ctx.stroke();

  // Left & Right humerus / radius+ulna
  const offArmL = fl.side === -1 && (fl.cutPlane === 'shoulder' || fl.cutPlane === 'elbow') ? split : 0;
  const offArmR = fl.side === 1 && (fl.cutPlane === 'shoulder' || fl.cutPlane === 'elbow') ? split : 0;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(2, -13 - offArmL * 0.6);
  ctx.lineTo(14 + offArmL, -16 - offArmL);
  ctx.moveTo(2, 13 + offArmR * 0.6);
  ctx.lineTo(14 + offArmR, 16 + offArmR);
  ctx.stroke();

  // Pelvis / ilium butterfly
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(-9, 0, 4, 8.5, 0, 0, TAU);
  ctx.stroke();

  // Skull (pushed apart on decapitation/skull shatter)
  const skullOff = fl.cutPlane === 'cervical' || fl.cutPlane === 'skull' ? split * 1.15 : 0;
  ctx.save();
  ctx.translate(10 + skullOff, 0);
  if (fl.cutPlane === 'skull') {
    ctx.beginPath();
    ctx.arc(-1, -2.5, 5.2, Math.PI * 0.8, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1.5 + split * 0.6, 2.5 + split * 0.5, 4.8, 0, Math.PI * 1.1);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.2, 5.6, 0, 0, TAU);
    ctx.fill();
    // Dark eye sockets
    ctx.fillStyle = '#3a0408';
    ctx.beginPath();
    ctx.arc(2.6, -2.1, 1.4, 0, TAU);
    ctx.arc(2.6, 2.1, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Razor glowing fracture line along the exact impact angle!
  ctx.strokeStyle = '#ff3838';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(Math.cos(fl.cutAngle) * -18, Math.sin(fl.cutAngle) * -18);
  ctx.lineTo(Math.cos(fl.cutAngle) * 18, Math.sin(fl.cutAngle) * 18);
  ctx.stroke();

  ctx.restore();
}

export function spawnBoneShards(
  out: BoneShard[],
  x: number,
  y: number,
  z: number,
  dir: number,
  plane: CutPlane,
  force: number,
  bloodKind: BloodKind = 'red',
) {
  const count = plane === 'skull' || plane === 'lumbar' ? 10 : plane === 'cervical' ? 6 : 5;
  for (let i = 0; i < count; i++) {
    const a = dir + (Math.random() + Math.random() - 1) * 0.95;
    const sp = rand(110, 340) * force;
    const kind: BoneShard['kind'] =
      plane === 'skull'
        ? i < 3 ? 'skull' : i < 5 ? 'tooth' : 'meat'
        : plane === 'lumbar'
          ? i < 3 ? 'rib' : i < 5 ? 'vertebra' : 'meat'
          : plane === 'cervical'
            ? i < 2 ? 'vertebra' : i < 4 ? 'splinter' : 'meat'
            : i < 3 ? 'splinter' : 'meat';
    out.push({
      kind,
      bloodKind,
      x: x + rand(-4, 4),
      y: y + rand(-4, 4),
      z: z + rand(-3, 6),
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz: rand(120, 290) * force,
      ang: rand(0, TAU),
      vAng: (Math.random() < 0.5 ? -1 : 1) * rand(8, 22),
      size: kind === 'skull' || kind === 'rib' ? rand(3.5, 6.2) : kind === 'meat' ? rand(2.5, 4.8) : rand(2.2, 4.0),
      bounced: 0,
      settled: false,
      life: 45,
    });
  }
  if (out.length > 160) out.splice(0, out.length - 160);
}

export function drawBoneShard(ctx: CanvasRenderingContext2D, b: BoneShard, proj: number) {
  const sy = b.y - b.z * proj;
  ctx.save();
  ctx.translate(b.x, sy);
  ctx.rotate(b.ang);
  switch (b.kind) {
    case 'rib':
      ctx.strokeStyle = '#efe7d2';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, b.size, -0.9, 0.9);
      ctx.stroke();
      ctx.fillStyle = '#8e0a12';
      ctx.beginPath();
      ctx.arc(Math.cos(-0.9) * b.size, Math.sin(-0.9) * b.size, 1.3, 0, TAU);
      ctx.fill();
      break;
    case 'skull':
      ctx.fillStyle = '#f2ead6';
      ctx.beginPath();
      ctx.moveTo(-b.size, -b.size * 0.4);
      ctx.quadraticCurveTo(0, -b.size * 0.9, b.size, -b.size * 0.2);
      ctx.lineTo(b.size * 0.5, b.size * 0.6);
      ctx.lineTo(-b.size * 0.7, b.size * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8a141c';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      break;
    case 'vertebra':
      ctx.fillStyle = '#ede3cc';
      ctx.beginPath();
      ctx.arc(0, 0, b.size * 0.75, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#6c0d14';
      ctx.beginPath();
      ctx.arc(0, 0, b.size * 0.28, 0, TAU);
      ctx.fill();
      break;
    case 'tooth':
      ctx.fillStyle = '#f7f2e4';
      ctx.fillRect(-1.4, -2, 2.8, 4);
      break;
    case 'splinter':
      ctx.fillStyle = '#efe7d4';
      ctx.beginPath();
      ctx.moveTo(-b.size * 1.2, 0);
      ctx.lineTo(b.size * 0.4, -b.size * 0.45);
      ctx.lineTo(b.size * 1.1, b.size * 0.15);
      ctx.lineTo(-b.size * 0.2, b.size * 0.45);
      ctx.closePath();
      ctx.fill();
      break;
    case 'meat':
      ctx.fillStyle =
        b.bloodKind === 'yellow'
          ? '#a87c06'
          : b.bloodKind === 'purple'
            ? '#641896'
            : b.bloodKind === 'green'
              ? '#187c2e'
              : '#7e0a12';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.size * 0.95, b.size * 0.68, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle =
        b.bloodKind === 'yellow'
          ? '#facc15'
          : b.bloodKind === 'purple'
            ? '#c044ff'
            : b.bloodKind === 'green'
              ? '#42f568'
              : '#c4222c';
      ctx.beginPath();
      ctx.ellipse(-b.size * 0.2, -b.size * 0.15, b.size * 0.45, b.size * 0.3, 0, 0, TAU);
      ctx.fill();
      break;
  }
  ctx.restore();
}
