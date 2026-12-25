import * as THREE from 'three';
import { branch, Forge, gold, iron, matte, type V3 } from './forge';
import { lightRig } from './lighting';
import type { ArenaId, Team } from './units';

const TAU = 2 * Math.PI;

function generator(seed: number) {
  return (a = 0, b = 1) => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return a + (b - a) * seed / 4294967296;
  };
}
type Random = ReturnType<typeof generator>;

function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface ArenaPalette {
  skyLow: number; skyMid: number; skyHigh: number; skyTop: number;
  fog: number;
  groundLight: number; groundDark: number; groundAccent: number;
  mtnLow: number; mtnMid: number; mtnTop: number;
  cloudTint: number;
  particleCol: number;
  particleDirY: number;
}

const ARENA_PALETTES: Record<ArenaId, ArenaPalette> = {
  meadow: {
    skyLow: 0xfff9dc, skyMid: 0x9ceaf8, skyHigh: 0x38bcf1, skyTop: 0x328ee5,
    fog: 0xc0e7f8, groundLight: 0xacc85d, groundDark: 0x6ead4a, groundAccent: 0xd3cd71,
    mtnLow: 0x538cbd, mtnMid: 0x79b8d1, mtnTop: 0xc1e3ea, cloudTint: 0xffffff,
    particleCol: 0xffffc3, particleDirY: 0,
  },
  fortress: {
    skyLow: 0xfbeed6, skyMid: 0x9fdaf0, skyHigh: 0x459ad6, skyTop: 0x2f6cb8,
    fog: 0xbdd8ea, groundLight: 0x9e9d93, groundDark: 0x787a74, groundAccent: 0xb5ab92,
    mtnLow: 0x5d7691, mtnMid: 0x8599ad, mtnTop: 0xd1dde6, cloudTint: 0xfff8eb,
    particleCol: 0xffe4a8, particleDirY: .25,
  },
  desert: {
    skyLow: 0xffd99c, skyMid: 0xffae66, skyHigh: 0xe67c4c, skyTop: 0x4d73b8,
    fog: 0xf4c790, groundLight: 0xe8be6d, groundDark: 0xc78f46, groundAccent: 0xf5d690,
    mtnLow: 0xb8663d, mtnMid: 0xd6894d, mtnTop: 0xf2ba7e, cloudTint: 0xffe5c2,
    particleCol: 0xffdfa8, particleDirY: -.1,
  },
  snow: {
    skyLow: 0xe6f4ff, skyMid: 0x9fc9e8, skyHigh: 0x5c8ab5, skyTop: 0x32517d,
    fog: 0xd2e8f7, groundLight: 0xebf4fc, groundDark: 0xbdd4e8, groundAccent: 0xffffff,
    mtnLow: 0x5b7694, mtnMid: 0x9bb5cc, mtnTop: 0xf0f8ff, cloudTint: 0xeef7ff,
    particleCol: 0xffffff, particleDirY: -1.1,
  },
  volcano: {
    skyLow: 0xff6b2b, skyMid: 0x992b1f, skyHigh: 0x401a24, skyTop: 0x1c101a,
    fog: 0x6b2822, groundLight: 0x3c363b, groundDark: 0x242026, groundAccent: 0x573b33,
    mtnLow: 0x2e2329, mtnMid: 0x4a2626, mtnTop: 0xff5a1a, cloudTint: 0x945247,
    particleCol: 0xff8826, particleDirY: 1.4,
  },
  trench: {
    skyLow: 0xbec9cc, skyMid: 0x8d9ea6, skyHigh: 0x627380, skyTop: 0x44525e,
    fog: 0x9ba9b0, groundLight: 0x7a6c55, groundDark: 0x544939, groundAccent: 0x636b4a,
    mtnLow: 0x505b63, mtnMid: 0x6b7780, mtnTop: 0x9aa6ad, cloudTint: 0xc9d2d6,
    particleCol: 0xd1d8dc, particleDirY: -.35,
  },
};

function makeSkyGeometry(pal: ArenaPalette) {
  const dome = new THREE.SphereGeometry(196, 36, 48);
  const pos = dome.getAttribute('position');
  const shades: number[] = [];
  const c = new THREE.Color();
  const cMid = new THREE.Color(pal.skyMid);
  const cHigh = new THREE.Color(pal.skyHigh);
  const cTop = new THREE.Color(pal.skyTop);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, pos.getY(i) / 196);
    c.set(pal.skyLow).lerp(cMid, Math.min(1, t * 12));
    c.lerp(cHigh, THREE.MathUtils.smoothstep(t, .017, .298));
    c.lerp(cTop, THREE.MathUtils.smoothstep(t, .24, .68));
    shades.push(c.r, c.g, c.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  return dome;
}

