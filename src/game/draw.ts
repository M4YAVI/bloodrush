import { easeOutCubic, pick, rand, TAU } from './util';
import type { LostParts, SeveredPart } from './types';

export interface Look {
  skin: string;
  skinDark: string;
  shirt: string;
  shirt2: string;
  pants: string;
  hair: string;
  hairStyle: number;
  shoes: string;
  pack: string | null;
  hat: string | null;
  scale: number;
  shirtless: boolean;
  v: number;
}

export interface Stain {
  x: number;
  y: number;
  r: number;
}

export interface Pose {
  x: number;
  y: number;
  ang: number;
  headAng: number;
  step: number;
  move: number;
  arms: 'idle' | 'zombie' | 'melee' | 'pistol' | 'rifle' | 'roll';
  weaponAng: number;
  weapon: 'none' | 'katana' | 'pistol' | 'shotgun' | 'rifle' | 'sniper';
  blade: number;
  flash: number;
  stains: Stain[];
  raise: number;
  sway: number;
  bloodHands: number;
  sx: number;
  sy: number;
  lean: number;
  z: number;
  glint: number;
  samurai: boolean;
  lost?: LostParts;
}

export const defaultPose = (): Pose => ({
  x: 0,
  y: 0,
  ang: 0,
  headAng: 0,
  step: 0,
  move: 0,
  arms: 'idle',
  weaponAng: 0,
  weapon: 'none',
  blade: 0,
  flash: 0,
  stains: [],
  raise: 0,
  sway: 0,
  bloodHands: 0,
  sx: 1,
  sy: 1,
  lean: 0,
  z: 0,
  glint: 0,
  samurai: false,
});

export function playerLook(): Look {
  return {
    skin: '#d9a98a',
    skinDark: '#b8866a',
    shirt: '#a82824',
    shirt2: '#7a1918',
    pants: '#231f24',
    hair: '#17171b',
    hairStyle: 0,
    shoes: '#131317',
    pack: null,
    hat: null,
    scale: 1.12,
    shirtless: false,
    v: 0.3,
  };
}

export function zombieLook(type: 'walker' | 'runner' | 'brute'): Look {
  const skinSets = [
    ['#9fb08e', '#7f9070'],
    ['#a9b59c', '#8a9780'],
    ['#b8a98f', '#9a8b72'],
    ['#8d9f89', '#6f8170'],
    ['#b4a396', '#948476'],
  ];
  const [skin, skinDark] = pick(skinSets);
  const shirts = ['#6b3b3b', '#3a4a5e', '#5e5a3a', '#4a3a5e', '#7a7a72', '#3f5a4f', '#8a6a3a', '#5a5f66', '#6a2f2f'];
  const shirt = pick(shirts);
  const pants = pick(['#2d3340', '#3b3b3b', '#4a3f33', '#27303b', '#3a4030']);
  const hair = pick(['#1d1510', '#3a2a1a', '#6a4a2a', '#8a8a82', '#0f0f0f', '#4a3a24']);
  const base: Look = {
    skin,
    skinDark,
    shirt,
    shirt2: shirt,
    pants,
    hair,
    hairStyle: Math.floor(rand(0, 4)),
    shoes: pick(['#1b1b1b', '#3a2a1a', '#2c2c34']),
    pack: Math.random() < 0.18 ? '#5a4a34' : null,
    hat: Math.random() < 0.12 ? pick(['#3a3a40', '#6a2a2a', '#2a4a3a']) : null,
    scale: 1.08,
    shirtless: false,
    v: Math.random(),
  };
  if (type === 'runner') {
    base.scale = 1.0;
    base.pack = null;
  }
  if (type === 'brute') {
    base.scale = 1.55;
    base.shirtless = Math.random() < 0.7;
    base.hairStyle = 2;
    base.pack = null;
    base.hat = null;
    base.pants = '#3a3836';
  }
  return base;
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a = 0.3) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath();
  ctx.ellipse(x + 3 * s, y + 4 * s, 17 * s, 13 * s, 0.3, 0, TAU);
  ctx.fill();
}

