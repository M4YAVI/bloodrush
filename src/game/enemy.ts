import type { Game } from './engine';
import type { Enemy, EnemyType, Wound } from './types';
import { zombieLook } from './draw';
import { angDiff, clamp, lerpAngle, rand, TAU } from './util';

interface Def {
  hp: number;
  speed: [number, number];
  r: number;
  dmg: number;
  reach: number;
  windup: number;
  lunge: number;
  sight: number;
  mass: number;
}

export const DEFS: Record<EnemyType, Def> = {
  walker: { hp: 70, speed: [58, 92], r: 13, dmg: 14, reach: 34, windup: 0.55, lunge: 250, sight: 430, mass: 1 },
  runner: { hp: 42, speed: [150, 182], r: 12, dmg: 10, reach: 32, windup: 0.3, lunge: 340, sight: 520, mass: 0.8 },
  brute: { hp: 260, speed: [72, 90], r: 20, dmg: 32, reach: 50, windup: 0.85, lunge: 290, sight: 450, mass: 3 },
};

let NEXT_ID = 1;

export function makeEnemy(type: EnemyType, x: number, y: number, aggro = false): Enemy {
  const d = DEFS[type];
  return {
    id: NEXT_ID++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    r: d.r,
    hp: d.hp,
    maxHp: d.hp,
    ang: rand(0, TAU),
    headAng: 0,
    state: aggro ? 'chase' : 'idle',
    stateT: 0,
    speed: rand(d.speed[0], d.speed[1]),
    dmg: d.dmg,
    reach: d.reach,
    windup: d.windup,
    lunge: d.lunge,
    sight: d.sight,
    mass: d.mass,
    look: zombieLook(type),
    step: rand(0, 6),
    move: 0,
    stains: [],
    wounds: [],
    dead: false,
    deadT: 0,
    deadAng: 0,
    flash: 0,
    stagger: 0,
    aggro,
    tx: x,
    ty: y,
    seeT: rand(0, 0.3),
    canSee: false,
    lostT: 0,
    wanderA: rand(0, TAU),
    wanderT: rand(0.5, 4),
    idleMove: false,
    stuck: 0,
    side: 0,
    sideT: 0,
    groanT: rand(2, 12),
    hitDone: false,
    perfectGiven: false,
    cool: 0,
    soak: 0,
    headSnap: 0,
    snapDir: 1,
    feet: 0,
    lastStep: 0,
    lost: { head: false, armL: false, armR: false, legL: false, legR: false, bisected: false },
  };
}

interface WoundOwner {
  x: number;
  y: number;
  ang: number;
  wounds: Wound[];
}

/** Bleeding wounds: arterial spurts in the rhythm of a heartbeat + dripping */
export function updateWounds(g: Game, o: WoundOwner, dt: number, scale: number, dead: boolean) {
  const c = Math.cos(o.ang);
  const s = Math.sin(o.ang);
  let alive = 0;
  for (const w of o.wounds) {
    if (w.t <= 0) continue;
    alive++;
    w.t -= dt;
    w.beat -= dt;
    const k = clamp(w.t / w.total, 0, 1);
    const wx = o.x + (w.x * c - w.y * s) * scale;
    const wy = o.y + (w.x * s + w.y * c) * scale;
    if (w.beat <= 0) {
      w.beat = rand(0.42, 0.56);
      const out = o.ang + Math.atan2(w.y, w.x) + rand(-0.6, 0.6);
      g.blood.spurt(wx, wy, dead ? 7 : 20, out, w.power * (0.3 + 0.7 * k));
    } else if (Math.random() < dt * 14 * (0.3 + k)) {
      g.blood.drip(wx, wy, dead ? 5 : 16);
    }
  }
  if (alive === 0 && o.wounds.length > 0) o.wounds.length = 0;
}

export function updateCorpse(g: Game, e: Enemy, dt: number) {
  e.deadT += dt;
  const sp = Math.hypot(e.kx, e.ky);
  if (sp > 8) {
    const ox = e.x;
    const oy = e.y;
    e.x += e.kx * dt;
    e.y += e.ky * dt;
    g.world.resolve(e, 10);
    const k = Math.exp(-4.2 * dt);
    e.kx *= k;
    e.ky *= k;
    g.blood.smear(ox, oy, e.x, e.y, 5.5, 0.8);
  }
  e.soak = Math.min(0.9, e.deadT * 0.22);
  updateWounds(g, e, dt, e.look.scale, true);
}

