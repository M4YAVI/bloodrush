import * as THREE from 'three';
import { branch, bronze, brown, gold, iron, ivory, leather, mail, pale, palettes, part, silver, steel, tan, type Forge, type V3, type V2, type Palette, ink } from './forge';
import { WEAPONS, type Gear, type Projectile, type Team, type UnitType } from './units';

const PI = Math.PI;
const wood = 0x975035;
const sides = [-1, 1];

function diamond(f: Forge, y: number, w: number, z: number, c: number, h = w) {
  f.plate(c, [[0, -h], [w, 0], [0, h], [-w, 0]], [0, y, z], .016);
}

function point(f: Forge, y: number, length: number, width: number, rich = false) {
  f.rings([iron, rich ? gold : steel, silver], [[y - .122, .033, .033], [y, .026, .026], [y + length * .16, width, width * .56], [y + length, .001, .001]], 4);
  f.rod(rich ? pale : silver, [0, y - .088, 0], [0, y - .06, 0], .043);
}

function blade(f: Forge, gear: Gear) {
  const katana = gear === 'katana' || gear === 'ninjato';
  const small = gear === 'knife';
  const rapier = gear === 'rapier';
  const hell = gear === 'hellBlade';
  const royal = gear === 'royalSword' || gear === 'zweihander';
  const curved = gear === 'bloodBlade' || gear === 'scimitar' || gear === 'mongolSabre' || gear === 'cutlass' || gear === 'khopesh' || gear === 'talwar' || gear === 'shashka';
  const end = WEAPONS[gear].tip;
  const low = katana || royal || hell ? -.26 : -.132;
  const w = small || rapier ? .033 : hell ? .096 : royal ? .078 : gear === 'gladius' ? .072 : curved ? .064 : .056;
  f.rod(gear === 'ninjato' || hell ? ink : brown, [0, low, 0], [0, .144, 0], hell || royal ? .038 : .031);
  for (let i = low; i < .11; i += .047) f.rod(katana || royal ? gold : hell ? 0xff4c1a : leather, [0, i, 0], [0, i + .016, 0], hell || royal ? .04 : .033);
  f.rod(hell ? 0xff5a1f : gold, [0, low - .037, 0], [0, low, 0], .038, .042);
  if (katana) {
    f.rod(gear === 'ninjato' ? iron : gold, [0, .09, 0], [0, .129, 0], .104, .109, 10);
    f.rod(ink, [0, .104, 0], [0, .12, 0], .111, .11, 10);
  } else {
    f.gem(gear === 'gladius' ? leather : gear === 'bloodBlade' || hell ? 0xff2b1f : gold, [0, low - .024, 0], [.068, .068, .068]);
    if (rapier || gear === 'bloodBlade' || gear === 'cutlass') {
      f.oval(gold, [0, .123, 0], [.125, .069, .118]);
      f.path(gear === 'bloodBlade' ? 0x8f1227 : bronze, [[0, -.118, 0], [.121, -.098, 0], [.158, .112, 0], [.063, .135, 0]], .015);
    }
    const g = small ? .089 : hell ? .24 : royal ? .22 : gear === 'gladius' ? .113 : .166;
    f.plate(gear === 'scimitar' ? ivory : hell ? 0x2a1418 : gold, [[-g, -.064], [-g, -.011], [0, .026], [g, -.011], [g, -.064], [0, -.028]], [0, .128, 0], .054, undefined, .008);
    diamond(f, .114, .048, .044, gear === 'bloodBlade' || hell ? 0xff3b1f : royal ? 0x2bc4ff : ink);
  }
  const tip = katana ? .091 : small ? .127 : .181;
  const bend = (t: number) => gear === 'khopesh' ? (t < .45 ? 0 : Math.sin((t - .45) * 3.1) * .28) : gear === 'katana' ? t * t * .139 : curved ? t * t * .21 : 0;
  const count = gear === 'katana' || curved ? 7 : 1;
  const edge = (i: number) => {
    const t = i / count;
    const x = bend(t);
    const y = .128 + t * (end - .128 - tip);
    const a = w * (1 - t * .22);
    return [[x - a, y, 0], [x, y, .027], [x + a, y, 0], [x, y, -.027]] as V3[];
  };
  for (let i = 0; i <= count; i++) {
    const a = edge(i), b = edge(i + 1);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      const c = hell ? (k % 2 ? 0x261014 : 0xff5a14) : gear === 'khopesh' ? (k % 2 ? bronze : gold) : gear === 'bloodBlade' ? (k % 2 ? 0xb51b34 : 0xff6270) : gear === 'scimitar' ? (k % 2 ? 0x8a7d72 : 0xbdb1a0) : gear === 'ninjato' ? (k % 2 ? iron : silver) : (k % 2 ? steel : 0xeef8ff);
      if (i === count) f.tri(c, a[k], a[j], [bend(1.2), end, 0]);
      else f.quad(c, a[k], a[j], b[j], b[k]);
    }
  }
  if (!small && !katana && !rapier && !curved && !hell) f.box(royal ? gold : iron, [0, .504, 0], [.016, (end - .34) * .79, .058]);
  // Parrying hooks (Parierhaken) for Renaissance Landsknecht Zweihänder!
  if (gear === 'zweihander') {
    for (const s of sides) f.rod(steel, [s * .06, .42, 0], [s * .16, .52, 0], .02, .006, 5);
  }
}

function axe(f: Forge, gear: Gear) {
  const long = gear === 'dane' || gear === 'halberd' || gear === 'labrys' || gear === 'holyHammer';
  const hammer = gear === 'maul' || gear === 'holyHammer';
  const double = gear === 'labrys' || gear === 'dwarfAxe';
  const y = gear === 'halberd' ? 1.104 : WEAPONS[gear].tip - .13;
  const r = long || hammer ? .041 : .031;
  const low = long || hammer ? -.28 : -.19;
  f.rod(gear === 'holyHammer' ? ivory : wood, [0, low, 0], [0, y + .065, 0], r);
  f.rod(brown, [0, low + .02, 0], [0, .139, 0], r + .007);
  for (const h of [low, .123, y - .23, y - .19, y + .06]) f.rod(h > .23 || gear === 'holyHammer' ? gold : bronze, [0, h, 0], [0, h + .024, 0], r + .011);
  if (hammer) {
    const holy = gear === 'holyHammer';
    f.box(holy ? gold : iron, [0, y, 0], [.469, .242, .211]);
    f.box(holy ? 0xffdf4a : bronze, [0, y, 0], [.597, .08, .226]);
    for (const s of sides) {
      f.rod(holy ? silver : steel, [s * .22, y, 0], [s * .298, y, 0], .133, .183, 8);
      f.rod(holy ? gold : iron, [s * .298, y, 0], [s * .324, y, 0], .183, .17, 8);
      f.box(gold, [s * .171, y, 0], [.038, .258, .233]);
    }
    f.rod(holy ? 0xffdf4a : silver, [0, y + .092, 0], [0, y + .251, 0], .075, .002, 4);
    diamond(f, y, .113, .121, holy ? 0xfff5b0 : gold);
    diamond(f, y, .062, .14, holy ? 0x35c8ff : ink);
    return;
  }
  const size = gear === 'labrys' ? 1.18 : long ? 1 : gear === 'twin' ? .63 : .85;
  const drawHead = (dir: number) => {
    const plate = (color: number, pts: V2[], depth: number) =>
      f.plate(color, pts.map(([x, dy]) => [x * size * dir, dy * size]), [0, y, 0], depth, undefined, .007);
    plate(silver, [[0, .071], [.308, .207], [.369, .048], [.361, -.117], [.278, -.286], [.103, -.067], [0, -.047]], .042);
    plate(steel, [[0, .078], [.287, .178], [.321, .046], [.314, -.099], [.265, -.225], [.115, -.049], [0, -.044]], .060);
    plate(gear === 'dwarfAxe' ? gold : iron, [[0, .044], [.218, .116], [.248, .011], [.212, -.111], [.091, -.031], [0, -.031]], .073);
  };
  drawHead(1);
  if (double) drawHead(-1);
  f.box(iron, [double ? 0 : -.025, y, 0], [.159, .157, .115]);
  f.box(gold, [0, y, 0], [.045, .17, .127]);
  if (gear === 'halberd') {
    point(f, y + .057, .295, .06);
    f.rod(steel, [-.032, y, 0], [-.226, y - .105, 0], .077, 0, 5);
    f.rod(iron, [0, y - .47, 0], [0, y - .248, 0], .046);
  }
}

