import * as THREE from 'three';
import {
  branch, bronze, brown, type Forge, fur, gold, ink, iron, ivory, leather, mail,
  type Palette, palettes, part, silver, steel, tan, type V2, type V3,
} from './forge';
import { helmet, plume, skinTone } from './helmets';
import { makeShield, makeWeapon, missile } from './armory';
import { isBeastMount, UNIT_SPECS, type Team, type UnitType, WEAPONS, type Weapon } from './units';

export type Side = 'L' | 'R';
export const SIDES: Side[] = ['R', 'L'];
export const sign = (side: Side) => side === 'L' ? 1 : -1;
const PI = Math.PI;
const ribs = [-1, 1];
const plated = ['knight', 'chieftain', 'halberdier', 'dwarf', 'cavalry', 'hussar', 'templar', 'paladin', 'valkyrie', 'king', 'cyborg', 'terracotta'];
const northern = ['axeman', 'berserker', 'chieftain', 'viking', 'giant'];
const aqua = 0x03b0a5;

export interface MountRig {
  kind: 'horse' | 'elephant' | 'dragon' | 'bear' | 'lion' | 'sabertooth' | 'wolf';
  group: THREE.Group;
  legs: THREE.Group[]; // [FL, FR, BL, BR]
  head: THREE.Group;
  trunk?: THREE.Group;
  ears?: THREE.Group[];
  wings?: [THREE.Group, THREE.Group];
  tail?: THREE.Group;
  jaw?: THREE.Group;
  riderY: number;
  riderZ: number;
}

export interface SiegeRig {
  kind: 'catapult' | 'ballista' | 'cannon' | 'trebuchet' | 'hwacha' | 'organGun' | 'bombard' | 'batteringRam' | 'greekFire' | 'siegeTower' | 'nestOfBees' | 'mortar';
  group: THREE.Group;
  wheels: THREE.Group[];
  arm?: THREE.Group;
  barrel?: THREE.Group;
}

const MOUNT_LEG_ZONES = ['mountLegFR', 'mountLegFL', 'mountLegBR', 'mountLegBL'] as const;

function buildHorse(parent: THREE.Object3D, team: Team, armored: boolean): MountRig {
  const p = palettes[team];
  const group = branch(parent);
  const coat = armored ? (team === 'blue' ? 0x6b4735 : 0x3b2c2c) : 0x8a5837;
  const mane = 0x261a18;
  // Barrel torso & saddle
  part(group, 'mountBody', `horse:body:${team}:${armored}`, f => {
    f.oval(coat, [0, 1.08, -.05], [.34, .34, .78], undefined, 10);
    f.oval(coat, [0, 1.12, .52], [.28, .28, .32], undefined, 8);
    f.oval(coat, [0, 1.12, -.58], [.29, .29, .32], undefined, 8);
    // Saddle & cloth caparison
    f.box(leather, [0, 1.38, -.06], [.44, .1, .52]);
    f.box(brown, [0, 1.44, -.26], [.4, .14, .1]);
    f.box(brown, [0, 1.44, .16], [.4, .12, .08]);
    if (armored) {
      f.box(p.cloth, [0, 1.0, -.05], [.72, .48, 1.48]);
      f.box(gold, [0, .77, -.05], [.73, .05, 1.5]);
      f.oval(steel, [0, 1.14, .68], [.29, .26, .24], undefined, 8);
    } else {
      f.box(p.cloth, [0, 1.14, -.06], [.7, .28, .68]);
    }
    // Flowing tail
    f.rod(mane, [0, 1.14, -.82], [0, .55, -1.04], .075, .035, 6);
  });
  // Neck & sculpted head
  const head = branch(group, 0, 1.24, .62);
  part(head, 'mountHead', `horse:head:${team}:${armored}`, f => {
    f.rod(coat, [0, -.04, -.04], [0, .44, .3], .19, .13, 8);
    f.rod(mane, [0, .05, -.14], [0, .48, .18], .07, .05, 5);
    f.rod(coat, [0, .42, .28], [0, .32, .64], .14, .085, 8);
    for (const s of ribs) {
      f.rod(coat, [s * .07, .52, .25], [s * .09, .66, .24], .035, .006, 4);
      f.oval(ink, [s * .11, .44, .38], [.024, .026, .02]);
    }
    if (armored) {
      f.box(steel, [0, .43, .45], [.16, .1, .34], [.28, 0, 0]);
      f.box(gold, [0, .49, .45], [.03, .04, .34], [.28, 0, 0]);
    }
  });
  // 4 articulated legs
  const legPos: [number, number, number][] = [[-.22, .94, .48], [.22, .94, .48], [-.22, .94, -.54], [.22, .94, -.54]];
  const legs = legPos.map(([lx, ly, lz], idx) => {
    const leg = branch(group, lx, ly, lz);
    part(leg, MOUNT_LEG_ZONES[idx], `horse:leg:${armored}`, f => {
      f.rod(coat, [0, 0, 0], [0, -.46, 0], .092, .064, 7);
      f.rod(coat, [0, -.46, 0], [0, -.86, 0], .062, .048, 7);
      f.rod(ink, [0, -.85, 0], [0, -.94, .02], .055, .062, 7);
    });
    return leg;
  });
  return { kind: 'horse', group, legs, head, riderY: .86, riderZ: -.05 };
}

function buildElephant(parent: THREE.Object3D, team: Team): MountRig {
  const p = palettes[team];
  const group = branch(parent);
  const hide = 0x6b717a;
  const darkHide = 0x4d535c;
  part(group, 'mountBody', `elephant:body:${team}`, f => {
    f.oval(hide, [0, 1.75, -.1], [.82, .76, 1.24], undefined, 12);
    f.oval(darkHide, [0, 1.82, .68], [.68, .66, .66], undefined, 10);
    // Royal cloth war blanket
    f.box(p.cloth, [0, 1.78, -.15], [1.68, .92, 1.38]);
    f.box(gold, [0, 1.33, -.15], [1.7, .08, 1.4]);
    // Wooden War Howdah turret on top
    f.box(0x7c462b, [0, 2.55, -.15], [1.12, .22, 1.18]);
    for (const s of ribs) {
      f.box(0x633620, [s * .52, 2.94, -.15], [.09, .62, 1.12]);
      f.box(gold, [s * .54, 3.24, -.15], [.11, .07, 1.16]);
    }
    f.box(0x633620, [0, 2.94, -.7], [1.12, .62, .09]);
    f.box(0x633620, [0, 2.86, .4], [1.12, .45, .09]);
    f.box(p.bright, [0, 2.92, .46], [.7, .32, .04]);
    // Tail
    f.rod(darkHide, [0, 1.65, -1.28], [0, .95, -1.42], .055, .025, 5);
  });
  const head = branch(group, 0, 1.98, 1.02);
  part(head, 'mountHead', `elephant:head:${team}`, f => {
    f.oval(hide, [0, .05, .08], [.54, .56, .52], undefined, 10);
    // Armored brow plate
    f.plate(gold, [[-.32, .45], [.32, .45], [.24, -.18], [0, -.34], [-.24, -.18]], [0, .18, .55], .06);
    f.gem(p.bright, [0, .2, .6], [.09, .12, .04]);
    // Colossal curving ivory tusks with steel war tips
    for (const s of ribs) {
      f.rod(ivory, [s * .28, -.18, .32], [s * .44, -.12, 1.05], .095, .062, 8);
      f.rod(ivory, [s * .44, -.12, 1.05], [s * .4, .22, 1.65], .062, .024, 8);
      f.rod(steel, [s * .4, .22, 1.65], [s * .38, .36, 1.88], .026, .003, 6);
      f.oval(ink, [s * .38, .12, .38], [.045, .045, .03]);
    }
  });
  const trunk = branch(head, 0, -.08, .54);
  part(trunk, 'mountTrunk', 'elephant:trunk', f => {
    f.rod(hide, [0, 0, 0], [0, -.58, .14], .17, .12, 8);
    f.rod(darkHide, [0, -.58, .14], [0, -1.12, .24], .12, .072, 8);
  });
  const ears = ribs.map(s => {
    const ear = branch(head, s * .48, .1, -.04);
    part(ear, 'mountHead', `elephant:ear:${s}`, f => {
      f.plate(darkHide, [[0, .35], [s * .56, .42], [s * .68, -.15], [s * .32, -.52], [0, -.32]], [0, 0, 0], .06);
    });
    return ear;
  });
  const legPos: [number, number, number][] = [[-.52, 1.25, .62], [.52, 1.25, .62], [-.52, 1.25, -.76], [.52, 1.25, -.76]];
  const legs = legPos.map(([lx, ly, lz], idx) => {
    const leg = branch(group, lx, ly, lz);
    part(leg, MOUNT_LEG_ZONES[idx], 'elephant:leg', f => {
      f.rod(hide, [0, 0, 0], [0, -1.25, 0], .24, .2, 8);
      f.rod(ivory, [0, -1.16, .16], [0, -1.24, .2], .055, .055, 5);
    });
    return leg;
  });
  return { kind: 'elephant', group, legs, head, trunk, ears, riderY: 2.38, riderZ: -.12 };
}