export function updateEnemy(g: Game, e: Enemy, dt: number) {
  const p = g.player;
  e.flash = Math.max(0, e.flash - dt * 5);
  e.headSnap = Math.max(0, e.headSnap - dt * 3.5);
  e.cool -= dt;
  e.groanT -= dt;
  e.seeT -= dt;
  updateWounds(g, e, dt, e.look.scale, false);

  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy);
  const pa = Math.atan2(dy, dx);

  // perception
  if (e.seeT <= 0 && !p.dead) {
    e.seeT = 0.2 + Math.random() * 0.15;
    const inCone = Math.abs(angDiff(pa, e.ang)) < 1.5 || e.aggro;
    const sight = e.sight * (g.flashlight ? 1.15 : 0.9);
    e.canSee = d < sight && (d < 130 || (inCone && g.world.clearLine(e.x, e.y, p.x, p.y)));
    if (e.canSee) {
      if (!e.aggro) {
        e.aggro = true;
        const v = g.volFor(e.x, e.y);
        if (v > 0.05) {
          if (e.type === 'walker') g.sfx.groan(1, v, g.panFor(e.x));
          else g.sfx.roar(v, g.panFor(e.x));
        }
      }
      e.tx = p.x;
      e.ty = p.y;
      e.lostT = 0;
    }
  }
  if (p.dead && e.aggro) e.aggro = false;
  if (e.aggro && !e.canSee) {
    e.lostT += dt;
    if (Math.hypot(e.tx - e.x, e.ty - e.y) < 36 && e.lostT > 3.5) {
      e.aggro = false;
      if (e.state === 'chase') e.state = 'idle';
    }
  }

  if (e.groanT <= 0) {
    e.groanT = rand(5, 13);
    const v = g.volFor(e.x, e.y);
    if (v > 0.06) {
      if (e.type === 'brute') g.sfx.roar(v * 0.7, g.panFor(e.x));
      else g.sfx.groan(e.type === 'runner' ? 1.35 : 1, v, g.panFor(e.x));
    }
  }

  let spd = 0;
  let dirA = e.ang;
  let turn = 7;
  switch (e.state) {
    case 'idle': {
      if (e.aggro) {
        e.state = 'chase';
        break;
      }
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = rand(2, 6);
        e.idleMove = Math.random() < 0.65;
        e.wanderA = rand(0, TAU);
      }
      if (e.idleMove) {
        spd = 26;
        dirA = e.wanderA;
        turn = 2.5;
      }
      break;
    }
    case 'chase': {
      if (!e.aggro) {
        e.state = 'idle';
        break;
      }
      dirA = Math.atan2(e.ty - e.y, e.tx - e.x);
      spd = e.speed * (e.lost.legL || e.lost.legR ? 0.55 : 1);
      if (e.sideT > 0) {
        e.sideT -= dt;
        dirA += e.side * 1.3;
      }
      if (e.canSee && d < e.reach + p.r + 10 && e.cool <= 0 && !p.dead) {
        e.state = 'windup';
        e.stateT = 0;
        e.hitDone = false;
        e.perfectGiven = false;
        const v = g.volFor(e.x, e.y);
        if (e.type !== 'walker') g.sfx.roar(v * 0.8, g.panFor(e.x));
        else if (Math.random() < 0.5) g.sfx.groan(1.2, v, g.panFor(e.x));
      }
      break;
    }
    case 'windup': {
      e.stateT += dt;
      dirA = pa;
      turn = 9;
      spd = e.speed * 0.15;
      if (e.stateT >= e.windup) {
        e.state = 'strike';
        e.stateT = 0;
        e.ang = pa;
        // rolled just in time? -> perfect dodge
        if (p.rolling && p.rollT < 0.42 && d < e.reach + p.r + 120 && !e.perfectGiven) g.perfectDodge(e);
      }
      break;
    }
    case 'strike': {
      e.stateT += dt;
      if (e.stateT < 0.2) {
        dirA = e.ang;
        spd = e.lunge;
        turn = 0;
        if (!e.hitDone && d <= e.reach + p.r + 8) {
          e.hitDone = true;
          if (g.rollIframes()) {
            if (!e.perfectGiven) g.perfectDodge(e);
          } else g.hurtPlayer(e.dmg, e.ang);
        }
      } else {
        e.state = 'recover';
        e.stateT = 0;
      }
      break;
    }
    case 'recover': {
      e.stateT += dt;
      if (e.stateT > (e.type === 'runner' ? 0.45 : 0.7)) {
        e.state = 'chase';
        e.cool = rand(0.2, 0.6);
      }
      break;
    }
    case 'stagger': {
      e.stateT += dt;
      if (e.stateT >= e.stagger) e.state = e.aggro ? 'chase' : 'idle';
      break;
    }
  }

  e.ang = turn > 0 ? lerpAngle(e.ang, dirA, Math.min(1, turn * dt)) : e.ang;
  const mvx = Math.cos(e.ang) * spd;
  const mvy = Math.sin(e.ang) * spd;
  e.vx += (mvx - e.vx) * Math.min(1, dt * 8);
  e.vy += (mvy - e.vy) * Math.min(1, dt * 8);
  const kd = Math.exp(-8 * dt);
  e.kx *= kd;
  e.ky *= kd;
  const ox = e.x;
  const oy = e.y;
  e.x += (e.vx + e.kx) * dt;
  e.y += (e.vy + e.ky) * dt;
  g.world.resolve(e, e.r);

  // separation from other infected
  for (const o of g.enemies) {
    if (o === e) continue;
    const ddx = e.x - o.x;
    const ddy = e.y - o.y;
    if (Math.abs(ddx) > 44 || Math.abs(ddy) > 44) continue;
    const dd = Math.hypot(ddx, ddy);
    const min = e.r + o.r;
    if (dd < min && dd > 0.01) {
      const push = ((min - dd) * 0.5 * o.mass) / (e.mass + o.mass) * 2;
      e.x += (ddx / dd) * push;
      e.y += (ddy / dd) * push;
    }
  }
  // collision with player body
  if (!p.rolling && !p.dead) {
    const pd = Math.hypot(e.x - p.x, e.y - p.y);
    const min = e.r + p.r - 3;
    if (pd < min && pd > 0.01) {
      const ov = min - pd;
      const nx = (e.x - p.x) / pd;
      const ny = (e.y - p.y) / pd;
      e.x += nx * ov * 0.75;
      e.y += ny * ov * 0.75;
      p.x -= nx * ov * 0.25 / e.mass;
      p.y -= ny * ov * 0.25 / e.mass;
    }
  }
  g.world.resolve(e, e.r);

  // stuck handling
  const real = Math.hypot(e.x - ox, e.y - oy) / Math.max(dt, 1e-4);
  if (e.state === 'chase' && spd > 20) {
    if (real < spd * 0.3) {
      e.stuck += dt;
      if (e.stuck > 0.3) {
        e.side = Math.random() < 0.5 ? 1 : -1;
        e.sideT = rand(0.6, 1.2);
        e.stuck = 0;
      }
    } else e.stuck = Math.max(0, e.stuck - dt);
  }

  // animation
  e.move = clamp(real / 85, 0, 1);
  e.step += (real * dt) / 17;
  const half = Math.floor(e.step / Math.PI);
  if (half !== e.lastStep) {
    e.lastStep = half;
    // bloody footprints
    const wet = g.blood.wetAt(e.x, e.y);
    if (wet > 0.35) e.feet = Math.max(e.feet, wet);
    if (e.feet > 0.12 && e.move > 0.2) {
      g.blood.footprint(e.x, e.y, Math.atan2(e.vy, e.vx), e.feet * 0.8, half % 2 ? 1 : -1);
      e.feet *= 0.88;
    }
  }
  const t = g.time;
  const wob = Math.sin(t * 2 + e.id) * 0.3;
  e.headAng = lerpAngle(e.headAng, e.ang + wob + e.headSnap * 0.9 * e.snapDir, Math.min(1, dt * 14));
}