function bow(f: Forge, crossbow: boolean, elven = false) {
  const span = crossbow ? .52 : elven ? .82 : .738;
  for (const s of sides) {
    const pts: V3[] = [[0, 0, 0], [0, .27 * span * s, .041], [0, .62 * span * s, .008], [0, .94 * span * s, -.175], [0, span * s, -.154]];
    const place = (a: V3): V3 => crossbow ? [a[1], 0, a[2] + .59] : a;
    for (let k = 0; k < pts.length - 1; k++) f.rod(k === 3 || elven ? gold : crossbow ? iron : wood, place(pts[k]), place(pts[k + 1]), .032 - k * .003, .029 - k * .003);
    if (!crossbow) f.rod(elven ? 0x36e6a8 : gold, [0, s * .122, .011], [0, s * .157, .015], .037);
  }
  if (crossbow) {
    f.box(leather, [0, -.048, .221], [.092, .103, .991]);
    f.box(mail, [0, .013, .22], [.064, .024, .994]);
    f.box(iron, [0, -.114, .106], [.032, .107, .047], [-.33, 0, 0]);
    for (const z of [-.219, .121, .57]) f.box(gold, [0, -.04, z], [.109, .121, .053]);
    f.hoop(steel, [0, -.054, .752], .075, .014, [1, 1.48, 1], [PI / 2, 0, 0], 7);
  } else f.rod(elven ? ivory : brown, [0, -.136, .013], [0, .136, .013], .034);
}

function rifle(f: Forge, style: 'musket' | 'enfield' | 'm1Garand' | 'mp40' | 'plasmaRifle' | 'revolver' | 'officerPistol' | 'laserCannon' | 'jezail' | 'charleville') {
  if (style === 'revolver' || style === 'officerPistol') {
    f.box(style === 'officerPistol' ? ink : brown, [0, -.06, -.08], [.046, .15, .07], [.3, 0, 0]);
    f.box(style === 'officerPistol' ? steel : iron, [0, .05, .04], [.052, .085, .18]);
    if (style === 'revolver') f.rod(steel, [0, .055, -.01], [0, .055, .1], .042, .042, 8);
    f.rod(iron, [0, .08, .08], [0, .08, .38], .022, .02, 8);
    f.hoop(gold, [0, -.005, .05], .038, .009, [1, 1, 1], [0, PI / 2, 0], 7);
    return;
  }
  if (style === 'plasmaRifle' || style === 'laserCannon') {
    const redCore = style === 'laserCannon';
    f.box(redCore ? 0x3b4859 : 0x283546, [0, .04, .18], [.115, .15, .86]);
    f.box(0x162230, [0, -.02, -.24], [.075, .13, .24]);
    f.rod(redCore ? 0xff263b : 0x52ff4a, [0, .07, .2], [0, .07, .88], .042, .03, 8);
    for (const z of [.24, .4, .56, .72]) f.hoop(redCore ? 0xff808c : 0x98ff6e, [0, .07, z], .058, .012, [1, 1, 1], undefined, 8);
    f.gem(redCore ? 0xff3b4e : 0x7bff66, [0, .14, .15], [.038, .045, .095]);
    return;
  }
  if (style === 'mp40') {
    f.box(ink, [0, .05, .05], [.075, .095, .52]);
    f.rod(iron, [0, .07, .28], [0, .07, .74], .024, .021, 8);
    f.box(ink, [0, -.12, .22], [.042, .26, .052], [.08, 0, 0]);
    f.box(brown, [0, -.06, -.12], [.05, .14, .07], [.25, 0, 0]);
    f.rod(steel, [0, .05, -.15], [0, .04, -.36], .014);
    return;
  }
  if (style === 'enfield' || style === 'm1Garand') {
    const stockCol = style === 'm1Garand' ? 0x854925 : 0x7a4326;
    f.plate(stockCol, [[-.36, -.1], [-.36, .06], [-.1, .05], [.72, .045], [.72, -.005], [.06, -.02], [-.14, -.025]], [0, .035, 0], .072, [0, -PI / 2, 0], .008);
    f.rod(iron, [0, .095, -.05], [0, .095, .94], .032, .026, 8);
    f.box(iron, [0, -.01, .16], [.048, .08, .12]);
    for (const z of [.22, .56, .74]) f.rod(style === 'm1Garand' ? iron : bronze, [0, .08, z], [0, .08, z + .035], .042);
    f.box(style === 'm1Garand' ? iron : bronze, [0, .01, -.35], [.08, .17, .03]);
    return;
  }
  if (style === 'jezail') {
    // Iconic curved ivory-inlaid Ottoman / jezail musket barrel
    f.plate(0x52301a, [[-.44, -.16], [-.44, .03], [-.14, .06], [.16, .05], [1.05, .03], [1.05, -.01], [.16, -.02], [-.14, -.04]], [0, .035, 0], .068, [0, -PI / 2, 0], .008);
    f.rod(steel, [0, .105, -.06], [0, .105, 1.24], .034, .026, 10);
    for (const z of [.16, .48, .82, 1.12]) f.rod(gold, [0, .1, z], [0, .1, z + .035], .042);
    f.box(ivory, [0, .02, -.34], [.076, .12, .09]);
    return;
  }
  if (style === 'charleville') {
    // Napoleonic Old Guard flintlock musket with gleaming socket bayonet
    f.plate(0x6e3d21, [[-.38, -.11], [-.38, .06], [-.12, .05], [.94, .04], [.94, -.01], [.12, -.02], [-.12, -.025]], [0, .036, 0], .074, [0, -PI / 2, 0], .009);
    f.rod(steel, [0, .11, -.06], [0, .11, 1.14], .038, .031, 10);
    for (const z of [.18, .55, .88]) f.rod(steel, [0, .105, z], [0, .105, z + .038], .046);
    // Long triangular bayonet!
    f.rod(silver, [0, .12, 1.1], [0, .12, 1.48], .018, .003, 4);
    f.box(gold, [0, .015, -.37], [.095, .18, .032]);
    return;
  }
  // Classic matchlock musket
  f.plate(wood, [[-.35, -.111], [-.35, .068], [-.106, .054], [.136, .047], [.813, .038], [.813, -.012], [.17, -.029], [.04, -.004], [-.141, -.025]], [0, .036, 0], .076, [0, -PI / 2, 0], .009);
  f.rod(iron, [0, .112, -.076], [0, .112, 1.011], .042, .034, 10);
  for (const z of [.12, .51, .787, .953]) f.rod(z === .953 ? steel : bronze, [0, .101, z], [0, .101, z + .037], .05);
  f.hoop(gold, [0, .002, .116], .063, .012, [1.2, .71, 1], [0, -PI / 2, 0]);
  f.box(gold, [0, .004, .116], [.018, .056, .014]);
  f.rod(bronze, [-.046, .075, 0], [-.046, .208, -.034], .017);
  f.box(iron, [-.046, .189, -.021], [.025, .047, .083]);
  f.box(gold, [0, .017, -.348], [.104, .203, .035]);
}

