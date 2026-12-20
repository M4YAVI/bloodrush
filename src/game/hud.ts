import type { Game } from './engine';
import { WEAPONS } from './types';
import { MAP_H, MAP_W } from './world';
import { angDiff, clamp, TAU } from './util';

const FONT = "'Oswald','Arial Narrow','Helvetica Neue',sans-serif";

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fmtTime(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function drawHud(g: Game, ctx: CanvasRenderingContext2D, W: number, H: number) {
  const p = g.player;
  const u = H / 900;
  const lw = W / u;
  const t = g.time;

  // ---------------- drifting crimson-dusk embers (atmosphere!)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (g.embers.length > 0) {
    ctx.save();
    for (const em of g.embers) {
      const fl = 0.6 + 0.4 * Math.sin(t * 5 + em.x * 20);
      ctx.fillStyle = `rgba(255,${Math.floor(110 + fl * 70)},55,${(em.a * fl * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(em.x * W, em.y * H, em.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------------- screen overlays (device px)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  const lowHp = p.dead ? 1 : clamp((45 - p.hp) / 45, 0, 1);
  const pulse = 0.5 + 0.5 * Math.sin(t * (4 + lowHp * 4));
  const redA = clamp(g.redFlash * 0.55 + lowHp * (0.25 + pulse * 0.2), 0, 0.85);
  if (redA > 0.01) {
    const rg = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.9);
    rg.addColorStop(0, 'rgba(120,0,0,0)');
    rg.addColorStop(1, `rgba(150,0,6,${redA})`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }
  if (g.flashScreen > 0.01) {
    ctx.fillStyle = `rgba(255,240,235,${g.flashScreen * 0.16})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (g.slowT > 0) {
    const sg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    sg.addColorStop(0, 'rgba(120,200,255,0)');
    sg.addColorStop(1, 'rgba(120,200,255,0.22)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
  }
  if (p.dead) {
    ctx.fillStyle = `rgba(20,0,0,${clamp(p.deadT * 0.3, 0, 0.5)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // ---------------- logical HUD
  ctx.setTransform(u, 0, 0, u, 0, 0);
  ctx.textBaseline = 'alphabetic';

  // --- health
  {
    const x = 30;
    const y = 900 - 104;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x - 12, y - 14, 330, 92, 10);
    ctx.fill();
    // heart
    const hb = 1 + (lowHp > 0.2 ? pulse * 0.15 : 0);
    ctx.save();
    ctx.translate(x + 16, y + 16);
    ctx.scale(hb, hb);
    ctx.fillStyle = lowHp > 0.3 ? '#ff2a2a' : '#c4161c';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.bezierCurveTo(-20, -2, -10, -18, 0, -6);
    ctx.bezierCurveTo(10, -18, 20, -2, 0, 12);
    ctx.fill();
    ctx.restore();
    const bw = 250;
    const bx = x + 46;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, bx, y + 4, bw, 20, 4);
    ctx.fill();
    const frac = clamp(p.hp / p.maxHp, 0, 1);
    const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    gr.addColorStop(0, '#5a0509');
    gr.addColorStop(1, lowHp > 0.3 ? '#ff3030' : '#d41b22');
    ctx.fillStyle = gr;
    rr(ctx, bx, y + 4, Math.max(0, bw * frac), 20, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, bx + 2, y + 6, Math.max(0, bw * frac - 4), 5, 2);
    ctx.fill();
    // drips from the bar
    ctx.fillStyle = '#b3141b';
    for (let i = 0; i < 4; i++) {
      const dx = bx + ((i * 61 + 20) % Math.max(30, bw * frac));
      const ph = (t * 0.35 + i * 0.27) % 1;
      if (frac > 0.05 && dx < bx + bw * frac) {
        ctx.beginPath();
        ctx.ellipse(dx, y + 24 + ph * 22, 1.8, 2.8 + ph * 2, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#fff';
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(`${Math.ceil(p.hp)}`, bx + 8, y + 20);
    // stamina
    const sy = y + 38;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, bx, sy, 200, 9, 3);
    ctx.fill();
    const sf = clamp(p.stamina / p.maxStamina, 0, 1);
    const deny = g.staminaDeny > 0 && Math.floor(g.staminaDeny * 8) % 2 === 0;
    ctx.fillStyle = p.exhausted || deny ? '#ff5a3c' : sf > 0.4 ? '#8fd16a' : '#e0b040';
    rr(ctx, bx, sy, 200 * sf, 9, 3);
    ctx.fill();
    // dodge cost marker
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(bx + 200 * 0.22, sy - 2, 2, 13);
    // dodge + shadow dash status pills
    const ready = p.stamina >= 17.6 && !p.rolling;
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = ready ? '#bfffd0' : '#8a8a8a';
    ctx.fillText(ready ? 'RMB · DODGE' : 'RMB · DODGE …', bx + 208, sy + 9);
    const dashReady = g.dashCD <= 0 && p.stamina >= 24;
    ctx.fillStyle = dashReady ? '#5ce1ff' : '#7a7a7a';
    ctx.fillText(dashReady ? 'E · SHADOW DASH READY' : `E · DASH ${g.dashCD.toFixed(1)}s`, bx + 110, y + 68);
    // bleeding
    if (p.wounds.length > 0 && !p.dead) {
      ctx.fillStyle = `rgba(255,70,70,${0.55 + pulse * 0.45})`;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText('● BLEEDING', bx, y + 68);
    }
  }

  // --- weapon panel (5-slot arsenal!)
  {
    const slotW = 74;
    const gap = 6;
    const panelW = WEAPONS.length * (slotW + gap) - gap + 24;
    const x = lw - 24 - panelW;
    const y = 900 - 112;
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    rr(ctx, x, y - 10, panelW, 98, 10);
    ctx.fill();
    for (let i = 0; i < WEAPONS.length; i++) {
      const sp = WEAPONS[i];
      const on = p.weapon === i;
      const sx = x + 12 + i * (slotW + gap);
      ctx.fillStyle = on ? 'rgba(220,38,38,0.34)' : 'rgba(255,255,255,0.06)';
      rr(ctx, sx, y, slotW, 26, 5);
      ctx.fill();
      if (on) {
        ctx.strokeStyle = 'rgba(255,110,90,0.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = on ? '#fff' : '#969696';
      ctx.font = `600 12px ${FONT}`;
      ctx.fillText(`${i + 1} ${sp.short}`, sx + 6, y + 17);
    }
    const spec = WEAPONS[p.weapon];
    const bx = x + 14;
    if (!spec.melee) {
      ctx.fillStyle = p.ammo === 0 ? '#ff5050' : '#fff';
      ctx.font = `600 34px ${FONT}`;
      ctx.fillText(`${p.ammo}`, bx, y + 66);
      ctx.fillStyle = '#9a9a9a';
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText(`/ ${p.reserve}`, bx + 54, y + 66);
      ctx.fillStyle = '#d4d4d4';
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(spec.name, bx + 135, y + 48);
      if (p.reloadT > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        rr(ctx, bx + 135, y + 54, 140, 8, 3);
        ctx.fill();
        ctx.fillStyle = '#ffd37a';
        rr(ctx, bx + 135, y + 54, 140 * clamp(1 - p.reloadT / Math.max(0.1, p.reloadDur), 0, 1), 8, 3);
        ctx.fill();
        ctx.font = `500 11px ${FONT}`;
        ctx.fillStyle = '#ffd37a';
        ctx.fillText('RELOADING', bx + 135, y + 76);
      } else {
        ctx.font = `500 11px ${FONT}`;
        ctx.fillStyle = '#8e8e8e';
        ctx.fillText(spec.auto ? 'HOLD LMB FULL-AUTO · R RELOAD' : spec.id === 2 ? '8-PELLET BUCKSHOT · R RELOAD' : spec.id === 4 ? '3X PIERCE · R RELOAD' : 'SEMI-AUTO · R RELOAD', bx + 135, y + 68);
      }
    } else {
      ctx.fillStyle = '#eee';
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText('KATANA  ·  LMB 4-HIT COMBO + LEAP SLAM', bx, y + 52);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      rr(ctx, bx, y + 62, 180, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#b3121a';
      rr(ctx, bx, y + 62, 180 * clamp(p.blade, 0, 1), 6, 3);
      ctx.fill();
      ctx.fillStyle = '#999';
      ctx.font = `500 11px ${FONT}`;
      ctx.fillText('BLADE BLOOD', bx + 190, y + 69);
    }
  }

  // --- top-left stats
  {
    const x = 30;
    const y = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, x - 12, y - 14, 250, 100, 10);
    ctx.fill();
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = '#999';
    ctx.fillText('KILLS', x, y + 6);
    ctx.fillText('SURVIVED', x + 72, y + 6);
    ctx.fillText('BLOOD SPILLED', x, y + 54);
    ctx.fillStyle = '#fff';
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(`${g.kills}`, x, y + 32);
    ctx.fillText(fmtTime(g.playTime), x + 72, y + 32);
    ctx.fillStyle = '#e03038';
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(`${g.blood.litres.toFixed(1)} L`, x + 112, y + 56);
    // view mode pill
    ctx.fillStyle = g.fpsMode ? 'rgba(255,190,70,0.22)' : 'rgba(255,255,255,0.08)';
    rr(ctx, x, y + 66, 134, 18, 4);
    ctx.fill();
    ctx.fillStyle = g.fpsMode ? '#ffd37a' : '#b8b8b8';
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(g.fpsMode ? 'ALT · FPS VIEW' : 'ALT · TOP-DOWN', x + 8, y + 79);
    // live kill streak badge
    if (g.streak >= 2 && g.streakT > 0) {
      const sp = 0.65 + 0.35 * Math.sin(t * 14);
      ctx.fillStyle = `rgba(255,60,40,${(0.28 + sp * 0.2).toFixed(2)})`;
      rr(ctx, x + 142, y + 66, 92, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#ffdf78';
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(`${g.streak}X STREAK`, x + 150, y + 79);
    }
  }

  // --- minimap
  {
    const mw = 232;
    const mh = 155;
    const x = lw - mw - 30;
    const y = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    rr(ctx, x - 6, y - 6, mw + 12, mh + 12, 8);
    ctx.fill();
    ctx.save();
    rr(ctx, x, y, mw, mh, 4);
    ctx.clip();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(g.world.minimap, x, y, mw, mh);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,10,0.25)';
    ctx.fillRect(x, y, mw, mh);
    const mx = (wx: number) => x + (wx / MAP_W) * mw;
    const my = (wy: number) => y + (wy / MAP_H) * mh;
    // extraction
    const e = g.world.extract;
    const ep = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.fillStyle = `rgba(120,255,160,${0.35 + ep * 0.5})`;
    ctx.beginPath();
    ctx.arc(mx(e.x), my(e.y), 5 + ep * 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0a2a14';
    ctx.font = `700 8px ${FONT}`;
    ctx.fillText('H', mx(e.x) - 2.5, my(e.y) + 3);
    // nearby infected
    ctx.fillStyle = 'rgba(255,60,60,0.9)';
    for (const en of g.enemies) {
      if (Math.hypot(en.x - p.x, en.y - p.y) > 650) continue;
      ctx.beginPath();
      ctx.arc(mx(en.x), my(en.y), 1.8, 0, TAU);
      ctx.fill();
    }
    // pickups
    ctx.fillStyle = 'rgba(255,230,120,0.9)';
    for (const k of g.pickups) {
      if (Math.hypot(k.x - p.x, k.y - p.y) > 500) continue;
      ctx.fillRect(mx(k.x) - 1, my(k.y) - 1, 2, 2);
    }
    // view rect (top-down) or FOV cone (FPS)
    if (g.fpsMode) {
      ctx.fillStyle = 'rgba(255,230,140,0.18)';
      ctx.beginPath();
      ctx.moveTo(mx(p.x), my(p.y));
      ctx.arc(mx(p.x), my(p.y), 24, p.ang - 0.66, p.ang + 0.66);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx(g.view.x0), my(g.view.y0), ((g.view.x1 - g.view.x0) / MAP_W) * mw, ((g.view.y1 - g.view.y0) / MAP_H) * mh);
    }
    // player
    ctx.save();
    ctx.translate(mx(p.x), my(p.y));
    ctx.rotate(p.ang);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -3.8);
    ctx.lineTo(-4, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    ctx.fillStyle = '#9a9a9a';
    ctx.font = `500 11px ${FONT}`;
    ctx.fillText('MAP', x, y + mh + 20);
  }

  // --- objective
  {
    const e = g.world.extract;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    const cx = lw / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    rr(ctx, cx - 150, 24, 300, 54, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fe9b0';
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(g.extractT > 0 ? 'BOARDING…' : 'REACH THE EXTRACTION POINT', cx + 12, 46);
    ctx.fillStyle = '#fff';
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(`${Math.max(0, Math.round(d / 32))} m`, cx + 12, 69);
    ctx.textAlign = 'left';
    ctx.save();
    ctx.translate(cx - 120, 51);
    ctx.rotate(g.fpsMode ? a - p.ang - Math.PI / 2 : a);
    ctx.fillStyle = '#7dffa0';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // --- floaters
  ctx.textAlign = 'center';
  for (const f of g.floaters) {
    const k = f.t / f.max;
    const al = k < 0.1 ? k / 0.1 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    const sc = 1 + (k < 0.12 ? (0.12 - k) * 4 : 0);
    ctx.save();
    ctx.translate(lw / 2, 230 - k * 20);
    ctx.scale(sc, sc);
    ctx.globalAlpha = clamp(al, 0, 1);
    ctx.fillStyle = f.col;
    ctx.shadowColor = f.col;
    ctx.shadowBlur = 18;
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText(f.text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.font = `500 15px ${FONT}`;
    ctx.fillText(f.sub, 0, 26);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // --- control hint
  if (g.hint > 0) {
    const a = clamp(g.hint / 3, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, lw / 2 - 380, 900 - 70, 760, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.font = `500 15px ${FONT}`;
    ctx.fillText(
      g.fpsMode
        ? 'WASD MOVE  ·  MOUSE / ←→ LOOK  ·  SHIFT SPRINT  ·  LMB ATTACK  ·  RMB DODGE  ·  ALT TOP-DOWN'
        : 'WASD MOVE  ·  SHIFT SPRINT  ·  LMB ATTACK  ·  RMB DODGE ROLL  ·  Q SWAP  ·  F LIGHT  ·  ALT FPS',
      lw / 2,
      900 - 46,
    );
    ctx.globalAlpha = 1;
  }
  if (p.counterT > 0 && !p.dead) {
    ctx.fillStyle = '#9fe7ff';
    ctx.font = `600 16px ${FONT}`;
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 14);
    ctx.fillText('COUNTER READY — NEXT HIT DEALS +60%', lw / 2, 900 - 120);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';

  // --- crosshair
  if (!p.dead) {
    const cx = g.fpsMode ? lw / 2 : g.mouse.x / u;
    const cy = g.fpsMode ? 450 : g.mouse.y / u;
    let over = false;
    if (g.fpsMode) {
      for (const e of g.enemies) {
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 750) continue;
        const ea = Math.atan2(dy, dx);
        const tol = Math.atan2(e.r + 8, Math.max(d, 20));
        if (Math.abs(angDiff(ea, p.ang)) < tol && g.world.clearLine(p.x, p.y, e.x, e.y)) {
          over = true;
          break;
        }
      }
    } else {
      for (const e of g.enemies) {
        if (Math.hypot(e.x - g.mouseWorld.x, e.y - g.mouseWorld.y) < e.r + 6) {
          over = true;
          break;
        }
      }
    }
    ctx.strokeStyle = over ? '#ff4a4a' : 'rgba(255,255,255,0.92)';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 3;
    if (p.weapon === 2) {
      // Wide buckshot spread reticle for 12g shotgun
      ctx.beginPath();
      ctx.arc(cx, cy, 18 + p.recoil * 12, 0, TAU);
      ctx.stroke();
    } else if (p.weapon === 4) {
      // Precision sniper crosshair
      const r0 = 6 + p.recoil * 10;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * (r0 + 14), cy + Math.sin(a) * (r0 + 14));
        ctx.stroke();
      }
    } else if (p.weapon >= 1) {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + (p.weapon === 3 ? 0 : Math.PI / 4);
        const r0 = 9 + p.recoil * 9;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * (r0 + 8), cy + Math.sin(a) * (r0 + 8));
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crisp FPS Hitmarker (X flash on impact; crimson on kill/dismember!)
    if (g.hitmarkerT > 0) {
      const ha = clamp(g.hitmarkerT / 0.16, 0, 1);
      const spread = 6 + (1 - ha) * 5;
      const len = g.hitmarkerKill ? 10 : 7;
      ctx.strokeStyle = g.hitmarkerKill ? `rgba(255,46,56,${ha.toFixed(2)})` : `rgba(255,255,255,${ha.toFixed(2)})`;
      ctx.lineWidth = g.hitmarkerKill ? 3 : 2.2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * spread, cy + Math.sin(a) * spread);
        ctx.lineTo(cx + Math.cos(a) * (spread + len), cy + Math.sin(a) * (spread + len));
        ctx.stroke();
      }
    }

    // Directional Damage Arc (shows exact direction enemy struck from!)
    if (g.dmgDirT > 0) {
      const da = clamp(g.dmgDirT / 0.85, 0, 1);
      const relA = g.fpsMode ? g.dmgDirAng - p.ang - Math.PI / 2 : g.dmgDirAng;
      ctx.strokeStyle = `rgba(255,34,42,${(da * 0.9).toFixed(2)})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(lw / 2, 450, 96, relA - 0.45, relA + 0.45);
      ctx.stroke();
    }

    // stamina ring (dodge readiness)
    const sf = clamp(p.stamina / p.maxStamina, 0, 1);
    ctx.strokeStyle = sf > 0.22 ? 'rgba(143,209,106,0.65)' : 'rgba(255,90,60,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, -Math.PI / 2, -Math.PI / 2 + sf * TAU);
    ctx.stroke();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