function hill(x: number, z: number, close = false) {
  const r = Math.hypot(x, z);
  const weight = THREE.MathUtils.smoothstep(r, close ? 5.5 : 28, close ? 24 : 58);
  if (!weight) return 0;
  const n = 3.3 * Math.sin(.16 * x - .042 * z) * Math.sin(.082 * z + .71) + 2.6 * Math.cos(.17 * z - .076 * x);
  const castleHill = 5.2 - (Math.abs(x - 11) * .26 + Math.abs(z + 52) * .16);
  return weight * Math.max(.3, (3.56 + n) * (close ? .454 : 1), close ? 0 : castleHill);
}

function ground(close: boolean, random: Random, pal: ArenaPalette, arena: ArenaId) {
  const count = close ? 90 : 96;
  const span = close ? 34 : 119;
  const mesh = new THREE.PlaneGeometry(span * 2, span * 2, count, count);
  mesh.rotateX(-Math.PI / 2);
  const pos = mesh.getAttribute('position');
  const cols: number[] = [];
  const col = new THREE.Color(), light = new THREE.Color(pal.groundLight), shadow = new THREE.Color(pal.groundDark);
  const accent = new THREE.Color(pal.groundAccent);
  const lavaCol = new THREE.Color(0xff5e14);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + random(-.41, .41) * span / count;
    const z = pos.getZ(i) + random(-.41, .41) * span / count;
    const y = hill(x, z, close);
    pos.setXYZ(i, x, y + (close ? .004 : 0), z);
    const mix = .4 + .16 * Math.sin(x * .73 + z * .9) + .18 * Math.cos(z * .52 - x * .32) + random(-.14, .14);
    col.copy(light).lerp(shadow, mix);
    if (arena === 'volcano' && !close) {
      const r = Math.hypot(x, z);
      const lavaBand = Math.sin(x * .12 + z * .09) * Math.cos(z * .11 - x * .05);
      if (r > 24 && lavaBand > .58) col.lerp(lavaCol, .88);
    }
    if (arena === 'fortress' && Math.hypot(x, z) < 25) {
      // Cobblestone courtyard paving variation
      const cobble = ((Math.floor(x * 1.4) + Math.floor(z * 1.4)) & 1) ? .12 : -.06;
      col.offsetHSL(0, 0, cobble * .5);
    }
    if (close) {
      const dist = Math.hypot(x * .82, z);
      col.lerp(accent, .6 * (1 - THREE.MathUtils.smoothstep(dist, 0, 2.2)));
      if (dist > 22) pos.setY(i, y - (dist - 22) * .39);
    }
    cols.push(col.r, col.g, col.b);
  }
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  mesh.computeVertexNormals();
  const floor = new THREE.Mesh(mesh, new THREE.MeshLambertMaterial({ vertexColors: true }));
  floor.receiveShadow = true;
  return floor;
}

function landscape(f: Forge, random: Random, pal: ArenaPalette) {
  for (let i = 0; i < 38; i++) {
    const a = TAU * i / 38;
    const x = Math.sin(a) * 85, z = Math.cos(a) * 85;
    const h = random(7, 15) * (Math.abs(x) < 1 ? .647 : 1);
    const r = random(12, 21);
    const dx = random(-5, 5);
    f.rings([pal.mtnLow, pal.mtnMid, pal.mtnTop], [
      [-4, r, r, 0, z, x], [h * .64, r * .46, r * .45, 0, z, x + dx * .8],
      [h * .82, r * .29, r * .29, 1.29, z, x + dx], [h, r * .059, r * .09, 0, z, x + dx],
    ], 7, a);
  }
}

