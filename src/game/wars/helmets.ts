import {
  bronze, brown, fur, gold, ink, iron, ivory, leather, mail, pale, silver, steel, tan,
  type Forge, type Palette, type V2, type V3,
} from './forge';
import type { UnitType } from './units';

const sides = [-1, 1];
const PI = Math.PI;

function dome(f: Forge, color: number, trim: number, top = .357) {
  f.rings([trim, color, color, color], [
    [.176, .186, .2, -.018], [.202, .184, .196, -.017], [.258, .169, .178],
    [top - .033, .106, .123], [top, .028, .038],
  ], 10);
  for (const s of sides) f.gem(trim, [s * .11, .19, .162], [.012, .012, .012]);
}

function guards(f: Forge, color: number, trim: number, nasal = true) {
  f.box(color, [0, .082, -.114], [.266, .24, .119]);
  for (const s of sides) {
    const turn: V3 = [0, s * .39, 0];
    const plate: V2[] = [[-.023 * s, .19], [.022 * s, .19], [.03 * s, -.039], [-.055 * s, -.038], [-.057 * s, .083], [-.021 * s, .095]];
    f.plate(color, plate, [s * .132, 0, .075], .139, turn, .004);
    f.box(color, [s * .141, .07, -.02], [.056, .22, .184]);
    f.path(trim, [[s * .138, .18, .143], [s * .138, .093, .143], [s * .092, .081, .164], [s * .093, -.035, .164], [s * .17, -.035, .13]], .01);
    f.box(trim, [s * .158, -.035, -.01], [.031, .016, .268]);
  }
  if (nasal) {
    f.rings([gold, trim, trim], [[.054, .012, .012, 0, .199], [.067, .031, .024, 0, .202], [.19, .027, .021, 0, .204], [.224, .018, .017, 0, .189]], 4);
    f.gem(trim, [0, .197, .206], [.031, .024, .024]);
  }
}

function beard(f: Forge, color: number, light: number, length: number) {
  f.rings([color, color, light], [[-length, .046, .04, 0, .125], [-length * .55, .118, .077, 0, .099], [.046, .145, .101, .026, .074], [.078, .13, .076, .031, .09]], 9);
  for (const s of sides) {
    f.oval(light, [.056 * s, .041, .161], [.077, .032, .034], [0, 0, -.37 * s]);
    f.rod(color, [.117 * s, .101, .095], [.091 * s, -.062, .128], .043, .029);
    f.rod(light, [.077 * s, .014, .154], [.046 * s, -length, .151], .04, .011);
  }
}

function crest(f: Forge, color: number, dark: number, along = true) {
  const segments = 13;
  for (let i = 0; i < segments; i++) {
    const a = -.94 + i * 2.29 / (segments - 1);
    const pos = (rad: number, y: number): V3 => [along ? 0 : rad * Math.sin(a), y + Math.cos(a) * rad, along ? -rad * Math.sin(a) : 0];
    const r: V3 = along ? [-a, 0, 0] : [0, 0, -a];
    f.box(bronze, pos(.196, .181), along ? [.073, .046, .046] : [.046, .046, .073], r);
    f.box(i % 3 === 0 ? dark : color, pos(.275, .181), along ? [.078, .126, .064] : [.064, .126, .078], r);
  }
}

function animal(f: Forge, jaguar: boolean, p: Palette) {
  const base = jaguar ? 0xffb22e : 0x81513a;
  const shaded = jaguar ? 0xc67620 : 0x422539;
  const spot = jaguar ? 0x5f3522 : 0x372338;
  f.oval(base, [0, .236, -.018], [.219, .166, .222], undefined, 10);
  f.oval(shaded, [0, .057, -.092], [.192, .165, .16]);
  for (const s of sides) {
    f.oval(base, [s * .16, .068, .007], [.061, .165, .112], [0, 0, -s * .07]);
    f.oval(base, [s * .149, .35, -.01], [.077, .079, .046]);
    f.oval(spot, [s * .152, .36, .023], [.043, .047, .021]);
    f.oval(spot, [s * .081, .291, .159], [.042, .019, .023], [0, s * .27, s * .33]);
    f.gem(jaguar ? pale : gold, [s * .072, .288, .18], [.015, .008, .009]);
    f.oval(jaguar ? ivory : tan, [s * .041, .231, .188], [.069, .042, .061]);
    f.rod(ivory, [s * .115, .215, .17], [s * .126, .115, .172], .025, .002);
    if (jaguar) {
      for (let i = 0; i < 6; i++) {
        f.gem(spot, [s * (.136 + (i % 2) * .044), .175 + i * .024, .14 - (i % 2) * .054], [.022, .018, .02]);
      }
      f.oval(gold, [s * .181, .017, .112], [.044, .044, .022]);
      f.gem(0x00a69e, [s * .181, .017, .13], [.026, .026, .018]);
    } else {
      for (let i = 0; i < 3; i++) f.rod(i % 2 ? base : fur, [s * .174, .122, .04 - .037 * i], [s * (.204 + i * .017), -.054, .065 - i * .067], .058, .004, 5);
    }
  }
  f.gem(ink, [0, .254, .235], [.053, .03, .031]);
  if (jaguar) {
    for (let i = -3; i < 4; i++) {
      f.oval([0x1fc8bd, 0x126774, p.bright][(i + 3) % 3], [i * .062, .445 - Math.abs(i) * .023, -.14], [.045, .135, .022], [-.54, 0, -i * .204]);
    }
  } else beard(f, 0x623333, 0x9a5033, .116);
}

export function skinTone(type: UnitType, p: Palette): number {
  switch (type) {
    case 'troll': return 0x4b7838;
    case 'alien': return 0x56b868;
    case 'skeleton': case 'reaper': return 0xe9e1cb;
    case 'vampire': return 0xd8dce8;
    case 'werewolf': return 0x5a4c49;
    case 'minotaur': return 0x6a3c28;
    case 'demon': return 0xa61c24;
    case 'zombie': return 0x6f8a5b;
    case 'dragon': return 0x8f1a1a;
    case 'cyborg': return 0x8c9eb5;
    case 'giant': return 0xc79878;
    case 'pharaoh': case 'rajput': case 'immortal': case 'janissary': case 'assyrian': case 'carthaginian': case 'iberian': case 'assassin': case 'apache': case 'boomerang': return 0xc9915d;
    case 'kalari': case 'slinger': return 0xa87042;
    case 'kushite': case 'zulu': case 'masai': case 'jungleHunter': return 0x6b432c;
    case 'maori': return 0xa8754b;
    case 'terracotta': return 0xb88b6d;
    case 'shaolin': case 'gurkha': case 'ronin': return 0xe0b284;
    case 'elf': case 'valkyrie': case 'amazon': return 0xf2d3b3;
    case 'golem': return 0x7a7d78;
    case 'titan': return 0x3b241c;
    case 'anubis': return 0x1a1c22;
    case 'wukong': return 0xd9a85c;
    case 'garuda': return 0xf2c14e;
    case 'medusa': return 0x5c9466;
    case 'oni': return 0xb82428;
    case 'wizard': case 'witch': case 'dwarf': case 'cowboy': case 'ww2British': case 'ww2German': case 'usMarine':
    case 'king': case 'farmer': case 'general': case 'pirate': case 'paladin': case 'mongol':
    case 'hussar': case 'templar': case 'cossack': case 'landsknecht': case 'napoleonic': case 'grenadier':
    case 'phalanx': case 'dacian': case 'varangian': case 'scythian': case 'cataphract': case 'celtic':
    case 'caveman': case 'neanderthal': case 'boneArcher': case 'pict': case 'plagueDoctor':
    case 'thief': case 'flamethrower': case 'medic': case 'thor':
    case 'trebuchet': case 'hwacha': case 'organGun': case 'bombard': case 'batteringRam': case 'greekFire':
    case 'siegeTower': case 'nestOfBees': case 'mortar': return 0xebb991;
    default: return p.body;
  }
}

