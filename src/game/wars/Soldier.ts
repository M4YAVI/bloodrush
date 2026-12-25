import * as THREE from 'three';
import { cast, clamp, hitBoxes, type Intersection, q, random, vec, Y, Z } from './contact';
import { type Attack, type AnimName, Motion } from './motion';
import { createModel, type Model, type Side, SIDES, sign } from './model';
import { ink, ivory, matte, part, silver } from './forge';
import { Ragdoll } from './physics';
import {
  type DamageType, type Gear, isBeastMount, isMountZone, MOUNT_ZONE_NAMES, type MountZone,
  type Projectile, SHOTS, type SoundKind, type Team, type UnitSpec,
  type UnitType, UNIT_SPECS, type Weapon, WEAPONS, type Zone, ZONE_NAMES, ZONES,
} from './units';

export type BloodTone = 'red' | 'green' | 'zombie' | 'demon';

export type Burst =
  | 'dust' | 'step' | 'spark' | 'smoke' | 'splinter'
  | 'blood' | 'bloodMist' | 'bloodGreen' | 'bloodZombie' | 'bloodDemon' | 'trail'
  | 'fire' | 'hex' | 'plasma';

export interface PlayerInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  attack: boolean;
  attackHold: boolean;
  dodge: boolean;
  jump: boolean;
  skill: boolean;
  ult: boolean;
  block: boolean;
  zoomAim: boolean;
  aimYaw: number;
  aimPitch: number;
  aimPoint: THREE.Vector3;
  aimZone: Zone | MountZone | 'shield' | null;
  aimTarget: Soldier | null;
  lockTarget: Soldier | null;
}

export interface World {
  scene: THREE.Scene;
  showcase: boolean;
  goreMul: number;
  bounds?: { halfW: number; halfD: number };
  sound(kind: SoundKind, gain?: number, pan?: number): void;
  effect(kind: Burst, point: THREE.Vector3, dir?: THREE.Vector3, strength?: number): void;
  muzzleFlash?(origin: THREE.Vector3, dir: THREE.Vector3, caliber?: 'pistol' | 'rifle' | 'smg' | 'musket' | 'cannon'): void;
  explode?(point: THREE.Vector3, radius: number, kind?: 'fire' | 'hex' | 'plasma' | 'dragon', team?: Team): void;
  spill(pos: THREE.Vector3, size: number, tone?: BloodTone): void;
  streak?(pos: THREE.Vector3, dir: THREE.Vector3, size: number, tone?: BloodTone): void;
  ring?(point: THREE.Vector3, colorHex?: number, maxScale?: number, duration?: number): void;
  slash?(from: THREE.Vector3, to: THREE.Vector3, colorHex?: number, width?: number): void;
  event(team: Team, text: string): void;
  impact(amount: number): void;
  drop(object: THREE.Object3D, dir: THREE.Vector3, flesh: boolean, power: number): void;
  toppleMount?(object: THREE.Object3D, side: number, restY: number, duration?: number, slideDist?: number): void;
  shoot(shooter: Soldier, kind: Projectile, origin: THREE.Vector3, aim: THREE.Vector3, damage: number, penetration: number, splash?: number): void;
  shake(amount: number): void;
  recoil?(amount: number): void;
  slowMo?(duration: number, scale: number): void;
  damagePopup?(point: THREE.Vector3, text: string, kind: 'normal' | 'headshot' | 'crit' | 'block' | 'parry'): void;
  onPlayerFeedback?(kind: 'hit' | 'headshot' | 'parry' | 'dodge' | 'ult' | 'rampage'): void;
  onRampage?(soldier: Soldier): void;
  allies?(team: Team): Soldier[];
}

export interface Blow {
  damage: number;
  force: number;
  penetration: number;
  kind: DamageType;
  dir: THREE.Vector3;
  projectile?: Projectile;
  gear?: Gear;
  sever?: boolean;
  manual?: boolean;
  fromPlayer?: boolean;
  crit?: boolean;
}

export interface Health { hp: number; max: number; severed: boolean; wear: number }
const endurance: Record<Zone, number> = {
  head: 38, torso: 105, waist: 78,
  armL: 32, armR: 32, foreL: 24, foreR: 24,
  legL: 40, legR: 40, shinL: 30, shinR: 30,
};
const mountEndurance: Record<MountZone, number> = {
  mountHead: 105, mountBody: 260, mountTrunk: 64, mountTail: 86,
  mountWingL: 108, mountWingR: 108,
  mountLegFL: 84, mountLegFR: 84, mountLegBL: 84, mountLegBR: 84,
};
const zonesAboveBelt: Zone[] = ['head', 'armL', 'armR', 'foreL', 'foreR', 'torso'];
const pos = vec(), front = vec(), toward = vec(), shift = vec();
const traceBase = vec(), traceTip = vec(), current = vec(), previous = vec();
const surfaceRay = new THREE.Raycaster();
const unitZ = q();
let nextId = 0;

const heavyChopGears = new Set<Gear>([
  'dane', 'viking', 'dwarfAxe', 'labrys', 'halberd', 'jiHalberd', 'scythe', 'zweihander',
  'hellBlade', 'royalSword', 'obsidian', 'falx', 'varangianAxe', 'sagaris', 'celticSword',
  'tomahawk', 'stoneAxe', 'titanBlade',
]);
const bluntGears = new Set<Gear>([
  'maul', 'club', 'stoneClub', 'holyHammer', 'boStaff', 'taiaha', 'tusk', 'fists', 'assyrianMace',
  'woodenClub', 'golemFist', 'anubisCrook', 'ruyiStaff', 'mjolnir', 'kanabo', 'medKit',
]);
const pierceGears = new Set<Gear>([
  'spear', 'dory', 'trident', 'lance', 'valkyrieSpear', 'immortalSpear', 'iklwa',
  'pitchfork', 'rapier', 'knife', 'sarissa', 'contus',
  'flintSpear', 'boneSpear', 'masaiSpear', 'stiletto', 'vajra',
]);
const bladeGears = new Set<Gear>([
  'sword', 'katana', 'arming', 'gladius', 'ninjato', 'bloodBlade', 'scimitar',
  'templarSword', 'talwar', 'shashka', 'mongolSabre', 'cutlass', 'khopesh', 'claws',
  'zombieClaws', 'twin', 'falcata', 'urumi', 'kukri', 'kopis',
  'curvedDagger', 'bearClaw', 'lionBite', 'saberBite', 'wolfBite',
]);
const metalShieldUnits = new Set<UnitType>([
  'knight', 'dwarf', 'cavalry', 'hussar', 'templar', 'paladin', 'valkyrie', 'rajput', 'king',
  'phalanx', 'kalari', 'carthaginian', 'varangian',
]);

function swingSoundFor(gear: Gear, kind: string): SoundKind {
  if (kind === 'punch' || kind === 'bash') return 'clubSwing';
  if (heavyChopGears.has(gear)) return 'heavySlash';
  if (bluntGears.has(gear)) return 'clubSwing';
  if (kind === 'thrust' || pierceGears.has(gear)) return 'stab';
  if (bladeGears.has(gear)) return 'swordSlash';
  return 'swordSlash';
}

function playImpactSounds(
  world: World,
  blow: Blow,
  armorHit: boolean,
  glance: boolean,
  isHeadshot: boolean,
  hasBlood: boolean,
  bloodIntensity: number,
) {
  const proj = blow.projectile;
  const gear = blow.gear;
  const blunt = blow.kind === 'blunt';

  if (isHeadshot) {
    world.sound('headshot');
    if (armorHit || glance) {
      world.sound(proj === 'bullet' || proj === 'ball' ? 'bulletRicochet' : 'helmetDing');
    } else if (proj === 'arrow' || proj === 'bolt' || proj === 'pilum' || proj === 'shuriken' || proj === 'harpoon') {
      world.sound('arrowFlesh');
    } else if (proj === 'bullet' || proj === 'ball') {
      world.sound('bulletFlesh');
      if (hasBlood) world.sound('bloodSquirt', 0.48);
    } else if (blunt) {
      world.sound('bluntCrush');
      world.sound('boneCrack');
    } else {
      world.sound(gear && heavyChopGears.has(gear) ? 'axeChop' : 'bloodSlash');
      if (hasBlood) world.sound('bloodSquirt', 0.45);
    }
    return;
  }

  // Ranged projectile hits
  if (proj === 'arrow' || proj === 'bolt' || proj === 'pilum' || proj === 'shuriken' || proj === 'harpoon') {
    if (glance || armorHit) world.sound('arrowArmor');
    else world.sound('arrowFlesh');
    return;
  }
  if (proj === 'bullet' || proj === 'ball') {
    if (glance || armorHit) world.sound('bulletRicochet');
    else world.sound('bulletFlesh');
    return;
  }
  if (proj === 'boulder' || proj === 'cannonball' || proj === 'stone' || proj === 'boomerang') {
    world.sound('bluntCrush');
    if ((proj !== 'stone' && proj !== 'boomerang') || hasBlood) world.sound('boneCrack', proj === 'stone' || proj === 'boomerang' ? 0.65 : 1);
    return;
  }
  if (proj === 'plasma' || proj === 'fireball' || proj === 'hex' || proj === 'dragonFlame' || proj === 'flame') {
    return;
  }

  // Melee hits
  if (glance || (armorHit && !blunt)) {
    world.sound('clang');
    if (!glance && hasBlood && blow.damage > 28) world.sound('flesh', 0.55);
    return;
  }
  if (blunt) {
    world.sound('bluntCrush');
    if (blow.damage > 36 || blow.force > 5.5) world.sound('boneCrack', 0.85);
    return;
  }
  if (gear && heavyChopGears.has(gear)) {
    world.sound('axeChop');
    if (hasBlood) world.sound('bloodSquirt', Math.min(0.55, 0.32 + bloodIntensity * 0.14));
    return;
  }
  if (gear && pierceGears.has(gear) && blow.kind === 'pierce') {
    world.sound('arrowFlesh', 0.88);
    return;
  }
  world.sound('bloodSlash');
}

export class Soldier {
  readonly id = ++nextId;
  readonly spec: UnitSpec;
  readonly model: Model;
  readonly root: THREE.Group;
  readonly boxes: ReturnType<typeof hitBoxes>;
  readonly health: Record<Zone, Health>;
  readonly mountHealth: Partial<Record<MountZone, Health>> = {};
  readonly hasRiderMount: boolean;
  readonly isDragon: boolean;
  readonly isBeast: boolean;
  readonly mountMaxHP: number;
  readonly name: string;
  readonly velocity = vec();
  readonly knock = vec();
  hp: number;
  mountHP: number;
  mountDead = false;
  riderDead = false;
  rampaging = false;
  stamina = 100;
  shieldHP: number;
  mainHand: THREE.Group | null;
  offhand: THREE.Group | null;
  dead = false;
  fallen = false;
  fallTime = 0;
  knockTime = 0;
  knockSign = 1;
  bleeding = 0;
  mountBleed = 0;
  anim: AnimName = 'idle';
  manual: AnimName | null = null;
  controlled = false;
  attack: Attack | null = null;
  backupDrawn = false;
  guarding = false;
  pitch = 0;
  time = random(0, 3);
  target: Soldier | null = null;
  stuck = 0;
  holdActive = false;
  holdPost: THREE.Vector3 | null = null;
  holdYaw = 0;
  defendRadius = 0;
  isRoyalGuard = false;
  isSovereignKing = false;
  followLeader: Soldier | null = null;
  followOffset: THREE.Vector3 | null = null;
  lastHit: { zone: Zone | MountZone | 'shield'; lost: number; absorbed: number; age: number } | null = null;
  private rampageRoar = 0;
  private trampleCooldown = 0;
  private readonly motion = new Motion();
  private readonly oldBase = vec();
  private readonly oldTip = vec();
  private readonly movement = vec();
  private readonly leaks: { anchor: THREE.Object3D; left: number; timer: number; tone?: BloodTone }[] = [];
  private ragdoll: Ragdoll | null = null;
  private playerInput: PlayerInput | null = null;
  private cooldown = random(.12, .68);
  private recover = 0;
  private rethink = 0;
  private sequence = Math.floor(random(0, 3));
  private nextFlinch = 0;
  private dodge = 0;
  private brace = 0;
  private response: Attack | null = null;
  private hasPilum: boolean;
  private previousSweep = false;
  private marks = 0;
  private emptySwings = 0;
  private poolDelay = -1;
  private dripTimer = 0;
  burnTimer = 0;
  private burnTick = 0;
  private healCooldown = 0;

  // WuWa-style action-RPG player combat state
  comboStep = 0;
  private comboResetTimer = 0;
  private attackBuffer = 0;
  dodgeTimer = 0;
  invulnTimer = 0;
  dodgeCooldown = 0;
  perfectCounterTimer = 0;
  skillCooldown = 0;
  ultCharge = 55;
  jumpY = 0;
  private jumpVy = 0;
  private dashDir = vec();

  constructor(readonly team: Team, readonly type: UnitType, readonly world: World, x: number, z: number, angle: number) {
    this.spec = UNIT_SPECS[type];
    this.name = this.spec.name;
    this.hasRiderMount = this.spec.mount === 'horse' || this.spec.mount === 'elephant';
    this.isDragon = this.spec.mount === 'dragon';
    this.isBeast = isBeastMount(this.spec.mount);
    this.mountMaxHP = this.spec.mountHp ?? 0;
    this.mountHP = this.mountMaxHP;
    this.model = createModel(type, team);
    this.root = this.model.root;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = angle;
    this.root.userData.actor = this;
    this.hp = this.spec.hp;
    this.shieldHP = this.spec.strength ?? 0;
    this.mainHand = this.model.main;
    this.offhand = this.model.off;
    this.hasPilum = type === 'legionary' || type === 'ninja';
    const state = {} as Record<Zone, Health>;
    for (const zone of ZONES) {
      const max = Math.round(endurance[zone] * (.85 + this.protection(zone) * .58));
      state[zone] = { hp: max, max, severed: false, wear: 0 };
    }
    this.health = state;
    this.boxes = hitBoxes(this.model);
    if (this.model.mount) {
      const beastMul = this.spec.mount === 'dragon' ? 1.45
        : this.spec.mount === 'elephant' ? 1.25
        : this.spec.mount === 'bear' ? 1.15
        : this.spec.mount === 'sabertooth' ? .95
        : this.spec.mount === 'lion' ? .88
        : this.spec.mount === 'wolf' ? .72
        : .78;
      for (const box of this.boxes.entries) {
        if (box.part === 'mount' && isMountZone(box.zone)) {
          const max = Math.round(mountEndurance[box.zone] * beastMul);
          this.mountHealth[box.zone] = { hp: max, max, severed: false, wear: 0 };
        }
      }
    }
    world.scene.add(this.root);
    this.motion.update(this, 0);
    this.boxes.refresh();
  }

