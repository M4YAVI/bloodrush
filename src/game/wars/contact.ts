import { Matrix4, type Object3D, Quaternion, Vector3, type Group } from 'three';
import { shieldDims } from './armory';
import { isBeastMount, type MountZone, type UnitType, type Zone } from './units';
import { type Model, SIDES } from './model';

export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export const random = (a: number, b: number) => a + Math.random() * (b - a);
export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const q = () => new Quaternion();
export const X = vec(1), Y = vec(0, 1), Z = vec(0, 0, 1), DOWN = vec(0, -1);
export const smooth = (start: number, end: number, x: number) => {
  const t = clamp((x - start) / (end - start));
  return t * t * (3 - 2 * t);
};

export interface Capsule {
  zone: Zone | MountZone;
  part: 'rider' | 'mount';
  a: Vector3;
  b: Vector3;
  r: number;
  active: boolean;
}

const LEG_ZONES: MountZone[] = ['mountLegFR', 'mountLegFL', 'mountLegBR', 'mountLegBL'];

export function hitBoxes(m: Model) {
  const entries: Capsule[] = [];
  const links: (() => void)[] = [];
  const scale = m.root.scale.x;

  const addSeg = (
    zone: Zone | MountZone,
    part: 'rider' | 'mount',
    parent: Object3D,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    radius: number,
  ) => {
    const a = vec(), b = vec();
    entries.push({ zone, part, a, b, r: radius * scale, active: true });
    links.push(() => {
      a.set(ax, ay, az).applyMatrix4(parent.matrixWorld);
      b.set(bx, by, bz).applyMatrix4(parent.matrixWorld);
    });
  };
  const add = (zone: Zone, parent: Object3D, from: number, to: number, radius: number) => {
    addSeg(zone, 'rider', parent, 0, from, 0, 0, to, 0, radius);
  };

  // Humanoid rider / warrior hitboxes (pure beasts — dragon, bear, lion, sabertooth, wolf — have no human rider!)
  if (!isBeastMount(m.mount?.kind)) {
    add('head', m.head, .096, .206, .171);
    add('torso', m.spine, .224, .383, .218);
    add('waist', m.hips, -.035, .145, .175);
    for (const side of SIDES) {
      const b = m[side];
      add(`arm${side}`, b.shoulder, .006, -.279, .106);
      add(`fore${side}`, b.elbow, -.016, -.341, .09);
      add(`leg${side}`, b.hip, -.055, -.381, .107);
      add(`shin${side}`, b.knee, -.006, -.43, .101);
    }
  }

  // Separate anatomical Mount / Animal hitboxes (Horse, War Elephant, Dragon)
  if (m.mount) {
    const mnt = m.mount;
    if (mnt.kind === 'horse') {
      addSeg('mountBody', 'mount', mnt.group, 0, 1.08, -.68, 0, 1.12, .62, .38);
      addSeg('mountHead', 'mount', mnt.head, 0, 0, -.02, 0, .42, .56, .2);
      mnt.legs.forEach((leg, i) => addSeg(LEG_ZONES[i], 'mount', leg, 0, -.04, 0, 0, -.92, 0, .11));
    } else if (mnt.kind === 'elephant') {
      addSeg('mountBody', 'mount', mnt.group, 0, 1.75, -1.12, 0, 1.82, .85, .84);
      addSeg('mountHead', 'mount', mnt.head, 0, .02, -.12, 0, .1, .52, .56);
      if (mnt.trunk) addSeg('mountTrunk', 'mount', mnt.trunk, 0, -.05, 0, 0, -1.08, .22, .18);
      mnt.legs.forEach((leg, i) => addSeg(LEG_ZONES[i], 'mount', leg, 0, -.05, 0, 0, -1.24, 0, .25));
    } else if (mnt.kind === 'dragon') {
      addSeg('mountBody', 'mount', mnt.group, 0, 1.55, -.95, 0, 1.62, .82, .64);
      addSeg('mountHead', 'mount', mnt.head, 0, .05, .05, 0, .68, 1.14, .38);
      if (mnt.tail) addSeg('mountTail', 'mount', mnt.tail, 0, 0, 0, 0, -.06, -2.02, .22);
      if (mnt.wings) {
        addSeg('mountWingR', 'mount', mnt.wings[0], 0, 0, 0, -2.05, .62, -.35, .34);
        addSeg('mountWingL', 'mount', mnt.wings[1], 0, 0, 0, 2.05, .62, -.35, .34);
      }
      mnt.legs.forEach((leg, i) => addSeg(LEG_ZONES[i], 'mount', leg, 0, -.04, 0, 0, -1.12, 0, .19));
    } else if (mnt.kind === 'bear' || mnt.kind === 'lion' || mnt.kind === 'sabertooth' || mnt.kind === 'wolf') {
      const isBear = mnt.kind === 'bear';
      const isLion = mnt.kind === 'lion';
      const isSaber = mnt.kind === 'sabertooth';
      const bodyY = isBear ? 1.02 : isLion ? .88 : isSaber ? .86 : .76;
      const legLen = isBear ? .96 : isLion ? .84 : isSaber ? .82 : .74;
      const bodyR = isBear ? .52 : isLion ? .36 : isSaber ? .37 : .28;
      const bodyL = isBear ? .94 : isLion ? .86 : isSaber ? .82 : .72;
      addSeg('mountBody', 'mount', mnt.group, 0, bodyY, -bodyL * .65, 0, bodyY + .06, bodyL * .62, bodyR * .96);
      addSeg('mountHead', 'mount', mnt.head, 0, .06, -.05, 0, .18, .66, isBear ? .38 : .32);
      if (mnt.tail) addSeg('mountTail', 'mount', mnt.tail, 0, -.02, 0, 0, -.12, isLion ? -.78 : isBear ? -.2 : -.56, isBear ? .16 : .14);
      mnt.legs.forEach((leg, i) => addSeg(LEG_ZONES[i], 'mount', leg, 0, -.02, 0, 0, -legLen, .04, isBear ? .22 : isLion || isSaber ? .16 : .13));
    }
  }

  return {
    entries,
    refresh() {
      m.root.updateMatrixWorld(true);
      for (let i = 0; i < entries.length; i++) if (entries[i].active) links[i]();
    },
  };
}