function head(ctx: CanvasRenderingContext2D, look: Look, rel: number, stains: Stain[], infected = false) {
  ctx.save();
  ctx.translate(1.2, 0);
  ctx.rotate(rel);
  // subtle neck & ears with shadow
  ctx.fillStyle = look.skinDark;
  ell(ctx, -1.2, 0, 5.2, 4.8);
  ell(ctx, 0, -7.4, 2.0, 2.5);
  ell(ctx, 0, 7.4, 2.0, 2.5);
  // cranium base + directional cheek/jaw shading
  const hg = ctx.createRadialGradient(2.2, -1.8, 1, 0, 0, 8.2);
  hg.addColorStop(0, look.skin);
  hg.addColorStop(0.75, look.skin);
  hg.addColorStop(1, look.skinDark);
  ctx.fillStyle = hg;
  ell(ctx, 0, 0, 7.8, 7.3);
  // nose bridge & brow ridge
  ctx.fillStyle = look.skin;
  ell(ctx, 7.8, 0, 1.8, 1.4);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ell(ctx, 6.4, -2.2, 1.1, 1.3);
  ell(ctx, 6.4, 2.2, 1.1, 1.3);
  if (infected) {
    // sunken bloodshot eyes & bruised forehead
    ctx.fillStyle = 'rgba(130,10,14,0.45)';
    ell(ctx, 5.2, 0, 2.1, 3.8);
  }
  const hs = look.hairStyle;
  if (look.hat) {
    ctx.fillStyle = look.hat;
    ell(ctx, -0.6, 0, 7.6, 7.5);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ell(ctx, -2.2, 0, 5.2, 5.2);
    ctx.fillStyle = look.hat;
    ctx.fillRect(4, -5.8, 5.8, 11.6);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(4.5, -5, 4.5, 2.4);
  } else if (hs !== 2) {
    ctx.fillStyle = look.hair;
    ell(ctx, -1.2, 0, 6.7, 7.2);
    // hair texture strands
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(2, -4);
    ctx.moveTo(-6, 0);
    ctx.lineTo(3, 0);
    ctx.moveTo(-6, 3);
    ctx.lineTo(2, 4);
    ctx.stroke();
    if (hs === 1) {
      ell(ctx, -8.2, 0, 5.6, 6.1);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ell(ctx, -3, 0, 2.2, 5.6);
    } else if (hs === 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ell(ctx, -2, -2, 3.6, 3.1);
      ctx.fillStyle = look.hair;
      ell(ctx, 3.5, 0, 2.5, 6);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ell(ctx, -2.5, -2.5, 3.1, 2.6);
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ell(ctx, -1.5, -2, 3.6, 2.6);
  }
  for (const s of stains) {
    ctx.fillStyle = 'rgba(115,6,10,0.88)';
    ell(ctx, s.x, s.y, s.r, s.r * 0.8);
  }
  ctx.restore();
}

function arm(ctx: CanvasRenderingContext2D, look: Look, sx: number, sy: number, hx: number, hy: number, bend: number, bloodHands: number) {
  const mx = (sx + hx) / 2;
  const my = (sy + hy) / 2;
  const dx = hx - sx;
  const dy = hy - sy;
  const l = Math.hypot(dx, dy) || 1;
  const ex = mx + (-dy / l) * bend;
  const ey = my + (dx / l) * bend;
  ctx.lineCap = 'round';
  ctx.strokeStyle = look.shirtless ? look.skin : look.shirt2;
  ctx.lineWidth = look.shirtless ? 7.2 : 6.6;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(ex, ey, hx, hy);
  ctx.stroke();
  if (!look.shirtless) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ex, ey, hx, hy);
    ctx.stroke();
  }
  ctx.fillStyle = bloodHands > 0.25 ? '#7a0b10' : look.skin;
  ell(ctx, hx, hy, 3.4, 3.2);
}

