import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Palette,
  Wrench,
  Car,
  Play,
} from 'lucide-react';
import {
  CAR_ORDER,
  CAR_SPECS,
  EXHAUST_OPTIONS,
  FINISH_OPTIONS,
  LIVERY_OPTIONS,
  PAINT_COLORS,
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
  MechanicalUpgrades,
  PlayerSave,
  VisualCustomization,
} from '../game/types';

interface GarageDrawerProps {
  save: PlayerSave;
  browsedCarId: CarId;
  onBrowseCar: (id: CarId) => void;
  onSelectCar: (id: CarId) => void;
  onBuyCar: (id: CarId) => void;
  onUpdateVisual: (patch: Partial<VisualCustomization>) => void;
  onUpgrade: (key: keyof MechanicalUpgrades) => void;
  onRace: () => void;
}

type GarageTab = 'cars' | 'visual' | 'tuning';

export function GarageDrawer({
  save,
  browsedCarId,
  onBrowseCar,
  onSelectCar,
  onBuyCar,
  onUpdateVisual,
  onUpgrade,
  onRace,
}: GarageDrawerProps) {
  const [tab, setTab] = useState<GarageTab>('cars');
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
  const editingBlocked = !isBrowsedOwned;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-[max(0.5rem,env(safe-area-inset-left))] pb-[max(0.4rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto hud-panel w-full max-w-[960px] rounded-xl px-2.5 py-2 text-white shadow-2xl">
        {/* Single compact header bar: tabs + car title/stats hint when collapsed + collapse + race CTA */}
        <div className={`flex items-center justify-between gap-2 ${collapsed ? '' : 'mb-1.5 border-b border-white/15 pb-1.5'}`}>
          <div className="flex min-w-0 items-center gap-1 rounded-lg bg-slate-950/60 p-0.5">
            <button
              onClick={() => {
                setTab('cars');
                setCollapsed(false);
              }}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'cars' && !collapsed
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Car className="h-3.5 w-3.5" />
              Carros
            </button>
            <button
              onClick={() => {
                setTab('visual');
                setCollapsed(false);
              }}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'visual' && !collapsed
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              Estética
            </button>
            <button
              onClick={() => {
                setTab('tuning');
                setCollapsed(false);
              }}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'tuning' && !collapsed
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              Mecânica
            </button>
          </div>

          {collapsed && (
            <div className="hidden min-w-0 items-center gap-2 truncate sm:flex">
              <span className="font-pixel text-[10px] font-bold text-amber-400">
                {browsedIndex + 1}/{CAR_ORDER.length}
              </span>
              <span className="truncate font-display text-base font-extrabold italic text-white">
                {spec.name}
              </span>
              <span className="text-[11px] text-amber-300 tabular-nums">
                {stats.hp} cv · {stats.weight} kg
              </span>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expandir painel' : 'Minimizar painel'}
              className="flex h-7 items-center gap-1 rounded-md bg-white/10 px-2 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{collapsed ? 'Abrir' : 'Ocultar'}</span>
            </button>
            <button
              onClick={onRace}
              className="flex h-7 items-center gap-1 rounded-md bg-emerald-500 px-3 font-display text-sm font-extrabold italic tracking-wide text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Pista
            </button>
          </div>
        </div>

        {/* ULTRA-SLIM CARROS BAR (no duplicate arrows or double title — keeps car 100% open above!) */}
        {!collapsed && tab === 'cars' && (
          <div className="flex flex-nowrap items-center justify-between gap-2 px-1">
            {/* Left: Car name + key stats */}
            <div className="flex min-w-0 items-center gap-2">
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-pixel text-[10px] font-bold text-amber-300 shrink-0">
                #{browsedIndex + 1}/{CAR_ORDER.length}
              </span>
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/50"
                style={{
                  backgroundColor: browsedOwned ? browsedOwned.visual.color : spec.defaultColor,
                }}
              />
              <span className="truncate font-display text-lg font-extrabold italic leading-none text-white sm:text-xl">
                {spec.name}
              </span>
              <span className="hidden text-[11px] font-semibold text-amber-300 tabular-nums md:inline whitespace-nowrap">
                {stats.hp} cv · {stats.weight} kg · {stats.powerToWeight} cv/t
              </span>
              <span className="text-[11px] font-semibold text-amber-300 tabular-nums md:hidden whitespace-nowrap">
                {stats.hp} cv
              </span>
            </div>

            {/* Center: compact numbered switcher dots */}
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

            {/* Right: Select / Buy CTA */}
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

        {/* ESTÉTICA TAB */}
        {!collapsed && tab === 'visual' && editingBlocked && (
          <div className="flex items-center justify-between gap-3 px-1 py-1">
            <span className="truncate text-xs text-slate-300">
              Compre o <strong className="text-white">{spec.name}</strong> para personalizar o visual.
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
              {formatMoney(spec.price)}
            </button>
          </div>
        )}

        {!collapsed && tab === 'visual' && !editingBlocked && (
          <div className="garage-scroll flex items-start gap-4 overflow-x-auto pb-0.5 pr-1">
            {/* Paint */}
            <div className="shrink-0">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-300">Pintura</span>
                <div className="flex gap-1">
                  {FINISH_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => onUpdateVisual({ finish: f.id })}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-semibold cursor-pointer ${
                        editingCar.visual.finish === f.id
                          ? 'bg-orange-500 text-white'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-1">
                {PAINT_COLORS.map((col) => (
                  <button
                    key={col.value}
                    title={col.label}
                    onClick={() => onUpdateVisual({ color: col.value })}
                    className={`h-5 w-5 rounded-sm border-2 transition-transform hover:scale-105 cursor-pointer ${
                      editingCar.visual.color === col.value ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: col.value }}
                  />
                ))}
              </div>
            </div>

            {/* Wheels */}
            <div className="shrink-0">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-300">Rodas</span>
                <div className="flex gap-1">
                  {WHEEL_COLORS.map((wc) => (
                    <button
                      key={wc.value}
                      title={wc.label}
                      onClick={() => onUpdateVisual({ wheelColor: wc.value })}
                      className={`h-3.5 w-3.5 rounded-sm border cursor-pointer ${
                        editingCar.visual.wheelColor === wc.value ? 'border-white' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: wc.value }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-1">
                {WHEEL_OPTIONS.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => onUpdateVisual({ wheel: w.id })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      editingCar.visual.wheel === w.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Livery & Stripes */}
            <div className="shrink-0">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[10px] font-semibold text-slate-300">Faixas</span>
                <div className="flex gap-1">
                  {STRIPE_COLORS.map((sc) => (
                    <button
                      key={sc.value}
                      title={sc.label}
                      onClick={() => onUpdateVisual({ stripeColor: sc.value })}
                      className={`h-3.5 w-3.5 rounded-sm border cursor-pointer ${
                        editingCar.visual.stripeColor === sc.value ? 'border-white' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: sc.value }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-1">
                {LIVERY_OPTIONS.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => onUpdateVisual({ livery: l.id })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      editingCar.visual.livery === l.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Spoiler */}
            <div className="shrink-0">
              <span className="mb-1 block text-[10px] font-semibold text-slate-300">Aerofólio</span>
              <div className="flex gap-1">
                {SPOILER_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => onUpdateVisual({ spoiler: s.id })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      editingCar.visual.spoiler === s.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stance */}
            <div className="shrink-0">
              <span className="mb-1 block text-[10px] font-semibold text-slate-300">Altura</span>
              <div className="flex gap-1">
                {STANCE_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => onUpdateVisual({ stance: st.id })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      editingCar.visual.stance === st.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tint */}
            <div className="shrink-0">
              <span className="mb-1 block text-[10px] font-semibold text-slate-300">Vidro</span>
              <div className="flex gap-1">
                {TINT_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => onUpdateVisual({ tint: t.id })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      editingCar.visual.tint === t.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Exhaust */}
            <div className="shrink-0">
              <span className="mb-1 block text-[10px] font-semibold text-slate-300">Escape</span>
              <div className="flex gap-1">
                {EXHAUST_OPTIONS.map((ex) => (
                  <button
                    key={ex.id}
                    onClick={() => onUpdateVisual({ exhaust: ex.id })}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                      editingCar.visual.exhaust === ex.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Plate */}
            <div className="w-[84px] shrink-0">
              <span className="mb-1 block text-[10px] font-semibold text-slate-300">Placa</span>
              <input
                type="text"
                maxLength={7}
                value={editingCar.visual.plate}
                onChange={(e) =>
                  onUpdateVisual({ plate: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })
                }
                className="w-full rounded border border-white/25 bg-slate-950/75 px-1.5 py-0.5 font-display text-xs font-bold tracking-wider text-white uppercase focus:border-orange-400 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* MECÂNICA TAB */}
        {!collapsed && tab === 'tuning' && editingBlocked && (
          <div className="flex items-center justify-between gap-3 px-1 py-1">
            <span className="truncate text-xs text-slate-300">
              Compre o <strong className="text-white">{spec.name}</strong> para melhorar motor, turbo e câmbio.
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
              {formatMoney(spec.price)}
            </button>
          </div>
        )}

        {!collapsed && tab === 'tuning' && !editingBlocked && (
          <div className="garage-scroll flex gap-2 overflow-x-auto pb-0.5">
            {UPGRADE_CATEGORIES.map((cat) => {
              const lvl = editingCar.upgrades[cat.key];
              const isMax = lvl >= cat.maxLevel;
              const nextCost = isMax ? 0 : cat.costs[lvl + 1];
              const canAfford = save.money >= nextCost;

              return (
                <div
                  key={cat.key}
                  className="flex min-w-[154px] flex-1 shrink-0 items-center justify-between gap-2 rounded-lg border border-white/15 bg-slate-950/50 px-2.5 py-1.5"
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
