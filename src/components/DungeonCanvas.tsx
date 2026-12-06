import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CardinalFacing, Chicken, EnemyMoveKind, GameState, Point, SurfaceType } from '../game/types';
import { SPELL_DEFINITIONS } from '../game/skills';
import {
  EYE_HEIGHT,
  facingToYaw,
  gridToWorld,
  shortestAngleDelta,
  TILE_WORLD_SIZE,
  WALL_HEIGHT,
  worldToGrid,
  yawToFacing,
} from '../game/firstPerson';
import {
  Chicken3DHandle,
  createChicken3DModel,
  createDungeonTextures,
  createEnemy3DModel,
  createFirstPersonRig,
  createLoot3DModel,
  createShrine3DModel,
  createStairs3DModel,
  createWallSconce3DModel,
  Enemy3DHandle,
} from '../game/models3d';
import {
  getWeaponArchetype,
  getWeaponEnchantment,
  sampleWeaponAttackPose,
  WEAPON_SPECS,
  WeaponArchetype,
} from '../game/weapons';

interface DungeonCanvasProps {
  gameState: GameState;
  activeChicken: Chicken | null;
  paused: boolean;
  turnTriggerRef?: React.MutableRefObject<((deltaSteps: number) => void) | null>;
  onTileClick: (tx: number, ty: number) => void;
  onSyncFacing: (facing: CardinalFacing) => void;
  onHoverTile: (pt: Point | null) => void;
}

// Pre-allocated module-level math helpers (Zero GC inside render loop)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _color = new THREE.Color();
const _projVec = new THREE.Vector3();
const _rayOrigin = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

const MAX_PARTICLES = 140;
const MAX_FLOATING_LABELS = 10;

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  r: number;
  g: number;
  b: number;
  age: number;
  life: number;
}

interface Projectile3D {
  active: boolean;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  color: number;
  bornAt: number;
  duration: number;
}

interface FloatingLabelData {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  text: string;
  color: string;
  isCombo: boolean;
  bornAt: number;
  duration: number;
}

interface DyingEnemyGhost {
  handle: Enemy3DHandle;
  wx: number;
  wz: number;
  bornAt: number;
  duration: number;
}

const SURFACE_STYLES: Record<
  Exclude<SurfaceType, 'none'>,
  { color: number; emissive: number; emissiveIntensity: number; roughness: number; opacity: number; y: number }
> = {
  grass: { color: 0xffffff, emissive: 0x0f3d1e, emissiveIntensity: 0.22, roughness: 0.86, opacity: 0.98, y: 0.021 },
  water: { color: 0xffffff, emissive: 0x0369a1, emissiveIntensity: 0.34, roughness: 0.03, opacity: 0.92, y: 0.025 },
  electrified_water: { color: 0xe0f2fe, emissive: 0xfacc15, emissiveIntensity: 0.95, roughness: 0.03, opacity: 0.95, y: 0.027 },
  oil: { color: 0xffffff, emissive: 0x291507, emissiveIntensity: 0.26, roughness: 0.02, opacity: 0.98, y: 0.023 },
  fire: { color: 0x7f1d1d, emissive: 0xdc2626, emissiveIntensity: 0.72, roughness: 0.52, opacity: 0.88, y: 0.028 },
  ice: { color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.05, opacity: 0.9, y: 0.025 },
  toxic_gas: { color: 0x4ade80, emissive: 0x15803d, emissiveIntensity: 0.65, roughness: 0.82, opacity: 0.5, y: 0.16 },
  steam: { color: 0xe2e8f0, emissive: 0x64748b, emissiveIntensity: 0.3, roughness: 0.9, opacity: 0.44, y: 0.22 },
  bramble: { color: 0xffffff, emissive: 0x1f2908, emissiveIntensity: 0.18, roughness: 0.88, opacity: 0.96, y: 0.024 },
};

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const DungeonCanvas: React.FC<DungeonCanvasProps> = ({
  gameState,
  activeChicken,
  paused,
  turnTriggerRef,
  onTileClick,
  onSyncFacing,
  onHoverTile,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const labelElsRef = useRef<Array<HTMLDivElement | null>>([]);

  const stateRef = useRef(gameState);
  const chickenRef = useRef(activeChicken);
  const pausedRef = useRef(paused);
  const callbacksRef = useRef({ onTileClick, onSyncFacing, onHoverTile });

  stateRef.current = gameState;
  chickenRef.current = activeChicken;
  pausedRef.current = paused;
  callbacksRef.current = { onTileClick, onSyncFacing, onHoverTile };

  const camAnimRef = useRef({
    wx: gameState.hero.x * TILE_WORLD_SIZE,
    wz: gameState.hero.y * TILE_WORLD_SIZE,
    yaw: facingToYaw(gameState.hero.facing),
    targetYaw: facingToYaw(gameState.hero.facing),
    pitch: -0.04,
    targetPitch: -0.04,
    bobPhase: 0,
    trauma: 0,
    swordSwingAt: -10,
    swingArchetype: getWeaponArchetype(gameState.hero.equipment.weapon) as WeaponArchetype,
    swingColor: 0xe2e8f0,
    weaponEquipAt: -10,
    lastWeaponSignature: gameState.hero.equipment.weapon?.id ?? 'none',
    spellCastAt: -10,
    spellColor: 0xef5b25,
    floorTag: `${gameState.seed}-${gameState.floor}`,
  });

  const seenEventsRef = useRef<Set<number>>(new Set());
  const hitFlashUntilRef = useRef<Map<string, number>>(new Map());
  const hoverTileRef = useRef<Point | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  const syncEventsRef = useRef<((gs: GameState) => void) | null>(null);
  useEffect(() => {
    syncEventsRef.current?.(gameState);
    wakeLoopRef.current?.();
  }, [gameState, activeChicken, paused]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const handleContextLost = (ev: Event) => ev.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080a0f);
    scene.fog = new THREE.FogExp2(0x080a0f, 0.034);

    // Mandatory Studio PBR Environment Map on all devices (ensures Damascus steel, gold & obsidian gleam authentically)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.56;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      58
    );
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    // Warm/Cool Studio + Dungeon Torch PBR Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x6d8cff, 0x1b1622, 0.94);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffbe76, 0.84);
    keyLight.position.set(12, 18, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 48;
      const d = 18;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);
    scene.add(keyLight.target);

    const heroTorch = new THREE.PointLight(0xffaa52, 5.6, 27, 1.3);
    camera.add(heroTorch);
    heroTorch.position.set(0.18, 0.14, -0.18);

    const accentLights: THREE.PointLight[] = [];
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xf97316, 0, 11.5, 1.55);
      scene.add(pl);
      accentLights.push(pl);
    }

    // Shared PBR Dungeon Architecture Materials (bound to 8K photorealistic maps upon decode)
    let wallMatRef: THREE.MeshStandardMaterial | null = null;
    let floorMatRef: THREE.MeshStandardMaterial | null = null;
    let ceilingMatRef: THREE.MeshStandardMaterial | null = null;
    let pillarMatRef: THREE.MeshStandardMaterial | null = null;
    let beamMatRef: THREE.MeshStandardMaterial | null = null;

    const textures = createDungeonTextures(renderer, (slot, loadedTex) => {
      if (slot === 'wall') {
        if (wallMatRef) {
          wallMatRef.map = loadedTex;
          wallMatRef.needsUpdate = true;
        }
        if (pillarMatRef) {
          pillarMatRef.map = loadedTex;
          pillarMatRef.needsUpdate = true;
        }
      } else if (slot === 'floor' && floorMatRef) {
        floorMatRef.map = loadedTex;
        floorMatRef.needsUpdate = true;
      } else if (slot === 'ceiling') {
        if (ceilingMatRef) {
          ceilingMatRef.map = loadedTex;
          ceilingMatRef.needsUpdate = true;
        }
        if (beamMatRef) {
          beamMatRef.map = loadedTex;
          beamMatRef.needsUpdate = true;
        }
      }
      wakeLoopRef.current?.();
    });

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wallColor,
      bumpMap: textures.wallBump,
      bumpScale: 0.085,
      roughnessMap: textures.wallRoughness,
      roughness: 0.86,
      metalness: 0.08,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.floorColor,
      bumpMap: textures.floorBump,
      bumpScale: 0.055,
      roughnessMap: textures.floorRoughness,
      roughness: 0.78,
      metalness: 0.1,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ceilingColor,
      bumpMap: textures.wallBump,
      bumpScale: 0.045,
      roughness: 0.9,
      metalness: 0.06,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x7c7a76,
      map: textures.wallColor,
      bumpMap: textures.wallBump,
      bumpScale: 0.06,
      roughnessMap: textures.wallRoughness,
      roughness: 0.76,
      metalness: 0.12,
    });
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x726d66,
      map: textures.ceilingColor,
      bumpMap: textures.wallBump,
      bumpScale: 0.05,
      roughnessMap: textures.wallRoughness,
      roughness: 0.84,
      metalness: 0.1,
    });
    wallMatRef = wallMat;
    floorMatRef = floorMat;
    ceilingMatRef = ceilingMat;
    pillarMatRef = pillarMat;
    beamMatRef = beamMat;

    // First-person weapon & spell catalyst viewmodel rig attached to camera
    const fpRig = createFirstPersonRig(textures, isSoftwareGl);
    fpRig.setWeapon(stateRef.current.hero.equipment.weapon);
    camera.add(fpRig.root);

    const wallGeo = new THREE.BoxGeometry(TILE_WORLD_SIZE, WALL_HEIGHT, TILE_WORLD_SIZE);
    const floorGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE, TILE_WORLD_SIZE);
    floorGeo.rotateX(-Math.PI / 2);
    const ceilingGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE, TILE_WORLD_SIZE);
    ceilingGeo.rotateX(Math.PI / 2);
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, WALL_HEIGHT, 14);
    const beamGeo = new THREE.BoxGeometry(TILE_WORLD_SIZE, 0.24, 0.34);

    const architectureGroup = new THREE.Group();
    scene.add(architectureGroup);

    const propsGroup = new THREE.Group();
    scene.add(propsGroup);

    const surfacesGroup = new THREE.Group();
    scene.add(surfacesGroup);

    const actorsGroup = new THREE.Group();
    scene.add(actorsGroup);

    // Hover & Targeting Highlights
    const hoverRingGeo = new THREE.RingGeometry(0.96, 1.14, 32);
    hoverRingGeo.rotateX(-Math.PI / 2);
    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const hoverRing = new THREE.Mesh(hoverRingGeo, hoverRingMat);
    hoverRing.position.y = 0.032;
    hoverRing.visible = false;
    scene.add(hoverRing);

    const telegraphGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE * 0.88, TILE_WORLD_SIZE * 0.88);
    telegraphGeo.rotateX(-Math.PI / 2);
    const telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const telegraphInst = new THREE.InstancedMesh(telegraphGeo, telegraphMat, 96);
    telegraphInst.frustumCulled = false;
    telegraphInst.count = 0;
    scene.add(telegraphInst);

    const rangeGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE * 0.82, TILE_WORLD_SIZE * 0.82);
    rangeGeo.rotateX(-Math.PI / 2);
    const rangeMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const rangeInst = new THREE.InstancedMesh(rangeGeo, rangeMat, 160);
    rangeInst.frustumCulled = false;
    rangeInst.count = 0;
    scene.add(rangeInst);

    // Pooled 3D Spark / Ember Particle InstancedMesh (Zero GC)
    const particleGeo = new THREE.OctahedronGeometry(0.65, 0);
    const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleInst = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
    particleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    particleInst.frustumCulled = false;
    scene.add(particleInst);

    const particlePool: PooledParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.1,
      r: 1,
      g: 1,
      b: 1,
      age: 0,
      life: 0.5,
    }));
    let particleCursor = 0;

    const spawnBurst3D = (wx: number, wy: number, wz: number, hexColor: string, count: number, speedScale = 1) => {
      _color.set(hexColor);
      for (let i = 0; i < count; i++) {
        const p = particlePool[particleCursor];
        particleCursor = (particleCursor + 1) % MAX_PARTICLES;
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const spd = (2.2 + Math.random() * 3.6) * speedScale;
        p.active = true;
        p.x = wx + (Math.random() - 0.5) * 0.28;
        p.y = wy + (Math.random() - 0.5) * 0.28;
        p.z = wz + (Math.random() - 0.5) * 0.28;
        p.vx = Math.cos(ang) * spd;
        p.vy = 1.6 + Math.random() * 2.9;
        p.vz = Math.sin(ang) * spd;
        p.size = 0.065 + Math.random() * 0.075;
        p.r = i % 3 === 0 ? 1 : _color.r;
        p.g = i % 3 === 0 ? 0.95 : _color.g;
        p.b = i % 3 === 0 ? 0.6 : _color.b;
        p.age = 0;
        p.life = 0.3 + Math.random() * 0.28;
      }
    };

    // Pooled 3D Spell Projectiles
    const projMeshes: THREE.Mesh[] = [];
    const projectiles: Projectile3D[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.17, 1),
        new THREE.MeshBasicMaterial({ color: 0xff7b38 })
      );
      m.visible = false;
      scene.add(m);
      projMeshes.push(m);
      projectiles.push({
        active: false,
        fromX: 0,
        fromY: 0,
        fromZ: 0,
        toX: 0,
        toY: 0,
        toZ: 0,
        color: 0xff7b38,
        bornAt: 0,
        duration: 0.24,
      });
    }

    const floatingLabels: FloatingLabelData[] = Array.from({ length: MAX_FLOATING_LABELS }, () => ({
      active: false,
      wx: 0,
      wy: 0,
      wz: 0,
      text: '',
      color: '#ffffff',
      isCombo: false,
      bornAt: 0,
      duration: 0.9,
    }));
    let labelCursor = 0;

    let floorInstMesh: THREE.InstancedMesh | null = null;
    let wallInstMesh: THREE.InstancedMesh | null = null;
    let floorTileCoords: Point[] = [];
    let wallTileCoords: Point[] = [];
    let sconceList: Array<{ group: THREE.Group; wx: number; wz: number; gx: number; gy: number }> = [];
    let shrineHandle: { group: THREE.Group; helixGroup: THREE.Group; gx: number; gy: number } | null = null;
    let stairsGroup: { group: THREE.Group; gx: number; gy: number } | null = null;

    const raycastTargets: THREE.Object3D[] = [];
    const pickFloorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    pickFloorPlane.userData = { kind: 'ground' };
    scene.add(pickFloorPlane);

    const enemyMap = new Map<
      string,
      {
        handle: Enemy3DHandle;
        wx: number;
        wz: number;
        hitbox: THREE.Mesh;
        lastHp: number;
        attackAt: number;
        attackTargetWx: number;
        attackTargetWz: number;
        lastMoveKind: EnemyMoveKind | null;
      }
    >();
    const dyingGhosts: DyingEnemyGhost[] = [];
    const lootMap = new Map<string, { group: THREE.Group; gx: number; gy: number }>();
    let compEntry: {
      chickenKey: string;
      handle: Chicken3DHandle;
      wx: number;
      wz: number;
      attackAt: number;
      attackTargetWx: number;
      attackTargetWz: number;
    } | null = null;

    // Hyper-Distinct PBR Elemental & Natural Terrain Materials + 3D Surface Micro-Props
    const surfacePlaneGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE * 1.04, TILE_WORLD_SIZE * 1.04);
    surfacePlaneGeo.rotateX(-Math.PI / 2);
    const fireTongueGeo = new THREE.ConeGeometry(0.19, 0.58, 12);
    const fireCoreGeo = new THREE.ConeGeometry(0.1, 0.34, 10);

    // Base-pivoted curved & tapered 3D grass blade ribbon geometry (7 vertices, 5 triangles per blade)
    const grassBladeGeo = new THREE.BufferGeometry();
    grassBladeGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -0.022, 0.0, 0.0,
           0.022, 0.0, 0.0,
          -0.016, 0.36, 0.035,
           0.016, 0.36, 0.035,
          -0.009, 0.72, 0.095,
           0.009, 0.72, 0.095,
           0.0,   1.0,  0.18,
        ],
        3
      )
    );
    grassBladeGeo.setIndex([
      0, 1, 2,
      1, 3, 2,
      2, 3, 4,
      3, 5, 4,
      4, 5, 6,
    ]);
    grassBladeGeo.computeVertexNormals();
    const grassUniforms = { uGrassTime: { value: 0 } };
    const grassBladeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x0a2e14,
      emissiveIntensity: 0.22,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    grassBladeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = grassUniforms.uGrassTime;
      shader.vertexShader =
        'uniform float uGrassTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