function katana(ctx: CanvasRenderingContext2D, blood: number, glint = 0) {
  // wrapped tsuka handle
  ctx.fillStyle = '#1b1412';
  ctx.beginPath();
  ctx.roundRect(-12, -1.9, 15, 3.8, 1.4);
  ctx.fill();
  ctx.fillStyle = '#a82424';
  for (let i = -10; i <= 0; i += 3) ctx.fillRect(i, -1.7, 1.5, 3.4);
  // brass tsuba guard
  ctx.fillStyle = '#c89e44';
  ctx.fillRect(2.6, -4.4, 2.4, 8.8);
  ctx.fillStyle = '#2a2216';
  ctx.fillRect(3.2, -3.5, 1.2, 7.0);
  // curved razor katana blade
  const g = ctx.createLinearGradient(0, -2.6, 0, 2.6);
  g.addColorStop(0, '#f4f8fc');
  g.addColorStop(0.45, '#bac4cc');
  g.addColorStop(1, '#68737b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(5, -1.8);
  ctx.quadraticCurveTo(34, -2.5, 60, -0.6);
  ctx.lineTo(63, 1.4);
  ctx.quadraticCurveTo(36, 1.8, 5, 1.9);
  ctx.closePath();
  ctx.fill();
  // razor hamon gleam
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(7, -1.4);
  ctx.quadraticCurveTo(34, -2.0, 60, -0.3);
  ctx.stroke();
  if (blood > 0.02) {
    const len = 10 + 50 * Math.min(1, blood);
    ctx.fillStyle = 'rgba(128,5,10,0.94)';
    ctx.beginPath();
    ctx.moveTo(63 - len, -2.1);
    ctx.quadraticCurveTo(42, -2.2, 60, -0.6);
    ctx.lineTo(63, 1.4);
    ctx.quadraticCurveTo(44, 1.8, 63 - len, 1.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,140,0.38)';
    ctx.fillRect(63 - len * 0.78, -1.1, len * 0.52, 0.85);
  }
  // Sparkling 4-point star glint at blade tip (Hit 3 Rising Slash pose!)
  if (glint > 0.05) {
    ctx.save();
    ctx.translate(61, 0);
    ctx.fillStyle = `rgba(220,250,255,${Math.min(1, glint)})`;
    const r = 10 * glint;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.22, -r * 0.22);
    ctx.lineTo(r, 0);
    ctx.lineTo(r * 0.22, r * 0.22);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.22, r * 0.22);
    ctx.lineTo(-r, 0);
    ctx.lineTo(-r * 0.22, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(56,212,255,${Math.min(0.65, glint * 0.65)})`;
    ell(ctx, 0, 0, r * 0.55, r * 0.55);
    ctx.restore();
  }
}

function pistol(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#17181b';
  ctx.beginPath();
  ctx.roundRect(-3, -2.5, 8, 5, 1.5);
  ctx.fill();
  ctx.fillStyle = '#3a3e45';
  ctx.beginPath();
  ctx.roundRect(2, -2.4, 15, 4.8, 1.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(4, -1.8, 11, 0.9);
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(16, -1.2, 3, 2.4);
}

function shotgun(ctx: CanvasRenderingContext2D) {
  // wooden stock
  ctx.fillStyle = '#5a3820';
  ctx.fillRect(-16, -2.4, 14, 4.8);
  // receiver
  ctx.fillStyle = '#25282e';
  ctx.fillRect(-3, -2.8, 13, 5.6);
  // long steel barrel + mag tube
  ctx.fillStyle = '#3e444c';
  ctx.fillRect(10, -1.9, 25, 3.8);
  // wooden ribbed pump forend
  ctx.fillStyle = '#734828';
  ctx.beginPath();
  ctx.roundRect(12, -3.0, 12, 6.0, 1.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 14; x < 23; x += 2.5) ctx.fillRect(x, -2.8, 1, 5.6);
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(34, -1.5, 3, 3.0);
}

function akRifle(ctx: CanvasRenderingContext2D) {
  // wooden stock
  ctx.fillStyle = '#6c4224';
  ctx.fillRect(-16, -2.3, 13, 4.6);
  // steel receiver
  ctx.fillStyle = '#22252a';
  ctx.fillRect(-4, -2.8, 16, 5.6);
  // curved banana magazine protruding slightly to side for top-down readability
  ctx.fillStyle = '#3a3028';
  ctx.beginPath();
  ctx.roundRect(5, 1.8, 7, 5.5, 2);
  ctx.fill();
  // wooden handguard
  ctx.fillStyle = '#7b4b28';
  ctx.fillRect(11, -2.4, 11, 4.8);
  // barrel & front sight post
  ctx.fillStyle = '#343940';
  ctx.fillRect(22, -1.4, 15, 2.8);
  ctx.fillStyle = '#14161a';
  ctx.fillRect(34, -2.4, 3, 4.8);
}

function sniperRifle(ctx: CanvasRenderingContext2D) {
  // long Mosin wooden body
  ctx.fillStyle = '#5e391e';
  ctx.fillRect(-18, -2.4, 36, 4.8);
  // steel receiver & bolt handle
  ctx.fillStyle = '#2a2e34';
  ctx.fillRect(-3, -2.7, 15, 5.4);
  ctx.fillStyle = '#9aa4ae';
  ctx.fillRect(2, 2.4, 2.2, 4.2);
  // mounted telescopic optic scope
  ctx.fillStyle = '#181a1e';
  ctx.beginPath();
  ctx.roundRect(-2, -3.4, 15, 3.0, 1.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(130,200,255,0.45)';
  ctx.fillRect(12, -3.1, 1.6, 2.4);
  // long extended steel barrel + muzzle brake
  ctx.fillStyle = '#353a42';
  ctx.fillRect(18, -1.3, 27, 2.6);
  ctx.fillStyle = '#17191d';
  ctx.fillRect(43, -2.1, 4.5, 4.2);
}

function stump(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  // dark pooling ring around tear
  ctx.fillStyle = 'rgba(72,4,8,0.85)';
  ell(ctx, x, y, r * 1.55, r * 1.38);
  // torn raw muscle tissue
  ctx.fillStyle = '#6e070d';
  ell(ctx, x, y, r * 1.25, r * 1.12);
  ctx.fillStyle = '#b41620';
  ell(ctx, x, y, r * 0.85, r * 0.78);
  // pale splintered bone core + marrow dot
  ctx.fillStyle = '#efe7d4';
  ell(ctx, x + r * 0.16, y, r * 0.42, r * 0.36);
  ctx.fillStyle = '#82141a';
  ell(ctx, x + r * 0.16, y, r * 0.15, r * 0.14);
}

export function drawHuman(ctx: CanvasRenderingContext2D, look: Look, p: Pose) {
  const s = look.scale * (1 + p.z * 0.0045);
  const lost = p.lost;
  ctx.save();
  ctx.translate(p.x, p.y - p.z * 0.62);
  ctx.rotate(p.ang);
  ctx.scale(s * p.sx, s * p.sy);

  const sw = Math.sin(p.step) * 7.5 * p.move;
  // legs (skip if severed)
  if (!lost?.bisected) {
    if (!lost?.legL) {
      ctx.fillStyle = look.pants;
      ell(ctx, sw * 0.6 - 1, -5.6, 8.4, 4.6);
      ctx.fillStyle = look.shoes;
      ell(ctx, sw + 3, -5.6, 5.8, 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ell(ctx, sw + 4, -6.4, 3, 1.2);
    }
    if (!lost?.legR) {
      ctx.fillStyle = look.pants;
      ell(ctx, -sw * 0.6 - 1, 5.6, 8.4, 4.6);
      ctx.fillStyle = look.shoes;
      ell(ctx, -sw + 3, 5.6, 5.8, 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ell(ctx, -sw + 4, 4.8, 3, 1.2);
    }
  }

  // samurai hip scabbard (saya)
  if (p.samurai) {
    ctx.save();
    ctx.rotate(-0.28);
    ctx.fillStyle = '#151519';
    ctx.beginPath();
    ctx.roundRect(-34, -14, 34, 3.8, 1.8);
    ctx.fill();
    ctx.fillStyle = '#b48f3e';
    ctx.fillRect(-34, -14, 3, 3.8);
    ctx.fillRect(-5, -14, 3.5, 3.8);
    ctx.restore();
  }

  // backpack
  if (look.pack) {
    ctx.fillStyle = look.pack;
    ctx.beginPath();
    ctx.roundRect(-16.5, -8.5, 10, 17, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-13, -8.5, 1.4, 17);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(-16, -8, 3, 16);
  }

  // torso
  const tl = p.lean;
  ctx.save();
  ctx.translate(tl, 0);
  ctx.fillStyle = look.shirtless ? look.skin : look.shirt;
  ell(ctx, 0, 0, 8.6, 16);
  if (p.samurai) {
    // Crimson samurai chest haori + crossed tactical straps + layered sode shoulder plates!
    ctx.fillStyle = '#18181f';
    ctx.fillRect(-3.5, -14, 7, 28);
    ctx.strokeStyle = '#c89e44';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-5, -11);
    ctx.lineTo(5, 11);
    ctx.moveTo(-5, 11);
    ctx.lineTo(5, -11);
    ctx.stroke();
    // Layered crimson/black shoulder pauldrons (sode)
    for (const sd of [-1, 1]) {
      ctx.fillStyle = '#8b1a19';
      ell(ctx, -0.5, sd * 13.5, 6.2, 4.4);
      ctx.fillStyle = '#c42b28';
      ell(ctx, 1.0, sd * 13.5, 4.2, 3.0);
      ctx.strokeStyle = 'rgba(200,158,68,0.65)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, sd * 13.5, 5.8, 4.0, 0, 0, TAU);
      ctx.stroke();
    }
  } else if (look.shirtless) {
    ctx.fillStyle = look.skinDark;
    ell(ctx, 1.5, -5, 3.2, 3.2);
    ell(ctx, 1.5, 5, 3.2, 3.2);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ell(ctx, -3, 0, 4.5, 13);
  } else {
    ctx.fillStyle = look.shirt2;
    ctx.globalAlpha = 0.45;
    ell(ctx, -2, 0, 5.5, 13);
    ctx.globalAlpha = 1;
    // shoulder seams/ collar
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(1, -9);
    ctx.lineTo(1, 9);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.6, 16, 0, 0, TAU);
  ctx.stroke();
  // stains
  for (const st of p.stains) {
    ctx.fillStyle = 'rgba(100,5,9,0.88)';
    ell(ctx, st.x, st.y, st.r, st.r * 0.8);
    if (st.r > 2.6) {
      ctx.fillStyle = 'rgba(255,120,110,0.18)';
      ell(ctx, st.x - st.r * 0.25, st.y - st.r * 0.3, st.r * 0.35, st.r * 0.2);
    }
  }
  ctx.restore();

  // arms
  const sh = 12.8;
  switch (p.arms) {
    case 'idle': {
      const a = Math.sin(p.step) * 6 * p.move;
      arm(ctx, look, 0, -sh, 3 - a, -17, -2, p.bloodHands);
      arm(ctx, look, 0, sh, 3 + a, 17, 2, p.bloodHands);
      break;
    }
    case 'zombie': {
      const r = 22 + p.raise * 9;
      const sy = Math.sin(p.sway) * 2.2;
      if (lost?.armL) stump(ctx, 2, -sh, 4.0);
      else arm(ctx, look, 0, -sh, r, -9 + sy, -3, 0);
      if (lost?.armR) stump(ctx, 2, sh, 4.0);
      else arm(ctx, look, 0, sh, r - 1, 9 - sy, 3, 0);
      break;
    }
    case 'melee': {
      const wa = p.weaponAng;
      const hx = Math.cos(wa) * 17 + 2;
      const hy = sh + Math.sin(wa) * 15 - 3;
      arm(ctx, look, 0, -sh, 8 - wa * 2, -16 + wa * 3, -2, p.bloodHands);
      arm(ctx, look, 0, sh, hx, hy, 3, p.bloodHands);
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(wa);
      if (p.weapon === 'katana') katana(ctx, p.blade, p.glint);
      ctx.restore();
      break;
    }
    case 'pistol': {
      const rc = p.raise * 5;
      arm(ctx, look, 0, -sh, 22 - rc, -2.8, -2, p.bloodHands);
      arm(ctx, look, 0, sh, 24 - rc, 2.2, 2, p.bloodHands);
      ctx.save();
      ctx.translate(24 - rc, 1.6);
      pistol(ctx);
      ctx.restore();
      break;
    }
    case 'rifle': {
      const rc = p.raise * 6.5;
      arm(ctx, look, 0, -sh, 24 - rc, -1.5, -3, p.bloodHands);
      arm(ctx, look, 0, sh, 12 - rc, 5.2, 3, p.bloodHands);
      ctx.save();
      ctx.translate(14 - rc, 2.6);
      if (p.weapon === 'shotgun') shotgun(ctx);
      else if (p.weapon === 'sniper') sniperRifle(ctx);
      else akRifle(ctx);
      ctx.restore();
      break;
    }
    case 'roll': {
      arm(ctx, look, 0, -sh, 8, -8, -3, p.bloodHands);
      arm(ctx, look, 0, sh, 8, 8, 3, p.bloodHands);
      break;
    }
  }

  // head (or gushing decapitated neck stump!)
  if (lost?.head) {
    stump(ctx, 1.6, 0, 5.6);
  } else {
    head(ctx, look, p.headAng - p.ang, [], p.arms === 'zombie');
    if (p.samurai) {
      // Crimson shinobi headband + flowing animated tails!
      ctx.save();
      ctx.translate(1.2, 0);
      ctx.rotate(p.headAng - p.ang);
      ctx.strokeStyle = '#c82020';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.1, Math.PI * 0.48, Math.PI * 1.52);
      ctx.stroke();
      const fl1 = Math.sin(p.sway * 2.6) * (3.5 + p.move * 4.5);
      const fl2 = Math.cos(p.sway * 2.1 + 1.1) * (3 + p.move * 4);
      const len = 14 + p.move * 10 + p.z * 0.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#d62828';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6.5, -1.2);
      ctx.quadraticCurveTo(-6.5 - len * 0.5, -3 + fl1 * 0.6, -6.5 - len, -2 + fl1);
      ctx.stroke();
      ctx.strokeStyle = '#9e191b';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-6.5, 1.4);
      ctx.quadraticCurveTo(-6.5 - len * 0.45, 3 + fl2 * 0.6, -6.5 - len * 0.85, 2.5 + fl2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (p.flash > 0.01) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, p.flash * 0.75)})`;
    ell(ctx, tl, 0, 8.6, 16);
    ell(ctx, 1.2, 0, 7.5, 7.2);
  }
  ctx.restore();
}