function tree(f: Forge, random: Random, x: number, y: number, z: number, size: number, style: 'oak' | 'pine' | 'palm' | 'dead') {
  const place = (a: number, b: number, c: number): V3 => [x + size * a, y + size * b, z + size * c];
  if (style === 'palm') {
    const lean = random(-.5, .5);
    f.rod(0x7c5034, place(0, -.15, 0), place(lean * .5, 1.8, 0), size * .2, size * .13, 6);
    f.rod(0x8c5b3b, place(lean * .5, 1.8, 0), place(lean, 3.4, 0), size * .13, size * .08, 6);
    for (let i = 0; i < 7; i++) {
      const a = i * TAU / 7;
      f.rod(0x4c8c38, place(lean, 3.35, 0), place(lean + Math.cos(a) * 1.4, 3.55, Math.sin(a) * 1.4), size * .12, size * .04, 4);
      f.rod(0x63a844, place(lean + Math.cos(a) * 1.4, 3.55, Math.sin(a) * 1.4), place(lean + Math.cos(a) * 2.2, 2.8, Math.sin(a) * 2.2), size * .08, size * .01, 4);
    }
    return;
  }
  if (style === 'pine') {
    f.rod(0x52342c, place(0, -.15, 0), place(0, 1.8, 0), size * .18, size * .1, 6);
    for (let i = 0; i < 4; i++) {
      const yy = 1.0 + i * .72;
      const rr = (1.35 - i * .26) * size;
      f.rod(0x2d5446, place(0, yy, 0), place(0, yy + .95, 0), rr, rr * .06, 7);
      f.rod(0xeef6ff, place(0, yy + .55, 0), place(0, yy + .98, 0), rr * .52, rr * .05, 7);
    }
    return;
  }
  if (style === 'dead') {
    f.rod(0x2a2428, place(0, -.15, 0), place(.2, 2.2, 0), size * .22, size * .08, 5);
    for (const s of [-1, 1]) f.rod(0x211c20, place(.15, 1.4, 0), place(s * .9, 2.4, .2 * s), size * .1, size * .02, 4);
    return;
  }
  const dir = random(-.33, .33);
  f.rod(0x633645, place(0, -.19, 0), place(dir, 1.2, 0), size * .235, size * .16, 6);
  f.rod(0x793c3a, place(dir, 1.11, 0), place(0, 2.72, -.16), size * .167, size * .078, 6);
  for (const s of [-1, 1]) {
    const dy = random(0, .4);
    f.rod(0x69323a, place(dir, 1.18 + dy, 0), place(s * .85, 1.47 + dy, 0), size * .123, size * .091, 5);
    f.rod(0x71333d, place(s * .83, 1.42 + dy, 0), place(s * 1.24, 2.38 + dy, 0), size * .093, size * .036, 5);
  }
  const greens = [0x438645, 0x65aa39, 0x7ebc35, 0x88c23e, 0x9eca3e];
  for (let i = 0; i < 9; i++) {
    const a = TAU * i / 8;
    const s = size * (i === 8 ? 1.384 : random(.81, 1.25));
    const h = random(2.08, 3.15);
    const p = i === 8 ? place(0, 3.35, 0) : place(Math.cos(a) * 1.024, h, Math.sin(a) * .878);
    f.gem(greens[i === 8 ? 4 : Math.floor((h - 2.08) * 3.64)], p, [s * 1.141, s * .88, s], [a, .34, random(-1, 1)], 1);
  }
}

const ivoryColor = 0xffefdc;
function castle(f: Forge, wallCol = 0xbabaca, paleCol = 0xebdcc6, roofCol = 0x2a62aa, cx = 11, cz = -53, baseY = 5.1) {
  const trim = paleCol;
  function tower(x: number, z: number, y: number, r: number, roof: boolean) {
    f.rings([wallCol, paleCol, trim, ivoryColor], [[baseY - 4, r * 1.3, r * 1.3, 0, z, x], [baseY, r, r, 0, z, x], [y - .45, r, r, 0, z, x], [y - .162, r * 1.17, r * 1.17, 0, z, x], [y, r * 1.17, r * 1.17, 0, z, x]], 8);
    if (roof) {
      f.rod(roofCol, [x, y, z], [x, y + r * 2.3, z], r * 1.28, .037, 8);
      f.rod(roofCol, [x, y - .03, z], [x, y + r * .25, z], r * 1.31, r * 1.127, 8);
    } else {
      for (let i = 0; i < 8; i++) f.box(paleCol, [x + Math.sin(i * TAU / 8) * r, y + .16, z + Math.cos(i * TAU / 8) * r], [r * .45, .416, r * .28], [0, i * TAU / 8, 0]);
    }
    for (const a of [0, -TAU / 8, TAU / 8]) f.box(0x253860, [x + Math.sin(a) * r, y - 1, z + Math.cos(a) * r], [r * .192, .605, .11], [0, a, 0]);
  }
  f.box(wallCol, [cx, baseY, cz], [11, 3.64, 2]);
  f.box(trim, [cx + .11, baseY + .9, cz - 1], [5.11, 5.432, 3.51]);
  for (let i = 0; i < 12; i++) f.box(trim, [cx - 5 + i * .912, baseY + 1.885, cz + .84], [.53, .72, .56]);
  f.box(0x28354e, [cx, baseY + .17, cz + 1.03], [1.11, 2.03, .338]);
  f.oval(0x28354e, [cx, baseY + 1.06, cz + 1.02], [.586, .689, .25]);
  tower(cx - 4.95, cz + 1, baseY + 2.47, .995, true);
  tower(cx + 5.05, cz + 1, baseY + 2.32, .95, true);
  tower(cx - 2.36, cz + .2, baseY + 3.62, .874, false);
  tower(cx + 2.67, cz - .6, baseY + 4.09, .91, true);
  tower(cx + .17, cz - 1.2, baseY + 5.05, 1.27, true);
  for (const [x, z, y] of [[cx - 5, cz + 1, baseY + 4.5], [cx + .17, cz - 1.2, baseY + 7.85], [cx + 5, cz + 1, baseY + 4.37]]) {
    f.rod(0x805243, [x, y, z], [x, y + 1.29, z], .046);
    f.tri(0xeb4441, [x, y + .56, z], [x, y + 1.27, z], [x + 1.41, y + .88, z]);
  }
}

