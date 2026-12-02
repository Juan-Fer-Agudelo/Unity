import * as THREE from 'three';
import {
  createArenaDeckTexture,
  createBastionPlateTexture,
  createContactShadowTexture,
  createJumpPadTexture,
} from './textures';

export interface PlatformSurface {
  type: 'cylinder' | 'box';
  x: number;
  z: number;
  topY: number;
  minY: number;
  radius?: number;
  halfW?: number;
  halfD?: number;
  // Optional ramp along local axis
  isRamp?: boolean;
  rampAxis?: 'x' | 'z';
  rampStartCoord?: number;
  rampEndCoord?: number;
  rampStartY?: number;
  rampEndY?: number;
}

export interface PillarObstacle {
  x: number;
  z: number;
  radius: number;
  height: number;
  baseY: number;
}

export interface JumpPadNode {
  x: number;
  y: number;
  z: number;
  radius: number;
  ringMesh: THREE.Mesh;
}

export interface PlayerRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponPivot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  thrusterLeft: THREE.Mesh;
  thrusterRight: THREE.Mesh;
  shieldAura: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

export interface SolarCoreRig {
  root: THREE.Group;
  crystal: THREE.Mesh;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
}

export interface EnemyDroneRig {
  root: THREE.Group;
  body: THREE.Group;
  gyroRing: THREE.Mesh;
  eyeMesh: THREE.Mesh;
  eyeMaterial: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
}

export function createSentinelPlayer(shadowTex: THREE.CanvasTexture): PlayerRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // Materials with calibrated roughness/metalness contrast
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.72,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.76,
    metalness: 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.34,
    metalness: 0.65,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.1,
  });
  const thrusterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 1. Contact shadow grounded at y=0.02
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // 2 & 3. Articulated Left & Right Legs (bottom-center grounded at y=0)
  const buildLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.85, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.14, 0.45, 10),
      chassisMat
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.42, 0.48),
      armorMat
    );
    boot.position.set(0, -0.64, 0.06);
    boot.castShadow = true;
    legPivot.add(boot);

    const soleTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.08, 0.52),
      accentMat
    );
    soleTrim.position.set(0, -0.81, 0.06);
    legPivot.add(soleTrim);

    return legPivot;
  };

  const leftLeg = buildLeg(-0.32);
  const rightLeg = buildLeg(0.32);
  bodyTilt.add(leftLeg, rightLeg);

  // 4. Pelvis & Waist Core
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.3, 0.34, 8),
    chassisMat
  );
  pelvis.position.y = 0.96;
  pelvis.castShadow = true;
  bodyTilt.add(pelvis);

  // 5. Beveled Armored Chestplate via ExtrudeGeometry
  const chestShape = new THREE.Shape();
  chestShape.moveTo(-0.48, 0);
  chestShape.lineTo(0.48, 0);
  chestShape.lineTo(0.58, 0.64);
  chestShape.lineTo(0.28, 0.88);
  chestShape.lineTo(-0.28, 0.88);
  chestShape.lineTo(-0.58, 0.64);
  chestShape.closePath();

  const chestGeo = new THREE.ExtrudeGeometry(chestShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  chestGeo.center();
  const chestMesh = new THREE.Mesh(chestGeo, armorMat);
  chestMesh.position.set(0, 1.54, 0);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  bodyTilt.add(chestMesh);

  // Chest Energy Reactor Core
  const reactor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16),
    visorMat
  );
  reactor.rotation.x = Math.PI / 2;
  reactor.position.set(0, 1.58, 0.33);
  bodyTilt.add(reactor);

  // 6. Shoulder Pauldrons
  [-0.72, 0.72].forEach((sx) => {
    const pauldron = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.34, 0.54),
      accentMat
    );
    pauldron.position.set(sx, 1.84, 0);
    pauldron.rotation.z = sx < 0 ? 0.18 : -0.18;
    pauldron.castShadow = true;
    bodyTilt.add(pauldron);
  });

  // 7. Helmet & Glowing Visor
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.42, 0.5),
    armorMat
  );
  head.position.set(0, 2.24, 0.02);
  head.castShadow = true;
  bodyTilt.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.14, 0.22),
    visorMat
  );
  visor.position.set(0, 2.25, 0.19);
  bodyTilt.add(visor);

  // 8. Twin Back Ion Thruster Wings
  const buildWing = (sx: number): THREE.Mesh => {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.65, 0.32),
      chassisMat
    );
    wing.position.set(sx, 1.68, -0.42);
    wing.rotation.x = -0.25;
    wing.rotation.z = sx < 0 ? 0.25 : -0.25;
    wing.castShadow = true;
    bodyTilt.add(wing);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.45, 8),
      thrusterMat
    );
    flame.rotation.x = Math.PI;
    flame.position.set(0, -0.48, 0);
    wing.add(flame);
    return flame;
  };

  const thrusterLeft = buildWing(-0.34);
  const thrusterRight = buildWing(0.34);

  // 9. Right-Arm Plasma Cannon Emitter (recoils on shot)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.76, 1.44, 0.16);

  const cannonBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.78),
    chassisMat
  );
  cannonBody.position.z = 0.25;
  cannonBody.castShadow = true;
  weaponPivot.add(cannonBody);

  const cannonBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.45, 10),
    accentMat
  );
  cannonBarrel.rotation.x = Math.PI / 2;
  cannonBarrel.position.z = 0.68;
  weaponPivot.add(cannonBarrel);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0, 0.96);
  weaponPivot.add(muzzlePoint);
  bodyTilt.add(weaponPivot);

  // Subtle dash/invulnerability shield shell
  const shieldAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 20, 16),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      wireframe: true,
      depthWrite: false,
    })
  );
  shieldAura.position.y = 1.25;
  root.add(shieldAura);

  return {
    root,
    bodyTilt,
    leftLeg,
    rightLeg,
    weaponPivot,
    muzzlePoint,
    thrusterLeft,
    thrusterRight,
    shieldAura,
    contactShadow,
  };
}