export interface Intersection {
  t: number;
  zone: Zone | MountZone | 'shield';
  part?: 'rider' | 'mount';
  point: Vector3;
  normal: Vector3;
}
const u = vec(), v = vec(), w = vec(), axis = vec(), normal = vec(), hit = vec();
const inverse = q();
const rotation = new Matrix4();

// Closest points on two finite segments. We trace both moving blades and fast
// projectiles this way, rather than applying damage to a randomly selected limb.
function castCapsule(from: Vector3, to: Vector3, width: number, body: Capsule) {
  u.subVectors(to, from);
  v.subVectors(body.b, body.a);
  w.subVectors(from, body.a);
  const a = u.lengthSq() + 1e-10, b = u.dot(v), c = v.lengthSq() + 1e-10;
  const d = u.dot(w), e = v.dot(w);
  let s = clamp((b * e - c * d) / Math.max(1e-10, a * c - b * b));
  const t = clamp((b * s + e) / c);
  s = clamp((b * t - d) / a);
  hit.copy(from).addScaledVector(u, s);
  axis.copy(body.a).addScaledVector(v, t);
  const r = body.r + width;
  const dist2 = axis.distanceToSquared(hit);
  if (dist2 > r * r) return Infinity;
  s = clamp(s - Math.sqrt((r * r - dist2) / a));
  hit.copy(from).addScaledVector(u, s);
  normal.subVectors(hit, axis).normalize();
  hit.copy(axis).addScaledVector(normal, body.r);
  return s;
}

function castShield(from: Vector3, to: Vector3, width: number, shield: Group, type: UnitType) {
  inverse.setFromRotationMatrix(rotation.extractRotation(shield.matrixWorld));
  normal.copy(Z).applyQuaternion(inverse);
  inverse.invert();
  const [rx, ry, depth] = shieldDims(type);
  axis.setFromMatrixPosition(shield.matrixWorld);
  const scale = v.setFromMatrixScale(shield.matrixWorld).x;
  axis.addScaledVector(normal, scale * depth);
  const z0 = w.subVectors(from, axis).dot(normal);
  const z1 = w.subVectors(to, axis).dot(normal);
  if (z0 < -width || z1 > width || z1 >= z0) return Infinity;
  const t = clamp(z0 / (z0 - z1));
  hit.lerpVectors(from, to, t);
  w.subVectors(hit, axis).applyQuaternion(inverse);
  const dx = Math.abs(w.x) / (rx * scale + width);
  const dy = Math.abs(w.y) / (ry * scale + width);
  if (type === 'legionary' ? Math.max(dx, dy) > 1 : dx * dx + dy * dy > 1) return Infinity;
  return t;
}

export function cast(from: Vector3, to: Vector3, width: number, boxes: Capsule[], shield: Group | null, type: UnitType) {
  let closest: Intersection | null = null;
  if (shield) {
    const t = castShield(from, to, width, shield, type);
    if (t < Infinity) closest = { t, zone: 'shield', part: 'rider', point: hit.clone(), normal: normal.clone() };
  }
  for (const box of boxes) {
    if (!box.active) continue;
    const t = castCapsule(from, to, width, box);
    if (t < (closest ? closest.t : Infinity)) {
      closest = { t, zone: box.zone, part: box.part, point: hit.clone(), normal: normal.clone() };
    }
  }
  return closest;
}