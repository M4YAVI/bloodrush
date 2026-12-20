import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from './game/engine';
import type { Settings, Stats, Status } from './game/types';

const DEFAULTS: Settings = { blood: 1, liquid: true, shake: 1, volume: 0.7, darkness: 0.6 };

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('crimson-dusk-settings');
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULTS;
}

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function Slider(props: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm text-zinc-300">
      <span className="w-28 shrink-0 uppercase tracking-widest text-xs text-zinc-400">{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(parseFloat(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none rounded bg-zinc-700 accent-red-600"
      />
      <span className="w-12 text-right tabular-nums text-zinc-200">{props.fmt ? props.fmt(props.value) : props.value}</span>
    </label>
  );
}

function SettingsPanel({ s, set }: { s: Settings; set: (s: Settings) => void }) {
  const levels: [string, number][] = [
    ['Subtle', 0.55],
    ['Realistic', 1],
    ['Extreme', 2],
  ];
  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-black/40 p-5 backdrop-blur">
      <div>
        <div className="mb-2 text-xs uppercase tracking-widest text-zinc-400">Blood amount</div>
        <div className="grid grid-cols-3 gap-2">
          {levels.map(([name, v]) => (
            <button
              key={name}
              onClick={() => set({ ...s, blood: v })}
              className={`rounded-md border px-3 py-2 text-sm font-medium transition ${
                s.blood === v ? 'border-red-500 bg-red-700/40 text-white shadow-[0_0_18px_rgba(220,20,30,0.45)]' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <label className="flex cursor-pointer items-center justify-between text-sm text-zinc-300">
        <span className="uppercase tracking-widest text-xs text-zinc-400">Liquid blood shader</span>
        <button
          onClick={() => set({ ...s, liquid: !s.liquid })}
          className={`relative h-6 w-11 rounded-full transition ${s.liquid ? 'bg-red-600' : 'bg-zinc-700'}`}
          aria-pressed={s.liquid}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${s.liquid ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </label>
      <Slider label="Impact shake" value={s.shake} min={0} max={1.6} step={0.1} onChange={(v) => set({ ...s, shake: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Darkness" value={s.darkness} min={0} max={1} step={0.05} onChange={(v) => set({ ...s, darkness: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Volume" value={s.volume} min={0} max={1} step={0.05} onChange={(v) => set({ ...s, volume: v })} fmt={(v) => `${Math.round(v * 100)}%`} />
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-white shadow-[0_2px_0_rgba(255,255,255,0.15)]">{children}</kbd>;
}

function Drips({ n = 9 }: { n?: number }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-0">
      {Array.from({ length: n }).map((_, i) => (
        <span
          key={i}
          className="drip absolute top-0 block w-3 rounded-b-full bg-gradient-to-b from-red-900 to-red-600"
          style={{
            left: `${(i * 100) / n + ((i * 37) % 7)}%`,
            animationDelay: `${(i * 0.73) % 3.2}s`,
            animationDuration: `${3.6 + ((i * 13) % 5) * 0.6}s`,
            width: `${8 + ((i * 7) % 9)}px`,
          }}
        />
      ))}
    </div>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gooRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [status, setStatus] = useState<Status>('menu');
  const [stats, setStats] = useState<Stats | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [loading, setLoading] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const g = new Game(canvasRef.current!, gooRef.current!, hudRef.current!, (s) => {
      setStatus(s.status);
      setStats(s);
    });
    gameRef.current = g;
    if (new URLSearchParams(window.location.search).has('debug')) (window as unknown as { __game: Game }).__game = g;
    return () => {
      g.destroy();
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('crimson-dusk-settings', JSON.stringify(settings));
    } catch {
      /* ignore */
    }
    gameRef.current?.applySettings(settings);
  }, [settings]);

  const begin = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    g.sfx.init();
    setLoading(true);
    setTimeout(() => {
      g.start(settingsRef.current);
      setLoading(false);
    }, 80);
  }, []);

  const resume = useCallback(() => gameRef.current?.resume(), []);

  const playing = status === 'playing';

  return (
    <div className={`relative h-screen w-screen select-none overflow-hidden bg-black text-white ${playing ? 'cursor-none' : ''}`} onContextMenu={(e) => e.preventDefault()}>
      <svg width="0" height="0" className="pointer-events-none absolute" aria-hidden="true">
        <defs>
          <filter id="goo" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -9" result="goo" />
            <feGaussianBlur in="goo" stdDeviation="1.1" result="soft" />
            <feSpecularLighting in="soft" surfaceScale="4" specularConstant="1.2" specularExponent="26" lightingColor="#ffd8d0" result="spec">
              <feDistantLight azimuth="235" elevation="48" />
            </feSpecularLighting>
            <feComposite in="spec" in2="goo" operator="in" result="specIn" />
            <feComposite in="goo" in2="specIn" operator="arithmetic" k1="0" k2="1" k3="0.8" k4="0" />
          </filter>
        </defs>
      </svg>

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={gooRef} className="pointer-events-none absolute inset-0 h-full w-full" style={{ filter: settings.liquid ? 'url(#goo)' : 'none' }} />
      <canvas ref={hudRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* ---------- MENU ---------- */}
      {status === 'menu' && !loading && (
        <div className="absolute inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#3a0709_0%,#120305_45%,#050102_100%)]">
          <Drips n={14} />
          <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-8 px-6 py-14 lg:flex-row lg:items-center">
            <div className="flex-1">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-950/50 px-3 py-1 text-[11px] uppercase tracking-[0.25em] text-red-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" /> Mature · graphic violence
              </div>
              <h1 className="font-display text-6xl font-bold leading-[0.95] tracking-tight sm:text-8xl">
                <span className="block text-zinc-100">CRIMSON</span>
                <span className="block bg-gradient-to-b from-red-500 to-red-900 bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(220,20,30,0.45)]">DUSK</span>
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-zinc-300">
                Fight your way across a dead town. Every wound bleeds for real: spraying, pooling, running along the ground and drying dark. Roll through the strikes, cut them down, and reach the extraction point.
              </p>
              <div className="mt-6 grid max-w-md grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-zinc-300">
                <div className="flex items-center gap-2"><Key>W A S D</Key> Walk the map</div>
                <div className="flex items-center gap-2"><Key>SHIFT</Key> Sprint</div>
                <div className="flex items-center gap-2"><Key>LMB</Key> Slash / shoot</div>
                <div className="flex items-center gap-2"><Key>RMB</Key> <b className="text-red-300">Dodge roll</b></div>
                <div className="flex items-center gap-2"><Key>E</Key> <b className="text-cyan-300">Shadow Dash</b></div>
                <div className="flex items-center gap-2"><Key>1</Key>–<Key>5</Key> / <Key>Q</Key> Katana &amp; 4 Guns</div>
                <div className="flex items-center gap-2"><Key>R</Key> Reload</div>
                <div className="flex items-center gap-2"><Key>F</Key> Flashlight</div>
                <div className="flex items-center gap-2"><Key>ALT</Key> <b className="text-amber-300">FPS / Top-Down</b></div>
                <div className="flex items-center gap-2"><Key>ESC</Key> Pause</div>
              </div>
              <p className="mt-4 max-w-md text-xs leading-relaxed text-zinc-500">
                Tip: the dodge roll grants brief invulnerability. Roll the instant an infected strikes for a <span className="text-cyan-300">Perfect Dodge</span> — time slows and your next hit lands 60% harder.
              </p>
              <button
                onClick={begin}
                className="group mt-8 inline-flex items-center gap-3 rounded-lg bg-gradient-to-b from-red-600 to-red-800 px-8 py-4 text-lg font-semibold uppercase tracking-[0.2em] text-white shadow-[0_0_40px_rgba(200,20,30,0.45)] transition hover:from-red-500 hover:to-red-700 hover:shadow-[0_0_60px_rgba(240,30,40,0.6)] active:scale-[0.98]"
              >
                Enter the dead zone
                <span className="transition group-hover:translate-x-1">→</span>
              </button>
            </div>
            <div className="w-full lg:w-[360px]">
              <div className="mb-3 text-xs uppercase tracking-[0.25em] text-zinc-500">Settings</div>
              <SettingsPanel s={settings} set={setSettings} />
            </div>
          </div>
        </div>
      )}

      {/* ---------- LOADING ---------- */}
      {loading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black">
          <div className="font-display text-3xl tracking-[0.4em] text-red-600">GENERATING WORLD</div>
          <div className="mt-5 h-1 w-64 overflow-hidden rounded bg-zinc-800">
            <div className="h-full w-1/3 animate-[load_1s_ease-in-out_infinite] rounded bg-red-600" />
          </div>
        </div>
      )}

      {/* ---------- PAUSE ---------- */}
      {status === 'paused' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-5 px-6">
            <h2 className="font-display text-center text-5xl tracking-[0.3em] text-zinc-100">PAUSED</h2>
            <SettingsPanel s={settings} set={setSettings} />
            <div className="grid grid-cols-2 gap-3">
              <button onClick={resume} className="rounded-lg bg-red-700 px-4 py-3 font-semibold uppercase tracking-widest transition hover:bg-red-600">Resume</button>
              <button onClick={begin} className="rounded-lg border border-white/15 bg-white/5 px-4 py-3 font-semibold uppercase tracking-widest transition hover:bg-white/10">Restart</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- DEAD / WON ---------- */}
      {(status === 'dead' || status === 'won') && stats && (
        <div
          className={`absolute inset-0 z-10 flex items-center justify-center backdrop-blur-[2px] ${
            status === 'dead' ? 'bg-[radial-gradient(ellipse_at_center,rgba(40,0,0,0.35),rgba(10,0,0,0.88))]' : 'bg-[radial-gradient(ellipse_at_center,rgba(0,30,10,0.35),rgba(0,10,4,0.88))]'
          }`}
        >
          {status === 'dead' && <Drips n={12} />}
          <div className="w-full max-w-2xl px-6 text-center">
            <h2 className={`font-display text-5xl font-bold tracking-[0.12em] sm:text-7xl ${status === 'dead' ? 'text-red-600 drop-shadow-[0_0_30px_rgba(220,20,30,0.6)]' : 'text-emerald-400 drop-shadow-[0_0_30px_rgba(60,230,130,0.5)]'}`}>
              {status === 'dead' ? 'YOU BLED OUT' : 'EXTRACTED'}
            </h2>
            <p className="mt-2 text-zinc-400">{status === 'dead' ? 'The town claims another one.' : 'The helicopter lifts off. You made it out alive.'}</p>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Kills', `${stats.kills}`],
                ['Time', fmt(stats.time)],
                ['Blood spilled', `${stats.litres.toFixed(1)} L`],
                ['Perfect dodges', `${stats.perfect}`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-white/10 bg-black/50 px-3 py-4">
                  <div className="font-display text-3xl text-white">{v}</div>
                  <div className="mt-1 text-[10px] uppercase tracking-widest text-zinc-500">{k}</div>
                </div>
              ))}
            </div>
            <button onClick={begin} className="mt-8 rounded-lg bg-gradient-to-b from-red-600 to-red-800 px-8 py-3 text-lg font-semibold uppercase tracking-[0.2em] shadow-[0_0_30px_rgba(200,20,30,0.4)] transition hover:from-red-500 hover:to-red-700">
              {status === 'dead' ? 'Try again' : 'Play again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
