import { Box3, Matrix4, type Object3D, type Quaternion, type Vector3 } from 'three';
import { clamp, DOWN, q, random, vec, Y } from './contact';
import { type Model, SIDES, type Side } from './model';
import { type Zone } from './units';

const dt = 1 / 108;
const tmp = vec(), delta = vec(), right = vec(), up = vec(), forward = vec();
const base = q(), world = q(), local = q();
const matrix = new Matrix4();

interface Particle {
  p: Vector3;
  last: Vector3;
  radius: number;
  inverseMass: number;
  zone: Zone;
}
type Link = { a: Particle; b: Particle; rest: number; flex: number; min: number };
type Limb = { shoulder: Particle; elbow: Particle; hand: Particle; hip: Particle; knee: Particle; ankle: Particle };

// Position-based ragdoll. The six torso anchors stay rigid; looser diagonal
// constraints limit elbow, neck and knee angles without locking the limbs.
export class Ragdoll {
  private nodes: Particle[] = [];
  private links: Link[] = [];
  private belt: Particle;
  private neck: Particle;
  private head: Particle;
  private limbs: Record<Side, Limb>;
  private accumulator = 0;
  private age = 0;
  private readonly size: number;
  private landed = false;

  constructor(private m: Model, velocity: Vector3, dir: Vector3, zone: Zone, impact: number) {
    this.size = m.root.scale.x;
    m.root.updateMatrixWorld(true);
    const particle = (joint: Object3D, r: number, mass: number, zone: Zone, offset = 0) => {
      const p = vec(0, offset, 0).applyMatrix4(joint.matrixWorld);
      const last = p.clone().addScaledVector(velocity, -dt * .52);
      const node = { p, last, zone, radius: r * this.size, inverseMass: 1 / mass };
      this.nodes.push(node);
      return node;
    };
    const join = (a: Particle, b: Particle, flex = 1, min = 1) => this.links.push({ a, b, rest: a.p.distanceTo(b.p), flex, min });
    this.belt = particle(m.hips, .174, 5, 'waist');
    this.neck = particle(m.neck, .182, 4, 'torso');
    this.head = particle(m.head, .184, 2.2, 'head', .141);
    const chain = (k: Side) => {
      const part = m[k];
      const hip = particle(part.hip, .122, 2.4, 'waist');
      const knee = particle(part.knee, .112, 1.44, `leg${k}`);
      const ankle = particle(part.foot, .083, 1.31, `shin${k}`);
      const shoulder = particle(part.shoulder, .133, 2, 'torso');
      const elbow = particle(part.elbow, .089, 1.24, `arm${k}`);
      const hand = particle(part.hand, .095, .876, `fore${k}`);
      join(hip, knee);
      join(knee, ankle);
      join(hip, ankle, .44, .84);
      join(shoulder, elbow);
      join(elbow, hand);
      join(shoulder, hand, .37, .62);
      join(this.belt, elbow, .054, .56);
      join(this.belt, hand, .019, .58);
      join(this.neck, knee, .13, .88);
      return { shoulder, elbow, hand, hip, knee, ankle };
    };
    const L = chain('L'), R = chain('R');
    this.limbs = { L, R };
    const core = [this.belt, this.neck, L.shoulder, R.shoulder, L.hip, R.hip];
    for (let i = 0; i < core.length; i++) for (let j = 0; j < i; j++) join(core[i], core[j]);
    join(L.knee, R.knee, .024, .57);
    join(this.neck, this.head);
    join(this.belt, this.head, .56, .956);
    join(L.shoulder, this.head, .365);
    join(R.shoulder, this.head, .365);
    this.kick(zone, dir, impact);
  }

  kick(zone: Zone, dir: Vector3, impact: number) {
    this.age = 0;
    for (const node of this.nodes) {
      const localHit = node.zone === zone;
      const power = (localHit ? 1.07 : .17 + .127 * node.p.y) * impact;
      node.last.addScaledVector(dir, -power * dt);
      node.last.y -= dt * (localHit ? power * .5 : .088) * random(.671, 1.49);
      if (localHit) node.last.x += random(-.007, .007);
    }
  }

  private integrate(missing: (z: Zone) => boolean) {
    let heavyContact = false;
    for (const n of this.nodes) {
      if (n.zone !== 'torso' && n.zone !== 'waist' && missing(n.zone)) continue;
      tmp.subVectors(n.p, n.last).multiplyScalar(.996);
      n.last.copy(n.p);
      n.p.add(tmp);
      n.p.y -= dt * dt * 9.81;
      if (n.p.y < n.radius) {
        if (tmp.y < -.018 && (n === this.belt || n === this.neck)) heavyContact = true;
        n.p.y = n.radius;
        n.last.x += tmp.x * .29;
        n.last.z += tmp.z * .29;
        n.last.y = n.radius + Math.min(0, tmp.y * .16);
      }
    }
    for (let i = 0; i < 5; i++) {
      for (const { a, b, rest, min, flex } of this.links) {
        // Torso reference points are used for the orientation of the pelvis even
        // if the body is split. Severed parts simulate separately as debris.
        if (a.zone !== 'torso' && a.zone !== 'waist' && missing(a.zone)) continue;
        if (b.zone !== 'torso' && b.zone !== 'waist' && missing(b.zone)) continue;
        const length = delta.subVectors(b.p, a.p).length();
        if (length < 1e-6 || (length >= rest * min && length <= rest)) continue;
        const offset = (length - (length < rest ? rest * min : rest)) / length * flex / (a.inverseMass + b.inverseMass);
        a.p.addScaledVector(delta, offset * a.inverseMass);
        b.p.addScaledVector(delta, -offset * b.inverseMass);
      }
      for (const n of this.nodes) if (n.p.y < n.radius) n.p.y = n.radius;
    }
    return heavyContact;
  }

