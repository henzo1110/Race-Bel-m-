import { useState } from 'react';
import {
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Flame,
  Gauge,
  Layers,
  Lock,
  Palette,
  Play,
  Sliders,
  Sparkles,
  Wind,
  Wrench,
} from 'lucide-react';
import {
  CAR_ORDER,
  CAR_SPECS,
  EXHAUST_OPTIONS,
  FINISH_OPTIONS,
  FRONT_BUMPER_OPTIONS,
  HOOD_OPTIONS,
  LIVERY_OPTIONS,
  NEON_COLORS,
  PAINT_COLORS,
  REAR_BUMPER_OPTIONS,
  SIDE_SKIRT_OPTIONS,
  SPOILER_OPTIONS,
  STANCE_OPTIONS,
  STRIPE_COLORS,
  TINT_OPTIONS,
  UPGRADE_CATEGORIES,
  WHEEL_COLORS,
  WHEEL_OPTIONS,
  computeCarStats,
  createDefaultUpgrades,
  formatMoney,
} from '../game/catalog';
import {
  CarId,
  GarageCategory,
  MechanicalUpgrades,
  PlayerSave,
  VisualCustomization,
} from '../game/types';

export type { GarageCategory };

interface GarageDrawerProps {
  save: PlayerSave;
  browsedCarId: CarId;
  activeTab: GarageCategory;
  onTabChange: (tab: GarageCategory) => void;
  onBrowseCar: (id: CarId) => void;
  onSelectCar: (id: CarId) => void;
  onBuyCar: (id: CarId) => void;
  onUpdateVisual: (patch: Partial<VisualCustomization>) => void;
  onUpgrade: (key: keyof MechanicalUpgrades) => void;
  onRace: () => void;
}

const CATEGORIES: { id: GarageCategory; label: string; icon: typeof Car }[] = [
  { id: 'cars', label: 'Carros', icon: Car },
  { id: 'paint', label: 'Pintura', icon: Palette },
  { id: 'wheels', label: 'Rodas', icon: CircleDot },
  { id: 'hood', label: 'Capô', icon: Layers },
  { id: 'frontBumper', label: 'P. Diant.', icon: Sliders },
  { id: 'rearBumper', label: 'P. Tras.', icon: Sliders },
  { id: 'skirts', label: 'Saias', icon: Layers },
  { id: 'spoiler', label: 'Aerofólio', icon: Wind },
  { id: 'exhaust', label: 'Escape', icon: Flame },
  { id: 'livery', label: 'Faixas', icon: Sparkles },
  { id: 'neon', label: 'Neon', icon: Sparkles },
  { id: 'details', label: 'Detalhes', icon: Gauge },
  { id: 'tuning', label: 'Motor', icon: Wrench },
];