function buildDragon(parent: THREE.Object3D, team: Team): MountRig {
  const group = branch(parent);
  const scaleMain = team === 'blue' ? 0x1a5ca8 : 0xa31922;
  const scaleDark = team === 'blue' ? 0x0f376b : 0x610c13;
  const belly = team === 'blue' ? 0x62b4ff : 0xe38a2e;
  const wingMembrane = team === 'blue' ? 0x2b7ae0 : 0xd43528;
  // Muscular scaled dragon body with dorsal spines
  part(group, 'mountBody', `dragon:body:${team}`, f => {
    f.oval(scaleMain, [0, 1.55, -.05], [.62, .56, 1.15], undefined, 12);
    f.oval(belly, [0, 1.24, -.02], [.46, .28, .92], undefined, 10);
    f.oval(scaleDark, [0, 1.62, .72], [.48, .48, .54], undefined, 10);
    // Dorsal ridge spikes along back
    for (let i = 0; i < 6; i++) {
      f.rod(gold, [0, 2.02 - i * .03, .72 - i * .32], [0, 2.36 - i * .04, .62 - i * .32], .075, .006, 5);
    }
  });
  // Long armored neck + horned dragon head + animated fire-breathing jaw
  const head = branch(group, 0, 1.88, .95);
  part(head, 'mountHead', `dragon:head:${team}`, f => {
    // Curved serpentine neck
    f.rod(scaleMain, [0, -.05, -.1], [0, .58, .52], .34, .24, 9);
    f.rod(belly, [0, -.12, .08], [0, .48, .66], .2, .14, 7);
    for (let i = 0; i < 3; i++) {
      f.rod(gold, [0, .2 + i * .22, .05 + i * .18], [0, .42 + i * .22, -.12 + i * .18], .055, .005, 5);
    }
    // Fierce dragon skull & snout
    f.oval(scaleMain, [0, .68, .68], [.34, .28, .42], undefined, 10);
    f.box(scaleDark, [0, .68, 1.05], [.36, .2, .48]);
    // Glowing amber dragon eyes + swept back horns
    for (const s of ribs) {
      f.gem(0xffdf2b, [s * .22, .76, .88], [.07, .055, .04]);
      f.rod(ivory, [s * .18, .82, .55], [s * .42, 1.14, .12], .072, .016, 6);
      f.rod(gold, [s * .22, .72, .52], [s * .38, .88, .22], .045, .008, 5);
      f.rod(ivory, [s * .13, .58, 1.18], [s * .13, .46, 1.2], .025, .003, 4);
    }
  });
  const jaw = branch(head, 0, .55, .82);
  part(jaw, 'mountHead', `dragon:jaw:${team}`, f => {
    f.box(scaleDark, [0, -.04, .22], [.3, .11, .44]);
    f.gem(0xff5a12, [0, .02, .22], [.14, .06, .22]);
    for (const s of ribs) f.rod(ivory, [s * .11, .02, .34], [s * .11, .11, .36], .02, .003, 4);
  });
  // Colossal beating bat-like Dragon Wings
  const wings = ribs.map(s => {
    const wg = branch(group, s * .46, 1.88, .25);
    part(wg, s > 0 ? 'mountWingL' : 'mountWingR', `dragon:wing:${team}:${s}`, f => {
      // Heavy wing bone spar
      f.rod(scaleDark, [0, 0, 0], [s * 1.15, .85, -.15], .09, .055, 7);
      f.rod(scaleDark, [s * 1.15, .85, -.15], [s * 2.35, .52, -.45], .055, .022, 6);
      // Finger ribs & glowing membrane plates
      f.rod(scaleMain, [s * 1.15, .85, -.15], [s * 1.8, -.15, -.75], .038, .012, 5);
      f.rod(scaleMain, [s * 1.15, .85, -.15], [s * 1.05, -.28, -.78], .038, .012, 5);
      f.plate(wingMembrane, [
        [0, 0], [s * 1.15, .85], [s * 2.35, .52], [s * 1.8, -.15], [s * 1.05, -.28], [s * .25, -.3],
      ], [0, 0, -.32], .035, [.15, -s * .14, 0]);
    });
    return wg;
  }) as [THREE.Group, THREE.Group];
  // Sweeping armored dragon tail
  const tail = branch(group, 0, 1.48, -1.08);
  part(tail, 'mountTail', `dragon:tail:${team}`, f => {
    f.rod(scaleMain, [0, 0, 0], [0, -.12, -1.05], .26, .14, 8);
    f.rod(scaleDark, [0, -.12, -1.05], [0, -.04, -2.05], .14, .05, 7);
    f.plate(gold, [[0, 0], [-.24, .18], [0, .55], [.24, .18]], [0, -.02, -2.15], .04, [PI / 2, 0, 0]);
  });
  // 4 powerful clawed dragon legs
  const legPos: [number, number, number][] = [[-.48, 1.18, .55], [.48, 1.18, .55], [-.52, 1.18, -.68], [.52, 1.18, -.68]];
  const legs = legPos.map(([lx, ly, lz], idx) => {
    const leg = branch(group, lx, ly, lz);
    part(leg, MOUNT_LEG_ZONES[idx], `dragon:leg:${team}`, f => {
      f.rod(scaleMain, [0, 0, 0], [0, -.58, .08], .19, .14, 7);
      f.rod(scaleDark, [0, -.58, .08], [0, -1.12, 0], .14, .11, 7);
      for (const c of [-.08, 0, .08]) f.rod(ivory, [c, -1.1, .08], [c * 1.2, -1.16, .28], .032, .005, 4);
    });
    return leg;
  });
  return { kind: 'dragon', group, legs, head, wings, tail, jaw, riderY: .85, riderZ: .1 };
}

function buildBeast(parent: THREE.Object3D, kind: 'bear' | 'lion' | 'sabertooth' | 'wolf', team: Team): MountRig {
  const group = branch(parent);
  const teamCol = palettes[team].cloth;
  const isBear = kind === 'bear';
  const isLion = kind === 'lion';
  const isSaber = kind === 'sabertooth';
  const coat = isBear ? 0x5c3a22 : isLion ? 0xd9a44c : isSaber ? 0xd99640 : 0x7a828c;
  const dark = isBear ? 0x3b2314 : isLion ? 0x6b3b18 : isSaber ? 0x4f3216 : 0x4a5059;
  const belly = isBear ? 0x754e32 : isLion ? 0xead094 : isSaber ? 0xf2dfc0 : 0xb8bec7;
  const bodyY = isBear ? 1.02 : isLion ? .88 : isSaber ? .86 : .76;
  const legLen = isBear ? .96 : isLion ? .84 : isSaber ? .82 : .74;
  const bodyR = isBear ? .52 : isLion ? .36 : isSaber ? .37 : .28;
  const bodyL = isBear ? .94 : isLion ? .86 : isSaber ? .82 : .72;

  // Quadruped muscular body
  part(group, 'mountBody', `${kind}:body:${team}`, f => {
    f.oval(coat, [0, bodyY, -.05], [bodyR, bodyR * (isBear ? .96 : .88), bodyL], undefined, 12);
    f.oval(belly, [0, bodyY - bodyR * .32, -.02], [bodyR * .72, bodyR * .42, bodyL * .78], undefined, 10);
    // Broad hunched shoulders (grizzly hump / feline chest / wolf hackles)
    f.oval(isBear ? dark : coat, [0, bodyY + (isBear ? .18 : .08), bodyL * .52], [bodyR * (isBear ? 1.06 : .94), bodyR * (isBear ? 1.08 : .9), bodyR * .92], undefined, 10);
    if (isSaber) {
      // Iconic prehistoric sabertooth stripes along flanks
      for (let i = -2; i <= 2; i++) {
        for (const s of ribs) f.box(dark, [s * (bodyR * .9), bodyY + .06, i * .22], [.06, bodyR * .85, .075]);
      }
    }
    // Small subtle team warpaint band/collar so player easily distinguishes Blue vs Red beasts!
    f.hoop(teamCol, [0, bodyY + .04, bodyL * .58], bodyR * .82, .052, undefined, [0, 0, 0], 12);
  });

  // Head + ears + snout + fangs + shaggy lion mane!
  const head = branch(group, 0, bodyY + (isBear ? .22 : .18), bodyL * .88);
  part(head, 'mountHead', `${kind}:head:${team}`, f => {
    // Muscular neck
    f.rod(coat, [0, -.06, -.12], [0, .14, .28], bodyR * .62, bodyR * .5, 9);
    if (isLion) {
      // HUGE shaggy dark-amber African lion mane!
      f.oval(dark, [0, .12, .12], [.54, .54, .42], undefined, 12);
      f.oval(0x8c4e1a, [0, .06, .18], [.44, .44, .34], undefined, 10);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        f.oval(dark, [Math.cos(a) * .42, .12 + Math.sin(a) * .42, .08], [.16, .16, .18], undefined, 7);
      }
    }
    // Head cranium
    const hr = isBear ? .36 : isLion ? .28 : isSaber ? .29 : .24;
    f.oval(coat, [0, .16, .34], [hr, hr * .92, hr * 1.02], undefined, 10);
    // Snout
    const snL = isBear ? .38 : isLion ? .24 : isSaber ? .24 : .36;
    f.box(isBear ? belly : coat, [0, .09, .34 + snL * .85], [hr * .92, hr * .62, snL]);
    f.gem(ink, [0, .14, .34 + snL * 1.28], [hr * .32, hr * .24, hr * .2]);
    // Ears (rounded for bear/cats, tall pointed for wolf!)
    for (const s of ribs) {
      if (kind === 'wolf') {
        f.rod(coat, [s * .14, .3, .28], [s * .22, .56, .26], .085, .016, 5);
        f.rod(dark, [s * .14, .32, .32], [s * .21, .51, .3], .048, .01, 5);
      } else {
        f.oval(dark, [s * hr * .74, .16 + hr * .82, .26], [isBear ? .12 : .095, isBear ? .12 : .095, .06], undefined, 7);
      }
      // Fierce glowing predator eyes
      f.gem(isSaber || isLion ? 0xffc928 : kind === 'wolf' ? 0xffe875 : 0x1a120d, [s * hr * .56, .24, .34 + hr * .84], [.048, .042, .032]);
    }
    // MASSIVE curved ivory sabertooth fangs!
    if (isSaber) {
      for (const s of ribs) {
        f.rod(ivory, [s * .12, .04, .58], [s * .13, -.26, .66], .044, .008, 6);
      }
    }
  });

  // Animated snapping jaw
  const jaw = branch(head, 0, .03, .42);
  part(jaw, 'mountHead', `${kind}:jaw:${team}`, f => {
    const jw = isBear ? .26 : isLion ? .2 : isSaber ? .2 : .16;
    f.box(dark, [0, -.04, .16], [jw, .09, .3]);
    for (const s of ribs) f.rod(ivory, [s * (jw * .36), .01, .24], [s * (jw * .36), .09, .26], .02, .004, 4);
  });

  // Tail (stubby bear, tufted lion, bobbed sabertooth, thick bushy wolf!)
  const tail = branch(group, 0, bodyY + .06, -bodyL * .88);
  part(tail, 'mountTail', `${kind}:tail:${team}`, f => {
    if (isBear) {
      f.oval(dark, [0, -.02, -.08], [.11, .11, .14], undefined, 7);
    } else if (isLion) {
      f.rod(coat, [0, 0, 0], [0, -.12, -.72], .055, .042, 6);
      f.oval(dark, [0, -.14, -.8], [.11, .11, .16], undefined, 7);
    } else if (isSaber) {
      f.rod(coat, [0, 0, 0], [0, -.08, -.28], .075, .055, 6);
    } else {
      f.rod(coat, [0, 0, 0], [0, -.1, -.58], .1, .065, 7);
      f.oval(belly, [0, -.11, -.52], [.085, .085, .2], undefined, 7);
    }
  });

  // 4 powerful quadruped legs with claws
  const lx = bodyR * .72;
  const lzF = bodyL * .56;
  const lzB = -bodyL * .56;
  const legPos: [number, number, number][] = [[-lx, legLen, lzF], [lx, legLen, lzF], [-lx, legLen, lzB], [lx, legLen, lzB]];
  const legR = isBear ? .18 : isLion || isSaber ? .125 : .095;
  const legs = legPos.map(([px, py, pz], idx) => {
    const leg = branch(group, px, py, pz);
    part(leg, MOUNT_LEG_ZONES[idx], `${kind}:leg:${team}`, f => {
      f.rod(coat, [0, 0, 0], [0, -py * .52, .05], legR, legR * .82, 7);
      f.rod(dark, [0, -py * .52, .05], [0, -py + .04, 0], legR * .82, legR * .76, 7);
      f.oval(dark, [0, -py + .05, .07], [legR * .95, .07, legR * 1.15], undefined, 7);
      for (const c of [-.06, 0, .06]) f.rod(ivory, [c, -py + .05, .14], [c * 1.1, -py + .03, .26], .024, .004, 4);
    });
    return leg;
  });
  return { kind, group, legs, head, tail, jaw, riderY: bodyY, riderZ: 0 };
}

function buildWheel(parent: THREE.Object3D, r: number, x: number, y: number, z: number) {
  const w = branch(parent, x, y, z);
  part(w, 'torso', `wheel:${r}`, f => {
    f.hoop(0x5d3520, [0, 0, 0], r, r * .13, [1, 1, 1], [0, PI / 2, 0], 12);
    f.hoop(iron, [0, 0, 0], r * 1.06, r * .05, [1, 1, 1], [0, PI / 2, 0], 12);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 4;
      f.rod(0x744428, [0, Math.sin(a) * -r, Math.cos(a) * -r], [0, Math.sin(a) * r, Math.cos(a) * r], r * .065);
    }
    f.rod(iron, [-.09, 0, 0], [.09, 0, 0], r * .22);
  });
  return w;
}

