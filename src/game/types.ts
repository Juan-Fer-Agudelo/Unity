export type GameStatus = 'title' | 'playing' | 'paused' | 'gameover';

export type LightingPreset = 'dusk' | 'eclipse' | 'solar';

export type CameraMode = 'tactical' | 'chase';

export interface UnityPhysicsConfig {
  moveSpeed: number;
  jumpForce: number;
  gravity: number;
  dashImpulse: number;
  fireCooldown: number;
}

export const DEFAULT_PHYSICS_CONFIG: UnityPhysicsConfig = {
  moveSpeed: 12.5,
  jumpForce: 15.0,
  gravity: 34.0,
  dashImpulse: 28.0,
  fireCooldown: 0.16,
};

export interface GameHudSnapshot {
  status: GameStatus;
  score: number;
  bestScore: number;
  wave: number;
  health: number;
  maxHealth: number;
  dashCooldownRatio: number; // 1 = ready, 0 = just used
  coresCollected: number;
  enemiesRemaining: number;
  enemiesEliminated: number;
  combo: number;
  comboTimeLeft: number; // 0 to 1
  waveBannerText: string | null;
  contextLost: boolean;
}