export function GarageDrawer({
  save,
  browsedCarId,
  activeTab,
  onTabChange,
  onBrowseCar,
  onSelectCar,
  onBuyCar,
  onUpdateVisual,
  onUpgrade,
  onRace,
}: GarageDrawerProps) {
  const [collapsed, setCollapsed] = useState(false);

  const browsedIndex = Math.max(0, CAR_ORDER.indexOf(browsedCarId));
  const browsedOwned = save.ownedCars[browsedCarId];
  const isBrowsedOwned = Boolean(browsedOwned);
  const isBrowsedSelected = save.selectedCarId === browsedCarId;
  const spec = CAR_SPECS[browsedCarId];
  const canAffordBrowsed = save.money >= spec.price;
  const stats = computeCarStats(
    browsedCarId,
    browsedOwned ? browsedOwned.upgrades : createDefaultUpgrades(),
  );

  const owned = save.ownedCars[save.selectedCarId]!;
  const editingCar = browsedOwned ?? owned;
  const editingBlocked = !isBrowsedOwned && activeTab !== 'cars';
  const vis = editingCar.visual;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-[max(0.5rem,env(safe-area-inset-left))] pb-[max(0.4rem,env(safe-area-inset-bottom))]">
      {/* Classic NFS Underground Bottom Dock — stays slim so the rotating turntable platform shines completely unobstructed! */}
      <div className="pointer-events-auto w-full max-w-[1060px] rounded-xl border border-amber-400/35 bg-[#090c1a]/92 px-2.5 py-2 text-white shadow-[0_-8px_32px_rgba(0,0,0,0.6)]">
        {/* ROW 1: Scrollable NFS Category Strip + Collapse + Race CTA */}
        <div className={`flex items-center justify-between gap-2 ${collapsed ? '' : 'mb-2 border-b border-white/10 pb-1.5'}`}>
          <div className="garage-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = activeTab === cat.id && !collapsed;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    onTabChange(cat.id);
                    setCollapsed(false);
                  }}
                  className={`flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 shadow-[0_0_12px_rgba(249,115,22,0.45)]'
                      : 'bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expandir oficina' : 'Minimizar oficina'}
              className="flex h-7 items-center gap-1 rounded-md bg-white/10 px-2 text-[10px] font-bold text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={onRace}
              className="flex h-7 items-center gap-1 rounded-md bg-emerald-500 px-3 font-display text-sm font-extrabold italic tracking-wide text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Pista
            </button>
          </div>
        </div>

        {/* Locked preview banner if user tries to customize a car they haven't bought */}
        {!collapsed && editingBlocked && (
          <div className="flex items-center justify-between gap-3 px-1 py-1">
            <span className="truncate text-xs text-slate-300">
              Compre o <strong className="text-white">{spec.name}</strong> para modificar esta peça.
            </span>
            <button
              onClick={() => onBuyCar(browsedCarId)}
              disabled={!canAffordBrowsed}
              className={`flex shrink-0 items-center gap-1 rounded-md px-3 py-1 text-[11px] font-bold tabular-nums transition-colors ${
                canAffordBrowsed
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Lock className="h-3 w-3" />
              Comprar · {formatMoney(spec.price)}
            </button>
          </div>
        )}

        {/* TAB: CARROS */}
        {!collapsed && activeTab === 'cars' && (
          <div className="flex flex-nowrap items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 font-pixel text-[10px] font-bold text-amber-300">
                #{browsedIndex + 1}/{CAR_ORDER.length}
              </span>
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/50"
                style={{ backgroundColor: browsedOwned ? browsedOwned.visual.color : spec.defaultColor }}
              />
              <span className="truncate font-display text-lg font-extrabold italic leading-none text-white sm:text-xl">
                {spec.name}
              </span>
              <span className="hidden text-[11px] font-semibold text-amber-300 tabular-nums md:inline whitespace-nowrap">
                {stats.hp} cv · {stats.weight} kg · Âng. {stats.maxDriftAngleDeg}°
              </span>
            </div>

            <div className="hidden items-center gap-1 lg:flex">
              {CAR_ORDER.map((id, idx) => {
                const active = id === browsedCarId;
                const ownedFlag = Boolean(save.ownedCars[id]);
                return (
                  <button
                    key={id}
                    onClick={() => onBrowseCar(id)}
                    title={CAR_SPECS[id].name}
                    className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : ownedFlag
                        ? 'bg-white/15 text-white hover:bg-white/25'
                        : 'bg-slate-900/70 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {!ownedFlag && <Lock className="h-2.5 w-2.5" />}
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="shrink-0">
              {isBrowsedSelected ? (
                <div className="flex items-center gap-1 rounded-md bg-orange-500 px-3 py-1 text-[11px] font-bold text-white">
                  <Check className="h-3.5 w-3.5" />
                  Selecionado
                </div>
              ) : isBrowsedOwned ? (
                <button
                  onClick={() => onSelectCar(browsedCarId)}
                  className="rounded-md bg-white/15 px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-white/25 cursor-pointer"
                >
                  Escolher
                </button>
              ) : (
                <button
                  onClick={() => onBuyCar(browsedCarId)}
                  disabled={!canAffordBrowsed}
                  className={`flex items-center gap-1 rounded-md px-3 py-1 text-[11px] font-bold tabular-nums transition-colors ${
                    canAffordBrowsed
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                      : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  {formatMoney(spec.price)}
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB: PINTURA */}
        {!collapsed && !editingBlocked && activeTab === 'paint' && (
          <div className="garage-scroll flex items-center justify-between gap-4 overflow-x-auto px-1 pb-0.5">
            <div className="flex shrink-0 items-center gap-1.5">
              {PAINT_COLORS.map((col) => (
                <button
                  key={col.value}
                  title={col.label}
                  onClick={() => onUpdateVisual({ color: col.value })}
                  className={`h-7 w-7 rounded-md border-2 transition-transform hover:scale-110 cursor-pointer ${
                    vis.color === col.value ? 'border-amber-300 scale-110 shadow-[0_0_10px_rgba(251,191,36,0.6)]' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: col.value }}
                />
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {FINISH_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => onUpdateVisual({ finish: f.id })}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    vis.finish === f.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB: RODAS */}
        {!collapsed && !editingBlocked && activeTab === 'wheels' && (
          <div className="garage-scroll flex items-center justify-between gap-4 overflow-x-auto px-1 pb-0.5">
            <div className="flex shrink-0 items-center gap-1.5">
              {WHEEL_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  onClick={() => onUpdateVisual({ wheel: w.id, wheelColor: '#d1d5db' })}
                  className={`flex min-w-[116px] shrink-0 flex-col items-start rounded-lg border px-2.5 py-1 text-left whitespace-nowrap transition-colors cursor-pointer ${
                    vis.wheel === w.id
                      ? 'border-amber-400 bg-orange-500/25 text-amber-200'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <span className="font-display text-sm font-extrabold italic leading-none text-white">{w.label}</span>
                  <span className="mt-0.5 text-[9px] text-slate-300">{w.desc}</span>
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] font-semibold text-slate-400">COR:</span>
              {WHEEL_COLORS.map((wc) => (
                <button
                  key={wc.value}
                  title={wc.label}
                  onClick={() => onUpdateVisual({ wheelColor: wc.value })}
                  className={`h-6 w-6 rounded-md border-2 cursor-pointer ${
                    vis.wheelColor === wc.value ? 'border-white scale-110' : 'border-white/25'
                  }`}
                  style={{ backgroundColor: wc.value }}
                />
              ))}
            </div>
          </div>
        )}

        {/* TAB: CAPÔ */}
        {!collapsed && !editingBlocked && activeTab === 'hood' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {HOOD_OPTIONS.map((opt) => {
              const active = (vis.hoodStyle ?? 'stock') === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onUpdateVisual({ hoodStyle: opt.id })}
                  className={`flex min-w-[132px] shrink-0 flex-col items-start rounded-lg border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-orange-500/25 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <span className="font-display text-base font-extrabold italic leading-none">{opt.label}</span>
                  <span className="mt-0.5 text-[10px] text-slate-300">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB: PARA-CHOQUE DIANTEIRO */}
        {!collapsed && !editingBlocked && activeTab === 'frontBumper' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {FRONT_BUMPER_OPTIONS.map((opt) => {
              const active = (vis.frontBumper ?? 'stock') === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onUpdateVisual({ frontBumper: opt.id })}
                  className={`flex min-w-[132px] shrink-0 flex-col items-start rounded-lg border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-orange-500/25 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <span className="font-display text-base font-extrabold italic leading-none">{opt.label}</span>
                  <span className="mt-0.5 text-[10px] text-slate-300">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB: PARA-CHOQUE TRASEIRO */}
        {!collapsed && !editingBlocked && activeTab === 'rearBumper' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {REAR_BUMPER_OPTIONS.map((opt) => {
              const active = (vis.rearBumper ?? 'stock') === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onUpdateVisual({ rearBumper: opt.id })}
                  className={`flex min-w-[132px] shrink-0 flex-col items-start rounded-lg border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-orange-500/25 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <span className="font-display text-base font-extrabold italic leading-none">{opt.label}</span>
                  <span className="mt-0.5 text-[10px] text-slate-300">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB: SAIAS LATERAIS */}
        {!collapsed && !editingBlocked && activeTab === 'skirts' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {SIDE_SKIRT_OPTIONS.map((opt) => {
              const active = (vis.sideSkirt ?? 'none') === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onUpdateVisual({ sideSkirt: opt.id })}
                  className={`flex min-w-[132px] shrink-0 flex-col items-start rounded-lg border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-orange-500/25 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <span className="font-display text-base font-extrabold italic leading-none">{opt.label}</span>
                  <span className="mt-0.5 text-[10px] text-slate-300">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* TAB: AEROFÓLIO */}
        {!collapsed && !editingBlocked && activeTab === 'spoiler' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {SPOILER_OPTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => onUpdateVisual({ spoiler: s.id })}
                className={`rounded-lg border px-4 py-1.5 font-display text-base font-extrabold italic transition-colors cursor-pointer whitespace-nowrap ${
                  vis.spoiler === s.id
                    ? 'border-amber-400 bg-orange-500/25 text-white'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        {/* TAB: ESCAPE */}
        {!collapsed && !editingBlocked && activeTab === 'exhaust' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {EXHAUST_OPTIONS.map((ex) => (
              <button
                key={ex.id}
                onClick={() => onUpdateVisual({ exhaust: ex.id })}
                className={`rounded-lg border px-4 py-1.5 font-display text-base font-extrabold italic transition-colors cursor-pointer whitespace-nowrap ${
                  vis.exhaust === ex.id
                    ? 'border-amber-400 bg-orange-500/25 text-white'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                }`}
              >
                {ex.label}
              </button>
            ))}
          </div>
        )}

        {/* TAB: FAIXAS */}
        {!collapsed && !editingBlocked && activeTab === 'livery' && (
          <div className="garage-scroll flex items-center justify-between gap-4 overflow-x-auto px-1 pb-0.5">
            <div className="flex shrink-0 items-center gap-1.5">
              {LIVERY_OPTIONS.map((l) => (
                <button
                  key={l.id}
                  onClick={() => onUpdateVisual({ livery: l.id })}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    vis.livery === l.id
                      ? 'border-amber-400 bg-orange-500/25 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] font-semibold text-slate-400">COR:</span>
              {STRIPE_COLORS.map((sc) => (
                <button
                  key={sc.value}
                  title={sc.label}
                  onClick={() => onUpdateVisual({ stripeColor: sc.value })}
                  className={`h-6 w-6 rounded-md border-2 cursor-pointer ${
                    vis.stripeColor === sc.value ? 'border-white scale-110' : 'border-white/25'
                  }`}
                  style={{ backgroundColor: sc.value }}
                />
              ))}
            </div>
          </div>
        )}

        {/* TAB: NEON INFERIOR */}
        {!collapsed && !editingBlocked && activeTab === 'neon' && (
          <div className="garage-scroll flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {NEON_COLORS.map((n) => {
              const active = (vis.neonColor ?? '') === n.value;
              return (
                <button
                  key={n.label}
                  onClick={() => onUpdateVisual({ neonColor: n.value })}
                  className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-white/15 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/40"
                    style={{
                      backgroundColor: n.value || '#1e293b',
                      boxShadow: n.value ? `0 0 8px ${n.value}` : undefined,
                    }}
                  />
                  {n.label}
                </button>
              );
            })}
          </div>
        )}

        {/* TAB: DETALHES (Altura / Insulfilm / Placa) */}
        {!collapsed && !editingBlocked && activeTab === 'details' && (
          <div className="garage-scroll flex items-center justify-between gap-4 overflow-x-auto px-1 pb-0.5">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400">ALTURA:</span>
              {STANCE_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  onClick={() => onUpdateVisual({ stance: st.id })}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    vis.stance === st.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400">VIDRO:</span>
              {TINT_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => onUpdateVisual({ tint: t.id })}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    vis.tint === t.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-400">PLACA:</span>
              <input
                type="text"
                maxLength={7}
                value={vis.plate}
                onChange={(e) =>
                  onUpdateVisual({ plate: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })
                }
                className="w-24 rounded border border-white/25 bg-slate-950/80 px-2 py-0.5 font-display text-sm font-bold tracking-wider text-white uppercase focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* TAB: MOTOR (Mechanical Upgrades) */}
        {!collapsed && !editingBlocked && activeTab === 'tuning' && (
          <div className="garage-scroll flex gap-2 overflow-x-auto pb-0.5">
            {UPGRADE_CATEGORIES.map((cat) => {
              const lvl = editingCar.upgrades[cat.key];
              const isMax = lvl >= cat.maxLevel;
              const nextCost = isMax ? 0 : cat.costs[lvl + 1];
              const canAfford = save.money >= nextCost;

              return (
                <div
                  key={cat.key}
                  className="flex min-w-[154px] flex-1 shrink-0 items-center justify-between gap-2 rounded-lg border border-white/15 bg-slate-950/60 px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-sm font-extrabold italic leading-none text-white">
                        {cat.label}
                      </span>
                      <span className="text-[10px] font-bold tabular-nums text-amber-300">
                        {lvl}/{cat.maxLevel}
                      </span>
                    </div>
                    <div className="mt-1.5 flex gap-0.5">
                      {Array.from({ length: cat.maxLevel }).map((_, i) => (
                        <div
                          key={i}
                          className={`h-1 flex-1 rounded-sm ${
                            i < lvl ? 'bg-orange-400' : 'bg-white/15'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => onUpgrade(cat.key)}
                    disabled={isMax || !canAfford}
                    className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold tabular-nums transition-colors ${
                      isMax
                        ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                        : canAfford
                        ? 'bg-orange-500 text-white hover:bg-orange-400 cursor-pointer'
                        : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'MAX' : formatMoney(nextCost)}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