export function createSolarCore(shadowTex: THREE.CanvasTexture): SolarCoreRig {
  const root = new THREE.Group();

  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.9,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.22,
    metalness: 0.9,
  });

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    crystalMat
  );
  crystal.position.y = 1.1;
  crystal.castShadow = true;
  root.add(crystal);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.045, 8, 24),
    ringMat
  );
  outerRing.position.y = 1.1;
  root.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.54, 0.035, 8, 20),
    ringMat
  );
  innerRing.position.y = 1.1;
  innerRing.rotation.x = Math.PI / 2;
  root.add(innerRing);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  return { root, crystal, outerRing, innerRing };
}

export function createEnemyDrone(
  kind: 'patrol' | 'charger',
  shadowTex: THREE.CanvasTexture
): EnemyDroneRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.25;
  root.add(body);

  const isCharger = kind === 'charger';

  const hullMat = new THREE.MeshStandardMaterial({
    color: isCharger ? 0x3b1224 : 0x1e2536,
    roughness: 0.35,
    metalness: 0.78,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: isCharger ? 0xf97316 : 0xef4444,
    roughness: 0.3,
    metalness: 0.65,
  });

  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: isCharger ? 0xfbbf24 : 0xf43f5e,
    emissive: isCharger ? 0xea580c : 0xe11d48,
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.1,
  });

  // 1. Core armored hull
  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 16, 14),
    hullMat
  );
  hull.castShadow = true;
  body.add(hull);

  // 2. Equatorial gyro ring
  const gyroRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.08, 8, 24),
    trimMat
  );
  gyroRing.rotation.x = Math.PI / 2;
  gyroRing.castShadow = true;
  body.add(gyroRing);

  // 3. Glowing targeting optic
  const eyeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.2, 14),
    eyeMaterial
  );
  eyeMesh.rotation.x = Math.PI / 2;
  eyeMesh.position.z = 0.56;
  body.add(eyeMesh);

  // 4. Twin vertical stabilizer fins
  [-0.78, 0.78].forEach((fx) => {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.95, 0.48),
      hullMat
    );
    fin.position.set(fx, 0.12, -0.08);
    fin.rotation.z = fx < 0 ? 0.22 : -0.22;
    fin.castShadow = true;
    body.add(fin);
  });

  // 5. Underside hover thruster
  const thruster = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.42, 10),
    eyeMaterial
  );
  thruster.rotation.x = Math.PI;
  thruster.position.y = -0.72;
  body.add(thruster);

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  return {
    root,
    body,
    gyroRing,
    eyeMesh,
    eyeMaterial,
    contactShadow,
  };
}

