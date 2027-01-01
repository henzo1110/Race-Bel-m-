import { Camera, ChevronUp, ChevronDown, Flame, ChevronsUp, Volume2, VolumeX, Home, Maximize2, Minimize2 } from 'lucide-react';
import { formatMoney, formatTime } from '../game/catalog';
import { CameraMode, RaceHudSnapshot } from '../game/types';

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: '3/4',
  side: 'Lateral',
  hood: 'Capô',
};

interface RaceHudProps {
  hud: RaceHudSnapshot;
  money: number;
  hasNitro: boolean;
  muted: boolean;
  isFullscreen: boolean;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onExit: () => void;
  onThrottleDown: () => void;
  onThrottleUp: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onNitro: () => void;
}

export function RaceHud({
  hud,
  money,
  hasNitro,
  muted,
  isFullscreen,
  cameraMode,
  onCycleCamera,
  onToggleFullscreen,
  onToggleMute,
  onExit,
  onThrottleDown,
  onThrottleUp,
  onShiftUp,
  onShiftDown,
  onNitro,
}: RaceHudProps) {
  const remaining = Math.max(0, Math.round(hud.distance - hud.playerDist));
  const playerPct = Math.min(100, Math.max(0, (hud.playerDist / hud.distance) * 100));
  const rivalPct = Math.min(100, Math.max(0, (hud.rivalDist / hud.distance) * 100));

  const rpmRatio = Math.min(1.06, hud.playerRpm / Math.max(1, hud.playerRedline));
  const segments = 16;
  const activeSegs = Math.round(rpmRatio * segments);

  const inOptimalZone =
    hud.playerRpm / hud.playerRedline >= hud.optimalShiftMin &&
    hud.playerRpm / hud.playerRedline <= hud.optimalShiftMax;
  const overRedline = hud.playerRpm / hud.playerRedline > hud.optimalShiftMax;

  const isStartPhase = hud.phase === 'countdown' || hud.phase === 'green';

  const feedbackColor =
    hud.feedback.kind === 'perfect' || hud.feedback.kind === 'launch_perfect'
      ? 'text-emerald-300'
      : hud.feedback.kind === 'nitro'
      ? 'text-sky-300'
      : hud.feedback.kind === 'false_start' || hud.feedback.kind === 'late'
      ? 'text-red-400'
      : 'text-amber-300';

  return (
    <div className="safe-area-hud pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* TOP BAR (matches screenshot aesthetic: angled bold white numbers directly on sunlit sky!) */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-left: Position + Timer + Distance */}
        <div className="flex items-center gap-4">
          <div className="hud-text-shadow flex items-baseline gap-1 text-white">
            <span className="font-display text-4xl font-extrabold italic leading-none sm:text-5xl tabular-nums">
              {hud.position}º
            </span>
            <span className="font-display text-sm font-bold italic text-white/85">DE 2</span>
          </div>

          <div className="hud-text-shadow flex flex-col">
            <span className="font-display text-2xl font-extrabold italic leading-none text-white sm:text-3xl tabular-nums">
              {formatTime(hud.raceTime)}
            </span>
            <span className="text-[11px] font-bold tracking-wide text-white/90 tabular-nums">
              {remaining} M RESTANTES
            </span>
          </div>
        </div>

        {/* Top-center: Progress rail */}
        <div className="hidden max-w-[280px] flex-1 pt-2 sm:block">
          <div className="relative h-1.5 w-full rounded-full bg-slate-900/45">
            <div
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-sky-400 ring-2 ring-white"
              style={{ left: `${rivalPct}%` }}
              title="Rival"
            />
            <div
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-orange-500 ring-2 ring-white"
              style={{ left: `${playerPct}%` }}
              title="Você"
            />
            <div className="absolute -right-1 top-1/2 h-4 w-2 -translate-y-1/2 rounded-xs bg-white ring-1 ring-slate-900" />
          </div>
        </div>

        {/* Top-right: Wallet & compact icon buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <span className="hud-text-shadow hidden font-display text-xl font-extrabold italic text-amber-300 sm:inline tabular-nums">
            {formatMoney(money)}
          </span>
          <button
            onClick={onCycleCamera}
            title="Trocar câmera (C)"
            className="hud-panel flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-900/80 whitespace-nowrap cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            <span>{CAMERA_LABELS[cameraMode]}</span>
          </button>
          <button
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia horizontal'}
            className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onToggleMute}
            title={muted ? 'Ativar som' : 'Silenciar'}
            className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onExit}
            title="Voltar ao menu"
            className="hud-panel flex h-9 w-9 items-center justify-center rounded-lg text-white transition-colors hover:bg-slate-900/80 cursor-pointer"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* CENTER-UPPER: Pinheirinho (Countdown Tree) + Feedback callout */}
      <div className="mb-auto mt-3 flex flex-col items-center gap-2">
        {isStartPhase && (
          <div className="hazard-panel flex items-center gap-3 rounded-md px-6 py-2 shadow-xl">
            <div className="flex items-center gap-2">
              <div
                className={`h-5 w-5 rounded-full border-2 border-black ${
                  hud.treeStep >= 1 && hud.treeStep <= 3 ? 'bg-amber-400 shadow-[0_0_16px_#fbbf24]' : 'bg-amber-950/80'
                }`}
              />
              <div
                className={`h-5 w-5 rounded-full border-2 border-black ${
                  hud.treeStep >= 2 && hud.treeStep <= 3 ? 'bg-amber-400 shadow-[0_0_16px_#fbbf24]' : 'bg-amber-950/80'
                }`}
              />
              <div
                className={`h-5 w-5 rounded-full border-2 border-black ${
                  hud.treeStep === 3 ? 'bg-amber-400 shadow-[0_0_16px_#fbbf24]' : 'bg-amber-950/80'
                }`}
              />
              <div
                className={`h-6 w-6 rounded-full border-2 border-black ${
                  hud.treeStep === 4 ? 'bg-emerald-400 shadow-[0_0_20px_#34d399]' : 'bg-emerald-950/80'
                }`}
              />
            </div>
            <span
              className={`font-pixel text-sm font-bold tracking-wide sm:text-base ${
                hud.treeStep === 4 ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {hud.treeStep === 4 ? 'VERDE! LARGA!' : 'PREPARE...'}
            </span>
          </div>
        )}

        {hud.feedback.label && (
          <div key={hud.feedback.seq} className="hazard-panel rounded-md px-6 py-1.5 text-center shadow-lg">
            <div className={`font-pixel text-sm font-bold leading-snug sm:text-base ${feedbackColor}`}>
              {hud.feedback.label}
            </div>
            {hud.feedback.sublabel && (
              <div className="mt-0.5 text-[11px] font-semibold text-white/90 tabular-nums">
                {hud.feedback.sublabel}
              </div>
            )}
          </div>
        )}
      </div>

      {/* BOTTOM BAR: Left keyboard guide / Right Speedometer + RPM + Circular Arcade Pedals */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-left: Compact Nitro meter (if installed) + Controls legend */}
        <div className="flex flex-col gap-2">
          {hasNitro && (
            <div className="hud-panel flex w-40 flex-col gap-1 rounded-lg px-3 py-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-sky-300">
                <span className="flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5" /> NITRO
                </span>
                <span className="tabular-nums">{Math.round(hud.nitroCharge * 100)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950/70">
                <div
                  className="h-full bg-sky-400 transition-all duration-75"
                  style={{ width: `${Math.round(hud.nitroCharge * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="hud-panel hidden rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-white/85 sm:block">
            Espaço/W: Largar · Espaço/E/↑: Subir · Q/↓: Reduzir · C: Câmera{hasNitro ? ' · N: Nitro' : ''}
          </div>
        </div>

        {/* Bottom-right: Tachometer + Speed + Gear + Tactile Circular Arcade Controls */}
        <div className="pointer-events-auto flex items-end gap-3 sm:gap-4">
          {/* Speedometer & Segmented Tachometer (matching screenshot style!) */}
          <div className="flex flex-col items-end">
            {/* Optimal shift cue right above RPM */}
            {hud.phase === 'racing' && hud.playerGear < hud.playerTotalGears && (inOptimalZone || overRedline) && (
              <div
                className={`hud-text-shadow mb-0.5 font-display text-sm font-extrabold italic tracking-wide ${
                  overRedline ? 'text-red-400' : 'text-emerald-300'
                }`}
              >
                {overRedline ? 'CORTE! TROQUE!' : 'TROQUE AGORA!'}
              </div>
            )}

            {/* Segmented RPM bar */}
            <div className="mb-1.5 flex items-center gap-1">
              {Array.from({ length: segments }).map((_, i) => {
                const segFrac = (i + 1) / segments;
                const lit = i < activeSegs;
                let color = 'bg-white/25';
                if (lit) {
                  if (segFrac > hud.optimalShiftMax) color = 'bg-red-500';
                  else if (segFrac >= hud.optimalShiftMin) color = 'bg-emerald-400';
                  else color = 'bg-white';
                }
                return (
                  <div
                    key={i}
                    className={`h-3 w-2 -skew-x-12 rounded-[1px] sm:h-3.5 sm:w-2.5 ${color}`}
                  />
                );
              })}
            </div>

            <div className="flex items-end gap-2">
              <div className="hud-text-shadow text-right text-white">
                <div className="font-display text-5xl font-extrabold italic leading-[0.85] sm:text-6xl tabular-nums">
                  {hud.playerSpeedKmh}
                </div>
                <div className="text-[10px] font-bold tracking-widest text-white/85">KM/H</div>
              </div>

              <div
                className={`flex h-12 w-10 flex-col items-center justify-center rounded-md border-2 font-display text-2xl font-extrabold italic leading-none shadow-md ${
                  overRedline
                    ? 'border-red-400 bg-red-600 text-white'
                    : inOptimalZone && hud.playerGear > 0
                    ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                    : 'border-amber-300 bg-orange-500 text-white'
                }`}
              >
                {hud.playerGear === 0 ? 'N' : hud.playerGear}
              </div>
            </div>
          </div>

          {/* Circular Arcade Action Buttons */}
          <div className="flex items-end gap-2.5">
            {hasNitro && (
              <button
                onPointerDown={onNitro}
                disabled={hud.nitroCharge < 0.1 || hud.phase !== 'racing'}
                className={`pedal-btn flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-display text-xs font-extrabold italic text-white shadow-lg sm:h-16 sm:w-16 cursor-pointer ${
                  hud.nitroCharge >= 0.1 && hud.phase === 'racing'
                    ? 'border-sky-300 bg-sky-500/80 hover:bg-sky-500'
                    : 'border-white/25 bg-slate-900/45 text-white/40 cursor-not-allowed'
                }`}
              >
                <Flame className="h-5 w-5" />
                NITRO
              </button>
            )}

            <button
              onPointerDown={onShiftDown}
              disabled={hud.phase !== 'racing' || hud.playerGear <= 1}
              className={`pedal-btn flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-display text-xs font-extrabold italic text-white shadow-lg sm:h-16 sm:w-16 cursor-pointer ${
                hud.phase === 'racing' && hud.playerGear > 1
                  ? 'border-white/60 bg-slate-900/65 hover:bg-slate-800/80'
                  : 'border-white/25 bg-slate-900/35 text-white/45 cursor-not-allowed'
              }`}
            >
              <ChevronDown className="h-5 w-5" />
              RED.
            </button>

            {hud.phase === 'countdown' || hud.phase === 'green' ? (
              <button
                onPointerDown={onThrottleDown}
                onPointerUp={onThrottleUp}
                onPointerLeave={onThrottleUp}
                className={`pedal-btn flex h-20 w-20 flex-col items-center justify-center rounded-full border-4 font-display text-base font-extrabold italic leading-tight text-white shadow-xl sm:h-24 sm:w-24 cursor-pointer ${
                  hud.phase === 'green'
                    ? 'border-emerald-300 bg-emerald-500/95 hover:bg-emerald-500'
                    : 'border-amber-300 bg-amber-600/75 hover:bg-amber-600/90'
                }`}
              >
                <ChevronsUp className="h-7 w-7" />
                {hud.phase === 'green' ? 'LARGAR!' : 'AGUARDE'}
              </button>
            ) : (
              <button
                onPointerDown={onShiftUp}
                disabled={hud.phase !== 'racing' || hud.playerGear >= hud.playerTotalGears}
                className={`pedal-btn flex h-20 w-20 flex-col items-center justify-center rounded-full border-4 font-display text-sm font-extrabold italic leading-tight text-white shadow-xl sm:h-24 sm:w-24 cursor-pointer ${
                  inOptimalZone && hud.playerGear < hud.playerTotalGears
                    ? 'border-emerald-300 bg-emerald-500/90'
                    : overRedline && hud.playerGear < hud.playerTotalGears
                    ? 'border-red-300 bg-red-600/90'
                    : hud.playerGear < hud.playerTotalGears
                    ? 'border-orange-300 bg-orange-500/80 hover:bg-orange-500'
                    : 'border-white/30 bg-slate-900/45 text-white/50 cursor-not-allowed'
                }`}
              >
                <ChevronUp className="h-7 w-7" />
                {hud.playerGear >= hud.playerTotalGears ? 'TOPO' : 'MARCHA +'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
