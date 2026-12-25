import { Euler, type Object3D, type Quaternion, type Vector3 } from 'three';
import { projectileLengths } from './armory';
import { clamp, DOWN, q, smooth, vec, Y, Z } from './contact';
import { lengths, type Model, type Side, SIDES, sign } from './model';
import { SHOTS, WEAPONS, type Gear, type Projectile, type Swing, type Weapon, type Zone } from './units';
import type { Soldier } from './Soldier';

export type AnimName = 'idle' | 'walk' | 'run' | 'attack' | 'block' | 'hit' | 'cheer' | 'stance';
export type Clip = Exclude<AnimName, 'stance'> | 'die';
export interface Attack {
  kind: Swing | Projectile;
  t: number;
  side: Side;
  gear: Gear;
  charge: number;
  aimY: number;
  aimX: number;
  contacted: Set<number>;
  released: boolean;
  drew?: boolean;
  reloaded?: boolean;
}

const PI = Math.PI;
const v0 = vec(), v1 = vec(), v2 = vec(), v3 = vec();
const pitch = new Euler();
const qa = q(), qb = q(), qc = q();

function solve(upper: Object3D, lower: Object3D, end: Object3D, parent: Vector3, rotation: Quaternion,
  target: Vector3, poleX: number, poleY: number, poleZ: number, a: number, b: number, endRotation: Quaternion) {
  const shoulder = v0.copy(upper.position).applyQuaternion(rotation).add(parent);
  const dir = v1.subVectors(target, shoulder);
  const d = clamp(dir.length(), .036, a + b - .0001);
  dir.normalize();
  const offset = (d * d + a * a - b * b) / (2 * d);
  const height = Math.sqrt(Math.max(0, a * a - offset * offset));
  const first = v2.set(poleX, poleY, poleZ);
  first.addScaledVector(dir, -first.dot(dir)).setLength(height).addScaledVector(dir, offset);
  const second = v3.copy(dir).multiplyScalar(d).sub(first);
  qa.setFromUnitVectors(DOWN, first.normalize());
  qb.setFromUnitVectors(DOWN, second.normalize());
  upper.quaternion.copy(qc.copy(rotation).invert().multiply(qa));
  lower.quaternion.copy(qc.copy(qa).invert().multiply(qb));
  end.quaternion.copy(qc.copy(qb).invert().multiply(endRotation));
}

function place(g: Object3D, dir: Vector3, twist: number, slide: number, t: number, along = Y) {
  qa.setFromUnitVectors(along, dir.normalize());
  qa.multiply(qb.setFromAxisAngle(along, twist));
  g.quaternion.slerp(qa, t);
  g.position.lerp(v0.copy(along).multiplyScalar(slide).applyQuaternion(g.quaternion), t);
}

function easeBetween(v: number, a: number, b: number) {
  return a + (b - a) * v;
}

const bowStart = vec();
function drawString(m: Model, crossbow: boolean, amount: number) {
  if (!m.ammo) return;
  const nock = v0.set(0, crossbow ? .04 : .056, crossbow ? .416 - amount * .309 : -.174 - amount * .425);
  m.ammo.position.copy(nock);
  m.ammo.position.z += projectileLengths[crossbow ? 'bolt' : 'arrow'];
  m.strings.forEach((segment, i) => {
    const s = i === 0 ? -1 : 1;
    const start = crossbow ? bowStart.set(.506 * s, .036, .427) : bowStart.set(0, .71 * s, -.161);
    segment.scale.y = start.distanceTo(nock);
    segment.position.lerpVectors(start, nock, .5);
    segment.quaternion.setFromUnitVectors(Y, v1.subVectors(start, nock).normalize());
  });
}

function arc(t: number, a: number, b: number) {
  return Math.sin(clamp((t - a) / (b - a)) * PI);
}

export class Motion {
  private torsoPos = vec();
  private torsoRot = q();
  private hands = { R: vec(), L: vec() };
  private targets = { R: vec(), L: vec() };
  private facing = q();
  private axis = vec();
  private phase = .01;
  private loop = 0;
  private initialized = false;
  private pulse = { zone: 'torso' as Zone, age: 1, side: 0, forward: 0, strength: 0 };
  private smoothedGuard = 0;
  private direction = vec();

  react(s: Soldier, zone: Zone, direction: Vector3, strength: number) {
    const { x, z } = this.direction.copy(direction).applyQuaternion(qa.copy(s.root.quaternion).invert());
    this.pulse = { zone, age: 0, side: x, forward: z, strength: clamp(strength, .14, 1.64) };
  }