// Playable perimeter fort walls, gatehouses, watchtowers & bunkers around the battlefield!
function buildPlayableFort(f: Forge, arena: ArenaId) {
  if (arena === 'meadow') return;

  if (arena === 'trench') {
    // WWII Concrete Pillbox Bunkers, Sandbag Walls, Barbed Wire Posts & Anti-Tank Hedgehogs!
    const concrete = 0x828784;
    const concreteDark = 0x5d6360;
    const sandbag = 0xa89670;
    for (const side of [-1, 1]) {
      const bx = side * 24;
      // Concrete Bunker
      f.box(concrete, [bx, 1.6, -12], [6.4, 3.2, 5.2]);
      f.box(concreteDark, [bx, 3.35, -12], [7.0, .48, 5.8]);
      f.box(0x161b1e, [bx - side * 3.15, 2.0, -12], [.4, .58, 3.2]); // firing slit
      f.box(concrete, [bx, 1.6, 12], [6.4, 3.2, 5.2]);
      f.box(concreteDark, [bx, 3.35, 12], [7.0, .48, 5.8]);
      f.box(0x161b1e, [bx - side * 3.15, 2.0, 12], [.4, .58, 3.2]);
      // Sandbag barricades
      for (let z = -8; z <= 8; z += 1.7) {
        if (Math.abs(z) < 2.2) continue;
        for (let row = 0; row < 3; row++) {
          f.oval(row % 2 ? sandbag : 0x91805d, [side * 20.5, .32 + row * .36, z + (row % 2) * .3], [.55, .26, .75]);
        }
      }
      // Steel Czech Hedgehogs (anti-tank obstacles)
      for (const hz of [-17, -6, 6, 17]) {
        const hx = side * 18.5;
        f.rod(iron, [hx - .7, 0, hz - .7], [hx + .7, 1.4, hz + .7], .07);
        f.rod(iron, [hx + .7, 0, hz - .7], [hx - .7, 1.4, hz + .7], .07);
        f.rod(iron, [hx, 0, hz + .8], [hx, 1.4, hz - .8], .07);
      }
    }
    // Ruined bombed stone wall at north flank
    f.box(0x7c766d, [-4, 2.1, -24], [14, 4.2, 1.4]);
    f.box(0x635d55, [8, 1.5, -24], [8, 3.0, 1.4]);
    return;
  }

  // Medieval Stone Fortress / Desert Sandstone Citadel / Frozen Keep / Obsidian Volcano Fort
  const wallCol = arena === 'desert' ? 0xd9a76a : arena === 'snow' ? 0x677a8c : arena === 'volcano' ? 0x26202b : 0x8e939e;
  const trimCol = arena === 'desert' ? 0xedd09c : arena === 'snow' ? 0xdcebf7 : arena === 'volcano' ? 0x452b30 : 0xb8bcc7;
  const roofCol = arena === 'desert' ? 0xc47b3b : arena === 'snow' ? 0x2a4563 : arena === 'volcano' ? 0xff4d14 : 0x2b5da3;
  const fireCol = arena === 'volcano' ? 0xff621a : 0xff9e24;

  const towerAt = (x: number, z: number, h: number, r: number) => {
    f.rings([wallCol, trimCol, wallCol], [[0, r * 1.12, r * 1.12, 0, z, x], [h - .6, r, r, 0, z, x], [h, r * 1.14, r * 1.14, 0, z, x]], 10);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      f.box(trimCol, [x + Math.sin(a) * r, h + .45, z + Math.cos(a) * r], [.85, .85, .55], [0, a, 0]);
    }
    if (arena === 'desert') {
      f.oval(roofCol, [x, h + .3, z], [r * .85, r * .8, r * .85], undefined, 10);
    } else if (arena !== 'volcano') {
      f.rod(roofCol, [x, h + .2, z], [x, h + r * 2.1, z], r * 1.18, .08, 10);
    } else {
      // Obsidian jagged crown + glowing lava beacon
      f.gem(0xff5a12, [x, h + 1.1, z], [.85, 1.2, .85], undefined, 1);
    }
  };

  // Back wall rampart (north edge behind showcase / battleground)
  f.box(wallCol, [0, 3.2, -26.5], [46, 6.4, 2.8]);
  for (let x = -22; x <= 22; x += 2.6) {
    f.box(trimCol, [x, 6.85, -25.3], [1.4, 1.0, .9]);
  }
  // Grand arched Fort Gatehouse at north center
  f.box(trimCol, [0, 4.6, -26.2], [9.5, 9.2, 4.2]);
  f.box(0x1b2130, [0, 2.4, -24.1], [4.2, 4.8, .6]);
  f.oval(0x1b2130, [0, 4.8, -24.1], [2.1, 1.8, .5]);
  // Iron portcullis bars
  for (let i = -3; i <= 3; i++) f.rod(iron, [i * .56, 0, -24.05], [i * .56, 6.2, -24.05], .06);
  for (let y = 1; y <= 5; y += 1.2) f.rod(iron, [-2.1, y, -24.05], [2.1, y, -24.05], .06);

  // Side fort walls (East & West flanks behind each army)
  for (const s of [-1, 1]) {
    f.box(wallCol, [s * 28, 3.0, -7], [2.6, 6.0, 38]);
    for (let z = -24; z <= 10; z += 2.8) {
      f.box(trimCol, [s * 26.9, 6.4, z], [.9, .95, 1.4]);
    }
    // Corner & gate watchtowers
    towerAt(s * 27.5, -26.5, 10.5, 2.8);
    towerAt(s * 27.5, 12.5, 9.5, 2.6);
    towerAt(s * 6.5, -26.2, 11.2, 2.1);

    // Flaming War Braziers flanking the fort courtyard!
    for (const [bx, bz] of [[s * 9.5, -21], [s * 22, -10], [s * 22, 8]]) {
      f.rod(iron, [bx, 0, bz], [bx, 1.9, bz], .24, .34, 7);
      f.oval(iron, [bx, 2.0, bz], [.56, .28, .56], undefined, 8);
      f.gem(fireCol, [bx, 2.45, bz], [.42, .65, .42], undefined, 1);
      f.gem(0xffea63, [bx, 2.65, bz], [.24, .42, .24]);
    }
  }
}