  get activeMount(): 'horse' | 'elephant' | 'dragon' | 'bear' | 'lion' | 'sabertooth' | 'wolf' | undefined {
    return this.mountDead ? undefined : this.spec.mount;
  }
  get mountLabel(): string {
    switch (this.spec.mount) {
      case 'elephant': return 'War Elephant';
      case 'dragon': return 'Dragon';
      case 'bear': return 'Grizzly Bear';
      case 'lion': return 'Lion';
      case 'sabertooth': return 'Saber-Tooth';
      case 'wolf': return 'Dire Wolf';
      default: return 'Warhorse';
    }
  }
  get effectiveSpeed(): number {
    if (this.rampaging) return this.spec.speed * 1.42;
    if (this.hasRiderMount && this.mountDead) return 3.55;
    return this.spec.speed;
  }
  get effectiveMass(): number {
    if (this.hasRiderMount && this.mountDead) return 88;
    return this.spec.mass;
  }
  get totalHP(): number {
    if (this.hasRiderMount) return Math.max(0, this.hp) + Math.max(0, this.mountHP);
    return Math.max(0, this.hp);
  }
  get totalMaxHP(): number {
    if (this.hasRiderMount) return this.spec.hp + this.mountMaxHP;
    return this.spec.hp;
  }
  get bloodKind(): BloodTone | 'none' { return this.spec.blood ?? 'red'; }
  get mountBloodKind(): BloodTone { return this.isDragon ? 'demon' : 'red'; }
  get shield() { return this.spec.shield && !this.riderDead ? this.offhand : null; }
  get held() {
    if (this.riderDead) return null;
    if (this.backupDrawn) return this.hasHand('R') ? this.model.backup : null;
    return this.mainHand ?? (this.type === 'berserker' || this.type === 'werewolf' || this.type === 'zombie' ? this.offhand : null);
  }
  get gear(): Gear {
    if (this.rampaging) return this.spec.mount === 'elephant' ? 'tusk' : 'fists';
    if (!this.held) return 'fists';
    return this.backupDrawn ? this.spec.sidearm! : this.spec.gear;
  }
  get limp() {
    if (this.activeMount || this.spec.siege) return null;
    for (const k of SIDES) if (this.hurt(`leg${k}`) || this.hurt(`shin${k}`)) return k;
    return null;
  }
  get ready() { return !this.dead && !this.fallen && this.knockTime <= 0; }
  get incapacitated() {
    if (this.rampaging || this.isBeast) return !this.ready;
    return !this.ready || (!this.hasHand('L') && !this.hasHand('R'));
  }
  get status() {
    if (this.dead) return 'Fallen';
    if (this.rampaging) return 'RAMPAGING!';
    if (this.hasRiderMount && this.mountDead) return 'Dismounted';
    if (this.fallen) return 'Crawling';
    if (this.knockTime > 0) return 'Down';
    if (this.bleeding > 0 || this.mountBleed > 0) return 'Bleeding';
    if (this.limp) return 'Limping';
    if (this.hp < this.spec.hp || (this.mountMaxHP > 0 && this.mountHP < this.mountMaxHP)) return 'Wounded';
    return 'Healthy';
  }
  missing = (zone: Zone) => this.health[zone].severed;
  missingMount = (zone: MountZone) => !!this.mountHealth[zone]?.severed;
  hurt(zone: Zone) { return this.health[zone].hp <= this.health[zone].max * .47; }
  hasHand(k: Side) { return !this.missing(`arm${k}`) && !this.missing(`fore${k}`); }
  forward(out = vec()) { return out.copy(Z).applyQuaternion(this.root.quaternion); }
  protection(z: Zone) {
    const group = z === 'torso' || z === 'waist' ? 'torso' : z === 'head' ? 'head' : 'limb';
    const armor = this.spec.armor[group];
    return armor * (1 - (this.health?.[z]?.wear ?? 0) * .67);
  }
  mountProtection(z: MountZone) {
    const base = this.isDragon ? .52 : this.spec.mount === 'bear' ? .36 : this.spec.mount === 'elephant' ? (z === 'mountHead' || z === 'mountBody' ? .42 : .24) : (this.type === 'cavalry' ? .36 : .14);
    const wear = this.mountHealth[z]?.wear ?? 0;
    return base * (1 - wear * .7);
  }

  setPlayerInput(input: PlayerInput | null) {
    this.playerInput = input;
  }

  mountJoint(zone: MountZone): THREE.Object3D {
    const mnt = this.model.mount;
    if (!mnt) return this.root;
    switch (zone) {
      case 'mountHead': return mnt.head;
      case 'mountTrunk': return mnt.trunk ?? mnt.head;
      case 'mountTail': return mnt.tail ?? mnt.group;
      case 'mountWingR': return mnt.wings?.[0] ?? mnt.group;
      case 'mountWingL': return mnt.wings?.[1] ?? mnt.group;
      case 'mountLegFR': return mnt.legs[0] ?? mnt.group;
      case 'mountLegFL': return mnt.legs[1] ?? mnt.group;
      case 'mountLegBR': return mnt.legs[2] ?? mnt.group;
      case 'mountLegBL': return mnt.legs[3] ?? mnt.group;
      default: return mnt.group;
    }
  }

  joint(zone: Zone | MountZone): THREE.Object3D {
    if (isMountZone(zone)) return this.mountJoint(zone);
    const m = this.model;
    const arm = m[zone.endsWith('L') ? 'L' : 'R'];
    switch (zone) {
      case 'torso': return m.spine;
      case 'head': return m.head;
      case 'waist': return m.hips;
      case 'armL': case 'armR': return arm.shoulder;
      case 'foreL': case 'foreR': return arm.elbow;
      case 'legL': case 'legR': return arm.hip;
      default: return arm.knee;
    }
  }

  center(zone: Zone | MountZone = 'torso', out = vec()) {
    let lookup: Zone | MountZone = zone;
    if ((this.isBeast || this.rampaging) && !isMountZone(zone)) {
      lookup = zone === 'head' ? 'mountHead' : 'mountBody';
    }
    const box = this.boxes.entries.find(b => b.zone === lookup && b.active)
      ?? this.boxes.entries.find(b => b.active);
    if (!box) return this.model.hips.getWorldPosition(out);
    return out.lerpVectors(box.a, box.b, .5);
  }
  contact(from: THREE.Vector3, to: THREE.Vector3, radius: number) {
    return cast(from, to, radius, this.boxes.entries, this.shield, this.type);
  }
  play(clip: AnimName) {
    this.manual = clip;
    this.attack = null;
    this.cooldown = 0;
    this.nextFlinch = 0;
    this.recover = 0;
    if (clip === 'attack' && (this.type === 'legionary' || this.type === 'ninja')) this.hasPilum = true;
  }

  private bloodBurstFor(kind: BloodTone): Burst {
    return kind === 'green' ? 'bloodGreen' : kind === 'zombie' ? 'bloodZombie' : kind === 'demon' ? 'bloodDemon' : 'blood';
  }

  private bleed(point: THREE.Vector3, dir: THREE.Vector3, strength: number, toneOverride?: BloodTone) {
    const kind = toneOverride ?? this.bloodKind;
    if (kind === 'none') {
      this.world.effect(this.spec.siege ? 'splinter' : 'dust', point, dir, Math.min(1.1, strength));
      return;
    }
    const burst = this.bloodBurstFor(kind);
    // Realistic arterial droplet arc + soft translucent crimson aerosol mist + directional floor spray streak
    this.world.effect(burst, point, dir, strength * 1.35);
    if (strength > .36) {
      const groundPt = pos.copy(point).addScaledVector(dir, random(.22, .75)).setY(.02);
      this.world.streak?.(groundPt, dir, random(.32, .68) * Math.min(1.85, strength), kind);
      if (strength > .74) {
        this.world.spill(groundPt, random(.18, .36) * Math.min(1.6, strength), kind);
      }
    }
  }

  private beginAttack(throwing = false, bash = false) {
    const gear = this.gear;
    const w: Weapon = WEAPONS[gear];
    let side: Side = 'R';
    if (!this.hasHand('R') || ((gear === 'twin' || gear === 'claws' || gear === 'zombieClaws') && this.offhand && this.sequence % 2)) side = 'L';
    const opener: Projectile = this.type === 'ninja' ? 'shuriken' : 'pilum';
    const kind = throwing ? opener : bash ? (this.shield ? 'bash' : 'punch') : w.projectile ?? w.swings[this.sequence % w.swings.length];
    const charge = clamp((this.velocity.length() - 1.18) / 2.13);
    const low = this.target && (this.target.fallen || this.target.knockTime > .6);
    const heights = [1.34, .825, 1.186, 1.67, 1.34, .68];
    const aim = low ? .193 : heights[this.sequence % heights.length] * ((this.target?.spec.scale ?? 1) / this.spec.scale);
    this.attack = { kind, gear, side, t: 0, charge, contacted: new Set(), aimY: aim, aimX: random(-.204, .204), released: false };
    this.previousSweep = false;
    this.guarding = false;
    this.sequence++;
    this.anim = 'attack';
    this.stamina = Math.max(0, this.stamina - (bash ? 15 : w.cost));
    if ((this.type === 'minotaur' || this.type === 'werewolf' || this.type === 'troll' || this.type === 'elephant' || this.type === 'dragon' || this.type === 'demon' || this.type === 'giant' || this.isBeast) && this.sequence % 2 === 0) {
      this.world.sound('roar');
    }
    return this.attack;
  }

