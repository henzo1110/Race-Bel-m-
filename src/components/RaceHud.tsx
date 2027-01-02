import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
  Home,
  Maximize2,
  Minimize2,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatMoney, formatScore } from '../game/catalog';
import { ChallengeInvite, RemotePlayerSnapshot, RoomKind } from '../game/multiplayerTypes';
import { CameraMode, DriftHudSnapshot } from '../game/types';

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase_near: '3ª Perto',
  chase_far: '3ª Longe',
  hood: 'Capô',
};

interface RaceHudProps {
  hud: DriftHudSnapshot;
  minimapPath: string;
  money: number;
  hasNitro: boolean;
  muted: boolean;
  isFullscreen: boolean;
  cameraMode: CameraMode;
  localNickname?: string;
  roomInfo?: { code: string; kind: RoomKind } | null;
  roomPlayers?: RemotePlayerSnapshot[];
  incomingChallenge?: ChallengeInvite | null;
  outgoingChallengeTarget?: string | null;
  challengeNotice?: string | null;
  onSendChallenge?: (targetId: string) => void;
  onRespondChallenge?: (challengeId: string, accept: boolean) => void;
  onCopyRoomCode?: () => void;
  onCycleCamera: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onExit: () => void;
  onSteerLeftDown: () => void;
  onSteerLeftUp: () => void;
  onSteerRightDown: () => void;
  onSteerRightUp: () => void;
  onThrottleDown: () => void;
  onThrottleUp: () => void;
  onBrakeDown: () => void;
  onBrakeUp: () => void;
  onHandbrakeDown: () => void;
  onHandbrakeUp: () => void;
  onNitroDown: () => void;
  onNitroUp: () => void;
}