function banner(x: number, z: number, y: number, size: number, red: boolean) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  const pole = new Forge();
  const end = 3.41;
  pole.rod(0x6a3940, [0, -.043, 0], [0, end, 0], .051, .038);
  pole.rod(gold, [0, end - .01, 0], [0, end + .269, 0], .094, .002, 5);
  for (const k of [1.53, 2.473, 3.223]) pole.rod(gold, [0, k, 0], [0, k + .068, 0], .064);
  g.add(new THREE.Mesh(pole.build(), matte));
  const map = texture(224, 160, ctx => {
    const shape = (color: string, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(0, 0 + dy);
      ctx.lineTo(224, 0 + dy);
      ctx.lineTo(181 - dy, 80);
      ctx.lineTo(224, 160 - dy);
      ctx.lineTo(0, 160 - dy);
      ctx.fillStyle = color;
      ctx.fill();
    };
    shape('#ffd569', 0);
    shape(red ? '#df3743' : '#2856c9', 7);
    ctx.fillStyle = '#ffdc71';
    ctx.beginPath();
    ctx.moveTo(93, 27); ctx.lineTo(108, 65); ctx.lineTo(142, 80); ctx.lineTo(108, 92); ctx.lineTo(93, 132); ctx.lineTo(80, 94); ctx.lineTo(43, 80); ctx.lineTo(80, 66); ctx.fill();
  });
  const geo = new THREE.PlaneGeometry(1.232, .86, 18, 6);
  geo.translate(.636, 2.851, 0);
  const flag = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: .5 }));
  g.add(flag);
  const pos = geo.getAttribute('position');
  const orig = pos.array.slice();
  return {
    g,
    wave(t: number) {
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i);
        pos.setZ(i, u * .117 * Math.sin(5.69 * u - 3.68 * t + x + orig[i * 3 + 1]));
        pos.setY(i, orig[i * 3 + 1] - u * .061 + u * .076 * Math.cos(u * 4 - t * 3.68 + x));
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}