export interface ArenaWorldData {
  group: THREE.Group;
  platforms: PlatformSurface[];
  obstacles: PillarObstacle[];
  jumpPads: JumpPadNode[];
  distantSpires: THREE.InstancedMesh;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

export function createArenaWorld(maxAnisotropy: number): ArenaWorldData {
  const group = new THREE.Group();
  const platforms: PlatformSurface[] = [];
  const obstacles: PillarObstacle[] = [];
  const jumpPads: JumpPadNode[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const deckTex = createArenaDeckTexture(maxAnisotropy);
  const bastionTex = createBastionPlateTexture(maxAnisotropy);
  const jumpPadTex = createJumpPadTexture(maxAnisotropy);
  textures.push(deckTex, bastionTex, jumpPadTex);

  const mainDeckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.58,
    metalness: 0.36,
  });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.8,
  });
  const bastionMat = new THREE.MeshStandardMaterial({
    map: bastionTex,
    roughness: 0.48,
    metalness: 0.45,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.35,
  });
  const glowingEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
  });
  const amberTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.6,
  });

  materials.push(
    mainDeckMat,
    trimSteelMat,
    bastionMat,
    pillarMat,
    glowingEdgeMat,
    amberTrimMat
  );

  // 1. Main Octagonal Citadel Platform (radius 22, topY = 0)
  const mainGeo = new THREE.CylinderGeometry(22, 20.5, 2.4, 8);
  mainGeo.rotateY(Math.PI / 8);
  const mainMesh = new THREE.Mesh(mainGeo, mainDeckMat);
  mainMesh.position.y = -1.2;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);
  geometries.push(mainGeo);

  // Under-deck structural ring
  const subRingGeo = new THREE.CylinderGeometry(22.4, 18.0, 0.5, 8);
  subRingGeo.rotateY(Math.PI / 8);
  const subRingMesh = new THREE.Mesh(subRingGeo, trimSteelMat);
  subRingMesh.position.y = -0.35;
  group.add(subRingMesh);
  geometries.push(subRingGeo);

  platforms.push({
    type: 'cylinder',
    x: 0,
    z: 0,
    topY: 0,
    minY: -3,
    radius: 21.3,
  });

  // 2. Central Raised Energy Dais (radius 5.2, topY = 0.45)
  const daisGeo = new THREE.CylinderGeometry(5.2, 6.0, 0.45, 8);
  daisGeo.rotateY(Math.PI / 8);
  const daisMesh = new THREE.Mesh(daisGeo, trimSteelMat);
  daisMesh.position.y = 0.225;
  daisMesh.receiveShadow = true;
  daisMesh.castShadow = true;
  group.add(daisMesh);
  geometries.push(daisGeo);

  const daisRingGeo = new THREE.TorusGeometry(5.15, 0.08, 8, 32);
  daisRingGeo.rotateX(Math.PI / 2);
  const daisRing = new THREE.Mesh(daisRingGeo, amberTrimMat);
  daisRing.position.y = 0.46;
  group.add(daisRing);
  geometries.push(daisRingGeo);

  platforms.push({
    type: 'cylinder',
    x: 0,
    z: 0,
    topY: 0.45,
    minY: 0,
    radius: 5.5,
  });

  // 3. Four Outer Elevated Bastions (y = 2.8) + Energy Ramps
  const bastionDist = 17.5;
  const bastionAngles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];

  const rampGeo = new THREE.BoxGeometry(3.2, 0.35, 6.8);
  const bastionGeo = new THREE.BoxGeometry(7.2, 0.9, 7.2);
  const bastionSupportGeo = new THREE.CylinderGeometry(1.1, 1.8, 3.4, 6);
  geometries.push(rampGeo, bastionGeo, bastionSupportGeo);

  // Cardinal bastions aligned cleanly on X and Z axes for accurate AABB physics
  const cardinalBastions = [
    { x: 0, z: -18.5, rampX: 0, rampZ: -12.6, axis: 'z' as const, startZ: -10.0, endZ: -15.2 },
    { x: 0, z: 18.5, rampX: 0, rampZ: 12.6, axis: 'z' as const, startZ: 10.0, endZ: 15.2 },
    { x: -18.5, z: 0, rampX: -12.6, rampZ: 0, axis: 'x' as const, startZ: -10.0, endZ: -15.2 },
    { x: 18.5, z: 0, rampX: 12.6, rampZ: 0, axis: 'x' as const, startZ: 10.0, endZ: 15.2 },
  ];

  void bastionDist;
  void bastionAngles;

  cardinalBastions.forEach((b) => {
    const platMesh = new THREE.Mesh(bastionGeo, bastionMat);
    platMesh.position.set(b.x, 2.35, b.z);
    platMesh.receiveShadow = true;
    platMesh.castShadow = true;
    group.add(platMesh);

    const support = new THREE.Mesh(bastionSupportGeo, trimSteelMat);
    support.position.set(b.x, 0.3, b.z);
    support.castShadow = true;
    group.add(support);

    platforms.push({
      type: 'box',
      x: b.x,
      z: b.z,
      topY: 2.8,
      minY: 1.8,
      halfW: 3.6,
      halfD: 3.6,
    });

    // Inclined Ramp connecting main deck (y=0) to bastion (y=2.8)
    const rampMesh = new THREE.Mesh(rampGeo, trimSteelMat);
    const rampLen = 5.8;
    const angle = Math.atan2(2.8, rampLen);
    rampMesh.position.set(b.rampX, 1.32, b.rampZ);
    if (b.axis === 'z') {
      rampMesh.rotation.x = b.z < 0 ? angle : -angle;
      platforms.push({
        type: 'box',
        x: b.rampX,
        z: b.rampZ,
        topY: 2.8,
        minY: -0.2,
        halfW: 1.75,
        halfD: 3.1,
        isRamp: true,
        rampAxis: 'z',
        rampStartCoord: b.startZ,
        rampEndCoord: b.endZ,
        rampStartY: 0,
        rampEndY: 2.8,
      });
    } else {
      rampMesh.rotation.y = Math.PI / 2;
      rampMesh.rotation.x = b.x < 0 ? angle : -angle;
      platforms.push({
        type: 'box',
        x: b.rampX,
        z: b.rampZ,
        topY: 2.8,
        minY: -0.2,
        halfW: 3.1,
        halfD: 1.75,
        isRamp: true,
        rampAxis: 'x',
        rampStartCoord: b.startZ,
        rampEndCoord: b.endZ,
        rampStartY: 0,
        rampEndY: 2.8,
      });
    }
    rampMesh.receiveShadow = true;
    rampMesh.castShadow = true;
    group.add(rampMesh);
  });

  // 4. Four Architectural Monolith Pillars (cover & depth)
  const pillarGeo = new THREE.CylinderGeometry(1.05, 1.25, 4.4, 6);
  const pillarCapGeo = new THREE.CylinderGeometry(1.3, 1.15, 0.36, 6);
  const pillarTrimGeo = new THREE.TorusGeometry(1.18, 0.05, 6, 12);
  pillarTrimGeo.rotateX(Math.PI / 2);
  geometries.push(pillarGeo, pillarCapGeo, pillarTrimGeo);

  const pillarCoords = [
    { x: 9.2, z: 9.2 },
    { x: -9.2, z: 9.2 },
    { x: 9.2, z: -9.2 },
    { x: -9.2, z: -9.2 },
  ];

  pillarCoords.forEach((p) => {
    const col = new THREE.Mesh(pillarGeo, pillarMat);
    col.position.set(p.x, 2.2, p.z);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);

    const cap = new THREE.Mesh(pillarCapGeo, trimSteelMat);
    cap.position.set(p.x, 4.5, p.z);
    cap.castShadow = true;
    group.add(cap);

    const trim = new THREE.Mesh(pillarTrimGeo, glowingEdgeMat);
    trim.position.set(p.x, 3.6, p.z);
    group.add(trim);

    obstacles.push({
      x: p.x,
      z: p.z,
      radius: 1.25,
      height: 4.65,
      baseY: 0,
    });
  });

  // 5. Four Jump Pads ("Impulsores") on diagonal sectors
  const padGeo = new THREE.CylinderGeometry(1.45, 1.6, 0.16, 16);
  const padRingGeo = new THREE.PlaneGeometry(3.2, 3.2);
  padRingGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    map: jumpPadTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  geometries.push(padGeo, padRingGeo);
  materials.push(padMat);

  const padCoords = [
    { x: 13.5, z: 13.5 },
    { x: -13.5, z: 13.5 },
    { x: 13.5, z: -13.5 },
    { x: -13.5, z: -13.5 },
  ];

  padCoords.forEach((pc) => {
    const base = new THREE.Mesh(padGeo, trimSteelMat);
    base.position.set(pc.x, 0.08, pc.z);
    base.receiveShadow = true;
    group.add(base);

    const ringMesh = new THREE.Mesh(padRingGeo, padMat);
    ringMesh.position.set(pc.x, 0.19, pc.z);
    group.add(ringMesh);

    jumpPads.push({
      x: pc.x,
      y: 0.18,
      z: pc.z,
      radius: 1.55,
      ringMesh,
    });
  });

  // 6. Distant Abyssal Canyon Spires (InstancedMesh) so perimeter fades naturally into fog
  const spireCount = 56;
  const spireGeo = new THREE.CylinderGeometry(1.4, 3.2, 26, 6);
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x172033,
    roughness: 0.85,
    metalness: 0.15,
  });
  geometries.push(spireGeo);
  materials.push(spireMat);

  const distantSpires = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < spireCount; i++) {
    const angle = (i / spireCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const dist = 36 + (i % 3) * 18 + Math.random() * 14;
    const scaleY = 0.7 + Math.random() * 1.6;
    const scaleXZ = 0.8 + Math.random() * 1.4;

    dummy.position.set(
      Math.cos(angle) * dist,
      -12 + Math.random() * 7,
      Math.sin(angle) * dist
    );
    dummy.rotation.set(
      (Math.random() - 0.5) * 0.08,
      Math.random() * Math.PI,
      (Math.random() - 0.5) * 0.08
    );
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    distantSpires.setMatrixAt(i, dummy.matrix);

    const shade = 0.75 + Math.random() * 0.45;
    tint.setRGB(0.11 * shade, 0.16 * shade, 0.26 * shade);
    distantSpires.setColorAt(i, tint);
  }
  distantSpires.instanceMatrix.needsUpdate = true;
  if (distantSpires.instanceColor) {
    distantSpires.instanceColor.needsUpdate = true;
  }
  distantSpires.computeBoundingSphere();
  group.add(distantSpires);

  return {
    group,
    platforms,
    obstacles,
    jumpPads,
    distantSpires,
    disposables: {
      geometries,
      materials,
      textures,
    },
  };
}
