import { Maximize2, RotateCw } from 'lucide-react';

interface RotateOverlayProps {
  onFullscreenLandscape: () => void;
  onDismiss: () => void;
}

export function RotateOverlay({ onFullscreenLandscape, onDismiss }: RotateOverlayProps) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/92 p-6 text-center text-white">
      <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-orange-500/20 text-orange-400 ring-2 ring-orange-400/50">
        <RotateCw className="h-10 w-10 animate-spin" style={{ animationDuration: '4s' }} />
      </div>

      <h2 className="font-display text-3xl font-extrabold italic tracking-wide text-white">
        VIRE A TELA NA <span className="text-amber-300">HORIZONTAL</span>
      </h2>
      <p className="mt-2 max-w-xs text-sm text-slate-300">
        Este jogo foi feito para ser jogado deitado, com visão completa da reta e dos pedais.
      </p>

      <div className="mt-6 flex flex-col gap-2.5 w-full max-w-xs">
        <button
          onClick={onFullscreenLandscape}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 font-display text-xl font-extrabold italic text-white transition-colors hover:bg-orange-400 cursor-pointer"
        >
          <Maximize2 className="h-5 w-5" />
          Tela Cheia Horizontal
        </button>

        <button
          onClick={onDismiss}
          className="rounded-lg py-2 text-xs font-semibold text-slate-400 transition-colors hover:text-white cursor-pointer"
        >
          Continuar mesmo assim
        </button>
      </div>
    </div>
  );
}
