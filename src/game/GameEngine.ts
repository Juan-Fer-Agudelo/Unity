import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundFX } from './audio';
import {
  ArenaWorldData,
  createArenaWorld,
  createEnemyDrone,
  createSentinelPlayer,
  createSolarCore,
  EnemyDroneRig,
  PlayerRig,
  SolarCoreRig,
} from './models';
import { createContactShadowTexture } from './textures';
import {
  CameraMode,
  DEFAULT_PHYSICS_CONFIG,
  GameHudSnapshot,
  GameStatus,
  LightingPreset,
  UnityPhysicsConfig,
} from './types';

// Pre-allocated scratch math helpers (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _aimPoint = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2(0, 0);
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2);

interface ProjectileEntity {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  fromPlayer: boolean;
}

interface CoreEntity {
  rig: SolarCoreRig;
  pos: THREE.Vector3;
  baseY: number;
  phase: number;
}

interface EnemyEntity {
  id: number;
  kind: 'patrol' | 'charger';
  rig: EnemyDroneRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  fireTimer: number;
  chargeState: 'approach' | 'telegraph' | 'lunge';
  chargeTimer: number;
  chargeDir: THREE.Vector3;
  hitFlash: number;
}

interface ParticleEntity {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface LightingRig {
  key: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  rim: THREE.DirectionalLight;
}

const LIGHTING_PRESETS: Record<
  LightingPreset,
  {
    bg: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimColor: number;
    rimIntensity: number;
  }
> = {
  dusk: {
    bg: 0x0b1220,
    fogDensity: 0.011,
    keyColor: 0xffd29d,
    keyIntensity: 2.3,
    hemiSky: 0x6495ed,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.95,
    rimColor: 0x38bdf8,
    rimIntensity: 1.15,
  },
  eclipse: {
    bg: 0x070913,
    fogDensity: 0.013,
    keyColor: 0xa5b4fc,
    keyIntensity: 1.9,
    hemiSky: 0x4338ca,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.85,
    rimColor: 0xf43f5e,
    rimIntensity: 1.35,
  },
  solar: {
    bg: 0x161421,
    fogDensity: 0.0095,
    keyColor: 0xffedd5,
    keyIntensity: 2.65,
    hemiSky: 0xfbbf24,
    hemiGround: 0x292524,
    hemiIntensity: 1.0,
    rimColor: 0xf97316,
    rimIntensity: 1.25,
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private sound = new SoundFX();

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRenderTarget: THREE.WebGLRenderTarget;
  private lighting: LightingRig;
  private world: ArenaWorldData;
  private shadowTex: THREE.CanvasTexture;
  private playerRig: PlayerRig;

  // Shared geometries & materials for pooled projectiles/particles
  private playerBoltGeo: THREE.SphereGeometry;
  private playerBoltMat: THREE.MeshBasicMaterial;
  private enemyBoltGeo: THREE.SphereGeometry;
  private enemyBoltMat: THREE.MeshBasicMaterial;
  private particleGeo: THREE.BoxGeometry;

  // Loop & lifecycle
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private contextLost = false;

  // Game state
  private status: GameStatus = 'title';
  private physics: UnityPhysicsConfig = { ...DEFAULT_PHYSICS_CONFIG };
  private cameraMode: CameraMode = 'tactical';
  private lightingPreset: LightingPreset = 'dusk';

  private score = 0;
  private bestScore = 0;
  private wave = 1;
  private health = 100;
  private maxHealth = 100;
  private coresCollected = 0;
  private enemiesEliminated = 0;
  private combo = 1;
  private comboTimer = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;
  private wavePendingTimer = 0;

  // Player kinematics
  private playerPos = new THREE.Vector3(0, 0.45, 0);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpsUsed = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private invulnTimer = 0;
  private fireTimer = 0;
  private recoilAmount = 0;
  private stridePhase = 0;
  private cameraShake = 0;
  private cameraPos = new THREE.Vector3(0, 14, 18);
  private cameraLookAt = new THREE.Vector3(0, 1.2, 0);

  // Entities
  private nextEnemyId = 1;
  private enemies: EnemyEntity[] = [];
  private cores: CoreEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private particles: ParticleEntity[] = [];

  // Input state
  private keys: Record<string, boolean> = {};
  private pointerDown = false;
  private hasPointerMoved = false;
  private lastHudEmit = 0;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: () => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: GameHudSnapshot) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    try {
      const savedBest = localStorage.getItem('nucleo_solaris_best');
      if (savedBest) this.bestScore = Number(savedBest) || 0;
    } catch {
      // Ignore storage failures
    }

    // 1. Renderer setup following Three.js skill standard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.2, 240);
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLookAt);