function buildSiege(parent: THREE.Object3D, kind: SiegeRig['kind'], team: Team): SiegeRig {
  const p = palettes[team];
  const group = branch(parent);
  const timber = 0x7b4929;
  const darkWood = 0x52301b;
  if (kind === 'siegeTower') {
    // Towering 3-story Medieval Belfry Siege Tower with battlements & front drop-drawbridge!
    part(group, 'torso', `siege:tower:${team}`, f => {
      // Heavy timber base chassis
      for (const s of ribs) f.box(darkWood, [s * .95, .42, 0], [.24, .24, 2.55]);
      f.box(darkWood, [0, .42, 1.15], [2.15, .24, .24]);
      f.box(darkWood, [0, .42, -1.15], [2.15, .24, .24]);
      // 3-story plank-clad armored tower walls
      f.box(timber, [0, 1.92, 0], [1.96, 2.85, 2.05]);
      // Corner iron-bound structural posts
      for (const sx of ribs) for (const sz of ribs) {
        f.box(darkWood, [sx * 1.0, 1.98, sz * 1.04], [.18, 3.05, .18]);
      }
      // Horizontal hide-strap reinforcements & team banner
      for (const hy of [1.1, 2.05, 3.0]) f.box(iron, [0, hy, 0], [2.04, .1, 2.12]);
      f.box(p.cloth, [0, 2.55, 1.06], [1.35, .72, .05]);
      // Top battlement platform + crenels (merlons)
      f.box(darkWood, [0, 3.3, 0], [2.25, .14, 2.3]);
      for (const cx of [-.82, 0, .82]) {
        f.box(timber, [cx, 3.72, 1.08], [.52, .72, .16]);
        f.box(timber, [cx, 3.72, -1.08], [.52, .72, .16]);
      }
      // Front angled drop-drawbridge ramp!
      f.box(0x8c5a32, [0, 2.5, 1.48], [1.28, 1.35, .12], [.45, 0, 0]);
    });
    const wheels = [
      buildWheel(group, .42, -1.16, .42, .85), buildWheel(group, .42, 1.16, .42, .85),
      buildWheel(group, .42, -1.16, .42, -.85), buildWheel(group, .42, 1.16, .42, -.85),
    ];
    return { kind, group, wheels };
  }
  if (kind === 'nestOfBees') {
    // Song–Ming Chinese Hexagonal Bamboo Rocket Quiver Cart ("Yiwofeng")!
    part(group, 'torso', `siege:bees:${team}`, f => {
      for (const s of ribs) {
        f.box(timber, [s * .48, .58, -.15], [.12, .14, 1.85]);
        f.rod(timber, [s * .48, .58, -.7], [s * .48, 1.12, .2], .06, .06, 6);
      }
      f.box(darkWood, [0, .56, .2], [1.14, .14, .16]);
      f.box(p.cloth, [0, .78, .6], [.88, .28, .05]);
    });
    const barrel = branch(group, 0, 1.15, .12);
    part(barrel, 'weapon', `siege:bees:box:${team}`, f => {
      // Hexagonal lacquered bamboo rocket box packed with blazing arrow tubes!
      f.rod(0x8c2824, [0, -.05, -.42], [0, .28, .55], .48, .48, 6);
      f.rod(gold, [0, .24, .46], [0, .3, .56], .5, .5, 6);
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = i === 0 ? 0 : .26;
        f.gem(0xff5a14, [Math.cos(a) * r, .3 + Math.sin(a) * r * .85, .58], [.05, .05, .06]);
        f.gem(0xffdf40, [Math.cos(a) * r, .3 + Math.sin(a) * r * .85, .62], [.026, .026, .03]);
      }
    });
    const wheels = [
      buildWheel(group, .52, -.66, .52, .15),
      buildWheel(group, .52, .66, .52, .15),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'mortar') {
    // 16th–18th c. Stubby 45°-Angled Bronze High-Arc Siege Mortar!
    part(group, 'torso', `siege:mortar:${team}`, f => {
      f.box(darkWood, [0, .32, 0], [1.46, .34, 1.85]);
      for (const s of ribs) f.box(timber, [s * .54, .62, 0], [.22, .38, 1.55]);
      f.box(p.cloth, [0, .54, .88], [1.1, .28, .08]);
      f.box(iron, [0, .62, -.68], [1.26, .28, .22]);
    });
    const barrel = branch(group, 0, .78, .02);
    part(barrel, 'weapon', `siege:mortar:barrel:${team}`, f => {
      // Ultra-thick short 45°-tilted bronze mortar barrel!
      f.rod(bronze, [0, -.12, -.12], [0, .82, .72], .38, .36, 14);
      f.rod(gold, [0, .68, .58], [0, .84, .74], .4, .4, 14);
      f.rod(ink, [0, .78, .69], [0, .86, .76], .27, .27, 12);
    });
    const wheels = [
      buildWheel(group, .34, -.8, .34, .58), buildWheel(group, .34, .8, .34, .58),
      buildWheel(group, .34, -.8, .34, -.58), buildWheel(group, .34, .8, .34, -.58),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'trebuchet') {
    // Towering Counterweight Trebuchet ("Warwolf")!
    part(group, 'torso', `siege:trebuchet:${team}`, f => {
      for (const s of ribs) {
        f.box(timber, [s * .78, .28, 0], [.22, .22, 3.0]);
        f.rod(timber, [s * .78, .35, 1.1], [s * .6, 2.55, 0], .12, .09, 6);
        f.rod(timber, [s * .78, .35, -1.1], [s * .6, 2.55, 0], .12, .09, 6);
        f.rod(darkWood, [s * .72, 1.4, .55], [s * .72, 1.4, -.55], .09, .09, 6);
      }
      f.box(darkWood, [0, .28, 1.35], [1.75, .22, .24]);
      f.box(darkWood, [0, .28, -1.35], [1.75, .22, .24]);
      f.box(p.cloth, [0, 2.15, .36], [.92, .28, .06]);
      f.rod(iron, [-.75, 2.52, 0], [.75, 2.52, 0], .1, .1, 8);
    });
    const arm = branch(group, 0, 2.52, 0);
    part(arm, 'weapon', `siege:trebuchet:arm:${team}`, f => {
      // Long throwing beam + heavy suspended iron-bound counterweight box!
      f.rod(timber, [0, -.45, .85], [0, .65, -2.55], .11, .075, 7);
      f.rod(iron, [0, -.45, .85], [0, -.95, .85], .055, .055, 6);
      f.box(darkWood, [0, -1.25, .85], [.88, .72, .72]);
      f.box(iron, [0, -1.25, .85], [.92, .12, .76]);
      f.box(gold, [0, -1.55, .85], [.9, .08, .74]);
      // Sling rope & blazing giant boulder
      f.rod(tan, [0, .65, -2.55], [0, .1, -2.9], .035, .035, 5);
      f.gem(0x4b4642, [0, .05, -2.9], [.34, .32, .34], undefined, 1);
      f.gem(0xff6b1a, [0, .22, -2.95], [.24, .22, .24]);
    });
    const wheels = [
      buildWheel(group, .34, -.94, .34, 1.0), buildWheel(group, .34, .94, .34, 1.0),
      buildWheel(group, .34, -.94, .34, -1.0), buildWheel(group, .34, .94, .34, -1.0),
    ];
    return { kind, group, wheels, arm };
  }
  if (kind === 'hwacha') {
    // 15th c. Korean Joseon Fire-Arrow Rocket Cart!
    part(group, 'torso', `siege:hwacha:${team}`, f => {
      for (const s of ribs) {
        f.box(timber, [s * .52, .62, -.25], [.12, .14, 1.95]);
        f.rod(timber, [s * .52, .62, -.9], [s * .52, 1.28, .28], .07, .07, 6);
      }
      f.box(darkWood, [0, .62, .25], [1.22, .14, .18]);
      f.box(p.cloth, [0, .82, .68], [.95, .28, .06]);
    });
    const barrel = branch(group, 0, 1.22, .1);
    part(barrel, 'weapon', `siege:hwacha:rack:${team}`, f => {
      // Angled honeycomb rocket launch rack packed with blazing singijeon arrows!
      f.box(darkWood, [0, .22, 0], [1.28, .82, .48], [-.32, 0, 0]);
      f.box(0x8c5c32, [0, .22, .24], [1.16, .7, .06], [-.32, 0, 0]);
      for (let r = -1; r <= 1; r++) {
        for (let c = -2; c <= 2; c++) {
          const rx = c * .21;
          const ry = .22 + r * .21;
          f.rod(0x281e18, [rx, ry, .18], [rx, ry + .14, .64], .032, .016, 5);
          f.gem(0xff5a14, [rx, ry + .16, .7], [.045, .045, .055]);
          f.gem(0xffdf40, [rx, ry + .17, .74], [.024, .024, .03]);
        }
      }
    });
    const wheels = [
      buildWheel(group, .58, -.72, .58, .12),
      buildWheel(group, .58, .72, .58, .12),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'organGun') {
    // Medieval Ribauldequin / 7-Barrel Pipe Organ Volley Gun!
    part(group, 'torso', `siege:organ:${team}`, f => {
      for (const s of ribs) f.box(timber, [s * .52, .66, -.15], [.14, .22, 1.55], [.18, 0, 0]);
      f.box(darkWood, [0, .54, .32], [1.28, .16, .24]);
      f.box(p.cloth, [0, .86, .58], [1.22, .32, .06]);
    });
    const barrel = branch(group, 0, .98, .15);
    part(barrel, 'weapon', `siege:organ:barrels:${team}`, f => {
      f.box(darkWood, [0, -.04, -.08], [1.32, .16, .76]);
      f.box(iron, [0, .05, .3], [1.34, .08, .12]);
      // 7 parallel gleaming bronze organ barrels!
      for (let i = -3; i <= 3; i++) {
        const bx = i * .17;
        f.rod(bronze, [bx, .06, -.45], [bx, .1, .95], .062, .054, 8);
        f.rod(gold, [bx, .09, .86], [bx, .1, .96], .062, .062, 8);
        f.rod(ink, [bx, .1, .94], [bx, .1, .98], .038, .038, 6);
      }
    });
    const wheels = [
      buildWheel(group, .5, -.74, .5, .28),
      buildWheel(group, .5, .74, .5, .28),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'bombard') {
    // Colossal Hooped Wrought-Iron & Bronze Ottoman Great Bombard!
    part(group, 'torso', `siege:bombard:${team}`, f => {
      // Massive timber cribbing bed
      f.box(darkWood, [0, .34, 0], [1.42, .36, 2.3]);
      for (const s of ribs) f.box(timber, [s * .58, .66, -.15], [.24, .34, 2.0], [.12, 0, 0]);
      f.box(p.cloth, [0, .54, 1.05], [1.18, .28, .08]);
      f.box(iron, [0, .62, -.92], [1.36, .34, .22]);
    });
    const barrel = branch(group, 0, .98, .15);
    part(barrel, 'weapon', `siege:bombard:barrel:${team}`, f => {
      f.rod(0x3a3d42, [0, -.05, -1.0], [0, .34, 1.15], .42, .4, 14);
      for (const z of [-.7, -.2, .3, .8]) {
        f.rod(gold, [0, -.05 + (z + 1.0) * .18, z], [0, -.05 + (z + 1.1) * .18, z + .1], .45, .45, 14);
      }
      f.rod(ink, [0, .32, 1.12], [0, .36, 1.18], .3, .3, 12);
    });
    const wheels = [
      buildWheel(group, .38, -.82, .38, .65), buildWheel(group, .38, .82, .38, .65),
      buildWheel(group, .38, -.82, .38, -.65), buildWheel(group, .38, .82, .38, -.65),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'batteringRam') {
    // Covered Hide-Draped Battering Ram ("Cat" / Aries)!
    part(group, 'torso', `siege:ram:${team}`, f => {
      for (const s of ribs) {
        f.box(darkWood, [s * .76, .42, 0], [.18, .18, 2.55]);
        f.rod(timber, [s * .76, .45, .95], [s * .76, 1.48, .95], .1, .1, 6);
        f.rod(timber, [s * .76, .45, -.95], [s * .76, 1.48, -.95], .1, .1, 6);
        f.rod(darkWood, [s * .76, 1.48, 0], [0, 2.08, 0], .12, .12, 6);
      }
      // Pitched hide-draped protective timber roof
      f.box(0x5d422d, [-.42, 1.76, 0], [.95, .14, 2.65], [0, 0, .58]);
      f.box(0x5d422d, [.42, 1.76, 0], [.95, .14, 2.65], [0, 0, -.58]);
      f.box(iron, [0, 2.06, 0], [.16, .14, 2.7]);
      f.box(p.cloth, [0, 1.66, 1.32], [.92, .28, .06]);
      f.box(p.cloth, [0, 1.66, -1.32], [.92, .28, .06]);
    });
    const barrel = branch(group, 0, .96, 0);
    part(barrel, 'weapon', `siege:ram:log:${team}`, f => {
      // Heavy suspended iron-shod ram log with horned ram head!
      f.rod(timber, [0, 0, -1.25], [0, 0, 1.55], .22, .2, 10);
      f.rod(iron, [0, 0, 1.32], [0, 0, 1.88], .26, .14, 10);
      f.oval(gold, [0, .02, 1.9], [.2, .18, .22], undefined, 8);
      for (const s of ribs) {
        f.rod(iron, [s * .16, .12, 1.58], [s * .28, .24, 1.25], .055, .016, 5);
        f.rod(iron, [0, .18, .55], [0, .98, .55], .024, .024, 4);
        f.rod(iron, [0, .18, -.55], [0, .98, -.55], .024, .024, 4);
      }
    });
    const wheels = [
      buildWheel(group, .38, -.88, .38, .85), buildWheel(group, .38, .88, .38, .85),
      buildWheel(group, .38, -.88, .38, -.85), buildWheel(group, .38, .88, .38, -.85),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'greekFire') {
    // 7th c. Byzantine Bronze Dragon-Head Greek Fire Siphon Cart!
    part(group, 'torso', `siege:greekFire:${team}`, f => {
      for (const s of ribs) f.box(timber, [s * .52, .56, -.1], [.16, .2, 1.8]);
      f.box(darkWood, [0, .48, .48], [1.22, .16, .2]);
      f.box(p.cloth, [0, .66, .88], [.86, .26, .06]);
      // Pressurized copper napalm cauldron tank + pump lever
      f.rod(0x9e4b28, [0, .58, -.42], [0, 1.38, -.42], .38, .34, 12);
      f.rod(gold, [0, 1.22, -.42], [0, 1.32, -.42], .39, .39, 12);
      f.oval(bronze, [0, 1.38, -.42], [.34, .18, .34], undefined, 10);
    });
    const barrel = branch(group, 0, 1.02, .15);
    part(barrel, 'weapon', `siege:greekFire:siphon:${team}`, f => {
      f.rod(bronze, [0, 0, -.38], [0, .14, 1.18], .14, .12, 10);
      // Gilded Byzantine dragon-head nozzle spewing liquid fire!
      f.oval(gold, [0, .16, 1.22], [.22, .19, .28], undefined, 9);
      f.rod(gold, [-.12, .26, 1.05], [-.22, .48, .88], .045, .01, 5);
      f.rod(gold, [.12, .26, 1.05], [.22, .48, .88], .045, .01, 5);
      f.gem(0xff6b1a, [0, .16, 1.44], [.14, .12, .16]);
      f.gem(0xffdf40, [0, .16, 1.48], [.08, .07, .09]);
    });
    const wheels = [
      buildWheel(group, .48, -.7, .48, .28),
      buildWheel(group, .48, .7, .48, .28),
    ];
    return { kind, group, wheels, barrel };
  }
  if (kind === 'catapult') {
    part(group, 'torso', `siege:catapult:${team}`, f => {
      // Heavy timber base frame
      for (const s of ribs) {
        f.box(timber, [s * .62, .45, 0], [.18, .18, 2.25]);
        f.rod(timber, [s * .62, .5, .45], [s * .52, 1.48, .25], .09);
        f.rod(darkWood, [s * .62, .5, -.55], [s * .52, 1.48, .25], .08);
      }
      f.box(darkWood, [0, .45, .95], [1.4, .18, .2]);
      f.box(darkWood, [0, .45, -.95], [1.4, .18, .2]);
      f.box(darkWood, [0, 1.48, .25], [1.26, .2, .22]);
      f.box(p.cloth, [0, 1.48, .38], [.65, .22, .05]);
      // Twisted torsion rope bundle
      f.rod(tan, [-.55, .62, .32], [.55, .62, .32], .14, .14, 8);
    });
    const arm = branch(group, 0, .62, .32);
    part(arm, 'weapon', 'siege:catapult:arm', f => {
      f.rod(timber, [0, 0, 0], [0, 1.55, -.95], .085, .062, 7);
      f.oval(iron, [0, 1.62, -1.04], [.28, .16, .28], [.45, 0, 0], 8);
      f.gem(0xff6b1a, [0, 1.72, -1.02], [.22, .2, .22]);
    });
    const wheels = [
      buildWheel(group, .38, -.78, .38, .72), buildWheel(group, .38, .78, .38, .72),
      buildWheel(group, .38, -.78, .38, -.72), buildWheel(group, .38, .78, .38, -.72),
    ];
    return { kind, group, wheels, arm };
  }
  if (kind === 'ballista') {
    part(group, 'torso', `siege:ballista:${team}`, f => {
      for (const s of ribs) f.box(timber, [s * .52, .42, 0], [.16, .16, 1.85]);
      f.box(darkWood, [0, .42, .7], [1.18, .16, .18]);
      f.box(darkWood, [0, .42, -.7], [1.18, .16, .18]);
      f.rod(timber, [0, .42, 0], [0, 1.25, 0], .14, .11, 8);
      // Sloped firing stock
      f.box(timber, [0, 1.32, .1], [.22, .14, 1.95], [-.1, 0, 0]);
      // Giant torsion bow arms
      f.box(darkWood, [0, 1.4, .82], [1.45, .34, .32]);
      f.box(p.cloth, [0, 1.4, 1.0], [.75, .28, .05]);
      for (const s of ribs) {
        f.rod(iron, [s * .68, 1.42, .8], [s * 1.45, 1.44, .35], .065, .035, 6);
        f.rod(ivory, [s * 1.45, 1.44, .35], [0, 1.34, -.45], .014);
      }
      // Loaded giant spear
      f.rod(timber, [0, 1.42, -.45], [0, 1.56, 1.35], .042);
      f.rod(steel, [0, 1.55, 1.25], [0, 1.6, 1.65], .09, .003, 5);
    });
    const wheels = [
      buildWheel(group, .36, -.66, .36, .55), buildWheel(group, .36, .66, .36, .55),
      buildWheel(group, .36, -.66, .36, -.55), buildWheel(group, .36, .66, .36, -.55),
    ];
    return { kind, group, wheels };
  }
  // Siege Cannon
  part(group, 'torso', `siege:cannon:${team}`, f => {
    for (const s of ribs) {
      f.box(timber, [s * .38, .66, -.15], [.16, .34, 1.65], [.22, 0, 0]);
      f.box(iron, [s * .38, .85, .35], [.18, .12, .22]);
    }
    f.box(darkWood, [0, .44, .4], [1.1, .16, .22]);
    f.box(p.cloth, [0, .58, -.78], [.62, .22, .12]);
  });
  const barrel = branch(group, 0, .92, .2);
  part(barrel, 'weapon', `siege:cannon:barrel:${team}`, f => {
    f.rod(bronze, [0, 0, -.85], [0, .14, 1.18], .23, .15, 12);
    f.oval(bronze, [0, -.01, -.9], [.18, .18, .16], undefined, 8);
    for (const z of [-.55, -.05, .5, 1.08]) f.rod(gold, [0, .06 + z * .06, z], [0, .07 + z * .06, z + .08], .21 - z * .03, .21 - z * .03, 12);
    f.rod(ink, [0, .14, 1.16], [0, .15, 1.2], .11, .11, 10);
  });
  const wheels = [
    buildWheel(group, .52, -.58, .52, .35),
    buildWheel(group, .52, .58, .52, .35),
  ];
  return { kind, group, wheels, barrel };
}

function waist(f: Forge, type: UnitType, p: Palette) {
  if (type === 'skeleton') {
    f.rings([0xd9cfb4, 0xe9e1cb], [[-.08, .16, .1], [.04, .18, .11], [.12, .14, .09]], 8);
    return;
  }
  const roman = type === 'legionary' || type === 'gladiator';
  const trim = type === 'knight' || type === 'cavalry' || roman || type === 'samurai' || type === 'dwarf' || type === 'king' || type === 'paladin' || type === 'valkyrie' || type === 'pharaoh' ? gold : 0xe7bf8d;
  const sash = type === 'samurai' || type === 'jaguar' || type === 'ninja' || type === 'pirate';
  const clothCol = type === 'ww2British' ? 0x7a6b48 : type === 'usMarine' ? 0x556442 : type === 'ww2German' ? 0x525e56 : type === 'cowboy' || type === 'farmer' ? 0x3b5882 : type === 'witch' ? 0x261a38 : type === 'vampire' || type === 'reaper' ? 0x181522 : type === 'pharaoh' || type === 'templar' ? ivory : type === 'terracotta' ? 0x8f674d : type === 'shaolin' ? 0xd98026 : type === 'zombie' ? 0x454f3d : type === 'demon' ? 0x261014 : type === 'cyborg' ? 0x394759 : p.cloth;
  const darkCol = type === 'ww2British' ? 0x544a31 : type === 'usMarine' ? 0x3b472d : type === 'ww2German' ? 0x37403b : type === 'reaper' ? 0x0d0e14 : type === 'terracotta' ? 0x6b4b38 : p.dark;
  f.rings([darkCol, clothCol], [[-.102, .208, .118], [.063, .195, .127], [.165, .194, .129]]);
  if (roman || type === 'spartan' || type === 'chieftain') {
    for (let i = 0; i < 15; i++) {
      const a = 2 * PI * i / 15;
      const x = Math.sin(a), z = Math.cos(a);
      f.box(i % 2 ? leather : brown, [.216 * x, -.052, .147 * z], [.079, .219, .032], [-.216, a, 0]);
      f.gem(gold, [.255 * x, -.126, .177 * z], [.014, .014, .014]);
    }
  } else if (type === 'wizard' || type === 'witch' || type === 'reaper') {
    // Flowing long robe skirt
    f.rings([type === 'reaper' ? 0x242836 : trim, clothCol, darkCol], [[-.52, .31, .24], [-.47, .3, .23], [-.12, .24, .17], [.08, .2, .14]], 10);
  } else if (type === 'samurai') {
    for (let i = 0; i < 3; i++) {
      const w = .239 - i * .015, y = -.135 + i * .056;
      f.rings([gold, ink], [[y, w, .166 - i * .013], [y + .012, w, .166 - i * .013], [y + .077, w - .023, .139 - i * .013]], 10);
      for (const k of [-.117, 0, .117]) f.box(p.bright, [k, y + .039, .162 - .013 * i - Math.abs(k) * .22], [.021, .031, .013]);
    }
  } else {
    f.rings([trim, clothCol], [[-.128, .252, .148], [-.106, .246, .148], [.035, .193, .133]], 10);
    for (const s of ribs) {
      const panel: V2[] = [[0, 0], [.182 * s, 0], [.234 * s, -.176], [.067 * s, -.226]];
      f.plate(trim, panel, [0, .039, .149], .016, [-.092, s * .319, 0]);
      f.plate(type === 'jaguar' ? aqua : clothCol, panel.map(([x, y]) => [x * .927, y * .91]), [0, .039, .16], .018, [-.092, s * .32, 0]);
    }
  }
  if (type === 'jaguar') f.box(gold, [0, -.084, .172], [.117, .251, .024]);
  f.rings([sash ? ink : brown, sash ? p.bright : leather], [[.008, .226, .167], [.025, .222, .166], [.086, .216, .161]], 12, PI / 12);
  f.box(gold, [0, .049, .176], [.106, .08, .03]);
  f.box(sash ? aqua : brown, [0, .049, .194], [.068, .048, .012]);
  f.box(gold, [-.031, .049, .203], [.056, .014, .012]);
  if (!sash && !roman) {
    const r: V3 = [0, -.43, -.203];
    f.box(leather, [-.214, -.029, .095], [.137, .166, .092], r);
    f.box(brown, [-.228, .004, .139], [.143, .081, .028], r);
    f.box(tan, [-.231, -.003, .154], [.028, .096, .014], r);
    f.gem(gold, [-.242, -.027, .166], [.016, .017, .012]);
  }
}

function chest(f: Forge, type: UnitType, p: Palette) {
  const skin = skinTone(type, p);
  if (type === 'golem') {
    // Towering mossy granite boulder torso with glowing rune chest plate!
    f.box(0x767a72, [0, .29, 0], [.54, .56, .34]);
    f.box(0x526e44, [0, .54, -.04], [.52, .1, .32]);
    f.gem(0x63665e, [-.22, .38, .12], [.16, .16, .12], undefined, 1);
    f.gem(0x63665e, [.22, .36, .12], [.15, .15, .12], undefined, 1);
    f.box(0xffc938, [0, .32, .18], [.16, .04, .025]);
    f.box(0xffaa22, [0, .32, .18], [.04, .22, .025]);
    return;
  }
  if (type === 'titan') {
    // Volcanic obsidian chest crisscrossed with blazing molten lava veins & bronze pauldron core!
    f.rings([0x261816, 0x3b2420, 0x261816], [[.02, .22, .15], [.22, .26, .17], [.48, .3, .19], [.56, .16, .12]]);
    f.box(0xff5a14, [0, .32, .18], [.06, .38, .03]);
    f.box(0xffa822, [0, .36, .185], [.28, .045, .028]);
    f.gem(0xffdf40, [0, .36, .195], [.08, .08, .04]);
    return;
  }
  if (type === 'anubis') {
    // Regal Egyptian bare-chested god torso with ornate gilded pectoral collar!
    f.rings([0x181a20, 0x181a20, 0x181a20], [[.02, .19, .125], [.22, .21, .135], [.48, .25, .145], [.55, .15, .11]]);
    f.rings([gold, 0x2856a8, gold, 0x2ef0d8, gold], [[.40, .26, .16], [.44, .265, .165], [.48, .26, .16], [.51, .24, .15], [.54, .21, .13]], 14);
    f.gem(gold, [0, .32, .16], [.06, .08, .03]);
    return;
  }
  if (type === 'wukong') {
    // Golden-armored Monkey King breastplate over crimson silk tunic!
    f.rings([0xb81d24, 0xb81d24, gold], [[.02, .19, .125], [.22, .21, .135], [.46, .245, .14], [.55, .15, .11]]);
    f.box(gold, [0, .3, .15], [.32, .28, .05]);
    f.gem(0xe02828, [0, .32, .18], [.065, .065, .03]);
    return;
  }
  if (type === 'thor') {
    // Mighty Norse Asgardian scale chest with six glowing silver chest discs!
    f.rings([0x242830, 0x2e3440, 0x242830], [[.02, .21, .14], [.22, .23, .15], [.48, .27, .16], [.55, .15, .11]]);
    for (const s of ribs) {
      for (let i = 0; i < 3; i++) {
        f.gem(silver, [s * .11, .18 + i * .13, .16], [.058, .058, .026]);
      }
    }
    return;
  }
  if (type === 'garuda') {
    // Radiant golden Hindu solar armor with crimson chest sash!
    f.rings([0xb82424, gold, gold], [[.02, .2, .13], [.22, .22, .14], [.48, .25, .15], [.55, .15, .11]]);
    f.box(0xe02828, [0, .3, .155], [.1, .42, .03], [0, 0, .42]);
    f.gem(0xffdf40, [0, .34, .17], [.075, .075, .035]);
    return;
  }
  if (type === 'medusa') {
    // Emerald serpent-scale Greek breastplate trimmed in gold!
    f.rings([0x285432, 0x3a7a48, gold], [[.02, .18, .12], [.22, .2, .13], [.46, .235, .138], [.55, .145, .11]]);
    f.box(gold, [0, .32, .15], [.28, .2, .04]);
    f.gem(0x9eff38, [0, .32, .175], [.05, .06, .028]);
    return;
  }
  if (type === 'oni') {
    // Massive crimson Japanese ogre torso with white rope belt & gold shoulder rings!
    f.rings([0xb82428, 0xb82428, 0xb82428], [[.02, .22, .15], [.22, .25, .16], [.48, .29, .18], [.55, .16, .12]]);
    f.box(ivory, [0, .14, .15], [.38, .065, .04]);
    f.box(0xf2b830, [0, .06, 0], [.42, .16, .28]);
    f.box(0x1f1916, [-.12, .06, .145], [.05, .16, .02]);
    f.box(0x1f1916, [.1, .06, .145], [.05, .16, .02]);
    return;
  }
  if (type === 'flamethrower') {
    // Fireproof olive tunic + dual pressurized steel/red fuel tanks strapped to back!
    f.rings([0x404a3d, 0x4f5a4a, leather], [[.02, .2, .135], [.22, .22, .145], [.48, .25, .15], [.55, .15, .11]]);
    for (const s of ribs) {
      f.box(leather, [s * .11, .3, .155], [.05, .44, .03]);
      f.rod(0x9e2424, [s * .11, .04, -.2], [s * .11, .5, -.2], .095, .095, 10);
      f.rod(gold, [s * .11, .36, -.2], [s * .11, .42, -.2], .1, .1, 10);
      f.rod(iron, [s * .11, .5, -.2], [s * .11, .57, -.2], .042, .042, 7);
    }
    return;
  }
  if (type === 'medic') {
    // Crisp white/olive medical field jacket with bright red cross chest & backpack!
    f.rings([0x5a6352, 0x6c7564, ivory], [[.02, .19, .128], [.22, .21, .135], [.48, .245, .142], [.55, .15, .11]]);
    f.box(ivory, [0, .32, .15], [.18, .18, .03]);
    f.box(0xd92626, [0, .32, .168], [.12, .038, .016]);
    f.box(0xd92626, [0, .32, .168], [.038, .12, .016]);
    f.box(ivory, [0, .28, -.18], [.28, .3, .12]);
    f.box(0xd92626, [0, .28, -.244], [.14, .042, .016]);
    f.box(0xd92626, [0, .28, -.244], [.042, .14, .016]);
    return;
  }
  if (type === 'thief') {
    // Sleek dark rogue leather vest with diagonal dagger bandolier & coin pouch!
    f.rings([0x1f222a, 0x2c303b, 0x1a1d24], [[.02, .18, .12], [.22, .2, .128], [.46, .235, .135], [.55, .145, .11]]);
    f.box(leather, [0, .3, .145], [.05, .48, .026], [0, 0, .55]);
    f.box(0xc89a42, [-.12, .12, .15], [.07, .09, .05]);
    return;
  }
  if (type === 'boomerang') {
    // Agile unarmored tribal ochre-painted hunter chest with white chest markings!
    f.rings([skin, skin, skin], [[.02, .188, .126], [.22, .207, .13], [.46, .242, .138], [.55, .148, .112]]);
    for (let i = 0; i < 3; i++) f.box(ivory, [0, .24 + i * .08, .142], [.24 - i * .03, .022, .016]);
    f.box(0x8c5228, [0, .3, .145], [.04, .46, .02], [0, 0, -.52]);
    return;
  }
  if (type === 'skeleton') {
    // Visible bone spine & ribcage
    f.rod(0xd9cfb4, [0, .02, -.05], [0, .54, -.05], .048);
    for (let i = 0; i < 4; i++) {
      f.hoop(0xe9e1cb, [0, .14 + i * .1, .02], .17 + i * .01, .022, [1.1, .35, .82], [PI / 2, 0, 0], 10);
    }
    f.box(0xe9e1cb, [0, .32, .14], [.06, .34, .03]);
    return;
  }
  f.rings([p.dark, p.cloth, skin], [[.016, .188, .126], [.19, .207, .13], [.464, .246, .138], [.551, .148, .112]]);
  if (type === 'spearman' || type === 'legionary' || type === 'samurai' || type === 'chieftain' || type === 'horseArcher' || type === 'mongol' || type === 'immortal' || type === 'rajput' || type === 'terracotta') {
    const metal = type === 'legionary';
    const clay = type === 'terracotta';
    const black = type === 'samurai' || type === 'chieftain';
    const count = metal || type === 'samurai' || clay ? 6 : 4;
    const height = .427 / count;
    for (let i = 0; i < count; i++) {
      const w = .223 + i * .0078, d = .157 + i * .0042;
      const y = .096 + i * height;
      const tint = clay ? (i % 2 ? 0xa3785c : 0xb88b6d) : black ? mail : metal ? steel : type === 'horseArcher' ? leather : type === 'mongol' || type === 'immortal' ? gold : type === 'rajput' ? steel : i === count - 1 ? p.bright : p.paint;
      const edge = clay ? 0x6b4b38 : metal ? iron : gold;
      f.rings([edge, tint, black ? ink : tint], [
        [y, w + .005, d + .005, .039], [y + (i === 0 ? .019 : .01), w + .005, d + .006, .038],
        [y + height - .012, w, d, .037], [y + height + .01, w - .013, d - .006, .041],
      ], 10);
      if (black) for (const x of [-.16, -.107, .107, .16]) f.box(type === 'samurai' ? p.bright : bronze, [x, y + height * .45, d + .007 - Math.abs(x) * .218], [.021, .037, .018]);
    }
    for (const s of ribs) {
      if (metal) {
        f.box(leather, [.118 * s, .397, .165], [.041, .271, .029], [0, 0, -.067 * s]);
        f.box(gold, [.116 * s, .368, .183], [.048, .031, .02]);
      } else {
        f.path(gold, [[s * .189, .515, .113], [s * .127, .492, .154], [0, .477, .189]], .009);
        f.path(bronze, [[s * .189, .52, .112], [s * .2, .409, .116], [s * .199, .262, .108]], .009);
      }
    }
    if (metal) f.rings(p.cloth, [[.469, .231, .16, .11], [.516, .214, .156, .099], [.592, .117, .115]], 9);
    if (type === 'chieftain') f.box(p.cloth, [0, .271, .185], [.121, .374, .022]);
  } else if (type === 'knight' || type === 'cavalry' || type === 'hussar' || type === 'templar' || type === 'swordsman' || type === 'halberdier' || type === 'dwarf' || type === 'paladin' || type === 'valkyrie' || type === 'king') {
    const golden = type === 'paladin' || type === 'valkyrie' || type === 'king';
    f.rings([golden ? bronze : iron, golden ? gold : steel, golden ? 0xfff0b8 : silver], [[.043, .21, .134], [.253, .228, .161], [.391, .268, .182], [.544, .224, .138]]);
    if (type === 'halberdier') {
      f.rings([gold, steel], [[.128, .246, .17, .072], [.145, .246, .17, .072], [.412, .27, .188, .032], [.428, .27, .191, .034], [.52, .212, .155]]);
      f.rod(gold, [0, .072, .174], [0, .403, .19], .009);
    } else {
      f.plate(type === 'templar' ? ivory : p.cloth, [[-.136, .532], [.136, .532], [.116, .064], [-.116, .064]], [0, 0, .173], .037);
      const crossCol = type === 'templar' ? p.cloth : gold;
      f.box(crossCol, [0, .304, .199], [.048, .291, .012]);
      f.box(crossCol, [0, .358, .202], [.184, .046, .012]);
      for (const s of ribs) f.box(bronze, [s * .116, .306, .194], [.012, .44, .01], [0, 0, -.049 * s]);
    }
    f.rings([gold, golden ? silver : iron], [[.48, .219, .182, .032], [.499, .218, .18, .039], [.564, .135, .127]], 9);
  } else if (type === 'spartan' || type === 'pharaoh') {
    f.rings([bronze, type === 'pharaoh' ? skin : 0xda8027, type === 'pharaoh' ? gold : gold, bronze], [[.044, .221, .163], [.086, .232, .169], [.289, .204, .16], [.499, .256, .175], [.557, .157, .114]]);
    if (type === 'pharaoh') {
      f.rings([0x1a48a8, gold, 0x1a48a8, gold], [[.36, .26, .18], [.41, .27, .185], [.46, .26, .18], [.52, .21, .15]], 12);
    } else {
      for (const s of ribs) {
        f.oval(gold, [.111 * s, .389, .103], [.137, .099, .102]);
        for (let i = 0; i < 3; i++) f.oval(0xe79832, [s * .048, .271 - i * .066, .149], [.046, .04, .029]);
      }
    }
  } else if (type === 'ww2British' || type === 'ww2German' || type === 'usMarine' || type === 'general' || type === 'napoleonic' || type === 'grenadier' || type === 'janissary' || type === 'cossack' || type === 'landsknecht' || type === 'shaolin' || type === 'gurkha' || type === 'dacian' || type === 'scythian') {
    const uniform = type === 'ww2British' ? 0x7d6d48 : type === 'usMarine' ? 0x556442 : type === 'gurkha' ? 0x626b42 : type === 'ww2German' ? 0x505c54 : type === 'shaolin' ? 0xd98026 : type === 'scythian' ? 0x267a7e : type === 'dacian' ? 0x8a5c3a : type === 'janissary' || type === 'cossack' || type === 'napoleonic' || type === 'grenadier' || type === 'landsknecht' ? p.cloth : p.dark;
    const strap = type === 'ww2British' ? 0xa3936a : type === 'usMarine' || type === 'gurkha' ? 0x8a7d56 : type === 'napoleonic' || type === 'grenadier' ? ivory : type === 'general' || type === 'janissary' || type === 'landsknecht' || type === 'scythian' ? gold : ink;
    f.rings([uniform, uniform, uniform], [[.01, .21, .135], [.14, .225, .15], [.46, .255, .16], [.54, .18, .13]]);
    if (type === 'napoleonic' || type === 'grenadier') {
      // Iconic crossed white chest bandoliers + brass buttons!
      for (const s of ribs) f.box(ivory, [0, .3, .17], [.056, .54, .024], [0, 0, s * .62]);
      f.box(ivory, [0, .3, .162], [.18, .44, .02]);
      for (let b = 0; b < 3; b++) f.gem(gold, [0, .18 + b * .12, .182], [.018, .018, .012]);
    } else if (type === 'gurkha') {
      for (const s of ribs) f.box(strap, [0, .3, .168], [.046, .52, .024], [0, 0, s * .58]);
      f.box(0xb82828, [0, .06, .165], [.26, .08, .03]);
    } else if (type === 'shaolin') {
      // Traditional monk diagonal sash & prayer beads!
      f.box(0x8c2818, [0, .3, .168], [.09, .54, .028], [0, 0, .58]);
      for (let i = 0; i < 7; i++) {
        const a = -1.1 + i * 0.36;
        f.gem(0x523018, [Math.sin(a) * .16, .34 - Math.cos(a) * .14, .185], [.026, .026, .024]);
      }
    } else if (type === 'landsknecht') {
      // Flamboyant puff-and-slash Renaissance stripes
      for (let i = -2; i <= 2; i++) f.box(i % 2 ? gold : ivory, [i * .072, .3, .165], [.038, .48, .028]);
    } else {
      for (const s of ribs) {
        f.box(strap, [s * .11, .32, .16], [.042, .42, .024]);
        if (type === 'general') f.box(gold, [s * .23, .52, 0], [.13, .042, .08]);
        else f.box(strap, [s * .13, .14, .175], [.095, .11, .05]);
      }
      if (type === 'general') {
        for (let m = 0; m < 3; m++) f.gem([gold, 0xff3b3b, 0x35c8ff][m], [.06 + m * .05, .36, .18], [.022, .028, .014]);
      }
    }
    f.box(p.bright, [0, .44, .165], [.08, .04, .02]);
  } else if (type === 'phalanx' || type === 'carthaginian' || type === 'varangian' || type === 'assyrian' || type === 'cataphract' || type === 'iberian') {
    const base = type === 'carthaginian' ? ivory : type === 'varangian' ? gold : type === 'cataphract' || type === 'assyrian' ? bronze : type === 'phalanx' ? ivory : 0xe8dfd0;
    const trim = type === 'carthaginian' ? 0x6e2b9e : type === 'varangian' ? 0x6e2b9e : type === 'phalanx' ? p.cloth : type === 'iberian' ? 0xb82828 : gold;
    f.rings([base, base, trim], [[.01, .21, .14], [.16, .23, .155], [.46, .26, .165], [.54, .19, .135]]);
    if (type === 'varangian' || type === 'assyrian' || type === 'cataphract') {
      // Lamellar scale rows across cuirass
      for (let r = 0; r < 4; r++) f.box(r % 2 ? silver : gold, [0, .14 + r * .09, .168], [.34, .042, .024]);
    } else if (type === 'iberian') {
      f.oval(bronze, [0, .31, .168], [.115, .115, .028], undefined, 10);
      f.gem(gold, [0, .31, .185], [.045, .045, .018]);
    } else {
      for (const s of ribs) f.box(trim, [s * .11, .34, .165], [.048, .38, .026]);
      f.gem(gold, [0, .32, .178], [.05, .05, .018]);
    }
  } else if (type === 'kushite' || type === 'kalari' || type === 'celtic' || type === 'caveman' || type === 'neanderthal' || type === 'boneArcher' || type === 'slinger' || type === 'jungleHunter' || type === 'masai' || type === 'apache' || type === 'amazon' || type === 'pict') {
    const sk = skinTone(type, p);
    f.rings([sk, sk, sk], [[.01, .2, .13], [.16, .22, .145], [.46, .25, .158], [.54, .18, .128]]);
    if (type === 'celtic' || type === 'pict') {
      if (type === 'celtic') f.hoop(gold, [0, .51, 0], .145, .022, [Math.PI / 2, 0, 0], undefined, 12);
      for (const s of ribs) {
        f.box(0x2864d4, [s * .09, .33, .158], [.042, .32, .016], [0, 0, s * .28]);
        if (type === 'pict') f.box(0x2864d4, [s * .13, .22, .15], [.032, .18, .014], [0, 0, -s * .45]);
      }
    } else if (type === 'caveman' || type === 'neanderthal') {
      // Shaggy mammoth/leopard pelt draped diagonally over bare shoulder!
      f.box(type === 'caveman' ? 0x9c6d3e : 0x5c4636, [0, .3, .156], [.14, .54, .036], [0, 0, .52]);
      f.oval(type === 'caveman' ? 0x5e3c20 : 0x423226, [-.16, .48, .02], [.16, .12, .17]);
    } else if (type === 'masai') {
      // Vivid crimson shuka cloth wrap!
      f.box(0xc82424, [0, .28, .156], [.28, .48, .032], [0, 0, .24]);
      f.hoop(ivory, [0, .48, 0], .145, .024, [Math.PI / 2, 0, 0], undefined, 12);
    } else if (type === 'apache') {
      // Fringed buckskin vest & turquoise chest strap
      for (const s of ribs) f.box(0x9a6d42, [s * .11, .3, .158], [.11, .42, .028]);
      f.box(0x2eb8b8, [0, .3, .168], [.048, .5, .02], [0, 0, .58]);
    } else if (type === 'amazon') {
      f.box(0x6e4426, [0, .31, .156], [.32, .22, .032]);
      f.box(bronze, [0, .31, .17], [.09, .5, .022], [0, 0, .52]);
    } else if (type === 'boneArcher' || type === 'slinger' || type === 'jungleHunter') {
      // Bone/tooth tribal necklace & diagonal leather strap
      for (let i = 0; i < 6; i++) {
        const a = -0.9 + i * 0.36;
        f.rod(ivory, [Math.sin(a) * .16, .42 - Math.cos(a) * .06, .17], [Math.sin(a) * .16, .34 - Math.cos(a) * .06, .185], .018, .005, 5);
      }
      if (type === 'jungleHunter') f.box(p.cloth, [0, .06, .152], [.26, .09, .028]);
    } else if (type === 'kushite') {
      f.box(gold, [0, .31, .158], [.085, .52, .022], [0, 0, .58]);
      f.oval(0x8a5a2b, [0, .14, .145], [.22, .11, .035]);
    } else {
      f.box(0xc82a2a, [0, .06, .152], [.24, .09, .03]);
      f.box(gold, [0, .06, .168], [.22, .022, .016]);
    }
  } else if (type === 'assassin' || type === 'ronin' || type === 'plagueDoctor') {
    const robe = type === 'assassin' ? ivory : type === 'plagueDoctor' ? 0x1a1c24 : 0x2d3a4f;
    f.rings([robe, robe, robe], [[.01, .215, .14], [.16, .23, .155], [.46, .255, .16], [.54, .18, .13]]);
    if (type === 'assassin') {
      f.box(0xb82424, [0, .06, .166], [.32, .12, .032]);
      f.box(0xb82424, [0, .32, .164], [.06, .48, .02], [0, 0, -.58]);
    } else if (type === 'plagueDoctor') {
      for (const s of ribs) f.box(leather, [s * .1, .3, .165], [.038, .48, .022]);
      f.gem(gold, [0, .34, .178], [.026, .026, .014]);
    } else {
      f.box(p.cloth, [0, .3, .165], [.09, .54, .024], [0, 0, .52]);
    }
  } else if (type === 'alien' || type === 'cyborg') {
    const cy = type === 'cyborg';
    f.rings([cy ? 0x303e52 : 0x1a2736, cy ? silver : 0x2c4257, cy ? steel : 0x3b5870], [[.02, .19, .13], [.22, .22, .155], [.46, .26, .17], [.55, .16, .12]]);
    f.gem(cy ? 0xff263b : 0x5bff47, [0, .34, .18], [.068, .078, .032]);
    for (const s of ribs) f.box(cy ? 0xff263b : 0x5bff47, [s * .13, .38, .165], [.025, .18, .02]);
  } else if (type === 'cowboy' || type === 'farmer' || type === 'pirate') {
    // Shirt + vest/overalls/captain coat
    f.rings([ivory, ivory, ivory], [[.02, .2, .13], [.46, .24, .15], [.54, .16, .12]]);
    if (type === 'farmer') {
      // Blue denim overalls & straps
      f.box(0x365480, [0, .18, .155], [.26, .3, .045]);
      for (const s of ribs) {
        f.box(0x365480, [s * .1, .39, .158], [.05, .26, .03]);
        f.gem(gold, [s * .1, .31, .18], [.022, .022, .012]);
      }
    } else if (type === 'pirate') {
      for (const s of ribs) f.box(p.cloth, [s * .13, .28, .12], [.16, .48, .13]);
      f.box(gold, [0, .28, .165], [.045, .44, .025]);
    } else {
      for (const s of ribs) f.box(leather, [s * .12, .28, .12], [.16, .46, .12]);
      f.gem(gold, [.11, .38, .19], [.038, .038, .016]);
      f.box(p.cloth, [0, .48, .15], [.18, .09, .05]);
    }
  } else if (type === 'vampire' || type === 'reaper') {
    f.rings([0x14111c, 0x1e182a, 0x14111c], [[.02, .2, .13], [.46, .25, .15], [.55, .16, .12]]);
    f.box(type === 'reaper' ? 0x262a3a : p.cloth, [0, .3, .162], [.12, .38, .025]);
    f.gem(type === 'reaper' ? 0x45f0ff : 0xff2b44, [0, .44, .18], [.035, .045, .018]);
  } else {
    const wild = type === 'berserker' || type === 'jaguar' || type === 'minotaur' || type === 'werewolf' || type === 'troll' || type === 'gladiator' || type === 'demon' || type === 'zombie' || type === 'giant' || type === 'zulu' || type === 'maori';
    const musk = type === 'musketeer' || type === 'wizard' || type === 'witch' || type === 'elf' || type === 'ninja';
    const color = wild ? skin : type === 'ninja' ? ink : type === 'witch' ? 0x27193b : type === 'elf' ? 0x2b6e49 : musk ? p.cloth : northern.includes(type) ? iron : leather;
    f.rings([p.dark, color, color], [[.012, .201, .126], [.102, .217, .145], [.447, .257, .159], [.539, .184, .137]]);
    if (wild) for (const s of ribs) f.oval(type === 'troll' ? 0x5c8f44 : type === 'demon' ? 0xc9242c : type === 'zombie' ? 0x536b43 : type === 'giant' ? 0xb58565 : type === 'minotaur' ? 0x7a4832 : type === 'werewolf' ? 0x6b5c58 : p.paint, [s * .116, .397, .112], [.13, .094, .079]);
    if (type === 'demon') f.gem(0xff5e1a, [0, .33, .175], [.085, .11, .03]);
    if (type === 'zombie') f.box(0x5a0d14, [-.05, .28, .172], [.12, .08, .02]);
    const band = musk ? gold : type === 'jaguar' ? gold : brown;
    for (const s of wild ? ribs : [1]) {
      const a = .6 * s;
      f.box(band, [0, .27, wild ? .193 : .159], [.066, .591, .031], [.019, 0, a]);
      f.box(gold, [-.044 * s, .334, wild ? .221 : .188], [.086, .061, .017], [0, 0, a]);
      f.box(leather, [-.044 * s, .334, wild ? .232 : .199], [.064, .035, .011], [0, 0, a]);
    }
    if (type === 'jaguar') {
      f.rod(aqua, [0, .373, .172], [0, .373, .242], .099, .074, 9);
      f.gem(gold, [0, .373, .25], [.051, .052, .027]);
    } else if (type === 'musketeer') {
      f.rings([ivory, silver], [[.472, .23, .183, .102], [.51, .23, .195, .112], [.575, .129, .115]], 10);
      for (let i = 0; i < 5; i++) f.rod(bronze, [.083 - .05 * i, .158 + .068 * i, .19], [.083 - .05 * i, .254 + .068 * i, .212], .022);
    } else if (type === 'archer' || type === 'arbalist' || type === 'elf') {
      f.rings([p.dark, p.paint, p.cloth], [[.433, .241, .185, .121], [.454, .247, .193, .113], [.512, .269, .176, .068], [.576, .144, .138]]);
      f.rod(brown, [-.07, .124, -.19], [.216, .593, -.221], .084, .101);
      f.rod(tan, [.182, .54, -.221], [.222, .602, -.225], .108);
      for (let i = -2; i < 3; i++) {
        const x = .315 + .039 * i, y = .781 - .008 * i;
        f.rod(tan, [x - .129, y - .228, -.223], [x, y, -.223], .009);
        f.box(i % 2 ? ivory : p.bright, [x - .021, y - .036, -.223], [.036, .076, .019], [0, 0, -.5]);
      }
    }
  }
  if (northern.includes(type) || type === 'minotaur' || type === 'werewolf') {
    for (let i = 0; i < 13; i++) {
      const a = i * 2 * PI / 13;
      f.gem(i % 3 ? fur : leather, [.216 * Math.cos(a), .513 + .021 * Math.cos(3 * a), .147 * Math.sin(a)], [.091, .073, .084]);
      if (i % 3) f.rod(ivory, [.205 * Math.cos(a), .476, .168 * Math.sin(a)], [.211 * Math.cos(a), .398, .177 * Math.sin(a)], .022, .003, 5);
    }
    f.gem(gold, [0, .458, .216], [.058, .065, .031]);
  }
}

function upperArm(f: Forge, type: UnitType, p: Palette, s: number) {
  if (type === 'skeleton') {
    f.rod(0xe9e1cb, [0, 0, 0], [0, -.36, 0], .032, .028, 6);
    f.oval(0xd9cfb4, [0, 0, 0], [.055, .055, .055]);
    return;
  }
  const skin = skinTone(type, p);
  const plate = plated.includes(type);
  const wild = ['berserker', 'jaguar', 'spartan', 'minotaur', 'werewolf', 'troll', 'gladiator'].includes(type);
  const c = plate ? steel : type === 'ww2British' ? 0x7d6d48 : type === 'ww2German' ? 0x505c54 : type === 'ninja' ? ink : type === 'witch' ? 0x27193b : northern.includes(type) ? mail : p.paint;
  f.rings([p.dark, skin, c], [[-.38, .06, .064], [-.27, .074, .078], [-.148, .086, .09], [.015, .076, .073]]);
  f.oval(wild ? skin : c, [0, 0, 0], [.096, .094, .101]);
  if (wild) {
    f.rings([bronze, gold, bronze], [[-.181, .09, .091], [-.173, .093, .095], [-.129, .093, .095], [-.116, .09, .091]]);
    if (type === 'jaguar') f.rings([aqua, gold], [[-.098, .09, .094], [-.065, .105, .107], [-.049, .11, .108]]);
  } else if (plate || type === 'legionary' || type === 'samurai') {
    const color = type === 'samurai' ? ink : type === 'chieftain' ? iron : steel;
    for (let i = 0; i < 3; i++) {
      const y = -.181 + .067 * i, w = .107 + i * .012;
      f.rings([i === 0 ? gold : iron, color], [[y, w, w * 1.07], [y + .018, w, w * 1.07], [y + .084, w * .91, w]], 8);
      f.gem(type === 'samurai' ? p.bright : gold, [s * .03, y + .035, w], [.016, .016, .015]);
    }
    f.rings([gold, color, color], [[.004, .135, .144], [.02, .139, .151], [.091, .101, .116], [.119, .042, .068]]);
    if (plate) f.rod(iron, [0, -.148, 0], [0, -.332, 0], .089, .077, 8);
  } else {
    f.rings([p.dark, c, c], [[-.155, .111, .121], [-.137, .11, .118], [.03, .102, .109], [.084, .058, .064]], 7);
    if (type !== 'spearman') f.rings(gold, [[-.141, .114, .121], [-.123, .114, .122]], 7);
  }
}

function bracer(f: Forge, type: UnitType, p: Palette) {
  if (type === 'skeleton') {
    f.rod(0xe9e1cb, [0, 0, 0], [0, -.31, 0], .026, .022, 6);
    return;
  }
  const skin = skinTone(type, p);
  const plate = plated.includes(type);
  const c = plate ? steel : type === 'spartan' || type === 'jaguar' ? gold : type === 'alien' ? 0x2c4257 : leather;
  f.oval(plate ? iron : skin, [0, 0, 0], [.074, .074, .074]);
  f.rod(skin, [0, .008, 0], [0, -.278, 0], .071, .059, 7);
  f.rings([plate ? gold : brown, c, plate ? iron : brown, c], [[-.303, .068, .068], [-.285, .073, .072], [-.111, .102, .094], [-.095, .105, .096], [-.081, .103, .096]], 7);
  if (type !== 'spearman') {
    f.rod(gold, [0, -.156, 0], [0, -.132, 0], .101, .104, 7);
    f.gem(plate ? iron : gold, [0, -.197, .083], [.016, .018, .013]);
  }
}

function leg(f: Forge, type: UnitType, p: Palette, shin: boolean) {
  if (type === 'skeleton') {
    f.rod(0xe9e1cb, [0, 0, 0], [0, -.45, 0], .032, .026, 6);
    f.oval(0xd9cfb4, [0, 0, 0], [.048, .048, .048]);
    return;
  }
  const plate = plated.includes(type);
  const cloth = type === 'ww2British' ? 0x7a6b48 : type === 'ww2German' ? 0x525e56 : type === 'cowboy' ? 0x3b4d70 : type === 'ninja' ? ink : type === 'troll' ? 0x4b7838 : p.cloth;
  const boot = type === 'spearman' ? p.paint : plate ? steel : type === 'spartan' ? bronze : type === 'ww2German' ? ink : brown;
  if (!shin) {
    f.rings([plate ? iron : p.dark, plate ? steel : cloth], [[-.473, .077, .073], [-.33, .089, .094], [.022, .114, .116]], 8);
    return;
  }
  f.oval(p.dark, [0, 0, 0], [.093, .092, .09]);
  f.rings([p.dark, boot, boot, plate ? gold : p.dark], [[-.449, .073, .065], [-.302, .078, .08], [-.145, .104, .095], [-.072, .112, .118], [-.041, .104, .1]], 7);
  if (type === 'spearman' || plate || type === 'legionary' || type === 'samurai') {
    f.hoop(gold, [0, -.008, .09], .089, .016, [1, 1.12, 1], undefined, 9);
    f.oval(plate ? steel : p.paint, [0, -.008, .089], [.089, .1, .051], undefined, 9);
    if (plate || type === 'samurai') f.box(gold, [0, -.245, .081], [.021, .197, .017], [.073, 0, 0]);
  } else {
    for (const y of [-.126, -.292]) f.rod(type === 'spartan' ? gold : leather, [0, y, 0], [0, y + .032, 0], y < -.2 ? .091 : .115);
  }
}

export const lengths = { thigh: .451, shin: .45, upper: .341, lower: .34 };

export function createModel(type: UnitType, team: Team) {
  const spec = UNIT_SPECS[type];
  const p = palettes[team];
  const root = new THREE.Group();
  root.scale.setScalar(spec.scale);

  // Build optional articulated Mount (Horse / War Elephant / Dragon) or Ancient Siege Weapon!
  let mount: MountRig | null = null;
  let siege: SiegeRig | null = null;
  if (spec.mount === 'horse') mount = buildHorse(root, team, type === 'cavalry' || type === 'hussar' || type === 'cataphract' || type === 'mongol');
  else if (spec.mount === 'elephant') mount = buildElephant(root, team);
  else if (spec.mount === 'dragon') mount = buildDragon(root, team);
  else if (spec.mount === 'bear' || spec.mount === 'lion' || spec.mount === 'sabertooth' || spec.mount === 'wolf') mount = buildBeast(root, spec.mount, team);
  if (spec.siege) siege = buildSiege(root, spec.siege, team);

  const siegePos = spec.siege === 'siegeTower' ? [0, 3.36, .25]
    : spec.siege === 'batteringRam' ? [0, 0, -1.52]
    : spec.siege ? [0, 0, -1.35]
    : null;
  const riderBase = branch(
    root,
    siegePos ? siegePos[0] : 0,
    mount ? mount.riderY : siegePos ? siegePos[1] : 0,
    mount ? mount.riderZ : siegePos ? siegePos[2] : 0,
  );
  const body = branch(riderBase);
  if (isBeastMount(spec.mount)) body.visible = false; // Pure 3D Wild Beast / Dragon rig!
  const hips = branch(body, 0, 1.022);
  const spine = branch(hips, 0, .082);
  const neck = branch(spine, 0, .565);
  const head = branch(neck, 0, .063);
  const id = `${team}:${type}`;
  part(hips, 'waist', `${id}:belt`, f => waist(f, type, p));
  part(spine, 'torso', `${id}:chest`, f => chest(f, type, p));
  part(neck, 'head', `${id}:neck`, f => f.rod(type === 'skeleton' || type === 'reaper' ? 0xd9cfb4 : skinTone(type, p), [0, -.063, 0], [0, .132, 0], .089, .104));
  part(head, 'head', `${id}:helm`, f => helmet(f, type, p));
  const tuft = branch(head, 0, .394, -.007);
  if (type === 'knight' || type === 'cavalry') part(tuft, 'head', `${team}:feather`, f => plume(f, p));
  const cape = branch(spine, 0, .51, -.112);
  if (['knight', 'cavalry', 'hussar', 'cataphract', 'templar', 'spartan', 'chieftain', 'musketeer', 'viking', 'samurai', 'wizard', 'witch', 'vampire', 'elf', 'cowboy', 'king', 'paladin', 'valkyrie', 'pharaoh', 'reaper', 'general', 'janissary', 'rajput', 'cossack', 'landsknecht', 'napoleonic', 'immortal', 'phalanx', 'varangian', 'carthaginian', 'assyrian', 'assassin', 'plagueDoctor', 'ronin', 'thief', 'wukong', 'thor', 'anubis', 'titan'].includes(type)) {
    part(cape, 'torso', `${id}:cape`, f => {
      const c = type === 'chieftain' || type === 'hussar' ? fur : type === 'cowboy' ? leather : type === 'vampire' || type === 'reaper' ? 0x161220 : type === 'witch' ? 0x221536 : type === 'elf' ? 0x215c3a : type === 'paladin' || type === 'valkyrie' || type === 'templar' ? ivory : p.cloth;
      const len = type === 'samurai' ? .52 : type === 'king' || type === 'reaper' ? 1.02 : .892;
      for (let i = 0; i < 8; i++) {
        const pt = (k: number, v: number): V3 => [(k - 4) * (.061 + v * .016), -len * v, -.039 - v * .154 - (k % 2) * .039];
        f.quad(c, pt(i, 0), pt(i + 1, 0), pt(i + 1, .963), pt(i, .963));
        f.quad(type === 'vampire' ? 0xb51832 : type === 'king' ? ivory : gold, pt(i, .963), pt(i + 1, .963), pt(i + 1, 1), pt(i, 1));
      }
    });
  }

  // Articulated Back Wings for Valkyrie (feathered), Demon Lord (crimson bat wings), and Polish Winged Hussar (tall curved eagle-feather frames)!
  let wings: [THREE.Group, THREE.Group] | null = null;
  if (type === 'valkyrie' || type === 'demon' || type === 'hussar' || type === 'garuda') {
    const isDemon = type === 'demon';
    const isHussar = type === 'hussar';
    const isGaruda = type === 'garuda';
    wings = ribs.map(s => {
      const wg = branch(spine, s * .14, .44, -.16);
      part(wg, 'torso', `${type}:wing:${s}`, f => {
        if (isGaruda) {
          // Radiant golden solar eagle wings!
          f.rod(gold, [0, 0, 0], [s * .52, .48, -.16], .055, .028, 6);
          f.plate(0xffcf40, [[0, 0], [s * .52, .48], [s * 1.15, .36], [s * .95, -.08], [s * .45, -.28], [0, -.18]], [0, 0, -.14], .028);
          f.plate(0xe04824, [[s * .22, -.05], [s * .92, .22], [s * .78, -.12], [s * .28, -.22]], [0, 0, -.16], .02);
        } else if (isHussar) {
          // Iconic tall wooden curved Polish Winged Hussar wing frames lined with soaring white eagle feathers!
          f.path(0x5a321e, [[0, -.12, -.04], [s * .08, .28, -.16], [s * .14, .76, -.12], [s * .06, 1.24, .18]], .036);
          for (let i = 0; i < 9; i++) {
            const t = i / 8;
            const y = -.04 + t * 1.18;
            const z = -.12 - Math.sin(t * PI * .7) * .06 + (t > .6 ? (t - .6) * .72 : 0);
            const x = s * (.06 + Math.sin(t * PI * .8) * .08);
            f.oval(ivory, [x, y, z - .18], [.024, .052, .22], [0, s * .08, 0]);
          }
        } else if (isDemon) {
          f.rod(0x220c10, [0, 0, 0], [s * .55, .48, -.16], .042, .024, 6);
          f.rod(0x220c10, [s * .55, .48, -.16], [s * 1.1, .28, -.28], .024, .01, 5);
          f.plate(0x9e1622, [[0, 0], [s * .55, .48], [s * 1.1, .28], [s * .85, -.24], [s * .38, -.35], [0, -.25]], [0, 0, -.16], .022);
        } else {
          f.plate(0xf6f9ff, [[0, 0], [s * .48, .44], [s * .95, .28], [s * .76, -.12], [s * .45, -.38], [0, -.28]], [0, 0, -.12], .024);
          f.plate(gold, [[0, .02], [s * .44, .38], [s * .76, .22], [s * .32, .1]], [0, 0, -.09], .018);
        }
      });
      return wg;
    }) as [THREE.Group, THREE.Group];
  }

  const eyes = branch(head, 0, .131, type === 'knight' || type === 'cavalry' ? .188 : type === 'minotaur' ? .19 : .144);
  const pupils = branch(eyes);
  if (type !== 'alien' && type !== 'cyborg') {
    const eyeCol = type === 'skeleton' || type === 'reaper' ? 0x101824 : type === 'vampire' || type === 'werewolf' ? 0xff3b3b : type === 'demon' ? 0xffd226 : type === 'zombie' ? 0xd9e892 : 0xfffcf5;
    const pupilCol = type === 'skeleton' || type === 'reaper' ? 0x45f0ff : type === 'vampire' ? 0x52000e : type === 'demon' ? 0xff3b08 : type === 'zombie' ? 0x4a5926 : 0x0a1641;
    part(eyes, 'head', `eyes:${type}`, f => {
      for (const s of ribs) f.oval(eyeCol, [s * .065, 0, 0], [.047, .048, .045], undefined, 16);
    });
    part(pupils, 'head', `pupils:${type}`, f => {
      for (const s of ribs) {
        f.oval(pupilCol, [s * .065, 0, .043], [.021, .022, .01], undefined, 12);
        f.oval(0xffffff, [s * .065 + .006, .009, .052], [.005, .005, .003]);
      }
    });
  }

  function pair(side: Side) {
    const s = sign(side);
    const shoulder = branch(spine, s * .27, .469);
    const elbow = branch(shoulder, 0, -lengths.upper);
    const hand = branch(elbow, 0, -lengths.lower);
    const hip = branch(hips, s * .11, -.033);
    const knee = branch(hip, 0, -lengths.thigh);
    const foot = branch(knee, 0, -lengths.shin);
    const plate = plated.includes(type);
    part(shoulder, `arm${side}`, `${id}:sleeve:${side}`, f => upperArm(f, type, p, s));
    part(elbow, `fore${side}`, `${id}:bracer`, f => bracer(f, type, p));
    part(hand, `fore${side}`, `hand:${type}:${plate}:${side}`, f => {
      const hcol = type === 'skeleton' || type === 'reaper' ? 0xe9e1cb : plate ? steel : leather;
      f.oval(hcol, [0, 0, 0], [.083, .094, .093], undefined, 7);
      f.gem(plate ? iron : hcol, [-s * .044, .03, .033], [.053, .056, .056]);
      f.gem(plate ? steel : type === 'skeleton' || type === 'reaper' ? 0xd9cfb4 : 0xb15a3c, [0, -.015, .043], [.079, .07, .057]);
    });
    part(hip, `leg${side}`, `${id}:leg`, f => leg(f, type, p, false));
    part(knee, `shin${side}`, `${id}:boot`, f => leg(f, type, p, true));
    part(foot, `shin${side}`, `${id}:shoe`, f => {
      const c = type === 'skeleton' || type === 'reaper' ? 0xd9cfb4 : plate ? steel : type === 'spearman' ? p.paint : leather;
      f.rings([plate ? mail : type === 'spearman' ? p.dark : brown, c, c], [
        [-.09, .104, .182, 0, .081], [-.045, .104, .182, 0, .081], [.018, .091, .126, 0, .033], [.093, .077, .078],
      ], 8, PI / 8);
    });
    return { shoulder, elbow, hand, hip, knee, foot };
  }
  const L = pair('L'), R = pair('R');
  const gear = spec.gear, weapon: Weapon = WEAPONS[gear];
  const isBow = gear === 'bow' || gear === 'elvenBow' || gear === 'palmBow' || gear === 'boneBow' || gear === 'gorgonBow' || gear === 'towerBow';
  const main = makeWeapon(isBow ? L.hand : R.hand, gear);
  const off = spec.shield ? makeShield(L.hand, team, type) : (gear === 'twin' || gear === 'claws' || gear === 'zombieClaws') ? makeWeapon(L.hand, gear) : null;
  const backup = spec.sidearm ? makeWeapon(R.hand, spec.sidearm) : null;
  if (backup) backup.visible = false;
  const pilum = type === 'legionary' ? missile(R.hand, 'pilum', team) : type === 'ninja' ? missile(R.hand, 'shuriken', team) : null;
  if (pilum) pilum.visible = false;
  const needsAmmo = weapon.projectile === 'arrow' || weapon.projectile === 'bolt';
  const ammo = needsAmmo && weapon.projectile ? missile(main, weapon.projectile, team) : null;
  const strings = ammo ? ribs.map(() => part(main, 'string', 'string', f => f.rod(ivory, [0, -.5, 0], [0, .5, 0], .005, .005, 4))) : [];
  return { root, riderBase, body, hips, spine, neck, head, eyes, pupils, tuft, cape, wings, L, R, main, off, backup, pilum, ammo, strings, mount, siege };
}

export type Model = ReturnType<typeof createModel>;