export function drawCorpse(
  ctx: CanvasRenderingContext2D,
  look: Look,
  x: number,
  y: number,
  ang: number,
  t: number,
  stains: Stain[],
  soak: number,
  lost?: LostParts,
) {
  const f = easeOutCubic(Math.min(1, t));
  const v = look.v;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const s = look.scale * (1.06 - f * 0.06);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  // legs (omit if severed or torso bisected)
  const spread = 4 + v * 7;
  if (!lost?.bisected) {
    for (const sd of [-1, 1]) {
      const missing = sd < 0 ? lost?.legL : lost?.legR;
      if (missing) {
        stump(ctx, -17, sd * 5.5, 4.6);
        continue;
      }
      const bend = (v - 0.5) * 8 * sd;
      ctx.strokeStyle = look.pants;
      ctx.lineWidth = 8.6;
      ctx.beginPath();
      ctx.moveTo(-14, sd * 5);
      ctx.lineTo(-27, sd * (5 + spread * 0.5) + bend * 0.4);
      ctx.lineTo(-40 - v * 3, sd * (5 + spread) + bend);
      ctx.stroke();
      ctx.fillStyle = look.shoes;
      ell(ctx, -43 - v * 3, sd * (5 + spread) + bend, 5.4, 3.6, sd * 0.3);
    }
  } else {
    // ragged bisected waist cross-section & exposed spine
    ctx.fillStyle = '#560408';
    ell(ctx, -16, 0, 6.5, 11.5);
    ctx.fillStyle = '#9e1018';
    ell(ctx, -16, 0, 4.5, 8.8);
    ctx.fillStyle = '#e8dfc9';
    ell(ctx, -17, 0, 2.2, 2.2);
    // trailing guts ribbons
    ctx.strokeStyle = '#8b1622';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.quadraticCurveTo(-26, -7, -30, -2);
    ctx.moveTo(-18, 4);
    ctx.quadraticCurveTo(-25, 8, -28, 3);
    ctx.stroke();
  }
  // arms
  for (const sd of [-1, 1]) {
    const missing = sd < 0 ? lost?.armL : lost?.armR;
    if (missing) {
      stump(ctx, 11, sd * 11, 4.2);
      continue;
    }
    const k = sd > 0 ? v : 1 - v;
    ctx.strokeStyle = look.shirtless ? look.skin : look.shirt2;
    ctx.lineWidth = look.shirtless ? 7.2 : 6.6;
    ctx.beginPath();
    ctx.moveTo(12, sd * 12);
    ctx.lineTo(10 - k * 16, sd * (22 + k * 4));
    ctx.lineTo(4 - k * 22, sd * (27 + k * 6) * (0.8 + f * 0.2));
    ctx.stroke();
    ctx.fillStyle = look.skin;
    ell(ctx, 4 - k * 22, sd * (27 + k * 6) * (0.8 + f * 0.2), 3.3, 3.2);
  }
  // torso
  ctx.fillStyle = look.shirtless ? look.skin : look.shirt;
  ell(ctx, 0, 0, lost?.bisected ? 16 : 19, 12.5);
  if (!look.shirtless) {
    ctx.fillStyle = look.shirt2;
    ctx.globalAlpha = 0.4;
    ell(ctx, -2, 0, lost?.bisected ? 10 : 12, 8.5);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, lost?.bisected ? 16 : 19, 12.5, 0, 0, TAU);
  ctx.stroke();
  // blood soaked clothes
  if (soak > 0.02) {
    ctx.fillStyle = `rgba(95,4,8,${Math.min(0.9, soak)})`;
    ctx.beginPath();
    ctx.ellipse(-1 + v * 3, 2 - v * 4, 11 + soak * 5, 7 + soak * 3, v, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(255,120,110,${soak * 0.14})`;
    ell(ctx, -4, -1, 6, 2.6, -0.4);
  }
  for (const st of stains) {
    ctx.fillStyle = 'rgba(100,5,9,0.9)';
    ell(ctx, st.y * 0.9, st.x * 1.5, st.r, st.r * 0.8);
  }
  // head (or bloody decapitated neck stump!)
  if (lost?.head) {
    stump(ctx, 18.5, 0, 5.2);
  } else {
    ctx.save();
    ctx.translate(26 + f * 1, (v - 0.5) * 5);
    ctx.rotate((v - 0.5) * 0.8);
    head(ctx, look, 0, []);
    ctx.restore();
  }
  ctx.restore();
}

export function drawSeveredPart(ctx: CanvasRenderingContext2D, part: SeveredPart, proj: number) {
  const s = part.look.scale;
  const sy = part.y - part.z * proj;
  const shScale = Math.max(0.45, 1 - part.z / 120);
  ctx.fillStyle = `rgba(0,0,0,${(0.32 * shScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(part.x + 2, part.y + 3, (part.kind === 'torso' ? 16 : 9) * s * shScale, (part.kind === 'torso' ? 10 : 6) * s * shScale, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(part.x, sy);
  ctx.rotate(part.ang);
  ctx.scale(s, s);
  const look = part.look;

  switch (part.kind) {
    case 'head': {
      // torn neck flesh, trailing arterial strands & exposed cervical spine
      ctx.strokeStyle = '#7e0a12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.quadraticCurveTo(-12, -4, -14, -1);
      ctx.moveTo(-7, 2);
      ctx.quadraticCurveTo(-11, 5, -13, 3);
      ctx.stroke();
      stump(ctx, -6.8, 0, 4.0);
      head(ctx, look, 0, [{ x: 2.2, y: 1.2, r: 2.8 }, { x: -2.4, y: -2.5, r: 2.0 }], true);
      break;
    }
    case 'armL':
    case 'armR': {
      // exposed humerus bone + shredded sleeve cuff + forearm + fingers
      stump(ctx, -9.8, 0, 3.6);
      ctx.lineCap = 'round';
      ctx.strokeStyle = look.shirtless ? look.skin : look.shirt2;
      ctx.lineWidth = look.shirtless ? 6.8 : 6.4;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(2, 0.8);
      ctx.stroke();
      ctx.strokeStyle = look.skin;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(1, 0.8);
      ctx.lineTo(10.5, 1.2);
      ctx.stroke();
      ctx.fillStyle = '#7e0b12';
      ell(ctx, -5, 0, 3.2, 2.4);
      ctx.fillStyle = look.skinDark;
      ell(ctx, 12.2, 1.2, 3.4, 3.0);
      break;
    }
    case 'legL':
    case 'legR': {
      // exposed femur bone + torn trouser thigh + shin + boot
      stump(ctx, -11.6, 0, 4.2);
      ctx.lineCap = 'round';
      ctx.strokeStyle = look.pants;
      ctx.lineWidth = 8.4;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10.5, 0);
      ctx.stroke();
      ctx.fillStyle = '#6d070d';
      ell(ctx, -6, 0, 3.8, 3.4);
      ctx.fillStyle = look.shoes;
      ell(ctx, 13.5, 0, 5.8, 3.8);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ell(ctx, 14.5, -1, 2.8, 1.2);
      break;
    }
    case 'torso': {
      // realistic bisected waist: exposed spine, rib tips, spilling crimson viscera + legs + boots
      ctx.strokeStyle = '#8b1420';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(8, -5);
      ctx.quadraticCurveTo(15, -8, 18, -3);
      ctx.moveTo(8, 4);
      ctx.quadraticCurveTo(16, 8, 19, 3);
      ctx.stroke();
      stump(ctx, 7.6, 0, 5.6);
      // rib bone tips on sides
      ctx.fillStyle = '#ede5d2';
      ell(ctx, 7.5, -6.5, 1.4, 2.0);
      ell(ctx, 7.5, 6.5, 1.4, 2.0);
      ctx.fillStyle = look.pants;
      ell(ctx, 1.5, 0, 7.0, 11.4);
      ctx.lineCap = 'round';
      for (const sd of [-1, 1]) {
        ctx.strokeStyle = look.pants;
        ctx.lineWidth = 8.6;
        ctx.beginPath();
        ctx.moveTo(0, sd * 5.2);
        ctx.lineTo(-21, sd * 8.2);
        ctx.stroke();
        ctx.fillStyle = look.shoes;
        ell(ctx, -24, sd * 8.2, 5.8, 3.8, sd * 0.25);
      }
      ctx.fillStyle = '#9c1420';
      ell(ctx, 9, -2.5, 3.2, 2.2);
      ell(ctx, 9, 3, 2.8, 2.2);
      break;
    }
  }
  ctx.restore();
}