function magicStaff(f: Forge, fire: boolean) {
  f.rod(fire ? 0x6b3a24 : 0x261a33, [0, -.75, 0], [0, 1.15, 0], .032, .026, 7);
  for (const y of [-.2, .35, .88]) f.rod(fire ? gold : 0x8d40e0, [0, y, 0], [0, y + .04, 0], .038);
  if (fire) {
    f.hoop(gold, [0, 1.28, 0], .14, .022, [1, 1.15, 1], undefined, 10);
    f.gem(0xff761a, [0, 1.28, 0], [.095, .115, .095], undefined, 1);
    f.gem(0xffe952, [0, 1.28, 0], [.06, .07, .06]);
  } else {
    f.path(0x261a33, [[0, 1.12, 0], [.09, 1.24, .03], [.02, 1.38, -.02], [-.1, 1.32, .02]], .025);
    f.gem(0xc83bff, [0, 1.27, 0], [.088, .11, .088], undefined, 1);
    f.gem(0xff9cff, [0, 1.27, 0], [.048, .062, .048]);
  }
}

export function drawWeapon(f: Forge, gear: Gear) {
  switch (gear) {
    case 'spear':
    case 'dory':
    case 'valkyrieSpear':
    case 'immortalSpear':
    case 'iklwa': {
      const shortIklwa = gear === 'iklwa';
      const ornate = gear === 'dory' || gear === 'valkyrieSpear' || gear === 'immortalSpear';
      f.rod(gear === 'valkyrieSpear' ? gold : ornate ? tan : wood, [0, shortIklwa ? -.35 : -1.022, 0], [0, shortIklwa ? .65 : 1.131, 0], .031, .028, 8);
      if (gear === 'immortalSpear') {
        f.gem(gold, [0, -1.04, 0], [.062, .068, .062]); // Classic golden pomegranate counterweight!
      } else {
        f.rod(iron, [0, shortIklwa ? -.38 : -1.024, 0], [0, shortIklwa ? -.3 : -.937, 0], .027, .036);
        f.rod(gold, [0, shortIklwa ? -.32 : -.95, 0], [0, shortIklwa ? -.29 : -.927, 0], .037);
      }
      f.rod(brown, [0, shortIklwa ? .38 : .741, 0], [0, shortIklwa ? .62 : 1.089, 0], .036);
      for (const y of shortIklwa ? [.38, .58] : [.739, 1.002, 1.059]) f.rod(ornate ? gold : leather, [0, y, 0], [0, y + .041, 0], .047);
      if (gear === 'valkyrieSpear') {
        for (const s of sides) f.plate(0xf6f9ff, [[0, 1.06], [s * .16, 1.15], [s * .22, 1.04], [0, .94]], [0, 0, 0], .018);
      } else if (ornate) {
        f.path(gear === 'immortalSpear' ? gold : 0xb9282a, [[0, .979, 0], [-.116, .897, .042], [-.245, .908, .082], [-.281, .85, .08]], .033);
      } else if (!shortIklwa) {
        f.path(0x773329, [[-.025, 1.061, 0], [-.068, .823, 0], [-.061, .76, 0], [-.036, .731, 0], [.013, .752, 0], [.058, .872, 0], [.019, 1.01, 0]], .018);
      }
      point(f, shortIklwa ? .65 : 1.112, shortIklwa ? .39 : ornate ? .34 : .321, shortIklwa ? .085 : .072, ornate);
      return;
    }
    case 'taiaha':
    case 'boStaff': {
      const isBo = gear === 'boStaff';
      f.rod(isBo ? 0x6e4226 : 0x452619, [0, -.95, 0], [0, 1.18, 0], .032, .03, 8);
      if (isBo) {
        for (const y of [-.95, 1.08]) f.rod(steel, [0, y, 0], [0, y + .12, 0], .036, .036, 8);
        for (const y of [-.3, 0, .3]) f.rod(gold, [0, y, 0], [0, y + .04, 0], .036);
      } else {
        // Carved paddle end & crimson feather tuft for Maori Taiaha
        f.plate(0x5a3220, [[-.068, 1.08], [.068, 1.08], [.082, 1.38], [0, 1.48], [-.082, 1.38]], [0, 0, 0], .028, undefined, .006);
        f.rod(0xba232e, [0, .92, 0], [0, 1.05, 0], .055, .042, 8);
        f.gem(0x28b88c, [0, 1.08, .022], [.024, .03, .016]);
      }
      return;
    }
    case 'jiHalberd': {
      // Qin Dynasty bronze Ji halberd (spear tip + side dagger blade)
      f.rod(0x5d3926, [0, -1.0, 0], [0, 1.18, 0], .032, .028, 8);
      point(f, 1.14, .38, .062, true);
      f.plate(bronze, [[0, 1.08], [.34, 1.02], [.38, .92], [0, .96]], [0, 0, 0], .024, undefined, .005);
      f.rod(gold, [0, .92, 0], [0, 1.12, 0], .042);
      return;
    }
    case 'handGrenade': {
      // Cast-iron black-powder grenade with sizzling lit fuse!
      f.gem(ink, [0, .14, .06], [.11, .11, .11], undefined, 1);
      f.rod(bronze, [0, .23, .06], [0, .29, .06], .032, .028, 6);
      f.gem(0xff7718, [0, .34, .06], [.045, .065, .045]);
      f.gem(0xfff08a, [0, .35, .06], [.026, .04, .026]);
      return;
    }
    case 'trident':
    case 'pitchfork': {
      const farm = gear === 'pitchfork';
      f.rod(farm ? wood : bronze, [0, -.95, 0], [0, 1.04, 0], .028, .026, 8);
      f.box(farm ? iron : gold, [0, 1.04, 0], [.32, .048, .04]);
      point(f, 1.06, .34, farm ? .028 : .048, !farm);
      for (const s of sides) {
        f.rod(farm ? iron : gold, [s * .14, 1.04, 0], [s * .14, 1.38, 0], farm ? .018 : .024, .003, 5);
      }
      return;
    }
    case 'scythe': {
      // Towering Grim Reaper curved death scythe
      f.rod(0x221b20, [0, -.9, 0], [0, 1.48, 0], .032, .026, 7);
      f.rod(silver, [0, 1.36, 0], [0, 1.48, 0], .042);
      f.plate(silver, [[0, 1.48], [.28, 1.5], [.62, 1.38], [.86, 1.06], [.64, 1.24], [.32, 1.35], [0, 1.36]], [0, 0, 0], .026, undefined, .006);
      f.plate(steel, [[.05, 1.45], [.3, 1.46], [.58, 1.35], [.76, 1.12], [.55, 1.27], [.28, 1.37], [.05, 1.38]], [0, 0, 0], .034);
      f.gem(0x45f0ff, [0, 1.42, .035], [.035, .035, .02]);
      return;
    }
    case 'lance': {
      f.rod(wood, [0, -.45, 0], [0, 1.85, 0], .062, .018, 10);
      f.rod(gold, [0, -.12, 0], [0, .22, 0], .145, .072, 10);
      for (let i = 0; i < 6; i++) f.rod(i % 2 ? ivory : gold, [0, .3 + i * .22, 0], [0, .42 + i * .22, 0], .056 - i * .005);
      point(f, 1.75, .28, .055, true);
      return;
    }
    case 'tusk': {
      // Mahout spear/goad (the war elephant itself also bears colossal tusks!)
      f.rod(gold, [0, -.3, 0], [0, 1.35, 0], .03, .025, 8);
      point(f, 1.35, .36, .065, true);
      return;
    }
    case 'club':
    case 'stoneClub': {
      // Spiked tree club for Troll / colossal boulder war-club for Giant
      const giant = gear === 'stoneClub';
      f.rod(0x5a3622, [0, -.25, 0], [0, giant ? 1.55 : 1.3, 0], .055, giant ? .11 : .145, 8);
      if (giant) {
        f.gem(0x6e7378, [0, 1.38, 0], [.26, .32, .25], undefined, 1);
        f.rod(leather, [0, 1.05, 0], [0, 1.15, 0], .12, .12, 7);
      } else {
        for (let i = 0; i < 8; i++) {
          const a = i * PI / 4;
          const y = .65 + (i % 3) * .22;
          f.rod(iron, [Math.cos(a) * .1, y, Math.sin(a) * .1], [Math.cos(a) * .22, y + .04, Math.sin(a) * .22], .028, .003, 4);
        }
      }
      return;
    }
    case 'claws':
    case 'zombieClaws': {
      const col = gear === 'zombieClaws' ? 0x5c362c : ivory;
      for (const x of [-.065, 0, .065]) {
        f.rod(col, [x, .04, .04], [x * 1.1, .34, .18], .02, .003, 4);
      }
      return;
    }
    case 'dragonBreath': return;
    case 'staff': magicStaff(f, true); return;
    case 'hexStaff': magicStaff(f, false); return;
    case 'obsidian':
      f.rod(leather, [0, -.17, 0], [0, .389, 0], .032);
      f.plate(tan, [[-.047, .153], [-.09, .313], [-.09, 1.001], [.09, 1.001], [.09, .313], [.047, .153]], [0, 0, 0], .061, undefined, .011);
      for (const s of sides) for (let i = 0; i < 6; i++) {
        f.plate(ink, [[0, 0], [.068 * s, .015], [.049 * s, .112], [0, .103]], [s * .091, .316 + i * .114, 0], .019, undefined, .005);
      }
      for (let i = 0; i < 4; i++) diamond(f, .36 + i * .17, .059, .045, i % 2 ? gold : 0x036967);
      f.rod(0x058f89, [0, .1, 0], [0, .211, 0], .049);
      return;
    case 'twin': case 'viking': case 'dane': case 'halberd': case 'maul': case 'dwarfAxe': case 'labrys': case 'holyHammer':
      axe(f, gear); return;
    case 'bow': case 'crossbow': case 'elvenBow':
      bow(f, gear === 'crossbow', gear === 'elvenBow'); return;
    case 'musket': case 'enfield': case 'm1Garand': case 'mp40': case 'plasmaRifle': case 'revolver': case 'officerPistol': case 'laserCannon': case 'jezail': case 'charleville':
      rifle(f, gear); return;
    case 'catapultArm': case 'ballistaBow': case 'cannonBarrel':
    case 'trebuchetArm': case 'organVolley': case 'bombardBarrel': case 'mortarShell':
      // Operator's siege linstock / glowing ignition torch (NO giant sword!)
      f.rod(wood, [0, -.15, 0], [0, .62, 0], .024);
      f.rod(bronze, [0, .54, 0], [0, .62, 0], .034);
      f.gem(0xff7718, [0, .68, 0], [.06, .09, .06]);
      return;
    case 'hwachaRack': case 'beeRockets':
      // Long bamboo rocket-salvo igniter matchstick!
      f.rod(0x9c7432, [0, -.18, 0], [0, .82, 0], .018, .016, 6);
      f.gem(0xff4a14, [0, .86, 0], [.05, .075, .05]);
      f.gem(0xffdf40, [0, .86, 0], [.026, .042, .026]);
      return;
    case 'ramBeam':
      // Heavy timber siege mallet / push-lever (NOT a sword!)
      f.rod(wood, [0, -.22, 0], [0, .58, 0], .028, .026, 6);
      f.box(iron, [0, .62, 0], [.22, .12, .12]);
      return;
    case 'siphonNozzle':
      // Byzantine bronze siphon pump lever / flame wand!
      f.rod(bronze, [0, -.15, 0], [0, .66, 0], .026, .022, 7);
      f.oval(gold, [0, .7, 0], [.06, .06, .08]);
      f.gem(0xff6b1a, [0, .76, 0], [.045, .07, .045]);
      return;
    case 'towerBow':
      // Archer's bow held high atop the Siege Tower battlement!
      bow(f, false, false);
      return;
    case 'sarissa': {
      // Towering 18-foot Macedonian double-pointed pike
      f.rod(wood, [0, -.95, 0], [0, 1.98, 0], .028, .021, 7);
      f.rod(bronze, [0, -.98, 0], [0, -.82, 0], .032, .01, 6);
      f.plate(steel, [[-.044, 1.88], [0, 2.24], [.044, 1.88], [0, 1.96]], [0, 0, 0], .02);
      return;
    }
    case 'contus': {
      // Massive Parthian cataphract two-handed iron-tipped lance
      f.rod(wood, [0, -.75, 0], [0, 1.92, 0], .032, .02, 7);
      f.rod(gold, [0, -.12, 0], [0, .06, 0], .055, .045, 7);
      f.plate(steel, [[-.048, 1.82], [0, 2.18], [.048, 1.82]], [0, 0, 0], .024);
      return;
    }
    case 'falx': {
      // Feared inward-curved Dacian war-scythe
      f.rod(wood, [0, -.22, 0], [0, .78, 0], .03, .028, 7);
      f.plate(steel, [[-.028, .72], [.032, .72], [.068, 1.08], [.035, 1.38], [-.14, 1.56], [-.22, 1.48], [-.06, 1.28], [-.015, 1.02]], [0, 0, 0], .024);
      f.rod(bronze, [0, .7, 0], [0, .76, 0], .036, .036, 7);
      return;
    }
    case 'varangianAxe': {
      // Imperial gilded Byzantine Varangian Dane axe
      f.rod(wood, [0, -.28, 0], [0, 1.22, 0], .028, .025, 7);
      f.rod(gold, [0, 1.08, 0], [0, 1.18, 0], .036, .036, 7);
      f.plate(steel, [[0, 1.08], [.12, 1.06], [.34, 1.32], [.36, .92], [.12, 1.14], [0, 1.16]], [0, 0, 0], .028);
      f.plate(gold, [[.08, 1.12], [.28, 1.22], [.28, 1.02], [.08, 1.1]], [0, 0, .018], .01);
      f.plate(steel, [[-.03, 1.18], [0, 1.42], [.03, 1.18]], [0, 0, 0], .02);
      return;
    }
    case 'falcata': {
      // Celtiberian forward-curved hacking sword
      f.rod(leather, [0, -.12, 0], [0, .14, 0], .024, .024, 6);
      f.gem(gold, [0, -.14, 0], [.032, .032, .032]);
      f.plate(steel, [[-.028, .12], [.03, .12], [.072, .48], [.085, .74], [.01, .98], [-.045, .86], [-.022, .48]], [0, 0, 0], .022);
      return;
    }
    case 'kopis': {
      // Heavy Carthaginian / Greek downward-chopping curved sword
      f.rod(leather, [0, -.12, 0], [0, .14, 0], .025, .025, 6);
      f.gem(bronze, [0, -.14, 0], [.036, .032, .03]);
      f.plate(steel, [[-.026, .12], [.032, .12], [.068, .54], [.092, .84], [.025, 1.02], [-.035, .88], [-.018, .52]], [0, 0, 0], .024);
      return;
    }
    case 'kukri': {
      // Iconic inward-angled Nepalese Gurkha chopping blade
      f.rod(wood, [0, -.1, 0], [0, .14, 0], .024, .022, 6);
      f.rod(bronze, [0, .13, 0], [0, .16, 0], .03, .03, 6);
      f.plate(steel, [[-.02, .15], [.035, .15], [.075, .44], [.12, .68], [.045, .82], [.005, .62], [-.015, .36]], [0, 0, 0], .022);
      return;
    }
    case 'urumi': {
      // Coiling Wootz steel Kalaripayattu whip-sword
      f.rod(gold, [0, -.1, 0], [0, .14, 0], .028, .026, 6);
      f.box(gold, [0, .14, 0], [.12, .026, .04]);
      const pts: V3[] = [[0, .15, 0], [.12, .48, .06], [-.1, .82, -.04], [.14, 1.18, .05], [-.04, 1.54, 0]];
      for (let i = 1; i < pts.length; i++) f.rod(silver, pts[i - 1], pts[i], .018, .012, 5);
      f.plate(silver, [[-.08, 1.48], [-.02, 1.66], [.02, 1.52]], [0, 0, 0], .01);
      return;
    }
    case 'sagaris': {
      // Scythian armor-piercing single-headed war-axe
      f.rod(wood, [0, -.18, 0], [0, .86, 0], .026, .022, 7);
      f.plate(bronze, [[0, .74], [.22, .86], [.24, .68], [0, .78]], [0, 0, 0], .024);
      f.plate(steel, [[0, .74], [-.2, .78], [-.02, .82]], [0, 0, 0], .018);
      return;
    }
    case 'assyrianMace': {
      // Heavy bronze-spiked Mesopotamian siege mace
      f.rod(wood, [0, -.16, 0], [0, .82, 0], .03, .028, 7);
      f.gem(bronze, [0, .88, 0], [.105, .115, .105]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        f.rod(gold, [Math.cos(a) * .08, .88, Math.sin(a) * .08], [Math.cos(a) * .16, .88, Math.sin(a) * .16], .028, .006, 5);
      }
      return;
    }
    case 'celticSword': {
      // Nobleman's long iron Celtic decapitating sword
      f.rod(leather, [0, -.14, 0], [0, .14, 0], .024, .024, 6);
      f.box(bronze, [0, .14, 0], [.18, .036, .042]);
      f.gem(gold, [0, -.16, 0], [.038, .034, .038]);
      f.plate(steel, [[-.034, .16], [.034, .16], [.028, 1.08], [0, 1.2], [-.028, 1.08]], [0, 0, 0], .022);
      return;
    }
    case 'palmBow':
      // Towering 6-foot Nubian seasoned palm wood self-bow
      bow(f, false, false);
      return;
    case 'woodenClub': {
      // Heavy gnarled prehistoric oak/mammoth-thigh bone club with flint spikes
      f.rod(wood, [0, -.2, 0], [0, .58, 0], .032, .085, 8);
      f.gem(0x523721, [0, .62, 0], [.108, .125, .108], undefined, 1);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        f.rod(0x5a606a, [Math.cos(a) * .06, .58, Math.sin(a) * .06], [Math.cos(a) * .135, .61, Math.sin(a) * .135], .028, .004, 4);
      }
      return;
    }
    case 'flintSpear': {
      // Early-man wooden shaft with lashed jagged flint spearhead
      f.rod(wood, [0, -.42, 0], [0, 1.32, 0], .024, .022, 6);
      f.rod(leather, [0, 1.24, 0], [0, 1.34, 0], .034, .03, 6);
      f.plate(0x636972, [[-.048, 1.28], [0, 1.62], [.048, 1.28], [0, 1.36]], [0, 0, 0], .026);
      return;
    }
    case 'boneBow': {
      // Prehistoric curved rib-bone hunting bow
      f.rod(ivory, [0, -.68, -.08], [0, -.36, .04], .026, .022, 6);
      f.rod(ivory, [0, -.36, .04], [0, .36, .04], .022, .022, 6);
      f.rod(ivory, [0, .36, .04], [0, .68, -.08], .022, .026, 6);
      f.rod(leather, [0, -.08, .04], [0, .08, .04], .028, .028, 6);
      f.rod(0xcabca0, [0, -.68, -.08], [0, .68, -.08], .006, .006, 4);
      return;
    }
    case 'slingStone': {
      // Woven leather shepherd/hunter sling holding a smooth river stone
      f.rod(leather, [0, -.08, 0], [0, .42, .08], .01, .01, 4);
      f.rod(leather, [0, -.08, 0], [0, .42, -.08], .01, .01, 4);
      f.oval(leather, [0, .46, 0], [.055, .028, .055]);
      f.gem(0x888f96, [0, .48, 0], [.05, .046, .05], undefined, 1);
      return;
    }
    case 'boneSpear': {
      // Agile tribal hunter's feathered bone-tipped throwing spear
      f.rod(0x8f6b3e, [0, -.38, 0], [0, 1.35, 0], .02, .018, 6);
      f.rod(0xe03232, [0, -.36, 0], [0, -.2, 0], .038, .014, 5);
      f.plate(ivory, [[-.038, 1.3], [0, 1.62], [.038, 1.3]], [0, 0, 0], .02);
      return;
    }
    case 'masaiSpear': {
      // Classic Maasai warrior spear: long narrow iron blade on short central wood grip + long iron butt-spike
      f.rod(iron, [0, -.58, 0], [0, .02, 0], .018, .012, 6);
      f.rod(wood, [0, .02, 0], [0, .58, 0], .024, .024, 6);
      f.plate(steel, [[-.028, .56], [0, 1.48], [.028, .56]], [0, 0, 0], .016);
      return;
    }
    case 'tomahawk': {
      // Apache swift war hatchet with eagle feathers tied beneath the head
      f.rod(wood, [0, -.16, 0], [0, .62, 0], .022, .02, 6);
      f.plate(steel, [[0, .48], [.22, .62], [.22, .4], [0, .54]], [0, 0, 0], .022);
      f.plate(steel, [[0, .5], [-.1, .53], [-.14, .5], [0, .54]], [0, 0, 0], .016);
      f.rod(0xd93838, [0, .4, -.04], [0, .2, -.12], .016, .006, 4);
      return;
    }
    case 'curvedDagger': {
      // Iconic ivory-handled stealth curved assassin dagger
      f.rod(ivory, [0, -.1, 0], [0, .14, 0], .022, .022, 6);
      f.box(gold, [0, .14, 0], [.14, .024, .03]);
      f.plate(steel, [[-.022, .14], [.024, .14], [.05, .44], [.02, .68], [-.022, .46]], [0, 0, 0], .016);
      return;
    }
    case 'stoneAxe': {
      // Heavy Paleolithic wooden haft with chunky lashed flint hand-axe head!
      f.rod(wood, [0, -.24, 0], [0, .72, 0], .032, .036, 7);
      f.rod(leather, [0, .54, 0], [0, .68, 0], .048, .048, 7);
      f.plate(0x636972, [[-.08, .54], [.14, .48], [.28, .66], [.12, .76], [-.08, .68]], [0, 0, 0], .048);
      return;
    }
    case 'boomerangBlade': {
      // Carved ochre & red painted Australian returning boomerang!
      f.plate(0xc46b28, [[-.04, -.04], [.04, -.04], [.28, .28], [.24, .34], [0, .06], [-.24, .34], [-.28, .28]], [0, 0, 0], .026);
      f.box(ivory, [0, .05, .016], [.12, .04, .01]);
      return;
    }
    case 'flamethrowerGun': {
      // Industrial steel & brass flamethrower nozzle with pilot blue/orange flame!
      f.rod(0x3a3e42, [0, -.12, 0], [0, .86, 0], .044, .036, 8);
      f.box(leather, [0, .08, -.08], [.08, .26, .1]);
      f.rod(gold, [0, .72, 0], [0, .94, 0], .055, .04, 8);
      f.gem(0xff8c1a, [0, .98, 0], [.05, .085, .05]);
      f.gem(0xfff08a, [0, .98, 0], [.026, .045, .026]);
      return;
    }
    case 'medKit': {
      // Glowing white & red-cross field medic wand / emergency satchel!
      f.rod(ivory, [0, -.12, 0], [0, .62, 0], .028, .028, 7);
      f.box(ivory, [0, .62, 0], [.24, .22, .12]);
      f.box(0xd92626, [0, .62, .065], [.14, .045, .016]);
      f.box(0xd92626, [0, .62, .065], [.045, .14, .016]);
      f.gem(0x45ff8c, [0, .78, 0], [.06, .06, .06]);
      return;
    }
    case 'stiletto': {
      // Small ultra-agile thief's slim razor dagger!
      f.rod(0x24262e, [0, -.08, 0], [0, .1, 0], .02, .02, 6);
      f.box(iron, [0, .1, 0], [.1, .02, .026]);
      f.plate(steel, [[-.016, .1], [.016, .1], [0, .48]], [0, 0, 0], .014);
      return;
    }
    case 'golemFist': {
      // Giant mossy boulder gauntlet encasing the golem's fist!
      f.gem(0x767a72, [0, .28, 0], [.28, .3, .28], undefined, 1);
      f.gem(0x526e44, [0, .42, .08], [.16, .1, .14], undefined, 1);
      f.box(0xffc938, [0, .28, .22], [.14, .04, .04]);
      return;
    }
    case 'titanBlade': {
      // Colossal volcanic obsidian & molten lava greatsword!
      f.rod(0x2b1b18, [0, -.26, 0], [0, .24, 0], .042, .042, 7);
      f.box(gold, [0, .24, 0], [.38, .085, .085]);
      f.plate(0x2e201e, [[-.09, .26], [.09, .26], [.12, 1.48], [0, 1.88], [-.12, 1.48]], [0, 0, 0], .044);
      f.plate(0xff5a14, [[-.04, .32], [.04, .32], [.05, 1.38], [0, 1.66], [-.05, 1.38]], [0, 0, .028], .016);
      return;
    }
    case 'anubisCrook': {
      // Ornate Egyptian gilded jackal was-scepter glowing with turquoise & gold!
      f.rod(0x1f2228, [0, -.42, 0], [0, 1.15, 0], .028, .028, 7);
      f.rod(gold, [0, .98, 0], [0, 1.16, 0], .04, .04, 7);
      f.plate(gold, [[-.04, 1.15], [.18, 1.32], [.28, 1.24], [.06, 1.12]], [0, 0, 0], .032);
      f.gem(0x2ef0d8, [0, 1.18, 0], [.055, .055, .055]);
      return;
    }
    case 'ruyiStaff': {
      // Sun Wukong's legendary Ruyi Jingu Bang: gleaming golden bands & blazing crimson shaft!
      f.rod(0xb81d24, [0, -.78, 0], [0, 1.38, 0], .03, .03, 8);
      f.rod(gold, [0, -.82, 0], [0, -.52, 0], .046, .042, 8);
      f.rod(gold, [0, 1.08, 0], [0, 1.42, 0], .042, .046, 8);
      f.gem(0xffd24d, [0, 1.44, 0], [.048, .048, .048]);
      return;
    }
    case 'mjolnir': {
      // Thor's iconic stubby leather-wrapped silver thunder hammer crackling with blue energy!
      f.rod(leather, [0, -.18, 0], [0, .48, 0], .034, .034, 7);
      f.box(0x8899ad, [0, .62, 0], [.36, .24, .22]);
      f.box(0x45c8ff, [0, .62, .112], [.24, .08, .016]);
      f.gem(0x45c8ff, [0, .74, 0], [.07, .05, .07]);
      return;
    }
    case 'vajra': {
      // Radiant golden Hindu thunderbolt trident-scepter!
      f.rod(gold, [0, -.36, 0], [0, 1.16, 0], .03, .03, 7);
      f.gem(0xffdf40, [0, .55, 0], [.085, .085, .085]);
      for (const s of sides) {
        f.path(gold, [[0, .98, 0], [s * .16, 1.12, 0], [s * .14, 1.36, 0], [0, 1.44, 0]], .024);
      }
      f.rod(0xffe96a, [0, 1.08, 0], [0, 1.56, 0], .038, .006, 6);
      return;
    }
    case 'gorgonBow': {
      // Emerald serpent-curved recurve bow!
      f.rod(0x286e38, [0, -.72, -.06], [0, -.36, .06], .028, .024, 6);
      f.rod(0x286e38, [0, -.36, .06], [0, .36, .06], .024, .024, 6);
      f.rod(0x286e38, [0, .36, .06], [0, .72, -.06], .024, .028, 6);
      f.gem(0x9eff38, [0, .72, -.06], [.04, .04, .04]);
      f.gem(0x9eff38, [0, -.72, -.06], [.04, .04, .04]);
      f.rod(0xa8ffb8, [0, -.72, -.06], [0, .72, -.06], .006, .006, 4);
      return;
    }
    case 'kanabo': {
      // Towering Japanese Oni iron-studded war club!
      f.rod(0x282428, [0, -.28, 0], [0, 1.32, 0], .034, .072, 8);
      for (let y = .35; y < 1.25; y += .22) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          f.gem(iron, [Math.cos(a) * .068, y, Math.sin(a) * .068], [.028, .028, .028]);
        }
      }
      return;
    }
    case 'bearClaw': case 'lionBite': case 'saberBite': case 'wolfBite':
    case 'fists': return;
    default: blade(f, gear);
  }
}

