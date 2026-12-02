import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Code2, Download, RotateCcw } from 'lucide-react';
import {
  CameraMode,
  DEFAULT_PHYSICS_CONFIG,
  LightingPreset,
  UnityPhysicsConfig,
} from '../game/types';

interface BottomControlDockProps {
  physics: UnityPhysicsConfig;
  cameraMode: CameraMode;
  lightingPreset: LightingPreset;
  onPhysicsChange: (next: Partial<UnityPhysicsConfig>) => void;
  onResetPhysics: () => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onLightingPresetChange: (preset: LightingPreset) => void;
  onOpenUnityModal: () => void;
  onDownloadUnityZip: () => void;
}

type DockTab = 'physics' | 'scene' | 'unity';

export function BottomControlDock({
  physics,
  cameraMode,
  lightingPreset,
  onPhysicsChange,
  onResetPhysics,
  onCameraModeChange,
  onLightingPresetChange,
  onOpenUnityModal,
  onDownloadUnityZip,
}: BottomControlDockProps) {
  const [collapsed, setCollapsed] = useState(true);
  const [activeTab, setActiveTab] = useState<DockTab>('physics');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-full -translate-x-1/2 flex-col items-center px-3"
      style={{ maxWidth: 'min(880px, 95vw)' }}
    >
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700/80 bg-[#0b1220]/95 px-3.5 py-1.5 text-xs font-medium text-slate-200 shadow-md transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5 text-amber-400" />
            <span>Inspector Unity y Controles (H)</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
            <span>Ocultar Controles (H)</span>
          </>
        )}
      </button>

      {/* Expandable Bottom Dock */}
      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-2xl border border-slate-700/70 bg-[#0b1220]/95 p-4 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('physics')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'physics'
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Físicas Unity
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('scene')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'scene'
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Escena y Cámara
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('unity')}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'unity'
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Exportar Unity C#
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>WASD Mover</span>
              <span aria-hidden="true">·</span>
              <span>Espacio Saltar</span>
              <span aria-hidden="true">·</span>
              <span>Shift Dash</span>
              <span aria-hidden="true">·</span>
              <span>Clic Disparar</span>
            </div>
          </div>

          {/* Tab 1: Live Unity Physics Sliders */}
          {activeTab === 'physics' && (
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Velocidad</span>
                  <span className="font-mono-code tabular-nums text-amber-300">
                    {physics.moveSpeed.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  type="range"
                  min={7}
                  max={20}
                  step={0.5}
                  value={physics.moveSpeed}
                  onChange={(e) =>
                    onPhysicsChange({ moveSpeed: parseFloat(e.target.value) })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Fuerza de salto</span>
                  <span className="font-mono-code tabular-nums text-amber-300">
                    {physics.jumpForce.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={22}
                  step={0.5}
                  value={physics.jumpForce}
                  onChange={(e) =>
                    onPhysicsChange({ jumpForce: parseFloat(e.target.value) })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Gravedad</span>
                  <span className="font-mono-code tabular-nums text-amber-300">
                    {physics.gravity.toFixed(1)} m/s²
                  </span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={50}
                  step={1}
                  value={physics.gravity}
                  onChange={(e) =>
                    onPhysicsChange({ gravity: parseFloat(e.target.value) })
                  }
                  className="accent-amber-400"
                />
              </label>

              <div className="flex flex-col justify-between gap-2">
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Impulso Dash</span>
                    <span className="font-mono-code tabular-nums text-amber-300">
                      {physics.dashImpulse.toFixed(0)} m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={40}
                    step={1}
                    value={physics.dashImpulse}
                    onChange={(e) =>
                      onPhysicsChange({ dashImpulse: parseFloat(e.target.value) })
                    }
                    className="accent-amber-400"
                  />
                </label>
                {JSON.stringify(physics) !== JSON.stringify(DEFAULT_PHYSICS_CONFIG) && (
                  <button
                    type="button"
                    onClick={onResetPhysics}
                    className="flex items-center justify-center gap-1.5 self-end text-xs text-slate-400 hover:text-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restablecer</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Camera & Lighting Presets */}
          {activeTab === 'scene' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-slate-400">Modo de cámara</span>
                <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => onCameraModeChange('tactical')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${
                      cameraMode === 'tactical'
                        ? 'bg-slate-800 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Táctica orbital
                  </button>
                  <button
                    type="button"
                    onClick={() => onCameraModeChange('chase')}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${
                      cameraMode === 'chase'
                        ? 'bg-slate-800 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Persecución trasera
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-slate-400">Iluminación de arena</span>
                <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                  {(
                    [
                      { id: 'dusk', label: 'Crepúsculo' },
                      { id: 'eclipse', label: 'Eclipse' },
                      { id: 'solar', label: 'Solar' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onLightingPresetChange(item.id)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${
                        lightingPreset === item.id
                          ? 'bg-slate-800 text-amber-400'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Unity C# Export */}
          {activeTab === 'unity' && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-md text-xs leading-relaxed text-slate-300">
                Los parámetros físicos actuales se inyectan directamente en los 5 scripts C#
                (<code className="font-mono-code text-sky-300">PlayerController.cs</code>,{' '}
                <code className="font-mono-code text-sky-300">EnemySentinelAI.cs</code> y
                gestor de oleadas) listos para abrir en Unity.
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenUnityModal}
                  className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
                >
                  <Code2 className="h-4 w-4 text-sky-400" />
                  <span>Inspeccionar código</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadUnityZip}
                  className="flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
                >
                  <Download className="h-4 w-4" />
                  <span>Descargar ZIP Unity</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