export function helmet(f: Forge, type: UnitType, p: Palette) {
  const skin = skinTone(type, p);
  const darkBase = type === 'skeleton' || type === 'reaper' ? 0xc2b79c : type === 'troll' ? 0x335426 : type === 'alien' ? 0x2d703b : type === 'zombie' ? 0x4b613d : type === 'demon' ? 0x5e0e14 : type === 'cyborg' ? 0x4a596b : p.dark;
  f.rings([darkBase, skin, skin], [[-.025, .091, .103], [.04, .134, .139], [.18, .15, .155], [.241, .124, .13]], 10);
  switch (type) {
    case 'spearman':
      guards(f, p.paint, gold);
      dome(f, p.paint, gold);
      f.rings([bronze, gold], [[.181, .193, .205, -.018], [.189, .194, .206, -.018], [.207, .186, .199, -.014]], 10);
      break;
    case 'knight':
    case 'cavalry': {
      f.rings([gold, iron, steel, steel, silver], [[-.034, .18, .17, .01], [-.014, .193, .204], [.048, .194, .206], [.078, .188, .19], [.087, .182, .188], [.091, .151, .164]], 10);
      f.rings([mail, steel, silver, iron], [[.164, .203, .21, -.018], [.186, .207, .221, -.019], [.295, .195, .207], [.346, .131, .134], [.365, .036, .045]], 10);
      f.box(gold, [0, .134, .217], [.031, .304, .028]);
      f.path(gold, [[-.185, .193, .099], [-.12, .2, .19], [0, .217, .224], [.12, .2, .19], [.185, .193, .099]], .015);
      for (const s of sides) {
        f.box(iron, [s * .15, .114, -.016], [.057, .181, .245]);
        f.rod(gold, [s * .151, .207, 0], [s * .22, .207, 0], .053);
        for (let k = 0; k < 3; k++) f.box(ink, [s * (.044 + k * .032), .025, .2 - .011 * k], [.013, .059, .019], [0, s * .29, 0]);
      }
      f.rod(gold, [0, .341, 0], [0, .412, 0], .052, .043);
      if (type === 'cavalry') {
        for (let i = 0; i < 6; i++) {
          const a = i * PI / 3;
          f.rod(gold, [Math.sin(a) * .17, .24, Math.cos(a) * .17], [Math.sin(a) * .2, .37, Math.cos(a) * .2], .032, .005, 4);
        }
      }
      break;
    }
    case 'archer': {
      f.oval(p.dark, [0, .162, -.065], [.206, .211, .195], [.21, 0, 0], 10);
      f.rings([p.paint, p.cloth], [[.16, .206, .211, -.064, -.011], [.293, .151, .166, -.022, -.041], [.404, .035, .051, 0, -.129]], 10);
      f.path(p.bright, [[-.191, .165, .074], [-.12, .19, .162], [0, .224, .211], [.12, .19, .162], [.191, .165, .074]], .028);
      for (const s of sides) {
        f.oval(p.paint, [s * .161, .07, .033], [.048, .153, .118], [0, s * .114, s * .128]);
        f.path(p.bright, [[s * .137, .19, .136], [s * .136, .042, .13], [s * .058, -.033, .156]], .02);
      }
      f.rings([p.dark, p.cloth], [[-.042, .152, .151], [.034, .149, .161], [.091, .151, .17, .03]], 9);
      f.oval(ivory, [-.179, .304, -.12], [.04, .152, .02], [-.62, 0, .31]);
      f.gem(gold, [-.144, .195, .137], [.035, .033, .026]);
      break;
    }
    case 'samurai': {
      for (let i = 0; i < 4; i++) {
        const w = .252 - i * .013;
        const h = -.054 + .062 * i;
        f.rings([gold, ink], [[h, w, .216, 0, -.122], [h + .011, w, .217, 0, -.122], [h + .076, w - .032, .184, 0, -.122]], 10);
        for (const s of sides) f.box(p.bright, [.197 * s - i * .011 * s, h + .031, .017], [.059, .017, .042], [0, .64 * s, 0]);
      }
      dome(f, ink, bronze);
      f.rings([gold, ink], [[.172, .219, .233, -.023], [.184, .22, .239, -.023], [.215, .173, .184]], 10);
      f.rings([ink, p.dark], [[-.056, .081, .094, 0, .052], [.014, .148, .168], [.083, .14, .173, .019]], 8);
      for (const s of sides) {
        f.plate(gold, [[0, 0], [s * .054, -.027], [s * .198, .088], [s * .272, .274], [s * .157, .134]], [0, .228, .219], .016, [0, s * .23, 0], .004);
        f.box(gold, [s * .059, .026, .157], [.069, .013, .019], [0, .4 * s, .29 * s]);
      }
      f.gem(pale, [0, .246, .235], [.052, .061, .038]);
      break;
    }
    case 'legionary':
      guards(f, steel, bronze, false);
      dome(f, steel, bronze);
      f.rings([bronze, gold], [[.173, .207, .242, -.016], [.192, .209, .243, -.013], [.204, .183, .206]], 10);
      f.rod(gold, [0, .33, .003], [0, .405, .003], .031);
      for (const s of sides) f.rod(gold, [s * .15, .083, 0], [s * .202, .083, 0], .05);
      crest(f, 0xf23d2d, 0xba2335, false);
      break;
    case 'spartan':
      guards(f, 0xe69a34, pale);
      dome(f, gold, bronze);
      for (const s of sides) {
        f.plate(0xec9e34, [[s * .108, .076], [s * .056, -.058], [s * .16, -.014], [s * .164, .114]], [0, 0, .171], .035, [0, s * .23, 0]);
        f.rod(bronze, [s * .027, .183, .212], [s * .153, .226, .116], .019, .024);
      }
      crest(f, p.cloth, p.dark);
      break;
    case 'viking':
      dome(f, iron, bronze, .38);
      guards(f, leather, bronze);
      f.path(gold, [[0, .23, .19], [0, .292, .155], [0, .382, .03], [0, .38, -.035], [0, .255, -.185]], .019);
      for (const s of sides) f.hoop(bronze, [s * .069, .133, .181], .067, .011, [1, .76, 1], [0, s * .25, .15 * s]);
      beard(f, 0xac4821, 0xea782b, .144);
      for (const s of sides) f.rod(gold, [s * .051, -.091, .155], [s * .047, -.113, .155], .021);
      break;
    case 'berserker':
    case 'jaguar':
      animal(f, type === 'jaguar', p);
      break;
    case 'musketeer':
      f.oval(fur, [0, .095, -.093], [.183, .188, .136]);
      f.rings([brown, gold, leather], [[.169, .323, .298, -.028], [.19, .337, .295, -.028], [.197, .323, .297, -.025], [.22, .189, .205]], 12);
      f.rings([p.cloth, brown, leather], [[.192, .196, .19], [.265, .18, .176], [.343, .156, .16], [.352, .144, .142]], 10);
      f.box(gold, [.042, .237, .18], [.076, .052, .018]);
      for (let i = 0; i < 8; i++) {
        f.oval(i % 2 ? pale : ivory, [-.181 - i * .026, .239 + .034 * i, .07 - i * .03], [.064 - i * .004, .088, .03], [-.4, 0, i * .182]);
      }
      for (const s of sides) f.rod(fur, [s * .01, .041, .157], [s * .107, .01, .136], .02, .008);
      f.gem(fur, [0, -.012, .125], [.06, .066, .049]);
      break;
    case 'arbalist':
      f.oval(mail, [0, .098, -.036], [.187, .205, .157]);
      dome(f, 0x667893, iron, .327);
      f.rings([bronze, leather], [[.154, .188, .221, -.028], [.179, .19, .226, -.026], [.214, .176, .181]], 10);
      for (const s of sides) {
        f.box(mail, [s * .142, .051, .022], [.049, .23, .15]);
        f.gem(gold, [s * .14, .199, .134], [.021, .021, .021]);
      }
      f.rings([p.dark, p.paint], [[-.066, .162, .145], [.025, .159, .17], [.071, .161, .182, .02]], 9);
      f.rod(bronze, [0, .31, 0], [0, .379, 0], .041, .003);
      break;
    case 'halberdier':
      dome(f, steel, gold, .385);
      f.rings([bronze, silver], [[.142, .226, .259, -.06], [.161, .231, .262, -.058], [.206, .178, .19, -.022]], 10);
      f.box(iron, [0, .074, -.13], [.29, .205, .115]);
      f.oval(iron, [0, .323, -.013], [.033, .116, .173], [-.3, 0, 0]);
      f.oval(p.bright, [.169, .369, -.061], [.069, .185, .041], [-.72, 0, -.83]);
      f.oval(0xffac32, [.149, .346, -.064], [.064, .176, .052], [-.52, 0, -.37]);
      for (const s of sides) f.oval(fur, [s * .055, .043, .149], [.065, .027, .031], [0, 0, -.32 * s]);
      break;
    case 'axeman':
      guards(f, mail, iron);
      dome(f, iron, leather, .377);
      f.rod(steel, [0, .321, .009], [0, .404, .009], .041, .005);
      for (const s of sides) {
        f.rod(bronze, [s * .144, .235, 0], [s * .222, .218, 0], .084, .069);
        f.rod(ivory, [s * .195, .217, 0], [s * .314, .257, .015], .067, .045);
        f.rod(ivory, [s * .304, .244, .014], [s * .351, .389, .042], .047, .003);
      }
      beard(f, brown, fur, .107);
      break;
    case 'swordsman':
      dome(f, steel, iron, .338);
      f.rings([iron, steel, leather], [[.151, .274, .251, -.019], [.173, .281, .253, -.019], [.222, .181, .18], [.242, .177, .174]], 12);
      f.box(mail, [0, .072, -.106], [.312, .216, .125]);
      for (const s of sides) {
        f.rod(leather, [s * .145, .168, .059], [s * .097, -.015, .075], .022, .015);
        f.oval(gold, [s * .105, .227, .149], [.015, .015, .015]);
      }
      break;
    case 'chieftain':
      dome(f, mail, gold, .362);
      guards(f, bronze, gold, false);
      for (const s of sides) {
        f.rod(gold, [s * .144, .241, .002], [s * .24, .239, .02], .088, .08);
        f.rod(0xe7c486, [s * .223, .24, .02], [s * .326, .316, .027], .079, .057);
        f.rod(ivory, [s * .314, .293, .029], [s * .339, .493, .003], .061, .003);
      }
      for (let i = 0; i < 9; i++) {
        const a = i * PI * 2 / 9;
        f.rod(gold, [.178 * Math.sin(a), .19, .187 * Math.cos(a)], [.178 * Math.sin(a), i === 0 ? .382 : .304, .184 * Math.cos(a)], .056, .006, 4);
      }
      f.gem(0xef4640, [0, .238, .219], [.028, .038, .021]);
      beard(f, 0x38283a, 0x604044, .162);
      break;

    // --- NEW HISTORICAL WARRIORS ---
    case 'ninja': {
      // Shinobi dark cowl, face mask, steel forehead plate & fluttering ties
      f.oval(ink, [0, .14, -.01], [.168, .178, .172], undefined, 10);
      f.rings([ink, mail], [[-.02, .162, .168], [.085, .168, .175]], 10);
      f.rings([p.cloth, p.bright], [[.185, .176, .185], [.225, .176, .185]], 10);
      f.box(steel, [0, .205, .184], [.14, .048, .016]);
      f.rod(p.cloth, [-.06, .18, -.17], [-.18, .02, -.34], .024, .012);
      f.rod(p.bright, [.06, .18, -.17], [.15, .04, -.36], .024, .012);
      break;
    }
    case 'gladiator': {
      dome(f, bronze, gold, .36);
      guards(f, bronze, gold, false);
      f.rings([bronze, gold], [[.16, .24, .24, -.02], [.18, .245, .245, -.02], [.21, .19, .2]], 10);
      for (let i = -2; i <= 2; i++) f.rod(gold, [i * .042, .01, .175], [i * .042, .18, .175], .012);
      crest(f, p.bright, gold);
      break;
    }

    // --- FANTASY HEROES ---
    case 'wizard': {
      // Wide-brimmed tall pointed wizard hat + golden star band + long white beard
      f.rings([p.dark, p.cloth, p.bright, p.cloth, p.dark], [
        [.17, .36, .36], [.19, .37, .37], [.215, .19, .195],
        [.44, .125, .125, 0, -.04], [.68, .022, .022, 0, -.14],
      ], 12);
      f.rings(gold, [[.21, .198, .204], [.25, .192, .198]], 12);
      f.gem(0xffdf40, [0, .31, .16], [.045, .045, .02]);
      f.gem(0x64f0ff, [.09, .42, .1], [.025, .025, .02]);
      f.oval(0xeaeef5, [0, .09, -.1], [.165, .15, .12]);
      beard(f, 0xd8e0eb, 0xf8fbff, .32);
      break;
    }
    case 'witch': {
      // Crooked dark witch hat with violet trim & buckle
      const hatDark = 0x1b1429;
      f.rings([hatDark, 0x2d1e47, hatDark, 0x1b1429], [
        [.175, .38, .38], [.195, .37, .37], [.215, .185, .19],
        [.42, .115, .115, 0, -.03, .04], [.58, .058, .058, 0, -.09, -.05], [.72, .018, .018, 0, -.16, -.12],
      ], 12);
      f.rings(0xa83cff, [[.212, .194, .2], [.252, .186, .192]], 12);
      f.box(gold, [0, .232, .198], [.068, .052, .018]);
      f.gem(0xe84aff, [0, .232, .209], [.026, .026, .016]);
      // Flowing dark hair
      f.oval(0x1e1828, [0, .08, -.1], [.185, .18, .12]);
      for (const s of sides) f.rod(0x1e1828, [s * .14, .15, -.02], [s * .16, -.12, -.05], .055, .028);
      break;
    }
    case 'elf': {
      // Golden hair, long pointed ears, and gleaming elven circlet
      f.oval(0xf0d27a, [0, .18, -.035], [.168, .17, .175], undefined, 10);
      for (const s of sides) {
        f.rod(0xf0d27a, [s * .13, .14, -.06], [s * .14, -.1, -.11], .052, .025);
        // Pointed elf ears
        f.rod(0xf2d3b3, [s * .14, .12, .01], [s * .29, .175, -.05], .038, .005, 5);
      }
      f.rings(gold, [[.19, .174, .182], [.222, .174, .182]], 12);
      f.gem(0x36e6a8, [0, .215, .188], [.032, .042, .018]);
      break;
    }
    case 'dwarf': {
      // Heavy iron runic helm with upward horns & gigantic braided beard
      dome(f, iron, gold, .36);
      guards(f, steel, gold, true);
      for (const s of sides) {
        f.rod(bronze, [s * .15, .24, 0], [s * .25, .29, .02], .058, .042);
        f.rod(gold, [s * .24, .28, .02], [s * .29, .43, .04], .042, .006);
      }
      f.gem(p.bright, [0, .245, .195], [.035, .045, .02]);
      beard(f, 0xb84c1e, 0xe87c2c, .35);
      for (const s of sides) f.rod(gold, [s * .06, -.21, .145], [s * .055, -.25, .145], .028);
      break;
    }

    // --- FOLKLORE, MONSTERS & ALIENS ---
    case 'minotaur': {
      // Massive bull head, broad snout, golden nose ring, colossal curving horns
      f.oval(0x522d1e, [0, .16, .02], [.22, .21, .23], undefined, 10);
      f.oval(0x3d2015, [0, .06, .18], [.14, .1, .12], undefined, 8);
      f.hoop(gold, [0, .01, .28], .052, .013, [1, 1, 1], [PI / 4, 0, 0], 10);
      for (const s of sides) {
        f.oval(0x522d1e, [s * .22, .19, -.02], [.08, .045, .035], [0, 0, s * -.3]);
        f.rod(0x47281a, [s * .16, .27, .02], [s * .33, .31, .06], .075, .055);
        f.rod(ivory, [s * .32, .3, .06], [s * .45, .43, .14], .055, .028);
        f.rod(ivory, [s * .44, .42, .14], [s * .38, .58, .2], .028, .004);
      }
      break;
    }
    case 'werewolf': {
      // Ferocious wolf snout, fangs, pointed wolf ears, shaggy dark mane
      f.oval(0x4a3f3d, [0, .14, -.02], [.185, .18, .195], undefined, 10);
      f.rod(0x5a4c49, [0, .09, .1], [0, .06, .29], .105, .055, 8);
      f.gem(ink, [0, .085, .3], [.045, .035, .035]);
      for (const s of sides) {
        f.rod(0x3a302e, [s * .12, .26, -.02], [s * .19, .43, .01], .058, .008, 5);
        f.rod(ivory, [s * .055, .05, .23], [s * .058, -.025, .23], .018, .003, 4);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i - 2.5) * .45;
        f.rod(0x3a302e, [Math.sin(a) * .17, .14, -Math.cos(a) * .14], [Math.sin(a) * .24, -.04, -Math.cos(a) * .2], .06, .01, 5);
      }
      break;
    }
    case 'vampire': {
      // Slicked-back widow's peak raven hair, fangs, high gothic collar
      f.oval(0x161422, [0, .195, -.025], [.162, .148, .172], undefined, 10);
      f.tri(0x161422, [-.07, .23, .155], [.07, .23, .155], [0, .17, .165]);
      for (const s of sides) f.rod(ivory, [s * .045, .048, .148], [s * .045, .01, .148], .01, .002, 4);
      // High jagged gothic vampire collar around back of neck
      f.plate(0x191526, [[-.22, -.04], [-.28, .26], [-.12, .32], [0, .28], [.12, .32], [.28, .26], [.22, -.04]], [0, .02, -.15], .028);
      f.plate(p.cloth, [[-.19, -.02], [-.24, .23], [0, .26], [.24, .23], [.19, -.02]], [0, .02, -.13], .018);
      break;
    }
    case 'troll': {
      // Massive hunched moss-green cranium, heavy brow, underbite tusks, big ears
      f.oval(0x4b7838, [0, .17, -.01], [.215, .2, .21], undefined, 9);
      f.box(0x3b632c, [0, .195, .15], [.26, .065, .085]);
      f.oval(0x5d8f44, [0, .035, .13], [.16, .08, .11]);
      for (const s of sides) {
        f.rod(ivory, [s * .085, .02, .18], [s * .095, .13, .21], .026, .005, 5);
        f.rod(0x4b7838, [s * .18, .13, -.02], [s * .32, .11, -.06], .048, .018, 5);
      }
      break;
    }
    case 'skeleton': {
      // Classic skull with dark hollow eyes, cheekbone ridges, bony teeth
      f.oval(0xe9e1cb, [0, .175, -.015], [.162, .168, .168], undefined, 10);
      f.box(0xd9cfb4, [0, .045, .07], [.15, .095, .13]);
      f.gem(ink, [0, .095, .152], [.024, .035, .02]);
      for (let i = -2; i <= 2; i++) f.box(ink, [i * .026, .028, .136], [.008, .048, .014]);
      break;
    }
    case 'alien': {
      // Sleek elongated extraterrestrial head, neon visor eyes, twin antennae
      f.oval(0x48a85a, [0, .21, -.04], [.175, .225, .215], [-.28, 0, 0], 10);
      f.rings([0x2d703b, 0x56b868], [[-.02, .09, .1], [.07, .12, .13], [.16, .16, .16]], 9);
      for (const s of sides) {
        f.oval(0x111f24, [s * .072, .135, .148], [.062, .088, .035], [0, s * .25, s * -.2]);
        f.oval(0x62ff4a, [s * .072, .135, .168], [.042, .062, .02], [0, s * .25, s * -.2]);
        f.rod(0x3a8a48, [s * .08, .35, -.02], [s * .17, .52, -.05], .014, .008, 5);
        f.gem(0x7bff5c, [s * .17, .53, -.05], [.032, .032, .032]);
      }
      break;
    }

    // --- COWBOYS & WORLD WAR II ---
    case 'cowboy': {
      // Pinched-crown Stetson hat with curled side brims & face bandana
      f.rings([leather, brown, leather], [
        [.18, .33, .35, -.03], [.198, .34, .36, -.03], [.215, .185, .205],
        [.33, .145, .175], [.355, .11, .14],
      ], 12);
      f.rings(p.cloth, [[.215, .192, .212], [.25, .185, .205]], 12);
      f.gem(gold, [0, .232, .214], [.03, .026, .016]);
      // Outlaw bandana over lower face
      f.rings([p.dark, p.cloth], [[.01, .148, .162], [.085, .156, .168]], 10);
      break;
    }
    case 'ww2British': {
      // Authentic British WWII Brodie dish helmet
      const khaki = 0x5b6342;
      const khakiDark = 0x3e452d;
      f.rings([khakiDark, khaki, khaki], [
        [.172, .295, .305], [.188, .298, .308], [.21, .188, .198],
        [.29, .155, .162], [.335, .07, .075],
      ], 14);
      f.box(leather, [0, .01, .138], [.16, .02, .02]);
      for (const s of sides) f.rod(leather, [s * .14, .17, .03], [s * .09, .01, .13], .012);
      break;
    }
    case 'ww2German': {
      // Authentic WWII German Stahlhelm (clean feldgrau steel, zero hate symbols)
      const feldgrau = 0x4b5650;
      const darkSteel = 0x343d39;
      f.rings([darkSteel, feldgrau, feldgrau], [
        [.135, .215, .232, -.02, -.025], [.175, .205, .225, -.02, -.018],
        [.265, .18, .195], [.33, .11, .12], [.355, .032, .038],
      ], 12);
      f.box(feldgrau, [0, .172, .185], [.23, .028, .085], [.18, 0, 0]);
      for (const s of sides) f.box(darkSteel, [s * .175, .12, -.05], [.045, .11, .17]);
      break;
    }

    // --- MOUNTS & SIEGE CREW ---
    case 'horseArcher': {
      // Conical Mongol steppe iron helmet with fur rim
      dome(f, iron, bronze, .42);
      f.rings([fur, leather], [[.155, .215, .225], [.205, .21, .22]], 12);
      f.rod(p.bright, [0, .4, 0], [0, .54, -.04], .028, .006, 5);
      f.box(leather, [0, .06, -.12], [.28, .22, .1]);
      for (const s of sides) f.rod(brown, [s * .02, .04, .155], [s * .12, -.01, .13], .018, .006);
      break;
    }
    case 'elephant': {
      // Royal ornate mahout turban with golden medallion & tall feather
      f.rings([p.dark, p.cloth, p.bright, p.cloth], [
        [.16, .22, .225], [.22, .25, .255], [.29, .22, .225], [.34, .13, .13],
      ], 12);
      f.gem(gold, [0, .24, .255], [.045, .055, .025]);
      f.gem(0xff424e, [0, .24, .27], [.022, .028, .016]);
      f.oval(ivory, [0, .39, .18], [.045, .15, .025], [-.22, 0, 0]);
      beard(f, ink, 0x2a2d44, .12);
      break;
    }
    case 'catapult':
    case 'ballista':
    case 'cannon':
    case 'trebuchet':
    case 'organGun':
    case 'batteringRam':
    case 'siegeTower':
    case 'mortar': {
      // Siege engineer kettle helm + brass goggles!
      dome(f, iron, bronze, .33);
      f.rings([bronze, iron], [[.155, .265, .265], [.175, .268, .268], [.2, .185, .19]], 12);
      for (const s of sides) f.hoop(gold, [s * .065, .205, .185], .042, .011, [1, 1, 1], undefined, 8);
      break;
    }
    case 'hwacha':
    case 'nestOfBees': {
      // East Asian wide bamboo & iron siege gunner hat!
      f.rings([0xb88f46, 0x9c7432, 0x7d5822], [[.17, .34, .34], [.26, .2, .2], [.34, .06, .06]], 14);
      f.rod(gold, [0, .33, 0], [0, .42, 0], .028, .01, 6);
      f.rod(p.bright, [0, .4, 0], [0, .5, -.08], .032, .008, 5);
      break;
    }
    case 'bombard': {
      // Ottoman master artillery gunner turban helm!
      f.rings([ivory, ivory, gold], [[.155, .22, .23], [.24, .26, .26], [.34, .18, .18]], 12);
      f.box(p.cloth, [0, .28, .22], [.08, .08, .04]);
      f.rod(gold, [0, .32, .2], [0, .46, .16], .028, .006, 5);
      break;
    }
    case 'greekFire': {
      // Imperial Byzantine bronze engineer cap with red fire plume!
      dome(f, bronze, gold, .34);
      f.rings([gold, bronze], [[.155, .21, .215], [.185, .205, .21]], 12);
      f.rod(0xff5a14, [0, .32, -.02], [0, .48, -.16], .038, .008, 5);
      break;
    }

    // --- 14 NEW POPULAR WARRIORS & LEGENDS ---
    case 'mongol': {
      // Gilded Mongol Khan conical helm with fur brim, plume & steppe mustache
      dome(f, gold, bronze, .45);
      f.rings([fur, leather], [[.152, .225, .232], [.21, .218, .226]], 12);
      f.rod(gold, [0, .42, 0], [0, .52, 0], .03, .01, 6);
      f.rod(p.bright, [0, .48, 0], [0, .62, -.09], .038, .008, 6);
      f.box(iron, [0, .06, -.12], [.3, .22, .1]);
      for (const s of sides) {
        f.rod(ink, [s * .018, .045, .156], [s * .135, -.025, .128], .02, .006);
      }
      f.gem(0xff3840, [0, .26, .202], [.03, .036, .018]);
      break;
    }
    case 'king': {
      // Royal golden jeweled crown + velvet cap + stately beard
      f.oval(0x6b4b32, [0, .14, -.06], [.175, .165, .165], undefined, 10);
      f.rings([p.cloth, p.dark], [[.22, .165, .17], [.31, .14, .145]], 10);
      f.rings(gold, [[.19, .185, .192], [.26, .196, .202]], 12);
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4;
        f.rod(gold, [Math.sin(a) * .186, .25, Math.cos(a) * .192], [Math.sin(a) * .196, .39 + (i % 2 === 0 ? .04 : 0), Math.cos(a) * .202], .042, .008, 4);
        f.gem(i % 2 === 0 ? 0xff2b44 : 0x2ec7ff, [Math.sin(a) * .198, .23, Math.cos(a) * .204], [.022, .026, .018]);
      }
      f.rod(gold, [0, .33, 0], [0, .47, 0], .018);
      f.box(gold, [0, .43, 0], [.085, .022, .022]);
      beard(f, 0x6b4b32, 0x99704c, .16);
      break;
    }
    case 'farmer': {
      // Wide-brimmed golden woven straw sun hat with red/team ribbon
      const straw = 0xe8c468;
      const strawDark = 0xc29c42;
      f.rings([strawDark, straw, straw, strawDark], [
        [.18, .41, .41], [.205, .42, .42], [.225, .195, .2], [.35, .165, .17], [.37, .11, .115],
      ], 14);
      f.rings(p.cloth, [[.222, .202, .206], [.265, .196, .202]], 14);
      f.oval(0x6b4423, [0, .1, -.09], [.17, .15, .12]);
      // Straw piece in mouth
      f.rod(straw, [.03, .035, .148], [.16, .01, .21], .008, .005, 4);
      break;
    }
    case 'pirate': {
      // Black captain tricorn hat with gold trim, skull emblem, eyepatch & red bandana
      f.rings(p.cloth, [[.145, .168, .175], [.185, .172, .178]], 10);
      f.rings([ink, 0x232630, ink], [[.185, .36, .34, -.02], [.225, .35, .32, -.02], [.26, .21, .21]], 3);
      f.rings([ink, 0x1d2029], [[.22, .19, .195], [.35, .15, .155]], 10);
      f.box(gold, [0, .28, .215], [.12, .024, .018]);
      f.oval(ivory, [0, .295, .232], [.045, .052, .02]);
      // Eyepatch over right eye
      f.oval(ink, [-.065, .131, .172], [.054, .054, .024]);
      f.path(ink, [[-.15, .18, .08], [-.065, .131, .174], [.14, .19, .09]], .012);
      beard(f, 0x241b1b, 0x3f2e2c, .13);
      break;
    }
    case 'pharaoh': {
      // Iconic gold & lapis-blue striped Nemes headdress + Uraeus cobra + ceremonial beard
      f.rings([gold, 0x1a48a8, gold, 0x1a48a8, gold], [
        [.175, .205, .215], [.225, .22, .225], [.28, .21, .215], [.335, .165, .175], [.37, .075, .085],
      ], 12);
      for (const s of sides) {
        f.plate(gold, [[0, .24], [s * .16, .2], [s * .23, -.18], [s * .06, -.2]], [s * .11, .04, .02], .055, [0, s * .22, 0]);
        for (let k = 0; k < 4; k++) {
          f.box(0x1a48a8, [s * (.21 + k * .012), .16 - k * .085, .055], [.14, .032, .062], [0, s * .22, 0]);
        }
      }
      // Golden cobra crest on forehead
      f.rod(gold, [0, .21, .21], [0, .35, .24], .024, .016, 6);
      f.oval(gold, [0, .33, .255], [.045, .052, .022]);
      f.gem(0xff2c3d, [0, .335, .275], [.016, .016, .012]);
      // Braided royal Egyptian goatee
      f.rod(0x1a48a8, [0, .01, .148], [0, -.15, .165], .032, .016, 6);
      f.rod(gold, [0, -.06, .155], [0, -.08, .157], .034, .034, 6);
      break;
    }
    case 'valkyrie': {
      // Gleaming Nordic golden winged helm + flowing blonde hair
      dome(f, gold, silver, .36);
      guards(f, silver, gold, true);
      f.oval(0xf4d26c, [0, .06, -.1], [.185, .17, .12]);
      for (const s of sides) {
        f.rod(0xf4d26c, [s * .14, .12, -.05], [s * .16, -.16, -.08], .048, .024);
        // Sweeping white-and-gold helm wings
        f.plate(0xf6f9ff, [[0, 0], [s * .18, .08], [s * .34, .28], [s * .24, .35], [s * .09, .18]], [s * .17, .22, 0], .025, [0, -s * .28, 0]);
        f.plate(gold, [[0, 0], [s * .14, .05], [s * .24, .2], [s * .08, .13]], [s * .175, .21, .015], .022, [0, -s * .28, 0]);
      }
      break;
    }
    case 'paladin': {
      // Radiant gilded greathelm with glowing sun halo crest
      dome(f, gold, pale, .37);
      guards(f, silver, gold, true);
      f.box(gold, [0, .14, .215], [.032, .29, .026]);
      f.hoop(0xffdf4a, [0, .31, -.04], .24, .018, [1, 1, 1], undefined, 16);
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4;
        f.rod(0xffdf4a, [Math.cos(a) * .23, .31 + Math.sin(a) * .23, -.04], [Math.cos(a) * .33, .31 + Math.sin(a) * .33, -.04], .014, .003, 4);
      }
      break;
    }
    case 'demon': {
      // Fearsome crimson demon skull with huge curved obsidian horns & jagged jaw
      f.oval(0x821319, [0, .17, -.01], [.19, .2, .195], undefined, 10);
      f.box(0x5c0c12, [0, .2, .14], [.24, .06, .08]);
      for (const s of sides) {
        f.rod(0x211216, [s * .12, .27, .02], [s * .28, .36, -.02], .072, .052, 7);
        f.rod(0x180c10, [s * .27, .35, -.02], [s * .38, .54, .08], .052, .024, 7);
        f.rod(0xff521b, [s * .37, .53, .08], [s * .31, .67, .16], .024, .004, 5);
        f.rod(ivory, [s * .065, .03, .158], [s * .072, -.035, .168], .016, .003, 4);
      }
      break;
    }
    case 'zombie': {
      // Rotting undead head with jagged forehead scar, sunken brow & sparse hair
      f.oval(0x5b7549, [0, .175, -.015], [.165, .175, .168], undefined, 10);
      f.box(0x455c37, [0, .19, .142], [.22, .048, .058]);
      f.box(0x701018, [.05, .21, .155], [.09, .024, .022], [0, 0, .35]);
      for (let i = -2; i <= 2; i++) f.box(0xd9d2a8, [i * .026, .03, .144], [.012, .036, .016]);
      break;
    }
    case 'reaper': {
      // Deep pitch-black tattered executioner hood overshadowing a pale death skull
      f.oval(0xe6dfcc, [0, .15, .01], [.145, .155, .15], undefined, 10);
      f.gem(ink, [0, .09, .152], [.022, .032, .02]);
      for (let i = -2; i <= 2; i++) f.box(ink, [i * .024, .028, .135], [.008, .045, .014]);
      f.rings([0x11121a, 0x1b1d28, 0x11121a], [
        [-.04, .21, .21], [.14, .235, .245, -.03], [.32, .195, .21, -.04], [.45, .04, .06, 0, -.16],
      ], 10);
      break;
    }
    case 'giant': {
      // Colossal bearded barbarian titan with wild brown mane & iron brow band
      f.oval(0x593825, [0, .18, -.035], [.185, .18, .185], undefined, 10);
      f.rings(iron, [[.19, .188, .192], [.23, .188, .192]], 10);
      f.gem(bronze, [0, .21, .196], [.045, .04, .02]);
      beard(f, 0x4d2f1e, 0x734930, .24);
      break;
    }
    case 'general': {
      // Crisp dark military officer peaked cap with gold star/eagle badge, shiny visor & commanding mustache
      const cap = p.dark;
      f.rings([ink, cap, cap], [
        [.175, .185, .195], [.235, .23, .235, 0, -.01], [.315, .245, .25, 0, -.015], [.335, .17, .175, 0, -.015],
      ], 12);
      f.rings(gold, [[.185, .192, .202], [.212, .192, .202]], 12);
      f.box(ink, [0, .172, .19], [.22, .022, .13], [.24, 0, 0]);
      f.gem(gold, [0, .258, .225], [.042, .042, .018]);
      for (const s of sides) f.oval(0x5e4a3c, [s * .058, .045, .156], [.068, .028, .028], [0, 0, -.25 * s]);
      break;
    }
    case 'cyborg': {
      // Sleek chrome armored cyber-skull with glowing red horizontal terminator visor & comm antenna
      dome(f, silver, 0x3b495c, .35);
      f.rings([0x283444, silver, 0x3e4f63], [[-.02, .15, .155], [.08, .165, .17], [.19, .175, .182]], 10);
      f.box(0x161b26, [0, .142, .168], [.24, .072, .062]);
      f.box(0xff2036, [0, .142, .198], [.21, .036, .022]);
      f.rod(steel, [.17, .22, -.02], [.21, .48, -.05], .014, .008, 5);
      f.gem(0xff243a, [.21, .49, -.05], [.024, .024, .024]);
      break;
    }
    case 'dragon': {
      // Hidden under dragon mount; simple crimson horn crest
      dome(f, 0x8f1a1a, gold, .36);
      break;
    }

    // --- 14 LEGENDARY MISSING HISTORICAL WARRIORS ---
    case 'janissary': {
      // Iconic towering Ottoman white Börk cap with brass spoon holder (kaşıklık) & hanging tail flap
      f.rings([gold, ivory, 0xf5f0e6, ivory], [
        [.165, .185, .195], [.225, .192, .202], [.44, .185, .195], [.52, .165, .17],
      ], 12);
      // Hanging back felt sleeve (yatırma)
      f.plate(0xf0eadc, [[-.15, .5], [.15, .5], [.18, -.05], [-.18, -.05]], [0, 0, -.19], .045, [.28, 0, 0]);
      // Front gilded plume socket & curved feather
      f.box(gold, [0, .27, .2], [.048, .16, .035]);
      f.oval(p.bright, [0, .44, .21], [.048, .17, .026], [-.14, 0, 0]);
      beard(f, 0x241914, 0x3b2920, .14);
      break;
    }
    case 'immortal': {
      // Achaemenid Persian royal tiara cloth hood wrapping head & jaw with gold band
      f.rings([p.cloth, p.dark, p.cloth], [
        [-.02, .17, .178], [.08, .176, .186], [.22, .182, .19], [.35, .165, .175], [.42, .07, .09, 0, -.06],
      ], 12);
      f.rings(gold, [[.19, .188, .196], [.225, .188, .196]], 12);
      f.gem(gold, [0, .21, .2], [.035, .04, .018]);
      break;
    }
    case 'zulu': {
      // Traditional Zulu Impi leopard-fur headband (isicoco) + tall upright crane feather plume
      f.oval(0x1f1816, [0, .19, -.02], [.162, .145, .165], undefined, 10);
      f.rings([0xd69a3c, 0x261a14, 0xd69a3c], [[.17, .178, .186], [.205, .182, .19], [.235, .178, .186]], 12);
      for (const s of sides) {
        f.rod(fur, [s * .16, .18, -.01], [s * .23, .02, -.05], .042, .015, 6);
      }
      f.oval(ivory, [0, .42, .06], [.045, .21, .02], [-.18, 0, 0]);
      f.oval(p.bright, [.06, .39, .05], [.036, .16, .018], [-.18, 0, -.2]);
      break;
    }
    case 'hussar': {
      // Polish Winged Hussar lobster-tail iron zischägge helmet with nasal bar & gold cross trim
      dome(f, steel, gold, .365);
      guards(f, steel, gold, true);
      f.box(iron, [0, .06, -.155], [.29, .24, .12], [.22, 0, 0]);
      f.box(gold, [0, .17, .19], [.23, .026, .09], [.2, 0, 0]);
      f.rod(gold, [0, .35, 0], [0, .44, -.04], .038, .015, 6);
      f.oval(p.bright, [0, .49, -.1], [.048, .16, .025], [-.55, 0, 0]);
      for (const s of sides) f.oval(0x4a3525, [s * .058, .044, .154], [.068, .028, .028], [0, 0, -.25 * s]);
      break;
    }
    case 'templar': {
      // Iconic Crusader flat-top bucket greathelm with bold brass cross faceplate
      f.rings([gold, steel, iron, steel, gold], [
        [-.02, .195, .208], [.14, .202, .216], [.31, .2, .21], [.355, .195, .205], [.365, .04, .05],
      ], 12);
      // Flat top crown rim
      f.rod(gold, [0, .34, 0], [0, .372, 0], .2, .195, 12);
      // Dark eye slit & ornate gold Crusader cross
      f.box(ink, [0, .16, .212], [.28, .038, .024]);
      f.box(gold, [0, .16, .222], [.042, .29, .022]);
      f.box(gold, [0, .16, .22], [.28, .024, .022]);
      for (const s of sides) {
        for (let k = 0; k < 3; k++) f.gem(ink, [s * (.055 + k * .036), .06, .212], [.014, .014, .014]);
      }
      break;
    }
    case 'rajput': {
      // Jeweled Indian Rajput royal Pagri turban with golden Sarpech brooch & tall Kalgi feather
      f.rings([p.dark, p.cloth, p.bright, p.cloth, gold], [
        [.165, .215, .225], [.215, .248, .258], [.275, .242, .252], [.33, .205, .215], [.355, .11, .12],
      ], 14);
      f.gem(gold, [0, .245, .255], [.05, .062, .026]);
      f.gem(0xff2b44, [0, .245, .275], [.025, .034, .016]);
      f.oval(ivory, [0, .42, .18], [.048, .18, .024], [-.22, 0, 0]);
      for (const s of sides) f.oval(0x211916, [s * .058, .044, .156], [.074, .03, .028], [0, 0, -.32 * s]);
      break;
    }
    case 'cossack': {
      // Tall cylindrical fur Cossack Papakha hat with bright cloth crown + curled steppe mustache
      f.rings([0x2d2420, 0x3b302a, 0x2d2420], [
        [.165, .205, .215], [.28, .218, .224], [.395, .21, .218],
      ], 12);
      f.rod(p.cloth, [0, .37, 0], [0, .43, 0], .18, .14, 12);
      f.box(gold, [0, .432, 0], [.18, .016, .032]);
      f.box(gold, [0, .432, 0], [.032, .016, .18]);
      // Side hair lock (oseledets) & thick mustache
      f.rod(0x291f1a, [.06, .18, .13], [.16, .08, .09], .028, .008, 5);
      for (const s of sides) f.oval(0x3a2a20, [s * .065, .035, .152], [.082, .03, .028], [0, 0, -.36 * s]);
      break;
    }
    case 'maori': {
      // Sculpted warrior topknot (tikitiki), traditional dark facial moko markings & huia feathers
      f.oval(0x1f1916, [0, .21, -.02], [.162, .145, .165], undefined, 10);
      f.oval(0x1f1916, [0, .35, -.05], [.085, .095, .085], undefined, 8);
      for (const s of sides) {
        f.box(ink, [s * .072, .085, .148], [.05, .014, .016], [0, 0, s * .25]);
        f.box(ink, [s * .085, .04, .145], [.055, .014, .016], [0, 0, s * -.2]);
      }
      f.oval(ivory, [-.07, .43, -.04], [.034, .18, .016], [-.2, 0, .26]);
      f.oval(ink, [.07, .41, -.04], [.034, .16, .016], [-.2, 0, -.26]);
      break;
    }
    case 'shaolin': {
      // Iconic clean-shaven Shaolin monk head with six golden incense dots & calm determined brows
      f.oval(0xe0b284, [0, .18, -.015], [.154, .165, .162], undefined, 10);
      for (const x of [-.045, 0, .045]) {
        f.gem(0x8c5634, [x, .245, .135], [.012, .012, .01]);
        f.gem(0x8c5634, [x, .275, .118], [.012, .012, .01]);
      }
      for (const s of sides) f.box(ink, [s * .058, .178, .148], [.058, .016, .012], [0, 0, s * -.22]);
      break;
    }
    case 'landsknecht': {
      // Extravagant wide-slashed Renaissance German beret (Barett) bursting with huge sweeping ostrich plumes!
      f.rings([p.dark, p.cloth, gold], [
        [.165, .19, .2], [.225, .36, .34, 0, -.02], [.275, .32, .3, 0, -.03],
      ], 12);
      for (let i = 0; i < 4; i++) {
        const a = -0.7 + i * 0.48;
        f.oval(i % 2 ? ivory : p.bright, [Math.sin(a) * .28, .33 + Math.cos(a) * .12, -.06 - i * .03], [.075, .24, .03], [-.35, 0, -a * .9]);
      }
      beard(f, 0x7d4c2a, 0xa8693a, .12);
      break;
    }
    case 'terracotta': {
      // Qin Dynasty clay-sculpted warrior topknot bun, hair ribbons & stone-carved brow
      const clay = 0xb88b6d;
      const clayDark = 0x8f674d;
      f.oval(clay, [0, .17, -.02], [.162, .165, .165], undefined, 10);
      f.rings([clayDark, clay], [[.28, .065, .065], [.38, .078, .078]], 8);
      f.box(clayDark, [0, .25, .12], [.24, .032, .04]);
      for (const s of sides) f.oval(clayDark, [s * .05, .045, .15], [.058, .024, .024], [0, 0, -.25 * s]);
      break;
    }
    case 'napoleonic': {
      // Towering Imperial French Old Guard bearskin cap with golden front plate, cords & red/team plume
      f.rings([0x1b1817, 0x241f1d, 0x181514], [
        [.16, .205, .212], [.34, .218, .225], [.54, .205, .212], [.58, .14, .145],
      ], 12);
      f.box(gold, [0, .28, .212], [.16, .16, .032]);
      f.oval(p.bright, [-.18, .44, .12], [.045, .21, .03], [-.1, 0, .12]);
      f.path(ivory, [[-.19, .24, .13], [0, .21, .23], [.19, .24, .13]], .018);
      for (const s of sides) f.oval(0x3a2a20, [s * .058, .044, .156], [.068, .028, .028], [0, 0, -.28 * s]);
      break;
    }
    case 'grenadier': {
      // Early black-powder brass mitre cap with flaming grenade emblem & soot-smudged mustache
      f.rings([p.dark, p.cloth, gold], [
        [.165, .19, .2], [.28, .175, .185], [.48, .10, .12],
      ], 10);
      f.plate(gold, [[-.16, .17], [.16, .17], [.11, .46], [0, .54], [-.11, .46]], [0, 0, .16], .032);
      f.gem(0xff5a12, [0, .33, .19], [.045, .062, .024]);
      f.gem(0xffe052, [0, .39, .195], [.028, .04, .018]);
      for (const s of sides) f.oval(0x302624, [s * .058, .044, .156], [.068, .028, .028], [0, 0, -.28 * s]);
      break;
    }
    case 'usMarine': {
      // Iconic WWII American M1 steel helmet with camo netting & chinstrap
      const olive = 0x556442;
      const oliveDark = 0x3b472d;
      f.rings([oliveDark, olive, olive], [
        [.152, .205, .222, -.02, -.018], [.192, .202, .218, -.02, -.012],
        [.285, .176, .192], [.348, .105, .112], [.365, .032, .038],
      ], 12);
      f.box(oliveDark, [0, .178, .188], [.24, .028, .072], [.18, 0, 0]);
      f.rings(0x2d3622, [[.195, .208, .224], [.23, .204, .22]], 12);
      for (const s of sides) f.rod(leather, [s * .145, .165, .02], [s * .085, .01, .125], .012);
      break;
    }
    case 'phalanx': {
      // Macedonian Phrygian bronze helmet with forward-curling crest & cheekguards
      f.rings([bronze, bronze, gold], [
        [.155, .195, .212, -.02], [.25, .18, .195], [.36, .115, .135, .05], [.43, .062, .08, .09],
      ], 10);
      f.box(bronze, [0, .17, .19], [.26, .032, .06], [.22, 0, 0]);
      for (const s of sides) f.plate(bronze, [[s * .145, .15], [s * .19, .02], [s * .12, -.02], [s * .11, .12]], [0, 0, .06], .022);
      f.gem(p.cloth, [0, .43, .1], [.04, .05, .09]);
      break;
    }
    case 'dacian': {
      // Iconic Dacian curved crimson pileus felt cap & rugged beard
      f.rings([0x8f2222, 0xb82e2e, 0xd43b3b], [
        [.155, .192, .205], [.245, .165, .18], [.345, .105, .125, .06], [.41, .048, .06, .12],
      ], 10);
      f.oval(0x6e472a, [0, -.01, .08], [.145, .078, .115]);
      for (const s of sides) f.oval(0x6e472a, [s * .055, .045, .15], [.062, .028, .028], [0, 0, -.25 * s]);
      break;
    }
    case 'varangian': {
      // Gilded Byzantine Spangenhelm with mail aventail & imperial purple plume
      f.rings([gold, silver, gold, silver], [
        [.16, .2, .215], [.245, .188, .198], [.345, .125, .135], [.44, .036, .04],
      ], 10);
      f.box(gold, [0, .105, .195], [.044, .16, .028]);
      f.rings(0x525d6d, [[.06, .195, .2], [.16, .195, .205]], 10);
      f.rod(0x6e2b9e, [0, .42, -.02], [0, .5, -.14], .042, .024, 6);
      f.oval(0x9a5422, [0, -.015, .075], [.14, .085, .11]);
      break;
    }
    case 'iberian': {
      // Celtiberian bronze ridge helmet with sweeping horsehair crest
      f.rings([bronze, 0xa87638, bronze], [
        [.155, .19, .205], [.275, .178, .19], [.35, .105, .12],
      ], 10);
      f.plate(0xb82828, [[0, .34], [0, .47], [-.02, .45], [-.02, .30]], [0, 0, -.04], .038);
      for (const s of sides) f.rod(0xb82828, [s * .015, .44, -.02], [s * .015, .36, -.22], .032, .018, 5);
      break;
    }
    case 'kushite': {
      // Nubian golden brow circlet with tall white ostrich plume & bead braids
      f.oval(0x231a16, [0, .195, -.02], [.172, .148, .175], undefined, 10);
      f.rings(gold, [[.17, .185, .195], [.215, .182, .192]], 12);
      f.gem(0x25a8c4, [0, .195, .188], [.032, .042, .018]);
      f.rod(ivory, [0, .23, .16], [0, .48, .08], .028, .012, 5);
      f.oval(ivory, [0, .45, .09], [.048, .1, .022], [.25, 0, 0]);
      break;
    }
    case 'kalari': {
      // Kalaripayattu hair topknot, red cloth headband & crimson forehead tilak
      f.oval(0x1f1916, [0, .195, -.018], [.165, .145, .168], undefined, 10);
      f.oval(0x1f1916, [0, .34, -.05], [.08, .09, .08], undefined, 8);
      f.rings(0xc82a2a, [[.16, .176, .188], [.21, .174, .185]], 12);
      f.gem(0xe02828, [0, .125, .168], [.018, .026, .014]);
      break;
    }
    case 'scythian': {
      // Pointed felt Scythian bashlyk cap with patterned trim & gold brow band
      f.rings([gold, 0x267a7e, 0x1e6064, 0xc93838], [
        [.16, .192, .205], [.26, .175, .188], [.37, .105, .12, -.02], [.48, .038, .05, -.06],
      ], 10);
      for (const s of sides) f.plate(0x267a7e, [[s * .14, .17], [s * .2, .02], [s * .12, -.02], [s * .1, .14]], [0, 0, -.02], .024);
      break;
    }
    case 'assyrian': {
      // Conical pointed bronze Assyrian helmet + royal squared curled beard
      f.rings([bronze, 0x8a6d38, bronze, gold], [
        [.155, .192, .208], [.265, .172, .185], [.40, .105, .115], [.52, .026, .03],
      ], 10);
      f.box(0x1f1b1a, [0, -.045, .125], [.2, .16, .115]);
      for (const s of sides) f.rod(0x1f1b1a, [s * .07, .02, .155], [s * .07, -.11, .145], .028, .026, 6);
      break;
    }
    case 'cataphract': {
      // Parthian bronze-and-iron scale mask helmet with tall crest
      f.rings([bronze, silver, bronze, gold], [
        [.145, .195, .212], [.25, .188, .198], [.375, .125, .135], [.455, .042, .048],
      ], 10);
      // Full bronze face mask guard
      f.plate(bronze, [[-.15, .16], [.15, .16], [.12, -.05], [0, -.09], [-.12, -.05]], [0, 0, .168], .028);
      for (const s of sides) f.box(ink, [s * .06, .085, .192], [.058, .024, .018]);
      f.box(p.cloth, [0, .44, -.04], [.052, .085, .18]);
      break;
    }
    case 'celtic': {
      // Iconic horned bronze Montefortino helmet + wild copper moustache + blue woad paint!
      f.rings([bronze, 0xa87c3e, bronze], [
        [.155, .192, .208], [.275, .175, .188], [.345, .085, .092],
      ], 10);
      for (const s of sides) {
        f.rod(ivory, [s * .14, .25, .02], [s * .28, .38, .04], .042, .016, 6);
        f.oval(0xc45a22, [s * .06, .038, .158], [.076, .032, .03], [0, 0, -.32 * s]);
        f.box(0x2864d4, [s * .085, .088, .152], [.052, .024, .014]);
      }
      break;
    }
    case 'gurkha': {
      // Tilted olive slouch hat with turned-up brim & gold crossed-kukri badge
      const khaki = 0x626b42;
      const band = 0x3b4228;
      f.rings([khaki, band, khaki], [
        [.175, .21, .215], [.225, .18, .185], [.32, .148, .155],
      ], 12);
      f.oval(khaki, [0, .178, 0], [.31, .022, .29], [0, 0, -.14], 14);
      f.gem(gold, [.14, .245, .12], [.032, .026, .016]);
      break;
    }
    case 'carthaginian': {
      // Imperial white/purple Carthaginian Thracian crested helm
      f.rings([gold, bronze, gold], [
        [.155, .195, .21], [.26, .18, .192], [.355, .112, .125],
      ], 10);
      f.plate(0x6e2b9e, [[0, .35], [0, .50], [-.06, .48], [-.1, .34]], [0, 0, -.02], .042);
      for (const s of sides) f.plate(bronze, [[s * .14, .14], [s * .18, .01], [s * .11, -.02], [s * .1, .12]], [0, 0, .06], .02);
      break;
    }
    case 'caveman': {
      // Wild messy Stone Age dark hair + heavy brow ridge + rugged beard!
      f.oval(0x3a2418, [0, .21, -.03], [.22, .185, .225], undefined, 9);
      for (let i = -2; i <= 2; i++) f.oval(0x4a2e1e, [i * .08, .3, -.06 + Math.abs(i) * .03], [.085, .11, .11], [0, 0, i * .22], 6);
      f.box(skin, [0, .145, .16], [.22, .052, .06]);
      f.oval(0x3a2418, [0, -.02, .08], [.17, .115, .13]);
      break;
    }
    case 'neanderthal': {
      // Shaggy prehistoric fur headband + mammoth tooth + heavy rugged beard
      f.oval(0x4d3526, [0, .22, -.02], [.21, .17, .215], undefined, 9);
      f.rings(0x7a5436, [[.16, .205, .215], [.22, .205, .215]], 10);
      f.rod(ivory, [.1, .21, .18], [.14, .29, .18], .026, .006, 5);
      f.oval(0x4d3526, [0, -.03, .085], [.18, .12, .135]);
      break;
    }
    case 'boneArcher': {
      // Paleolithic skull/antler bone headdress & dark painted cheek stripes
      f.oval(0x2d201a, [0, .2, -.02], [.18, .15, .185], undefined, 9);
      f.rings(leather, [[.16, .188, .198], [.2, .188, .198]], 10);
      for (const s of sides) {
        f.rod(ivory, [s * .14, .22, .04], [s * .32, .44, -.04], .03, .01, 5);
        f.rod(ivory, [s * .22, .32, .01], [s * .24, .46, .06], .018, .006, 4);
        f.box(0xd93838, [s * .09, .08, .15], [.05, .022, .014]);
      }
      break;
    }
    case 'slinger': {
      // Agile tribal ochre cloth headband with trailing tails
      f.oval(0x231a16, [0, .2, -.02], [.172, .145, .176], undefined, 9);
      f.rings(p.cloth, [[.155, .182, .192], [.21, .18, .19]], 10);
      f.rod(p.cloth, [.04, .18, -.18], [.14, .06, -.34], .026, .016, 5);
      break;
    }
    case 'jungleHunter': {
      // Vivid multi-colored jungle feather crown & white tribal face paint
      f.oval(0x1f1916, [0, .19, -.02], [.172, .145, .176], undefined, 9);
      f.rings(0xc89a42, [[.155, .182, .19], [.195, .18, .188]], 10);
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.28;
        const col = i % 2 === 0 ? 0xe03232 : i === -1 || i === 1 ? 0xffcf38 : 0x25a8c4;
        f.rod(col, [Math.sin(a) * .12, .22, -.06], [Math.sin(a) * .28, .48 - Math.abs(i) * .03, -.14], .026, .01, 5);
      }
      for (const s of sides) f.box(ivory, [s * .085, .085, .15], [.048, .018, .014]);
      break;
    }
    case 'masai': {
      // Iconic Maasai ochre-braided hair crest & bead headband
      f.oval(0x261a14, [0, .2, -.02], [.172, .148, .176], undefined, 9);
      f.rings(0xc82424, [[.155, .18, .19], [.2, .18, .188]], 12);
      for (let i = -1; i <= 1; i++) f.rod(0x9e3a20, [i * .06, .24, -.04], [i * .07, .12, -.24], .038, .022, 5);
      f.gem(ivory, [0, .18, .188], [.032, .032, .014]);
      break;
    }
    case 'apache': {
      // Woven headband with two bold upright eagle feathers!
      f.oval(0x1f1916, [0, .195, -.02], [.178, .15, .182], undefined, 9);
      f.rings(0x2eb8b8, [[.155, .185, .195], [.2, .182, .192]], 10);
      f.rod(0x1f1916, [.08, .22, -.12], [.14, .46, -.22], .028, .012, 5);
      f.oval(ivory, [.13, .42, -.2], [.042, .09, .018], [.2, 0, -.2]);
      f.rod(0x1f1916, [-.08, .22, -.12], [-.14, .43, -.22], .026, .012, 5);
      f.oval(0xd93838, [-.12, .4, -.2], [.036, .078, .018], [.2, 0, .2]);
      break;
    }
    case 'amazon': {
      // Bronze warrior circlet, swept hair & crimson feather crest
      f.oval(0x6e3a1e, [0, .2, -.03], [.182, .158, .185], undefined, 9);
      f.rings(gold, [[.155, .184, .194], [.205, .182, .192]], 12);
      f.rod(0xb82828, [0, .26, -.08], [0, .48, -.2], .038, .014, 5);
      f.oval(0x6e3a1e, [0, .12, -.2], [.08, .18, .08], undefined, 7);
      break;
    }
    case 'assassin': {
      // Iconic peaked ivory hood with subtle shadow brow & crimson trim!
      f.rings([ivory, ivory, ivory], [
        [.14, .21, .225], [.26, .195, .21], [.41, .09, .14, .06],
      ], 10);
      f.plate(ivory, [[0, .42], [-.14, .22], [0, .18], [.14, .22]], [0, 0, .17], .03);
      f.box(0xb82424, [0, .155, .18], [.24, .026, .024]);
      f.box(ivory, [0, -.02, .135], [.22, .11, .09]);
      break;
    }
    case 'ronin': {
      // Giant wide woven bamboo kasa straw hat shading the eyes!
      f.oval(0x1f1916, [0, .2, -.02], [.17, .145, .175], undefined, 9);
      f.rings([0xd4a955, 0xc29542, 0xb08232], [
        [.18, .44, .44], [.26, .28, .28], [.34, .08, .08], [.37, .02, .02],
      ], 16);
      f.rod(leather, [0, .18, .02], [0, -.06, .12], .014, .012, 4);
      break;
    }
    case 'plagueDoctor': {
      // Unmistakable white curved beaked plague mask + wide black brim hat + glowing goggles!
      f.oval(0x1a1c24, [0, .14, -.01], [.182, .19, .188], undefined, 10);
      // Iconic white beak curving forward & slightly down
      f.rod(ivory, [0, .09, .14], [0, -.04, .46], .098, .016, 8);
      for (const s of sides) f.gem(gold, [s * .072, .105, .168], [.045, .045, .028]);
      // Wide-brimmed black leather hat
      f.oval(0x14161d, [0, .21, 0], [.36, .024, .36], undefined, 14);
      f.rings([0x14161d, 0x262934], [[.21, .19, .19], [.38, .16, .16]], 12);
      break;
    }
    case 'pict': {
      // Wild spiky lime-washed hair & blue swirling woad stripes!
      for (let i = -3; i <= 3; i++) {
        f.rod(0xd8e0e8, [i * .045, .21, -.02], [i * .085, .44 - Math.abs(i) * .025, -.05 + (i % 2) * .04], .042, .008, 5);
      }
      for (const s of sides) f.box(0x2864d4, [s * .085, .085, .152], [.055, .026, .014], [0, 0, s * .25]);
      break;
    }
    case 'boomerang': {
      // Outback ochre-painted tribal headband + trailing feather
      f.oval(0x241812, [0, .2, -.02], [.176, .148, .18], undefined, 9);
      f.rings(0xc85a24, [[.155, .185, .195], [.2, .182, .19]], 10);
      f.rod(ivory, [.1, .21, -.08], [.22, .44, -.16], .026, .01, 5);
      for (const s of sides) f.box(ivory, [s * .085, .08, .15], [.052, .018, .012]);
      break;
    }
    case 'thief': {
      // Dark hooded rogue cowl + lower face bandana scarf!
      f.rings([0x24262e, 0x1c1e26, 0x14161d], [[.14, .21, .225], [.26, .192, .205], [.36, .09, .12, .04]], 10);
      f.box(0x2e313b, [0, -.01, .125], [.24, .12, .11]);
      f.box(leather, [0, .14, .17], [.24, .03, .02]);
      break;
    }
    case 'flamethrower': {
      // Heavy steel M1/fire helmet + black rubber gas mask + glowing brass welding goggles!
      f.rings([0x3d443c, 0x4f574b, 0x4f574b], [[.16, .225, .24], [.26, .21, .22], [.34, .11, .11]], 12);
      f.oval(0x1f2224, [0, .02, .13], [.16, .12, .11], undefined, 9);
      f.rod(0x2b2e30, [0, -.02, .2], [0, -.08, .32], .072, .088, 8);
      for (const s of sides) f.gem(0xff8c2b, [s * .078, .115, .178], [.048, .048, .03]);
      break;
    }
    case 'medic': {
      // Crisp white painted steel medical helmet with iconic red cross circle!
      f.rings([ivory, ivory, ivory], [[.16, .222, .238], [.26, .208, .22], [.34, .12, .12]], 12);
      f.oval(ivory, [0, .23, .21], [.09, .09, .022], undefined, 12);
      f.box(0xd92626, [0, .23, .228], [.12, .036, .016]);
      f.box(0xd92626, [0, .23, .228], [.036, .12, .016]);
      break;
    }
    case 'golem': {
      // Blocky mossy granite boulder head with blazing amber rune brow!
      f.box(0x767a72, [0, .14, .01], [.36, .34, .34]);
      f.box(0x526e44, [0, .32, -.02], [.34, .06, .3]);
      f.box(0xffc938, [0, .21, .185], [.18, .038, .018]);
      f.box(0xffaa22, [0, .14, .185], [.036, .12, .018]);
      break;
    }
    case 'titan': {
      // Colossal obsidian horned crown wreathed in blazing solar lava fire!
      f.rings([0x281c1a, 0x3b2622, 0xff5a14], [[.14, .21, .22], [.28, .22, .23], [.44, .12, .12]], 10);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        f.rod(gold, [Math.cos(a) * .18, .28, Math.sin(a) * .18], [Math.cos(a) * .3, .58, Math.sin(a) * .3], .042, .008, 5);
        f.gem(0xffcf38, [Math.cos(a) * .26, .48, Math.sin(a) * .26], [.045, .08, .045]);
      }
      break;
    }
    case 'anubis': {
      // Iconic towering Egyptian black jackal ears, pointed snout & gilded nemes headdress!
      f.oval(0x181a20, [0, .16, .02], [.185, .17, .2], undefined, 10);
      f.box(0x181a20, [0, .06, .24], [.14, .12, .3]);
      f.gem(gold, [0, .08, .38], [.05, .04, .04]);
      for (const s of sides) {
        // Tall razor-pointed jackal ears
        f.rod(0x181a20, [s * .1, .28, -.02], [s * .14, .72, -.06], .062, .01, 5);
        f.rod(gold, [s * .1, .3, .02], [s * .135, .64, -.02], .028, .006, 4);
        // Gilded nemes cheek flaps
        f.box(gold, [s * .21, .08, .02], [.08, .32, .22]);
        f.box(0x2856a8, [s * .22, .14, .02], [.085, .06, .225]);
      }
      break;
    }
    case 'wukong': {
      // Monkey King golden magic fillet headband + twin soaring red pheasant tail plumes!
      f.oval(0x8c5624, [0, .2, -.02], [.19, .16, .19], undefined, 9);
      f.hoop(gold, [0, .2, .02], .195, .028, undefined, [0, 0, 0], 14);
      f.gem(gold, [0, .21, .2], [.052, .042, .03]);
      for (const s of sides) {
        f.path(0xe02828, [[s * .06, .24, .04], [s * .28, .58, -.16], [s * .48, .82, -.52], [s * .52, .68, -.88]], .024);
      }
      break;
    }
    case 'thor': {
      // Mighty Norse winged silver helm + booming red beard!
      f.rings([silver, iron, silver], [[.155, .21, .22], [.28, .195, .205], [.36, .1, .1]], 10);
      f.oval(0xb84a20, [0, -.05, .09], [.18, .14, .14], undefined, 8);
      for (const s of sides) {
        f.plate(ivory, [[s * .2, .18], [s * .42, .42], [s * .38, .28], [s * .22, .12]], [0, 0, 0], .024);
      }
      break;
    }
    case 'garuda': {
      // Radiant golden Hindu eagle crown + sharp golden beak mask!
      f.rings([gold, 0xffd24d, gold], [[.16, .2, .21], [.28, .18, .19], [.48, .06, .06]], 10);
      f.rod(0xffa826, [0, .09, .14], [0, -.02, .4], .088, .01, 6);
      f.gem(0xe02828, [0, .28, .195], [.045, .055, .024]);
      break;
    }
    case 'medusa': {
      // Emerald Gorgon crown of writhing green cobra snakes!
      f.oval(0x285432, [0, .18, -.01], [.185, .155, .19], undefined, 9);
      f.hoop(gold, [0, .16, 0], .19, .026, undefined, [0, 0, 0], 14);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const cx = Math.cos(a), cz = Math.sin(a);
        f.rod(0x2eb84a, [cx * .14, .22, cz * .14], [cx * .28, .38 + (i % 2) * .08, cz * .28], .034, .014, 5);
        f.gem(0x9eff38, [cx * .29, .39 + (i % 2) * .08, cz * .29], [.028, .02, .035]);
      }
      break;
    }
    case 'oni': {
      // Towering crimson Japanese ogre with wild white mane & ivory horns!
      f.oval(ivory, [0, .22, -.04], [.23, .19, .24], undefined, 9);
      for (const s of sides) {
        f.rod(gold, [s * .11, .24, .08], [s * .18, .54, .16], .048, .008, 6);
        f.rod(ivory, [s * .09, -.02, .16], [s * .09, .07, .17], .024, .004, 4);
      }
      f.box(0x2a1414, [0, .14, .165], [.24, .042, .05]);
      break;
    }
  }
}

export function plume(f: Forge, p: Palette) {
  const pts: V3[] = [[0, 0, 0], [0, .093, -.054], [0, .119, -.149], [0, .094, -.226], [0, .04, -.296], [0, -.102, -.35], [0, -.21, -.357]];
  for (let i = 1; i < pts.length; i++) {
    f.rod(i < 4 ? p.bright : p.cloth, pts[i - 1], pts[i], .084 - .008 * i, .08 - .011 * i);
    f.oval(p.paint, pts[i - 1], [.077 - .008 * i, .069 - .006 * i, .07]);
  }
}