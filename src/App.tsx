/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomControlDock } from './components/BottomControlDock';
import { HudOverlay } from './components/HudOverlay';
import { UnityExportModal } from './components/UnityExportModal';
import { GameEngine } from './game/GameEngine';
import {
  CameraMode,
  DEFAULT_PHYSICS_CONFIG,
  GameHudSnapshot,
  LightingPreset,
  UnityPhysicsConfig,
} from './game/types';
import { exportUnityProjectZip } from './unity/unityScripts';

const INITIAL_HUD: GameHudSnapshot = {
  status: 'title',
  score: 0,
  bestScore: 0,
  wave: 1,
  health: 100,
  maxHealth: 100,
  dashCooldownRatio: 1,
  coresCollected: 0,
  enemiesRemaining: 0,
  enemiesEliminated: 0,
  combo: 1,
  comboTimeLeft: 0,
  waveBannerText: null,
  contextLost: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [physics, setPhysics] = useState<UnityPhysicsConfig>(DEFAULT_PHYSICS_CONFIG);
  const [cameraMode, setCameraMode] = useState<CameraMode>('tactical');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('dusk');
  const [muted, setMuted] = useState(false);
  const [unityModalOpen, setUnityModalOpen] = useState(false);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new GameEngine(mountEl, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartGame = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handlePhysicsChange = useCallback((patch: Partial<UnityPhysicsConfig>) => {
    setPhysics((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setPhysicsConfig(next);
      return next;
    });
  }, []);

  const handleResetPhysics = useCallback(() => {
    setPhysics(DEFAULT_PHYSICS_CONFIG);
    engineRef.current?.setPhysicsConfig(DEFAULT_PHYSICS_CONFIG);
  }, []);

  const handleCameraModeChange = useCallback((mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleLightingPresetChange = useCallback((preset: LightingPreset) => {
    setLightingPreset(preset);
    engineRef.current?.setLightingPreset(preset);
  }, []);

  const handleOpenUnityModal = useCallback(() => {
    if (hud.status === 'playing') {
      engineRef.current?.togglePause();
    }
    setUnityModalOpen(true);
  }, [hud.status]);

  const handleDownloadUnityZip = useCallback(() => {
    exportUnityProjectZip(physics).catch(() => {});
  }, [physics]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090d16] select-none">
      {/* Isolated WebGL canvas mount */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Escena 3D de Núcleo Solaris"
      />

      {/* Semantic HUD Overlay */}
      <HudOverlay
        hud={hud}
        muted={muted}
        onStartGame={handleStartGame}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onOpenUnityExport={handleOpenUnityModal}
      />

      {/* Collapsible Bottom Control Dock */}
      <BottomControlDock
        physics={physics}
        cameraMode={cameraMode}
        lightingPreset={lightingPreset}
        onPhysicsChange={handlePhysicsChange}
        onResetPhysics={handleResetPhysics}
        onCameraModeChange={handleCameraModeChange}
        onLightingPresetChange={handleLightingPresetChange}
        onOpenUnityModal={handleOpenUnityModal}
        onDownloadUnityZip={handleDownloadUnityZip}
      />

      {/* Unity C# Code Inspector & ZIP Exporter */}
      <UnityExportModal
        open={unityModalOpen}
        physics={physics}
        onClose={() => setUnityModalOpen(false)}
        onDownloadZip={handleDownloadUnityZip}
      />
    </main>
  );
}
