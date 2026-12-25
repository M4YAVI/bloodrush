import { useEffect, useRef, useState } from 'react';
import {
  WarsEarthEngine,
  type WarsEarthHudSnap,
} from '../game/wars/WarsEarthEngine';
import {
  KINGDOMS,
  KINGDOM_ORDER,
  isKingdomBorder,
  kingdomAtLonLat,
  type KingdomFort,
} from '../game/wars/earthKingdoms';
import {
  UNIT_CATEGORIES,
  UNIT_SPECS,
  UNIT_TYPES,
  type UnitCategory,
  type UnitType,
} from '../game/wars/units';
import { sampleEarthLonLat } from '../game/earthMap';
import { BOMB_SPECS, type Settings, type Stats } from '../game/types';

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

let CACHED_MAP_CANVAS: HTMLCanvasElement | null = null;
function getCachedKingdomMapCanvas(): HTMLCanvasElement {
  if (CACHED_MAP_CANVAS) return CACHED_MAP_CANVAS;
  const W = 512;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const dst = img.data;
  const kidGrid = new Uint8Array(W * H);
  const landGrid = new Uint8Array(W * H);
  const rG = new Uint8Array(W * H);
  const gG = new Uint8Array(W * H);
  const bG = new Uint8Array(W * H);
  for (let py = 0; py < H; py++) {
    const lat = (0.5 - (py + 0.5) / H) * 2 * 68;
    for (let px = 0; px < W; px++) {
      const lon = ((px + 0.5) / W - 0.5) * 360;
      const idx = py * W + px;
      const s = sampleEarthLonLat(lon, lat);
      const kid = kingdomAtLonLat(lon, lat);
      kidGrid[idx] = KINGDOM_ORDER.indexOf(kid);
      landGrid[idx] = s.isLand ? 1 : 0;
      if (s.isLand) {
        const [kr, kg, kb] = hexToRgb(KINGDOMS[kid].colorHex);
        rG[idx] = Math.round(s.r * 0.62 + kr * 0.38);
        gG[idx] = Math.round(s.g * 0.62 + kg * 0.38);
        bG[idx] = Math.round(s.b * 0.62 + kb * 0.38);
      } else {
        rG[idx] = s.r;
        gG[idx] = s.g;
        bG[idx] = s.b;
      }
    }
  }
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const idx = py * W + px;
      const k = kidGrid[idx];
      let r = rG[idx];
      let g = gG[idx];
      let b = bG[idx];
      if (landGrid[idx] === 1) {
        const isB =
          kidGrid[py * W + Math.max(0, px - 1)] !== k ||
          kidGrid[py * W + Math.min(W - 1, px + 1)] !== k ||
          kidGrid[Math.max(0, py - 1) * W + px] !== k ||
          kidGrid[Math.min(H - 1, py + 1) * W + px] !== k;
        if (isB) {
          const [kr, kg, kb] = hexToRgb(KINGDOMS[KINGDOM_ORDER[k]].colorHex);
          r = Math.min(255, Math.round(kr * 0.7 + 90));
          g = Math.min(255, Math.round(kg * 0.7 + 90));
          b = Math.min(255, Math.round(kb * 0.7 + 60));
        }
      }
      const i = idx * 4;
      dst[i] = r;
      dst[i + 1] = g;
      dst[i + 2] = b;
      dst[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  CACHED_MAP_CANVAS = cv;
  return cv;
}

function KingdomWorldMap({
  forts,
  playerLon,
  playerLat,
  onTeleport,
  onClose,
}: {
  forts: KingdomFort[];
  playerLon: number;
  playerLat: number;
  onTeleport: (lon: number, lat: number, label?: string) => void;
  onClose: () => void;
}) {
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const src = getCachedKingdomMapCanvas();
    cv.width = src.width;
    cv.height = src.height;
    cv.getContext('2d')!.drawImage(src, 0, 0);
    void isKingdomBorder;
  }, []);

  const toXY = (lon: number, lat: number) => ({
    left: `${((lon + 180) / 360) * 100}%`,
    top: `${((68 - lat) / 136) * 100}%`,
  });

  // Live kingdom fort share bar
  const totalForts = Math.max(1, forts.length);
  const fortCounts: Record<string, number> = {};
  for (const f of forts) fortCounts[f.kingdom] = (fortCounts[f.kingdom] ?? 0) + 1;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-6xl flex-col gap-4 rounded-2xl border border-sky-400/35 bg-zinc-950/95 p-5 shadow-2xl lg:flex-row">
        <div className="flex-1">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <div className="font-display text-2xl font-bold tracking-wider text-sky-300">
                TERRA NOVA · 10 KINGDOMS &amp; 31 FORTS
              </div>
              <div className="text-xs text-zinc-400">
                Click any fort, kingdom border, or land point to teleport your Armored Knight &amp; capture forts for Valerion Crown.
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-white/20"
            >
              Close (M)
            </button>
          </div>

          <div
            className="relative aspect-[2/1] w-full cursor-crosshair overflow-hidden rounded-xl border border-sky-400/25"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const u = (e.clientX - rect.left) / rect.width;
              const v = (e.clientY - rect.top) / rect.height;
              const lon = (u - 0.5) * 360;
              const lat = (0.5 - v) * 2 * 68;
              onTeleport(lon, lat);
            }}
          >
            <canvas ref={cvRef} className="h-full w-full" />

            {/* All 31 Forts across 10 Kingdoms */}
            {forts.map((ft) => {
              const kd = KINGDOMS[ft.kingdom];
              return (
                <button
                  key={ft.id}
                  type="button"
                  title={`${ft.name} (${kd.name})`}
                  style={toXY(ft.lon, ft.lat)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTeleport(ft.lon, ft.lat, `${kd.emblem} ${ft.name}`);
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 transition hover:z-20 hover:scale-125"
                >
                  <span
                    className={`flex items-center justify-center rounded-sm border text-[8px] font-bold shadow-lg ${
                      ft.isCapital ? 'h-4 w-4 border-white' : 'h-2.5 w-2.5 border-black/80'
                    } ${ft.contested > 0.1 ? 'animate-pulse ring-2 ring-yellow-300' : ''}`}
                    style={{ backgroundColor: kd.color }}
                  >
                    {ft.isCapital ? '★' : ''}
                  </span>
                </button>
              );
            })}

            {/* Player Knight Marker */}
            <div
              style={toXY(playerLon, playerLat)}
              className="pointer-events-none absolute z-30 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-cyan-300 shadow-[0_0_12px_#22d3ee]"
            />
          </div>

          {/* Stacked Fort Control Bar */}
          <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full border border-white/20">
            {KINGDOM_ORDER.map((kid) => {
              const cnt = fortCounts[kid] ?? 0;
              if (!cnt) return null;
              return (
                <div
                  key={kid}
                  style={{ width: `${(cnt / totalForts) * 100}%`, backgroundColor: KINGDOMS[kid].color }}
                  title={`${KINGDOMS[kid].name}: ${cnt} forts`}
                />
              );
            })}
          </div>
        </div>

        {/* Kingdom Ledger Sidebar */}
        <div className="w-full space-y-1.5 overflow-y-auto lg:max-h-[430px] lg:w-64">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
            Kingdoms &amp; Warriors
          </div>
          {KINGDOM_ORDER.map((kid) => {
            const kd = KINGDOMS[kid];
            const cnt = fortCounts[kid] ?? 0;
            return (
              <button
                key={kid}
                type="button"
                onClick={() => onTeleport(kd.lon, kd.lat, `${kd.emblem} ${kd.name}`)}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-left transition hover:bg-white/15"
              >
                <div>
                  <div className="text-[11px] font-bold" style={{ color: kd.color }}>
                    {kd.emblem} {kd.name}
                  </div>
                  <div className="text-[9px] text-zinc-400">
                    {kd.warriors.length} unit types · {kd.capitalName}
                  </div>
                </div>
                <div className="rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-zinc-200">
                  {cnt} ◆
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AllWarriorsDrawer({
  onPlayAs,
  onSpawnAlly,
  onSpawnEnemy,
  onClose,
}: {
  onPlayAs: (u: UnitType) => void;
  onSpawnAlly: (u: UnitType) => void;
  onSpawnEnemy: (u: UnitType) => void;
  onClose: () => void;
}) {
  const [cat, setCat] = useState<UnitCategory>('all');
  const [q, setQ] = useState('');
  const filtered = UNIT_TYPES.filter((u) => {
    const sp = UNIT_SPECS[u];
    if (cat !== 'all' && sp.category !== cat) return false;
    if (q && !sp.name.toLowerCase().includes(q.toLowerCase()) && !sp.era.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-2xl border border-amber-400/35 bg-zinc-950/95 p-5 shadow-2xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display text-2xl font-bold tracking-wider text-amber-300">
              ALL {UNIT_TYPES.length} WARS WARRIORS (EXACT GITHUB COPY)
            </div>
            <div className="text-xs text-zinc-400">
              Play as any warrior, summon allies, or drop enemies right in front of you.
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest hover:bg-white/20"
          >
            Close (U)
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          {UNIT_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                cat === c.id ? 'border-amber-400 bg-amber-600/40 text-white' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15'
              }`}
            >
              {c.label}
            </button>
          ))}
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search warrior or era..."
            className="ml-auto w-56 rounded-lg border border-white/15 bg-black/60 px-3 py-1 text-xs text-white placeholder-zinc-500 outline-none focus:border-amber-400"
          />
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
          {filtered.map((u) => {
            const sp = UNIT_SPECS[u];
            return (
              <div key={u} className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="text-xs font-bold text-zinc-100">{sp.name}</div>
                <div className="text-[9.5px] text-zinc-400">{sp.role} · {sp.hp} HP</div>
                <div className="mt-2 flex gap-1">
                  <button
                    onClick={() => { onPlayAs(u); onClose(); }}
                    className="flex-1 rounded bg-teal-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-teal-600"
                  >
                    PLAY
                  </button>
                  <button
                    onClick={() => onSpawnAlly(u)}
                    className="rounded bg-blue-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-blue-600"
                  >
                    +ALLY
                  </button>
                  <button
                    onClick={() => onSpawnEnemy(u)}
                    className="rounded bg-red-700/80 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-red-600"
                  >
                    +FOE
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function NewEarthView({
  settings,
  onSwitchPlanet,
  onExitToMenu,
  onEndStats,
}: {
  settings: Settings;
  onSwitchPlanet: () => void;
  onExitToMenu: () => void;
  onEndStats: (s: Stats) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WarsEarthEngine | null>(null);
  const [hud, setHud] = useState<WarsEarthHudSnap | null>(null);
  const [rosterOpen, setRosterOpen] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const eng = new WarsEarthEngine(
      el,
      settings,
      (snap) => setHud(snap),
      (st) => {
        if (st.status === 'dead' || st.status === 'won') onEndStats(st);
      },
    );
    engineRef.current = eng;
    return () => {
      eng.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'KeyU') {
        e.preventDefault();
        setRosterOpen((prev) => {
          const next = !prev;
          if (next) {
            try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
          }
          return next;
        });
      } else if (e.code === 'Escape') {
        if (rosterOpen) setRosterOpen(false);
        else if (engineRef.current?.mapOpen) engineRef.current.toggleMap();
        else onExitToMenu();
      } else if (e.code === 'KeyP') {
        onSwitchPlanet();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rosterOpen, onExitToMenu, onSwitchPlanet]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white select-none">
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />

      {/* Floating 3D Damage / Headshot / Kill Popups */}
      {hud && !hud.mapOpen && hud.popups.length > 0 && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {hud.popups.map((p) => (
            <div
              key={p.id}
              className={`absolute -translate-x-1/2 -translate-y-1/2 font-black tracking-wider drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                p.kind === 'kill'
                  ? 'text-base text-red-400'
                  : p.kind === 'headshot'
                    ? 'text-sm text-amber-300'
                    : 'text-xs text-white'
              }`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, opacity: p.alpha }}
            >
              {p.text}
            </div>
          ))}
        </div>
      )}

      {/* Pixel-Perfect SVG Valorant × WuWa Crosshair + Hitmarker + Target HP Readout */}
      {hud && !hud.mapOpen && (() => {
        const cx = 32;
        const cy = 32;
        const gap = Math.max(4, Math.min(18, Math.round(hud.crosshairGap)));
        const len = hud.adsActive ? 6 : 8;
        const col =
          hud.crosshairState === 'head'
            ? '#ffdf38'
            : hud.crosshairState === 'enemy'
              ? '#ff4655'
              : '#00f5ff';
        const dotCol =
          hud.crosshairState === 'head'
            ? '#ff2e43'
            : '#ffffff';
        const hm = hud.hitmarker;
        const hmCol = hm?.kind === 'kill' ? '#ff2e43' : hm?.kind === 'headshot' ? '#ffdf38' : '#ffffff';
        const hmInner = 5;
        const hmOuter = hm?.kind === 'kill' ? 14 : hm?.kind === 'headshot' ? 12 : 10;
        const hmW = hm?.kind === 'kill' ? 2.5 : 2;
        return (
          <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
            <div className="relative h-16 w-16">
              <svg
                width="64"
                height="64"
                viewBox="0 0 64 64"
                className="block h-16 w-16 overflow-visible"
                shapeRendering="geometricPrecision"
              >
                {/* WuWa gold diamond flare only when aiming directly at an enemy head */}
                {hud.crosshairState === 'head' && (
                  <polygon
                    points={`${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}`}
                    fill="none"
                    stroke="#ffdf38"
                    strokeWidth="1.5"
                    strokeOpacity="0.9"
                  />
                )}

                {/* Crisp dark outer outline for readability on grass, sky, stone & fire */}
                <g stroke="rgba(0,0,0,0.88)" strokeWidth="4" strokeLinecap="square">
                  <line x1={cx} y1={cy - gap - len} x2={cx} y2={cy - gap} />
                  <line x1={cx} y1={cy + gap} x2={cx} y2={cy + gap + len} />
                  <line x1={cx - gap - len} y1={cy} x2={cx - gap} y2={cy} />
                  <line x1={cx + gap} y1={cy} x2={cx + gap + len} y2={cy} />
                </g>

                {/* Crisp colored Valorant crosshair arms */}
                <g stroke={col} strokeWidth="2" strokeLinecap="square">
                  <line x1={cx} y1={cy - gap - len} x2={cx} y2={cy - gap} />
                  <line x1={cx} y1={cy + gap} x2={cx} y2={cy + gap + len} />
                  <line x1={cx - gap - len} y1={cy} x2={cx - gap} y2={cy} />
                  <line x1={cx + gap} y1={cy} x2={cx + gap + len} y2={cy} />
                </g>

                {/* Exact center dot */}
                <circle cx={cx} cy={cy} r="2.2" fill="rgba(0,0,0,0.85)" />
                <circle cx={cx} cy={cy} r="1.25" fill={dotCol} />

                {/* Symmetric diagonal hitmarker X on body hit / headshot / kill */}
                {hm && (
                  <g key={hm.id} strokeLinecap="round">
                    <g stroke="rgba(0,0,0,0.78)" strokeWidth={hmW + 1.8}>
                      <line x1={cx - hmOuter} y1={cy - hmOuter} x2={cx - hmInner} y2={cy - hmInner} />
                      <line x1={cx + hmInner} y1={cy - hmInner} x2={cx + hmOuter} y2={cy - hmOuter} />
                      <line x1={cx - hmOuter} y1={cy + hmOuter} x2={cx - hmInner} y2={cy + hmInner} />
                      <line x1={cx + hmInner} y1={cy + hmInner} x2={cx + hmOuter} y2={cy + hmOuter} />
                    </g>
                    <g stroke={hmCol} strokeWidth={hmW}>
                      <line x1={cx - hmOuter} y1={cy - hmOuter} x2={cx - hmInner} y2={cy - hmInner} />
                      <line x1={cx + hmInner} y1={cy - hmInner} x2={cx + hmOuter} y2={cy - hmOuter} />
                      <line x1={cx - hmOuter} y1={cy + hmOuter} x2={cx - hmInner} y2={cy + hmInner} />
                      <line x1={cx + hmInner} y1={cy + hmInner} x2={cx + hmOuter} y2={cy + hmOuter} />
                    </g>
                  </g>
                )}
              </svg>

              {/* Compact WuWa-style Enemy Target Chip cleanly below crosshair */}
              {hud.aimTarget && (
                <div className="absolute left-1/2 top-[60px] flex -translate-x-1/2 flex-col items-center whitespace-nowrap rounded-md border border-white/15 bg-black/75 px-2.5 py-0.5 backdrop-blur-sm">
                  <div className="flex items-center gap-1.5 text-[9.5px] font-bold tracking-wider">
                    <span className={hud.aimTarget.isHead ? 'text-amber-300' : 'text-red-300'}>
                      {hud.aimTarget.name}
                    </span>
                    {hud.aimTarget.isHead && (
                      <span className="rounded bg-red-600 px-1 text-[8px] font-black text-white">HEAD</span>
                    )}
                    <span className="text-zinc-400">{hud.aimTarget.dist}m</span>
                  </div>
                  <div className="mt-0.5 h-1 w-24 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all ${hud.aimTarget.isHead ? 'bg-amber-400' : 'bg-red-500'}`}
                      style={{ width: `${(hud.aimTarget.hp / Math.max(1, hud.aimTarget.maxHp)) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Top HUD Bar */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-4">
          <div className="rounded-xl border border-white/15 bg-black/70 px-4 py-2.5 backdrop-blur">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]">
              <span style={{ color: hud.kingdomColor }}>{hud.kingdomName}</span>
              <span className="text-zinc-500">·</span>
              <span className="text-sky-200">{hud.continent}</span>
            </div>
            <div className="mt-1 flex items-center gap-4 text-xs font-semibold">
              <span className="text-red-400">BLOOD {hud.litres.toFixed(1)} L</span>
              <span className="text-amber-300">KILLS {hud.kills}</span>
              <span className="text-emerald-300">${hud.money}</span>
              <span className="text-teal-300">FORTS {hud.fortsOwned}/{hud.fortsTotal}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {hud.totalWarsUnits} WARS WARRIORS · ALLIES {hud.alliesAlive} vs FOES {hud.enemiesAlive} · {hud.dayLabel} {Math.floor(hud.dayHour)}:00
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
                setRosterOpen(true);
              }}
              className="rounded-lg border border-purple-400/50 bg-purple-950/85 px-3 py-1.5 text-[11px] font-bold tracking-wider text-purple-200 hover:bg-purple-800/85"
            >
              ⚔ ALL {UNIT_TYPES.length} (U)
            </button>
            <button
              onClick={() => engineRef.current?.rollRandomWarrior()}
              className="rounded-lg border border-amber-400/40 bg-amber-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-amber-200 hover:bg-amber-800/80"
            >
              🎲 RANDOM WARRIOR (H)
            </button>
            <button
              onClick={() => engineRef.current?.rollRandomWarrior('dragon')}
              className="rounded-lg border border-orange-400/50 bg-orange-950/85 px-3 py-1.5 text-[11px] font-bold tracking-wider text-orange-200 hover:bg-orange-800/85"
            >
              🐉 DRAGON
            </button>
            <button
              onClick={() => engineRef.current?.toggleMap()}
              className="rounded-lg border border-sky-400/40 bg-sky-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-sky-200 hover:bg-sky-800/80"
            >
              🗺 KINGDOM MAP (M)
            </button>
            <button
              onClick={() => engineRef.current?.toggleDayNight()}
              className="rounded-lg border border-lime-400/40 bg-lime-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-lime-200 hover:bg-lime-800/80"
            >
              {hud.dayLabel} (N)
            </button>
            <button
              onClick={onSwitchPlanet}
              className="rounded-lg border border-red-400/40 bg-red-950/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-red-200 hover:bg-red-800/80"
            >
              BATTLEWORLD (P)
            </button>
          </div>
        </div>
      )}

      {/* Fort-vs-Fort War Phase Bar (Muster / Tug-of-War Battle / Victory) */}
      {hud && !hud.mapOpen && (
        <div className="pointer-events-none absolute inset-x-0 top-20 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-black/78 px-4 py-2 backdrop-blur-md shadow-xl">
            <div className="flex w-[440px] max-w-[88vw] items-center justify-between gap-3 text-[11px] font-bold tracking-wider">
              <span className="truncate text-teal-300">
                ♛ {hud.ourFortLabel}{' '}
                <span className="text-white">{hud.alliesAlive}</span>
                {hud.ourReinforcements > 0 && <span className="text-teal-400/75"> (+{hud.ourReinforcements})</span>}
              </span>
              <span className="shrink-0 text-[10px] text-zinc-400">
                {hud.enemyArmyDist}m
              </span>
              <span className="truncate text-right" style={{ color: hud.enemyKingdomColor }}>
                {hud.enemyReinforcements > 0 && <span className="opacity-75">(+{hud.enemyReinforcements}) </span>}
                <span className="text-white">{hud.enemiesAlive}</span> {hud.enemyFortLabel}
              </span>
            </div>

            {/* Live Army Strength Tug-of-War Bar */}
            <div className="flex h-2 w-[440px] max-w-[88vw] overflow-hidden rounded-full border border-white/20 bg-zinc-900">
              <div
                className="h-full bg-teal-400 transition-all duration-300"
                style={{ width: `${(hud.alliesAlive / Math.max(1, hud.alliesAlive + hud.enemiesAlive)) * 100}%` }}
              />
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${(hud.enemiesAlive / Math.max(1, hud.alliesAlive + hud.enemiesAlive)) * 100}%`,
                  backgroundColor: hud.enemyKingdomColor,
                }}
              />
            </div>

            {/* Real High King Fort Status Row */}
            <div className="flex w-[440px] max-w-[88vw] items-center justify-between gap-2 text-[10px] font-bold tracking-wider">
              <div className={`flex items-center gap-1.5 ${hud.highKingUnderAttack ? 'animate-pulse text-red-400' : 'text-amber-300'}`}>
                <span>♛ HIGH KING</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all ${hud.highKingUnderAttack ? 'bg-red-500' : 'bg-amber-400'}`}
                    style={{ width: `${(hud.highKingHp / Math.max(1, hud.highKingMaxHp)) * 100}%` }}
                  />
                </div>
                <span className="tabular-nums text-white/90">{hud.highKingHp}/{hud.highKingMaxHp}</span>
              </div>
              <span className="text-[9.5px] uppercase tracking-widest text-zinc-400">
                {hud.isControllingHighKing
                  ? 'LAST STAND'
                  : hud.highKingUnderAttack
                    ? '⚠ FORT BREACHED!'
                    : hud.possessions > 0
                      ? `SAFE IN FORT · SUCCESSION ×${hud.possessions}`
                      : 'SAFE IN FORT'}
              </span>
            </div>

            {/* Phase Action Row */}
            {hud.warPhase === 'muster' && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-200/90">
                  AT FORT · ARMIES IN FORMATION
                </span>
                <button
                  onClick={() => engineRef.current?.startBattle()}
                  className="rounded-lg border border-amber-300/70 bg-amber-600/85 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-black shadow-[0_0_16px_rgba(251,191,36,0.45)] transition hover:bg-amber-400"
                >
                  SOUND WAR HORN (ENTER)
                </button>
              </div>
            )}

            {hud.warPhase === 'battle' && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {(['hold', 'follow', 'charge'] as const).map((ord, idx) => (
                  <button
                    key={ord}
                    onClick={() => engineRef.current?.setArmyOrder(ord)}
                    className={`rounded border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
                      hud.armyOrder === ord
                        ? 'border-amber-300 bg-amber-500/35 text-amber-200'
                        : 'border-white/15 bg-white/5 text-zinc-300 hover:bg-white/15'
                    }`}
                  >
                    F{idx + 1} {ord}
                  </button>
                ))}
              </div>
            )}

            {hud.warPhase === 'victory' && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-300">
                  VICTORY · FRONT SECURED
                </span>
                <button
                  onClick={() => engineRef.current?.nextWave()}
                  className="rounded-lg border border-amber-300/60 bg-amber-600/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-black hover:bg-amber-400"
                >
                  NEXT WAVE (ENTER)
                </button>
                <button
                  onClick={() => engineRef.current?.toggleMap()}
                  className="rounded-lg border border-sky-300/60 bg-sky-700/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-sky-600"
                >
                  MAP (M)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fort Capture Progress Bar */}
      {hud?.activeFortName && hud.activeFortKingdom && (
        <div className="pointer-events-none absolute inset-x-0 top-52 flex justify-center">
          <div className="w-80 rounded-xl border border-white/20 bg-black/78 px-4 py-2 text-center backdrop-blur">
            <div className="text-[11px] font-bold tracking-widest" style={{ color: KINGDOMS[hud.activeFortKingdom].color }}>
              {hud.activeFortKingdom === 'valerion' ? `♛ ${hud.activeFortName} (SECURED)` : `⚔ CAPTURING ${hud.activeFortName}`}
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-zinc-800">
              <div
                className="h-full transition-all"
                style={{
                  width: `${hud.activeFortProgress * 100}%`,
                  backgroundColor: hud.activeFortKingdom === 'valerion' ? '#2dd4bf' : '#facc15',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Center Banner */}
      {hud?.banner && !hud.activeFortName && (
        <div className="pointer-events-none absolute inset-x-0 top-52 flex justify-center">
          <div className="rounded-xl border border-white/15 bg-black/75 px-6 py-2.5 text-center backdrop-blur">
            <div className="font-display text-2xl font-bold tracking-[0.14em]" style={{ color: hud.banner.col }}>
              {hud.banner.title}
            </div>
            <div className="text-[11px] tracking-[0.18em] text-zinc-300">{hud.banner.sub}</div>
          </div>
        </div>
      )}

      {/* Live Feed */}
      {hud?.feed && (
        <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-black/70 px-4 py-1 text-xs font-bold tracking-wider text-amber-200">
          {hud.feed}
        </div>
      )}

      {/* Bottom HUD: Knight Portrait + HP / Stamina / Weapon / Bombs */}
      {hud && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-4">
          <div className="rounded-xl border border-white/15 bg-black/70 p-3 backdrop-blur">
            <div className="w-64">
              <div className="mb-1 flex justify-between text-xs font-bold">
                <span className={hud.isControllingHighKing ? 'text-amber-300' : 'text-teal-300'}>{hud.playerUnitName}</span>
                <span>{hud.hp} / {hud.maxHp}</span>
              </div>
              <div className="mb-1 text-[9.5px] uppercase tracking-wider text-zinc-400">
                {hud.playerUnitRole} · {hud.totalWarsUnits} WARS UNITS
              </div>
              <div className="h-3 w-full overflow-hidden rounded bg-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-red-800 to-red-500 transition-all"
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-zinc-800">
                <div className="h-full bg-emerald-400 transition-all" style={{ width: `${hud.stamina}%` }} />
              </div>
              <div className="mt-1 text-[9.5px] text-zinc-400">
                WASD · ENTER War Horn · F1–F3 Orders · LMB Attack · TAB Lock · RMB Shield · E Dash {hud.dashCD > 0 ? `(${hud.dashCD.toFixed(1)}s)` : '✓'}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-black/70 p-3 text-right backdrop-blur">
            <div className="text-xs font-bold tracking-wider text-amber-300">
              {hud.weaponName}
              {hud.weapon > 0 && <span className="ml-2 text-white">{hud.mag} / {hud.reserve}</span>}
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-1.5">
              {BOMB_SPECS.map((b) => (
                <div
                  key={b.kind}
                  className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                    hud.bombs[b.kind] > 0 ? 'border-orange-400/50 bg-orange-950/60 text-orange-200' : 'border-white/10 bg-zinc-900/60 text-zinc-500'
                  }`}
                >
                  {b.key || 'V'}:{b.short} ×{hud.bombs[b.kind]}
                </div>
              ))}
            </div>
            <div className="mt-1 text-[10px] text-zinc-400">
              1–0 / Q Weapons · R Reload · Z/X/C/T/V Bombs · Scroll Zoom
            </div>
          </div>
        </div>
      )}

      {/* Interactive 10-Kingdom / 31-Fort Real-World Earth Map */}
      {hud?.mapOpen && (
        <KingdomWorldMap
          forts={hud.forts}
          playerLon={hud.playerLon}
          playerLat={hud.playerLat}
          onTeleport={(lon, lat, label) => engineRef.current?.teleportLonLat(lon, lat, label)}
          onClose={() => engineRef.current?.toggleMap()}
        />
      )}

      {/* Full 113-Warrior Picker Drawer */}
      {rosterOpen && (
        <AllWarriorsDrawer
          onPlayAs={(u) => engineRef.current?.rollRandomWarrior(u)}
          onSpawnAlly={(u) => engineRef.current?.spawnUnitNearPlayer(u, 'blue')}
          onSpawnEnemy={(u) => engineRef.current?.spawnUnitNearPlayer(u, 'red')}
          onClose={() => setRosterOpen(false)}
        />
      )}
    </div>
  );
}