#ifdef USE_INSTANCING
float grassSway = sin(uGrassTime * 2.4 + instanceMatrix[3][0] * 1.4 + instanceMatrix[3][2] * 1.1) * position.y * 0.14;
transformed.x += grassSway;
#endif`
        );
    };
    const cloverBudGeo = new THREE.SphereGeometry(0.045, 6, 6);
    const cloverBudMat = new THREE.MeshBasicMaterial({ color: 0xbef264 });

    // 3D Concentric Water Ripple Ring
    const waterRippleGeo = new THREE.RingGeometry(0.26, 0.33, 24);
    waterRippleGeo.rotateX(-Math.PI / 2);
    const waterRippleMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const voltSparkGeo = new THREE.OctahedronGeometry(0.09, 0);
    const voltSparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // 3D Glossy Bubbling Oil/Tar Blister Domes
    const oilBubbleGeo = new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const oilBubbleMat = new THREE.MeshPhysicalMaterial({
      color: 0x1c1226,
      emissive: 0x451a03,
      emissiveIntensity: 0.32,
      roughness: 0.02,
      metalness: 0.68,
      clearcoat: 1.0,
      iridescence: 1.0,
      iridescenceIOR: 1.38,
      iridescenceThicknessRange: [160, 480],
    });

    // 3D Bramble Briar Arch & Ice Crystal Spires
    const brambleArchGeo = new THREE.TorusGeometry(0.42, 0.036, 6, 14, Math.PI);
    const brambleArchMat = new THREE.MeshStandardMaterial({
      color: 0x4d381e,
      emissive: 0x1a2606,
      emissiveIntensity: 0.15,
      roughness: 0.86,
    });
    const iceShardGeo = new THREE.ConeGeometry(0.11, 0.44, 5);
    const iceShardMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    });

    const surfaceMaterials: Record<Exclude<SurfaceType, 'none'>, THREE.MeshPhysicalMaterial> = {} as Record<
      Exclude<SurfaceType, 'none'>,
      THREE.MeshPhysicalMaterial
    >;
    for (const key of Object.keys(SURFACE_STYLES) as Array<Exclude<SurfaceType, 'none'>>) {
      const st = SURFACE_STYLES[key];
      const isLiquid = key === 'water' || key === 'electrified_water' || key === 'oil';
      const albedoMap =
        key === 'water' || key === 'electrified_water'
          ? textures.waterPoolColor
          : key === 'oil'
            ? textures.oilSlickColor
            : key === 'grass'
              ? textures.grassPatchColor
              : key === 'bramble'
                ? textures.bramblePatchColor
                : null;
      const bumpTex = isLiquid ? textures.waterBump : key === 'ice' || key === 'grass' ? textures.floorBump : null;
      surfaceMaterials[key] = new THREE.MeshPhysicalMaterial({
        color: st.color,
        ...(albedoMap ? { map: albedoMap } : {}),
        emissive: st.emissive,
        emissiveIntensity: st.emissiveIntensity,
        ...(bumpTex ? { bumpMap: bumpTex, bumpScale: isLiquid ? 0.028 : 0.02 } : {}),
        roughness: st.roughness,
        metalness: key === 'oil' ? 0.62 : isLiquid || key === 'ice' ? 0.28 : 0.04,
        clearcoat: isLiquid || key === 'ice' ? 1.0 : 0,
        clearcoatRoughness: 0.04,
        iridescence: key === 'oil' ? 1.0 : 0,
        iridescenceIOR: 1.38,
        iridescenceThicknessRange: key === 'oil' ? [140, 480] : [100, 400],
        transparent: true,
        opacity: st.opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
    }
    const fireTongueMat = new THREE.MeshBasicMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const fireCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    let lastSurfaceSignature = '';
    const fireFlames: THREE.Object3D[] = [];
    const waterRipples: THREE.Mesh[] = [];
    const oilBubbles: THREE.Mesh[] = [];
    let grassInstRef: THREE.InstancedMesh | null = null;

    const rebuildFloorArchitecture = (gs: GameState) => {
      while (architectureGroup.children.length > 0) {
        const child = architectureGroup.children[0] as THREE.Mesh;
        architectureGroup.remove(child);
      }
      while (propsGroup.children.length > 0) {
        propsGroup.remove(propsGroup.children[0]);
      }
      sconceList = [];
      shrineHandle = null;
      stairsGroup = null;

      floorTileCoords = [];
      wallTileCoords = [];
      const pillarPositions: Array<{ x: number; z: number }> = [];
      const beamPositions: Array<{ x: number; z: number; rotY: number }> = [];

      for (let y = 0; y < gs.height; y++) {
        for (let x = 0; x < gs.width; x++) {
          const t = gs.tiles[y][x];
          if (t.terrain === 'wall') {
            let touchesOpen = false;
            for (let dy = -1; dy <= 1 && !touchesOpen; dy++) {
              for (let dx = -1; dx <= 1 && !touchesOpen; dx++) {
                const nt = gs.tiles[y + dy]?.[x + dx];
                if (nt && nt.terrain !== 'wall') touchesOpen = true;
              }
            }
            if (touchesOpen) wallTileCoords.push({ x, y });
          } else {
            floorTileCoords.push({ x, y });
            const { wx, wz } = gridToWorld(x, y);

            const nWall = gs.tiles[y - 1]?.[x]?.terrain === 'wall';
            const sWall = gs.tiles[y + 1]?.[x]?.terrain === 'wall';
            const wWall = gs.tiles[y]?.[x - 1]?.terrain === 'wall';
            const eWall = gs.tiles[y]?.[x + 1]?.terrain === 'wall';

            if (nWall && wWall) pillarPositions.push({ x: wx - 1.32, z: wz - 1.32 });
            if (nWall && eWall) pillarPositions.push({ x: wx + 1.32, z: wz - 1.32 });
            if (sWall && wWall) pillarPositions.push({ x: wx - 1.32, z: wz + 1.32 });
            if (sWall && eWall) pillarPositions.push({ x: wx + 1.32, z: wz + 1.32 });

            if ((x + y) % 3 === 0) {
              beamPositions.push({ x: wx, z: wz, rotY: x % 2 === 0 ? 0 : Math.PI / 2 });
            }

            if ((x * 7 + y * 13) % 8 === 0) {
              let sRot: number | null = null;
              let sx = wx;
              let sz = wz;
              const inset = TILE_WORLD_SIZE / 2 - 0.04;
              if (nWall) {
                sz = wz - inset;
                sRot = 0;
              } else if (sWall) {
                sz = wz + inset;
                sRot = Math.PI;
              } else if (wWall) {
                sx = wx - inset;
                sRot = Math.PI / 2;
              } else if (eWall) {
                sx = wx + inset;
                sRot = -Math.PI / 2;
              }
              if (sRot !== null) {
                const sconce = createWallSconce3DModel(textures);
                sconce.position.set(sx, 1.88, sz);
                sconce.rotation.y = sRot;
                propsGroup.add(sconce);
                sconceList.push({ group: sconce, wx: sx, wz: sz, gx: x, gy: y });
              }
            }

            if (t.terrain === 'shrine') {
              const built = createShrine3DModel(textures);
              built.group.position.set(wx, 0, wz);
              const hitbox = new THREE.Mesh(
                new THREE.CylinderGeometry(0.95, 0.95, 2.5, 10),
                new THREE.MeshBasicMaterial({ visible: false })
              );
              hitbox.position.y = 1.25;
              hitbox.userData = { kind: 'tile', gx: x, gy: y };
              built.group.add(hitbox);
              propsGroup.add(built.group);
              shrineHandle = { group: built.group, helixGroup: built.helixGroup, gx: x, gy: y };
            } else if (t.terrain === 'stairs') {
              const stGroup = createStairs3DModel(textures);
              stGroup.position.set(wx, 0, wz);
              const hitbox = new THREE.Mesh(
                new THREE.BoxGeometry(2.2, 0.7, 2.2),
                new THREE.MeshBasicMaterial({ visible: false })
              );
              hitbox.position.y = 0.35;
              hitbox.userData = { kind: 'tile', gx: x, gy: y };
              stGroup.add(hitbox);
              propsGroup.add(stGroup);
              stairsGroup = { group: stGroup, gx: x, gy: y };
            }
          }
        }
      }

      floorInstMesh = new THREE.InstancedMesh(floorGeo, floorMat, Math.max(1, floorTileCoords.length));
      floorInstMesh.receiveShadow = !isSoftwareGl;
      const ceilInstMesh = new THREE.InstancedMesh(ceilingGeo, ceilingMat, Math.max(1, floorTileCoords.length));

      floorTileCoords.forEach((pt, i) => {
        const { wx, wz } = gridToWorld(pt.x, pt.y);
        _pos.set(wx, 0, wz);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        floorInstMesh!.setMatrixAt(i, _mat4);
        floorInstMesh!.setColorAt(i, _color.setHex(0xffffff));

        _pos.set(wx, WALL_HEIGHT, wz);
        _mat4.compose(_pos, _quat, _scale);
        ceilInstMesh.setMatrixAt(i, _mat4);
      });
      floorInstMesh.instanceMatrix.needsUpdate = true;
      if (floorInstMesh.instanceColor) floorInstMesh.instanceColor.needsUpdate = true;
      floorInstMesh.computeBoundingSphere();

      ceilInstMesh.instanceMatrix.needsUpdate = true;
      ceilInstMesh.computeBoundingSphere();

      wallInstMesh = new THREE.InstancedMesh(wallGeo, wallMat, Math.max(1, wallTileCoords.length));
      wallInstMesh.castShadow = !isSoftwareGl;
      wallInstMesh.receiveShadow = !isSoftwareGl;
      wallTileCoords.forEach((pt, i) => {
        const { wx, wz } = gridToWorld(pt.x, pt.y);
        _pos.set(wx, WALL_HEIGHT / 2, wz);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        wallInstMesh!.setMatrixAt(i, _mat4);
        wallInstMesh!.setColorAt(i, _color.setHex(0xffffff));
      });
      wallInstMesh.instanceMatrix.needsUpdate = true;
      if (wallInstMesh.instanceColor) wallInstMesh.instanceColor.needsUpdate = true;
      wallInstMesh.computeBoundingSphere();

      architectureGroup.add(floorInstMesh, ceilInstMesh, wallInstMesh);

      if (pillarPositions.length > 0) {
        const pInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPositions.length);
        pillarPositions.forEach((p, i) => {
          _pos.set(p.x, WALL_HEIGHT / 2, p.z);
          _quat.identity();
          _mat4.compose(_pos, _quat, _scale);
          pInst.setMatrixAt(i, _mat4);
        });
        pInst.instanceMatrix.needsUpdate = true;
        pInst.computeBoundingSphere();
        architectureGroup.add(pInst);
      }

      if (beamPositions.length > 0) {
        const bInst = new THREE.InstancedMesh(beamGeo, beamMat, beamPositions.length);
        beamPositions.forEach((b, i) => {
          _pos.set(b.x, WALL_HEIGHT - 0.12, b.z);
          _quat.setFromAxisAngle(_upAxis, b.rotY);
          _mat4.compose(_pos, _quat, _scale);
          bInst.setMatrixAt(i, _mat4);
        });
        bInst.instanceMatrix.needsUpdate = true;
        bInst.computeBoundingSphere();
        architectureGroup.add(bInst);
      }

      lastSurfaceSignature = '';
    };

    const syncDynamicSurfaces = (gs: GameState) => {
      let sig = '';
      for (let i = 0; i < floorTileCoords.length; i++) {
        const pt = floorTileCoords[i];
        const t = gs.tiles[pt.y][pt.x];
        if (t.surface !== 'none' && t.explored) {
          sig += `${pt.x},${pt.y}:${t.surface}:${t.visible ? 1 : 0};`;
        }
      }
      if (sig === lastSurfaceSignature) return;
      lastSurfaceSignature = sig;

      if (grassInstRef) {
        grassInstRef.dispose();
        grassInstRef = null;
      }
      while (surfacesGroup.children.length > 0) {
        surfacesGroup.remove(surfacesGroup.children[0]);
      }
      fireFlames.length = 0;
      waterRipples.length = 0;
      oilBubbles.length = 0;

      const grassTiles: Point[] = [];
      const cloverPositions: Array<{ x: number; y: number; z: number }> = [];

      for (let i = 0; i < floorTileCoords.length; i++) {
        const pt = floorTileCoords[i];
        const t = gs.tiles[pt.y][pt.x];
        if (t.surface === 'none' || !t.explored) continue;
        const style = SURFACE_STYLES[t.surface];
        const mat = surfaceMaterials[t.surface];
        const { wx, wz } = gridToWorld(pt.x, pt.y);

        const slab = new THREE.Mesh(surfacePlaneGeo, mat);
        slab.position.set(wx, style.y, wz);
        // Deterministic per-tile rotation so organic puddle/turf contours never look repetitive
        slab.rotation.y = ((pt.x * 3 + pt.y * 7) % 4) * (Math.PI / 2);
        surfacesGroup.add(slab);

        if (t.surface === 'grass') {
          grassTiles.push(pt);
          if (t.visible && (pt.x + pt.y) % 2 === 0) {
            cloverPositions.push(
              { x: wx - 0.42, y: 0.34, z: wz + 0.31 },
              { x: wx + 0.48, y: 0.38, z: wz - 0.28 }
            );
          }
        } else if ((t.surface === 'water' || t.surface === 'electrified_water') && t.visible) {
          for (let rIdx = 0; rIdx < 2; rIdx++) {
            const ripple = new THREE.Mesh(waterRippleGeo, waterRippleMat);
            const ox = rIdx === 0 ? -0.26 : 0.32;
            const oz = rIdx === 0 ? -0.18 : 0.24;
            ripple.position.set(wx + ox, style.y + 0.008, wz + oz);
            ripple.userData = { phase: pt.x * 1.3 + pt.y * 2.1 + rIdx * 1.57 };
            surfacesGroup.add(ripple);
            waterRipples.push(ripple);
          }
          if (t.surface === 'electrified_water') {
            for (const [sx, sz] of [
              [-0.38, 0.25],
              [0.36, -0.28],
            ]) {
              const spark = new THREE.Mesh(voltSparkGeo, voltSparkMat);
              spark.position.set(wx + sx, 0.14, wz + sz);
              spark.userData = { phase: pt.x * 2.7 + sx * 5 };
              surfacesGroup.add(spark);
              fireFlames.push(spark);
            }
          }
        } else if (t.surface === 'oil' && t.visible) {
          // 3 Glossy Bubbling Tar Blisters per Oil Slick Tile
          for (const [bx, bz, sMult] of [
            [-0.44, -0.32, 1.05],
            [0.38, 0.28, 0.85],
            [-0.06, 0.42, 0.72],
          ]) {
            const bubble = new THREE.Mesh(oilBubbleGeo, oilBubbleMat);
            bubble.position.set(wx + bx, style.y + 0.004, wz + bz);
            bubble.userData = { phase: pt.x * 1.9 + pt.y * 2.7 + bx * 6, baseScale: sMult };
            surfacesGroup.add(bubble);
            oilBubbles.push(bubble);
          }
        } else if (t.surface === 'bramble' && t.visible) {
          for (const [ax, az, rotY] of [
            [-0.22, -0.15, 0.55],
            [0.24, 0.18, -0.85],
          ]) {
            const arch = new THREE.Mesh(brambleArchGeo, brambleArchMat);
            arch.position.set(wx + ax, 0.02, wz + az);
            arch.rotation.y = rotY;
            surfacesGroup.add(arch);
          }
        } else if (t.surface === 'ice' && t.visible) {
          for (const [ix, iz, tilt] of [
            [-0.42, -0.34, 0.28],
            [0.45, 0.3, -0.25],
          ]) {
            const shard = new THREE.Mesh(iceShardGeo, iceShardMat);
            shard.position.set(wx + ix, 0.18, wz + iz);
            shard.rotation.z = tilt;
            shard.rotation.x = -tilt * 0.6;
            surfacesGroup.add(shard);
          }
        } else if (t.surface === 'fire' && t.visible) {
          for (const [ox, oz] of [
            [-0.48, -0.36],
            [0.44, 0.34],
            [0.02, -0.04],
          ]) {
            const flameGroup = new THREE.Group();
            const outer = new THREE.Mesh(fireTongueGeo, fireTongueMat);
            outer.position.y = 0.28;
            const inner = new THREE.Mesh(fireCoreGeo, fireCoreMat);
            inner.position.y = 0.16;
            flameGroup.add(outer);
            flameGroup.add(inner);
            flameGroup.position.set(wx + ox, 0.03, wz + oz);
            flameGroup.rotation.y = ox * 2.1 + oz;
            flameGroup.userData = { phase: pt.x * 1.7 + pt.y * 2.3 + ox * 4 };
            surfacesGroup.add(flameGroup);
            fireFlames.push(flameGroup);
          }
        }
      }

      // Build Batched 3D Lush Grass Blades InstancedMesh across all explored grass tiles!
      if (grassTiles.length > 0) {
        const bladesPerTile = 38;
        const totalBlades = grassTiles.length * bladesPerTile;
        const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassBladeMat, totalBlades);
        grassInst.frustumCulled = false;
        const dummy = new THREE.Object3D();
        const bladePalette = [0x14532d, 0x166534, 0x15803d, 0x16a34a, 0x3f6212, 0x4d7c0f, 0x22c55e];

        let bIdx = 0;
        for (const gp of grassTiles) {
          const { wx, wz } = gridToWorld(gp.x, gp.y);
          const visDim = gs.tiles[gp.y][gp.x].visible ? 1.0 : 0.45;
          for (let b = 0; b < bladesPerTile; b++) {
            // Clustered tuft + golden-angle spiral distribution within organic patch radius
            const r = 0.08 + Math.sqrt((b + 0.35) / bladesPerTile) * 1.08;
            const theta = b * 2.39996 + gp.x * 1.7 + gp.y * 3.1;
            const bx = wx + Math.cos(theta) * r;
            const bz = wz + Math.sin(theta) * r;
            const h = 0.22 + ((b * 7 + gp.x * 3 + gp.y * 5) % 7) * 0.055;
            const wScale = 0.85 + (b % 4) * 0.2;

            dummy.position.set(bx, 0.02, bz);
            dummy.rotation.set(
              Math.sin(theta * 1.9) * 0.16,
              theta + (b % 5) * 0.45,
              Math.cos(theta * 1.3) * 0.16
            );
            dummy.scale.set(wScale, h, 1.0);
            dummy.updateMatrix();
            grassInst.setMatrixAt(bIdx, dummy.matrix);

            _color.setHex(bladePalette[(b + gp.x + gp.y) % bladePalette.length]).multiplyScalar(visDim);
            grassInst.setColorAt(bIdx, _color);
            bIdx++;
          }
        }
        grassInst.instanceMatrix.needsUpdate = true;
        if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
        surfacesGroup.add(grassInst);
        grassInstRef = grassInst;
      }

      if (cloverPositions.length > 0) {
        const cloverInst = new THREE.InstancedMesh(cloverBudGeo, cloverBudMat, cloverPositions.length);
        cloverInst.frustumCulled = false;
        cloverPositions.forEach((cp, idx) => {
          _pos.set(cp.x, cp.y, cp.z);
          _quat.identity();
          _mat4.compose(_pos, _quat, _scale);
          cloverInst.setMatrixAt(idx, _mat4);
        });
        cloverInst.instanceMatrix.needsUpdate = true;
        surfacesGroup.add(cloverInst);
      }
    };

    const updateVisibilityShading = (gs: GameState) => {
      if (floorInstMesh) {
        for (let i = 0; i < floorTileCoords.length; i++) {
          const pt = floorTileCoords[i];
          const t = gs.tiles[pt.y][pt.x];
          const hex = !t.explored ? 0x050608 : t.visible ? 0xffffff : 0x454d5e;
          floorInstMesh.setColorAt(i, _color.setHex(hex));
        }
        if (floorInstMesh.instanceColor) floorInstMesh.instanceColor.needsUpdate = true;
      }
      if (wallInstMesh) {
        for (let i = 0; i < wallTileCoords.length; i++) {
          const pt = wallTileCoords[i];
          const t = gs.tiles[pt.y][pt.x];
          const hex = !t.explored ? 0x07090d : t.visible ? 0xffffff : 0x424a5a;
          wallInstMesh.setColorAt(i, _color.setHex(hex));
        }
        if (wallInstMesh.instanceColor) wallInstMesh.instanceColor.needsUpdate = true;
      }
      for (const sc of sconceList) {
        sc.group.visible = Boolean(gs.tiles[sc.gy]?.[sc.gx]?.explored);
      }
      if (shrineHandle) {
        shrineHandle.group.visible = Boolean(gs.tiles[shrineHandle.gy]?.[shrineHandle.gx]?.explored);
      }
      if (stairsGroup) {
        stairsGroup.group.visible = Boolean(gs.tiles[stairsGroup.gy]?.[stairsGroup.gx]?.explored);
      }
    };

    const syncActorsAndEvents = (gs: GameState) => {
      const nowSec = performance.now() / 1000;
      const anim = camAnimRef.current;
      const nextFloorTag = `${gs.seed}-${gs.floor}`;

      if (anim.floorTag !== nextFloorTag) {
        anim.floorTag = nextFloorTag;
        rebuildFloorArchitecture(gs);
        const startWorld = gridToWorld(gs.hero.x, gs.hero.y);
        anim.wx = startWorld.wx;
        anim.wz = startWorld.wz;
        anim.yaw = facingToYaw(gs.hero.facing);
        anim.targetYaw = anim.yaw;
        anim.pitch = -0.04;
        anim.targetPitch = -0.04;
        for (const [, entry] of enemyMap) actorsGroup.remove(entry.handle.group);
        enemyMap.clear();
        for (const [, l] of lootMap) propsGroup.remove(l.group);
        lootMap.clear();
        seenEventsRef.current.clear();
      }

      // Dynamically update First-Person Equipped 3D Weapon Model & trigger draw animation on swap
      const weaponItem = gs.hero.equipment.weapon;
      const wSig = weaponItem ? `${weaponItem.id}|${weaponItem.name}|${weaponItem.rarity}` : 'none';
      if (anim.lastWeaponSignature !== wSig) {
        anim.lastWeaponSignature = wSig;
        anim.weaponEquipAt = nowSec;
      }
      const activeArch = fpRig.setWeapon(weaponItem);
      if (nowSec - anim.swordSwingAt >= WEAPON_SPECS[anim.swingArchetype].swingDuration) {
        anim.swingArchetype = activeArch;
      }

      updateVisibilityShading(gs);
      syncDynamicSurfaces(gs);

      // Sync Ground Loot 3D models (weapon-accurate 3D blades, polearms, flasks & relics)
      const liveLootIds = new Set<string>();
      for (const gl of gs.groundLoot) {
        liveLootIds.add(gl.id);
        let entry = lootMap.get(gl.id);
        if (!entry) {
          const group = createLoot3DModel(gl.item, textures, isSoftwareGl);
          const { wx, wz } = gridToWorld(gl.x, gl.y);
          group.position.set(wx, 0, wz);
          propsGroup.add(group);
          entry = { group, gx: gl.x, gy: gl.y };
          lootMap.set(gl.id, entry);
        }
        entry.group.visible = Boolean(gs.tiles[gl.y]?.[gl.x]?.visible);
      }
      for (const [id, entry] of Array.from(lootMap.entries())) {
        if (!liveLootIds.has(id)) {
          propsGroup.remove(entry.group);
          lootMap.delete(id);
        }
      }

      // Sync Companion 3D model
      const chick = chickenRef.current;
      if (gs.companion && chick && gs.companion.hp > 0) {
        const key = `${chick.id}|${chick.visuals.primaryColor}|${chick.visuals.crestStyle}|${chick.visuals.tailPlume}`;
        const { wx, wz } = gridToWorld(gs.companion.x, gs.companion.y);
        if (!compEntry || compEntry.chickenKey !== key) {
          if (compEntry) actorsGroup.remove(compEntry.handle.group);
          const handle = createChicken3DModel(chick.visuals, chick.breedTier, textures.contactShadow);
          handle.group.position.set(wx, 0, wz);
          actorsGroup.add(handle.group);
          compEntry = {
            chickenKey: key,
            handle,
            wx,
            wz,
            attackAt: -10,
            attackTargetWx: wx,
            attackTargetWz: wz,
          };
        }
        compEntry.handle.group.visible = true;
      } else if (compEntry) {
        compEntry.handle.group.visible = false;
      }

      // Sync Enemies & spawn KO topple ghosts on defeat
      const liveEnemyIds = new Set<string>();
      for (const enemy of gs.enemies) {
        if (enemy.hp <= 0) continue;
        liveEnemyIds.add(enemy.id);
        let entry = enemyMap.get(enemy.id);
        if (!entry) {
          const handle = createEnemy3DModel(enemy.archetype, enemy.isBoss, textures);
          const { wx, wz } = gridToWorld(enemy.x, enemy.y);
          handle.group.position.set(wx, 0, wz);
          const hitbox = new THREE.Mesh(
            new THREE.CylinderGeometry(0.75, 0.75, enemy.isBoss ? 2.4 : 1.8, 8),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          hitbox.position.y = enemy.isBoss ? 1.2 : 0.9;
          hitbox.userData = { kind: 'enemy', enemyId: enemy.id, gx: enemy.x, gy: enemy.y };
          handle.group.add(hitbox);
          actorsGroup.add(handle.group);
          entry = {
            handle,
            wx,
            wz,
            hitbox,
            lastHp: enemy.hp,
            attackAt: -10,
            attackTargetWx: wx,
            attackTargetWz: wz,
            lastMoveKind: null,
          };
          enemyMap.set(enemy.id, entry);
        }
        entry.hitbox.userData.gx = enemy.x;
        entry.hitbox.userData.gy = enemy.y;
        entry.lastHp = enemy.hp;
        entry.handle.group.visible = Boolean(gs.tiles[enemy.y]?.[enemy.x]?.visible);
        entry.handle.hpFill.scale.x = Math.max(0.04, enemy.hp / Math.max(1, enemy.maxHp));

        if (enemy.status.frozen > 0) {
          entry.handle.statusRing.visible = true;
          (entry.handle.statusRing.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
        } else if (enemy.status.burning > 0) {
          entry.handle.statusRing.visible = true;
          (entry.handle.statusRing.material as THREE.MeshBasicMaterial).color.setHex(0xf97316);
        } else if (enemy.status.shocked > 0) {
          entry.handle.statusRing.visible = true;
          (entry.handle.statusRing.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
        } else if (enemy.status.poisoned > 0) {
          entry.handle.statusRing.visible = true;
          (entry.handle.statusRing.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
        } else if (enemy.status.oiled > 0) {
          entry.handle.statusRing.visible = true;
          (entry.handle.statusRing.material as THREE.MeshBasicMaterial).color.setHex(0xd97706);
        } else {
          entry.handle.statusRing.visible = false;
        }

        // Toggle 3D Telegraph Warning Ring & Protective Ward Shield Dome
        entry.handle.telegraphRing.visible = Boolean(enemy.telegraph);
        if (enemy.telegraph) {
          const tCol =
            enemy.telegraph.element === 'fire'
              ? 0xf97316
              : enemy.telegraph.element === 'lightning'
                ? 0xfacc15
                : 0xef4444;
          (entry.handle.telegraphRing.material as THREE.MeshBasicMaterial).color.setHex(tCol);
        }
        entry.handle.shieldAura.visible = enemy.status.shield > 0;
      }

      for (const [id, entry] of Array.from(enemyMap.entries())) {
        if (!liveEnemyIds.has(id)) {
          entry.handle.group.remove(entry.hitbox);
          dyingGhosts.push({
            handle: entry.handle,
            wx: entry.wx,
            wz: entry.wz,
            bornAt: nowSec,
            duration: 0.42,
          });
          enemyMap.delete(id);
        }
      }

      // Rebuild lightweight raycast target list
      raycastTargets.length = 0;
      raycastTargets.push(pickFloorPlane);
      for (const [, entry] of enemyMap) {
        if (entry.handle.group.visible) raycastTargets.push(entry.hitbox);
      }
      if (shrineHandle?.group.visible) {
        const hb = shrineHandle.group.children.find((c) => c.userData?.kind === 'tile');
        if (hb) raycastTargets.push(hb);
      }
      if (stairsGroup?.group.visible) {
        const hb = stairsGroup.group.children.find((c) => c.userData?.kind === 'tile');
        if (hb) raycastTargets.push(hb);
      }

      // Update Color-Coded Enemy Telegraph InstancedMesh
      let telIdx = 0;
      for (const enemy of gs.enemies) {
        if (enemy.hp <= 0 || !enemy.telegraph) continue;
        const telHex =
          enemy.telegraph.element === 'fire'
            ? 0xf97316
            : enemy.telegraph.element === 'lightning'
              ? 0xfacc15
              : 0xef4444;
        for (const pt of enemy.telegraph.tiles) {
          if (telIdx >= 96) break;
          if (!gs.tiles[pt.y]?.[pt.x]?.visible) continue;
          const { wx, wz } = gridToWorld(pt.x, pt.y);
          _pos.set(wx, 0.032, wz);
          _quat.identity();
          _mat4.compose(_pos, _quat, _scale);
          telegraphInst.setMatrixAt(telIdx, _mat4);
          telegraphInst.setColorAt(telIdx, _color.setHex(telHex));
          telIdx++;
        }
      }
      telegraphInst.count = telIdx;
      telegraphInst.instanceMatrix.needsUpdate = true;
      if (telegraphInst.instanceColor) telegraphInst.instanceColor.needsUpdate = true;

      // Update Spell Range InstancedMesh & First-Person Catalyst Orb Color
      let rangeIdx = 0;
      if (gs.selectedSpell) {
        const spell = SPELL_DEFINITIONS[gs.selectedSpell];
        const spellHex: Record<string, number> = {
          fire: 0xff6b2b,
          frost: 0x38bdf8,
          lightning: 0xfacc15,
          oil: 0xd97706,
        };
        const colHex = spellHex[spell.element] ?? 0xe59a38;
        fpRig.orbCoreMat.color.setHex(colHex);
        fpRig.orbCoreMat.emissive.setHex(colHex);
        rangeMat.color.setHex(colHex);

        for (let dy = -spell.range; dy <= spell.range; dy++) {
          for (let dx = -spell.range; dx <= spell.range; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (Math.hypot(dx, dy) > spell.range + 0.5) continue;
            const nx = gs.hero.x + dx;
            const ny = gs.hero.y + dy;
            const t = gs.tiles[ny]?.[nx];
            if (!t || !t.visible || t.terrain === 'wall' || rangeIdx >= 160) continue;
            const { wx, wz } = gridToWorld(nx, ny);
            _pos.set(wx, 0.029, wz);
            _quat.identity();
            _mat4.compose(_pos, _quat, _scale);
            rangeInst.setMatrixAt(rangeIdx++, _mat4);
          }
        }
      } else {
        fpRig.orbCoreMat.color.setHex(0xff8c42);
        fpRig.orbCoreMat.emissive.setHex(0xea580c);
      }
      rangeInst.count = rangeIdx;
      rangeInst.instanceMatrix.needsUpdate = true;

      // Process newly emitted VisualEvents -> trigger Hero, Companion & Enemy 3D Attack Animations!
      for (const ev of gs.visualEvents) {
        if (seenEventsRef.current.has(ev.id)) continue;
        seenEventsRef.current.add(ev.id);

        const { wx, wz } = gridToWorld(ev.x, ev.y);

        if (ev.kind === 'shake') {
          anim.trauma = Math.min(1, anim.trauma + (ev.intensity && ev.intensity > 8 ? 0.65 : 0.42));
          continue;
        }

        if (ev.kind === 'damage' && ev.targetId) {
          hitFlashUntilRef.current.set(ev.targetId, nowSec + 0.15);
          if (ev.targetId === 'hero') {
            anim.trauma = Math.min(1, anim.trauma + 0.45);
          }
        }

        if (ev.kind === 'slash') {
          const isHeroSlash =
            ev.actor === 'hero' || (!ev.actor && ev.fromX === gs.hero.x && ev.fromY === gs.hero.y);
          const isCompSlash =
            ev.actor === 'companion' ||
            (!ev.actor && gs.companion && ev.fromX === gs.companion.x && ev.fromY === gs.companion.y);

          if (isHeroSlash) {
            const wArch = (ev.weaponArchetype as WeaponArchetype) || getWeaponArchetype(gs.hero.equipment.weapon);
            const wEnchant = getWeaponEnchantment(gs.hero.equipment.weapon);
            anim.swordSwingAt = nowSec;
            anim.swingArchetype = wArch;
            anim.swingColor = wEnchant.element ? wEnchant.glowHex : WEAPON_SPECS[wArch].trailColor;
            if (wArch === 'basalt_cleaver') {
              anim.trauma = Math.min(1, anim.trauma + 0.24);
            }
            const hasFoeAtTile = gs.enemies.some((e) => e.x === ev.x && e.y === ev.y);
            if (hasFoeAtTile) {
              spawnBurst3D(wx, 1.1, wz, ev.color, 14, 1.05);
            }
          } else if (isCompSlash && compEntry) {
            compEntry.attackAt = nowSec;
            compEntry.attackTargetWx = wx;
            compEntry.attackTargetWz = wz;
            spawnBurst3D(wx, 0.95, wz, ev.color, 11, 0.95);
          } else if (ev.actor === 'enemy' && ev.actorId) {
            const eEntry = enemyMap.get(ev.actorId);
            if (eEntry) {
              eEntry.attackAt = nowSec;
              eEntry.attackTargetWx = wx;
              eEntry.attackTargetWz = wz;
              eEntry.lastMoveKind = ev.enemyMoveKind ?? null;
            }
            spawnBurst3D(wx, 1.15, wz, ev.color, 12, 0.95);
          } else {
            spawnBurst3D(wx, 1.05, wz, ev.color, 9, 0.9);
          }
        } else if (ev.kind === 'projectile' && ev.fromX !== undefined && ev.fromY !== undefined) {
          const isEnemyProj = ev.actor === 'enemy';
          if (!isEnemyProj) {
            anim.spellCastAt = nowSec;
          }
          const pSlot = projectiles.find((p) => !p.active) ?? projectiles[0];
          const slotIdx = projectiles.indexOf(pSlot);
          const startW = gridToWorld(ev.fromX, ev.fromY);
          const rightX = Math.cos(anim.yaw);
          const rightZ = -Math.sin(anim.yaw);
          pSlot.active = true;
          pSlot.fromX = isEnemyProj ? startW.wx : startW.wx - rightX * 0.35;
          pSlot.fromY = isEnemyProj ? 1.18 : EYE_HEIGHT - 0.22;
          pSlot.fromZ = isEnemyProj ? startW.wz : startW.wz - rightZ * 0.35;
          pSlot.toX = wx;
          pSlot.toY = isEnemyProj ? 1.05 : 0.85;
          pSlot.toZ = wz;
          pSlot.bornAt = nowSec;
          pSlot.duration = isEnemyProj ? 0.28 : 0.24;
          (projMeshes[slotIdx].material as THREE.MeshBasicMaterial).color.set(ev.color);
          projMeshes[slotIdx].visible = true;
        } else if (ev.kind === 'combo' || ev.kind === 'burst' || ev.kind === 'death' || ev.kind === 'lightning_chain') {
          spawnBurst3D(wx, 0.85, wz, ev.color, ev.kind === 'combo' || ev.kind === 'death' ? 22 : 11, 1.25);
        }

        if (ev.text) {
          const slot = floatingLabels[labelCursor];
          labelCursor = (labelCursor + 1) % MAX_FLOATING_LABELS;
          slot.active = true;
          slot.wx = wx;
          slot.wy = ev.kind === 'combo' ? 2.15 : 1.75;
          slot.wz = wz;
          slot.text = ev.text;
          slot.color = ev.color;
          slot.isCombo = ev.kind === 'combo';
          slot.bornAt = nowSec;
          slot.duration = ev.kind === 'combo' ? 1.35 : 0.95;
        }
      }

      if (seenEventsRef.current.size > 300) {
        seenEventsRef.current.clear();
      }

      drawRadarMinimap(gs, anim.yaw);
    };

    const drawRadarMinimap = (gs: GameState, yaw: number) => {
      const mm = minimapRef.current;
      if (!mm) return;
      const ctx = mm.getContext('2d');
      if (!ctx) return;
      const scale = 4;
      const w = gs.width * scale;
      const h = gs.height * scale;
      if (mm.width !== w || mm.height !== h) {
        mm.width = w;
        mm.height = h;
      }

      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(0, 0, w, h);

      for (let ty = 0; ty < gs.height; ty++) {
        for (let tx = 0; tx < gs.width; tx++) {
          const t = gs.tiles[ty][tx];
          if (!t.explored) continue;
          if (t.terrain === 'wall') ctx.fillStyle = '#252b38';
          else if (t.terrain === 'stairs') ctx.fillStyle = '#e59a38';
          else if (t.terrain === 'shrine') ctx.fillStyle = '#38bdf8';
          else if (t.surface === 'fire') ctx.fillStyle = '#f97316';
          else if (t.surface === 'grass') ctx.fillStyle = '#22c55e';
          else if (t.surface === 'oil') ctx.fillStyle = '#a855f7';
          else if (t.surface === 'water' || t.surface === 'electrified_water') ctx.fillStyle = '#0ea5e9';
          else if (t.surface === 'bramble') ctx.fillStyle = '#65a30d';
          else if (t.surface === 'ice') ctx.fillStyle = '#7dd3fc';
          else ctx.fillStyle = t.visible ? '#4c566a' : '#232834';
          ctx.fillRect(tx * scale, ty * scale, scale, scale);
        }
      }

      for (const e of gs.enemies) {
        if (e.hp > 0 && gs.tiles[e.y]?.[e.x]?.visible) {
          ctx.fillStyle = e.isBoss ? '#f59e0b' : '#ef4444';
          ctx.fillRect(e.x * scale, e.y * scale, scale, scale);
        }
      }

      const hx = gs.hero.x * scale + scale / 2;
      const hy = gs.hero.y * scale + scale / 2;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const baseAng = Math.atan2(fz, fx);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.26)';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.arc(hx, hy, 18, baseAng - 0.55, baseAng + 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.fillRect(hx - 2, hy - 2, 4, 4);
    };

    if (turnTriggerRef) {
      turnTriggerRef.current = (deltaSteps: number) => {
        const anim = camAnimRef.current;
        const nextFacing = ((((yawToFacing(anim.targetYaw) + deltaSteps) % 4) + 4) % 4) as CardinalFacing;
        const desiredYaw = facingToYaw(nextFacing);
        anim.targetYaw = anim.targetYaw + shortestAngleDelta(anim.targetYaw, desiredYaw);
        callbacksRef.current.onSyncFacing(nextFacing);
        drawRadarMinimap(stateRef.current, anim.targetYaw);
        wakeLoopRef.current?.();
      };
    }

    syncEventsRef.current = syncActorsAndEvents;

    rebuildFloorArchitecture(stateRef.current);
    syncActorsAndEvents(stateRef.current);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting & Pointer Free-Look / Click Interaction
    const raycaster = new THREE.Raycaster();
    raycaster.far = 36;
    let pointerDownInfo: { x: number; y: number; startYaw: number; startPitch: number; dragged: boolean } | null = null;
    let lastHoverRaycast = 0;

    const pickGridTileAt = (clientX: number, clientY: number): Point | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _rayOrigin.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayOrigin.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayOrigin, camera);

      const hits = raycaster.intersectObjects(raycastTargets, false);
      for (const hit of hits) {
        const ud = hit.object.userData;
        if (ud?.kind === 'enemy' || ud?.kind === 'tile') {
          return { x: ud.gx, y: ud.gy };
        }
        if (ud?.kind === 'ground') {
          const pt = worldToGrid(hit.point.x, hit.point.z);
          const gs = stateRef.current;
          if (pt.x >= 0 && pt.y >= 0 && pt.x < gs.width && pt.y < gs.height) {
            return pt;
          }
        }
      }
      if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
        const pt = worldToGrid(_hitPoint.x, _hitPoint.z);
        const gs = stateRef.current;
        if (pt.x >= 0 && pt.y >= 0 && pt.x < gs.width && pt.y < gs.height) {
          return pt;
        }
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (pausedRef.current) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0 && ev.button !== 2) return;
      pointerDownInfo = {
        x: ev.clientX,
        y: ev.clientY,
        startYaw: camAnimRef.current.targetYaw,
        startPitch: camAnimRef.current.targetPitch,
        dragged: false,
      };
      renderer.domElement.setPointerCapture?.(ev.pointerId);
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (pausedRef.current) return;
      if (pointerDownInfo) {
        const dx = ev.clientX - pointerDownInfo.x;
        const dy = ev.clientY - pointerDownInfo.y;
        if (Math.hypot(dx, dy) > 6) {
          pointerDownInfo.dragged = true;
          const sens = ev.pointerType === 'touch' ? 0.0052 : 0.0042;
          const anim = camAnimRef.current;
          anim.targetYaw = pointerDownInfo.startYaw - dx * sens;
          anim.targetPitch = THREE.MathUtils.clamp(pointerDownInfo.startPitch - dy * sens * 0.75, -0.58, 0.45);
          const nextCardinal = yawToFacing(anim.targetYaw);
          if (nextCardinal !== stateRef.current.hero.facing) {
            callbacksRef.current.onSyncFacing(nextCardinal);
          }
          drawRadarMinimap(stateRef.current, anim.targetYaw);
          return;
        }
      }

      if (ev.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastHoverRaycast < 55) return;
      lastHoverRaycast = now;

      const pt = pickGridTileAt(ev.clientX, ev.clientY);
      const prev = hoverTileRef.current;
      if (prev?.x !== pt?.x || prev?.y !== pt?.y) {
        hoverTileRef.current = pt;
        callbacksRef.current.onHoverTile(pt);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const info = pointerDownInfo;
      pointerDownInfo = null;
      renderer.domElement.releasePointerCapture?.(ev.pointerId);
      if (pausedRef.current || !info) return;

      if (!info.dragged && (ev.pointerType !== 'mouse' || ev.button === 0)) {
        const pt = pickGridTileAt(ev.clientX, ev.clientY);
        if (pt) {
          callbacksRef.current.onTileClick(pt.x, pt.y);
        }
      }
    };

    const onPointerLeave = () => {
      if (!pointerDownInfo && hoverTileRef.current) {
        hoverTileRef.current = null;
        callbacksRef.current.onHoverTile(null);
      }
    };

    const onContextMenu = (ev: MouseEvent) => ev.preventDefault();

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);
    domEl.addEventListener('contextmenu', onContextMenu);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      wakeLoopRef.current?.();
    });
    resizeObserver.observe(container);

    // Clamped Simulation & Software-WebGL Paced Render Loop
    let frameId = 0;
    let loopRunning = false;
    let lastTime = performance.now() / 1000;
    let lastMinimapAt = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 85);
      }
    }

    const renderSceneStep = () => {
      const nowSec = performance.now() / 1000;
      const dt = Math.min(0.05, Math.max(0.001, nowSec - lastTime));
      lastTime = nowSec;

      const gs = stateRef.current;
      const anim = camAnimRef.current;
      const dampFast = 1 - Math.exp(-13 * dt);
      const dampMed = 1 - Math.exp(-10 * dt);

      // 1. Hero 3D Camera Position, Walk Gait Bob & Weapon Attack Camera Kick
      const desiredHero = gridToWorld(gs.hero.x, gs.hero.y);
      const prevWx = anim.wx;
      const prevWz = anim.wz;
      anim.wx += (desiredHero.wx - anim.wx) * dampFast;
      anim.wz += (desiredHero.wz - anim.wz) * dampFast;
      const stepDist = Math.hypot(anim.wx - prevWx, anim.wz - prevWz);
      if (stepDist > 0.001) {
        anim.bobPhase += stepDist * 3.1;
      }
      const moveSpeed = stepDist / dt;
      const bobY = Math.sin(anim.bobPhase) * Math.min(0.06, moveSpeed * 0.012);

      anim.yaw += shortestAngleDelta(anim.yaw, anim.targetYaw) * dampFast;
      anim.pitch += (anim.targetPitch - anim.pitch) * dampFast;

      // Sample active weapon attack pose (windup -> active strike -> follow-through -> recovery)
      const activeSpec = WEAPON_SPECS[anim.swingArchetype] ?? WEAPON_SPECS.ironblade;
      const swingElapsed = nowSec - anim.swordSwingAt;
      const swingP = swingElapsed >= 0 && swingElapsed < activeSpec.swingDuration
        ? swingElapsed / activeSpec.swingDuration
        : 0;
      const attackPose = sampleWeaponAttackPose(anim.swingArchetype, swingP);

      // Trauma-squared camera shake + directional martial camera kick
      anim.trauma = Math.max(0, anim.trauma - dt * 2.4);
      const shakeAmt = anim.trauma * anim.trauma;
      const shakeYaw = (Math.random() - 0.5) * 0.085 * shakeAmt;
      const shakePitch = (Math.random() - 0.5) * 0.085 * shakeAmt;

      camera.position.set(anim.wx, EYE_HEIGHT + bobY, anim.wz);
      camera.rotation.set(
        anim.pitch + shakePitch + attackPose.cameraKickPitch,
        anim.yaw + shakeYaw + attackPose.cameraKickYaw,
        attackPose.cameraKickRoll
      );

      keyLight.position.set(anim.wx + 8, 16, anim.wz + 7);
      keyLight.target.position.set(anim.wx, 0, anim.wz);

      heroTorch.intensity = 5.4 + Math.sin(nowSec * 9.5) * 0.25 + Math.cos(nowSec * 15.3) * 0.14;
      textures.waterBump.offset.x = (nowSec * 0.035) % 1;
      textures.waterBump.offset.y = (nowSec * 0.025) % 1;

      // 2. First-Person Weapon Viewmodel Posture, Swap Draw & Attack Kinematics
      const restSpec = WEAPON_SPECS[getWeaponArchetype(gs.hero.equipment.weapon)] ?? WEAPON_SPECS.ironblade;
      const handX = Math.min(restSpec.basePosturePos[0], Math.max(0.2, camera.aspect * 0.34));
      const handY = camera.aspect < 0.8 ? restSpec.basePosturePos[1] + 0.05 : restSpec.basePosturePos[1];
      const handZ = restSpec.basePosturePos[2];
      const idleSwayX = Math.sin(nowSec * 1.85) * 0.0065;
      const idleSwayY = Math.cos(nowSec * 3.7) * 0.0055 - bobY * 0.5;

      const equipElapsed = nowSec - anim.weaponEquipAt;
      const equipDip = equipElapsed >= 0 && equipElapsed < 0.25 ? Math.pow(1 - equipElapsed / 0.25, 2) : 0;

      fpRig.swordPivot.position.set(
        handX + idleSwayX + attackPose.posOffset[0],
        handY + idleSwayY + attackPose.posOffset[1] - equipDip * 0.26,
        handZ + attackPose.posOffset[2] + equipDip * 0.1
      );
      fpRig.swordPivot.rotation.set(
        restSpec.basePostureRot[0] + attackPose.rotOffset[0] - equipDip * 0.55,
        restSpec.basePostureRot[1] + attackPose.rotOffset[1],
        restSpec.basePostureRot[2] + attackPose.rotOffset[2]
      );

      // Drive 3D Camera-Space Slash Arc Ribbon OR Spear Thrust Shockwave Cone
      if (attackPose.slashIntensity > 0.02) {
        if (activeSpec.isThrust) {
          fpRig.slashGroup.visible = false;
          fpRig.thrustConeGroup.visible = true;
          fpRig.thrustConeMat.color.setHex(anim.swingColor);
          fpRig.thrustConeMat.opacity = attackPose.slashIntensity * 0.62;
          fpRig.thrustConeGroup.position.set(0.14, -0.08, -0.88 - attackPose.slashProgress * 0.78);
          fpRig.thrustConeGroup.rotation.set(0.08, 0.2, attackPose.slashProgress * 5.4);
        } else {
          fpRig.thrustConeGroup.visible = false;
          fpRig.slashGroup.visible = true;
          fpRig.slashRibbonMat.color.setHex(anim.swingColor);
          fpRig.slashRibbonMat.opacity = attackPose.slashIntensity * 0.78;
          const isSecondTwinSlice = anim.swingArchetype === 'crypt_falchion' && attackPose.slashProgress > 0.5;
          const planeTilt = isSecondTwinSlice ? -activeSpec.slashPlaneTilt - 0.52 : activeSpec.slashPlaneTilt;
          fpRig.slashGroup.rotation.set(0.16, 0, planeTilt);
          const sweepPhase = anim.swingArchetype === 'crypt_falchion'
            ? (attackPose.slashProgress % 0.5) * 2
            : attackPose.slashProgress;
          fpRig.slashGroup.children[0].rotation.z = (0.5 - sweepPhase) * (isSecondTwinSlice ? -2.2 : 2.2);
        }
      } else {
        fpRig.slashGroup.visible = false;
        fpRig.thrustConeGroup.visible = false;
      }

      // Left Hand Astrolabe Spell Catalyst Gauntlet Animation
      const castElapsed = nowSec - anim.spellCastAt;
      const castThrust = castElapsed >= 0 && castElapsed < 0.3 ? Math.sin((castElapsed / 0.3) * Math.PI) : 0;
      const leftX = Math.min(0.4, Math.max(0.2, camera.aspect * 0.34));
      fpRig.orbPivot.position.set(
        -leftX - idleSwayX + castThrust * 0.05,
        handY + 0.02 + idleSwayY + castThrust * 0.09,
        -0.58 - castThrust * 0.24
      );
      fpRig.orbPivot.rotation.set(-0.14 - castThrust * 0.32, 0.28, -0.14);
      const spinMult = 1 + castThrust * 5;
      fpRig.gimbalOuter.rotation.x = nowSec * 1.4 * spinMult;
      fpRig.gimbalOuter.rotation.y = nowSec * 0.9 * spinMult;
      fpRig.gimbalInner.rotation.y = -nowSec * 1.9 * spinMult;
      fpRig.gimbalInner.rotation.z = nowSec * 1.3 * spinMult;
      const orbCore = fpRig.orbPivot.getObjectByName('orbCore');
      if (orbCore) {
        orbCore.rotation.y = nowSec * 2.2 * spinMult;
        orbCore.rotation.x = nowSec * 1.4 * spinMult;
      }

      // 3. Companion 3D Glide, Aerial Talon-Pounce Attack Animation & Wing Beats
      if (compEntry && compEntry.handle.group.visible && gs.companion) {
        const cTarget = gridToWorld(gs.companion.x, gs.companion.y);
        const dx = cTarget.wx - compEntry.wx;
        const dz = cTarget.wz - compEntry.wz;
        compEntry.wx += dx * dampMed;
        compEntry.wz += dz * dampMed;
        const cMoving = Math.hypot(dx, dz);

        const cAtkElapsed = nowSec - compEntry.attackAt;
        const cAtkP = cAtkElapsed >= 0 && cAtkElapsed < 0.38 ? cAtkElapsed / 0.38 : 0;
        const cLunge = cAtkP > 0 ? Math.sin(cAtkP * Math.PI) : 0;

        const renderWx = THREE.MathUtils.lerp(compEntry.wx, compEntry.attackTargetWx, cLunge * 0.56);
        const renderWz = THREE.MathUtils.lerp(compEntry.wz, compEntry.attackTargetWz, cLunge * 0.56);
        const hopY =
          cLunge * 0.54 +
          Math.min(0.22, cMoving * 0.3) +
          Math.abs(Math.sin(nowSec * 3.8)) * 0.025;

        compEntry.handle.group.position.set(renderWx, hopY, renderWz);

        let lookX = compEntry.wx - Math.sin(anim.yaw) * 3;
        let lookZ = compEntry.wz - Math.cos(anim.yaw) * 3;
        if (cLunge > 0.01) {
          lookX = compEntry.attackTargetWx;
          lookZ = compEntry.attackTargetWz;
        } else {
          for (const e of gs.enemies) {
            if (e.hp > 0 && gs.tiles[e.y]?.[e.x]?.visible) {
              const ew = gridToWorld(e.x, e.y);
              if (Math.hypot(ew.wx - compEntry.wx, ew.wz - compEntry.wz) < 8) {
                lookX = ew.wx;
                lookZ = ew.wz;
                break;
              }
            }
          }
        }
        compEntry.handle.group.lookAt(lookX, hopY, lookZ);
        compEntry.handle.headGroup.rotation.x = cLunge * 0.48;
        const flapAmp = cLunge > 0.01 ? 0.95 : cMoving > 0.05 ? 0.55 : 0.12;
        const flapSpeed = cLunge > 0.01 ? 26 : 12;
        const flap = Math.sin(nowSec * flapSpeed) * flapAmp;
        compEntry.handle.wingL.rotation.z = flap;
        compEntry.handle.wingR.rotation.z = -flap;
        compEntry.handle.setFlash((hitFlashUntilRef.current.get('companion') ?? 0) > nowSec);
      }

      // 4. Enemies 3D Glide, Multi-Move Articulated Limb Choreography, Telegraph Runes & HP Billboards
      for (const enemy of gs.enemies) {
        const entry = enemyMap.get(enemy.id);
        if (!entry || !entry.handle.group.visible) continue;
        const eTarget = gridToWorld(enemy.x, enemy.y);
        entry.wx += (eTarget.wx - entry.wx) * dampMed;
        entry.wz += (eTarget.wz - entry.wz) * dampMed;

        const eAtkElapsed = nowSec - entry.attackAt;
        const eAtkP = eAtkElapsed >= 0 && eAtkElapsed < 0.48 ? eAtkElapsed / 0.48 : 0;
        const eLunge = eAtkP > 0 ? Math.sin(eAtkP * Math.PI) : 0;
        const move = entry.lastMoveKind;

        const isRangedOrSelfMove =
          move === 'venom_spit' ||
          move === 'pitch_vial' ||
          move === 'immolation_ward' ||
          move === 'magma_hurl' ||
          move === 'stone_bulwark' ||
          move === 'static_discharge' ||
          move === 'phase_blink' ||
          move === 'hellfire_volley' ||
          move === 'dread_command';

        const lungeFactor = isRangedOrSelfMove ? 0.08 : move === 'raking_pounce' ? 0.62 : 0.42;
        const renderEx = THREE.MathUtils.lerp(entry.wx, entry.attackTargetWx, eLunge * lungeFactor);
        const renderEz = THREE.MathUtils.lerp(entry.wz, entry.attackTargetWz, eLunge * lungeFactor);
        const pounceArcY = move === 'raking_pounce' ? eLunge * 0.75 : 0;
        const bob = Math.sin(nowSec * 3.1 + enemy.x) * 0.032;

        entry.handle.group.position.set(renderEx, Math.max(0, bob) + pounceArcY, renderEz);
        entry.handle.group.lookAt(anim.wx, 0, anim.wz);
        if (move === 'tail_whip' && eAtkP > 0) {
          entry.handle.group.rotation.y += eAtkP * Math.PI * 2;
        }
        if (move === 'phase_blink' && eAtkP > 0) {
          const blinkScale = 1 - Math.sin(eAtkP * Math.PI) * 0.45;
          entry.handle.group.scale.set(blinkScale, 1 + (1 - blinkScale) * 0.6, blinkScale);
        } else {
          entry.handle.group.scale.setScalar(1);
        }
        entry.handle.setFlash((hitFlashUntilRef.current.get(enemy.id) ?? 0) > nowSec);

        if (entry.handle.telegraphRing.visible) {
          entry.handle.telegraphRing.rotation.z = nowSec * 2.6;
          entry.handle.telegraphRing.scale.setScalar(0.95 + Math.sin(nowSec * 9) * 0.08);
        }
        if (entry.handle.shieldAura.visible) {
          entry.handle.shieldAura.rotation.y = nowSec * 1.4;
          entry.handle.shieldAura.rotation.x = Math.sin(nowSec * 1.8) * 0.25;
        }

        const { animPart, secondaryPart, headPivot, leftArm, rightArm, tailOrWings } = entry.handle;

        // Multi-move articulated 3D choreography per archetype
        if (enemy.archetype === 'mire_stalker') {
          const isSpit = move === 'venom_spit' && eAtkP > 0;
          const isPounce = move === 'raking_pounce' && eAtkP > 0;
          animPart.position.z = 0.44 + (isSpit ? -eLunge * 0.14 : eLunge * 0.26);
          if (secondaryPart) {
            secondaryPart.rotation.x =
              eAtkP > 0 ? 0.68 * eLunge : Math.abs(Math.sin(nowSec * 3.1)) * 0.09;
          }
          // Flare cobra neck frills wide during venom spit or pounce!
          const frillFlare = isSpit || isPounce ? eLunge * 0.65 : Math.sin(nowSec * 2.6) * 0.08;
          if (leftArm) leftArm.rotation.y = -frillFlare;
          if (rightArm) rightArm.rotation.y = frillFlare;
          if (tailOrWings) {
            tailOrWings.rotation.y =
              move === 'tail_whip' && eAtkP > 0
                ? Math.sin(eAtkP * Math.PI * 2) * 0.95
                : Math.sin(nowSec * 4.2 + enemy.y) * 0.24;
          }
        } else if (enemy.archetype === 'cinder_cultist') {
          if (tailOrWings) {
            tailOrWings.rotation.z = nowSec * (enemy.telegraph ? 4.2 : 1.2);
          }
          if (move === 'pitch_vial' && eAtkP > 0 && leftArm) {
            // Left hand hurls Alchemical Pitch Vial forward-upward
            leftArm.rotation.x = -eLunge * 1.35;
            leftArm.position.y = 1.06 + eLunge * 0.28;
            animPart.rotation.x = eLunge * 0.25;
          } else if (move === 'immolation_ward' && eAtkP > 0) {
            animPart.position.y = 1.02 + eLunge * 0.36;
            animPart.rotation.z = -eLunge * 0.55;
            if (leftArm) leftArm.rotation.z = eLunge * 0.55;
          } else {
            const raise = enemy.telegraph ? 0.34 + Math.sin(nowSec * 10) * 0.06 : eLunge * 0.48;
            animPart.position.y = 1.02 + raise;
            animPart.rotation.x = -eLunge * 0.85;
            animPart.rotation.z = 0;
            if (leftArm) {
              leftArm.position.y = 1.06 + Math.sin(nowSec * 2.8) * 0.03;
              leftArm.rotation.set(Math.sin(nowSec * 2.4) * 0.08, 0, 0);
            }
          }
        } else if (enemy.archetype === 'basalt_golem') {
          if (secondaryPart) {
            secondaryPart.rotation.y = nowSec * 2.2;
            secondaryPart.rotation.x = nowSec * 1.5;
          }
          if (enemy.telegraph) {
            if (enemy.telegraph.kind === 'fissure' && rightArm && leftArm) {
              animPart.rotation.x = 0;
              rightArm.rotation.x = -1.55 + Math.sin(nowSec * 14) * 0.1;
              leftArm.rotation.x = 0.35;
            } else {
              animPart.rotation.x = -1.28 + Math.sin(nowSec * 14) * 0.08;
              if (leftArm) leftArm.rotation.set(0, 0, 0);
              if (rightArm) rightArm.rotation.set(0, 0, 0);
            }
          } else if (eAtkP > 0) {
            if (move === 'magma_hurl' && rightArm) {
              rightArm.rotation.x = eAtkP < 0.35 ? -1.6 * (eAtkP / 0.35) : -1.6 + 2.5 * ((eAtkP - 0.35) / 0.65);
            } else if (move === 'stone_bulwark' && leftArm && rightArm) {
              leftArm.rotation.z = -eLunge * 0.62;
              rightArm.rotation.z = eLunge * 0.62;
              animPart.rotation.x = -eLunge * 0.45;
            } else {
              animPart.rotation.x =
                eAtkP < 0.35 ? -1.25 * (eAtkP / 0.35) : -1.25 + 2.15 * ((eAtkP - 0.35) / 0.65);
            }
          } else {
            animPart.rotation.x = Math.sin(nowSec * 2.4) * 0.08;
            if (leftArm) leftArm.rotation.set(0, 0, enemy.status.shield > 0 ? -0.28 : 0);
            if (rightArm) rightArm.rotation.set(0, 0, enemy.status.shield > 0 ? 0.28 : 0);
          }
        } else if (enemy.archetype === 'voltaic_wisp') {
          const wSpin = enemy.telegraph || eAtkP > 0 ? 8.2 : 2.5;
          animPart.rotation.y += dt * wSpin;
          if (secondaryPart) {
            secondaryPart.rotation.x -= dt * wSpin * 1.35;
          }
          // Articulate 4 Storm-Crystal Conductor Wings
          const converge = enemy.telegraph ? 0.62 : move === 'static_discharge' && eAtkP > 0 ? -0.58 * eLunge : Math.sin(nowSec * 3.5) * 0.12;
          if (leftArm) leftArm.rotation.y = converge;
          if (rightArm) rightArm.rotation.y = -converge;
        } else if (enemy.archetype === 'obsidian_warden') {
          const enragedMult = enemy.aiPosture === 'enraged' ? 2.4 : 1.0;
          if (tailOrWings) {
            tailOrWings.rotation.z = nowSec * 1.2 * enragedMult;
          }
          if (headPivot) {
            headPivot.rotation.x = enemy.telegraph ? -0.18 : 0;
          }
          if (enemy.telegraph) {
            animPart.rotation.x = -1.15 + Math.sin(nowSec * 12) * 0.08;
            if (leftArm) leftArm.position.z = 0.28;
          } else if (eAtkP > 0) {
            if (move === 'dread_command' && leftArm) {
              leftArm.position.z = 0.28 + eLunge * 0.36;
              leftArm.rotation.y = eLunge * 0.35;
              animPart.rotation.x = -eLunge * 0.65;
            } else if (move === 'abyssal_cleave') {
              animPart.rotation.z = (0.5 - eAtkP) * 2.4;
              animPart.rotation.x = -0.55 - eLunge * 0.45;
            } else {
              animPart.rotation.x =
                eAtkP < 0.3 ? -1.1 * (eAtkP / 0.3) : -1.1 + 2.35 * Math.sin(((eAtkP - 0.3) / 0.7) * Math.PI);
              animPart.rotation.z = -eLunge * 0.52;
            }
          } else {
            animPart.rotation.set(Math.sin(nowSec * 2) * 0.06, 0, 0);
            if (leftArm) {
              leftArm.position.z = enemy.status.shield > 0 ? 0.42 : 0.28;
              leftArm.rotation.set(0, enemy.status.shield > 0 ? 0.28 : 0, 0);
            }
          }
        }

        const hpBillboard = entry.handle.group.getObjectByName('hpBillboard');
        if (hpBillboard) {
          hpBillboard.lookAt(camera.position);
        }
      }

      // Defeated Enemy KO Topple Ghosts
      for (let i = dyingGhosts.length - 1; i >= 0; i--) {
        const g = dyingGhosts[i];
        const t = (nowSec - g.bornAt) / g.duration;
        if (t >= 1) {
          actorsGroup.remove(g.handle.group);
          dyingGhosts.splice(i, 1);
          continue;
        }
        g.handle.group.rotation.x = -t * (Math.PI / 2);
        g.handle.group.scale.setScalar(Math.max(0.05, 1 - t * 0.42));
      }

      // 5. Shrine Helix, Loot Spin, 3D Grass Wind Sway, Water Ripples, Oil Bubbles & Fire Plumes
      if (shrineHandle && shrineHandle.group.visible) {
        shrineHandle.helixGroup.rotation.y = nowSec * 1.4;
        shrineHandle.helixGroup.position.y = 1.68 + Math.sin(nowSec * 2.4) * 0.08;
      }

      for (const [, lEntry] of lootMap) {
        if (!lEntry.group.visible) continue;
        const bob = lEntry.group.getObjectByName('bobGroup');
        if (bob) {
          bob.rotation.y = nowSec * 1.6;
          bob.position.y = 0.36 + Math.sin(nowSec * 3.1 + lEntry.gx) * 0.055;
        }
      }

      grassUniforms.uGrassTime.value = nowSec;

      for (const rip of waterRipples) {
        const ph = (rip.userData.phase as number) || 0;
        const cycle = (nowSec * 0.65 + ph) % 1;
        const s = 0.45 + cycle * 1.35;
        rip.scale.set(s, s, 1);
      }

      for (const bub of oilBubbles) {
        const ph = (bub.userData.phase as number) || 0;
        const baseS = (bub.userData.baseScale as number) || 1;
        const swell = baseS * (0.72 + Math.abs(Math.sin(nowSec * 2.2 + ph)) * 0.58);
        bub.scale.set(swell, swell * 1.15, swell);
      }

      for (const f of fireFlames) {
        const ph = (f.userData.phase as number) || 0;
        f.scale.y = 0.82 + Math.sin(nowSec * 11 + ph) * 0.26;
      }

      let lightIdx = 0;
      if (shrineHandle && gs.tiles[shrineHandle.gy]?.[shrineHandle.gx]?.visible && lightIdx < accentLights.length) {
        const sw = gridToWorld(shrineHandle.gx, shrineHandle.gy);
        const pl = accentLights[lightIdx++];
        pl.color.setHex(0x38bdf8);
        pl.intensity = 3.2;
        pl.position.set(sw.wx, 1.8, sw.wz);
      }
      for (const sc of sconceList) {
        const flame = sc.group.getObjectByName('flame');
        if (flame) {
          flame.scale.y = 1.15 + Math.sin(nowSec * 13 + sc.wx) * 0.22;
        }
        if (lightIdx < accentLights.length && gs.tiles[sc.gy]?.[sc.gx]?.visible) {
          if (Math.hypot(sc.wx - anim.wx, sc.wz - anim.wz) < 16) {
            const pl = accentLights[lightIdx++];
            pl.color.setHex(0xf97316);
            pl.intensity = 2.5 + Math.sin(nowSec * 10 + sc.wz) * 0.3;
            pl.position.set(sc.wx, 2.2, sc.wz);
          }
        }
      }
      while (lightIdx < accentLights.length) {
        accentLights[lightIdx++].intensity = 0;
      }

      // 6. Hover Tile 3D Reticle Ring
      const hTile = hoverTileRef.current;
      if (hTile && gs.tiles[hTile.y]?.[hTile.x]?.visible && gs.tiles[hTile.y][hTile.x].terrain !== 'wall') {
        const hw = gridToWorld(hTile.x, hTile.y);
        hoverRing.position.set(hw.wx, 0.034, hw.wz);
        hoverRing.visible = true;
      } else {
        hoverRing.visible = false;
      }

      // 7. Advance 3D Projectiles & Pooled Instanced Sparks
      for (let i = 0; i < projectiles.length; i++) {
        const pr = projectiles[i];
        const m = projMeshes[i];
        if (!pr.active) continue;
        const t = (nowSec - pr.bornAt) / pr.duration;
        if (t >= 1) {
          pr.active = false;
          m.visible = false;
          continue;
        }
        m.position.set(
          THREE.MathUtils.lerp(pr.fromX, pr.toX, t),
          THREE.MathUtils.lerp(pr.fromY, pr.toY, t) + Math.sin(t * Math.PI) * 0.45,
          THREE.MathUtils.lerp(pr.fromZ, pr.toZ, t)
        );
        m.rotation.x += dt * 12;
        m.rotation.y += dt * 12;
      }

      let activeParticleCount = 0;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particlePool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }
        p.vy -= 7.5 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.05, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const s = p.size * (1 - p.age / p.life);
        _pos.set(p.x, p.y, p.z);
        _quat.identity();
        _scale.set(s, s, s);
        _mat4.compose(_pos, _quat, _scale);
        particleInst.setMatrixAt(activeParticleCount, _mat4);
        particleInst.setColorAt(activeParticleCount, _color.setRGB(p.r, p.g, p.b));
        activeParticleCount++;
      }
      _scale.set(1, 1, 1);
      particleInst.count = activeParticleCount;
      particleInst.instanceMatrix.needsUpdate = true;
      if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;

      renderer.render(scene, camera);

      // 8. Project Floating World-to-Screen Combat Numbers
      const rectW = renderer.domElement.clientWidth || window.innerWidth;
      const rectH = renderer.domElement.clientHeight || window.innerHeight;
      for (let i = 0; i < MAX_FLOATING_LABELS; i++) {
        const el = labelElsRef.current[i];
        const lb = floatingLabels[i];
        if (!el) continue;
        if (!lb.active) {
          if (el.style.opacity !== '0') el.style.opacity = '0';
          continue;
        }
        const t = (nowSec - lb.bornAt) / lb.duration;
        if (t >= 1) {
          lb.active = false;
          el.style.opacity = '0';
          continue;
        }
        _projVec.set(lb.wx, lb.wy + t * 0.75, lb.wz).project(camera);
        if (_projVec.z >= -1 && _projVec.z <= 1) {
          const sx = (_projVec.x * 0.5 + 0.5) * rectW;
          const sy = (-_projVec.y * 0.5 + 0.5) * rectH;
          el.textContent = lb.text;
          el.style.color = lb.color;
          el.style.fontSize = lb.isCombo ? '15px' : '13px';
          el.style.opacity = String(Math.min(1, (1 - t) * 1.6));
          el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
        } else {
          el.style.opacity = '0';
        }
      }

      if (nowSec - lastMinimapAt > 0.16) {
        lastMinimapAt = nowSec;
        drawRadarMinimap(gs, anim.yaw);
      }
    };

    const tick = () => {
      if (pausedRef.current) {
        loopRunning = false;
        return;
      }
      renderSceneStep();
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    wakeLoopRef.current = () => {
      if (pausedRef.current) {
        lastTime = performance.now() / 1000;
        renderSceneStep();
        return;
      }
      if (!loopRunning) {
        loopRunning = true;
        lastTime = performance.now() / 1000;
        tick();
      }
    };

    wakeLoopRef.current();

    return () => {
      loopRunning = false;
      wakeLoopRef.current = null;
      syncEventsRef.current = null;
      if (turnTriggerRef) turnTriggerRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('contextmenu', onContextMenu);
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      textures.dispose();
      envTarget.dispose();
      wallGeo.dispose();
      floorGeo.dispose();
      ceilingGeo.dispose();
      pillarGeo.dispose();
      beamGeo.dispose();
      wallMat.dispose();
      floorMat.dispose();
      ceilingMat.dispose();
      pillarMat.dispose();
      surfacePlaneGeo.dispose();
      fireTongueGeo.dispose();
      fireCoreGeo.dispose();
      grassBladeGeo.dispose();
      grassBladeMat.dispose();
      cloverBudGeo.dispose();
      cloverBudMat.dispose();
      waterRippleGeo.dispose();
      waterRippleMat.dispose();
      voltSparkGeo.dispose();
      voltSparkMat.dispose();
      oilBubbleGeo.dispose();
      oilBubbleMat.dispose();
      brambleArchGeo.dispose();
      brambleArchMat.dispose();
      iceShardGeo.dispose();
      iceShardMat.dispose();
      for (const sm of Object.values(surfaceMaterials)) {
        sm.dispose();
      }
      renderer.dispose();
      if (domEl.parentElement === container) {
        container.removeChild(domEl);
      }
    };
  }, [turnTriggerRef]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-[#080a0f]">
      <div
        ref={mountRef}
        data-testid="dungeon-3d-viewport"
        aria-label="Emberclutch First-Person 3D Dungeon Viewport"
        className="w-full h-full cursor-crosshair"
      />

      {/* Pooled World-to-Screen Floating Combat Labels */}
      <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden">
        {Array.from({ length: MAX_FLOATING_LABELS }).map((_, i) => (
          <div
            key={i}
            ref={(el) => {
              labelElsRef.current[i] = el;
            }}
            style={{ opacity: 0, left: 0, top: 0 }}
            className="absolute font-mono-tabular font-extrabold tracking-wide whitespace-nowrap hud-text-shadow"
          />
        ))}
      </div>

      {/* Desktop Top-Right First-Person Radar Minimap */}
      <div
        className="hidden md:block fixed top-[66px] right-4 z-10 pointer-events-none p-1 rounded-sm bg-[#0b0d12]/88 border border-[#e2d6c2]/22 shadow-lg"
        aria-hidden="true"
      >
        <canvas ref={minimapRef} className="block" />
      </div>
    </div>
  );
};
