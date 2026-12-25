import type { Game } from './engine';
import type { Enemy } from './types';
import { BOMB_SPECS, WEAPONS } from './types';
import { COUNTRIES, MAP_H, MAP_W } from './world';
import { drawGlobeAtlas } from './globe';
import { getTitanPortraitSprite } from './draw';
import { angDiff, clamp, TAU } from './util';
import knightPortraitUrl from '../assets/sprites/knight_portrait.png';

let KNIGHT_PORTRAIT: HTMLImageElement | null = null;
if (typeof Image !== 'undefined') {
  const kp = new Image();
  kp.onload = () => {
    KNIGHT_PORTRAIT = kp;
  };
  kp.src = knightPortraitUrl;
}

const FONT = "'Oswald','Arial Narrow','Helvetica Neue',sans-serif";
const MINIMAP_BUF: Enemy[] = [];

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

  // Full-screen interactive 3D Round Earth Globe Atlas (M key) — covers HUD cleanly with zero clutter!
  if (g.mapOpen) {
    drawGlobeAtlas(g, ctx, lw, 900);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }

  // --- health + Armored Knight Hero Portrait badge
  {
    const x = 30;
    const y = 900 - 104;
    if (KNIGHT_PORTRAIT && !g.phoneOpen) {
      ctx.save();
      ctx.fillStyle = 'rgba(12,16,20,0.82)';
      rr(ctx, x - 12, y - 92, 74, 74, 12);
      ctx.fill();
      ctx.strokeStyle = lowHp > 0.3 ? 'rgba(255,60,60,0.8)' : 'rgba(180,210,235,0.45)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      rr(ctx, x - 10, y - 90, 70, 70, 10);
      ctx.clip();
      ctx.drawImage(KNIGHT_PORTRAIT, x - 14, y - 92, 78, 78);
      ctx.restore();
    }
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

  // --- weapon panel (10-slot arsenal incl. Fire Staff & Peacemaker + CS2 bomb slots + B buy hint!)
  {
    const slotW = WEAPONS.length > 8 ? 50 : 58;
    const gap = 3;
    const panelW = WEAPONS.length * (slotW + gap) - gap + 22;
    const x = lw - 24 - panelW;
    const y = 900 - 112;
    // Compact CS2 Bomb Utility row floating cleanly above the weapon panel!
    const bx0 = x;
    const by0 = y - 42;
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    rr(ctx, bx0, by0, panelW, 28, 7);
    ctx.fill();
    for (let i = 0; i < BOMB_SPECS.length; i++) {
      const bs = BOMB_SPECS[i];
      const cnt = g.bombs[bs.kind] ?? 0;
      const sel = g.selectedBomb === bs.kind;
      const active = sel && g.bombEquipped;
      const sx = bx0 + 8 + i * 76;
      ctx.fillStyle = active ? 'rgba(255,180,90,0.22)' : cnt > 0 ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)';
      rr(ctx, sx, by0 + 4, 72, 20, 4);
      ctx.fill();
      if (sel) {
        ctx.save();
        ctx.globalAlpha = active ? 0.95 : 0.45;
        ctx.strokeStyle = bs.color;
        ctx.lineWidth = active ? 1.6 : 1;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = cnt > 0 || active ? bs.color : '#666';
      ctx.font = `700 10.5px ${FONT}`;
      ctx.fillText(bs.key ? `${bs.key} ${bs.short}` : bs.short, sx + 5, by0 + 18);
      ctx.fillStyle = cnt > 0 ? '#fff' : '#666';
      ctx.textAlign = 'right';
      ctx.fillText(`x${cnt}`, sx + 67, by0 + 18);
      ctx.textAlign = 'left';
    }
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#34f5a8';
    ctx.fillText('B BUY', bx0 + panelW - 10, by0 + 18);
    ctx.fillStyle = '#fb923c';
    ctx.fillText('V SWAP ·', bx0 + panelW - 46, by0 + 18);
    ctx.textAlign = 'left';

    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    rr(ctx, x, y - 10, panelW, 98, 10);
    ctx.fill();
    for (let i = 0; i < WEAPONS.length; i++) {
      const sp = WEAPONS[i];
      const owned = g.player.owned[i];
      const on = p.weapon === i && !g.bombEquipped;
      const sx = x + 11 + i * (slotW + gap);
      ctx.fillStyle = on ? 'rgba(220,38,38,0.34)' : owned ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.3)';
      rr(ctx, sx, y, slotW, 26, 5);
      ctx.fill();
      if (on) {
        ctx.strokeStyle = 'rgba(255,110,90,0.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = on ? '#fff' : owned ? '#9e9e9e' : '#4a4a4a';
      ctx.font = `600 9.5px ${FONT}`;
      const keyLbl = i === 9 ? '0' : `${i + 1}`;
      ctx.fillText(`${keyLbl} ${sp.short}`, sx + 3, y + 17);
    }
    const spec = WEAPONS[p.weapon];
    const bx = x + 14;
    if (g.bombEquipped) {
      const bs = BOMB_SPECS.find((b) => b.kind === g.selectedBomb) ?? BOMB_SPECS[0];
      const cnt = g.bombs[bs.kind] ?? 0;
      ctx.fillStyle = cnt === 0 ? '#ff5050' : '#fff';
      ctx.font = `600 34px ${FONT}`;
      ctx.fillText(`x${cnt}`, bx, y + 66);
      ctx.fillStyle = bs.color;
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(bs.name, bx + 78, y + 48);
      ctx.fillStyle = '#9a9a9a';
      ctx.font = `500 11px ${FONT}`;
      ctx.fillText('LMB THROW · V SWAP · Q WEAPON', bx + 78, y + 68);
    } else if (!spec.melee) {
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
    rr(ctx, x - 12, y - 14, 278, 100, 10);
    ctx.fill();
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = '#999';
    ctx.fillText('KILLS', x, y + 6);
    ctx.fillText('SURVIVED', x + 72, y + 6);
    ctx.fillStyle = '#34f5a8';
    ctx.fillText('CREDITS (B)', x + 158, y + 6);
    ctx.fillStyle = '#999';
    ctx.fillText('BLOOD SPILLED', x, y + 54);
    ctx.fillStyle = '#fff';
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(`${g.kills}`, x, y + 32);
    ctx.fillText(fmtTime(g.playTime), x + 72, y + 32);
    ctx.fillStyle = '#34f5a8';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(`$${g.money.toLocaleString()}`, x + 158, y + 32);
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
    // Live Battleworld Territory & Faction War Tracker (10,000-strong reserves + 1,000+ camps per group!)
    const fr = g.factionReserves;
    const tc = g.territoryCounts;
    const wy = y + 96;
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    rr(ctx, x - 12, wy, 440, 56, 6);
    ctx.fill();
    ctx.font = `700 9.5px ${FONT}`;
    ctx.fillStyle = '#ff4a4a';
    ctx.fillText(`Z:${fr.zombie.toLocaleString()}`, x - 2, wy + 15);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillText(`IRON:${fr.axis.toLocaleString()}`, x + 56, wy + 15);
    ctx.fillStyle = '#5aff96';
    ctx.fillText(`MOD:${fr.modern.toLocaleString()}`, x + 132, wy + 15);
    ctx.fillStyle = '#56d8ff';
    ctx.fillText(`ANC:${fr.ancient.toLocaleString()}`, x + 206, wy + 15);
    ctx.fillStyle = '#facc15';
    ctx.fillText(`WLD:${fr.wild.toLocaleString()}`, x + 280, wy + 15);
    ctx.fillStyle = '#c06aff';
    ctx.fillText(`ALN:${fr.alien.toLocaleString()}`, x + 352, wy + 15);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`COW:${fr.cowboy.toLocaleString()}`, x - 2, wy + 31);
    ctx.fillStyle = '#a855f7';
    ctx.fillText(`MAG:${fr.magic.toLocaleString()}`, x + 76, wy + 31);
    ctx.fillStyle = '#ff2e4c';
    ctx.fillText(`DMN:${fr.demon.toLocaleString()}`, x + 154, wy + 31);
    // Territory counts row
    ctx.font = `600 9px ${FONT}`;
    ctx.fillStyle = '#b4b4b4';
    ctx.fillText(`CAMPS  I:${tc.axis} Z:${tc.zombie} M:${tc.modern} A:${tc.ancient} W:${tc.wild} X:${tc.alien} C:${tc.cowboy} MG:${tc.magic} D:${tc.demon} ALLY:${g.world.allyCamps.length}`, x - 2, wy + 48);

    // Following Allies Squad badge!
    if (g.alliesFollowing > 0 || g.world.allyCamps.length > 0) {
      const ay = wy + 62;
      ctx.fillStyle = g.alliesFollowing > 0 ? 'rgba(16,80,62,0.78)' : 'rgba(0,0,0,0.52)';
      rr(ctx, x - 12, ay, 240, 24, 6);
      ctx.fill();
      ctx.strokeStyle = g.alliesFollowing > 0 ? 'rgba(52,245,168,0.65)' : 'rgba(52,245,168,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#34f5a8';
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(
        g.alliesFollowing > 0
          ? `▲ ALLIES FOLLOWING: ${g.alliesFollowing}`
          : '▲ FIND GLOWING ALLY CAMPS TO RECRUIT',
        x - 2,
        ay + 15.5,
      );
    }
  }

  // --- minimap
  {
    // Local zoomed tactical minimap with EXACT 1.5:1 aspect ratio (zero vertical stretching!)
    const mw = 232;
    const mh = 155;
    const x = lw - mw - 30;
    const y = 30;
    const winH = MAP_H; // full north-south height so countries read like real Europe!
    const winW = winH * (mw / mh); // ~19,200 wide matching 232x155 ratio 1:1
    const wx0 = clamp(p.x - winW * 0.5, 0, Math.max(0, MAP_W - winW));
    const wy0 = clamp(p.y - winH * 0.5, 0, Math.max(0, MAP_H - winH));
    const mm = g.world.minimap;
    const cm = g.world.countryMap;

    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    rr(ctx, x - 6, y - 6, mw + 12, mh + 12, 8);
    ctx.fill();
    ctx.save();
    rr(ctx, x, y, mw, mh, 4);
    ctx.clip();
      ctx.fillStyle = '#0d1410';
    ctx.fillRect(x, y, mw, mh);

    // Slice exact matching geographic window from terrain minimap & smooth Europe-style country atlas
    const sx0 = (wx0 / MAP_W) * mm.width;
    const sy0 = (wy0 / MAP_H) * mm.height;
    const sw = (winW / MAP_W) * mm.width;
    const sh = (winH / MAP_H) * mm.height;
    ctx.globalAlpha = 0.88;
    ctx.drawImage(mm, sx0, sy0, sw, sh, x, y, mw, mh);
    if (cm) {
      const cx0 = (wx0 / MAP_W) * cm.width;
      const cy0 = (wy0 / MAP_H) * cm.height;
      const cw = (winW / MAP_W) * cm.width;
      const ch = (winH / MAP_H) * cm.height;
      ctx.globalAlpha = 0.82;
      ctx.drawImage(cm, cx0, cy0, cw, ch, x, y, mw, mh);
    }
    ctx.globalAlpha = 1;
    const mx = (wx: number) => x + ((wx - wx0) / winW) * mw;
    const my = (wy: number) => y + ((wy - wy0) / winH) * mh;
    // extraction (clamped to minimap edge if east of window)
    const e = g.world.extract;
    const ep = 0.5 + 0.5 * Math.sin(t * 4);
    const ex = clamp(mx(e.x), x + 8, x + mw - 8);
    const ey = clamp(my(e.y), y + 8, y + mh - 8);
    ctx.fillStyle = `rgba(120,255,160,${0.4 + ep * 0.45})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 5 + ep * 1.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0a2a14';
    ctx.font = `700 8px ${FONT}`;
    ctx.fillText('H', ex - 2.5, ey + 3);
    // Sovereign Nation Forts & animated birth pulse rings on minimap!
    for (const fort of g.world.allForts) {
      const fx = mx(fort.x);
      const fy = my(fort.y);
      if (fx < x - 8 || fx > x + mw + 8 || fy < y - 8 || fy > y + mh + 8) continue;
      const col = COUNTRIES[fort.owner].color;
      if (fort.birthPulse > 0.05) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = fort.birthPulse * 0.85;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(fx, fy, 4 + (1 - fort.birthPulse) * 9, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(fx, fy - (fort.isCapital ? 4.5 : 3.2));
      ctx.lineTo(fx + (fort.isCapital ? 4.5 : 3.2), fy);
      ctx.lineTo(fx, fy + (fort.isCapital ? 4.5 : 3.2));
      ctx.lineTo(fx - (fort.isCapital ? 4.5 : 3.2), fy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = fort.isCapital ? '#fff' : '#000';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    // Ally camps (glowing emerald circles!) & Enemy Iron Guard camps (crimson dots) on minimap!
    for (const ac of g.world.allyCamps) {
      if (ac.activated) continue;
      const ax = mx(ac.beaconX);
      const ay = my(ac.beaconY);
      if (ax < x - 6 || ax > x + mw + 6 || ay < y - 6 || ay > y + mh + 6) continue;
      ctx.fillStyle = `rgba(52,245,168,${(0.55 + ep * 0.4).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(ax, ay, 3.0 + ep * 1.1, 0, TAU);
      ctx.fill();
    }
    for (const ec of g.world.enemyCamps) {
      if (ec.kind !== 'axis') continue;
      const ex2 = mx(ec.x);
      const ey2 = my(ec.y);
      if (ex2 < x - 6 || ex2 > x + mw + 6 || ey2 < y - 6 || ey2 > y + mh + 6) continue;
      ctx.fillStyle = '#ff2828';
      ctx.fillRect(ex2 - 1.8, ey2 - 1.8, 3.6, 3.6);
    }
    // nearby enemies via spatial hash (O(nearby) — local radar ONLY, never cluttered with far dots!)
    const miniNear = g.queryEnemies(p.x, p.y, 1600, MINIMAP_BUF);
    for (let i = 0; i < miniNear.length; i++) {
      const en = miniNear[i];
      if (en.faction === 'titan') {
        // Neat pulsing red dot ONLY when a Titan is actually near you!
        const isColossus = en.type === 'titan_colossus';
        const tx = mx(en.x);
        const ty = my(en.y);
        if (tx < x || tx > x + mw || ty < y || ty > y + mh) continue;
        const pulse = 0.5 + 0.5 * Math.sin(g.time * 6.5 + en.id);
        const rDot = isColossus ? 5.2 : 3.6;
        ctx.strokeStyle = `rgba(255,36,36,${(0.32 + pulse * 0.55).toFixed(2)})`;
        ctx.lineWidth = isColossus ? 1.6 : 1.2;
        ctx.beginPath();
        ctx.arc(tx, ty, rDot + 2 + pulse * 3.5, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = '#ff1a1a';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(tx, ty, rDot, 0, TAU);
        ctx.fill();
        ctx.stroke();
        continue;
      }
      ctx.fillStyle =
        en.faction === 'zombie'
          ? 'rgba(132,204,22,0.95)'
          : en.faction === 'axis'
            ? '#ef4444'
            : en.faction === 'ally'
              ? '#2dd4bf'
              : en.faction === 'modern'
                ? '#5aff96'
                : en.faction === 'ancient'
                  ? '#38bdf8'
                  : en.faction === 'wild'
                    ? '#eab308'
                    : en.faction === 'alien'
                      ? '#d946ef'
                      : '#f97316';
      ctx.beginPath();
      ctx.arc(mx(en.x), my(en.y), en.type === 'trex' ? 3.2 : en.faction === 'zombie' ? 1.8 : 2.2, 0, TAU);
      ctx.fill();
    }
    // live sound-trigger ripples on minimap (gunshots, car alarms, sirens, explosions!)
    for (const sr of g.soundRings) {
      const k = clamp(1 - sr.t / sr.maxT, 0, 1);
      ctx.strokeStyle = sr.col;
      ctx.globalAlpha = k * 0.85;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx(sr.x), my(sr.y), (sr.r / winW) * mw, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // pickups
    ctx.fillStyle = 'rgba(255,230,120,0.9)';
    for (const k of g.pickups) {
      if (Math.hypot(k.x - p.x, k.y - p.y) > 900) continue;
      ctx.fillRect(mx(k.x) - 1, my(k.y) - 1, 2, 2);
    }
    // view rect (top-down) or FOV cone (FPS / 3D TPS)
    if (g.isLookAim) {
      ctx.fillStyle = 'rgba(255,230,140,0.2)';
      ctx.beginPath();
      ctx.moveTo(mx(p.x), my(p.y));
      ctx.arc(mx(p.x), my(p.y), 22, p.ang - 0.62, p.ang + 0.62);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx(g.view.x0), my(g.view.y0), ((g.view.x1 - g.view.x0) / winW) * mw, ((g.view.y1 - g.view.y0) / winH) * mh);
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
    // Blood color legend: purple zombie, red human/animal, green alien!
    ctx.fillStyle = '#c652ff';
    ctx.fillText('● Z', x, y + mh + 18);
    ctx.fillStyle = '#ff4444';
    ctx.fillText('● MOD', x + 32, y + mh + 18);
    ctx.fillStyle = '#56d8ff';
    ctx.fillText('● ANC', x + 80, y + mh + 18);
    ctx.fillStyle = '#facc15';
    ctx.fillText('● WLD', x + 128, y + mh + 18);
    ctx.fillStyle = '#34ff9a';
    ctx.fillText('● ALN', x + 178, y + mh + 18);
    // sound / noise meter under minimap
    const ny = y + mh + 26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x - 6, ny, mw + 12, 22, 5);
    ctx.fill();
    ctx.fillStyle = g.playerNoise > 0.6 ? '#ff5040' : g.playerNoise > 0.25 ? '#ffd060' : '#9ad8ff';
    rr(ctx, x + 52, ny + 7, (mw - 58) * clamp(g.playerNoise, 0, 1), 8, 3);
    ctx.fill();
    ctx.fillStyle = '#b4b4b4';
    ctx.font = `600 10px ${FONT}`;
    ctx.fillText('NOISE', x + 4, ny + 14.5);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `600 9.5px ${FONT}`;
    ctx.fillText('CAPS · RADAR  ·  TAB · PHONE  ·  M · MAP', x + 12, ny + 36);
    // Live Planet & Continent indicator pill
    const isEarth = g.world.planet === 'earth';
    const py = ny + 44;
    ctx.fillStyle = isEarth ? 'rgba(8, 38, 66, 0.78)' : 'rgba(42, 24, 10, 0.74)';
    rr(ctx, x - 6, py, mw + 12, 22, 5);
    ctx.fill();
    ctx.strokeStyle = isEarth ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = isEarth ? '#7dd3fc' : '#fcd34d';
    ctx.font = `700 10px ${FONT}`;
    const pLabel = isEarth
      ? `🌍 TERRA NOVA · ${g.world.earthContinentAt(p.x, p.y)}`
      : '⚔ BATTLEWORLD';
    ctx.fillText(pLabel, x + 2, py + 14.5);
    ctx.fillStyle = 'rgba(226,232,240,0.75)';
    ctx.font = `600 8.5px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('P: PLANET', x + mw, py + 14);
    ctx.textAlign = 'left';
    // Flashlight live status badge directly below noise bar!
    const fy = ny + 44;
    ctx.fillStyle = g.flashlight ? 'rgba(254,240,138,0.18)' : 'rgba(0,0,0,0.52)';
    rr(ctx, x - 6, fy, 114, 22, 5);
    ctx.fill();
    ctx.strokeStyle = g.flashlight ? 'rgba(254,240,138,0.75)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = g.flashlight ? '#fef08a' : '#9ca3af';
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText(g.flashlight ? '☀ [F] LIGHT: ON' : '○ [F] LIGHT: OFF', x + 6, fy + 14.5);
    // Current Country / Forest Sector badge right beside it
    if (g.currentSector) {
      const cDef = COUNTRIES[g.currentSector.owner];
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      rr(ctx, x + 114, fy, mw - 108, 22, 5);
      ctx.fill();
      ctx.strokeStyle = cDef.color;
      ctx.globalAlpha = 0.65;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = cDef.color;
      ctx.font = `700 9.5px ${FONT}`;
      ctx.fillText(`${cDef.emblem} ${cDef.short}`, x + 122, fy + 14.5);
    }
  }

  // --- Sleek Tactical Proximity RADAR Overlay (CapsLock key) highlighting nearby ANIMALS, DINOS & ALIENS! ---
  if (g.radarOpen) {
    const r = 132;
    const cx = lw - r - 36;
    const cy = 530;
    const RANGE = 1900; // world px radar scan radius
    const scale = r / RANGE;

    ctx.save();
    // Outer radar housing & glow
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(6,16,14,0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(56,255,175,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Clip inside radar dish
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();

    // Concentric range rings & crosshairs
    ctx.strokeStyle = 'rgba(56,255,175,0.18)';
    ctx.lineWidth = 1;
    for (const f of [0.25, 0.5, 0.75, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * f, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // Live rotating sonar sweep beam + fading cone trail!
    const sweep = (t * 2.2) % TAU;
    for (let i = 0; i < 10; i++) {
      const a0 = sweep - (i + 1) * 0.08;
      const a1 = sweep - i * 0.08;
      ctx.fillStyle = `rgba(48,255,165,${(0.16 * (1 - i / 10)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(130,255,205,0.92)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
    ctx.stroke();

    // Player facing cone
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r * 0.42, p.ang - 0.52, p.ang + 0.52);
    ctx.closePath();
    ctx.fill();

    // Scan nearby entities & count Animals, Dinos, Aliens, Zombies, Humans!
    let nearAnimals = 0;
    let nearDinos = 0;
    let nearAliens = 0;
    let nearZombies = 0;
    let nearestWildD = Infinity;
    let nearestAlienD = Infinity;
    const pulse = 0.5 + 0.5 * Math.sin(t * 9);

    for (let i = 0; i < g.enemies.length; i++) {
      const en = g.enemies[i];
      const dx = en.x - p.x;
      const dy = en.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > RANGE) continue;
      const bx = cx + dx * scale;
      const by = cy + dy * scale;

      if (en.faction === 'wild') {
        if (d < nearestWildD) nearestWildD = d;
        const isDino = en.type === 'raptor' || en.type === 'trex';
        if (isDino) nearDinos++;
        else nearAnimals++;
        // Pulsing golden-yellow diamond for wild animals & dinos (giant pulse for T-REX!)
        const sz = en.type === 'trex' ? 7 + pulse * 2.5 : isDino ? 5 + pulse * 1.4 : 4.2;
        ctx.fillStyle = en.type === 'trex' ? '#ff6420' : '#facc15';
        ctx.beginPath();
        ctx.moveTo(bx, by - sz);
        ctx.lineTo(bx + sz, by);
        ctx.lineTo(bx, by + sz);
        ctx.lineTo(bx - sz, by);
        ctx.closePath();
        ctx.fill();
        if (en.type === 'trex') {
          ctx.fillStyle = '#fff3c4';
          ctx.font = `700 8.5px ${FONT}`;
          ctx.textAlign = 'center';
          ctx.fillText('T-REX', bx, by - sz - 3);
        }
      } else if (en.faction === 'alien') {
        if (d < nearestAlienD) nearestAlienD = d;
        nearAliens++;
        // Purple triangle matching Alien blood!
        const sz = en.type === 'alienbrute' ? 6.5 + pulse * 1.6 : 4.8 + pulse;
        ctx.fillStyle = '#c044ff';
        ctx.beginPath();
        ctx.moveTo(bx, by - sz);
        ctx.lineTo(bx + sz * 0.9, by + sz * 0.75);
        ctx.lineTo(bx - sz * 0.9, by + sz * 0.75);
        ctx.closePath();
        ctx.fill();
      } else if (en.faction === 'zombie') {
        nearZombies++;
        // Acid green blip matching Zombie blood!
        ctx.fillStyle = 'rgba(66,245,104,0.92)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.3, 0, TAU);
        ctx.fill();
      } else if (en.faction === 'ally') {
        ctx.fillStyle = '#34f5a8';
        ctx.beginPath();
        ctx.arc(bx, by, en.following ? 3.6 : 2.9, 0, TAU);
        ctx.fill();
      } else {
        // Humans (modern, axis & ancient): bright red dots
        ctx.fillStyle = en.faction === 'axis' ? '#ff2028' : en.faction === 'modern' ? '#ff4444' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(bx, by, en.type === 'axis_officer' ? 3.8 : 2.4, 0, TAU);
        ctx.fill();
      }
    }

    // Active sound-trigger alarm pings on radar!
    for (const sr of g.soundRings) {
      const dx = sr.x - p.x;
      const dy = sr.y - p.y;
      if (Math.hypot(dx, dy) > RANGE) continue;
      const k = clamp(1 - sr.t / sr.maxT, 0, 1);
      ctx.strokeStyle = sr.col;
      ctx.globalAlpha = k * 0.8;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx + dx * scale, cy + dy * scale, sr.r * scale, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Player center dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Cardinal compass labels
    ctx.fillStyle = '#8ef5c8';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - r + 13);
    ctx.fillText('S', cx, cy + r - 5);
    ctx.fillText('W', cx - r + 9, cy + 4);
    ctx.fillText('E', cx + r - 9, cy + 4);

    // Title & proximity telemetry readout card beneath radar!
    ctx.fillStyle = '#7dffbe';
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText('TACTICAL RADAR  ·  CAPSLOCK', cx, cy - r - 16);

    const cardY = cy + r + 18;
    ctx.fillStyle = 'rgba(6,16,14,0.88)';
    rr(ctx, cx - r - 6, cardY, (r + 6) * 2, 56, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,255,175,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = `700 10.5px ${FONT}`;
    ctx.fillStyle = '#facc15';
    ctx.fillText(`◆ ANIMALS: ${nearAnimals}  DINOS: ${nearDinos}`, cx - r + 6, cardY + 16);
    ctx.fillStyle = '#c044ff';
    ctx.fillText(`▲ ALIENS: ${nearAliens}`, cx - r + 6, cardY + 32);
    ctx.fillStyle = '#42f568';
    ctx.fillText(`● ZOMBIES: ${nearZombies}`, cx - r + 116, cardY + 32);
    ctx.fillStyle = '#c4d4cc';
    ctx.font = `500 9.5px ${FONT}`;
    const wildTxt = nearestWildD < Infinity ? `${Math.round(nearestWildD / 32)}m` : '--';
    const alienTxt = nearestAlienD < Infinity ? `${Math.round(nearestAlienD / 32)}m` : '--';
    ctx.fillText(`NEAREST WILD: ${wildTxt}   ·   NEAREST ALIEN: ${alienTxt}`, cx - r + 6, cardY + 47);
    ctx.restore();
  }

  // --- Sleek Tactical SMARTPHONE side panel (TAB key) showing ALL live counts, births, total infected & feed! ---
  if (g.phoneOpen) {
    const pw = 258;
    const ph = 590;
    const px = 22;
    const py = 186;
    const fc = g.factionCounts;
    const tc = g.territoryCounts;

    // Phone outer bezel + soft glow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#090b10';
    rr(ctx, px, py, pw, ph, 28);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(180,200,220,0.32)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner glass screen
    ctx.fillStyle = 'rgba(14,17,24,0.94)';
    rr(ctx, px + 8, py + 8, pw - 16, ph - 16, 22);
    ctx.fill();

    // Speaker notch
    ctx.fillStyle = '#040507';
    rr(ctx, px + pw / 2 - 42, py + 12, 84, 14, 7);
    ctx.fill();

    // Status bar (time, signal, battery)
    ctx.fillStyle = '#d4dae4';
    ctx.font = `600 10px ${FONT}`;
    ctx.fillText(fmtTime(g.playTime), px + 22, py + 23);
    ctx.fillStyle = '#5aff96';
    ctx.fillRect(px + pw - 36, py + 16, 14, 7);
    ctx.strokeStyle = '#9aa4b2';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + pw - 38, py + 15, 18, 9);

    // Title header
    ctx.fillStyle = '#fff';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('BATTLEWORLD INTEL', px + 22, py + 52);
    ctx.fillStyle = '#9ca8b8';
    ctx.font = `500 10px ${FONT}`;
    ctx.fillText(`LIVE ${MAP_W.toLocaleString()} × ${MAP_H.toLocaleString()} TELEMETRY`, px + 22, py + 65);

    // Hero card: TOTAL INFECTED + TURNED FROM BITES!
    ctx.fillStyle = 'rgba(180,24,34,0.22)';
    rr(ctx, px + 18, py + 76, pw - 36, 62, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,75,75,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ff8a8a';
    ctx.font = `600 10px ${FONT}`;
    ctx.fillText('TOTAL INFECTED', px + 28, py + 93);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(`${g.totalInfected}`, px + 28, py + 123);
    ctx.fillStyle = '#9dff4a';
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(`+${g.turnedCount} TURNED`, px + 132, py + 108);
    ctx.fillStyle = '#c4cbd6';
    ctx.font = `500 10px ${FONT}`;
    ctx.fillText('FROM BITES', px + 132, py + 122);

    // Live Faction Population & Birth Cards (10,000-strong reserves + 1,000+ camps per group!)
    const fr = g.factionReserves;
    const rows: Array<[string, number, number, number, string, string]> = [
      ['ZOMBIES', fr.zombie, fc.zombie, tc.zombie, '#ff4444', 'ACTIVE'],
      ['IRON GUARD', fr.axis, fc.axis, tc.axis, '#ff2a32', 'ACTIVE'],
      ['COWBOYS & SHERIFFS', fr.cowboy, fc.cowboy, tc.cowboy, '#f59e0b', 'ACTIVE'],
      ['WITCH / WIZARD / BLADE', fr.magic, fc.magic, tc.magic, '#a855f7', 'ACTIVE'],
      ['DEMONS & DEMON KING', fr.demon, fc.demon, tc.demon, '#ff2e4c', 'ACTIVE'],
      ['TITANS (RED DOTS)', fr.titan, fc.titan, 0, '#ff1a1a', 'TRACKED'],
      ['ANCIENT WARRIORS', fr.ancient, fc.ancient, tc.ancient, '#56d8ff', 'ACTIVE'],
      ['ANIMALS & DINOS', fr.wild, fc.wild, tc.wild, '#facc15', 'ACTIVE'],
      ['ALIENS', fr.alien, fc.alien, tc.alien, '#c06aff', 'ACTIVE'],
      ['ALLIES FOLLOWING', fr.ally, g.alliesFollowing, g.world.allyCamps.length, '#34f5a8', 'FOLLOWING'],
    ];
    let ry = py + 144;
    for (const [label, alive, born, terr, col, verb] of rows) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      rr(ctx, px + 18, ry, pw - 36, 32, 6);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.font = `700 9.5px ${FONT}`;
      ctx.fillText(`● ${label}`, px + 26, ry + 11.5);
      ctx.fillStyle = '#fff';
      ctx.font = `700 13.5px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${alive.toLocaleString()}`, px + pw - 26, ry + 13.5);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9aa6b6';
      ctx.font = `500 8.5px ${FONT}`;
      ctx.fillText(`${born} ${verb}  ·  ${terr.toLocaleString()} CAMPS`, px + 26, ry + 22);
      // Live proportion bar
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      rr(ctx, px + 26, ry + 25.5, pw - 52, 3.5, 2);
      ctx.fill();
      ctx.fillStyle = col;
      rr(ctx, px + 26, ry + 25.5, Math.max(4, (pw - 52) * clamp(alive / 10000, 0, 1)), 3.5, 2);
      ctx.fill();
      ry += 35;
    }

    // Live Battleworld Event Feed (cleanly contained inside phone bezel!)
    const fy = ry + 6;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    rr(ctx, px + 18, fy, pw - 36, 82, 8);
    ctx.fill();
    ctx.fillStyle = '#9aa6b6';
    ctx.font = `600 9.5px ${FONT}`;
    ctx.fillText('LIVE WAR FEED', px + 26, fy + 14);
    ctx.font = `500 9.5px ${FONT}`;
    const show = g.liveFeed.slice(0, 4);
    for (let i = 0; i < show.length; i++) {
      ctx.fillStyle = show[i].col;
      ctx.fillText(show[i].msg.slice(0, 32), px + 26, fy + 30 + i * 14.5);
    }

    // Home indicator bar & footer
    ctx.fillStyle = '#b4b4b4';
    ctx.font = `600 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('CAPS RADAR  ·  TAB PHONE  ·  M MAP', px + pw / 2, py + ph - 20);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, px + pw / 2 - 44, py + ph - 12, 88, 4, 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.restore();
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

  // --- day / night clock & activity pill
  {
    const di = g.dayInfo;
    const cx = lw / 2;
    const hh = Math.floor(di.hour);
    const mm = Math.floor((di.hour - hh) * 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const col =
      di.phase === 'morning'
        ? '#fbbf24'
        : di.phase === 'day'
          ? '#fde047'
          : di.phase === 'dusk'
            ? '#fb923c'
            : '#f87171';
    const note =
      di.phase === 'morning'
        ? 'HUMANS & ALIENS ↑'
        : di.phase === 'day'
          ? 'ZOMBIES DORMANT'
          : di.phase === 'dusk'
            ? 'ANIMALS STIRRING'
            : 'ZOMBIES & WILD ACTIVE';
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    rr(ctx, cx - 150, 84, 300, 26, 7);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillStyle = col;
    ctx.textAlign = 'left';
    ctx.fillText(`${di.label} · ${clock}`, cx - 138, 101);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = `600 10.5px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(note, cx + 138, 101);
    // Live Country Border & Forest Sector pill below clock!
    if (g.currentSector) {
      const cDef = COUNTRIES[g.currentSector.owner];
      ctx.fillStyle = 'rgba(0,0,0,0.56)';
      rr(ctx, cx - 165, 114, 330, 22, 6);
      ctx.fill();
      ctx.strokeStyle = cDef.color;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.fillStyle = cDef.color;
      ctx.font = `700 10.5px ${FONT}`;
      const fTag = g.currentSector.isForest ? ' · FOREST FRONT' : '';
      ctx.fillText(`${cDef.emblem} ${cDef.name} — ${g.currentSector.name}${fTag}`, cx, 129);
    }
    ctx.textAlign = 'left';
  }

  // --- DEMON KING BOSS HEALTH BAR (appears when approaching the Demon King!)
  {
    let boss: (typeof g.enemies)[number] | null = null;
    for (let i = 0; i < g.enemies.length; i++) {
      const en = g.enemies[i];
      if (!en.dead && (en.type === 'demon_king' || en.type === 'titan_colossus') && Math.hypot(en.x - p.x, en.y - p.y) < 1800) {
        boss = en;
        break;
      }
    }
    if (boss) {
      const isTitan = boss.type === 'titan_colossus';
      const bw = 460;
      const bx = lw / 2 - bw / 2;
      const by = 162;
      const frac = clamp(boss.hp / boss.maxHp, 0, 1);
      const spr = isTitan ? getTitanPortraitSprite() : null;
      if (spr) {
        const ps = 54;
        ctx.drawImage(spr, bx - ps - 10, by - 28, ps * (spr.width / spr.height), ps);
      }
      ctx.fillStyle = isTitan ? 'rgba(26,6,6,0.86)' : 'rgba(18,4,8,0.82)';
      rr(ctx, bx - 10, by - 22, bw + 20, 44, 9);
      ctx.fill();
      ctx.strokeStyle = isTitan ? 'rgba(255,190,110,0.82)' : 'rgba(255,70,40,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = isTitan ? '#ffd28a' : '#ff9d2e';
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(isTitan ? 'COLOSSAL TITAN · AIM FOR THE NAPE' : 'DEMON KING · LORD OF HELLGATE', lw / 2, by - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      rr(ctx, bx, by + 2, bw, 13, 5);
      ctx.fill();
      ctx.fillStyle = '#ff2e4c';
      rr(ctx, bx, by + 2, Math.max(0, bw * frac), 13, 5);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `700 10px ${FONT}`;
      ctx.fillText(`${Math.ceil(boss.hp)} / ${boss.maxHp}`, lw / 2, by + 12);
      ctx.textAlign = 'left';
    }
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