  update(elapsed: number, missing: (z: Zone) => boolean) {
    if (this.age > 4.5) return false;
    this.age += elapsed;
    this.accumulator += elapsed;
    let contact = false;
    while (this.accumulator >= dt) {
      contact = this.integrate(missing) || contact;
      this.accumulator -= dt;
    }
    const { L, R } = this.limbs;
    const m = this.m;
    up.subVectors(this.neck.p, this.belt.p).normalize();
    right.subVectors(L.shoulder.p, R.shoulder.p).normalize();
    forward.crossVectors(right, up).normalize();
    right.crossVectors(up, forward).normalize();
    base.setFromRotationMatrix(matrix.makeBasis(right, up, forward));
    m.root.position.copy(this.belt.p).setY(0);
    m.root.quaternion.identity();
    m.body.position.set(0, 0, 0);
    m.body.quaternion.identity();
    m.hips.position.set(0, this.belt.p.y / this.size, 0);
    m.hips.quaternion.copy(base);
    if (!missing('waist')) m.spine.quaternion.identity();
    if (!missing('head')) {
      tmp.subVectors(this.head.p, this.neck.p).normalize();
      m.neck.quaternion.copy(local.copy(base).invert().multiply(world.setFromUnitVectors(up, tmp)).multiply(base));
    }
    const align = (joint: Object3D, a: Particle, b: Particle, parent: Quaternion) => {
      tmp.subVectors(b.p, a.p).normalize();
      local.copy(parent).invert();
      world.setFromUnitVectors(DOWN, tmp);
      joint.quaternion.copy(local.multiply(world));
    };
    for (const k of SIDES) {
      const b = this.limbs[k];
      if (!missing(`arm${k}`)) {
        align(m[k].shoulder, b.shoulder, b.elbow, base);
        if (!missing(`fore${k}`)) {
          align(m[k].elbow, b.elbow, b.hand, world);
          m[k].hand.rotation.x = -.27;
        }
      }
      if (!missing(`leg${k}`)) {
        align(m[k].hip, b.hip, b.knee, base);
        if (!missing(`shin${k}`)) {
          align(m[k].knee, b.knee, b.ankle, world);
          m[k].foot.quaternion.copy(world).invert().multiply(base);
          m[k].foot.rotateY(k === 'L' ? .451 : -.451);
        }
      }
    }
    if (contact && !this.landed) {
      this.landed = true;
      return true;
    }
    return false;
  }
}

export class Debris {
  age = 0;
  sleep = false;
  isMount = false;
  private corners: Vector3[] = [];
  private localCenter: Vector3;
  private inertia: number;
  private spin = vec();
  private velocity = vec();
  private contactTime = 0;
  private scale: Vector3;
  private heavy = false;
  private toppleCfg: {
    startPos: Vector3;
    startQuat: Quaternion;
    side: number;
    restY: number;
    duration: number;
    bounced: boolean;
    rollQuat: Quaternion;
    axisZ: Vector3;
    slide: Vector3;
  } | null = null;

  static topple(object: Object3D, side: number, restY: number, duration = 0.85, slideDist = 0.28): Debris {
    const d = new Debris(object, Y, true, 0);
    d.isMount = true;
    d.sleep = false;
    d.age = 0;
    const axisZ = vec(0, 0, 1);
    const localSlide = vec(-side * slideDist, 0, 0).applyQuaternion(object.quaternion).setY(0);
    d.toppleCfg = {
      startPos: object.position.clone(),
      startQuat: object.quaternion.clone(),
      side: side >= 0 ? 1 : -1,
      restY,
      duration,
      bounced: false,
      rollQuat: q(),
      axisZ,
      slide: localSlide,
    };
    return d;
  }

  constructor(readonly object: Object3D, dir: Vector3, readonly flesh: boolean, power: number) {
    const p = object.position.clone();
    const o = object.quaternion.clone();
    object.position.set(0, 0, 0);
    object.quaternion.identity();
    this.scale = object.scale.clone();
    object.scale.setScalar(1);
    const box = new Box3().setFromObject(object, true);
    object.position.copy(p);
    object.quaternion.copy(o);
    object.scale.copy(this.scale);
    this.localCenter = box.getCenter(vec()).multiply(this.scale);
    const size = box.getSize(vec()).multiply(this.scale);
    this.heavy = size.length() > 1.85;
    this.inertia = 12 / Math.max(.105, size.lengthSq());
    for (let k = 0; k < 8; k++) this.corners.push(vec(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).multiply(this.scale).sub(this.localCenter));
    object.traverse(node => { node.userData.piece = this; });
    this.push(dir, power);
  }