export function RaceHud({
  hud,
  minimapPath,
  money,
  hasNitro,
  muted,
  isFullscreen,
  cameraMode,
  localNickname = 'Você',
  roomInfo,
  roomPlayers = [],
  incomingChallenge,
  outgoingChallengeTarget,
  challengeNotice,
  onSendChallenge,
  onRespondChallenge,
  onCopyRoomCode,
  onCycleCamera,
  onToggleFullscreen,
  onToggleMute,
  onExit,
  onSteerLeftDown,
  onSteerLeftUp,
  onSteerRightDown,
  onSteerRightUp,
  onThrottleDown,
  onThrottleUp,
  onBrakeDown,
  onBrakeUp,
  onHandbrakeDown,
  onHandbrakeUp,
  onNitroDown,
  onNitroUp,
}: RaceHudProps) {
  const isOpenWorld = hud.mode === 'open_world';
  const totalLivePlayer = hud.playerScore + hud.pendingPoints * hud.comboMult;
  const maxDuel = Math.max(100, totalLivePlayer, hud.rivalScore);
  const playerBarPct = Math.min(100, Math.round((totalLivePlayer / maxDuel) * 100));
  const rivalBarPct = Math.min(100, Math.round((hud.rivalScore / maxDuel) * 100));

  const rpmRatio = Math.min(1.06, hud.playerRpm / Math.max(1, hud.playerRedline));
  const segments = 14;
  const activeSegs = Math.round(rpmRatio * segments);

  const feedbackColor =
    hud.feedback.kind === 'tandem' || hud.feedback.kind === 'go'
      ? 'text-emerald-300'
      : hud.feedback.kind === 'clipping' || hud.feedback.kind === 'combo'
      ? 'text-amber-300'
      : hud.feedback.kind === 'nitro'
      ? 'text-sky-300'
      : hud.feedback.kind === 'crash'
      ? 'text-red-400'
      : 'text-white';

  const isCountdown = hud.phase === 'countdown';
  const isWaitingOpponent = hud.phase === 'waiting_opponent';
  const countdownText =
    hud.countdownStep === 1 ? '3' : hud.countdownStep === 2 ? '2' : hud.countdownStep === 3 ? '1' : 'DRIFT!';

  // Combined room leaderboard for Open World
  const leaderboard = isOpenWorld
    ? [
        { id: 'local', nickname: localNickname, score: totalLivePlayer, isLocal: true },
        ...roomPlayers.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          score: Math.round(p.score + p.pendingPoints * p.comboMult),
          isLocal: false,
        })),
      ].sort((a, b) => b.score - a.score)
    : [];

  return (
    <div className="safe-area-hud pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left: Open World Score/Room OR Circuit 1v1 Duel Score */}
        <div className="flex flex-col gap-1.5">
          {isOpenWorld ? (
            <div className="hud-panel pointer-events-auto rounded-md px-3 py-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wide text-sky-300">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {roomInfo?.kind === 'private' ? 'PRIVADA' : 'PÚBLICA'} · {roomInfo?.code ?? 'CIDADE'}
                  </span>
                </div>
                {roomInfo && onCopyRoomCode && (
                  <button
                    onClick={onCopyRoomCode}
                    title="Copiar código da sala"
                    className="flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 hover:bg-white/20 cursor-pointer"
                  >
                    <Copy className="h-2.5 w-2.5" />
                    Copiar
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold text-amber-300">DRIFT NA CIDADE</span>
                  <div className="font-display text-2xl font-extrabold italic leading-none text-white sm:text-3xl tabular-nums">
                    {formatScore(totalLivePlayer)}
                  </div>
                </div>
                <div className="text-right text-[10px] font-semibold text-slate-300">
                  <div>{roomPlayers.length + 1} online</div>
                  <div className="text-amber-300">Max ×{hud.maxCombo}</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="hud-panel rounded-md px-3 py-1.5">
              <div className="flex items-baseline justify-between gap-4">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold tracking-wide text-amber-300">
                    VOCÊ · V{hud.currentLap}/{hud.laps}
                  </span>
                  <span className="font-display text-2xl font-extrabold italic leading-none text-white sm:text-3xl tabular-nums">
                    {formatScore(totalLivePlayer)}
                  </span>
                </div>
                <div className="flex flex-col text-right">
                  <span className="max-w-[110px] truncate text-[10px] font-bold tracking-wide text-sky-300">
                    {hud.opponentName.toUpperCase()}
                  </span>
                  <span className="font-display text-xl font-extrabold italic leading-none text-sky-200 sm:text-2xl tabular-nums">
                    {formatScore(hud.rivalScore)}
                  </span>
                </div>
              </div>
              <div className="mt-1 flex h-1.5 w-full min-w-[170px] overflow-hidden rounded-full bg-slate-900/80 sm:min-w-[210px]">
                <div className="h-full bg-amber-400 transition-[width] duration-100" style={{ width: `${playerBarPct}%` }} />
              </div>
              <div className="mt-0.5 flex h-1 w-full overflow-hidden rounded-full bg-slate-900/80">
                <div className="h-full bg-sky-400 transition-[width] duration-100" style={{ width: `${rivalBarPct}%` }} />
              </div>
            </div>
          )}

          <div className="hud-text-shadow flex items-center gap-3 pl-1 text-xs font-bold text-white/95">
            <span className="tabular-nums">
              ÂNGULO{' '}
              <strong className={`font-display text-lg italic ${hud.isDrifting ? 'text-amber-300' : 'text-white'}`}>
                {hud.driftAngleDeg}°
              </strong>
            </span>
            {hud.isTandem && (
              <span className="font-pixel text-[11px] font-bold text-emerald-300">
                TANDEM ×2 ({hud.tandemDistanceM}m)
              </span>
            )}
          </div>
        </div>

        {/* Top-center: Challenges, Countdown, Waiting, Active Combo & Feedback */}
        <div className="flex flex-col items-center gap-1.5 pt-1">
          {incomingChallenge && onRespondChallenge && (
            <div className="hazard-panel pointer-events-auto flex flex-col items-center gap-2 rounded-md px-4 py-2 text-center shadow-2xl">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Swords className="h-4 w-4" />
                <span>{incomingChallenge.fromNickname} desafiou você para 1v1!</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onRespondChallenge(incomingChallenge.id, true)}
                  className="flex items-center gap-1 rounded bg-emerald-500 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Aceitar ({incomingChallenge.laps}V)
                </button>
                <button
                  onClick={() => onRespondChallenge(incomingChallenge.id, false)}
                  className="flex items-center gap-1 rounded bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Recusar
                </button>
              </div>
            </div>
          )}

          {isOpenWorld && !incomingChallenge && hud.nearbyTarget && onSendChallenge && (
            <button
              onClick={() => onSendChallenge(hud.nearbyTarget!.id)}
              className="hazard-panel pointer-events-auto flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-bold text-amber-300 shadow-lg transition-transform hover:scale-[1.02] cursor-pointer"
            >
              <Swords className="h-3.5 w-3.5 text-orange-400" />
              <span>
                Desafiar <strong>{hud.nearbyTarget.nickname}</strong> 1v1
              </span>
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">E</span>
            </button>
          )}

          {isOpenWorld && outgoingChallengeTarget && !incomingChallenge && (
            <div className="hud-panel rounded-md px-3 py-1 text-[11px] font-semibold text-sky-300">
              Aguardando {outgoingChallengeTarget} aceitar desafio...
            </div>
          )}

          {challengeNotice && (
            <div className="hud-panel rounded-md px-3 py-1 text-[11px] font-semibold text-amber-200">
              {challengeNotice}
            </div>
          )}

          {isCountdown && (
            <div className="hazard-panel rounded-md px-7 py-2 text-center shadow-xl">
              <div className="font-pixel text-2xl font-bold text-amber-300 sm:text-3xl">
                {countdownText}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-white/85">
                {hud.isOnlineBattle ? `Online 1v1 vs ${hud.opponentName}` : 'Batalha lado a lado'} · {hud.laps} voltas
              </div>
            </div>
          )}

          {isWaitingOpponent && (
            <div className="hazard-panel rounded-md px-5 py-2 text-center shadow-xl">
              <div className="font-pixel text-sm font-bold text-amber-300">CHEGADA CONCLUÍDA!</div>
              <div className="mt-0.5 text-[11px] font-semibold text-white/85">
                Aguardando {hud.opponentName} cruzar a linha...
              </div>
            </div>
          )}

          {!isCountdown && !isWaitingOpponent && hud.pendingPoints > 10 && (
            <div className="hazard-panel min-w-[165px] rounded-md px-5 py-1.5 text-center shadow-lg">
              <div className="flex items-baseline justify-center gap-2">
                <span className="font-display text-2xl font-extrabold italic leading-none text-white sm:text-3xl tabular-nums">
                  +{formatScore(hud.pendingPoints)}
                </span>
                <span className="font-pixel text-sm font-bold text-amber-300">
                  ×{hud.comboMult}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
                <div
                  className={`h-full transition-[width] duration-75 ${hud.isTandem ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  style={{ width: `${Math.round(hud.comboTimerNorm * 100)}%` }}
                />
              </div>
            </div>
          )}

          {!isCountdown && !isWaitingOpponent && hud.feedback.label && (
            <div key={hud.feedback.seq} className="hud-panel rounded-md px-4 py-1 text-center">
              <div className={`font-pixel text-xs font-bold leading-snug sm:text-sm ${feedbackColor}`}>
                {hud.feedback.label}
              </div>
              {hud.feedback.sublabel && (
                <div className="text-[10px] font-semibold text-white/85">{hud.feedback.sublabel}</div>
              )}
            </div>
          )}
        </div>

        {/* Top-right: Wallet, Tools, Open-World Room Scoreboard & Minimap */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <span className="hud-text-shadow mr-1 hidden font-display text-lg font-extrabold italic text-amber-300 md:inline tabular-nums">
              {formatMoney(money)}
            </span>
            <button
              onClick={onCycleCamera}
              title="Trocar câmera (C)"
              className="hud-panel flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-bold text-amber-300 transition-colors hover:bg-slate-900/90 whitespace-nowrap cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{CAMERA_LABELS[cameraMode]}</span>
            </button>
            <button
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia horizontal'}
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-slate-900/90 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={onToggleMute}
              title={muted ? 'Ativar som' : 'Silenciar'}
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-slate-900/90 cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={onExit}
              title="Voltar ao menu"
              className="hud-panel flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-slate-900/90 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-start gap-1.5">
            {/* Compact Open-World Room Scoreboard */}
            {isOpenWorld && (
              <div className="hud-panel pointer-events-auto hidden min-w-[165px] max-w-[205px] rounded-md px-2.5 py-1.5 text-[10px] text-white sm:block">
                <div className="mb-1 font-bold tracking-wide text-amber-300 uppercase">Placar da Sala</div>
                <div className="space-y-1">
                  {leaderboard.slice(0, 5).map((row, idx) => (
                    <div key={row.id} className="flex items-center justify-between gap-2">
                      <span className={`truncate font-semibold ${row.isLocal ? 'text-amber-300' : 'text-slate-200'}`}>
                        {idx + 1}. {row.nickname}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-bold tabular-nums text-white">{formatScore(row.score)}</span>
                        {!row.isLocal && onSendChallenge && (
                          <button
                            onClick={() => onSendChallenge(row.id)}
                            title={`Desafiar ${row.nickname} para 1v1`}
                            className="rounded bg-orange-500/85 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 hover:bg-orange-400 cursor-pointer"
                          >
                            1v1
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Live Minimap (City grid in Open World, Track spline in Circuit) */}
            <div className="hud-panel hidden h-[78px] w-[78px] overflow-hidden rounded-md p-1 sm:block">
              <svg viewBox="0 0 100 100" className="h-full w-full">
                {isOpenWorld ? (
                  <>
                    <rect x="6" y="6" width="88" height="88" rx="4" fill="rgba(15,23,42,0.75)" stroke="rgba(148,163,184,0.3)" strokeWidth="1.2" />
                    {/* NE Drift Parking Lot */}
                    <rect x="17" y="17" width="21" height="21" rx="2" fill="rgba(245,158,11,0.18)" stroke="rgba(245,158,11,0.55)" strokeWidth="1" />
                    {/* SW Gymkhana Plaza */}
                    <rect x="62" y="62" width="21" height="21" rx="2" fill="rgba(56,189,248,0.15)" stroke="rgba(56,189,248,0.45)" strokeWidth="1" />
                    {/* Outer Ring & Cross Avenues */}
                    <rect x="17" y="17" width="66" height="66" fill="none" stroke="rgba(148,163,184,0.45)" strokeWidth="3.2" />
                    <line x1="50" y1="7" x2="50" y2="93" stroke="rgba(226,232,240,0.65)" strokeWidth="4.5" />
                    <line x1="7" y1="50" x2="93" y2="50" stroke="rgba(226,232,240,0.65)" strokeWidth="4.5" />
                    <circle cx="50" cy="50" r="7.5" fill="rgba(15,23,42,0.9)" stroke="#f59e0b" strokeWidth="1.6" />
                    {hud.remoteMapDots.map((dot) => (
                      <circle
                        key={dot.id}
                        cx={dot.x}
                        cy={dot.y}
                        r="4.2"
                        fill={dot.isDrifting ? '#34d399' : '#38bdf8'}
                        stroke="#0f172a"
                        strokeWidth="1.2"
                      />
                    ))}
                    <circle cx={hud.playerMapX} cy={hud.playerMapY} r="5.2" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                  </>
                ) : (
                  <>
                    <path d={minimapPath} fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="7" strokeLinejoin="round" />
                    <path d={minimapPath} fill="none" stroke="rgba(248,250,252,0.8)" strokeWidth="2.4" strokeLinejoin="round" />
                    <circle cx={hud.rivalMapX} cy={hud.rivalMapY} r="4.8" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
                    <circle cx={hud.playerMapX} cy={hud.playerMapY} r="5.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.6" />
                  </>
                )}
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAR */}
      <div className="flex items-end justify-between gap-2">
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onSteerLeftDown();
              }}
              onPointerUp={onSteerLeftUp}
              onPointerLeave={onSteerLeftUp}
              onPointerCancel={onSteerLeftUp}
              aria-label="Virar à esquerda"
              className="pedal-btn hud-panel flex h-14 w-14 items-center justify-center rounded-xl text-white active:bg-amber-400 active:text-slate-950 sm:h-16 sm:w-16 cursor-pointer touch-none"
            >
              <ChevronLeft className="h-8 w-8" />
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onSteerRightDown();
              }}
              onPointerUp={onSteerRightUp}
              onPointerLeave={onSteerRightUp}
              onPointerCancel={onSteerRightUp}
              aria-label="Virar à direita"
              className="pedal-btn hud-panel flex h-14 w-14 items-center justify-center rounded-xl text-white active:bg-amber-400 active:text-slate-950 sm:h-16 sm:w-16 cursor-pointer touch-none"
            >
              <ChevronRight className="h-8 w-8" />
            </button>
          </div>
          <div className="hud-text-shadow hidden text-[10px] font-semibold text-white/80 md:block">
            A/D Direção · W Acelerar · S Freio · Espaço Freio de mão · Shift Nitro{isOpenWorld ? ' · E Desafiar' : ''}
          </div>
        </div>

        <div className="hidden flex-col items-center sm:flex">
          <div className="hud-text-shadow flex items-baseline gap-2">
            <span className="font-display text-4xl font-extrabold italic leading-none text-white tabular-nums">
              {hud.playerSpeedKmh}
            </span>
            <span className="text-[11px] font-bold text-white/80">KM/H</span>
            <span className="ml-1 font-display text-2xl font-extrabold italic text-amber-300 tabular-nums">
              D{hud.playerGear}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-0.5">
            {Array.from({ length: segments }).map((_, i) => {
              const lit = i < activeSegs;
              const col = i >= segments - 2 ? 'bg-red-500' : i >= segments - 5 ? 'bg-amber-400' : 'bg-emerald-400';
              return (
                <div
                  key={i}
                  className={`h-2 w-3 rounded-[1px] ${lit ? col : 'bg-slate-900/60'}`}
                />
              );
            })}
          </div>
        </div>

        <div className="pointer-events-auto flex items-end gap-2">
          {hasNitro && (
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onNitroDown();
              }}
              onPointerUp={onNitroUp}
              onPointerLeave={onNitroUp}
              onPointerCancel={onNitroUp}
              disabled={hud.nitroCharge < 0.06}
              className={`pedal-btn flex h-12 flex-col items-center justify-center rounded-xl border-2 px-3 font-bold transition-colors touch-none ${
                hud.nitroActive
                  ? 'border-sky-300 bg-sky-500 text-slate-950'
                  : hud.nitroCharge >= 0.06
                  ? 'border-sky-400 bg-slate-900/85 text-sky-300 hover:bg-sky-900/80 cursor-pointer'
                  : 'border-slate-700 bg-slate-900/50 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Flame className="h-4 w-4" />
              <span className="text-[9px] tabular-nums">{Math.round(hud.nitroCharge * 100)}%</span>
            </button>
          )}

          <button
            onPointerDown={(e) => {
              e.preventDefault();
              onBrakeDown();
            }}
            onPointerUp={onBrakeUp}
            onPointerLeave={onBrakeUp}
            onPointerCancel={onBrakeUp}
            className="pedal-btn hud-panel flex h-12 w-12 items-center justify-center rounded-xl text-[10px] font-extrabold text-red-300 active:bg-red-500 active:text-white cursor-pointer touch-none"
          >
            RÉ
          </button>

          <button
            onPointerDown={(e) => {
              e.preventDefault();
              onHandbrakeDown();
            }}
            onPointerUp={onHandbrakeUp}
            onPointerLeave={onHandbrakeUp}
            onPointerCancel={onHandbrakeUp}
            className={`pedal-btn flex h-14 w-16 flex-col items-center justify-center rounded-xl border-2 text-[10px] font-extrabold leading-tight sm:h-16 sm:w-20 cursor-pointer touch-none ${
              hud.handbrakeActive
                ? 'border-white bg-amber-400 text-slate-950'
                : 'border-amber-400 bg-amber-500/20 text-amber-300 active:bg-amber-400 active:text-slate-950'
            }`}
          >
            <span>DRIFT</span>
            <span className="text-[8px] font-semibold opacity-80">FREIO</span>
          </button>

          <button
            onPointerDown={(e) => {
              e.preventDefault();
              onThrottleDown();
            }}
            onPointerUp={onThrottleUp}
            onPointerLeave={onThrottleUp}
            onPointerCancel={onThrottleUp}
            className="pedal-btn flex h-16 w-16 flex-col items-center justify-center rounded-xl border-2 border-emerald-400 bg-emerald-500/85 text-xs font-extrabold text-slate-950 active:bg-emerald-300 sm:h-20 sm:w-20 cursor-pointer touch-none"
          >
            ACEL
          </button>
        </div>
      </div>
    </div>
  );
}
