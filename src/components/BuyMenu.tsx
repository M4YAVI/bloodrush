import { BOMB_SPECS, WEAPONS, type BombKind, type BuySnapshot, type WeaponId } from '../game/types';

export interface BuyMenuProps {
  snap: BuySnapshot;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyBomb: (kind: BombKind) => void;
  onBuyGear: (kind: 'ammo' | 'med' | 'allies') => void;
  onClose: () => void;
}

export function BuyMenu({ snap, onBuyWeapon, onBuyBomb, onBuyGear, onClose }: BuyMenuProps) {
  const buyableGuns = WEAPONS.filter((w) => w.price > 0);
  const ownedGuns = WEAPONS.filter((w) => w.price === 0);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/68 p-4 backdrop-blur-[3px]">
      <div className="w-full max-w-4xl border border-teal-400/35 bg-[#0c141c]/95 shadow-[0_0_80px_rgba(0,0,0,0.8)]">
        {/* Valorant-style top bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#121e28] px-6 py-4">
          <div className="flex items-center gap-4">
            <div className="border-l-4 border-teal-400 pl-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.28em] text-teal-300/80">Tactical Armory</div>
              <h2 className="font-display text-3xl font-bold tracking-[0.14em] text-white">BUY MENU</h2>
            </div>
            <div className="ml-4 rounded border border-emerald-400/40 bg-emerald-950/60 px-4 py-1.5">
              <div className="text-[9px] font-bold uppercase tracking-[0.24em] text-emerald-300/80">Credits</div>
              <div className="font-display text-2xl font-bold tabular-nums text-emerald-300">${snap.money.toLocaleString()}</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-zinc-200 transition hover:border-teal-400/60 hover:bg-teal-500/20 hover:text-white"
          >
            Close (B)
          </button>
        </div>

        {/* 3-Column Valorant Armory Grid */}
        <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-3">
          {/* Column 1: Weapons */}
          <div>
            <div className="mb-3 border-b border-white/10 pb-1.5 text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-400">
              Primary Weapons
            </div>
            <div className="space-y-2.5">
              {buyableGuns.map((w) => {
                const owned = snap.owned[w.id];
                const equipped = snap.activeWeapon === w.id;
                const canAfford = snap.money >= w.price;
                return (
                  <button
                    key={w.id}
                    onClick={() => onBuyWeapon(w.id)}
                    className={`cursor-pointer flex w-full flex-col gap-1 border px-3.5 py-2.5 text-left transition ${
                      equipped
                        ? 'border-teal-300 bg-teal-500/20 text-white'
                        : owned
                          ? 'border-emerald-400/40 bg-emerald-950/35 text-zinc-100 hover:bg-emerald-900/40'
                          : canAfford
                            ? 'border-white/15 bg-white/[0.04] text-zinc-100 hover:border-teal-400/60 hover:bg-teal-500/10'
                            : 'border-white/5 bg-black/30 text-zinc-500'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-xs font-bold tracking-wider">
                        <span className="mr-1.5 text-zinc-400">{w.id === 9 ? '0' : w.id + 1}</span>
                        {w.name}
                      </span>
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          owned ? 'text-emerald-300' : canAfford ? 'text-amber-300' : 'text-rose-400/70'
                        }`}
                      >
                        {equipped ? 'EQUIPPED' : owned ? 'OWNED' : `$${w.price.toLocaleString()}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span>DMG {w.dmg} · MAG {w.mag} · PIERCE {w.pierce}</span>
                      <span>{w.auto ? 'AUTO' : 'SEMI'}</span>
                    </div>
                  </button>
                );
              })}

              <div className="pt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Starter Arsenal</div>
              <div className="grid grid-cols-2 gap-1.5">
                {ownedGuns.slice(1).map((w) => (
                  <button
                    key={w.id}
                    onClick={() => onBuyWeapon(w.id)}
                    className={`cursor-pointer border px-2 py-1.5 text-left text-[10px] font-semibold tracking-wider transition ${
                      snap.activeWeapon === w.id
                        ? 'border-teal-400 bg-teal-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {w.id + 1} {w.short}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Column 2: CS2 Bombs & Utility */}
          <div>
            <div className="mb-3 border-b border-white/10 pb-1.5 text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-400">
              CS2 Bombs &amp; Utility · V Swap
            </div>
            <div className="space-y-2">
              {BOMB_SPECS.map((b) => {
                const count = snap.bombs[b.kind] ?? 0;
                const full = count >= b.maxCarry;
                const equipped = snap.bombEquipped && snap.selectedBomb === b.kind;
                const canAfford = snap.money >= b.price;
                return (
                  <button
                    key={b.kind}
                    onClick={() => onBuyBomb(b.kind)}
                    className={`cursor-pointer flex w-full items-center justify-between border px-3.5 py-2.5 text-left transition ${
                      equipped
                        ? 'border-teal-300 bg-teal-500/20 text-white'
                        : full
                          ? 'border-emerald-400/35 bg-emerald-950/25 text-zinc-300 hover:bg-emerald-900/35'
                          : canAfford
                            ? 'border-white/15 bg-white/[0.04] text-zinc-100 hover:border-amber-300/60 hover:bg-amber-500/10'
                            : 'border-white/5 bg-black/30 text-zinc-500'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        {b.key && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-bold text-black"
                            style={{ backgroundColor: b.color }}
                          >
                            {b.key}
                          </span>
                        )}
                        <span className="text-xs font-bold tracking-wider">{b.name}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-zinc-400">{b.desc}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold tabular-nums text-white">
                        {count}/{b.maxCarry}
                      </div>
                      <div className={`text-[10px] font-bold ${equipped ? 'text-teal-300' : full ? 'text-emerald-300' : canAfford ? 'text-amber-300' : 'text-rose-400/70'}`}>
                        {equipped ? 'EQUIPPED' : full ? 'MAX' : `$${b.price}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Column 3: Gear & Support */}
          <div>
            <div className="mb-3 border-b border-white/10 pb-1.5 text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-400">
              Gear &amp; Squad Support
            </div>
            <div className="space-y-2.5">
              <button
                onClick={() => onBuyGear('ammo')}
                className={`cursor-pointer flex w-full items-center justify-between border px-3.5 py-3 text-left transition ${
                  snap.money >= 300
                    ? 'border-white/15 bg-white/[0.04] text-zinc-100 hover:border-amber-300/60 hover:bg-amber-500/10'
                    : 'border-white/5 bg-black/30 text-zinc-500'
                }`}
              >
                <div>
                  <div className="text-xs font-bold tracking-wider">FULL AMMO REFILL</div>
                  <div className="text-[10px] text-zinc-400">Refills reserve for every owned gun</div>
                </div>
                <span className={`text-xs font-bold tabular-nums ${snap.money >= 300 ? 'text-amber-300' : 'text-rose-400/70'}`}>
                  $300
                </span>
              </button>

              <button
                onClick={() => onBuyGear('med')}
                className={`cursor-pointer flex w-full items-center justify-between border px-3.5 py-3 text-left transition ${
                  snap.money >= 350
                    ? 'border-white/15 bg-white/[0.04] text-zinc-100 hover:border-emerald-300/60 hover:bg-emerald-500/10'
                    : 'border-white/5 bg-black/30 text-zinc-500'
                }`}
              >
                <div>
                  <div className="text-xs font-bold tracking-wider">MEDKIT + STIM</div>
                  <div className="text-[10px] text-zinc-400">
                    +60 HP &amp; stops bleeding ({Math.ceil(snap.hp)}/{snap.maxHp})
                  </div>
                </div>
                <span className={`text-xs font-bold tabular-nums ${snap.money >= 350 ? 'text-amber-300' : 'text-rose-400/70'}`}>
                  $350
                </span>
              </button>

              <button
                onClick={() => onBuyGear('allies')}
                className={`cursor-pointer flex w-full items-center justify-between border px-3.5 py-3 text-left transition ${
                  snap.money >= 750
                    ? 'border-emerald-400/35 bg-emerald-950/30 text-zinc-100 hover:border-emerald-300 hover:bg-emerald-800/35'
                    : 'border-white/5 bg-black/30 text-zinc-500'
                }`}
              >
                <div>
                  <div className="text-xs font-bold tracking-wider text-emerald-300">RECRUIT +2 ALLIES</div>
                  <div className="text-[10px] text-zinc-400">Drops heavy + rifleman following you</div>
                </div>
                <span className={`text-xs font-bold tabular-nums ${snap.money >= 750 ? 'text-amber-300' : 'text-rose-400/70'}`}>
                  $750
                </span>
              </button>
            </div>

            <div className="mt-5 border border-white/10 bg-black/35 p-3 text-[10px] leading-relaxed text-zinc-400">
              <div className="mb-1 font-bold uppercase tracking-widest text-teal-300">Earn Credits From Kills</div>
              <div>Zombies &amp; Wolves: <span className="text-emerald-300">$100</span></div>
              <div>Soldiers / Iron Guard: <span className="text-emerald-300">$175–$450</span></div>
              <div>T-Rex Boss: <span className="text-emerald-300">$1,500</span> · Ally Camp: <span className="text-emerald-300">$400</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
