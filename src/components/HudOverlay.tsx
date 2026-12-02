import { Code2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { GameHudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: GameHudSnapshot;
  muted: boolean;
  onStartGame: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onOpenUnityExport: () => void;
}

export function HudOverlay({
  hud,
  muted,
  onStartGame,
  onTogglePause,
  onToggleMute,
  onOpenUnityExport,
}: HudOverlayProps) {
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const dashPct = Math.round(hud.dashCooldownRatio * 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Context lost fallback */}
      {hud.contextLost && (
        <div className="pointer-events-auto mx-auto rounded-lg border border-amber-500/40 bg-[#0b1220]/95 px-4 py-3 text-sm text-amber-200">
          El contexto WebGL se suspendió temporalmente. Restaurando escena 3D...
        </div>
      )}

      {/* Top HUD Bar during active gameplay / pause */}
      {hud.status !== 'title' && (
        <div className="flex items-start justify-between gap-4">
          {/* Left: Vital Combat Telemetry */}
          <div className="pointer-events-auto flex flex-col gap-2.5 rounded-xl border border-slate-700/60 bg-[#0b1220]/90 px-4 py-3 shadow-lg">
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="font-display text-sm font-semibold tracking-wide text-amber-400">
                Oleada {hud.wave}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="tabular-nums">
                Enemigos: <strong className="text-slate-100">{hud.enemiesRemaining}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="tabular-nums">
                Núcleos: <strong className="text-amber-300">{hud.coresCollected}</strong>
              </span>
            </div>

            <div className="flex items-center gap-4">
              {/* Shield Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-400">Escudo</span>
                  <span className="font-display font-semibold tabular-nums text-slate-100">
                    {hud.health}/{hud.maxHealth}
                  </span>
                </div>
                <div className="h-2 w-36 overflow-hidden rounded-sm bg-slate-800 sm:w-44">
                  <div
                    className={`h-full transition-all duration-150 ${
                      healthPct > 35 ? 'bg-sky-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${healthPct}%` }}
                  />
                </div>
              </div>

              {/* Dash Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">Dash</span>
                  <span className="font-display font-semibold tabular-nums text-sky-300">
                    {dashPct}%
                  </span>
                </div>
                <div className="h-2 w-20 overflow-hidden rounded-sm bg-slate-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-100"
                    style={{ width: `${dashPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Score & Essential Controls */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            <div className="rounded-xl border border-slate-700/60 bg-[#0b1220]/90 px-4 py-2.5 text-right shadow-lg">
              <div className="flex items-center justify-end gap-2 text-xs text-slate-400">
                <span>Puntuación</span>
                {hud.combo > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-display font-semibold text-amber-400 tabular-nums">
                      Combo x{hud.combo}
                    </span>
                  </>
                )}
              </div>
              <div className="font-display text-2xl font-bold leading-tight tabular-nums text-slate-50">
                {hud.score.toLocaleString('es-ES')}
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/60 bg-[#0b1220]/90 p-1.5 shadow-lg">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                title={muted ? 'Activar sonido' : 'Silenciar sonido'}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={hud.status === 'paused' ? 'Reanudar partida' : 'Pausar partida'}
                title="Pausar (P)"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {hud.status === 'paused' ? (
                  <Play className="h-4 w-4" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenUnityExport}
                className="flex h-10 items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <Code2 className="h-4 w-4 text-amber-400" />
                <span>Scripts Unity</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wave Transition Banner */}
      {hud.status === 'playing' && hud.waveBannerText && (
        <div className="pointer-events-none self-center rounded-xl border border-amber-500/35 bg-[#0b1220]/92 px-6 py-2.5 text-center shadow-lg">
          <div className="font-display text-2xl font-bold tracking-wide text-amber-400">
            {hud.waveBannerText}
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.status === 'title' && (
        <div className="flex flex-1 flex-col items-center justify-between py-4">
          <div className="pointer-events-auto flex w-full max-w-5xl items-center justify-between gap-8 rounded-xl border border-slate-700/50 bg-[#0b1220]/90 px-6 py-3">
            <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              Núcleo Solaris
            </span>
            <div className="hidden sm:flex items-center gap-4 text-xs text-slate-400">
              <span>Acción 3D WebGL</span>
              <span aria-hidden="true">·</span>
              <span>Motor físico Unity</span>
              <span aria-hidden="true">·</span>
              <span>Exportación C#</span>
            </div>
            <button
              type="button"
              onClick={onOpenUnityExport}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Code2 className="h-4 w-4 text-amber-400" />
              <span>Exportar Unity C#</span>
            </button>
          </div>

          <div className="pointer-events-auto my-auto max-w-xl rounded-2xl border border-slate-700/60 bg-[#0b1220]/90 p-7 text-center shadow-2xl">
            <p className="text-xs font-medium text-amber-400">
              Prototipo 3D interactivo + Proyecto C# para Unity
            </p>
            <h1 className="font-display mt-2 text-balance text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Núcleo Solaris
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              Pilota la Unidad Centinela sobre la ciudadela orbital, recolecta núcleos solares,
              esquiva centinelas hostiles y exporta los scripts C# listos para Unity.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStartGame}
                className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Iniciar partida</span>
              </button>
              <button
                type="button"
                onClick={onOpenUnityExport}
                className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-slate-600 bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <Code2 className="h-4 w-4 text-sky-400" />
                <span>Ver scripts C#</span>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-slate-800 pt-4 text-xs text-slate-400">
              <span>WASD / Flechas: Mover</span>
              <span aria-hidden="true">·</span>
              <span>Espacio: Doble salto</span>
              <span aria-hidden="true">·</span>
              <span>Shift: Dash</span>
              <span aria-hidden="true">·</span>
              <span>Clic / J: Disparar</span>
            </div>
          </div>

          <div className="h-12" />
        </div>
      )}

      {/* Pause Modal */}
      {hud.status === 'paused' && (
        <div className="pointer-events-auto m-auto w-full max-w-sm rounded-2xl border border-slate-700/70 bg-[#0b1220]/95 p-6 text-center shadow-2xl">
          <h2 className="font-display text-2xl font-bold text-white">Partida en pausa</h2>
          <p className="mt-1.5 text-sm text-slate-400">
            Ajusta las físicas en el panel inferior o exporta el código C# para Unity.
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onTogglePause}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Reanudar</span>
            </button>
            <button
              type="button"
              onClick={onStartGame}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reiniciar partida</span>
            </button>
            <button
              type="button"
              onClick={onOpenUnityExport}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-sky-300 transition-colors hover:bg-slate-800"
            >
              <Code2 className="h-4 w-4" />
              <span>Exportar scripts Unity</span>
            </button>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.status === 'gameover' && (
        <div className="pointer-events-auto m-auto w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0b1220]/95 p-6 text-center shadow-2xl">
          <p className="text-xs font-semibold text-rose-400">Integridad de escudo agotada</p>
          <h2 className="font-display mt-1 text-3xl font-bold text-white">Fin de la misión</h2>

          <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div>
              <div className="text-xs text-slate-400">Puntos</div>
              <div className="font-display mt-0.5 text-lg font-bold tabular-nums text-amber-400">
                {hud.score.toLocaleString('es-ES')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Oleada</div>
              <div className="font-display mt-0.5 text-lg font-bold tabular-nums text-slate-100">
                {hud.wave}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Récord</div>
              <div className="font-display mt-0.5 text-lg font-bold tabular-nums text-sky-300">
                {hud.bestScore.toLocaleString('es-ES')}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartGame}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Jugar de nuevo</span>
            </button>
            <button
              type="button"
              onClick={onOpenUnityExport}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Code2 className="h-4 w-4 text-sky-400" />
              <span>Exportar Unity C#</span>
            </button>
          </div>
        </div>
      )}

      {/* Spacer for bottom dock */}
      <div className="h-14" />
    </div>
  );
}