  update(s: Soldier, dt: number) {
    const m = s.model;
    const time = s.time, step = this.initialized ? 1 - Math.exp(-dt * 23) : 1;
    const fast = this.initialized ? 1 - Math.exp(-dt * 44) : 1;
    this.initialized = true;
    const a = s.attack;
    const p = a?.t ?? 0;
    const wind = smooth(.02, .34, p) * (1 - smooth(.34, .533, p));
    const drive = smooth(.337, .558, p) * (1 - smooth(.647, 1, p));
    const arcT = smooth(.31, .661, p);
    const wave = Math.sin(time * 2.42);
    const { R, L } = this.targets;
    const active = s.gear;
    const spec: Weapon = WEAPONS[active];
    const attackHand = a?.side ?? 'R';
    const primary = attackHand === 'R' ? R : L;
    const reach = spec.tip;
    const guarded = s.guarding || s.anim === 'block';
    const idle = s.anim === 'idle' || (s.anim === 'walk' && s.manual !== null);
    const moving = s.anim === 'walk' || s.anim === 'run';
    const running = s.anim === 'run';
    const celebrant = s.anim === 'cheer';
    const aim = a?.aimY ?? 1.317;
    const down = a ? clamp((.84 - aim) * 1.6) : 0;
    const pulse = this.pulse;
    pulse.age += dt;
    const flinch = Math.sin(19 * pulse.age) * Math.exp(-5.78 * pulse.age) * pulse.strength;
    const whip = Math.sin(20 * Math.max(0, pulse.age - .048)) * Math.exp(-5.8 * pulse.age) * pulse.strength;
    const weight = this.smoothedGuard += ((guarded ? 1 : 0) - this.smoothedGuard) * step;
    const stride = moving ? (running ? 1 : .68) : 0;
    const travel = Math.max(.15, s.velocity.length() / s.spec.scale);
    const manual = s.manual !== null;
    this.phase += dt * (s.fallen ? 3.2 : !moving ? 0 : manual ? (running ? 11.6 : 6.8) : Math.max(4.05, travel * (running ? 3.26 : 4.03)));
    const march = Math.sin(this.phase), lift = Math.cos(this.phase);
    const lean = (idle || celebrant ? 0 : .082) + (running ? .212 : 0);
    const thrust = a && !(a.kind in SHOTS) ? drive : 0;
    let squat = idle ? 0 : .068;
    squat += thrust * .058 + down * (.167 * wind + .291 * drive);
    let turn = !idle && spec.twoHands ? .156 : 0;
    let bend = lean - .012 * wave;
    let tilt = 0, slide = 0, twist = 0;
    const large = active === 'dane' || active === 'maul' || active === 'halberd' || active === 'labrys' || active === 'club' || active === 'stoneClub' || active === 'holyHammer' || active === 'hellBlade' || active === 'royalSword' || active === 'scythe';
    const pole = active === 'spear' || active === 'dory' || active === 'trident' || active === 'lance' || active === 'tusk' || active === 'valkyrieSpear' || active === 'pitchfork';
    const axe = active === 'viking' || active === 'twin' || active === 'dwarfAxe' || large;
    const dir = this.axis;
    const showWeapon = s.held;
    const throwJavelin = a?.kind === 'pilum' || a?.kind === 'shuriken';
    const twoHand = s.hasHand('L') && !!spec.twoHands && !spec.projectile;
    const bash = a?.kind === 'bash';
    const inSwing = !!a && !bash && !spec.projectile && !throwJavelin;

    // Animate Mounts (Horses, War Elephants & Fire-Breathing Dragons!)
    if (m.mount && !s.mountDead) {
      const mnt = m.mount;
      const wild = s.rampaging;
      const wildShake = wild ? Math.sin(time * 13.5) * .26 : 0;
      const wildThrash = wild ? Math.cos(time * 9.5) * .22 : 0;
      const hasPart = (obj?: Object3D | null) => !!obj && obj.parent && obj.parent !== s.world.scene;
      if (mnt.kind === 'dragon') {
        const flapFreq = moving ? 6.2 : a ? 8.2 : 3.2;
        const flap = Math.sin(time * flapFreq) * (moving ? .58 : a ? .65 : .36);
        const strideAmp = stride * .45;
        if (hasPart(mnt.legs[0])) mnt.legs[0].rotation.x = Math.sin(this.phase) * strideAmp;
        if (hasPart(mnt.legs[1])) mnt.legs[1].rotation.x = Math.sin(this.phase + PI) * strideAmp;
        if (hasPart(mnt.legs[2])) mnt.legs[2].rotation.x = Math.sin(this.phase + PI) * strideAmp;
        if (hasPart(mnt.legs[3])) mnt.legs[3].rotation.x = Math.sin(this.phase) * strideAmp;
        const canFly = hasPart(mnt.wings?.[0]) && hasPart(mnt.wings?.[1]);
        mnt.group.position.y = canFly ? ((moving ? .32 : .14) + Math.sin(time * flapFreq - .5) * .12) : 0;
        if (hasPart(mnt.head)) {
          mnt.head.rotation.x = Math.sin(time * 2.1) * .08 - (a ? .22 * wind - .18 * drive : 0);
          mnt.head.rotation.y = Math.sin(time * 1.4) * .1;
          if (mnt.jaw && hasPart(mnt.jaw)) {
            mnt.jaw.rotation.x = .08 + Math.max(0, Math.sin(time * 2.2)) * .08 + (a ? .58 * smooth(.1, .6, p) * (1 - smooth(.72, 1, p)) : 0);
          }
        }
        if (mnt.wings) {
          if (hasPart(mnt.wings[0])) { mnt.wings[0].rotation.z = -.25 - flap; mnt.wings[0].rotation.y = .15 + flap * .25; }
          if (hasPart(mnt.wings[1])) { mnt.wings[1].rotation.z = .25 + flap; mnt.wings[1].rotation.y = -.15 - flap * .25; }
        }
        if (mnt.tail && hasPart(mnt.tail)) {
          mnt.tail.rotation.y = Math.sin(time * 3.1) * .32;
          mnt.tail.rotation.x = Math.sin(time * 1.9) * .08;
        }
      } else if (mnt.kind === 'bear' || mnt.kind === 'lion' || mnt.kind === 'sabertooth' || mnt.kind === 'wolf') {
        const isCat = mnt.kind === 'lion' || mnt.kind === 'sabertooth';
        const isWolf = mnt.kind === 'wolf';
        const gallop = stride * (isWolf ? .88 : isCat ? .78 : .56);
        const swipe = a ? Math.sin(clamp((p - .12) / .65) * PI) : 0;
        if (hasPart(mnt.legs[0])) mnt.legs[0].rotation.x = Math.sin(this.phase) * gallop - swipe * (mnt.kind === 'bear' ? 1.15 : .85);
        if (hasPart(mnt.legs[1])) mnt.legs[1].rotation.x = Math.sin(this.phase + (isCat || isWolf ? .55 : PI)) * gallop - swipe * (mnt.kind === 'bear' ? .95 : .55);
        if (hasPart(mnt.legs[2])) mnt.legs[2].rotation.x = Math.sin(this.phase + PI) * gallop;
        if (hasPart(mnt.legs[3])) mnt.legs[3].rotation.x = Math.sin(this.phase + (isCat || isWolf ? PI + .55 : 0)) * gallop;
        mnt.group.position.y = Math.abs(Math.sin(this.phase)) * (isWolf ? .14 : isCat ? .12 : .06) * stride + swipe * .14;
        mnt.group.rotation.x = Math.sin(this.phase) * .08 * stride - (a ? .28 * wind - .24 * drive : 0);
        if (hasPart(mnt.head)) {
          mnt.head.rotation.x = Math.sin(time * 2.6) * .07 - (a ? .3 * wind - .36 * drive : 0);
          mnt.head.rotation.y = Math.sin(time * 1.9) * .12;
          if (mnt.jaw && hasPart(mnt.jaw)) {
            mnt.jaw.rotation.x = .08 + Math.max(0, Math.sin(time * 2.8)) * .08 + swipe * .58;
          }
        }
        if (mnt.tail && hasPart(mnt.tail)) {
          mnt.tail.rotation.y = Math.sin(time * (isWolf ? 6.5 : 3.4)) * (isWolf ? .45 : .3);
        }
      } else {
        const gallop = (wild ? Math.max(.85, stride * 1.25) : stride) * (mnt.kind === 'horse' ? .68 : .38);
        if (hasPart(mnt.legs[0])) mnt.legs[0].rotation.x = Math.sin(this.phase) * gallop;
        if (hasPart(mnt.legs[1])) mnt.legs[1].rotation.x = Math.sin(this.phase + (mnt.kind === 'horse' ? .7 : PI)) * gallop;
        if (hasPart(mnt.legs[2])) mnt.legs[2].rotation.x = Math.sin(this.phase + PI) * gallop;
        if (hasPart(mnt.legs[3])) mnt.legs[3].rotation.x = Math.sin(this.phase + (mnt.kind === 'horse' ? PI + .7 : 0)) * gallop;
        mnt.group.position.y = Math.abs(Math.sin(this.phase)) * (mnt.kind === 'horse' ? .09 : .05) * (wild ? 1.35 : stride);
        mnt.group.rotation.x = Math.sin(this.phase) * .055 * (wild ? 1.4 : stride) - (mnt.kind === 'elephant' && a ? .14 * wind - .2 * drive : 0) + wildThrash * .25;
        mnt.group.rotation.z = wild ? Math.sin(time * 7.2) * .065 : 0;
        if (hasPart(mnt.head)) {
          mnt.head.rotation.x = Math.sin(time * 2.2) * .06 - .15 * stride * Math.cos(this.phase) - (a ? .36 * wind - .52 * drive : 0) + wildThrash * .6;
          mnt.head.rotation.y = wildShake;
          if (mnt.trunk && hasPart(mnt.trunk)) {
            mnt.trunk.rotation.x = Math.sin(time * (wild ? 7.5 : 2.8)) * (wild ? .42 : .18) - (a ? .65 * wind - .85 * drive : 0);
            mnt.trunk.rotation.z = Math.sin(time * (wild ? 9.1 : 1.9)) * (wild ? .38 : .14);
          }
          if (mnt.ears) {
            if (hasPart(mnt.ears[0])) mnt.ears[0].rotation.y = -.28 - Math.sin(time * (wild ? 8.5 : 3.4)) * (wild ? .38 : .18) - (a ? .3 * drive : 0);
            if (hasPart(mnt.ears[1])) mnt.ears[1].rotation.y = .28 + Math.sin(time * (wild ? 8.5 : 3.4)) * (wild ? .38 : .18) + (a ? .3 * drive : 0);
          }
        }
      }
      // If rider was killed & detached (or pure dragon), skip humanoid rider IK!
      if (s.riderDead || mnt.kind === 'dragon') {
        if (moving && this.loop !== Math.floor((this.phase + PI / 2) / PI)) {
          this.loop = Math.floor((this.phase + PI / 2) / PI);
          s.footstep(s.root.position.clone(), running || wild);
        }
        return;
      }
    }

    // Animate Valkyrie & Demon Back Wings (Polish Winged Hussar keeps stately rigid eagle frames!)
    if (m.wings) {
      if (s.type === 'hussar') {
        const shiver = Math.sin(time * 8) * .025;
        m.wings[0].rotation.y = -.08 - shiver;
        m.wings[1].rotation.y = .08 + shiver;
        m.wings[0].rotation.z = -.04;
        m.wings[1].rotation.z = .04;
      } else {
        const flapRate = running ? 9.5 : moving ? 6.2 : 3.2;
        const flapAmp = running ? .48 : moving ? .32 : .16;
        const wBeat = Math.sin(time * flapRate) * flapAmp;
        m.wings[0].rotation.y = -.22 - wBeat;
        m.wings[1].rotation.y = .22 + wBeat;
        m.wings[0].rotation.z = -.08 - wBeat * .35;
        m.wings[1].rotation.z = .08 + wBeat * .35;
      }
    }

    // Animate Siege Engines (Catapult arm, Cannon recoil, rolling wheels!)
    if (m.siege) {
      const sg = m.siege;
      if (moving) {
        for (const w of sg.wheels) w.rotation.x += dt * travel * 1.9;
      }
      if (sg.arm) {
        const fire = SHOTS.boulder.release;
        const swing = a?.kind === 'boulder'
          ? (sg.kind === 'trebuchet'
            // Authentic counterweight trebuchet: negative windup hoists ballast box high, positive throw drops ballast box straight DOWN and whips boulder UP & FORWARD!
            ? (p < fire * .65 ? -smooth(0, fire * .65, p) * .48 : -.48 + smooth(fire * .65, fire + .18, p) * 1.85 - smooth(fire + .35, 1, p) * 1.37)
            : (p < fire ? -smooth(0, fire * .7, p) * .35 : -.35 + smooth(fire, fire + .18, p) * 1.45 - smooth(fire + .25, 1, p) * 1.1))
          : 0;
        sg.arm.rotation.x = swing;
      }
      if (sg.barrel) {
        if (sg.kind === 'batteringRam') {
          const ram = a ? Math.sin(clamp((p - .16) / .64) * PI) : 0;
          sg.barrel.position.z = ram * 1.12 - (a && p < .18 ? smooth(0, .18, p) * .48 : 0);
        } else if (sg.kind === 'hwacha') {
          const recoil = a?.kind === 'fireball' ? arc(p, SHOTS.fireball.release, SHOTS.fireball.release + .22) : 0;
          sg.barrel.position.z = .1 - recoil * .16;
        } else if (sg.kind === 'nestOfBees') {
          const recoil = a?.kind === 'fireball' ? arc(p, SHOTS.fireball.release, SHOTS.fireball.release + .2) : 0;
          sg.barrel.position.z = .12 - recoil * .16;
        } else if (sg.kind === 'organGun') {
          const recoil = a?.kind === 'ball' ? arc(p, SHOTS.ball.release, SHOTS.ball.release + .24) : 0;
          sg.barrel.position.z = .15 - recoil * .26;
        } else if (sg.kind === 'greekFire') {
          const jet = a?.kind === 'flame' ? .07 * Math.sin(time * 36) : 0;
          sg.barrel.position.z = .15 - jet;
        } else if (sg.kind === 'mortar') {
          const recoil = a?.kind === 'grenade' ? arc(p, SHOTS.grenade.release, SHOTS.grenade.release + .26) : 0;
          sg.barrel.position.y = .78 - recoil * .18;
          sg.barrel.position.z = .02 - recoil * .14;
        } else {
          const fire = SHOTS.cannonball.release;
          const recoil = a?.kind === 'cannonball' ? arc(p, fire, fire + .28) : 0;
          sg.barrel.position.z = .15 - recoil * (sg.kind === 'bombard' ? .46 : .32);
          sg.barrel.rotation.x = -recoil * (sg.kind === 'bombard' ? .18 : .12);
        }
      }
    }

    L.set(.387 + .009 * wave, .948 - .009 * wave, .076 - .216 * march * stride);
    R.set(-.398, .957, .088 + .187 * march * stride);
    dir.set(-.381, .941, .253);
    if (pole) {
      if (idle) {
        R.set(-.473, 1.185 + .006 * wave, .338);
        slide = 1.024 - R.y;
        dir.set(-.069 + .007 * wave, 1, -.02);
      } else {
        R.set(-.275, 1.187 - squat, .092);
        slide = -.19;
        dir.set(.207, guarded ? .672 : active === 'lance' ? .06 : .187, 1);
      }
    } else if (large) {
      R.set(-.432, 1.043, .281);
      dir.set(-.16, 1, .251);
      if (!idle) {
        R.set(-.235, 1.211 - squat, .316);
        dir.set(.494, .671, .549);
      }
    } else if (!idle && !spec.projectile) {
      R.set(-.361 + weight * .174, 1.187 + .224 * weight, .426);
      L.set(.368, 1.26, .34);
      dir.set(-.188 + weight * .898, .619, .779 - weight * .641);
      if (active === 'katana' || active === 'ninjato') {
        R.set(-.088, 1.223, .424);
        dir.set(-.047 + weight * .894, .28 + weight * .39, .902 - weight * .79);
      }
    }
    if (axe) twist = PI;
    if ((active === 'twin' || active === 'claws' || active === 'zombieClaws') && idle) L.set(.445, 1, .211);
    if (s.type === 'zombie' && !a) {
      // Hunched shambling undead arms stretched forward!
      R.set(-.26, 1.38 + .05 * march, .54);
      L.set(.26, 1.36 - .05 * march, .56);
      bend += .24;
    }

    if (inSwing) {
      const side = sign(a.side);
      const sideAim = a.aimX;
      const recover = (1 - smooth(.66, 1, p)) * smooth(.026, .327, p);
      const force = a.kind === 'punch' ? .667 : 1;
      const y = clamp(aim * .75 + .337, .826, 1.696);
      const z = .65;
      const handX = .085 * side + sideAim * .45;
      const swingPose = v0;
      const swingDir = v1;
      if (a.kind === 'thrust' || a.kind === 'punch') {
        swingPose.set(easeBetween(arcT, side * .408, handX), y + .094 * wind, easeBetween(arcT, -.137, z));
        swingDir.set((sideAim - handX) * .86 - side * .216 * (1 - arcT), (aim - y) / Math.max(.35, reach) - .03, 1);
        if (pole) slide = easeBetween(recover, slide, -.474 + .611 * arcT);
        if (a.kind === 'punch') swingPose.y = clamp(aim, 1.079, 1.69);
        if (active === 'halberd') twist = PI;
      } else if (a.kind === 'cut') {
        const angle = easeBetween(arcT, 1.56, -1.226) * side;
        swingPose.set(.497 * Math.sin(angle) + side * .057, y + .089 * (1 - arcT), .597 * Math.cos(angle) + .07);
        swingDir.set(Math.sin(angle), (aim - y) / Math.max(.437, reach) + .13 - arcT * .28, Math.cos(angle));
        twist = side > 0 ? PI : 0;
        tilt += .079 * side * wind;
      } else {
        const angle = easeBetween(arcT, 2.047, -.846 - down * .407);
        swingPose.set(easeBetween(arcT, side * .374, handX), 1.369 + .587 * Math.sin(angle), .179 + .449 * Math.cos(angle));
        swingDir.set((sideAim - handX) * .61, Math.sin(angle), Math.cos(angle));
        twist = PI / 2;
        bend += .113 * drive;
      }
      primary.lerp(swingPose, recover);
      dir.lerp(swingDir.normalize(), recover);
      turn += side * (.547 * wind - .538 * drive) * force;
      bend += -.162 * wind + (.231 + .391 * down) * drive;
      if (!s.offhand && !twoHand) L.set(.44, 1.142, -.05 - .23 * drive);
    }

    if (s.shield) {
      const amount = Math.max(weight, bash ? drive : 0);
      L.set(.432 - amount * .344, 1.125 + amount * .237, .279 + amount * .347 - .148 * (bash ? wind : 0));
      if (bash) { bend += .182 * drive; turn -= .457 * drive; }
      place(s.shield, v0.set(.535 - amount * .537, -.049 - amount * .064, 1), -.094, .094, fast, Z);
    }

    if (throwJavelin && m.pilum) {
      const extend = smooth(.334, .576, p);
      R.set(-.298, 1.646 + .302 * wind - .254 * drive, -.464 + 1.112 * extend);
      turn += -.511 * wind + .521 * drive;
      bend += -.17 * wind + .213 * drive;
      place(m.pilum, v0.set(0, .186 + .283 * wind, 1), 0, .957, fast, Z);
    } else if (showWeapon && !spec.projectile) {
      if (celebrant) dir.set(-.4, 1, 0);
      if ((s.type === 'berserker' || s.type === 'werewolf' || s.type === 'zombie') && attackHand === 'L' && s.offhand) {
        place(s.offhand, dir, twist, slide, fast);
        if (s.mainHand) place(s.mainHand, v0.set(-.34, .77, .369), PI, 0, step);
      } else {
        place(showWeapon, dir, twist, slide, fast);
        if ((active === 'twin' || active === 'claws' || active === 'zombieClaws') && s.offhand !== showWeapon && s.offhand) place(s.offhand, v0.set(.398, .977, .318), 0, 0, step);
      }
      if (twoHand && !idle && !celebrant) {
        const offset = pole ? .355 : active === 'katana' ? -.139 : .241;
        L.copy(R).addScaledVector(v0.copy(Y).applyQuaternion(showWeapon.quaternion), offset);
      }
    }
    if (m.pilum?.parent === m.R.hand) m.pilum.visible = throwJavelin && !a.released;
    if (m.main.parent === m.R.hand || m.main.parent === m.L.hand) m.main.visible = !!s.mainHand && !throwJavelin && !s.backupDrawn;
    if (m.backup?.parent === m.R.hand) m.backup.visible = s.backupDrawn;

    if (spec.projectile && showWeapon) {
      const shot = spec.projectile;
      const fire = SHOTS[shot].release;
      const shooting = a?.kind === shot;
      const raise = shooting ? smooth(0, fire * .684, p) * (1 - smooth(fire + .092, Math.min(1, fire + .319), p)) : weight * .718;
      const recoil = shooting ? arc(p, fire, fire + .121) : 0;
      const reload = shooting ? arc(p, Math.min(.92, fire + .105), 1) : 0;
      const theta = s.pitch;
      turn += raise * -.4;
      if (shot === 'arrow') {
        L.set(.427 - .367 * raise, 1.066 + .437 * raise, .287 + .391 * raise);
        const draw = shooting ? smooth(.069, fire - .055, p) * (1 - smooth(fire, fire + .052, p)) : 0;
        showWeapon.quaternion.slerp(qa.setFromEuler(pitch.set(-theta * raise + .12 * (1 - raise), .864 * (1 - raise), .11 - .044 * raise)), fast);
        drawString(m, false, draw);
        if (shooting || guarded) R.set(-.266 + .271 * draw, 1.207 + .366 * raise - .089 * draw, .399 - .303 * draw - .251 * recoil);
      } else if (shot === 'fireball' || shot === 'hex') {
        // Wizard / Witch raises enchanted staff and thrusts it forward to cast!
        R.set(-.32 + raise * .14, 1.15 + raise * .42, .32 + raise * .38 - recoil * .16);
        L.set(.34 - raise * .12, 1.08 + raise * .35, .28 + raise * .25);
        place(showWeapon, v0.set(-.12, 1 - raise * .62, .22 + raise * .88), 0, 0, fast);
      } else if (shot === 'boulder' || shot === 'harpoon' || shot === 'cannonball') {
        // Siege operator holds torch / levers ready beside machine
        R.set(-.34, 1.2 + raise * .32, .25 + raise * .28);
        place(showWeapon, v0.set(0, 1, .3 + raise * .7), 0, 0, fast);
      } else if (active === 'revolver' || active === 'officerPistol') {
        // One-handed gunslinger / general officer pistol aim!
        R.set(-.26 + raise * .12, 1.06 + raise * .38, .28 + raise * .34 - recoil * .14);
        showWeapon.quaternion.slerp(qa.setFromEuler(pitch.set(-theta * raise - .45 * (1 - raise) - .35 * recoil, .4 * (1 - raise), 0, 'YXZ')), fast);
        L.set(.38, .96, .16);
      } else if (shot === 'dragonFlame') {
        // Dragon breaths fire from its jaws (handled in m.mount)
      } else {
        const firearm = shot === 'ball' || shot === 'bullet' || shot === 'plasma';
        R.set(-.298 + raise * .157, 1.051 + raise * .42, .294 - .089 * raise - recoil * .142);
        showWeapon.quaternion.slerp(qa.setFromEuler(pitch.set(-theta * raise - .644 * (1 - raise) - .204 * recoil - (shot === 'ball' ? .559 * reload : 0), .745 * (1 - raise), 0, 'YXZ')), fast);
        L.copy(R).addScaledVector(v1.copy(Z).applyQuaternion(showWeapon.quaternion), .46 + Math.sin(reload * 4) * .152);
        if (shot === 'ball') {
          L.y += .039;
          L.addScaledVector(v1, reload * (.296 + .194 * Math.sin(23 * p)));
        }
        bend -= recoil * .17;
        if (!firearm) drawString(m, true, p < fire || p > .864 ? 1 : smooth(.611, .864, p));
      }
      if (m.ammo) m.ammo.visible = shooting && (p < fire || p > .921);
    }

    if (celebrant) {
      const cheer = Math.sin(time * 7.95);
      R.set(-.517, 2.044 + cheer * .13, .162);
      L.set(.546, 2.006 - cheer * .131, .203);
      tilt += .113 * cheer;
      bend -= .13;
      squat = -.104 * Math.abs(Math.sin(time * 4.97));
    }
    if (active === 'fists' && !a && !celebrant && !idle) {
      R.set(-.219, 1.489, .374);
      L.set(.212, 1.43, .41);
    }
    const stagger = s.knockTime > 0 ? smooth(0, .347, s.knockTime) * smooth(1.39, .958, s.knockTime) : 0;
    const fall = s.fallen ? smooth(0, .68, s.fallTime) : stagger;
    if (s.fallen) {
      R.set(-.281, 2.024 + .201 * march, .227);
      L.set(.281, 2.024 - .201 * march, .227);
      bend = -.127;
      turn = .093 * march;
      squat = .073;
    } else if (stagger) {
      R.lerp(v1.set(-.731, 1.232, .327), fall);
      L.lerp(v1.set(.731, 1.232, .327), fall);
    }
    const limping = s.limp;
    if (limping) {
      tilt -= sign(limping) * .131;
      squat += .077 * Math.max(0, march * sign(limping));
    }
    tilt += .037 * stride * march - pulse.side * flinch * .441;
    bend += flinch * pulse.forward * .61;
    turn += flinch * (pulse.zone.endsWith('R') ? 1 : -1) * .34;
    squat += Math.abs(flinch) * .072 + stride * (.036 + .037 * Math.abs(march));
    const specialStride = s.fallen ? .07 : stride;
    const ridingHorse = !s.mountDead && m.mount?.kind === 'horse';
    const hipsY = (ridingHorse ? .64 : 1.022) - (ridingHorse ? 0 : squat) + .002 * wave;
    m.body.position.set(limping ? -.091 * sign(limping) : 0, .252 * fall, .185 * thrust * (1 - fall));
    m.body.rotation.x = fall * (s.fallen ? 1.535 : s.knockSign * 1.468);
    m.hips.position.y += (hipsY - m.hips.position.y) * step;
    m.hips.rotation.y = -.047 * march * stride + .13 * turn;
    m.spine.quaternion.slerp(qa.setFromEuler(pitch.set(bend, turn + .072 * march * stride, tilt, 'YXZ')), step);
    const dizzy = s.hurt('head') ? .174 * Math.sin(time * 3.2) : 0;
    const headHit = pulse.zone === 'head' ? 1.36 : .42;
    m.neck.rotation.set(-.621 * bend + .017 * wave + headHit * whip * pulse.forward - (s.fallen ? .716 : 0), -.824 * turn + (idle ? .047 * Math.sin(time * .907) : 0), -.5 * tilt + dizzy - headHit * pulse.side * whip, 'YXZ');
    m.tuft.rotation.x = .052 * Math.cos(time * 2.42) + .279 * stride * lift - whip;
    m.cape.rotation.x = (.052 + .35 * stride + .05 * Math.sin(3 * time)) * (1 - fall);
    m.cape.rotation.z = .055 * Math.sin(time * 3.29);
    m.pupils.position.set(.006 * Math.sin(time * 1.215) + flinch * .011, -.012 * whip, 0);
    m.eyes.scale.y = 1 - .299 * arc(time % 5.1, 3.51, 3.669) - .47 * Math.abs(flinch);
    this.torsoPos.copy(m.spine.position).applyQuaternion(m.hips.quaternion).add(m.hips.position);
    this.torsoRot.multiplyQuaternions(m.hips.quaternion, m.spine.quaternion);
    this.direction.copy(s.velocity).applyQuaternion(qa.copy(s.root.quaternion).invert()).normalize();
    if (manual || this.direction.lengthSq() < .001) this.direction.copy(Z);

    for (const side of SIDES) {
      const k = sign(side), limb = m[side];
      const arm = `arm${side}` as const, fore = `fore${side}` as const;
      if (!s.missing(arm)) {
        if (!s.missing(fore)) {
          const tgt = this.targets[side];
          if (ridingHorse) tgt.y -= .32;
          if (pulse.zone === arm || pulse.zone === fore) {
            tgt.x += k * Math.abs(flinch) * .307;
            tgt.y += .23 * whip;
            tgt.z += .37 * pulse.forward * flinch;
          }
          if (s.hurt(arm) || s.hurt(fore)) tgt.y -= .098;
          this.hands[side].lerp(tgt, a ? fast : step);
          this.facing.identity();
          solve(limb.shoulder, limb.elbow, limb.hand, this.torsoPos, this.torsoRot, this.hands[side], k * .53, -.86, -.88, lengths.upper, lengths.lower, this.facing);
        } else limb.shoulder.rotation.set(-.074 * wave, 0, k * (.173 + Math.abs(flinch) * .638));
      }
      if (s.missing(`leg${side}`)) continue;
      if (s.missing(`shin${side}`)) {
        limb.hip.rotation.set(-.527 + .181 * march, 0, k * .18);
        continue;
      }
      const foot = this.targets[side];
      if (ridingHorse) {
        // Seated astride the horse saddle in stirrups
        foot.set(k * .34, .05, .08);
        this.facing.setFromEuler(pitch.set(.2, k * .25, 0));
      } else {
        const standing = idle || celebrant ? 0 : .127;
        const soft = limping === side ? .484 : 1;
        const travelZ = march * k * (running ? .369 : .345) * specialStride * soft;
        const stepY = Math.max(0, k * lift) * specialStride * (running ? .313 : .143);
        const hurt = pulse.zone === `leg${side}` || pulse.zone === `shin${side}`;
        foot.x = k * (.149 + standing * .365) + this.direction.x * travelZ;
        foot.y = .095 + stepY + (hurt ? Math.abs(flinch) * .204 : 0);
        foot.z = k * (.027 + standing) + this.direction.z * travelZ - .12 * thrust;
        if (s.fallen) foot.z = -.091 - .073 * k * lift;
        this.facing.setFromEuler(pitch.set(stepY * 1.51, k * .236, 0));
      }
      solve(limb.hip, limb.knee, limb.foot, m.hips.position, m.hips.quaternion, foot, k * .25, 0, 1, lengths.thigh, lengths.shin, this.facing);
    }
    if (moving && !s.fallen && this.loop !== Math.floor((this.phase + PI / 2) / PI)) {
      this.loop = Math.floor((this.phase + PI / 2) / PI);
      const limb = m[this.loop % 2 ? 'L' : 'R'];
      s.footstep(limb.foot.getWorldPosition(v0), running);
    }
  }
}