const greens = [0x6da731, 0x91c840, 0x589b36, 0x82bc39];
function rockGroup(f: Forge, rnd: Random, x: number, y: number, z: number, a: number, arena: ArenaId) {
  const stoneCols = arena === 'desert' ? [0xc98a55, 0xb06e3f, 0xe0ab72]
    : arena === 'snow' ? [0x8899ab, 0xd8eaf7, 0x6b7c8f]
    : arena === 'volcano' ? [0x2b242c, 0x423338, 0x1e1820]
    : [0xb4a798, 0x908d99, 0xd6c9ac];
  const bush = arena === 'meadow';
  for (let i = 0; i < (bush ? 7 : 4); i++) {
    const r = a * (i ? rnd(.203, .616) : 1);
    const c = i < 3 ? stoneCols[i] : greens[i % 4];
    f.gem(c, [x + (i ? rnd(-1.398, 1.398) * a : 0), y + r * .135, z + (i ? rnd(-.827, .827) * a : 0)], [r, r * .819, r * .818], [.37, rnd(0, 4), -.28], i > 2 ? 1 : 0);
  }
}

function tuft(f: Forge, rnd: Random, x: number, y: number, z: number, size: number, arena: ArenaId) {
  const palette = arena === 'desert' ? [0xc9a359, 0xa88440, 0x8f7a44, 0xb8964f]
    : arena === 'snow' ? [0xdbeaf5, 0xb8cfe0, 0x94b0c7, 0xeff6fc]
    : arena === 'trench' ? [0x6c6e46, 0x57523a, 0x7a734f, 0x4d4a35]
    : [0x9fd02b, 0xb4d737, 0x59932e, 0x86b730];
  const c = palette[Math.floor(rnd() * 4)];
  for (let k = -2; k <= 2; k++) {
    const a = rnd(0, TAU);
    const h = size * rnd(.62, 1.28);
    const w = size * .181, dx = w * Math.sin(a), dz = w * Math.cos(a);
    const u = x + k * w * .688;
    f.quad(c, [u - dx, y - .017, z - dz], [u + dx, y - .017, z + dz], [u + dx * .63 + k * w, y + h, z + dz * .63], [u - dx * .416 + k * w, y + h * .879, z - dz * .38]);
  }
}

export function softSpot() {
  const tex = texture(96, 96, ctx => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(.44, '#ffffff99');
    g.addColorStop(1, '#ffffff00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
  });
  return new THREE.MeshBasicMaterial({ color: 0x112440, transparent: true, opacity: .43, depthWrite: false, map: tex });
}

const landPaint = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
function bake(mesh: THREE.Mesh, arena: ArenaId) {
  const normal = mesh.geometry.getAttribute('normal');
  const colors = mesh.geometry.getAttribute('color');
  const sun = new THREE.Vector3(11, 17, 8).normalize();
  const rim = new THREE.Vector3(-5, 5, -9).normalize();
  const sunCol = arena === 'volcano' ? 0xff9b59 : arena === 'desert' ? 0xffde9e : arena === 'snow' ? 0xeaf6ff : arena === 'trench' ? 0xd9e0e3 : 0xffefd6;
  const skyCol = arena === 'volcano' ? 0x994a3d : arena === 'desert' ? 0xffe0b2 : arena === 'trench' ? 0xb5c3c9 : 0xe0f2ff;
  const gndCol = arena === 'volcano' ? 0xb83814 : arena === 'desert' ? 0xc28a52 : arena === 'snow' ? 0x9bb7d4 : 0xbcafe9;
  const sunTint = new THREE.Color(sunCol).multiplyScalar(2.75 / Math.PI);
  const rimTint = new THREE.Color(0xfff3c6).multiplyScalar(1.2 / Math.PI);
  const skyTint = new THREE.Color(skyCol).multiplyScalar(1.8 / Math.PI);
  const groundTint = new THREE.Color(gndCol).multiplyScalar(1.75 / Math.PI);
  const n = new THREE.Vector3(), lit = new THREE.Color();
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i);
    lit.lerpColors(groundTint, skyTint, .5 + n.y * .5);
    const a = Math.max(0, n.dot(sun)), b = Math.max(0, n.dot(rim));
    colors.setXYZ(i, colors.getX(i) * (lit.r + a * sunTint.r + b * rimTint.r), colors.getY(i) * (lit.g + a * sunTint.g + b * rimTint.g), colors.getZ(i) * (lit.b + a * sunTint.b + b * rimTint.b));
  }
  mesh.material = landPaint;
  mesh.receiveShadow = false;
}