  private executeSkill(enemies: Soldier[], input: PlayerInput) {
    this.skillCooldown = 4.0;
    this.attack = null;
    this.recover = 0;
    this.guarding = false;
    const gear = this.gear;
    const weapon: Weapon = WEAPONS[gear];

    // Aim directly toward manual crosshair point!
    const aimDx = input.aimPoint.x - this.root.position.x;
    const aimDz = input.aimPoint.z - this.root.position.z;
    if (aimDx * aimDx + aimDz * aimDz > 0.04) {
      this.root.rotation.y = Math.atan2(aimDx, aimDz);
    } else {
      this.root.rotation.y = input.aimYaw;
    }

    const fwd = this.forward(vec());
    if (weapon.projectile) {
      // Ranged / Magic / Dragon: Manual-Aimed Triple Spread Barrage centered on crosshair!
      const kind = weapon.projectile;
      const origin = this.center('torso').addScaledVector(fwd, .72).add(vec(0, .24, 0));
      const toAim = input.aimPoint.clone().sub(origin);
      const baseDist = clamp(toAim.length(), 4, 34);
      const baseYaw = Math.atan2(toAim.x, toAim.z);
      const targetY = input.aimPoint.y;
      for (const spread of [-.095, 0, .095]) {
        const ang = baseYaw + spread;
        const aimPt = vec(origin.x + Math.sin(ang) * baseDist, targetY, origin.z + Math.cos(ang) * baseDist);
        this.world.shoot(this, kind, origin, aimPt, weapon.damage * .95, weapon.penetration, weapon.splash);
      }
      if (kind === 'dragonFlame') {
        this.world.sound('roar');
        this.world.sound('fireRoar');
        this.world.effect('fire', origin, fwd, 1.5);
      } else if (kind === 'fireball' || kind === 'hex') {
        this.world.sound('magic');
        if (kind === 'fireball') this.world.sound('fireRoar');
        this.world.effect(kind === 'hex' ? 'hex' : 'fire', origin, fwd, 1.15);
      } else if (kind === 'plasma') {
        this.world.sound('plasma');
        this.world.effect('plasma', origin, fwd, 1.0);
      } else if (kind === 'cannonball') {
        this.world.sound('cannon');
        this.world.muzzleFlash?.(origin, fwd, 'cannon');
      } else if (kind === 'ball') {
        this.world.sound('musketShot');
        this.world.muzzleFlash?.(origin, fwd, 'musket');
      } else if (kind === 'bullet') {
        this.world.sound(this.gear === 'mp40' ? 'smgShot' : this.gear === 'revolver' || this.gear === 'officerPistol' ? 'pistolShot' : 'rifleShot');
        this.world.muzzleFlash?.(origin, fwd, this.gear === 'mp40' ? 'smg' : this.gear === 'revolver' || this.gear === 'officerPistol' ? 'pistol' : 'rifle');
      } else if (kind === 'grenade') {
        this.world.sound('grenadeThrow');
        this.world.effect('spark', origin, fwd, .65);
      } else if (kind === 'bolt') {
        this.world.sound('crossbow');
      } else if (kind === 'harpoon') {
        this.world.sound('ballista');
      } else if (kind === 'boulder') {
        this.world.sound('catapult');
      } else if (kind === 'pilum' || kind === 'shuriken') {
        this.world.sound('throwBlade');
      } else {
        this.world.sound('bow');
      }
      this.world.shake(.07);
      this.world.recoil?.(.035);
      this.ultCharge = Math.min(100, this.ultCharge + 14);
      const atk = this.beginAttack(false, false);
      atk.released = true;
      return;
    }

    // Melee Resonance Skill: Explosive Lunge Cleave / Shockwave Slam along manual aim!
    this.knock.addScaledVector(fwd, 7.6);
    const atk = this.beginAttack(false, false);
    atk.kind = 'cut';
    atk.t = .36;
    atk.released = true;
    this.world.sound('smash');
    this.world.sound('dash');
    const center = this.root.position.clone().addScaledVector(fwd, 1.45).setY(1.1);
    this.world.effect('spark', center, fwd, 1.85);
    this.world.effect('dust', this.root.position.clone().setY(.1), Y, 1.35);
    this.world.ring?.(this.root.position.clone().setY(.14), 0x60c8ff, 3.6, .3);
    this.world.shake(.095);
    const skillRadius = 3.9 * Math.max(1, this.spec.scale);
    const aimHead = input.aimZone === 'head' || input.aimZone === 'mountHead' || input.aimPitch < .06;
    let hits = 0;
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const delta = enemy.root.position.clone().sub(this.root.position).setY(0);
      const d = delta.length();
      if (d > skillRadius) continue;
      const dir = d > .01 ? delta.divideScalar(d) : fwd.clone();
      if (d > 1.35 && dir.dot(fwd) < -.15) continue;
      const hitZone: Zone | MountZone = (enemy.isBeast || enemy.rampaging)
        ? (aimHead ? 'mountHead' : 'mountBody')
        : (aimHead ? 'head' : 'torso');
      const hitPt = enemy.center(hitZone);
      enemy.receive(
        { zone: hitZone, t: 0, point: hitPt, normal: dir.clone().negate(), part: isMountZone(hitZone) ? 'mount' : 'rider' },
        {
          damage: weapon.damage * 1.75,
          force: 11.4,
          penetration: Math.min(.95, weapon.penetration + .25),
          kind: weapon.kind,
          gear: this.gear,
          dir: dir.clone().setY(.28).normalize(),
          fromPlayer: true,
          crit: true,
        },
      );
      hits++;
    }
    if (hits > 0) {
      this.ultCharge = Math.min(100, this.ultCharge + 18 + hits * 6);
      this.world.onPlayerFeedback?.(aimHead ? 'headshot' : 'hit');
    }
  }

  private executeUltimate(enemies: Soldier[]) {
    this.ultCharge = 0;
    this.invulnTimer = .78;
    this.attack = null;
    this.recover = 0;
    this.hp = Math.min(this.spec.hp, this.hp + this.spec.hp * .35);
    this.stamina = 100;
    this.world.sound('ult');
    this.world.sound('explosion');
    this.world.slowMo?.(.26, .3);
    this.world.shake(.14);
    const origin = this.center('torso');
    this.world.explode?.(origin, 4.6, 'fire', this.team);
    this.world.ring?.(this.root.position.clone().setY(.18), 0xffcf38, 6.2, .45);
    this.world.event(this.team, `${this.name}: RESONANCE BURST!`);
    this.world.onPlayerFeedback?.('ult');
    const radius = 5.8 * Math.max(1, this.spec.scale);
    const baseDmg = Math.max(52, WEAPONS[this.gear].damage * 2.3);
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const delta = enemy.root.position.clone().sub(this.root.position).setY(0);
      const d = delta.length();
      if (d > radius) continue;
      const dir = d > .01 ? delta.divideScalar(d) : this.forward(vec());
      const falloff = 1 - (d / radius) * .4;
      const hitZone: Zone | MountZone = (enemy.isBeast || enemy.rampaging) ? 'mountBody' : 'torso';
      enemy.receive(
        { zone: hitZone, t: 0, point: enemy.center(hitZone), normal: dir.clone().negate(), part: isMountZone(hitZone) ? 'mount' : 'rider' },
        {
          damage: baseDmg * falloff,
          force: 14,
          penetration: .88,
          kind: 'blunt',
          gear: this.gear,
          dir: dir.clone().setY(.42).normalize(),
          fromPlayer: true,
          crit: true,
        },
      );
    }
    const atk = this.beginAttack(false, false);
    atk.kind = 'overhead';
    atk.released = true;
  }

  private control(dt: number, enemies: Soldier[]) {
    const input = this.playerInput;
    if (!input) { this.anim = 'stance'; return; }

    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    this.perfectCounterTimer = Math.max(0, this.perfectCounterTimer - dt);
    this.attackBuffer = Math.max(0, this.attackBuffer - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (enemies.some(e => !e.dead)) {
      this.ultCharge = Math.min(100, this.ultCharge + dt * 5.2);
    }

    // Respect manual aim target (hovered by crosshair) or explicit Lock-On only — zero forced auto-aim!
    this.target = input.aimTarget && !input.aimTarget.dead
      ? input.aimTarget
      : input.lockTarget && !input.lockTarget.dead
        ? input.lockTarget
        : null;

    const mag = Math.hypot(input.moveX, input.moveZ);
    const nx = mag > .05 ? input.moveX / mag : 0;
    const nz = mag > .05 ? input.moveZ / mag : 0;

    if (this.fallen) {
      if (mag > .05) {
        this.movement.set(nx, 0, nz).multiplyScalar(.55);
        const yaw = Math.atan2(nx, nz);
        const diff = yaw - this.root.rotation.y;
        this.root.rotation.y += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 7, dt * 7);
      }
      return;
    }

    // WuWa Dodge Dash (Right-Click / Shift) — ALWAYS cancels attack & recovery immediately!
    if (input.dodge && this.dodgeCooldown <= 0 && this.stamina >= 10 && !this.spec.siege) {
      this.attack = null;
      this.attackBuffer = 0;
      this.recover = 0;
      this.knockTime = 0;
      this.guarding = false;
      this.stamina = Math.max(0, this.stamina - 14);
      this.dodgeTimer = .24;
      this.invulnTimer = .4;
      this.dodgeCooldown = .46;
      if (mag > .05) {
        this.dashDir.set(nx, 0, nz);
      } else {
        this.dashDir.set(Math.sin(input.aimYaw), 0, Math.cos(input.aimYaw));
      }
      this.root.rotation.y = Math.atan2(this.dashDir.x, this.dashDir.z);
      this.world.sound('dash');
      this.world.effect('dust', this.root.position.clone().setY(.08), Y, .95);
      this.anim = 'run';
      return;
    }

    // Active dodge dash burst movement
    if (this.dodgeTimer > 0) {
      const dashSpeed = Math.max(8.5, this.effectiveSpeed * 2.85);
      this.movement.copy(this.dashDir).multiplyScalar(dashSpeed);
      this.anim = 'run';
      return;
    }

    // Spacebar Jump
    if (input.jump && this.jumpY <= .01 && !this.spec.siege) {
      this.jumpVy = 6.9;
      this.world.sound('step');
      this.world.effect('dust', this.root.position.clone().setY(.05), Y, .7);
    }

    if (!this.ready) return;

    // Keep player's primary weapon drawn unless dismounted from mount-only weapon or main hand was severed
    if (this.spec.sidearm) {
      const needFootSidearm = this.hasRiderMount && this.mountDead && (this.spec.gear === 'tusk' || this.spec.gear === 'lance' || this.spec.gear === 'contus');
      this.backupDrawn = needFootSidearm || !this.mainHand || !this.hasHand('L');
    }

    // Resonance Liberation / Ultimate (R)
    if (input.ult && this.ultCharge >= 100 && !this.incapacitated) {
      this.executeUltimate(enemies);
      return;
    }

    // Resonance Skill (E)
    if (input.skill && this.skillCooldown <= 0 && !this.incapacitated) {
      this.executeSkill(enemies, input);
      return;
    }

    // Buffer left-click attack during the second half of a swing so combos flow effortlessly!
    if (input.attack || (input.attackHold && this.attack && this.attack.t > .62)) {
      this.attackBuffer = .32;
    }

    const gear = this.gear;
    const weapon: Weapon = WEAPONS[gear];
    const isRanged = !!weapon.projectile;
    const sprinting = input.sprint && this.stamina > 4 && !input.block && !input.zoomAim && !this.attack;
    const pace = Math.max(2.9, this.effectiveSpeed * (sprinting ? 1.38 : input.zoomAim || input.block ? .56 : .96));

    // Compute exact horizontal yaw toward the manual crosshair aim point
    const aimDx = input.aimPoint.x - this.root.position.x;
    const aimDz = input.aimPoint.z - this.root.position.z;
    const aimFlatDist = Math.hypot(aimDx, aimDz);
    const manualAimYaw = aimFlatDist > 0.45 ? Math.atan2(aimDx, aimDz) : input.aimYaw;

    // Visually pitch ranged weapons up/down toward the exact crosshair elevation (e.g., aiming at a Minotaur's head!)
    if (isRanged) {
      const shoulderY = this.root.position.y + 1.35 * this.spec.scale;
      const desiredPitch = clamp(Math.atan2(input.aimPoint.y - shoulderY, Math.max(1.5, aimFlatDist)), -.42, .68);
      this.pitch += (desiredPitch - this.pitch) * Math.min(1, dt * 16);
    }

    // Smooth camera-relative omnidirectional movement; strafe-face crosshair when aiming ranged or ADS zoom!
    const faceCrosshair = isRanged || input.zoomAim || input.block;
    if (mag > .05) {
      this.movement.set(nx, 0, nz).multiplyScalar(this.attack && !this.activeMount ? pace * .46 : pace);
      const desiredYaw = faceCrosshair
        ? manualAimYaw
        : this.attack
          ? this.root.rotation.y
          : Math.atan2(nx, nz);
      const diff = desiredYaw - this.root.rotation.y;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.root.rotation.y += clamp(turn, -dt * 16, dt * 16);
    } else if (faceCrosshair) {
      const diff = manualAimYaw - this.root.rotation.y;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.root.rotation.y += clamp(turn, -dt * 16, dt * 16);
    }

    this.guarding = input.block && !this.attack && this.stamina > 4;

    // Launch buffered or held attack immediately along 100% manual aim!
    const wantsAttack = input.attack || input.attackHold || this.attackBuffer > 0;
    if (wantsAttack && !this.attack && this.cooldown <= 0 && !this.incapacitated) {
      this.attackBuffer = 0;
      // Face manual crosshair direction (zero forced auto-snap away from what you're aiming at!)
      this.root.rotation.y = manualAimYaw;
      if (!isRanged && !this.spec.siege) {
        this.knock.addScaledVector(this.forward(front), 2.8);
      }

      const atk = this.beginAttack(false, false);
      if (!isRanged) {
        const swings = weapon.swings;
        // Manual vertical aim controls strike height: aim up / at head -> high head-cleave!
        const aimHead = input.aimZone === 'head' || input.aimPitch < .06;
        const aimLow = input.aimPitch > .38;
        if (aimHead) {
          atk.kind = swings.includes('overhead') ? 'overhead' : swings.includes('thrust') ? 'thrust' : 'cut';
          const targetHeadY = input.aimTarget && !input.aimTarget.dead
            ? (input.aimTarget.center('head').y / Math.max(.6, this.spec.scale))
            : 1.72;
          atk.aimY = clamp(targetHeadY, 1.48, 2.35);
          atk.aimX = 0;
        } else if (aimLow) {
          atk.kind = swings.includes('cut') ? 'cut' : swings[this.comboStep % swings.length];
          atk.aimY = .54;
        } else {
          atk.kind = this.comboStep === 2
            ? (swings.includes('overhead') ? 'overhead' : 'cut')
            : swings[this.comboStep % swings.length];
          atk.aimY = 1.16;
        }
        this.comboStep = (this.comboStep + 1) % 3;
        this.comboResetTimer = 1.25;
      }
      return;
    }

    if (this.attack) return;
    if (this.guarding) this.anim = mag > .05 ? 'walk' : 'block';
    else if (mag > .05) this.anim = sprinting ? 'run' : 'walk';
    else this.anim = 'stance';
  }

  private decide(dt: number, enemies: Soldier[]) {
    // Formation Hold order: stand disciplined in battle lines at fort/camp until war begins!
    // If defendRadius > 0 (High King & Royal Guards inside our fort), intercept intruders who
    // breach the fort perimeter, then return smoothly to the royal post once cleared!
    if (this.holdActive && this.holdPost) {
      let intruder: Soldier | null = null;
      if (this.defendRadius > 0) {
        let bestD2 = this.defendRadius * this.defendRadius;
        for (const enemy of enemies) {
          if (enemy.dead || enemy === this) continue;
          const d2 = enemy.root.position.distanceToSquared(this.holdPost);
          if (d2 < bestD2) { bestD2 = d2; intruder = enemy; }
        }
      }
      if (!intruder) {
        this.guarding = false;
        this.target = null;
        const dx = this.holdPost.x - this.root.position.x;
        const dz = this.holdPost.z - this.root.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.35 && this.ready) {
          const pace = Math.min(this.effectiveSpeed * 0.72, Math.max(1.2, d * 2.2));
          this.movement.set((dx / d) * pace, 0, (dz / d) * pace);
          const moveYaw = Math.atan2(dx, dz);
          const diff = moveYaw - this.root.rotation.y;
          this.root.rotation.y += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 8, dt * 8);
          this.anim = pace > 2.2 ? 'run' : 'walk';
        } else {
          this.movement.set(0, 0, 0);
          const diff = this.holdYaw - this.root.rotation.y;
          this.root.rotation.y += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 6, dt * 6);
          this.anim = 'stance';
        }
        return;
      }
      this.target = intruder;
    }

    // Follow Commander order: march alongside player unless an enemy closes into engagement range
    if (this.followLeader && !this.followLeader.dead && this.followOffset) {
      let closeEnemy: Soldier | null = null;
      let closeD2 = 12 * 12;
      for (const enemy of enemies) {
        if (enemy.dead || enemy === this) continue;
        const d2 = enemy.root.position.distanceToSquared(this.root.position);
        if (d2 < closeD2) { closeD2 = d2; closeEnemy = enemy; }
      }
      if (!closeEnemy) {
        const gx = this.followLeader.root.position.x + this.followOffset.x;
        const gz = this.followLeader.root.position.z + this.followOffset.z;
        const dx = gx - this.root.position.x;
        const dz = gz - this.root.position.z;
        const d = Math.hypot(dx, dz);
        this.guarding = false;
        if (d > 0.9 && this.ready) {
          const pace = this.effectiveSpeed * (d > 5 ? 1.05 : 0.72);
          this.movement.set((dx / d) * pace, 0, (dz / d) * pace);
          const diff = Math.atan2(dx, dz) - this.root.rotation.y;
          this.root.rotation.y += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 8, dt * 8);
          this.anim = d > 3.5 ? 'run' : 'walk';
        } else {
          this.movement.set(0, 0, 0);
          const diff = this.followLeader.root.rotation.y - this.root.rotation.y;
          this.root.rotation.y += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 5, dt * 5);
          this.anim = 'stance';
        }
        return;
      }
    }

    // Field Medic REAL SUPPORT AI: revive fallen comrades FIRST, then heal injured allies!
    if (this.type === 'medic' && this.world.allies) {
      this.healCooldown = Math.max(0, this.healCooldown - dt);
      const allies = this.world.allies(this.team);
      let fallenAlly: Soldier | null = null;
      let fallenD2 = 16 * 16;
      let hurtAlly: Soldier | null = null;
      let hurtScore = 1;
      for (const a of allies) {
        if (a === this || a.isBeast || a.spec.siege) continue;
        const d2 = a.root.position.distanceToSquared(this.root.position);
        if (a.dead && d2 < fallenD2) {
          fallenD2 = d2;
          fallenAlly = a;
        } else if (!a.dead && a.hp < a.spec.hp * 0.88) {
          const ratio = a.hp / a.spec.hp;
          if (ratio < hurtScore && d2 < 18 * 18) {
            hurtScore = ratio;
            hurtAlly = a;
          }
        }
      }
      const patient = fallenAlly ?? hurtAlly;
      if (patient) {
        const desired = toward.subVectors(patient.root.position, this.root.position).setY(0);
        const dist = desired.length();
        if (dist > 0.01) {
          desired.normalize();
          const desiredYaw = Math.atan2(desired.x, desired.z);
          const diff = desiredYaw - this.root.rotation.y;
          this.root.rotation.y += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 8.5, dt * 8.5);
        }
        if (dist > 2.15) {
          this.movement.copy(this.forward(front)).multiplyScalar(this.effectiveSpeed);
          this.anim = 'run';
        } else {
          this.movement.set(0, 0, 0);
          this.anim = 'cheer';
          if (this.healCooldown <= 0) {
            if (patient.dead) {
              patient.revive();
              this.healCooldown = 1.65;
              this.world.event(this.team, `Medic revived ${patient.name}!`);
            } else {
              const healAmt = Math.min(42, patient.spec.hp - patient.hp);
              patient.hp = Math.min(patient.spec.hp, patient.hp + healAmt);
              patient.burnTimer = 0;
              for (const z of ZONES) {
                if (!patient.health[z].severed) patient.health[z].hp = Math.min(patient.health[z].max, patient.health[z].hp + 16);
              }
              this.healCooldown = 1.05;
              this.world.ring?.(patient.root.position.clone().setY(0.15), 0x45ff8c, 1.4, 0.55);
              this.world.effect('hex', patient.center('torso'), Y, 0.4);
              this.world.damagePopup?.(patient.center('head').add(vec(0, 0.35, 0)), `+${Math.round(healAmt)}`, 'parry');
              this.world.sound('magic', 0.45);
            }
          }
        }
        return;
      }
    }
    if (this.rethink <= 0 || !this.target || this.target.dead) {
      this.rethink = random(.25, .59);
      let best = Infinity, chosen: Soldier | null = null;
      for (const enemy of enemies) {
        if (enemy.dead || enemy === this) continue;
        const weight = (enemy === this.target ? .78 : 1) * (enemy.fallen ? 2.6 : 1);
        const dist2 = enemy.root.position.distanceToSquared(this.root.position) * weight;
        if (dist2 < best) { best = dist2; chosen = enemy; }
      }
      this.target = chosen;
    }
    const t = this.target;
    if (this.rampaging && !this.mountDead) {
      // Uncontrolled panicked beast rampaging EVERYONE on the battlefield!
      this.rampageRoar -= dt;
      if (this.rampageRoar <= 0) {
        this.rampageRoar = random(2.1, 3.8);
        this.world.sound(this.spec.mount === 'elephant' ? 'roar' : 'hoof');
      }
      if (!t) {
        const wander = Math.sin(this.time * 1.15 + this.id) * dt * 2.2;
        this.root.rotation.y += wander;
        this.movement.copy(this.forward(front)).multiplyScalar(this.effectiveSpeed * .9);
        this.anim = 'run';
        return;
      }
      const desired = toward.subVectors(t.root.position, this.root.position).setY(0);
      const dist = desired.length();
      desired.normalize();
      const weave = Math.sin(this.time * 4.4 + this.id) * .28;
      const desiredYaw = Math.atan2(desired.x, desired.z) + weave;
      const diff = desiredYaw - this.root.rotation.y;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.root.rotation.y += clamp(turn, -dt * 5.8, dt * 5.8);
      if (this.attack) return;
      const reach = this.spec.mount === 'elephant' ? 3.2 : 2.35;
      if (dist > reach * .85) {
        this.movement.copy(this.forward(front)).multiplyScalar(this.effectiveSpeed * 1.15);
        this.anim = 'run';
      } else if (this.cooldown <= 0) {
        this.beginAttack(false, false);
      } else {
        this.movement.copy(this.forward(front)).multiplyScalar(this.effectiveSpeed * .75);
        this.anim = 'run';
      }
      return;
    }
    if (!t) { this.anim = 'cheer'; return; }
    const desired = toward.subVectors(t.root.position, this.root.position).setY(0);
    const dist = desired.length();
    desired.normalize();
    const diff = Math.atan2(desired.x, desired.z) - this.root.rotation.y;
    const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
    const rate = this.spec.siege ? 2.4 : this.attack ? this.attack.t < .36 ? 3.6 : 1.25 : 6.67;
    this.root.rotation.y += clamp(turn, -dt * rate, dt * rate);
    if (this.fallen) {
      if (dist > 1.86) this.movement.copy(desired).multiplyScalar(.33);
      return;
    }
    if (!this.ready || this.recover > 0) return;
    if (!this.isBeast && !this.hasHand('L') && !this.hasHand('R')) {
      this.root.rotation.y += Math.sin(this.time * .52 + this.id) * dt * 9.6;
      this.movement.copy(this.forward(front)).multiplyScalar(2.27);
      this.anim = 'run';
      return;
    }
    // Do not stand still reloading while an opponent is in striking distance.
    if (this.attack && this.attack.kind in SHOTS && this.spec.sidearm && !this.spec.siege && this.attack.released && dist < 2.58) {
      this.attack = null;
      this.cooldown = .209;
    }
    if (this.attack) return;
    if (this.spec.sidearm && !this.spec.siege) {
      const needFootSidearm = this.hasRiderMount && this.mountDead && (this.spec.gear === 'tusk' || this.spec.gear === 'lance' || this.spec.gear === 'contus');
      const wantBackup = this.hasHand('R') && (needFootSidearm || !this.mainHand || !this.hasHand('L') || dist < (this.backupDrawn ? 4.8 : 2.6));
      if (wantBackup && !this.backupDrawn) this.world.sound('bladeDraw', .72);
      this.backupDrawn = wantBackup;
    }
    const gear = this.gear;
    const weapon: Weapon = WEAPONS[gear];
    const relaxed = this.stamina > weapon.cost * .72;
    const canStart = this.cooldown <= 0 && relaxed && Math.abs(turn) < .31;
    const run = dist > 3.821 && this.stamina > 18;
    const pace = this.effectiveSpeed * (run ? 1 : .58);
    const side = this.id % 2 === 0 ? -1 : 1;
    const flank = shift.set(desired.z * side, 0, -desired.x * side);
    this.anim = 'stance';
    if (this.hasPilum && dist > 3.8 && dist < 14 && this.hasHand('R')) {
      if (canStart) this.beginAttack(true);
      return;
    }
    const mnt = this.activeMount;
    if (weapon.projectile) {
    const maxRange = this.spec.siege ? (this.spec.siege === 'greekFire' ? 11.5 : this.spec.siege === 'organGun' ? 22 : 28) : 19.5;
    const minRange = this.spec.siege ? 5.5 : mnt ? 8.2 : 6.4;
      if (dist > maxRange || (dist > 13 && !this.spec.siege && this.emptySwings > 4)) {
        this.movement.copy(desired).multiplyScalar(pace);
      } else if (dist < minRange && !this.spec.siege && (this.world.bounds ? true : this.root.position.length() < 24) && !canStart) {
        this.movement.copy(desired).multiplyScalar(mnt ? -3.2 : -1.87).addScaledVector(flank, mnt ? 1.8 : .511);
      } else if (canStart) this.beginAttack();
      else if (!this.spec.siege) this.movement.copy(flank).multiplyScalar(mnt ? 2.1 : .39);
    } else {
      const foe = t.attack;
      if (foe && t.target === this && foe !== this.response && foe.t < .365 && dist < 3.2 && !mnt) {
        this.response = foe;
        const chance = this.type === 'samurai' || this.type === 'vampire' || this.type === 'ninja' ? .48 : this.shield ? .56 : .19;
        if (this.stamina > 21 && Math.random() < chance) this.brace = random(.36, .56);
        else if (this.stamina > 26 && Math.random() < .15 && !this.shield) this.dodge = .19;
      }
      const mountBonus = mnt === 'elephant' ? 1.35 : mnt === 'horse' ? .65 : 0;
      const baseReach = gear === 'fists' ? .854 : (.61 + weapon.tip) * this.spec.scale + mountBonus;
      const reach = Math.max(.938, baseReach * (t.fallen ? .879 : 1) - Math.min(.282, this.emptySwings * .089));
      const shieldBash = !!this.shield && !mnt && dist < 1.244 && (gear === 'fists' || this.sequence % 4 === 3);
      const long = gear === 'spear' || gear === 'dory' || gear === 'halberd' || gear === 'trident' || gear === 'lance';
      const preferred = baseReach * (long ? .765 : .636);
      this.guarding = this.brace > 0 || (!!this.shield && (dist < 3.5 || !!t.spec.sidearm) && this.stamina > 12);
      if (this.dodge > 0) {
        this.movement.copy(flank).multiplyScalar(3.26).addScaledVector(desired, -.861);
      } else if (this.brace > 0) {
        this.anim = 'block';
      } else if (dist > reach || (Math.abs(turn) > .554 && dist > 1.039)) {
        const offset = dist > 4 ? .097 : .287;
        this.movement.copy(desired).addScaledVector(flank, offset).normalize().multiplyScalar(pace);
      } else if (canStart) this.beginAttack(false, shieldBash);
      else if (dist < preferred && !mnt) this.movement.copy(desired).multiplyScalar(long || weapon.cost > 26 ? -1.433 : -.627);
      else this.movement.copy(flank).multiplyScalar(.45);
    }
    if (this.movement.lengthSq() > .26) this.anim = this.movement.length() > 2.48 ? 'run' : 'walk';
  }

  private prepareShot(a: Attack) {
    const kind = a.kind as Projectile;
    const dist = this.target ? this.target.root.position.distanceTo(this.root.position) : 14;
    const specShot = SHOTS[kind];
    const speed = specShot.speed;
    const g = specShot.gravity ?? 9.81;
    this.pitch = Math.atan(.5 * g * dist / (speed * speed)) - .042;
    // Play authentic bow draw / arrow nock right as the archer pulls back
    if (!a.released && !a.drew && kind === 'arrow' && a.t > .12 && a.t < specShot.release - .15) {
      a.drew = true;
      if (this.world.showcase || this.controlled || Math.random() < .35) {
        this.world.sound('bowDraw', this.world.showcase || this.controlled ? .72 : .42);
      }
    }
    // Play authentic mechanical reload cycle right after firing
    if (a.released && !a.reloaded && a.t >= Math.min(.92, specShot.release + .22)) {
      a.reloaded = true;
      if (this.world.showcase || this.controlled || Math.random() < .42) {
        const gain = this.world.showcase || this.controlled ? .78 : .45;
        if (a.gear === 'm1Garand') this.world.sound('garandPing', gain);
        else if (a.gear === 'enfield') this.world.sound('rifleReload', gain);
        else if (a.gear === 'mp40') this.world.sound('smgReload', gain);
        else if (a.gear === 'revolver' || a.gear === 'officerPistol') this.world.sound('revolverReload', gain);
        else if (kind === 'ball') this.world.sound('musketReload', gain);
        else if (kind === 'cannonball') this.world.sound('cannonReload', gain);
        else if (kind === 'bolt') this.world.sound('crossbowReload', gain);
        else if (kind === 'harpoon') this.world.sound('ballistaReload', gain);
        else if (kind === 'plasma') this.world.sound('plasmaReload', gain);
      }
    }
    if (a.released || a.t < specShot.release) return;
    a.released = true;
    const m = this.model;
    let from = vec();
    if ((kind === 'pilum' || kind === 'shuriken') && m.pilum) {
      from = m.pilum.getWorldPosition(from);
      this.hasPilum = false;
    } else if (kind === 'dragonFlame' && m.mount?.jaw) {
      from.set(0, .05, .48).applyMatrix4(m.mount.jaw.matrixWorld);
    } else if (kind === 'boulder' && m.siege?.arm) {
      if (m.siege.kind === 'trebuchet') {
        from.set(0, .3, -2.9).applyMatrix4(m.siege.arm.matrixWorld);
      } else {
        from.set(0, 1.72, -1.02).applyMatrix4(m.siege.arm.matrixWorld);
      }
    } else if (kind === 'cannonball' && m.siege?.barrel) {
      from.set(0, m.siege.kind === 'bombard' ? .34 : .14, 1.24).applyMatrix4(m.siege.barrel.matrixWorld);
    } else if (kind === 'fireball' && m.siege?.barrel && m.siege.kind === 'hwacha') {
      from.set(0, .35, .65).applyMatrix4(m.siege.barrel.matrixWorld);
    } else if (kind === 'fireball' && m.siege?.barrel && m.siege.kind === 'nestOfBees') {
      from.set(0, .28, .62).applyMatrix4(m.siege.barrel.matrixWorld);
    } else if (kind === 'grenade' && m.siege?.barrel && m.siege.kind === 'mortar') {
      from.set(0, .92, .8).applyMatrix4(m.siege.barrel.matrixWorld);
    } else if (kind === 'arrow' && m.siege?.kind === 'siegeTower') {
      from.set(0, 4.65, 1.05).applyMatrix4(m.siege.group.matrixWorld);
    } else if (kind === 'ball' && m.siege?.barrel && m.siege.kind === 'organGun') {
      from.set(0, .1, .98).applyMatrix4(m.siege.barrel.matrixWorld);
    } else if (kind === 'flame' && m.siege?.barrel && m.siege.kind === 'greekFire') {
      from.set(0, .16, 1.48).applyMatrix4(m.siege.barrel.matrixWorld);
    } else if (kind === 'harpoon' && m.siege) {
      from.set(0, 1.56, 1.55).applyMatrix4(m.siege.group.matrixWorld);
    } else if (kind === 'fireball' || kind === 'hex') {
      from.set(0, 1.48, 0).applyMatrix4(m.main.matrixWorld);
    } else if (kind === 'ball' || kind === 'bullet' || kind === 'plasma') {
      const short = a.gear === 'revolver' || a.gear === 'officerPistol';
      const barrelLen = short ? .46 : a.gear === 'mp40' ? .76 : a.gear === 'jezail' || a.gear === 'charleville' ? 1.18 : .98;
      from.set(0, short ? .08 : .112, barrelLen).applyMatrix4(m.main.matrixWorld);
    } else if (kind === 'grenade') {
      from.copy(m.R.hand.getWorldPosition(from));
    } else if (m.ammo) {
      m.ammo.getWorldPosition(from);
    } else {
      from.copy(this.root.position).add(vec(0, 1.4, 0));
    }

    let aim: THREE.Vector3;
    if (this.controlled && this.playerInput) {
      // 100% Manual Crosshair Aiming: projectile travels straight from muzzle to exact 3D crosshair point!
      aim = this.playerInput.aimPoint.clone();
      const recoilAmt = kind === 'cannonball' ? .07 : kind === 'ball' ? .042 : kind === 'bullet' ? .022 : kind === 'fireball' || kind === 'dragonFlame' ? .035 : .014;
      this.world.recoil?.(recoilAmt);
    } else {
      aim = this.target
        ? this.target.center(this.sequence % 5 === 0 ? 'head' : 'torso')
        : this.forward().multiplyScalar(16).add(this.root.position).setY(.853);
      if (this.target) aim.addScaledVector(this.target.velocity, dist / speed * .79);
    }

    const w: Weapon = WEAPONS[a.gear];
    const dmg = kind === 'pilum' ? 48 : kind === 'shuriken' ? 34 : w.damage;
    const pen = kind === 'pilum' ? .58 : kind === 'shuriken' ? .42 : w.penetration;
    if (this.type === 'hwacha') {
      // Iconic Korean Hwacha rocket storm: 12 blazing singijeon fire-arrows launched from honeycomb rack!
      const side = vec().crossVectors(Y, aim.clone().sub(from)).normalize();
      for (let i = 0; i < 12; i++) {
        const col = (i % 4) - 1.5;
        const row = Math.floor(i / 4) - 1;
        const sAim = aim.clone().addScaledVector(side, col * 1.1 + random(-0.4, 0.4)).add(vec(0, row * 0.9 + random(0.4, 2.2), 0));
        this.world.shoot(this, kind, from.clone().addScaledVector(side, col * 0.22).add(vec(0, row * 0.2, 0)), sAim, dmg, pen, w.splash);
      }
      this.world.sound('fireRoar', 1.05);
      this.world.effect('smoke', from, Y, 1.4);
    } else if (this.type === 'nestOfBees') {
      // Song–Ming Chinese Nest of Bees: 10 rapid whistling fire-arrow rockets!
      const side = vec().crossVectors(Y, aim.clone().sub(from)).normalize();
      for (let i = 0; i < 10; i++) {
        const aAng = (i / 10) * Math.PI * 2;
        const sAim = aim.clone().addScaledVector(side, Math.cos(aAng) * 2.1 + random(-0.4, 0.4)).add(vec(0, Math.sin(aAng) * 1.2 + random(0.3, 1.8), 0));
        this.world.shoot(this, kind, from.clone().addScaledVector(side, Math.cos(aAng) * 0.28).add(vec(0, Math.sin(aAng) * 0.25, 0)), sAim, dmg, pen, w.splash);
      }
      this.world.sound('fireRoar', 0.95);
      this.world.effect('smoke', from, Y, 1.2);
    } else if (this.type === 'organGun') {
      // Medieval Ribauldequin: ALL 7 parallel bronze gun barrels fire simultaneously!
      const side = vec().crossVectors(Y, aim.clone().sub(from)).normalize();
      for (let i = -3; i <= 3; i++) {
        const sAim = aim.clone().addScaledVector(side, i * 0.72).add(vec(0, random(-0.18, 0.22), 0));
        this.world.shoot(this, kind, from.clone().addScaledVector(side, i * 0.17), sAim, dmg, pen, w.splash);
      }
      this.world.sound('cannon', 1.0);
      this.world.effect('smoke', from, Y, 1.35);
    } else if (this.type === 'greekFire') {
      // Byzantine siphon: pressurized 3-jet cone of sticky liquid fire!
      const side = vec().crossVectors(Y, aim.clone().sub(from)).normalize();
      for (let i = -1; i <= 1; i++) {
        const sAim = aim.clone().addScaledVector(side, i * 0.95).add(vec(0, random(-0.2, 0.4), 0));
        this.world.shoot(this, kind, from.clone(), sAim, dmg, pen, w.splash);
      }
      this.world.sound('fireRoar', 0.92);
      this.world.effect('fire', from, aim.clone().sub(from).normalize(), 1.25);
    } else if (this.type === 'mortar') {
      // High-arc 45° siege mortar bomb lobbed cleanly over shields & walls!
      const highAim = aim.clone().add(vec(0, Math.max(4.5, dist * 0.34), 0));
      this.world.shoot(this, kind, from, highAim, dmg, pen, w.splash);
      this.world.sound('cannon', 1.1);
      this.world.effect('smoke', from, Y, 1.6);
    } else {
      this.world.shoot(this, kind, from, aim, dmg, pen, w.splash);
    }

    const fwd = this.forward();
    if (kind === 'dragonFlame') {
      this.world.sound('roar');
      this.world.sound('fireRoar');
      this.world.effect('fire', from, fwd, 1.85);
      this.world.shake(.11);
    } else if (kind === 'fireball' || kind === 'hex' || kind === 'flame') {
      if (kind === 'flame') {
        this.world.sound('fireRoar', 0.72);
        this.world.effect('fire', from, fwd, .95);
        this.world.shake(.025);
      } else {
        this.world.sound('magic');
        if (kind === 'fireball') this.world.sound('fireRoar');
        this.world.effect(kind === 'fireball' ? 'fire' : 'hex', from, fwd, .85);
        this.world.shake(.06);
      }
    } else if (kind === 'boomerang') {
      this.world.sound('throwBlade', 0.85);
    } else if (kind === 'plasma') {
      this.world.sound('plasma');
      this.world.effect('plasma', from, fwd, .75);
      this.world.shake(.045);
    } else if (kind === 'cannonball') {
      this.world.sound('cannon');
      this.world.muzzleFlash?.(from, fwd, 'cannon');
      this.world.shake(.14);
    } else if (kind === 'boulder') {
      this.world.sound('catapult');
      this.world.effect('dust', from, Y, .7);
      this.world.shake(.09);
    } else if (kind === 'grenade') {
      this.world.sound('grenadeThrow');
      this.world.effect('spark', from, fwd, .45);
    } else if (kind === 'ball') {
      this.world.sound('musketShot');
      this.world.muzzleFlash?.(from, fwd, 'musket');
      this.world.shake(.075);
    } else if (kind === 'bullet') {
      if (a.gear === 'revolver' || a.gear === 'officerPistol') {
        this.world.sound('pistolShot');
        this.world.muzzleFlash?.(from, fwd, 'pistol');
        this.world.shake(.038);
      } else if (a.gear === 'mp40') {
        this.world.sound('smgShot');
        this.world.muzzleFlash?.(from, fwd, 'smg');
        this.world.shake(.028);
      } else {
        this.world.sound('rifleShot');
        this.world.muzzleFlash?.(from, fwd, 'rifle');
        this.world.shake(.052);
      }
    } else if (kind === 'harpoon') {
      this.world.sound('ballista');
      this.world.shake(.08);
    } else if (kind === 'bolt') {
      this.world.sound('crossbow');
    } else if (kind === 'pilum' || kind === 'shuriken') {
      this.world.sound('throwBlade');
    } else {
      this.world.sound('bow');
    }
  }

  private sweep(a: Attack, enemies: Soldier[], dt: number) {
    const bash = a.kind === 'bash';
    const fist = a.kind === 'punch';
    const weapon: Weapon = WEAPONS[a.gear];
    const beastAttack = (this.type === 'elephant' || this.isBeast || this.rampaging) && !!this.model.mount && !this.mountDead;
    const isElephant = beastAttack && this.spec.mount === 'elephant';
    const ramAttack = this.type === 'batteringRam' && !!this.model.siege?.barrel;
    const tool = ramAttack
      ? this.model.siege!.barrel!
      : beastAttack
      ? this.model.mount!.head
      : bash ? this.shield : fist ? this.model[a.side].hand : a.side === 'L' && this.offhand ? this.offhand : this.held;
    if (!tool) return;
    if (ramAttack) {
      traceBase.set(0, 0, .65).applyMatrix4(tool.matrixWorld);
      traceTip.set(0, .05, 2.05).applyMatrix4(tool.matrixWorld);
    } else if (beastAttack) {
      const span = isElephant ? .45 : .32;
      traceBase.set(-span, -.1, isElephant ? .8 : .35).applyMatrix4(tool.matrixWorld);
      traceTip.set(span, .25, isElephant ? 1.9 : 1.05).applyMatrix4(tool.matrixWorld);
    } else if (bash || fist) {
      traceBase.set(0, 0, 0).applyMatrix4(tool.matrixWorld);
      traceTip.set(0, 0, bash ? .235 : .22).applyMatrix4(tool.matrixWorld);
    } else {
      traceBase.set(0, weapon.start, 0).applyMatrix4(tool.matrixWorld);
      traceTip.set(a.gear === 'katana' ? .121 : 0, weapon.tip, 0).applyMatrix4(tool.matrixWorld);
    }
    if (!this.previousSweep) {
      this.oldBase.copy(traceBase);
      this.oldTip.copy(traceTip);
      this.previousSweep = true;
    }
    const heavy = weapon.cost > 26 || beastAttack || this.activeMount === 'horse';
    const active = a.t > .34 && a.t < .74;
    const tipSpeed = this.oldTip.distanceTo(traceTip) / Math.max(dt, .001);
    // Telegraphed danger glint on enemy melee windups so player can Perfect Dodge or Clash Parry!
    if (!this.controlled && !this.manual && a.t > .16 && a.t < .25 && this.target?.controlled && Math.random() < .42) {
      this.world.effect('spark', traceTip, Y, .42);
    }
    if (active && !a.released) {
      this.world.sound(beastAttack ? 'clubSwing' : swingSoundFor(a.gear, a.kind));
      a.released = true;
    }
    // Luminous weapon swing trail ribbon during active blade arcs!
    if (active && !fist && !bash && !beastAttack && tipSpeed > 2.0) {
      const trailCol = this.controlled
        ? (this.perfectCounterTimer > 0 ? 0x7aeaff : this.comboStep === 0 ? 0xffd84d : 0xfff3d1)
        : (heavy ? 0xff8c42 : 0xe8f0ff);
      this.world.slash?.(this.oldTip, traceTip, trailCol, heavy ? .19 : .12);
    }
    if (heavy && a.kind === 'overhead' && this.oldTip.y >= .073 && traceTip.y < .073 && !a.contacted.size) {
      this.world.effect('dust', traceTip);
      this.world.sound('thud');
      this.world.shake(.055);
    }
    const maxTargets = beastAttack || ramAttack ? 4 : this.controlled ? 3 : (heavy && a.kind === 'cut') ? 3 : 1;
    if (active && !this.manual && (tipSpeed > .32 || beastAttack || ramAttack || bash || fist || this.controlled) && a.contacted.size < maxTargets) {
      const width = (isElephant || ramAttack ? .62 : beastAttack ? .45 : bash ? .25 : fist ? .18 : heavy ? .14 : .068) + (this.controlled ? .22 : 0);
      const limit = ((weapon.tip + (isElephant || ramAttack ? 2.4 : this.activeMount ? 1.35 : 0)) * this.spec.scale + (this.controlled ? 2.45 : 1.85)) ** 2;
      for (const target of enemies) {
        if (target.dead || target === this || a.contacted.has(target.id) || this.root.position.distanceToSquared(target.root.position) > limit) continue;
        let hit = target.contact(traceBase, traceTip, width);
        for (let i = 0; !hit && i <= 4; i++) {
          previous.lerpVectors(this.oldTip, this.oldBase, .25 * i);
          current.lerpVectors(traceTip, traceBase, .25 * i);
          hit = target.contact(previous, current, width);
        }
        let haft = false;
        if (!hit && weapon.start > .443 && a.t > .469 && !fist && !bash && !beastAttack) {
          previous.set(0, .071, 0).applyMatrix4(tool.matrixWorld);
          hit = target.contact(previous, traceBase, .036);
          haft = !!hit;
        }
        if (!hit) continue;
        // If player is manually aiming at enemy's head and lands a high overhead/thrust hit near the head, honor the headshot!
        if (this.controlled && !target.isBeast && !target.rampaging && !isMountZone(hit.zone) && (this.playerInput?.aimZone === 'head' || a.aimY > 1.5) && hit.zone === 'torso' && hit.point.y > target.center('torso').y + .18 * target.spec.scale) {
          hit = { ...hit, zone: 'head', point: target.center('head') };
        }
        a.contacted.add(target.id);
        const direction = traceTip.clone().sub(this.oldTip);
        if (direction.lengthSq() < 1e-5) direction.copy(this.forward());
        direction.normalize();
        const facing = this.forward();
        direction.y *= .382;
        direction.addScaledVector(facing, a.kind === 'cut' ? .658 : 1.186).normalize();
        const velocity = clamp(tipSpeed / (a.kind === 'thrust' ? 5.81 : 11.8), this.controlled ? .95 : .664, 1.24);
        const cost = (this.stamina < 12 && !this.controlled ? .718 : 1) * (weapon.twoHands && !this.hasHand('L') ? .62 : 1);
        const isCrit = this.controlled && (this.comboStep === 0 || this.perfectCounterTimer > 0);
        const comboBonus = this.controlled ? (this.comboStep === 0 ? 1.38 : 1.12) * (this.perfectCounterTimer > 0 ? 1.55 : 1) : 1;
        const power = cost * velocity * comboBonus * (1 + .34 * a.charge) * (!beastAttack && (this.hurt(`arm${a.side}`) || this.hurt(`fore${a.side}`)) ? .722 : 1);
        const playerKickForce = (this.controlled && (bash || fist)) ? 9.6 : 0;
        const baseDamage = beastAttack ? (isElephant ? 64 : 40) : haft ? 12 : bash ? 16 : weapon.damage;
        const result = target.receive(hit, {
          damage: baseDamage * power * (a.contacted.size > 1 ? .78 : 1),
          force: Math.max(playerKickForce, (haft ? 5.82 : bash ? 8.5 : fist ? 2.4 : isElephant ? 15 : beastAttack ? 12.2 : weapon.kind === 'blunt' ? 11.4 : heavy ? 7.2 : 3.55) * power),
          penetration: bash || haft ? .13 : beastAttack ? .58 : weapon.penetration, gear: a.gear,
          kind: bash || haft || beastAttack ? 'blunt' : a.kind === 'thrust' ? 'pierce' : weapon.kind, dir: direction,
          fromPlayer: this.controlled,
          crit: isCrit,
        });
        if (this.controlled) {
          this.perfectCounterTimer = 0;
          const isHead = hit.zone === 'head' || hit.zone === 'mountHead';
          this.ultCharge = Math.min(100, this.ultCharge + (isHead ? 24 : target.dead ? 22 : 14));
          this.world.onPlayerFeedback?.(isHead ? 'headshot' : 'hit');
        }
        if (this.type === 'titan') {
          this.world.explode?.(hit.point, 2.35, 'fire', this.team);
          if (!target.isDragon && target.type !== 'titan') target.burnTimer = Math.max(target.burnTimer, 3.8);
        } else if (this.type === 'thor') {
          this.world.effect('plasma', hit.point, Y, 0.9);
          this.world.ring?.(hit.point.clone().setY(0.18), 0x45c8ff, 2.4, 0.42);
          this.world.shake(0.09);
        } else if (this.type === 'golem' || this.type === 'batteringRam') {
          this.world.effect('dust', hit.point.clone().setY(0.1), Y, 1.8);
          this.world.ring?.(hit.point.clone().setY(0.12), 0xd8c382, this.type === 'batteringRam' ? 2.6 : 2.2, 0.45);
          this.world.shake(0.12);
        }
        if (haft) this.knock.addScaledVector(facing, -2.818);
        if (result === 'block') {
          this.motion.react(this, `arm${a.side}`, facing.negate(), .63);
          this.knock.addScaledVector(facing, 1.26);
          this.cooldown = this.controlled ? .18 : .54;
          this.attack = null;
          this.anim = 'stance';
          this.recover = this.controlled ? .06 : .17;
          break;
        }
        if (a.contacted.size >= maxTargets) break;
      }
    }
    this.oldBase.copy(traceBase);
    this.oldTip.copy(traceTip);
  }

  // Advance everyone before resolving any strikes. Both armies then use the
  // same instant's collision geometry, even on slow frames.
  animate(dt: number, playing: boolean, enemies: Soldier[]) {
    this.time += dt;
    if (this.lastHit) this.lastHit.age += dt;
    if (this.poolDelay > 0) {
      this.poolDelay -= dt;
      if (this.poolDelay <= 0 && this.bloodKind !== 'none') {
        this.world.spill(this.root.position, random(.64, 1.15) * Math.max(1, this.spec.scale), this.bloodKind);
      }
    }
    // Wounded blood-drip trail behind injured moving warriors or animals
    const riderInjured = !this.riderDead && this.bloodKind !== 'none' && this.hp < this.spec.hp * .65;
    const mountInjured = this.mountMaxHP > 0 && !this.mountDead && this.mountHP < this.mountMaxHP * .65;
    if (!this.dead && (riderInjured || mountInjured) && this.velocity.lengthSq() > .25) {
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = random(.34, .75);
        const p = pos.copy(this.root.position).setY(.02);
        p.x += random(-.22, .22);
        p.z += random(-.22, .22);
        const dripTone: BloodTone = (mountInjured && !riderInjured) || this.bloodKind === 'none' ? this.mountBloodKind : this.bloodKind;
        this.world.spill(p, random(.09, .19), dripTone);
      }
    }
    for (const leak of this.leaks) {
      leak.left -= dt;
      leak.timer -= dt;
      const tone = leak.tone ?? this.bloodKind;
      if (leak.left > 0 && leak.timer < 0 && tone !== 'none') {
        // Rhythmic arterial pulse spurt
        const pulse = .55 + .45 * Math.sin(this.time * 13.5);
        leak.timer = .056 + (3.6 - leak.left) * .032;
        const p = leak.anchor.getWorldPosition(pos);
        const burstKind = this.bloodBurstFor(tone);
        this.world.effect(burstKind, p, vec(random(-.25, .25), 1, random(-.25, .25)).normalize(), .34 * leak.left * pulse);
      }
    }
    if (!this.dead && !this.riderDead && this.bleeding && this.bloodKind !== 'none') {
      this.hp -= this.bleeding * dt;
      if (this.hp <= 0) {
        if (this.hasRiderMount && !this.mountDead) this.killRider(this.forward().negate(), 'waist', 2.43);
        else this.die(this.forward().negate(), 'waist', 2.43);
      }
    }
    if (!this.dead && this.burnTimer > 0 && !this.isDragon && this.type !== 'titan') {
      this.burnTimer -= dt;
      this.burnTick -= dt;
      if (this.burnTick <= 0) {
        this.burnTick = 0.22;
        const p = this.center('torso', pos);
        this.world.effect('fire', p, Y, .48);
        this.hp -= 2.2;
        if (this.hp <= 0) {
          if (this.hasRiderMount && !this.mountDead) this.killRider(this.forward().negate(), 'torso', 2.2);
          else this.die(this.forward().negate(), 'torso', 2.2);
        }
      }
    }
    if (!this.dead && this.mountMaxHP > 0 && !this.mountDead && this.mountBleed > 0) {
      this.mountHP -= this.mountBleed * dt;
      if (this.isBeast) this.hp = Math.max(0, this.mountHP);
      if (this.mountHP <= 0) this.killMount(this.forward().negate(), 3.2);
    }
    if (this.dead) {
      if (this.ragdoll?.update(dt, this.missing)) {
        this.world.effect('dust', this.root.position);
        this.world.sound('thud');
      }
      return;
    }
    this.trampleCooldown = Math.max(0, this.trampleCooldown - dt);
    if (this.rampaging && !this.mountDead && playing && this.velocity.lengthSq() > 5.2 && this.trampleCooldown <= 0) {
      const trampleR = this.spec.mount === 'elephant' ? 2.15 : 1.55;
      const trampleR2 = trampleR * trampleR;
      for (const other of enemies) {
        if (other.dead || other === this) continue;
        const d2 = other.root.position.distanceToSquared(this.root.position);
        if (d2 > trampleR2) continue;
        const dir = other.root.position.clone().sub(this.root.position).setY(.35).normalize();
        const hitZone: Zone | MountZone = (other.isBeast || other.rampaging) ? 'mountBody' : 'torso';
        other.receive(
          { zone: hitZone, t: 0, point: other.center(hitZone), normal: dir.clone().negate(), part: isMountZone(hitZone) ? 'mount' : 'rider' },
          {
            damage: this.spec.mount === 'elephant' ? 50 : 32,
            force: this.spec.mount === 'elephant' ? 14 : 11.2,
            penetration: .6,
            kind: 'blunt',
            gear: 'tusk',
            dir,
          },
        );
        this.world.effect('dust', other.root.position.clone().setY(.1), Y, 1.1);
        this.world.sound('thud');
        this.trampleCooldown = .52;
        break;
      }
    }
    this.cooldown -= dt;
    this.rethink -= dt;
    this.recover -= dt;
    this.dodge -= dt;
    this.brace -= dt;
    this.nextFlinch -= dt;
    this.knockTime = Math.max(0, this.knockTime - dt);
    if (this.fallen) this.fallTime += dt;
    this.movement.setScalar(0);
    if (!this.attack) {
      const regen = this.controlled
        ? (this.anim === 'run' && this.playerInput?.sprint ? -4.5 : 38)
        : (this.anim === 'run' ? -2.2 : this.stamina < 11 ? 31 : 24);
      this.stamina = clamp(this.stamina + dt * regen, 0, 100);
    }
    if (this.controlled) {
      this.control(dt, enemies);
    } else if (this.manual) {
      this.anim = this.manual;
      this.guarding = this.manual === 'block';
      if (this.manual === 'attack' && !this.attack && this.cooldown <= 0 && !this.incapacitated) {
        this.beginAttack(this.hasPilum && this.hasHand('R'), !this.mainHand && !!this.shield);
      }
      if (this.manual === 'hit' && this.nextFlinch <= 0) {
        this.motion.react(this, 'head', vec(random(-1, 1), 0, -1), 1.03);
        this.nextFlinch = 1.29;
      }
    } else if (playing) this.decide(dt, enemies);
    else this.anim = 'idle';

    if (this.limp && !this.controlled) this.movement.multiplyScalar(.643);
    if (this.recover > 0 || this.knockTime > 0) this.movement.multiplyScalar(.031);
    const accel = this.controlled ? (this.dodgeTimer > 0 ? 28 : 20) : this.attack ? 16 : 9.4;
    this.velocity.lerp(this.movement, 1 - Math.exp(-dt * accel));
    this.root.position.addScaledVector(this.velocity, dt).addScaledVector(this.knock, dt);
    this.knock.multiplyScalar(Math.exp(-dt * 6.8));

    // Vertical jump arc physics
    if (this.jumpY > 0 || this.jumpVy > 0) {
      this.jumpY += this.jumpVy * dt;
      this.jumpVy -= 20.5 * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVy = 0;
        this.world.effect('step', this.root.position);
      }
    }
    this.root.position.y = this.jumpY;

    if (this.world.showcase && !this.controlled) {
      if (!(this.hasRiderMount && this.mountDead)) {
        this.root.position.clampLength(0, .713);
        if (!this.fallen && this.knockTime === 0 && this.recover < -.285) this.root.position.multiplyScalar(Math.exp(-1.24 * dt));
      }
    } else if (this.world.bounds) {
      const hw = this.world.bounds.halfW - 2;
      const hd = this.world.bounds.halfD - 2;
      this.root.position.x = clamp(this.root.position.x, -hw, hw);
      this.root.position.z = clamp(this.root.position.z, -hd, hd);
    } else {
      const len = Math.hypot(this.root.position.x, this.root.position.z);
      if (len > 26) {
        this.root.position.x *= 26 / len;
        this.root.position.z *= 26 / len;
      }
    }
    if (this.attack) {
      const baseDur = this.attack.kind === 'pilum' ? 1.18 : this.attack.kind === 'shuriken' ? .62 : this.attack.kind === 'bash' ? .72 : WEAPONS[this.attack.gear].duration;
      const speedMul = this.controlled ? .72 : (this.stamina < 14 ? 1.183 : 1);
      this.attack.t += dt / Math.max(.26, baseDur * speedMul);
    }
    this.motion.update(this, dt);
    this.boxes.refresh();
  }

  resolve(dt: number, enemies: Soldier[]) {
    const a = this.attack;
    if (!a || !this.ready) return;
    if (a.kind in SHOTS) this.prepareShot(a);
    else this.sweep(a, enemies, dt);
    if (a.t >= 1) {
      this.emptySwings = a.contacted.size ? 0 : this.emptySwings + 1;
      this.attack = null;
      this.cooldown = this.controlled ? (this.attackBuffer > 0 ? .02 : .06) : this.manual ? .206 : random(.286, .614) + Math.max(0, 39 - this.stamina) * .012;
    }
  }

  footstep(pt: THREE.Vector3, fast: boolean) {
    if (fast) this.world.effect('step', pt);
    const mnt = this.activeMount;
    if (mnt === 'horse') {
      if (this.world.showcase || this.controlled || Math.random() < .22) this.world.sound('hoof');
      return;
    }
    if (mnt === 'elephant' || mnt === 'dragon' || this.type === 'troll' || this.type === 'giant') {
      this.world.effect('dust', pt, Y, .65);
      if (this.world.showcase || this.controlled || Math.random() < .35) {
        this.world.sound('thud');
        if (this.controlled) this.world.shake(.032);
      }
      return;
    }
    if (this.world.showcase || this.controlled || Math.random() < .096) this.world.sound('step');
  }

  private release(g: THREE.Object3D | null, dir: THREE.Vector3, power = 1.46) {
    if (!g || !g.parent || g.parent === this.world.scene) return;
    if (g.visible) this.world.drop(g, dir, false, power);
    else g.removeFromParent();
  }
  private dropWeapons(dir: THREE.Vector3) {
    this.release(this.mainHand, dir);
    this.release(this.offhand, dir);
    this.release(this.model.backup, dir);
    this.release(this.model.pilum, dir);
    this.mainHand = this.offhand = null;
    this.backupDrawn = false;
    this.shieldHP = 0;
  }

  private mark(parent: THREE.Object3D, point: THREE.Vector3, normal: THREE.Vector3, armored: boolean, toneOverride?: BloodTone) {
    if (this.marks++ >= 28) return;
    const bk = toneOverride ?? this.bloodKind;
    const plate = armored || this.world.goreMul === 0 || bk === 'none';
    const woundDark = bk === 'green' ? 0x105e1e : bk === 'zombie' ? 0x263b11 : bk === 'demon' ? 0x6b0b04 : 0x4d0307;
    const woundBright = bk === 'green' ? 0x3be056 : bk === 'zombie' ? 0x5c7d2b : bk === 'demon' ? 0xff4b14 : 0x8a0810;
    const dripCol = bk === 'green' ? 0x1c9430 : bk === 'zombie' ? 0x3c591e : bk === 'demon' ? 0xb81a0b : 0x63040a;
    const damage = part(parent, 'damage', `${plate ? 'scar' : `slash:${bk}`}`, f => {
      f.gem(plate ? ink : woundDark, [0, 0, 0], [.082, .025, .016]);
      f.gem(plate ? silver : woundBright, [.009, .009, .008], [.072, .01, .008]);
      if (plate) {
        f.gem(ink, [.017, -.017, 0], [.036, .006, .009], [0, 0, .04]);
        f.gem(silver, [-.032, -.019, .001], [.026, .003, .008]);
      } else {
        f.gem(dripCol, [-.012, -.036, .003], [.014, .058, .008], [0, 0, .21]);
      }
    }, matte);
    damage.position.copy(parent.worldToLocal(point.clone()));
    damage.quaternion.copy(parent.getWorldQuaternion(unitZ).invert().multiply(q().setFromUnitVectors(Z, normal)));
    damage.rotateZ(random(.27, .91) * (this.marks % 2 ? 1 : -1));
    damage.castShadow = false;
  }

  private damageShield(hit: Intersection, blow: Blow) {
    const shield = this.shield;
    if (!shield) return;
    const breaker = ['dane', 'viking', 'maul', 'halberd', 'dwarfAxe', 'labrys', 'club'].includes(blow.gear ?? '');
    const wear = blow.projectile === 'pilum' || blow.projectile === 'harpoon' ? 1.97 : breaker ? 1.24 : .631;
    this.lastHit = { zone: 'shield', lost: Math.min(blow.damage * wear, this.shieldHP), absorbed: blow.damage, age: 0 };
    this.shieldHP = Math.max(0, this.shieldHP - blow.damage * wear);
    this.stamina = Math.max(0, this.stamina - 8 - blow.force * 1.029);
    const metalShield = metalShieldUnits.has(this.type);
    if (blow.projectile === 'bullet' || blow.projectile === 'ball') {
      this.world.sound(metalShield ? 'bulletRicochet' : 'woodBreak', .85);
    } else if (blow.projectile === 'arrow' || blow.projectile === 'bolt' || blow.projectile === 'pilum' || blow.projectile === 'harpoon') {
      this.world.sound(metalShield ? 'arrowArmor' : 'arrowWood');
    } else {
      this.world.sound(metalShield ? 'shieldMetal' : 'shield');
    }
    this.world.effect(breaker ? 'splinter' : 'spark', hit.point, hit.normal);
    this.mark(shield, hit.point, hit.normal, true);
    this.motion.react(this, 'foreL', blow.dir, blow.force * .128);
    this.knock.addScaledVector(blow.dir, blow.force * .156).setY(0);
    this.world.impact(blow.force * .007);
    if (!this.shieldHP) {
      this.release(shield, blow.dir, 2.46);
      this.offhand = null;
      this.recover = .612;
      this.world.sound(metalShield ? 'clang' : 'woodBreak');
      this.world.effect('splinter', hit.point);
      this.world.event(this.team, `${this.name} lost the shield`);
    }
  }

  receive(hit: Intersection, blow: Blow): 'block' | 'deflect' | 'damage' {
    let { zone, point } = hit;
    // Separate animal/mount physics: hitting the animal NEVER hurts the human rider!
    if (isMountZone(zone)) return this.receiveMount(hit, blow);
    // WuWa Perfect Dodge i-frames!
    if (this.controlled && this.invulnTimer > 0 && !blow.manual) {
      this.world.sound('perfectDodge');
      this.world.slowMo?.(.42, .22);
      this.world.effect('spark', this.center('torso'), Y, 1.7);
      this.world.ring?.(this.root.position.clone().setY(.18), 0x7aeaff, 2.8, .32);
      this.stamina = Math.min(100, this.stamina + 45);
      this.ultCharge = Math.min(100, this.ultCharge + 28);
      this.perfectCounterTimer = 2.8;
      this.world.event(this.team, 'PERFECT DODGE!');
      this.world.damagePopup?.(this.center('head').add(vec(0, .35, 0)), 'PERFECT DODGE!', 'parry');
      this.world.onPlayerFeedback?.('dodge');
      return 'deflect';
    }
    // WuWa Attack Clash Parry! Swinging right into an enemy melee strike parries it!
    if (this.controlled && !blow.projectile && !blow.manual && this.attack && this.attack.t > .12 && this.attack.t < .64 && this.held) {
      this.world.sound('perfectDodge');
      this.world.sound('clang');
      this.world.effect('spark', point, hit.normal, 2.2);
      this.world.ring?.(point.clone(), 0xffdf52, 2.1, .28);
      this.world.shake(.085);
      this.world.slowMo?.(.22, .3);
      this.stamina = Math.min(100, this.stamina + 30);
      this.ultCharge = Math.min(100, this.ultCharge + 24);
      this.world.event(this.team, 'PARRY!');
      this.world.damagePopup?.(point.clone().add(vec(0, .3, 0)), 'PARRY!', 'parry');
      this.world.onPlayerFeedback?.('parry');
      return 'block';
    }
    if (this.riderDead) return 'deflect';
    if (zone === 'shield') {
      if (blow.sever) this.sever('armL', blow.dir, blow.force);
      else {
        this.damageShield(hit, blow);
        this.world.damagePopup?.(point.clone().add(vec(0, .25, 0)), 'BLOCKED', 'block');
      }
      return 'block';
    }
    if (this.missing(zone)) return 'deflect';
    const facing = -this.forward(front).dot(blow.dir);
    if (this.guarding && !this.shield && !blow.projectile && this.held && !blow.manual && facing > .42 && this.stamina > 10 && blow.force < (this.controlled ? 12 : 7.46)) {
      this.world.sound('clang');
      this.world.effect('spark', point, hit.normal, 1.5);
      this.world.ring?.(point.clone(), 0xffdf52, 1.4, .22);
      this.stamina = Math.max(0, this.stamina - (this.controlled ? 10 : 16));
      this.motion.react(this, 'armR', blow.dir, .353);
      this.world.event(this.team, `${this.name} parried`);
      this.world.damagePopup?.(point.clone().add(vec(0, .25, 0)), 'PARRY!', 'parry');
      if (this.controlled) this.world.onPlayerFeedback?.('parry');
      return 'block';
    }
    const health = this.health[zone];
    const armor = this.protection(zone);
    const normal = hit.normal.clone();
    const directness = Math.abs(normal.dot(blow.dir));
    const glance = !blow.manual && !blow.fromPlayer && armor > .365 && directness < .27 && blow.penetration < .51;
    const material = armor * (1 - blow.penetration) * (facing < -.37 ? .78 : 1);
    const armorHit = armor > .33 && !blow.sever;
    const isHeadshot = zone === 'head' && !glance;
    // Heroic resilience for controlled warrior so duels & battles feel fun and fair!
    const heroScale = this.controlled && !blow.manual ? .52 : 1;
    const actual = blow.damage * (1 - material) * (glance ? .277 : 1) * heroScale;
    const partScale = isHeadshot ? (this.controlled ? 1.24 : armorHit ? 1.85 : 2.25) : zone === 'torso' || zone === 'waist' ? 1 : .681;
    const force = clamp(blow.force * (isHeadshot ? 1.32 : 1) * 83 / this.effectiveMass, .38, 14);
    const blunt = blow.kind === 'blunt';
    const sharp = blow.kind === 'edge';
    const loss = partScale * actual;
    health.wear = clamp(health.wear + blow.damage * (isHeadshot ? .009 : blunt ? .0067 : .0039) * heroScale);
    const limbDmgMul = isHeadshot ? 1.65 : sharp ? 1.38 : blow.projectile ? 1.35 : blunt ? 1.05 : 1.15;
    health.hp = Math.max(0, health.hp - actual * limbDmgMul);
    const dealt = Math.max(1, Math.round(loss));
    const prevHp = this.hp;
    this.lastHit = { zone, lost: Math.ceil(prevHp) - Math.ceil(Math.max(0, prevHp - loss)), absorbed: Math.max(0, blow.damage - actual), age: 0 };
    const wasAlive = !this.dead && !this.riderDead;
    if (!this.dead && !this.riderDead) this.hp = Math.max(0, this.hp - loss);
    this.world.impact(force * (isHeadshot ? .018 : .012));
    if (armorHit || glance) this.world.effect('spark', point, normal, isHeadshot ? 1.45 : glance ? 1.23 : .619);
    const hasBlood = !blow.sever && actual > 4 && (!blunt || actual > 9 || isHeadshot) && this.bloodKind !== 'none' && this.world.goreMul > 0;
    const bloodIntensity = (blunt ? clamp(actual / 42, .42, 1.25) : armorHit ? .72 : clamp(actual / 22, .56, 2.15)) * (isHeadshot ? 1.65 : 1) * (glance ? .42 : 1);
    playImpactSounds(this.world, blow, armorHit, glance, isHeadshot, hasBlood, bloodIntensity);
    if (isHeadshot) {
      this.world.ring?.(point.clone(), 0xff4c4c, 1.15, .24);
      this.world.damagePopup?.(point.clone().add(vec(0, .28, 0)), `${dealt} HEADSHOT!`, 'headshot');
      if (blow.fromPlayer) this.world.event(this.team === 'blue' ? 'red' : 'blue', `HEADSHOT! -${dealt}`);
    } else if (blow.fromPlayer || this.controlled) {
      this.world.damagePopup?.(
        point.clone().add(vec(0, .22, 0)),
        blow.crit ? `${dealt} CRIT!` : `${dealt}`,
        blow.crit ? 'crit' : 'normal',
      );
    }
    // Project approximate capsule contacts back to the facets of the armor.
    surfaceRay.set(point.clone().addScaledVector(normal, .257), normal.clone().negate());
    const surface = surfaceRay.intersectObject(this.joint(zone), true).find(h => h.object.name === zone && h.distance < .529);
    if (surface) point = surface.point;
    this.mark(this.joint(zone), point, normal, glance || armorHit || blunt);
    if (!blow.sever && actual > 4 && (!blunt || actual > 9 || isHeadshot)) {
      const headMul = isHeadshot ? 1.65 : 1;
      const glanceMul = glance ? .42 : 1;
      const intensity = (blunt ? clamp(actual / 42, .42, 1.25) : armorHit ? .72 : clamp(actual / 22, .56, 2.15)) * headMul * glanceMul;
      // Directional arterial spray along impact + exit wound burst on headshots, gunfire & high-penetration hits!
      const sprayDir = normal.clone().addScaledVector(blow.dir, .55).normalize();
      this.bleed(point, sprayDir, intensity);
      if (!glance && (isHeadshot || blow.projectile || (blow.penetration > .36 && actual > 14))) {
        const exitPt = point.clone().addScaledVector(blow.dir, .28);
        this.bleed(exitPt, blow.dir.clone(), intensity * (isHeadshot ? 1.45 : 1.18));
      }
    }
    if (this.dead) this.ragdoll?.kick(zone, blow.dir, force);
    else {
      const response = (isHeadshot ? 1.65 : 1) * clamp(force * .186 + actual / 100, .241, 1.65);
      this.motion.react(this, zone, blow.dir, response);
      this.stamina = Math.max(0, this.stamina - Math.min(this.controlled ? 16 : 31, blunt ? force * 2.9 : actual / 4));
      this.knock.addScaledVector(blow.dir, force * (glance ? .214 : this.controlled ? .3 : .52)).setY(0);
      const trip = blunt && !this.activeMount && !this.spec.siege && (force > (this.controlled ? 11.2 : 7.37) || (zone.startsWith('shin') && force > (this.controlled ? 8.5 : 4.65)));
      if (!this.fallen && !blow.sever && trip && this.knockTime <= 0) {
        this.knockTime = this.controlled ? .65 : 1.39;
        this.knockSign = facing > 0 ? -1 : 1;
        this.world.effect('dust', this.root.position);
        this.world.event(this.team, `${this.name} knocked down`);
      }
      if (isHeadshot && !this.controlled && this.attack && this.attack.t < .5) {
        // Headshots stagger & interrupt enemy windups!
        this.attack = null;
        this.cooldown = .34;
        this.recover = .32;
      } else if (trip || (!this.controlled && this.attack && this.attack.t < .295 && actual > (this.type === 'berserker' || this.type === 'minotaur' || this.type === 'troll' ? 44 : 23))) {
        this.attack = null;
        this.cooldown = .28;
        this.recover = .243;
      }
    }
    // Realistic dismemberment for BOTH slashing blades AND shooting (bullets, musket balls, arrows, bolts, cannonballs, plasma, heavy blunt)!
    const helmetIntact = zone === 'head' && armor > .45 && health.wear < .28 && !blow.sever;
    const ballisticSever = !!blow.projectile && (
      blow.projectile === 'ball' || blow.projectile === 'bullet' || blow.projectile === 'cannonball'
      || blow.projectile === 'boulder' || blow.projectile === 'harpoon' || blow.projectile === 'plasma'
      || blow.projectile === 'fireball' || blow.projectile === 'dragonFlame'
      || ((blow.projectile === 'arrow' || blow.projectile === 'bolt' || blow.projectile === 'pilum' || blow.projectile === 'shuriken') && (health.hp === 0 || actual > 20))
    );
    const heavyCrush = blunt && (actual > 22 || force > 6.2);
    const canDismember = sharp || ballisticSever || heavyCrush || (blow.kind === 'pierce' && actual > 18);
    const limbThreshold = (this.controlled ? 26 : 11) / Math.max(.75, this.world.goreMul);
    const devastatingLimbBlow = !isHeadshot && zone !== 'torso' && zone !== 'waist' && armor < .38 && actual >= health.max * .85;
    const cut = canDismember && !glance && !helmetIntact && this.world.goreMul > 0
      && (health.hp === 0 || devastatingLimbBlow)
      && actual > limbThreshold;

    const killHuman = () => {
      if (this.hasRiderMount && !this.mountDead) this.killRider(blow.dir, zone, force);
      else this.die(blow.dir, zone, force);
    };

    if (blow.sever || (cut && zone !== 'torso' && (zone !== 'waist' || blow.damage > 46))) {
      this.sever(zone === 'torso' ? 'waist' : zone, blow.dir, force);
      if (this.hp <= 0 && !this.dead && !this.riderDead) killHuman();
    } else if (this.hp <= 0 && !this.dead && !this.riderDead) {
      killHuman();
    }
    if (wasAlive && (this.dead || this.riderDead) && (blow.fromPlayer || isHeadshot)) {
      // Dramatic finishing blow slow-motion!
      this.world.slowMo?.(isHeadshot ? .62 : .38, .28);
    }
    return glance ? 'deflect' : 'damage';
  }

  private receiveMount(hit: Intersection, blow: Blow): 'block' | 'deflect' | 'damage' {
    const zone = hit.zone as MountZone;
    if (this.mountDead || !this.model.mount || this.missingMount(zone)) return 'deflect';
    const mh = this.mountHealth[zone];
    if (!mh) return 'deflect';
    const armor = this.mountProtection(zone);
    const normal = hit.normal.clone();
    const material = armor * (1 - blow.penetration);
    const isHead = zone === 'mountHead';
    const heroScale = this.controlled && !blow.manual ? .58 : 1;
    const actual = blow.damage * (1 - material) * heroScale;
    const partScale = isHead ? 1.55 : zone === 'mountBody' ? 1 : .82;
    const loss = partScale * actual;
    const force = clamp(blow.force * 83 / Math.max(95, this.spec.mass), .35, 12);
    const blunt = blow.kind === 'blunt';
    const sharp = blow.kind === 'edge';
    mh.wear = clamp(mh.wear + blow.damage * .0055 * heroScale);
    mh.hp = Math.max(0, mh.hp - actual * (isHead ? 1.45 : sharp ? 1.35 : blow.projectile ? 1.3 : 1.05));
    const prevMountHp = this.mountHP;
    this.mountHP = Math.max(0, this.mountHP - loss);
    if (this.isBeast) this.hp = this.mountHP;
    const dealt = Math.max(1, Math.round(loss));
    this.lastHit = {
      zone,
      lost: Math.ceil(prevMountHp) - Math.ceil(this.mountHP),
      absorbed: Math.max(0, blow.damage - actual),
      age: 0,
    };
    this.world.impact(force * (isHead ? .018 : .012));
    if (armor > .26) this.world.effect('spark', hit.point, normal, .75);
    const mountHasBlood = !blow.sever && actual > 4 && this.world.goreMul > 0;
    const mountBloodInt = clamp(actual / 24, .58, 2.3) * (isHead ? 1.55 : 1.15);
    playImpactSounds(this.world, blow, armor > .26, false, isHead, mountHasBlood, mountBloodInt);
    if (Math.random() < .42 || isHead) this.world.sound(this.spec.mount === 'horse' ? 'hoof' : 'roar');
    if (blow.fromPlayer || this.controlled || isHead) {
      const tag = isHead ? `${dealt} BEAST HEAD!` : `${dealt} ${MOUNT_ZONE_NAMES[zone].toUpperCase()}`;
      this.world.damagePopup?.(hit.point.clone().add(vec(0, .32, 0)), tag, isHead ? 'headshot' : blow.crit ? 'crit' : 'normal');
    }
    const jointObj = this.mountJoint(zone);
    if (jointObj) this.mark(jointObj, hit.point, normal, armor > .34 && blunt, this.mountBloodKind);
    if (!blow.sever && actual > 4) {
      const intensity = clamp(actual / 24, .58, 2.3) * (isHead ? 1.55 : 1.15);
      const sprayDir = normal.clone().addScaledVector(blow.dir, .55).normalize();
      this.bleed(hit.point, sprayDir, intensity, this.mountBloodKind);
      if (isHead || blow.projectile || actual > 22) {
        this.bleed(hit.point.clone().addScaledVector(blow.dir, .32), blow.dir.clone(), intensity * 1.15, this.mountBloodKind);
      }
    }
    this.knock.addScaledVector(blow.dir, force * .32).setY(0);

    const severableMountPart = zone !== 'mountBody';
    const canSeverPart = sharp || !!blow.projectile || (blunt && (actual > 26 || force > 5.5)) || blow.kind === 'pierce';
    const wantSever = (severableMountPart && (blow.sever || (canSeverPart && this.world.goreMul > 0 && mh.hp === 0 && actual > 12)))
      || (zone === 'mountBody' && !!blow.sever);
    if (wantSever) {
      let severZone: MountZone = zone;
      if (zone === 'mountBody') {
        // Clicking an animal's torso with Sever cleanly removes its nearest intact head/leg/tail!
        const candidates: MountZone[] = ['mountHead', 'mountLegFR', 'mountLegFL', 'mountLegBR', 'mountLegBL', 'mountTail'];
        let bestZ: MountZone | null = null;
        let bestD2 = Infinity;
        for (const cz of candidates) {
          if (this.missingMount(cz)) continue;
          const d2 = this.center(cz).distanceToSquared(hit.point);
          if (d2 < bestD2) { bestD2 = d2; bestZ = cz; }
        }
        if (bestZ) severZone = bestZ;
      }
      this.severMountPart(severZone, blow.dir, force);
    }
    if (this.mountHP <= 0 && !this.mountDead) {
      this.killMount(blow.dir, force);
    }
    return 'damage';
  }

  severMountPart(zone: MountZone, dir: THREE.Vector3, force: number) {
    if (zone === 'mountBody' || this.mountDead || this.missingMount(zone)) return;
    const partObj = this.mountJoint(zone);
    if (!partObj || !partObj.parent || partObj.parent === this.world.scene) return;
    const mh = this.mountHealth[zone];
    if (mh) {
      mh.severed = true;
      mh.hp = 0;
    }
    const box = this.boxes.entries.find(b => b.zone === zone);
    if (box) box.active = false;
    if (zone === 'mountHead') {
      const trunkBox = this.boxes.entries.find(b => b.zone === 'mountTrunk');
      if (trunkBox) trunkBox.active = false;
      if (this.mountHealth.mountTrunk) {
        this.mountHealth.mountTrunk.severed = true;
        this.mountHealth.mountTrunk.hp = 0;
      }
    }

    const radius = zone === 'mountHead' ? .24 : zone.startsWith('mountWing') ? .16 : zone === 'mountTrunk' ? .14 : .15;
    const bk = this.mountBloodKind;
    const capCol = bk === 'demon' ? 0xb81a0b : 0x6b040a;
    const cap = (piece: THREE.Object3D, end: number) => {
      const red = this.world.goreMul > 0;
      part(piece, 'cap', `mcap:${red}:${bk}:${radius}:${end}`, f => {
        f.rod(red ? capCol : ink, [0, -.035, 0], [0, .035, 0], radius, radius, 8);
        if (red) f.rod(ivory, [0, 0, 0], [0, .085 * end, 0], radius * .34, radius * .26, 6);
      });
    };
    const stump = new THREE.Group();
    stump.position.copy(partObj.position);
    stump.quaternion.copy(partObj.quaternion);
    partObj.parent.add(stump);
    cap(stump, -1);
    cap(partObj, 1);

    const point = partObj.getWorldPosition(vec());
    this.world.drop(partObj, dir.clone().setY(.35).normalize(), true, clamp(force * .72, 1.8, 4.6));
    this.bleed(point, vec(0, 1, 0).addScaledVector(dir, .35), 2.5, bk);
    this.world.sound('sever', .95);
    this.world.sound(this.spec.mount === 'horse' ? 'hoof' : 'roar', .78);
    this.leaks.push({ anchor: stump, left: 4.2, timer: 0, tone: bk });
    this.mountBleed += zone === 'mountHead' ? 0 : zone.startsWith('mountLeg') ? 14 : 8.5;
    this.world.event(this.team, `${this.mountLabel}: ${MOUNT_ZONE_NAMES[zone].toLowerCase()} severed!`);

    const legsLost = (['mountLegFL', 'mountLegFR', 'mountLegBL', 'mountLegBR'] as MountZone[])
      .filter(z => this.mountHealth[z]?.severed).length;
    if (zone === 'mountHead' || legsLost >= 2 || (this.spec.mount === 'horse' && legsLost >= 1 && this.mountHP < this.mountMaxHP * .55)) {
      this.killMount(dir, force);
    }
  }

  killMount(dir = this.forward().negate(), _force = 3.6) {
    if (this.mountDead) return;
    this.mountDead = true;
    this.mountHP = 0;
    this.rampaging = false;
    for (const box of this.boxes.entries) {
      if (box.part === 'mount') box.active = false;
    }
    const fallSide = this.id % 2 ? 1 : -1;
    const isElephant = this.spec.mount === 'elephant';
    const isDragon = this.spec.mount === 'dragon';
    const restY = isElephant ? .80 : isDragon ? .68 : this.spec.mount === 'bear' ? .56 : this.spec.mount === 'sabertooth' ? .44 : this.spec.mount === 'lion' ? .42 : this.spec.mount === 'wolf' ? .34 : .36;
    const fallDur = isElephant ? .92 : isDragon ? 1.05 : this.spec.mount === 'bear' ? .76 : .62;
    const slideDist = isElephant ? .35 : isDragon ? .28 : .22;
    const mnt = this.model.mount;
    if (mnt) {
      // Gently fold/buckle legs slightly as the beast begins collapsing
      for (const leg of mnt.legs) leg.rotation.x += random(-.18, .18);
      if (mnt.trunk) mnt.trunk.rotation.x = -.42;
      if (this.world.toppleMount) {
        this.world.toppleMount(mnt.group, fallSide, restY, fallDur, slideDist);
      } else {
        mnt.group.rotation.z = fallSide * Math.PI * .49;
        mnt.group.position.y = restY;
      }
      this.model.mount = null;
    }
    const groundPt = this.root.position.clone().setY(.04);
    this.world.effect('dust', groundPt, Y, isElephant ? 2.1 : 1.5);
    this.world.sound(this.spec.mount === 'horse' ? 'hoof' : 'roar');
    this.world.spill(groundPt, random(1.15, 1.75) * Math.max(1, this.spec.scale), this.mountBloodKind);
    this.bleed(this.root.position.clone().setY(.75), Y, 2.2, this.mountBloodKind);

    if (this.isBeast || this.riderDead) {
      this.dead = true;
      this.hp = 0;
      this.attack = null;
      this.world.event(this.team, `${this.mountLabel} slain!`);
      return;
    }

    // Rider survived! Step cleanly to the opposite side of the falling beast so they NEVER clip inside!
    const riderOffset = vec(fallSide * (isElephant ? .95 : .68), 0, isElephant ? .18 : 0).applyAxisAngle(Y, this.root.rotation.y);
    this.root.position.add(riderOffset);
    this.model.riderBase.position.set(0, 0, 0);
    this.knock.addScaledVector(riderOffset.clone().normalize(), isElephant ? 2.6 : 1.9).setY(0);
    this.attack = null;
    this.knockTime = .42;
    this.knockSign = fallSide;
    if (this.spec.sidearm && (this.spec.gear === 'tusk' || this.spec.gear === 'lance' || this.spec.gear === 'contus')) {
      this.backupDrawn = true;
      this.world.sound('bladeDraw', .78);
    }
    void dir;
    this.world.event(this.team, `${this.mountLabel} fell — ${this.name} fights on foot!`);
  }

  killRider(dir = this.forward().negate(), _zone: Zone = 'torso', force = 3.5) {
    if (this.riderDead || this.dead) return;
    this.riderDead = true;
    this.hp = 0;
    this.attack = null;
    this.dropWeapons(dir);
    for (const box of this.boxes.entries) {
      if (box.part === 'rider') box.active = false;
    }
    this.model.pupils.position.y = .011;
    const riderPt = this.model.riderBase.getWorldPosition(vec());
    const ejectDir = dir.clone().setY(.55).normalize();
    this.world.drop(this.model.riderBase, ejectDir, this.bloodKind !== 'none', clamp(force * .72, 2.4, 4.8));
    if (this.bloodKind !== 'none') {
      this.bleed(riderPt, ejectDir, 1.85, this.bloodKind);
      this.world.spill(this.root.position.clone().addScaledVector(dir, .9).setY(.02), random(.62, 1.02), this.bloodKind);
    }
    if (!this.mountDead && this.model.mount) {
      // Uncontrolled mount goes BERSERK and rampages EVERYONE!
      this.rampaging = true;
      this.rampageRoar = .4;
      this.world.sound('roar');
      this.world.ring?.(this.root.position.clone().setY(.22), 0xff3b30, 4.4, .55);
      this.world.damagePopup?.(this.root.position.clone().setY(2.2), 'RAMPAGE!', 'headshot');
      this.world.event(this.team, `${this.mountLabel} RAMPAGING! (Rider killed!)`);
      this.world.onRampage?.(this);
    } else {
      this.dead = true;
      this.world.event(this.team, `${this.name} fell`);
    }
  }

  sever(id: Zone, dir: THREE.Vector3, force: number) {
    if (this.missing(id) || id === 'torso') return;
    const top = id === 'waist';
    const head = id === 'head';
    const k: Side = id.endsWith('L') ? 'L' : 'R';
    const m = this.model;
    const limb = head ? m.neck : top ? m.spine : this.joint(id);
    const parent = limb.parent;
    if (!parent || parent === this.world.scene) return;
    const hand = id.startsWith('arm') || id.startsWith('fore');
    if (top) this.dropWeapons(dir);
    else if (hand) {
      if (k === 'L') {
        this.release(this.offhand, dir);
        this.offhand = null;
        this.shieldHP = 0;
      }
      if (k === 'R') {
        this.release(m.backup, dir);
        this.release(m.pilum, dir);
        this.hasPilum = false;
      }
      if (k === 'R' || this.spec.sidearm) {
        this.release(this.mainHand, dir);
        this.mainHand = null;
      }
      if (this.spec.sidearm && !this.mainHand && k === 'L' && this.hasHand('R')) this.backupDrawn = true;
      if (k === 'R') this.backupDrawn = false;
    }
    const markLost = (zone: Zone) => {
      this.health[zone].severed = true;
      this.health[zone].hp = 0;
      const box = this.boxes.entries.find(b => b.zone === zone);
      if (box) box.active = false;
    };
    markLost(id);
    if (top) zonesAboveBelt.forEach(markLost);
    if (id.startsWith('arm')) markLost(`fore${k}`);
    if (id.startsWith('leg')) markLost(`shin${k}`);
    this.attack = null;
    const radius = top ? .178 : head ? .083 : hand ? .073 : .089;
    const cap = (piece: THREE.Object3D, end: number) => {
      const red = this.world.goreMul > 0 && this.bloodKind !== 'none';
      const bk = this.bloodKind;
      const capCol = bk === 'green' ? 0x168a28 : bk === 'zombie' ? 0x3c591e : bk === 'demon' ? 0xb81a0b : 0x6b040a;
      const capObj = part(piece, 'cap', `cap:${red}:${bk}:${radius}:${end}`, f => {
        f.rod(red ? capCol : ink, [0, -.025, 0], [0, .025, 0], radius, radius, 8);
        if (red) f.rod(ivory, [0, 0, 0], [0, .053 * end, 0], radius * .316, radius * .251, 6);
      });
      if (top) capObj.scale.z = .74;
    };
    const stump = new THREE.Group();
    stump.position.copy(limb.position);
    stump.quaternion.copy(limb.quaternion);
    parent.add(stump);
    cap(stump, top || head ? 1 : -1);
    cap(limb, top || head ? -1 : 1);
    const point = limb.getWorldPosition(vec());
    const impulse = dir.clone();
    if (hand) impulse.x += .484 * sign(k);
    this.world.drop(limb, impulse.normalize(), this.bloodKind !== 'none', clamp(force * .716, 1.61, 5));
    this.bleed(point, vec(0, 1, 0).addScaledVector(dir, .35), 2.15);
    this.world.sound('sever');
    if (this.bloodKind !== 'none' && this.world.goreMul > 0) {
      this.world.sound('bloodSquirt', 0.48);
      this.leaks.push({ anchor: stump, left: 3.6, timer: 0, tone: this.bloodKind });
      this.bleeding += top || head ? 0 : hand ? 4.2 : 7.4;
    } else {
      this.world.sound('boneCrack');
    }
    if (top || head) {
      if (!this.dead && !this.riderDead) {
        if (this.hasRiderMount && !this.mountDead) this.killRider(dir, id, force);
        else this.die(dir, id, force);
      }
      return;
    }
    this.world.event(this.team, `${this.name}: ${ZONE_NAMES[id].toLowerCase()} severed`);
    const collapse = !this.activeMount && !this.spec.siege && (id.startsWith('leg') || (this.missing('shinL') && this.missing('shinR')));
    if (!this.dead && !this.riderDead && !this.fallen && collapse) {
      this.fallen = true;
      this.fallTime = 0;
      this.knockTime = 0;
      this.dropWeapons(dir);
    }
  }

  revive() {
    if (!this.dead || this.isBeast) return;
    this.dead = false;
    this.riderDead = false;
    this.fallen = false;
    this.hp = Math.round(this.spec.hp * 0.65);
    this.stamina = 100;
    this.burnTimer = 0;
    this.recover = 0.25;
    this.knock.set(0, 0, 0);
    for (const z of ZONES) {
      this.health[z].hp = Math.max(this.health[z].hp, Math.round(this.health[z].max * 0.6));
    }
    this.model.body.rotation.x = 0;
    this.model.body.position.set(0, 0, 0);
    this.anim = 'cheer';
    this.world.ring?.(this.root.position.clone().setY(0.15), 0xffdf40, 1.9, 0.7);
    this.world.effect('hex', this.center('torso'), Y, 0.75);
    this.world.damagePopup?.(this.center('head').add(vec(0, 0.45, 0)), 'REVIVED!', 'crit');
    this.world.sound('magic', 0.85);
  }

  die(dir = this.forward().negate(), zone: Zone = 'torso', force = 3.35) {
    if (this.dead) return;
    if (this.isBeast) {
      this.killMount(dir, force);
      return;
    }
    this.hp = 0;
    this.riderDead = true;
    this.dead = true;
    this.rampaging = false;
    this.attack = null;
    this.dropWeapons(dir);
    if (this.model.mount) {
      // Smoothly topple mount onto its side and place rider cleanly beside it!
      this.mountDead = true;
      this.mountHP = 0;
      const fallSide = this.id % 2 ? 1 : -1;
      const isElephant = this.spec.mount === 'elephant';
      const restY = isElephant ? .80 : .36;
      const fallDur = isElephant ? .92 : .62;
      const mnt = this.model.mount;
      for (const leg of mnt.legs) leg.rotation.x += random(-.18, .18);
      if (mnt.trunk) mnt.trunk.rotation.x = -.42;
      if (this.world.toppleMount) {
        this.world.toppleMount(mnt.group, fallSide, restY, fallDur, isElephant ? .35 : .22);
      } else {
        mnt.group.rotation.z = fallSide * Math.PI * .49;
        mnt.group.position.y = restY;
      }
      this.model.mount = null;
      const riderOffset = vec(fallSide * (isElephant ? .95 : .68), 0, isElephant ? .18 : 0).applyAxisAngle(Y, this.root.rotation.y);
      this.root.position.add(riderOffset);
      this.model.riderBase.position.set(0, 0, 0);
    }
    if (this.model.siege) {
      this.model.siege.group.rotation.z = .24 * (this.id % 2 ? 1 : -1);
      this.model.siege.group.rotation.x = -.14;
      this.model.riderBase.position.set(0, 0, 0);
      this.world.effect('splinter', this.root.position.clone().add(vec(0, .9, 0)), Y, 1.4);
    }
    this.ragdoll = new Ragdoll(this.model, this.velocity, dir, zone, clamp(force, 2.53, 9.5));
    this.world.sound('bodyFall');
    this.world.event(this.team, `${this.name} fell`);
    this.poolDelay = .74;
    this.model.pupils.position.y = .011;
  }
}