import { ArrowRight, Globe, Home, RotateCcw, Trophy, Wrench } from 'lucide-react';
import { formatMoney, formatScore, formatTime } from '../game/catalog';
import { DriftResult } from '../game/types';

interface ResultsModalProps {
  result: DriftResult;
  rematchWaiting?: boolean;
  canReturnOpenWorld?: boolean;
  onRematch: () => void;
  onGarage: () => void;
  onMenu?: () => void;
  onReturnOpenWorld?: () => void;
  onNextRival?: () => void;
}

export function ResultsModal({
  result,
  rematchWaiting = false,
  canReturnOpenWorld = false,
  onRematch,
  onGarage,
  onMenu,
  onReturnOpenWorld,
  onNextRival,
}: ResultsModalProps) {
  return (
    <div className="safe-area-hud fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65">
      <div className="hazard-panel garage-scroll max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-lg px-6 py-4 text-white shadow-2xl sm:py-5">
        <div className="flex items-center justify-between border-b border-amber-400/35 pb-3">
          <div>
            <div
              className={`font-pixel text-xl font-bold leading-none sm:text-2xl ${
                result.won ? 'text-emerald-300' : 'text-red-400'
              }`}
            >
              {result.won ? 'VITÓRIA!' : 'DERROTA'}
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {result.opponentDisconnected
                ? `${result.opponentName} desconectou · Vitória por W.O.`
                : `${result.laps} voltas contra ${result.opponentName}${result.isOnline ? ' · Online 1v1' : ''}`}
              {result.isNewRecord ? ' · Novo recorde!' : ''}
            </p>
          </div>
          {result.won && <Trophy className="h-10 w-10 text-amber-300" />}
        </div>

        {/* Comparison grid */}
        <div className="mt-4 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg bg-slate-950/50 p-3">
            <div className="text-[11px] font-semibold text-amber-300">Seus pontos</div>
            <div className="font-display text-3xl font-extrabold italic text-white tabular-nums">
              {formatScore(result.playerScore)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/50 p-3">
            <div className="truncate text-[11px] font-semibold text-sky-300">{result.opponentName}</div>
            <div className="font-display text-3xl font-extrabold italic text-white tabular-nums">
              {formatScore(result.rivalScore)}
            </div>
          </div>
        </div>

        {/* Drift stats breakdown */}
        <div className="mt-3 space-y-1.5 border-y border-white/15 py-3 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-300">Maior combo</span>
            <span className="font-bold text-amber-300 tabular-nums">×{result.maxCombo}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Maior ângulo</span>
            <span className="font-bold text-white tabular-nums">{result.maxAngleDeg}°</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Tempo em tandem</span>
            <span className="font-bold text-emerald-300 tabular-nums">
              {result.tandemSeconds.toFixed(1)}s
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Zonas de clipping</span>
            <span className="font-bold text-white tabular-nums">{result.clippingHits}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Tempo total</span>
            <span className="font-bold text-slate-200 tabular-nums">{formatTime(result.elapsedTime)}</span>
          </div>
        </div>

        {/* Reward breakdown */}
        <div className="mt-3 space-y-1 text-xs">
          <div className="flex justify-between text-slate-300">
            <span>Prêmio da batalha</span>
            <span className="tabular-nums">{formatMoney(result.baseReward)}</span>
          </div>
          {result.bonusTandem > 0 && (
            <div className="flex justify-between text-emerald-300">
              <span>Bônus tandem</span>
              <span className="tabular-nums">+{formatMoney(result.bonusTandem)}</span>
            </div>
          )}
          {result.bonusCombo > 0 && (
            <div className="flex justify-between text-emerald-300">
              <span>Bônus combo máximo</span>
              <span className="tabular-nums">+{formatMoney(result.bonusCombo)}</span>
            </div>
          )}
          {result.bonusRecord > 0 && (
            <div className="flex justify-between text-amber-300">
              <span>Bônus novo recorde</span>
              <span className="tabular-nums">+{formatMoney(result.bonusRecord)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-white/15 pt-1.5 font-display text-xl font-extrabold italic text-amber-300">
            <span>TOTAL GANHO</span>
            <span className="tabular-nums">+{formatMoney(result.totalReward)}</span>
          </div>
        </div>

        {result.unlockedNextTier && (
          <div className="mt-3 rounded-lg bg-emerald-500/20 px-3 py-2 text-center text-xs font-semibold text-emerald-200">
            Novo rival desbloqueado no campeonato!
          </div>
        )}

        {/* Action buttons */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={onGarage}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/15 px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/25 cursor-pointer"
          >
            <Wrench className="h-4 w-4" />
            Garagem
          </button>
          {!result.opponentDisconnected && (
            <button
              onClick={onRematch}
              disabled={rematchWaiting}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-bold transition-colors ${
                rematchWaiting
                  ? 'bg-amber-500/40 text-amber-200 cursor-wait'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
              }`}
            >
              <RotateCcw className="h-4 w-4" />
              {rematchWaiting ? 'Aguardando...' : 'Revanche'}
            </button>
          )}
          {canReturnOpenWorld && onReturnOpenWorld && (
            <button
              onClick={onReturnOpenWorld}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2.5 font-display text-lg font-extrabold italic text-slate-950 transition-colors hover:bg-sky-400 cursor-pointer"
            >
              <Globe className="h-4 w-4" />
              Voltar ao Mundo Aberto
            </button>
          )}
          {!result.isOnline && result.won && onNextRival && (
            <button
              onClick={onNextRival}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2.5 font-display text-lg font-extrabold italic text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
            >
              Próximo Rival
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          {result.isOnline && !canReturnOpenWorld && onMenu && (
            <button
              onClick={onMenu}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/20 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              Voltar ao Menu
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