export function shieldDims(type: UnitType): V3 {
  switch (type) {
    case 'legionary': return [.389, .605, .105];
    case 'knight': case 'cavalry': case 'hussar': case 'paladin': case 'templar': return [.364, .51, .1];
    case 'immortal': return [.38, .54, .11];
    case 'zulu': return [.34, .62, .08];
    case 'masai': return [.34, .58, .08];
    case 'amazon': return [.34, .32, .09];
    case 'rajput': case 'kalari': return [.34, .34, .1];
    case 'phalanx': case 'carthaginian': return [.44, .44, .13];
    case 'iberian': case 'scythian': return [.32, .32, .09];
    case 'assyrian': return [.42, .62, .11];
    case 'celtic': return [.38, .58, .1];
    case 'spartan': return [.479, .479, .155];
    case 'viking': case 'valkyrie': return [.42, .42, .108];
    case 'mongol': return [.38, .38, .1];
    case 'jaguar': return [.36, .36, .09];
    case 'dwarf': return [.41, .46, .11];
    case 'skeleton': return [.3, .3, .08];
    default: return [.354, .354, .125];
  }
}

function shield(f: Forge, type: UnitType, p: Palette) {
  const [w, h] = shieldDims(type);
  if (type === 'knight' || type === 'cavalry' || type === 'hussar' || type === 'paladin' || type === 'templar') {
    const layer = (s: number, c: number, z: number) => {
      const pts: V2[] = [[-1, .78], [-.64, .807], [0, .983], [.64, .807], [1, .78], [.919, -.184], [.657, -.599], [0, -1], [-.657, -.599], [-.919, -.184]];
      f.plate(c, pts.map(([x, y]) => [x * s * w, y * s * h]), [0, 0, z], .039, undefined, .009);
    };
    layer(1, type === 'paladin' ? gold : mail, .003); layer(.951, type === 'templar' ? steel : gold, .03); layer(.857, type === 'paladin' || type === 'templar' ? ivory : p.cloth, .055);
    const crossCol = type === 'templar' ? p.cloth : gold;
    f.plate(crossCol, [[0, -.35], [.056, -.13], [.046, .034], [.23, .002], [.23, .16], [.046, .135], [.089, .304], [-.089, .304], [-.046, .135], [-.23, .16], [-.23, .002], [-.046, .034], [-.056, -.13]], [0, 0, .094], .016);
    diamond(f, .084, .068, .108, type === 'paladin' ? 0x35c8ff : pale);
  } else if (type === 'zulu') {
    // Iconic oval cowhide Isihlangu shield with stitched center lacing
    f.oval(0x3a261b, [0, 0, .02], [w * .98, h, .042], undefined, 16);
    f.oval(ivory, [-.05, .14, .052], [w * .52, h * .45, .028], undefined, 12);
    f.oval(p.cloth, [.06, -.16, .052], [w * .46, h * .42, .028], undefined, 12);
  } else if (type === 'assyrian') {
    // Tall arched Mesopotamian iron-bossed wicker siege pavise
    f.box(0x8e6b3d, [0, 0, .02], [w * 1.65, h * 1.78, .05]);
    f.box(bronze, [0, 0, .052], [w * 1.72, .08, .03]);
    f.gem(bronze, [0, .1, .06], [.11, .11, .06]);
  } else if (type === 'celtic') {
    // Ornate painted oval Celtic shield with iron spine & boar boss
    f.oval(p.cloth, [0, 0, .02], [w * .98, h, .042], undefined, 16);
    f.box(wood, [0, 0, .048], [.085, h * 1.75, .03]);
    f.gem(bronze, [0, 0, .072], [.115, .115, .06]);
  } else if (type === 'kalari') {
    // Gleaming small brass Kalaripayattu buckler
    f.oval(gold, [0, 0, .02], [w, h, .04], undefined, 16);
    f.gem(bronze, [0, 0, .058], [.11, .11, .055]);
  } else if (type === 'carthaginian') {
    // White & imperial purple Tanit round hoplite shield
    f.oval(ivory, [0, 0, .02], [w, h, .046], undefined, 18);
    f.hoop(gold, [0, 0, .05], w * .92, .032, undefined, undefined, 18);
    f.plate(0x6e2b9e, [[-.16, -.16], [0, .12], [.16, -.16]], [0, 0, .055], .02);
    f.gem(0x6e2b9e, [0, .18, .055], [.08, .08, .02]);
    f.rod(wood, [0, -h * 1.05, -.01], [0, h * 1.05, -.01], .026);
    for (let i = -3; i <= 3; i++) f.box(tan, [0, i * .12, .07], [.085, .028, .022]);
  } else if (type === 'masai') {
    // Classic Maasai painted oval buffalo-hide shield with red/black/white heraldry
    f.oval(ivory, [0, 0, .02], [w, h, .04], undefined, 16);
    f.oval(0xb82424, [0, 0, .045], [w * .72, h * .76, .02], undefined, 14);
    f.oval(0x1f1916, [0, 0, .058], [w * .36, h * .46, .018], undefined, 12);
    f.box(ivory, [0, 0, .068], [.04, h * 1.85, .014]);
    f.rod(wood, [0, -h * 1.02, -.01], [0, h * 1.02, -.01], .022);
  } else if (type === 'amazon') {
    // Crescent bronze & leather Amazon Pelta shield
    f.plate(bronze, [
      [-w * .95, h * .65], [-w * .4, h * .18], [0, h * .05], [w * .4, h * .18], [w * .95, h * .65],
      [w * .8, -h * .45], [0, -h * .95], [-w * .8, -h * .45],
    ], [0, 0, .02], .042, undefined, .01);
    f.plate(0x9e2424, [
      [-w * .72, h * .45], [0, -h * .08], [w * .72, h * .45],
      [w * .62, -h * .38], [0, -h * .76], [-w * .62, -h * .38],
    ], [0, 0, .052], .02);
    f.gem(gold, [0, -h * .25, .07], [.075, .075, .04]);
  } else if (type === 'immortal') {
    // Woven wicker Sparabara rectangular shield with bronze boss
    f.box(0x8c6334, [0, 0, .02], [w * 1.85, h * 1.9, .055]);
    f.box(bronze, [0, 0, .055], [w * 1.72, h * 1.76, .02]);
    f.box(p.cloth, [0, 0, .07], [w * 1.4, h * 1.4, .016]);
    f.oval(gold, [0, 0, .085], [.11, .11, .06]);
  } else if (type === 'dwarf') {
    const pts: V2[] = [[-w, h * .55], [0, h], [w, h * .55], [w, -h * .55], [0, -h], [-w, -h * .55]];
    f.plate(iron, pts, [0, 0, .02], .055, undefined, .01);
    f.plate(gold, pts.map(([x, y]) => [x * .82, y * .82]), [0, 0, .06], .03);
    f.plate(p.cloth, pts.map(([x, y]) => [x * .66, y * .66]), [0, 0, .085], .02);
    diamond(f, 0, .14, .105, gold);
  } else if (type === 'legionary') {
    const arc = (c: number, x: number, y: number, z: number) => {
      for (let i = -3; i <= 3; i++) {
        const a = i * .185;
        f.box(c, [Math.sin(a) * x * 1.66, 0, z + (Math.cos(a) - 1) * .566], [x * .323, y * 2, .037], [0, a, 0]);
      }
    };
    arc(bronze, w, h, .021); arc(p.cloth, w * .913, h * .93, .052);
    for (const s of sides) for (const k of sides) {
      f.plate(gold, [[0, 0], [.275 * s, k * .228], [.26 * s, k * .12], [.202 * s, k * .13], [.238 * s, k * .094], [.169 * s, k * .084], [.204 * s, k * .057]], [0, k * .06, .101], .019, [0, s * .176, 0]);
      f.box(gold, [s * .072, k * .286, .09], [.036, .368, .012], [0, 0, -.434 * s * k]);
    }
    f.box(bronze, [0, 0, .074], [.255, .238, .068]);
    f.oval(gold, [0, 0, .107], [.101, .101, .103]);
  } else {
    const bronzeRim = type === 'jaguar' || type === 'spartan';
    const disc = (r: number, c: number, z: number) => f.rod(c, [0, 0, z - .025], [0, 0, z + .025], r, r, 18);
    disc(w, type === 'skeleton' ? ivory : bronzeRim ? bronze : iron, 0);
    disc(w - .019, type === 'skeleton' ? brown : bronzeRim ? gold : steel, .026);
    disc(w - .06, type === 'spartan' ? 0xcd8333 : type === 'skeleton' ? 0x453a34 : p.cloth, .057);
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      f.gem(bronzeRim ? pale : silver, [Math.cos(a) * (w - .038), Math.sin(a) * (w - .038), .06], [.014, .014, .014]);
      if (type === 'jaguar') {
        f.tri(i % 2 ? 0xffdc4a : 0xfa7030, [.038 * Math.cos(a), .038 * Math.sin(a), .093], [.29 * Math.cos(a + .18), .29 * Math.sin(a + .18), .093], [.184 * Math.cos(a - .24), .184 * Math.sin(a - .24), .093]);
        f.oval([0x21ac94, gold, p.paint][i % 3], [(i - 5.5) * .048, -.348 + .0027 * (i - 5.5) ** 2, .004], [.027, .133, .022], [0, 0, (i - 5.5) * .069]);
      }
    }
    if (type === 'spartan') {
      f.hoop(p.dark, [0, 0, .082], .385, .023, undefined, undefined, 18);
      f.plate(p.dark, [[-.28, -.189], [0, .338], [.28, -.189], [.159, -.189], [0, .134], [-.159, -.189]], [0, 0, .098], .025);
    } else {
      if (type === 'viking') {
        for (let i = 0; i < 4; i++) f.box(ivory, [Math.sin(i * PI / 2) * .114, Math.cos(i * PI / 2) * .114, .088], [.086, .405, .01], [0, 0, -i * PI / 2 + .42]);
      } else if (type !== 'jaguar' && type !== 'skeleton') {
        for (const s of sides) f.box(gold, [0, 0, .092], [.088, w * 1.67, .018], [0, 0, s * .788]);
      }
      disc(.137, bronzeRim ? pale : mail, .108);
      f.oval(bronzeRim ? 0x21ac94 : silver, [0, 0, .12], [.096, .096, .066]);
    }
  }
}