export function createEnvironment(scene: THREE.Scene) {
  const lights = lightRig(scene);
  const mist = scene.fog = new THREE.FogExp2(ARENA_PALETTES.meadow.fog, .0165);
  const arenaRoot = branch(scene);

  const cloudTex = texture(1024, 320, ctx => {
    const fill = ctx.createLinearGradient(0, 36, 0, 268);
    fill.addColorStop(0, '#fffef6');
    fill.addColorStop(1, '#c9f3fa');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(10, 247);
    ctx.bezierCurveTo(32, 222, 132, 225, 146, 192);
    ctx.bezierCurveTo(173, 118, 234, 123, 265, 150);
    ctx.bezierCurveTo(293, 86, 350, 98, 367, 108);
    ctx.bezierCurveTo(426, -31, 622, 1, 640, 135);
    ctx.bezierCurveTo(679, 114, 714, 137, 727, 174);
    ctx.bezierCurveTo(815, 135, 848, 224, 864, 221);
    ctx.bezierCurveTo(896, 210, 1004, 232, 1019, 246);
    ctx.bezierCurveTo(941, 263, 772, 252, 679, 271);
    ctx.bezierCurveTo(520, 315, 371, 275, 329, 276);
    ctx.bezierCurveTo(232, 287, 223, 248, 10, 247);
    ctx.fill();
  });

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .394, color: 0x1c3450, depthWrite: false }));
  shadow.position.y = .007;
  shadow.receiveShadow = true;
  scene.add(shadow);

  let currentArena: ArenaId = 'meadow';
  let currentShowcase = true;
  let currentTeam: Team = 'blue';
  let sky: THREE.Mesh;
  let clouds: THREE.Group;
  let field: THREE.Group;
  let grove: THREE.Group;
  let specks: THREE.Points;
  let banners: ReturnType<typeof banner>[] = [];

  function buildArena(arena: ArenaId) {
    // Clean up previous arena meshes cleanly
    while (arenaRoot.children.length) {
      const child = arenaRoot.children.pop()!;
      child.traverse(o => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          if (o.material !== landPaint && o.material !== matte && !Array.isArray(o.material)) {
            if (o.material.map && o.material.map !== cloudTex) o.material.map.dispose();
            o.material.dispose();
          }
        }
        if (o instanceof THREE.Sprite) o.material.dispose();
      });
    }

    currentArena = arena;
    const pal = ARENA_PALETTES[arena];
    const rnd = generator(72914 + arena.length * 1337);
    lights.setMood(arena);
    mist.color.setHex(pal.fog);

    sky = new THREE.Mesh(makeSkyGeometry(pal), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, vertexColors: true }));
    arenaRoot.add(sky);

    clouds = branch(arenaRoot);
    const addCloud = (x: number, y: number, z: number, width: number, opacity: number) => {
      const material = new THREE.SpriteMaterial({ map: cloudTex, color: pal.cloudTint, transparent: true, depthWrite: false, fog: false, opacity });
      const m = new THREE.Sprite(material);
      m.position.set(x, y, z);
      m.scale.set(width, width * rnd(.22, .32), 1);
      clouds.add(m);
    };
    addCloud(-17, 16.71, -100, 33, .82);
    addCloud(31, 21, -100, 35, .82);
    addCloud(8.5, 10.83, -100, 20, .6);
    for (let i = 0; i < 12; i++) {
      const a = .61 + 5 * i / 12;
      addCloud(105 * Math.sin(a), rnd(8, 27), -105 * Math.cos(a), rnd(18, 44), rnd(.62, .88));
    }

    const far = new Forge();
    field = branch(arenaRoot);
    grove = branch(arenaRoot);
    const distant = ground(false, rnd, pal, arena);
    arenaRoot.add(distant);
    const lawn = ground(true, rnd, pal, arena);
    grove.add(lawn);

    landscape(far, rnd, pal);
    if (arena === 'meadow') castle(far);
    else if (arena === 'desert') castle(far, 0xd49d62, 0xe8c48d, 0xbf6832);
    else if (arena === 'snow') castle(far, 0x62778c, 0xc7dceb, 0x264366);
    else if (arena === 'volcano') castle(far, 0x29202b, 0x45262b, 0xff4d14);

    // Build interactive perimeter forts / ramparts / bunkers
    const fortForge = new Forge();
    buildPlayableFort(fortForge, arena);

    const treeStyle = arena === 'desert' ? 'palm' : arena === 'snow' ? 'pine' : arena === 'volcano' || arena === 'trench' ? 'dead' : 'oak';
    for (let i = 0; i < 38; i++) {
      const a = TAU * i / 38, d = rnd(33, 66);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (z < 0 && x > -d * .18 && x < d * .36) continue;
      tree(far, rnd, x, hill(x, z) - .2, z, rnd(.85, 1.8), treeStyle);
    }
    for (let i = 0; i < 64; i++) {
      const a = TAU * i / 64, d = rnd(28, 59);
      const x = d * Math.sin(a), z = d * Math.cos(a);
      rockGroup(far, rnd, x, hill(x, z), z, rnd(.42, 1.24), arena);
    }

    const decor = new Forge();
    const fieldDecor = new Forge();
    if (arena === 'meadow' || arena === 'snow' || arena === 'desert') {
      for (const [x, z, s] of [[-6.5, -10.5, 1.18], [7.8, -13, 1.12], [-6.2, -18, .9], [9, 9, 1.4]]) {
        const y = hill(x, z, true);
        tree(decor, rnd, x, y - .08, z, s, treeStyle);
      }
    }
    for (const [x, z, s] of [[-2.4, -2.6, .35], [2.9, -2.9, .44], [-2.6, 1.4, .24], [2.1, .9, .24]]) {
      rockGroup(decor, rnd, x, 0, z, s, arena);
    }
    if (arena !== 'volcano' && arena !== 'fortress') {
      for (let i = 0; i < 380; i++) {
        const a = rnd(0, TAU), d = rnd(1.5, 16);
        const x = d * Math.sin(a), z = d * Math.cos(a);
        if (Math.abs(x) < .91 && z >= -2.36) continue;
        tuft(decor, rnd, x, hill(x, z, true), z, rnd(.04, .14), arena);
      }
      for (let i = 0; i < 1100; i++) {
        const a = rnd(0, TAU), d = Math.sqrt(rnd()) * 27;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        tuft(fieldDecor, rnd, x, hill(x, z), z, d > 14 ? rnd(.11, .26) : rnd(.035, .11), arena);
      }
    }

    const farMesh = new THREE.Mesh(far.build(), matte);
    arenaRoot.add(farMesh);
    const fortMesh = new THREE.Mesh(fortForge.build(), matte);
    arenaRoot.add(fortMesh);
    const trees = new THREE.Mesh(decor.build(), matte);
    grove.add(trees);
    const fieldGrass = new THREE.Mesh(fieldDecor.build(), matte);
    field.add(fieldGrass);

    for (const object of [distant, lawn, farMesh, fortMesh, trees, fieldGrass]) {
      if (object.geometry.attributes.position.count > 0) bake(object, arena);
    }

    banners = [
      banner(-2.724, -6.74, hill(-2.724, -6.74, true), .857, false),
      banner(-2.724, -6.74, hill(-2.724, -6.74, true), .857, true),
    ];
    grove.add(...banners.map(b => b.g));
    for (const s of [-1, 1]) for (const u of [-1, 1]) {
      const b = banner(13 * u, 14 * s, 0, 1.54, s > 0);
      b.g.rotation.y = s > 0 ? .12 : Math.PI - .38;
      field.add(b.g);
      banners.push(b);
    }

    const particleCount = arena === 'snow' || arena === 'volcano' ? 320 : 120;
    const pts = new THREE.BufferGeometry();
    pts.setAttribute('position', new THREE.Float32BufferAttribute(
      Array.from({ length: particleCount }, () => [rnd(-22, 22), rnd(.1, 11), rnd(-22, 22)]).flat(), 3,
    ));
    specks = new THREE.Points(pts, new THREE.PointsMaterial({
      color: pal.particleCol,
      size: arena === 'snow' ? .14 : arena === 'volcano' ? .11 : .055,
      transparent: true,
      opacity: .84,
      depthWrite: false,
    }));
    arenaRoot.add(specks);

    arenaRoot.traverse(o => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points) o.layers.set(1);
    });
    applyVisibility();
  }

  function applyVisibility() {
    mist.density = currentShowcase ? .0145 : .0095;
    field.visible = !currentShowcase;
    grove.visible = currentShowcase;
    if (banners.length >= 2) {
      banners[0].g.visible = currentTeam === 'blue';
      banners[1].g.visible = currentTeam === 'red';
    }
    shadow.scale.setScalar(currentShowcase ? 7.5 : 42);
    lights.resize(currentShowcase ? 4.2 : 20);
  }

  buildArena('meadow');

  let time = 0;
  return {
    get arena() { return currentArena; },
    setArena(arena: ArenaId) {
      if (arena !== currentArena) buildArena(arena);
    },
    setScene(showcase: boolean, team: Team) {
      currentShowcase = showcase;
      currentTeam = team;
      applyVisibility();
    },
    update(dt: number, camera: THREE.Camera) {
      time += dt;
      sky.position.copy(camera.position);
      clouds.position.x = Math.sin(time * .016) * 6;
      const pal = ARENA_PALETTES[currentArena];
      if (pal.particleDirY !== 0) {
        const attr = specks.geometry.getAttribute('position');
        for (let i = 0; i < attr.count; i++) {
          let y = attr.getY(i) + pal.particleDirY * dt;
          if (y < 0) y = 11;
          if (y > 11) y = .1;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      } else {
        specks.position.set(Math.sin(time * .48) * .69, Math.cos(time) * .121, Math.sin(time * .37) * .33);
      }
      for (const b of banners) if (b.g.visible && b.g.parent?.visible) b.wave(time);
    },
  };
}