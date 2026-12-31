import { Trophy, RotateCcw, Wrench, ArrowRight } from 'lucide-react';
import { formatMoney, formatTime } from '../game/catalog';
import { RaceResult } from '../game/types';

interface ResultsModalProps {
  result: RaceResult;
  onRematch: () => void;
  onGarage: () => void;
  onNextRival?: () => void;
}

export function ResultsModal({ result, onRematch, onGarage, onNextRival }: ResultsModalProps) {
  return (
    <div className="safe-area-hud fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65">
      <div className="hazard-panel garage-scroll max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-lg px-6 py-4 sm:py-5 text-white shadow-2xl">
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
              {result.distance}m contra {result.rival.name}
              {result.isNewRecord ? ' · Novo recorde pessoal!' : ''}
            </p>
          </div>
          {result.won && <Trophy className="h-10 w-10 text-amber-300" />}
        </div>

        {/* Comparison grid */}
        <div className="mt-4 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg bg-slate-950/50 p-3">
            <div className="text-[11px] font-semibold text-orange-300">Seu tempo</div>
            <div className="font-display text-3xl font-extrabold italic tabular-nums text-white">
              {formatTime(result.playerTime)}s
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/50 p-3">
            <div className="text-[11px] font-semibold text-sky-300">Rival</div>
            <div className="font-display text-3xl font-extrabold italic tabular-nums text-white">
              {formatTime(result.rivalTime)}s
            </div>
          </div>
        </div>

        {/* Performance breakdown */}
        <div className="mt-3 space-y-1.5 border-y border-white/15 py-3 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-300">Tempo de reação</span>
            <span className={`font-bold tabular-nums ${result.falseStart ? 'text-red-400' : 'text-white'}`}>
              {result.falseStart
                ? 'Queimou (+1,0s)'
                : result.reactionTime !== null
                ? `${Math.round(result.reactionTime * 1000)} ms`
                : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Velocidade máxima</span>
            <span className="font-bold tabular-nums text-white">{result.topSpeedKmh} km/h</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Trocas perfeitas</span>
            <span className="font-bold tabular-nums text-emerald-300">
              {result.perfectShifts} / {result.totalShifts}
            </span>
          </div>
        </div>

        {/* Reward breakdown */}
        <div className="mt-3 space-y-1 text-xs">
          <div className="flex justify-between text-slate-300">
            <span>Prêmio da corrida</span>
            <span className="tabular-nums">{formatMoney(result.baseReward)}</span>
          </div>
          {result.bonusLaunch > 0 && (
            <div className="flex justify-between text-emerald-300">
              <span>Bônus largada perfeita</span>
              <span className="tabular-nums">+{formatMoney(result.bonusLaunch)}</span>
            </div>
          )}
          {result.bonusShifts > 0 && (
            <div className="flex justify-between text-emerald-300">
              <span>Bônus trocas perfeitas</span>
              <span className="tabular-nums">+{formatMoney(result.bonusShifts)}</span>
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
          <button
            onClick={onRematch}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-orange-400 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Correr de novo
          </button>
          {result.won && onNextRival && (
            <button
              onClick={onNextRival}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2.5 font-display text-lg font-extrabold italic text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
            >
              Próximo Rival
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