export function makeShield(parent: THREE.Object3D, team: Team, type: UnitType) {
  const g = branch(parent);
  part(g, 'shield', `shield:${type}:${team}`, f => shield(f, type, palettes[team]));
  return g;
}

export function makeWeapon(parent: THREE.Object3D, gear: Gear) {
  const g = branch(parent);
  part(g, 'weapon', `weapon:${gear}`, f => drawWeapon(f, gear));
  return g;
}

export const projectileLengths: Record<Projectile, number> = {
  arrow: .879, bolt: .64, pilum: 1.756, ball: .059,
  fireball: .28, hex: .22, bullet: .12, plasma: .42, shuriken: .18,
  boulder: .48, harpoon: 2.1, cannonball: .28, dragonFlame: .46, grenade: .24, stone: .16,
  boomerang: .42, flame: .34,
};

// Projectile origin is its tip, with the shaft trailing along local -Z.
export function missile(parent: THREE.Object3D, kind: Projectile, team: Team) {
  const g = branch(parent);
  const l = projectileLengths[kind];
  part(g, 'projectile', `${team}:${kind}`, f => {
    if (kind === 'ball') {
      f.gem(iron, [0, 0, 0], [.031, .031, .031]);
      return;
    }
    if (kind === 'bullet') {
      f.rod(gold, [0, 0, -.12], [0, 0, 0], .014, .006, 6);
      return;
    }
    if (kind === 'fireball' || kind === 'dragonFlame') {
      const big = kind === 'dragonFlame';
      const s = big ? 1.85 : 1;
      f.gem(big ? 0xff3b08 : 0xff5512, [0, 0, -.1 * s], [.18 * s, .18 * s, .28 * s], undefined, 1);
      f.gem(0xffc928, [0, 0, -.05 * s], [.12 * s, .12 * s, .18 * s]);
      if (big) f.gem(0xfff6a8, [0, 0, 0], [.09, .09, .14]);
      return;
    }
    if (kind === 'hex') {
      f.gem(0xb833ff, [0, 0, -.08], [.13, .13, .22], undefined, 1);
      f.gem(0xffa6ff, [0, 0, -.04], [.075, .075, .12]);
      return;
    }
    if (kind === 'plasma') {
      f.rod(0x4dff3b, [0, 0, -.42], [0, 0, 0], .038, .038, 6);
      f.rod(0xd6ffba, [0, 0, -.36], [0, 0, -.04], .02, .02, 5);
      return;
    }
    if (kind === 'shuriken') {
      for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        f.tri(silver, [0, 0, 0], [Math.cos(a) * .12, 0, Math.sin(a) * .12], [Math.cos(a + .5) * .045, 0, Math.sin(a + .5) * .045]);
      }
      return;
    }
    if (kind === 'boulder') {
      f.gem(0x4b4642, [0, 0, -.15], [.32, .29, .33], undefined, 1);
      f.gem(0xff6a14, [0, .14, -.2], [.24, .18, .26]);
      f.gem(0xffd23f, [0, .2, -.24], [.14, .12, .16]);
      return;
    }
    if (kind === 'cannonball') {
      f.gem(0x282d38, [0, 0, -.1], [.18, .18, .18], undefined, 1);
      f.gem(0xff7722, [0, 0, -.2], [.1, .1, .14]);
      return;
    }
    if (kind === 'grenade') {
      f.gem(0x1f2228, [0, 0, -.08], [.14, .14, .14], undefined, 1);
      f.rod(bronze, [0, .12, -.08], [0, .18, -.08], .038, .032, 6);
      f.gem(0xff7b1c, [0, .23, -.08], [.06, .085, .06]);
      f.gem(0xfff18a, [0, .24, -.08], [.032, .048, .032]);
      return;
    }
    if (kind === 'stone') {
      // Whizzing smooth grey river stone slung at high velocity
      f.gem(0x888f96, [0, 0, -.05], [.1, .085, .105], undefined, 1);
      return;
    }
    if (kind === 'boomerang') {
      // Spinning carved wooden ochre boomerang!
      f.plate(0xc46b28, [[-.05, -.05], [.05, -.05], [.32, .26], [.26, .34], [0, .06], [-.26, .34], [-.32, .26]], [0, 0, -.04], .03, [Math.PI / 2, 0, 0]);
      f.box(ivory, [0, .02, -.02], [.14, .032, .016]);
      return;
    }
    if (kind === 'flame') {
      // Roaring fiery napalm stream puff!
      f.gem(0xff5a14, [0, 0, -.12], [.18, .16, .24], undefined, 1);
      f.gem(0xffd23f, [0, 0, -.08], [.11, .1, .14]);
      return;
    }
    if (kind === 'harpoon') {
      f.rod(wood, [0, 0, -l], [0, 0, -.2], .042, .038, 7);
      f.rod(steel, [0, 0, -.32], [0, 0, 0], .095, .003, 5);
      f.box(iron, [0, 0, -l + .24], [.18, .016, .34]);
      return;
    }
    const pilum = kind === 'pilum';
    f.rod(wood, [0, 0, -l], [0, 0, -.071], pilum ? .027 : .0135);
    f.rod(steel, [0, 0, -.126], [0, 0, 0], pilum ? .043 : .031, 0, 5);
    if (pilum) {
      f.rod(iron, [0, 0, -.61], [0, 0, -.093], .031, .019);
      f.rod(gold, [0, 0, -.718], [0, 0, -.592], .044);
    } else {
      f.box(ivory, [0, 0, -l + .106], [.08, .008, .168]);
      f.box(palettes[team].bright, [0, 0, -l + .103], [.009, .08, .164]);
    }
  });
  return g;
}