  push(dir: Vector3, power: number) {
    if (this.toppleCfg) return; // Fallen mounts stay flat on the ground
    this.sleep = false;
    this.contactTime = 0;
    this.age = 0;
    const pwr = this.heavy ? Math.min(power, 3.2) : power;
    this.velocity.copy(dir).multiplyScalar(pwr);
    this.velocity.y = this.heavy ? random(.2, .65) : random(.54, 1.16) * Math.max(1, pwr);
    this.velocity.x += random(-.76, .76) * (this.heavy ? .35 : 1);
    this.velocity.z += random(-.76, .76) * (this.heavy ? .35 : 1);
    const spinMul = this.heavy ? .26 : 1;
    this.spin.set(random(-7, 7) * spinMul, random(-6, 6) * spinMul, random(-6, 6) * spinMul);
  }

  update(t: number) {
    if (this.sleep) return false;
    if (this.toppleCfg) {
      const cfg = this.toppleCfg;
      this.age += t;
      const u = clamp(this.age / cfg.duration, 0, 1);
      const targetAngle = cfg.side * Math.PI * 0.49;
      let angle = 0;
      let hit = false;
      if (u < 0.16) {
        // Brief stagger & knees buckling before losing balance
        const k = u / 0.16;
        angle = Math.sin(k * Math.PI) * cfg.side * 0.08;
      } else if (u < 0.72) {
        // Heavy gravity-accelerated roll onto its side
        const k = (u - 0.16) / 0.56;
        angle = targetAngle * k * k;
      } else {
        // Ground slam bounce & heavy settle flat on the turf
        if (!cfg.bounced) {
          cfg.bounced = true;
          hit = true;
        }
        const k = (u - 0.72) / 0.28;
        const bounce = Math.sin(k * Math.PI) * (1 - k * 0.55) * 0.095;
        angle = targetAngle * (1 - bounce);
      }
      cfg.rollQuat.setFromAxisAngle(cfg.axisZ, angle);
      this.object.quaternion.copy(cfg.startQuat).multiply(cfg.rollQuat);
      const frac = Math.min(1, Math.abs(angle) / (Math.PI * 0.49));
      const slideFrac = u < 0.16 ? 0 : Math.min(1, (u - 0.16) / 0.56);
      this.object.position.copy(cfg.startPos).addScaledVector(cfg.slide, slideFrac * slideFrac);
      // Raise origin smoothly to restY as it rotates 90° so the belly/side sits flush on the ground!
      this.object.position.y = cfg.startPos.y + cfg.restY * Math.sin(frac * Math.PI * 0.5);
      if (u >= 1) {
        cfg.rollQuat.setFromAxisAngle(cfg.axisZ, targetAngle);
        this.object.quaternion.copy(cfg.startQuat).multiply(cfg.rollQuat);
        this.object.position.y = cfg.startPos.y + cfg.restY;
        this.sleep = true;
      }
      return hit;
    }
    const count = Math.ceil(t / dt);
    let hit = false;
    for (let i = 0; i < count; i++) {
      const step = t / count;
      const o = this.object;
      this.age += step;
      this.velocity.y -= 9.81 * step;
      const center = tmp.copy(this.localCenter).applyQuaternion(o.quaternion).add(o.position).addScaledVector(this.velocity, step);
      if (this.spin.lengthSq() > .0001) o.quaternion.premultiply(world.setFromAxisAngle(up.copy(this.spin).normalize(), this.spin.length() * step)).normalize();
      let depth = 0;
      for (const corner of this.corners) {
        const arm = delta.copy(corner).applyQuaternion(o.quaternion);
        if (center.y + arm.y >= .009) continue;
        depth = Math.max(depth, .009 - center.y - arm.y);
        const vy = this.velocity.y + this.spin.z * arm.x - this.spin.x * arm.z;
        if (vy >= 0) continue;
        const impulse = -vy * (vy < -1.4 ? 1.22 : 1) / (1 + this.inertia * (arm.x * arm.x + arm.z * arm.z));
        this.velocity.y += impulse;
        this.spin.addScaledVector(forward.crossVectors(arm, Y), this.inertia * impulse);
        hit ||= vy < -2.1;
      }
      if (depth > 0) {
        center.y += depth;
        this.velocity.x *= .87;
        this.velocity.z *= .87;
        this.spin.multiplyScalar(.965);
        this.contactTime += step;
        if (this.age > 5 || (this.contactTime > .42 && this.spin.lengthSq() < .65 && this.velocity.lengthSq() < .046)) this.sleep = true;
      }
      o.position.copy(center).sub(delta.copy(this.localCenter).applyQuaternion(o.quaternion));
      o.position.x = clamp(o.position.x, -28, 28);
      o.position.z = clamp(o.position.z, -28, 28);
    }
    return hit;
  }
}