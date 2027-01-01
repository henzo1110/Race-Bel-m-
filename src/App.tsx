import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, MapPin, Maximize2, Minimize2, Play, Trophy, Volume2, VolumeX, Wrench } from 'lucide-react';
import { GarageCategory, GarageDrawer } from './components/GarageDrawer';
import { RaceHud } from './components/RaceHud';
import { ResultsModal } from './components/ResultsModal';
import { RotateOverlay } from './components/RotateOverlay';
import { useFullscreen } from './hooks/useFullscreen';
import {
  CAR_ORDER,
  CAR_SPECS,
  RIVALS,
  UPGRADE_CATEGORIES,
  computeCarStats,
  createDefaultUpgrades,
  createDefaultVisual,
  formatMoney,
  formatTime,
} from './game/catalog';
import { DragGameEngine } from './game/engine3d';
import { loadSave, persistSave } from './game/storage';
import {
  CameraMode,
  CarId,
  MechanicalUpgrades,
  PlayerSave,
  RaceDistance,
  RaceHudSnapshot,
  RaceResult,
  ScreenMode,
  VisualCustomization,
} from './game/types';

const INITIAL_HUD: RaceHudSnapshot = {
  phase: 'idle',
  distance: 201,
  treeStep: 0,
  raceTime: 0,
  reactionTime: null,
  playerDist: 0,
  rivalDist: 0,
  playerSpeedKmh: 0,
  playerRpm: 900,
  playerRedline: 6000,
  playerMaxRpm: 6600,
  playerGear: 0,
  playerTotalGears: 4,
  position: 1,
  gapMeters: 0,
  nitroCharge: 0,
  nitroActive: false,
  shifting: false,
  wheelspin: 0,
  optimalShiftMin: 0.84,
  optimalShiftMax: 0.96,
  feedback: { kind: 'none', label: '', seq: 0 },
  throttleEngaged: false,
  perfectShifts: 0,
  totalShifts: 0,
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DragGameEngine | null>(null);
  const saveRef = useRef<PlayerSave>(loadSave());

  const [save, setSave] = useState<PlayerSave>(() => saveRef.current);
  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [garageTab, setGarageTab] = useState<GarageCategory>('cars');
  const [browsedCarId, setBrowsedCarId] = useState<CarId>(() => saveRef.current.selectedCarId);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [hud, setHud] = useState<RaceHudSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<RaceResult | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [dismissedRotate, setDismissedRotate] = useState(false);
  const {
    isFullscreen,
    isPortraitMobile,
    enterFullscreenLandscape,
    toggleFullscreen,
  } = useFullscreen();

  const commitSave = useCallback((updater: (prev: PlayerSave) => PlayerSave) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSave(next);
      return next;
    });
  }, []);

  // Initialize Three.js engine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const handleFinish = (raw: RaceResult) => {
      const curSave = saveRef.current;
      const owned = curSave.ownedCars[curSave.selectedCarId]!;
      const prevRec = raw.distance === 201 ? owned.best201 : owned.best402;
      const isNewRecord = prevRec === null || raw.playerTime < prevRec;

      const basePool = raw.distance === 201 ? raw.rival.reward201 : raw.rival.reward402;
      const baseReward = raw.won ? basePool : Math.round(basePool * 0.25);
      const bonusLaunch = !raw.falseStart && raw.reactionTime !== null && raw.reactionTime <= 0.14 ? 200 : 0;
      const bonusShifts = raw.perfectShifts * 120;
      const bonusRecord = isNewRecord ? 250 : 0;
      const totalReward = baseReward + bonusLaunch + bonusShifts + bonusRecord;

      const unlockedNextTier =
        raw.won &&
        raw.rival.tier === curSave.maxUnlockedTier &&
        curSave.maxUnlockedTier < RIVALS.length - 1;

      const finalized: RaceResult = {
        ...raw,
        baseReward,
        bonusLaunch,
        bonusShifts,
        bonusRecord,
        totalReward,
        isNewRecord,
        previousRecord: prevRec,
        unlockedNextTier,
      };

      commitSave((prev) => {
        const car = prev.ownedCars[prev.selectedCarId]!;
        const best201 =
          raw.distance === 201 && (car.best201 === null || raw.playerTime < car.best201)
            ? raw.playerTime
            : car.best201;
        const best402 =
          raw.distance === 402 && (car.best402 === null || raw.playerTime < car.best402)
            ? raw.playerTime
            : car.best402;
        const rtMs = raw.reactionTime !== null && !raw.falseStart ? Math.round(raw.reactionTime * 1000) : null;
        const bestReactionMs =
          rtMs !== null && (prev.bestReactionMs === null || rtMs < prev.bestReactionMs)
            ? rtMs
            : prev.bestReactionMs;

        return {
          ...prev,
          money: prev.money + totalReward,
          wins: prev.wins + (raw.won ? 1 : 0),
          races: prev.races + 1,
          maxUnlockedTier: unlockedNextTier ? prev.maxUnlockedTier + 1 : prev.maxUnlockedTier,
          bestReactionMs,
          ownedCars: {
            ...prev.ownedCars,
            [prev.selectedCarId]: {
              ...car,
              best201,
              best402,
            },
          },
        };
      });

      setLastResult(finalized);
      setScreen('results');
    };

    const engine = new DragGameEngine(el, setHud, handleFinish, setContextLost);
    engineRef.current = engine;

    // Seed initial car + rival
    const initSave = saveRef.current;
    const initOwned = initSave.ownedCars[initSave.selectedCarId]!;
    engine.setMuted(initSave.muted);
    engine.setDistance(initSave.selectedDistance);
    engine.setPlayerCar(initSave.selectedCarId, initOwned.visual, initOwned.upgrades);
    engine.setRival(RIVALS[initSave.selectedTier] ?? RIVALS[0]);
    engine.setScreenMode('menu');

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitSave]);

  const previewCarOnStage = useCallback((id: CarId) => {
    const owned = saveRef.current.ownedCars[id];
    if (owned) {
      engineRef.current?.setPlayerCar(id, owned.visual, owned.upgrades);
    } else {
      engineRef.current?.setPlayerCar(id, createDefaultVisual(id), createDefaultUpgrades());
    }
  }, []);

  const browseCar = useCallback(
    (id: CarId) => {
      engineRef.current?.sound.playClick();
      setBrowsedCarId(id);
      previewCarOnStage(id);
      if (saveRef.current.ownedCars[id]) {
        commitSave((prev) => ({ ...prev, selectedCarId: id }));
      }
    },
    [commitSave, previewCarOnStage],
  );

  const browsePrevCar = useCallback(() => {
    const idx = CAR_ORDER.indexOf(browsedCarId);
    const nextIdx = (idx - 1 + CAR_ORDER.length) % CAR_ORDER.length;
    browseCar(CAR_ORDER[nextIdx]);
  }, [browsedCarId, browseCar]);

  const browseNextCar = useCallback(() => {
    const idx = CAR_ORDER.indexOf(browsedCarId);
    const nextIdx = (idx + 1) % CAR_ORDER.length;
    browseCar(CAR_ORDER[nextIdx]);
  }, [browsedCarId, browseCar]);

  const cycleCamera = useCallback(() => {
    engineRef.current?.sound.playClick();
    setCameraMode((prev) => {
      const order: CameraMode[] = ['chase', 'side', 'hood'];
      const next = order[(order.indexOf(prev) + 1) % order.length];
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  // Keyboard bindings during race & garage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const eng = engineRef.current;
      if (!eng) return;

      if (e.code === 'KeyF') {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }

      if (screen === 'garage') {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          browsePrevCar();
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          browseNextCar();
        }
        return;
      }

      if (screen !== 'racing') return;

      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault();
        eng.revOrLaunchAction();
      } else if (e.code === 'KeyE' || e.code === 'ShiftRight' || e.code === 'ArrowRight') {
        e.preventDefault();
        eng.shiftUp();
      } else if (e.code === 'KeyQ' || e.code === 'ArrowDown' || e.code === 'ArrowLeft') {
        e.preventDefault();
        eng.shiftDown();
      } else if (e.code === 'KeyN' || e.code === 'KeyX') {
        e.preventDefault();
        eng.triggerNitro();
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        cycleCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, toggleFullscreen, browsePrevCar, browseNextCar, cycleCamera]);

  const activeOwned = save.ownedCars[save.selectedCarId]!;
  const activeRival = RIVALS[save.selectedTier] ?? RIVALS[0];

  const openGarage = () => {
    engineRef.current?.sound.playClick();
    setGarageTab('cars');
    engineRef.current?.setGarageFocus('cars');
    setBrowsedCarId(saveRef.current.selectedCarId);
    setScreen('garage');
    engineRef.current?.setScreenMode('garage');
    previewCarOnStage(saveRef.current.selectedCarId);
  };

  const handleGarageTabChange = useCallback((tab: GarageCategory) => {
    setGarageTab(tab);
    engineRef.current?.setGarageFocus(tab);
  }, []);

  const openMenu = () => {
    engineRef.current?.sound.playClick();
    // Always restore owned selected car when leaving Garage preview
    const owned = saveRef.current.ownedCars[saveRef.current.selectedCarId]!;
    engineRef.current?.setPlayerCar(saveRef.current.selectedCarId, owned.visual, owned.upgrades);
    setScreen('menu');
    engineRef.current?.setScreenMode('menu');
  };

  const startRace = (tierOverride?: number) => {
    const t = tierOverride !== undefined ? tierOverride : save.selectedTier;
    const rival = RIVALS[t] ?? RIVALS[0];
    if (tierOverride !== undefined) {
      commitSave((prev) => ({ ...prev, selectedTier: t }));
    }
    // Always race with owned selected car
    const owned = saveRef.current.ownedCars[saveRef.current.selectedCarId]!;
    engineRef.current?.setPlayerCar(saveRef.current.selectedCarId, owned.visual, owned.upgrades);
    setLastResult(null);
    setScreen('racing');
    engineRef.current?.startRace(save.selectedDistance, rival);
  };

  const selectCar = (id: CarId) => {
    const owned = save.ownedCars[id];
    if (!owned) return;
    engineRef.current?.sound.playClick();
    setBrowsedCarId(id);
    commitSave((prev) => ({ ...prev, selectedCarId: id }));
    engineRef.current?.setPlayerCar(id, owned.visual, owned.upgrades);
  };

  const buyCar = (id: CarId) => {
    const spec = CAR_SPECS[id];
    if (save.ownedCars[id] || save.money < spec.price) return;
    engineRef.current?.sound.playFinish(true);
    const visual = createDefaultVisual(id);
    const upgrades = createDefaultUpgrades();
    setBrowsedCarId(id);
    commitSave((prev) => ({
      ...prev,
      money: prev.money - spec.price,
      selectedCarId: id,
      ownedCars: {
        ...prev.ownedCars,
        [id]: { visual, upgrades, best201: null, best402: null },
      },
    }));
    engineRef.current?.setPlayerCar(id, visual, upgrades);
  };

  const updateVisual = (patch: Partial<VisualCustomization>) => {
    engineRef.current?.sound.playClick();
    const cur = save.ownedCars[save.selectedCarId]!;
    const nextVisual = { ...cur.visual, ...patch };
    commitSave((prev) => ({
      ...prev,
      ownedCars: {
        ...prev.ownedCars,
        [prev.selectedCarId]: {
          ...prev.ownedCars[prev.selectedCarId]!,
          visual: nextVisual,
        },
      },
    }));
    engineRef.current?.setPlayerCar(save.selectedCarId, nextVisual, cur.upgrades);
  };

  const buyUpgrade = (key: keyof MechanicalUpgrades) => {
    const cat = UPGRADE_CATEGORIES.find((c) => c.key === key)!;
    const cur = save.ownedCars[save.selectedCarId]!;
    const curLvl = cur.upgrades[key];
    if (curLvl >= cat.maxLevel) return;
    const cost = cat.costs[curLvl + 1];
    if (save.money < cost) return;
    engineRef.current?.sound.playShift(key === 'turbo' ? curLvl + 1 : 0, true);
    const nextUpgrades = { ...cur.upgrades, [key]: curLvl + 1 };
    commitSave((prev) => ({
      ...prev,
      money: prev.money - cost,
      ownedCars: {
        ...prev.ownedCars,
        [prev.selectedCarId]: {
          ...prev.ownedCars[prev.selectedCarId]!,
          upgrades: nextUpgrades,
        },
      },
    }));
    engineRef.current?.setPlayerCar(save.selectedCarId, cur.visual, nextUpgrades);
  };

  const setDistance = (d: RaceDistance) => {
    engineRef.current?.sound.playClick();
    commitSave((prev) => ({ ...prev, selectedDistance: d }));
    engineRef.current?.setDistance(d);
  };

  const setTier = (tier: number) => {
    if (tier > save.maxUnlockedTier) return;
    engineRef.current?.sound.playClick();
    commitSave((prev) => ({ ...prev, selectedTier: tier }));
    engineRef.current?.setRival(RIVALS[tier]);
  };

  const toggleMute = () => {
    const next = !save.muted;
    commitSave((prev) => ({ ...prev, muted: next }));
    engineRef.current?.setMuted(next);
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#0f1424]">
      {/* Dedicated Canvas mount container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Prompt portrait phone users to rotate to horizontal fullscreen */}
      {isPortraitMobile && !dismissedRotate && (
        <RotateOverlay
          onFullscreenLandscape={() => {
            void enterFullscreenLandscape();
            setDismissedRotate(true);
          }}
          onDismiss={() => setDismissedRotate(true)}
        />
      )}

      {/* Graceful fallback if WebGL context is lost */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/90 p-6 text-center text-white">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-2xl font-extrabold italic">Renderização 3D pausada</h2>
            <p className="text-sm text-slate-300">
              O contexto WebGL foi reiniciado. Aguarde um instante ou recarregue a página.
            </p>
          </div>
        </div>
      )}

      {/* PROFESSIONAL START SCREEN — unobstructed showcase of Belém do Pará & your hero car! */}
      {screen === 'menu' && (
        <div className="safe-area-hud pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
          {/* Subtle top vignette for crisp readability */}
          <div className="pointer-events-none fixed inset-x-0 top-0 h-32 bg-gradient-to-b from-[#0b091c]/70 to-transparent" />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0b091c]/80 to-transparent" />

          {/* Top Bar: location tag + player wallet/utility icons */}
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-[#0d1026]/80 px-3 py-1 text-[10px] font-bold tracking-widest text-amber-300 uppercase sm:text-[11px]">
              <MapPin className="h-3.5 w-3.5 text-orange-400" />
              Belém do Pará · Baía do Guajará
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="hud-panel flex items-center gap-2.5 rounded-lg px-3 py-1 text-white">
                <span className="font-display text-lg font-extrabold italic leading-none text-amber-300 tabular-nums sm:text-xl">
                  {formatMoney(save.money)}
                </span>
                <span className="hidden items-center gap-1 border-l border-white/15 pl-2.5 text-[10px] font-semibold text-slate-200 tabular-nums sm:flex">
                  <Trophy className="h-3 w-3 text-amber-400" />
                  {save.wins}
                  {save.bestReactionMs !== null ? ` · ${save.bestReactionMs}ms` : ''}
                </span>
              </div>
              <button
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia horizontal (F)'}
                className="hud-panel flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-white transition-colors hover:bg-slate-900/85 cursor-pointer whitespace-nowrap"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                <span className="hidden md:inline">{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
              </button>
              <button
                onClick={toggleMute}
                aria-label={save.muted ? 'Ativar som' : 'Silenciar'}
                className="hud-panel flex h-8 w-8 items-center justify-center rounded-lg text-white transition-colors hover:bg-slate-900/85 cursor-pointer"
              >
                {save.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Floating Hero Studio Title Emblem (clear of the road & car!) */}
          <div className="relative z-10 mb-auto mt-2 flex flex-col items-start sm:mt-4">
            <div className="flex items-end gap-2.5">
              <div className="hud-text-shadow flex flex-col leading-[0.82]">
                <span className="font-display text-3xl font-extrabold italic tracking-tight text-amber-400 sm:text-5xl">
                  RETA
                </span>
                <span className="font-display text-5xl font-black italic tracking-tight text-white sm:text-7xl">
                  CLÁSSICA
                </span>
              </div>
              <div className="mb-1 rounded-sm border-2 border-amber-400 bg-[#0d1026] px-2 py-0.5 font-pixel text-sm font-bold text-amber-300 shadow-lg sm:mb-2 sm:text-lg">
                BR
              </div>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="h-[3px] w-10 bg-gradient-to-r from-orange-500 to-amber-300" />
              <span className="hud-text-shadow text-[10px] font-bold tracking-[0.22em] text-slate-100 uppercase sm:text-xs">
                Arrancada Noturna · Ver-o-Peso
              </span>
            </div>
          </div>

          {/* Sleek Single-Row Professional Launch Dock at Bottom */}
          <div className="relative z-10 pointer-events-auto mx-auto flex w-full max-w-[980px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {/* Compact Rival & Distance Bar */}
            <div className="hud-panel flex flex-1 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-white">
              {/* Distance switch */}
              <div className="flex shrink-0 items-center gap-1 rounded-md bg-slate-950/70 p-0.5">
                {([201, 402] as RaceDistance[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDistance(d)}
                    className={`rounded px-2.5 py-1 text-[11px] font-extrabold tracking-wide transition-colors cursor-pointer ${
                      save.selectedDistance === d
                        ? 'bg-orange-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {d}m
                  </button>
                ))}
              </div>

              {/* Compact Rival Stepper */}
              <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
                <button
                  onClick={() => {
                    const prev = Math.max(0, save.selectedTier - 1);
                    setTier(prev);
                  }}
                  disabled={save.selectedTier <= 0}
                  aria-label="Rival anterior"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/15 bg-slate-950/60 transition-colors ${
                    save.selectedTier <= 0
                      ? 'text-slate-600 cursor-not-allowed'
                      : 'text-amber-300 hover:bg-amber-400 hover:text-slate-950 cursor-pointer'
                  }`}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="min-w-0 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="truncate font-display text-base font-extrabold italic leading-none text-white sm:text-lg">
                      {activeRival.tier + 1}. {activeRival.name}
                    </span>
                    {activeRival.tier > save.maxUnlockedTier && <Lock className="h-3 w-3 text-slate-400" />}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] font-semibold text-slate-300 tabular-nums">
                    {activeRival.title} ·{' '}
                    <span className="text-amber-300">
                      {formatMoney(save.selectedDistance === 201 ? activeRival.reward201 : activeRival.reward402)}
                    </span>
                    {((save.selectedDistance === 201 ? activeOwned.best201 : activeOwned.best402) !== null) && (
                      <span className="hidden md:inline text-sky-300">
                        {' '}· Rec.{' '}
                        {formatTime((save.selectedDistance === 201 ? activeOwned.best201 : activeOwned.best402) ?? 0)}s
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => {
                    const next = Math.min(save.maxUnlockedTier, save.selectedTier + 1);
                    setTier(next);
                  }}
                  disabled={save.selectedTier >= save.maxUnlockedTier}
                  aria-label="Próximo rival"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/15 bg-slate-950/60 transition-colors ${
                    save.selectedTier >= save.maxUnlockedTier
                      ? 'text-slate-600 cursor-not-allowed'
                      : 'text-amber-300 hover:bg-amber-400 hover:text-slate-950 cursor-pointer'
                  }`}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Primary Studio CTAs */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={openGarage}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400/75 bg-[#0f1328]/90 px-5 py-2.5 font-display text-lg font-extrabold italic tracking-wide text-amber-300 shadow-lg transition-all hover:bg-amber-400 hover:text-slate-950 cursor-pointer whitespace-nowrap sm:py-3 sm:text-xl"
              >
                <Wrench className="h-4 w-4 sm:h-5 sm:w-5" />
                Garagem
              </button>
              <button
                onClick={() => startRace()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-orange-300 bg-gradient-to-r from-orange-500 to-amber-500 px-7 py-2.5 font-display text-xl font-black italic tracking-wider text-slate-950 shadow-[0_0_24px_rgba(249,115,22,0.5)] transition-all hover:scale-[1.02] hover:from-orange-400 hover:to-amber-400 active:scale-95 cursor-pointer whitespace-nowrap sm:flex-none sm:py-3 sm:text-2xl"
              >
                <Play className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
                Correr
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GARAGE MODE — NFS Underground Circular Turntable Showroom */}
      {screen === 'garage' && (() => {
        const bOwned = save.ownedCars[browsedCarId];
        const bSpec = CAR_SPECS[browsedCarId];
        const bStats = computeCarStats(browsedCarId, bOwned ? bOwned.upgrades : createDefaultUpgrades());
        return (
          <>
            <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.5rem,env(safe-area-inset-top))]">
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  onClick={openMenu}
                  className="hud-panel flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Voltar
                </button>
                <div className="hidden items-center gap-2 rounded-lg border border-amber-400/35 bg-[#090c1a]/88 px-3 py-1 sm:flex">
                  <span className="font-display text-base font-extrabold italic leading-none text-white">
                    {bSpec.name}
                  </span>
                  <span className="border-l border-white/15 pl-2 text-[10px] font-bold text-amber-300 tabular-nums">
                    {bStats.hp} cv · {bStats.weight} kg
                  </span>
                  <span className="hidden border-l border-white/15 pl-2 text-[10px] font-medium text-slate-300 md:inline">
                    {garageTab === 'cars' || garageTab === 'paint' || garageTab === 'tuning'
                      ? 'Arraste para girar'
                      : 'Foco na peça · Arraste para girar'}
                  </span>
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  onClick={() => void toggleFullscreen()}
                  title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia horizontal'}
                  className="hud-panel flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <div className="hud-panel rounded-lg px-3 py-1 font-display text-xl font-extrabold italic text-amber-300 tabular-nums">
                  {formatMoney(save.money)}
                </div>
              </div>
            </div>

            {/* Clean Left/Right carousel arrows flanking the round turntable when selecting cars */}
            {garageTab === 'cars' && (
              <div className="pointer-events-none fixed inset-x-0 top-[46%] z-20 flex -translate-y-1/2 items-center justify-between px-[max(0.6rem,env(safe-area-inset-left))] sm:px-5">
                <button
                  onClick={browsePrevCar}
                  aria-label="Carro anterior"
                  title="Carro anterior (←)"
                  className="pointer-events-auto hazard-panel flex h-12 w-10 items-center justify-center rounded-md text-amber-300 shadow-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer sm:h-14 sm:w-12"
                >
                  <ChevronLeft className="h-7 w-7" />
                </button>
                <button
                  onClick={browseNextCar}
                  aria-label="Próximo carro"
                  title="Próximo carro (→)"
                  className="pointer-events-auto hazard-panel flex h-12 w-10 items-center justify-center rounded-md text-amber-300 shadow-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer sm:h-14 sm:w-12"
                >
                  <ChevronRight className="h-7 w-7" />
                </button>
              </div>
            )}

            <GarageDrawer
              save={save}
              browsedCarId={browsedCarId}
              activeTab={garageTab}
              onTabChange={handleGarageTabChange}
              onBrowseCar={browseCar}
              onSelectCar={selectCar}
              onBuyCar={buyCar}
              onUpdateVisual={updateVisual}
              onUpgrade={buyUpgrade}
              onRace={() => startRace()}
            />
          </>
        );
      })()}

      {/* RACING HUD */}
      {screen === 'racing' && (
        <RaceHud
          hud={hud}
          money={save.money}
          hasNitro={activeOwned.upgrades.nitro > 0}
          muted={save.muted}
          isFullscreen={isFullscreen}
          cameraMode={cameraMode}
          onCycleCamera={cycleCamera}
          onToggleFullscreen={() => void toggleFullscreen()}
          onToggleMute={toggleMute}
          onExit={openMenu}
          onThrottleDown={() => engineRef.current?.setThrottleDown()}
          onThrottleUp={() => engineRef.current?.setThrottleUp()}
          onShiftUp={() => engineRef.current?.shiftUp()}
          onShiftDown={() => engineRef.current?.shiftDown()}
          onNitro={() => engineRef.current?.triggerNitro()}
        />
      )}

      {/* RESULTS MODAL */}
      {screen === 'results' && lastResult && (
        <ResultsModal
          result={lastResult}
          onRematch={() => startRace()}
          onGarage={openGarage}
          onNextRival={
            lastResult.rival.tier < RIVALS.length - 1
              ? () => startRace(lastResult.rival.tier + 1)
              : undefined
          }
        />
      )}
    </div>
  );
}

export default App;