    // 3. Mandatory Studio Environment Reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    // 4. Balanced 3-Point Warm/Cool Lighting Rig
    const key = new THREE.DirectionalLight(0xffd29d, 2.3);
    key.position.set(18, 28, 14);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 70;
    const d = 26;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const hemi = new THREE.HemisphereLight(0x6495ed, 0x1e293b, 0.95);
    hemi.position.set(0, 30, 0);
    this.scene.add(hemi);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rim.position.set(-16, 12, -18);
    this.scene.add(rim);

    this.lighting = { key, hemi, rim };
    this.applyLightingPreset(this.lightingPreset);

    // 5. World & Composite Models
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shadowTex = createContactShadowTexture();
    this.world = createArenaWorld(maxAniso);
    this.scene.add(this.world.group);

    this.playerRig = createSentinelPlayer(this.shadowTex);
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);

    // Shared projectile & particle assets
    this.playerBoltGeo = new THREE.SphereGeometry(0.18, 10, 10);
    this.playerBoltMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.enemyBoltGeo = new THREE.SphereGeometry(0.22, 10, 10);
    this.enemyBoltMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    this.particleGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);

    // Pre-populate showcase cores & drones for live title backdrop
    this.spawnShowcaseEntities();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Event listeners
    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitHudSnapshot(true);
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.emitHudSnapshot(true);
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.addEventListener(
      'pointermove',
      this.handlePointerMoveBound
    );
    this.renderer.domElement.addEventListener(
      'pointerdown',
      this.handlePointerDownBound
    );
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLostBound
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestoredBound
    );

    this.emitHudSnapshot(true);
    this.startLoop();
  }

  private spawnShowcaseEntities(): void {
    this.clearDynamicEntities();
    this.spawnSolarCore(8, 0);
    this.spawnSolarCore(-8, 0);
    this.spawnSolarCore(0, 8);
    this.spawnSolarCore(0, -8);
    this.spawnSolarCore(18.5, 0);
    this.spawnSolarCore(-18.5, 0);
  }

  public startNewGame(): void {
    this.clearDynamicEntities();
    this.status = 'playing';
    this.score = 0;
    this.wave = 1;
    this.health = this.maxHealth;
    this.coresCollected = 0;
    this.enemiesEliminated = 0;
    this.combo = 1;
    this.comboTimer = 0;

    this.playerPos.set(0, 0.46, 0);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.grounded = true;
    this.jumpsUsed = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.invulnTimer = 0.8;
    this.fireTimer = 0;
    this.cameraShake = 0;

    this.spawnWave(1);
    this.sound.playWaveClear();
    this.emitHudSnapshot(true);
  }

  public togglePause(): void {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.keys = {};
      this.pointerDown = false;
      this.emitHudSnapshot(true);
    } else if (this.status === 'paused') {
      this.status = 'playing';
      this.clock.getDelta();
      this.emitHudSnapshot(true);
    }
  }

  public setPhysicsConfig(next: Partial<UnityPhysicsConfig>): void {
    this.physics = { ...this.physics, ...next };
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setLightingPreset(preset: LightingPreset): void {
    this.lightingPreset = preset;
    this.applyLightingPreset(preset);
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  private applyLightingPreset(preset: LightingPreset): void {
    const cfg = LIGHTING_PRESETS[preset];
    this.scene.background = new THREE.Color(cfg.bg);
    this.scene.fog = new THREE.FogExp2(cfg.bg, cfg.fogDensity);
    this.lighting.key.color.setHex(cfg.keyColor);
    this.lighting.key.intensity = cfg.keyIntensity;
    this.lighting.hemi.color.setHex(cfg.hemiSky);
    this.lighting.hemi.groundColor.setHex(cfg.hemiGround);
    this.lighting.hemi.intensity = cfg.hemiIntensity;
    this.lighting.rim.color.setHex(cfg.rimColor);
    this.lighting.rim.intensity = cfg.rimIntensity;
  }

  private clearDynamicEntities(): void {
    this.enemies.forEach((e) => this.scene.remove(e.rig.root));
    this.enemies = [];

    this.cores.forEach((c) => this.scene.remove(c.rig.root));
    this.cores = [];

    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];

    this.particles.forEach((pt) => {
      this.scene.remove(pt.mesh);
      (pt.mesh.material as THREE.Material).dispose();
    });
    this.particles = [];
  }

  private spawnWave(waveNum: number): void {
    this.waveBannerText = `Oleada ${waveNum}`;
    this.waveBannerTimer = 2.4;

    const enemyCount = 3 + waveNum * 2;
    const radius = 15.5;
    for (let i = 0; i < enemyCount; i++) {
      const angle = (i / enemyCount) * Math.PI * 2 + Math.random() * 0.4;
      const sx = Math.cos(angle) * radius;
      const sz = Math.sin(angle) * radius;
      const kind: 'patrol' | 'charger' =
        waveNum >= 2 && i % 3 === 0 ? 'charger' : 'patrol';
      this.spawnEnemy(sx, sz, kind, waveNum);
    }

    // Ensure at least 6 Solar Cores are scattered including bastions
    const coreTargets = [
      { x: 18.5, z: 0 },
      { x: -18.5, z: 0 },
      { x: 0, z: 18.5 },
      { x: 0, z: -18.5 },
      { x: 8.5, z: 8.5 },
      { x: -8.5, z: -8.5 },
      { x: 8.5, z: -8.5 },
      { x: -8.5, z: 8.5 },
    ];
    coreTargets.forEach((pt) => {
      if (this.cores.length < 8) {
        const existsNear = this.cores.some(
          (c) => Math.hypot(c.pos.x - pt.x, c.pos.z - pt.z) < 2.2
        );
        if (!existsNear) {
          this.spawnSolarCore(pt.x, pt.z);
        }
      }
    });
  }

  private spawnSolarCore(x: number, z: number): void {
    const surfaceY = Math.max(0, this.getGroundHeightAt(x, z, 10));
    const rig = createSolarCore(this.shadowTex);
    rig.root.position.set(x, surfaceY, z);
    this.scene.add(rig.root);
    this.cores.push({
      rig,
      pos: new THREE.Vector3(x, surfaceY, z),
      baseY: surfaceY,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private spawnEnemy(
    x: number,
    z: number,
    kind: 'patrol' | 'charger',
    waveNum: number
  ): void {
    const surfaceY = Math.max(0, this.getGroundHeightAt(x, z, 10));
    const rig = createEnemyDrone(kind, this.shadowTex);
    rig.root.position.set(x, surfaceY, z);
    this.scene.add(rig.root);

    const hp = (kind === 'charger' ? 4 : 3) + Math.floor((waveNum - 1) / 2);
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      rig,
      pos: new THREE.Vector3(x, surfaceY, z),
      vel: new THREE.Vector3(),
      hp,
      maxHp: hp,
      fireTimer: 1.0 + Math.random() * 1.4,
      chargeState: 'approach',
      chargeTimer: 1.5 + Math.random(),
      chargeDir: new THREE.Vector3(0, 0, 1),
      hitFlash: 0,
    });
  }

  private getGroundHeightAt(x: number, z: number, actorY: number): number {
    let highest = -Infinity;
    for (const p of this.world.platforms) {
      if (actorY + 0.65 < p.minY) continue;
      if (p.type === 'cylinder' && p.radius !== undefined) {
        if (x * x + z * z <= p.radius * p.radius) {
          if (p.topY > highest && actorY + 0.8 >= p.topY - 0.6) {
            highest = p.topY;
          }
        }
      } else if (
        p.type === 'box' &&
        p.halfW !== undefined &&
        p.halfD !== undefined
      ) {
        if (Math.abs(x - p.x) <= p.halfW && Math.abs(z - p.z) <= p.halfD) {
          let surfaceY = p.topY;
          if (
            p.isRamp &&
            p.rampStartCoord !== undefined &&
            p.rampEndCoord !== undefined &&
            p.rampStartY !== undefined &&
            p.rampEndY !== undefined
          ) {
            const coord = p.rampAxis === 'z' ? z : x;
            const t = THREE.MathUtils.clamp(
              (coord - p.rampStartCoord) / (p.rampEndCoord - p.rampStartCoord),
              0,
              1
            );
            surfaceY = THREE.MathUtils.lerp(p.rampStartY, p.rampEndY, t);
          }
          if (surfaceY > highest && actorY + 0.9 >= surfaceY - 0.8) {
            highest = surfaceY;
          }
        }
      }
    }
    return highest;
  }

  private resolvePillarCollisions(pos: THREE.Vector3, actorRadius: number): void {
    for (const ob of this.world.obstacles) {
      if (pos.y > ob.baseY + ob.height - 0.2) continue;
      const dx = pos.x - ob.x;
      const dz = pos.z - ob.z;
      const distSq = dx * dx + dz * dz;
      const minDist = ob.radius + actorRadius;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  private triggerJump(): void {
    if (this.status !== 'playing') return;
    if (this.grounded || this.coyoteTimer > 0) {
      this.playerVel.y = this.physics.jumpForce;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpsUsed = 1;
      this.sound.playJump(false);
      this.spawnBurst(this.playerPos.x, this.playerPos.y + 0.15, this.playerPos.z, 0x38bdf8, 6);
    } else if (this.jumpsUsed < 2) {
      this.playerVel.y = this.physics.jumpForce * 0.92;
      this.jumpsUsed = 2;
      this.sound.playJump(true);
      this.spawnBurst(this.playerPos.x, this.playerPos.y + 0.4, this.playerPos.z, 0x7dd3fc, 8);
    }
  }

  private triggerDash(): void {
    if (this.status !== 'playing') return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    this.dashTimer = 0.2;
    this.dashCooldown = 1.15;
    this.invulnTimer = Math.max(this.invulnTimer, 0.3);

    // Dash in movement direction or facing direction
    const moveX =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    const moveZ =
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0);

    if (moveX !== 0 || moveZ !== 0) {
      _vec3A.set(moveX, 0, moveZ).normalize();
    } else {
      _vec3A.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    }

    this.playerVel.x = _vec3A.x * this.physics.dashImpulse;
    this.playerVel.z = _vec3A.z * this.physics.dashImpulse;
    this.playerVel.y = Math.max(this.playerVel.y, 1.5);
    this.sound.playDash();
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0x38bdf8, 12);
  }

  private firePlayerBolt(): void {
    if (this.fireTimer > 0 || this.status !== 'playing') return;
    this.fireTimer = this.physics.fireCooldown;
    this.recoilAmount = 0.26;

    // Determine firing direction
    _vec3A.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw)).normalize();

    this.playerRig.root.updateMatrixWorld(true);
    this.playerRig.muzzlePoint.getWorldPosition(_vec3B);

    const mesh = new THREE.Mesh(this.playerBoltGeo, this.playerBoltMat);
    mesh.position.copy(_vec3B);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: _vec3B.clone(),
      vel: _vec3A.clone().multiplyScalar(36),
      life: 1.35,
      fromPlayer: true,
    });

    this.sound.playLaser();
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const speed = 3 + Math.random() * 7;
      const theta = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * 6;
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(theta) * speed, up, Math.sin(theta) * speed),
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.status !== 'playing') return;
    this.health = Math.max(0, this.health - amount);
    this.invulnTimer = 0.75;
    this.cameraShake = 0.45;
    this.combo = 1;
    this.comboTimer = 0;
    this.sound.playPlayerDamage();
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z, 0xf43f5e, 10);

    if (this.health <= 0) {
      this.status = 'gameover';
      this.keys = {};
      this.pointerDown = false;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          localStorage.setItem('nucleo_solaris_best', String(this.bestScore));
        } catch {
          // Ignore storage error
        }
      }
    }
    this.emitHudSnapshot(true);
  }

  private startLoop(): void {
    this.clock.start();
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      this.update(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private update(dt: number, elapsed: number): void {
    // Animate jump pads gently
    for (const pad of this.world.jumpPads) {
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.08;
      pad.ringMesh.scale.set(pulse, pulse, 1);
    }

    // Animate solar cores in all modes
    for (const c of this.cores) {
      c.rig.crystal.rotation.y += dt * 1.8;
      c.rig.crystal.position.y = 1.1 + Math.sin(elapsed * 2.8 + c.phase) * 0.16;
      c.rig.outerRing.rotation.y += dt * 1.2;
      c.rig.outerRing.rotation.x += dt * 0.7;
      c.rig.innerRing.rotation.z -= dt * 1.5;
    }

    if (this.status === 'title') {
      // Smooth cinematic orbit showcase around the central citadel
      const orbitAngle = elapsed * 0.24;
      _camDesired.set(
        Math.cos(orbitAngle) * 23,
        12.5 + Math.sin(elapsed * 0.5) * 1.5,
        Math.sin(orbitAngle) * 23
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(0, 1.5, 0);

      // Idle hover breathing on mech
      this.playerRig.root.rotation.y = Math.sin(elapsed * 0.6) * 0.35;
      this.playerRig.bodyTilt.position.y = Math.sin(elapsed * 2.5) * 0.04;
      return;
    }

    if (this.status === 'paused' || this.status === 'gameover') {
      this.updateParticles(dt);
      return;
    }

    // Playing state updates
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) {
        this.waveBannerText = null;
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.fireTimer > 0) this.fireTimer = Math.max(0, this.fireTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);

    this.updatePlayer(dt, elapsed);
    this.updateEnemies(dt, elapsed);
    this.updateProjectiles(dt);
    this.updateCores(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    // Wave progression check
    if (this.enemies.length === 0) {
      if (this.wavePendingTimer <= 0) {
        this.wavePendingTimer = 1.4;
        this.sound.playWaveClear();
      } else {
        this.wavePendingTimer -= dt;
        if (this.wavePendingTimer <= 0) {
          this.wave += 1;
          this.health = Math.min(this.maxHealth, this.health + 20);
          this.spawnWave(this.wave);
          this.emitHudSnapshot(true);
        }
      }
    }

    if (elapsed - this.lastHudEmit > 0.08) {
      this.emitHudSnapshot(false);
      this.lastHudEmit = elapsed;
    }
  }

  private updatePlayer(dt: number, elapsed: number): void {
    // 1. Horizontal input
    const moveX =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    const moveZ =
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0);

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
    } else {
      _vec3A.set(moveX, 0, moveZ);
      if (_vec3A.lengthSq() > 0) {
        _vec3A.normalize().multiplyScalar(this.physics.moveSpeed);
      }
      const accel = this.grounded ? 16 : 9;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _vec3A.x, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _vec3A.z, accel, dt);
    }

    // 2. Gravity & Jump integration
    this.playerVel.y -= this.physics.gravity * dt;
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    // Pillar collision
    this.resolvePillarCollisions(this.playerPos, 0.72);

    // Ground / Platform / Ramp collision
    const groundY = this.getGroundHeightAt(
      this.playerPos.x,
      this.playerPos.z,
      this.playerPos.y
    );

    if (groundY > -Infinity && this.playerPos.y <= groundY && this.playerVel.y <= 0.1) {
      this.playerPos.y = groundY;
      this.playerVel.y = 0;
      this.grounded = true;
      this.coyoteTimer = 0.12;
      this.jumpsUsed = 0;
    } else {
      this.grounded = false;
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Jump Pad checks
    for (const pad of this.world.jumpPads) {
      const dist = Math.hypot(this.playerPos.x - pad.x, this.playerPos.z - pad.z);
      if (dist <= pad.radius && Math.abs(this.playerPos.y - pad.y) < 0.7) {
        this.playerVel.y = Math.max(this.playerVel.y, this.physics.jumpForce * 1.48);
        this.grounded = false;
        this.jumpsUsed = 1;
        this.sound.playJumpPad();
        this.spawnBurst(pad.x, pad.y + 0.3, pad.z, 0x38bdf8, 12);
      }
    }

    // Arena fall recovery
    if (this.playerPos.y < -10) {
      this.playerPos.set(0, 3.5, 0);
      this.playerVel.set(0, 0, 0);
      this.damagePlayer(18);
    }

    // 3. Aiming: Cursor raycast onto chest plane, or nearest enemy/move direction
    let targetYaw = this.playerYaw;
    if (this.hasPointerMoved) {
      _aimPlane.constant = -(this.playerPos.y + 1.2);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      if (_raycaster.ray.intersectPlane(_aimPlane, _aimPoint)) {
        const dx = _aimPoint.x - this.playerPos.x;
        const dz = _aimPoint.z - this.playerPos.z;
        if (dx * dx + dz * dz > 0.05) {
          targetYaw = Math.atan2(dx, dz);
        }
      }
    } else if (this.enemies.length > 0 && (this.keys['KeyJ'] || this.keys['KeyF'])) {
      let nearest = this.enemies[0];
      let minDist = Infinity;
      for (const e of this.enemies) {
        const d = e.pos.distanceToSquared(this.playerPos);
        if (d < minDist) {
          minDist = d;
          nearest = e;
        }
      }
      targetYaw = Math.atan2(
        nearest.pos.x - this.playerPos.x,
        nearest.pos.z - this.playerPos.z
      );
    } else if (moveX !== 0 || moveZ !== 0) {
      targetYaw = Math.atan2(moveX, moveZ);
    }

    // Shortest-angle yaw damping
    let diff = targetYaw - this.playerYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.playerYaw += diff * (1 - Math.exp(-18 * dt));

    // 4. Firing check
    if (this.pointerDown || this.keys['KeyJ'] || this.keys['KeyF']) {
      this.firePlayerBolt();
    }

    // 5. Articulated Mech Animations
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.grounded && horizSpeed > 0.6) {
      this.stridePhase += dt * horizSpeed * 1.15;
      this.playerRig.leftLeg.rotation.x = Math.sin(this.stridePhase) * 0.55;
      this.playerRig.rightLeg.rotation.x = -Math.sin(this.stridePhase) * 0.55;
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(
        this.playerRig.leftLeg.rotation.x,
        this.grounded ? 0 : 0.3,
        12,
        dt
      );
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(
        this.playerRig.rightLeg.rotation.x,
        this.grounded ? 0 : -0.25,
        12,
        dt
      );
    }

    // Lean into velocity
    this.playerRig.bodyTilt.rotation.x = THREE.MathUtils.damp(
      this.playerRig.bodyTilt.rotation.x,
      THREE.MathUtils.clamp(horizSpeed * 0.015, 0, 0.25),
      10,
      dt
    );

    // Weapon recoil recovery
    this.recoilAmount = THREE.MathUtils.damp(this.recoilAmount, 0, 18, dt);
    this.playerRig.weaponPivot.position.z = 0.16 - this.recoilAmount;

    // Thruster flame scale
    const flameScale =
      this.dashTimer > 0 ? 2.1 : !this.grounded ? 1.45 : 0.7 + Math.sin(elapsed * 20) * 0.12;
    this.playerRig.thrusterLeft.scale.set(1, flameScale, 1);
    this.playerRig.thrusterRight.scale.set(1, flameScale, 1);

    // Shield aura during dash/invulnerability
    const shieldMat = this.playerRig.shieldAura.material as THREE.MeshBasicMaterial;
    shieldMat.opacity = this.invulnTimer > 0 ? 0.28 + Math.sin(elapsed * 28) * 0.1 : 0;
    this.playerRig.shieldAura.rotation.y += dt * 3;

    // Scale contact shadow with height above ground
    const heightAbove = groundY > -Infinity ? Math.max(0, this.playerPos.y - groundY) : 3;
    const shadowScale = THREE.MathUtils.clamp(1 - heightAbove * 0.14, 0.3, 1);
    this.playerRig.contactShadow.scale.setScalar(shadowScale);
    this.playerRig.contactShadow.position.y =
      groundY > -Infinity ? -(this.playerPos.y - groundY) + 0.02 : -100;
  }

  private updateEnemies(dt: number, elapsed: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      _vec3A.subVectors(this.playerPos, e.pos);
      _vec3A.y = 0;
      const dist = _vec3A.length();
      if (dist > 0.001) _vec3A.divideScalar(dist);

      // Look at player
      const desiredYaw = Math.atan2(_vec3A.x, _vec3A.z);
      e.rig.root.rotation.y = desiredYaw;

      if (e.kind === 'patrol') {
        const preferredDist = 9.5;
        const speed = 4.6 + Math.min(this.wave * 0.35, 3.2);
        if (dist > preferredDist + 1.5) {
          e.vel.x = THREE.MathUtils.damp(e.vel.x, _vec3A.x * speed, 6, dt);
          e.vel.z = THREE.MathUtils.damp(e.vel.z, _vec3A.z * speed, 6, dt);
        } else if (dist < preferredDist - 2.0) {
          e.vel.x = THREE.MathUtils.damp(e.vel.x, -_vec3A.x * speed * 0.7, 6, dt);
          e.vel.z = THREE.MathUtils.damp(e.vel.z, -_vec3A.z * speed * 0.7, 6, dt);
        } else {
          // Strafe orbit
          const strafeSign = e.id % 2 === 0 ? 1 : -1;
          e.vel.x = THREE.MathUtils.damp(e.vel.x, -_vec3A.z * speed * 0.8 * strafeSign, 6, dt);
          e.vel.z = THREE.MathUtils.damp(e.vel.z, _vec3A.x * speed * 0.8 * strafeSign, 6, dt);
        }

        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist < 24) {
          e.fireTimer = Math.max(1.0, 2.2 - this.wave * 0.12);
          const boltMesh = new THREE.Mesh(this.enemyBoltGeo, this.enemyBoltMat);
          const spawnPos = e.pos.clone().add(new THREE.Vector3(0, 1.25, 0));
          boltMesh.position.copy(spawnPos);
          this.scene.add(boltMesh);

          const dir = new THREE.Vector3()
            .subVectors(
              _vec3B.set(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z),
              spawnPos
            )
            .normalize();

          this.projectiles.push({
            mesh: boltMesh,
            pos: spawnPos,
            vel: dir.multiplyScalar(15 + Math.min(this.wave * 0.8, 6)),
            life: 2.5,
            fromPlayer: false,
          });
        }
      } else {
        // Charger archetype: approach -> telegraph -> lunge
        e.chargeTimer -= dt;
        if (e.chargeState === 'approach') {
          const speed = 5.4;
          e.vel.x = THREE.MathUtils.damp(e.vel.x, _vec3A.x * speed, 6, dt);
          e.vel.z = THREE.MathUtils.damp(e.vel.z, _vec3A.z * speed, 6, dt);
          if (dist < 11 && e.chargeTimer <= 0) {
            e.chargeState = 'telegraph';
            e.chargeTimer = 0.55;
            e.chargeDir.copy(_vec3A);
            e.vel.set(0, 0, 0);
          }
        } else if (e.chargeState === 'telegraph') {
          e.rig.eyeMaterial.emissiveIntensity = 4.2;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'lunge';
            e.chargeTimer = 0.45;
            e.vel.copy(e.chargeDir).multiplyScalar(22);
          }
        } else {
          if (e.chargeTimer <= 0) {
            e.chargeState = 'approach';
            e.chargeTimer = 1.8;
            e.rig.eyeMaterial.emissiveIntensity = 2.0;
          }
        }
      }

      e.pos.x += e.vel.x * dt;
      e.pos.z += e.vel.z * dt;

      // Keep drones within main arena boundary
      const radial = Math.hypot(e.pos.x, e.pos.z);
      if (radial > 20.2) {
        e.pos.x = (e.pos.x / radial) * 20.2;
        e.pos.z = (e.pos.z / radial) * 20.2;
      }

      this.resolvePillarCollisions(e.pos, 0.85);

      const groundY = Math.max(0, this.getGroundHeightAt(e.pos.x, e.pos.z, e.pos.y + 1));
      e.pos.y = THREE.MathUtils.damp(e.pos.y, groundY, 8, dt);

      e.rig.root.position.copy(e.pos);
      e.rig.body.position.y = 1.25 + Math.sin(elapsed * 3.5 + e.id) * 0.14;
      e.rig.gyroRing.rotation.z += dt * 3.2;

      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.rig.eyeMaterial.emissive.setHex(0xffffff);
      } else {
        e.rig.eyeMaterial.emissive.setHex(e.kind === 'charger' ? 0xea580c : 0xe11d48);
      }

      // Contact collision with player
      if (
        Math.hypot(e.pos.x - this.playerPos.x, e.pos.z - this.playerPos.z) < 1.35 &&
        Math.abs(e.pos.y - this.playerPos.y) < 1.8
      ) {
        this.damagePlayer(15);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      let remove = p.life <= 0;

      // Check obstacle pillars
      if (!remove) {
        for (const ob of this.world.obstacles) {
          if (p.pos.y < ob.baseY + ob.height) {
            const d = Math.hypot(p.pos.x - ob.x, p.pos.z - ob.z);
            if (d < ob.radius + 0.2) {
              remove = true;
              this.spawnBurst(p.pos.x, p.pos.y, p.pos.z, p.fromPlayer ? 0x38bdf8 : 0xf43f5e, 4);
              break;
            }
          }
        }
      }

      if (!remove && p.fromPlayer) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          const dx = p.pos.x - e.pos.x;
          const dy = p.pos.y - (e.pos.y + 1.25);
          const dz = p.pos.z - e.pos.z;
          if (dx * dx + dy * dy + dz * dz < 1.15 * 1.15) {
            remove = true;
            e.hp -= 1;
            e.hitFlash = 0.08;
            this.spawnBurst(p.pos.x, p.pos.y, p.pos.z, 0x38bdf8, 6);

            if (e.hp <= 0) {
              this.scene.remove(e.rig.root);
              this.enemies.splice(j, 1);
              this.enemiesEliminated += 1;
              this.score += 150 * this.combo;
              this.combo = Math.min(5, this.combo + 1);
              this.comboTimer = 4.2;
              this.sound.playDestroyEnemy();
              this.spawnBurst(e.pos.x, e.pos.y + 1.2, e.pos.z, 0xf97316, 14);
              if (Math.random() < 0.45 && this.cores.length < 10) {
                this.spawnSolarCore(e.pos.x, e.pos.z);
              }
            } else {
              this.sound.playHitEnemy();
            }
            this.emitHudSnapshot(true);
            break;
          }
        }
      } else if (!remove && !p.fromPlayer) {
        const dx = p.pos.x - this.playerPos.x;
        const dy = p.pos.y - (this.playerPos.y + 1.1);
        const dz = p.pos.z - this.playerPos.z;
        if (dx * dx + dy * dy + dz * dz < 0.92 * 0.92) {
          remove = true;
          this.damagePlayer(12);
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateCores(dt: number): void {
    void dt;
    for (let i = this.cores.length - 1; i >= 0; i--) {
      const c = this.cores[i];
      const dx = c.pos.x - this.playerPos.x;
      const dz = c.pos.z - this.playerPos.z;
      const dy = Math.abs(c.pos.y - this.playerPos.y);
      if (dx * dx + dz * dz < 1.55 * 1.55 && dy < 2.1) {
        this.scene.remove(c.rig.root);
        this.cores.splice(i, 1);
        this.coresCollected += 1;
        this.combo = Math.min(5, this.combo + 1);
        this.comboTimer = 4.5;
        this.score += 100 * this.combo;
        this.health = Math.min(this.maxHealth, this.health + 12);
        this.sound.playPickup(this.combo);
        this.spawnBurst(c.pos.x, c.pos.y + 1.0, c.pos.z, 0xfbbf24, 10);
        this.emitHudSnapshot(true);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= 18 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += dt * 8;
      pt.mesh.rotation.y += dt * 6;
      const alpha = THREE.MathUtils.clamp(pt.life / pt.maxLife, 0, 1);
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
      pt.mesh.scale.setScalar(alpha);
    }
  }

  private updateCamera(dt: number): void {
    if (this.cameraMode === 'tactical') {
      _camDesired.set(
        this.playerPos.x * 0.72,
        this.playerPos.y + 14.5,
        this.playerPos.z * 0.72 + 16.5
      );
      _camTarget.set(this.playerPos.x * 0.85, this.playerPos.y + 1.1, this.playerPos.z * 0.85);
    } else {
      // Dynamic chase camera slightly behind player's movement / aim
      _camDesired.set(
        this.playerPos.x - Math.sin(this.playerYaw) * 9.5,
        this.playerPos.y + 6.8,
        this.playerPos.z - Math.cos(this.playerYaw) * 9.5 + 3.0
      );
      _camTarget.set(
        this.playerPos.x + Math.sin(this.playerYaw) * 2.5,
        this.playerPos.y + 1.4,
        this.playerPos.z + Math.cos(this.playerYaw) * 2.5
      );
    }

    this.cameraPos.x = THREE.MathUtils.damp(this.cameraPos.x, _camDesired.x, 7.5, dt);
    this.cameraPos.y = THREE.MathUtils.damp(this.cameraPos.y, _camDesired.y, 7.5, dt);
    this.cameraPos.z = THREE.MathUtils.damp(this.cameraPos.z, _camDesired.z, 7.5, dt);

    this.cameraLookAt.x = THREE.MathUtils.damp(this.cameraLookAt.x, _camTarget.x, 10, dt);
    this.cameraLookAt.y = THREE.MathUtils.damp(this.cameraLookAt.y, _camTarget.y, 10, dt);
    this.cameraLookAt.z = THREE.MathUtils.damp(this.cameraLookAt.z, _camTarget.z, 10, dt);

    const shakeOffset =
      this.cameraShake > 0
        ? (Math.random() - 0.5) * this.cameraShake * 0.7
        : 0;

    this.camera.position.set(
      this.cameraPos.x + shakeOffset,
      this.cameraPos.y + shakeOffset * 0.5,
      this.cameraPos.z
    );
    this.camera.lookAt(this.cameraLookAt);

    // Subtle FOV widening during dash
    const targetFov = this.dashTimer > 0 ? 60 : 54;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHudSnapshot(force: boolean): void {
    void force;
    this.onHudUpdate({
      status: this.status,
      score: this.score,
      bestScore: Math.max(this.bestScore, this.score),
      wave: this.wave,
      health: this.health,
      maxHealth: this.maxHealth,
      dashCooldownRatio: 1 - THREE.MathUtils.clamp(this.dashCooldown / 1.15, 0, 1),
      coresCollected: this.coresCollected,
      enemiesRemaining: this.enemies.length,
      enemiesEliminated: this.enemiesEliminated,
      combo: this.combo,
      comboTimeLeft: THREE.MathUtils.clamp(this.comboTimer / 4.5, 0, 1),
      waveBannerText: this.waveBannerText,
      contextLost: this.contextLost,
    });
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (
      document.activeElement &&
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
    ) {
      return;
    }

    this.keys[e.code] = true;

    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
      this.triggerDash();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.status === 'playing' || this.status === 'paused') {
        this.togglePause();
      }
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  private onPointerMove(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.hasPointerMoved = true;
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.onPointerMove(e);
    this.pointerDown = true;
    if (this.status === 'playing') {
      this.firePlayerBolt();
    }
  }

  private onPointerUp(): void {
    this.pointerDown = false;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.removeEventListener(
      'pointermove',
      this.handlePointerMoveBound
    );
    this.renderer.domElement.removeEventListener(
      'pointerdown',
      this.handlePointerDownBound
    );
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLostBound
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestoredBound
    );

    this.clearDynamicEntities();
    this.world.disposables.geometries.forEach((g) => g.dispose());
    this.world.disposables.materials.forEach((m) => m.dispose());
    this.world.disposables.textures.forEach((t) => t.dispose());
    this.shadowTex.dispose();
    this.playerBoltGeo.dispose();
    this.playerBoltMat.dispose();
    this.enemyBoltGeo.dispose();
    this.enemyBoltMat.dispose();
    this.particleGeo.dispose();
    this.envRenderTarget.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
