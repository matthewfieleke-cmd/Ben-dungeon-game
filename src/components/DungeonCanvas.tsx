import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CardinalFacing, Chicken, Enemy, GameState, Point, SurfaceType } from '../game/types';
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

const MAX_PARTICLES = 128;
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
  water: { color: 0x1d6fa5, emissive: 0x0c4a6e, emissiveIntensity: 0.35, roughness: 0.08, opacity: 0.86, y: 0.024 },
  electrified_water: { color: 0x38bdf8, emissive: 0xfacc15, emissiveIntensity: 1.15, roughness: 0.06, opacity: 0.92, y: 0.026 },
  oil: { color: 0x161118, emissive: 0x451a03, emissiveIntensity: 0.22, roughness: 0.05, opacity: 0.94, y: 0.022 },
  fire: { color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 0.72, roughness: 0.55, opacity: 0.88, y: 0.028 },
  ice: { color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.4, roughness: 0.1, opacity: 0.85, y: 0.025 },
  toxic_gas: { color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.75, roughness: 0.8, opacity: 0.52, y: 0.16 },
  steam: { color: 0xe2e8f0, emissive: 0x94a3b8, emissiveIntensity: 0.35, roughness: 0.9, opacity: 0.45, y: 0.22 },
  bramble: { color: 0x4d7c0f, emissive: 0x1a2e05, emissiveIntensity: 0.25, roughness: 0.85, opacity: 0.92, y: 0.03 },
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

  // Mutable animation & camera refs decoupled from React reconciliation
  const camAnimRef = useRef({
    wx: gameState.hero.x * TILE_WORLD_SIZE,
    wz: gameState.hero.y * TILE_WORLD_SIZE,
    yaw: facingToYaw(gameState.hero.facing),
    targetYaw: facingToYaw(gameState.hero.facing),
    pitch: -0.05,
    targetPitch: -0.05,
    bobPhase: 0,
    trauma: 0,
    swordSwingAt: -10,
    spellCastAt: -10,
    spellColor: 0xef5b25,
    floorTag: `${gameState.seed}-${gameState.floor}`,
  });

  const seenEventsRef = useRef<Set<number>>(new Set());
  const hitFlashUntilRef = useRef<Map<string, number>>(new Map());
  const hoverTileRef = useRef<Point | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  // Sync floor resets & ingest turn visual events into 3D shakes, swings, projectiles, and labels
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
    renderer.toneMappingExposure = 1.16;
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
    scene.background = new THREE.Color(0x090b10);
    scene.fog = new THREE.FogExp2(0x090b10, 0.036);

    // Mandatory studio PBR environment reflection map on all devices
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.46;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      70,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.12,
      58
    );
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    // First-person weapon & spell catalyst viewmodel rig attached to camera
    const fpRig = createFirstPersonRig();
    camera.add(fpRig.root);

    // Warm/Cool Studio + Dungeon Torch Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x6482fc, 0x1e1828, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffb86b, 0.78);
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
    }
    scene.add(keyLight);
    scene.add(keyLight.target);

    // Warm personal torch carried by the hero
    const heroTorch = new THREE.PointLight(0xffa94d, 5.4, 26, 1.32);
    camera.add(heroTorch);
    heroTorch.position.set(0.15, 0.1, -0.2);

    // 4 Pooled dynamic point lights assigned to nearest visible sconces / DNA shrine / fires
    const accentLights: THREE.PointLight[] = [];
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xf97316, 0, 11, 1.6);
      scene.add(pl);
      accentLights.push(pl);
    }

    const textures = createDungeonTextures(renderer);

    // Shared materials for instanced dungeon architecture
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wallColor,
      bumpMap: textures.wallBump,
      bumpScale: 0.09,
      roughness: 0.84,
      metalness: 0.08,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.floorColor,
      bumpMap: textures.floorBump,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.08,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ceilingColor,
      roughness: 0.92,
      metalness: 0.05,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x454f63,
      bumpMap: textures.wallBump,
      bumpScale: 0.06,
      roughness: 0.62,
      metalness: 0.22,
    });

    const wallGeo = new THREE.BoxGeometry(TILE_WORLD_SIZE, WALL_HEIGHT, TILE_WORLD_SIZE);
    const floorGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE, TILE_WORLD_SIZE);
    floorGeo.rotateX(-Math.PI / 2);
    const ceilingGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE, TILE_WORLD_SIZE);
    ceilingGeo.rotateX(Math.PI / 2);
    const pillarGeo = new THREE.BoxGeometry(0.42, WALL_HEIGHT, 0.42);
    const beamGeo = new THREE.BoxGeometry(TILE_WORLD_SIZE, 0.24, 0.34);

    const architectureGroup = new THREE.Group();
    scene.add(architectureGroup);

    const propsGroup = new THREE.Group();
    scene.add(propsGroup);

    const surfacesGroup = new THREE.Group();
    scene.add(surfacesGroup);

    const actorsGroup = new THREE.Group();
    scene.add(actorsGroup);

    // Hover & Targeting Highlights (disjoint Y offsets so zero Z-fighting)
    const hoverRingGeo = new THREE.RingGeometry(0.95, 1.15, 4);
    hoverRingGeo.rotateX(-Math.PI / 2);
    hoverRingGeo.rotateY(Math.PI / 4);
    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const hoverRing = new THREE.Mesh(hoverRingGeo, hoverRingMat);
    hoverRing.position.y = 0.032;
    hoverRing.visible = false;
    scene.add(hoverRing);

    // Instanced Enemy Telegraph Hazard Frames (up to 48 tiles)
    const telegraphGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE * 0.88, TILE_WORLD_SIZE * 0.88);
    telegraphGeo.rotateX(-Math.PI / 2);
    const telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const telegraphInst = new THREE.InstancedMesh(telegraphGeo, telegraphMat, 48);
    telegraphInst.frustumCulled = false;
    telegraphInst.count = 0;
    scene.add(telegraphInst);

    // Instanced Spell Range Tiles (up to 160 tiles)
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

    // Pooled 3D Particle InstancedMesh (Zero GC)
    const particleGeo = new THREE.BoxGeometry(1, 1, 1);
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
        const spd = (2.2 + Math.random() * 3.4) * speedScale;
        p.active = true;
        p.x = wx + (Math.random() - 0.5) * 0.3;
        p.y = wy + (Math.random() - 0.5) * 0.3;
        p.z = wz + (Math.random() - 0.5) * 0.3;
        p.vx = Math.cos(ang) * spd;
        p.vy = 1.6 + Math.random() * 2.8;
        p.vz = Math.sin(ang) * spd;
        p.size = 0.08 + Math.random() * 0.08;
        p.r = i % 3 === 0 ? 1 : _color.r;
        p.g = i % 3 === 0 ? 0.94 : _color.g;
        p.b = i % 3 === 0 ? 0.55 : _color.b;
        p.age = 0;
        p.life = 0.32 + Math.random() * 0.28;
      }
    };

    // Pooled 3D Spell Projectiles (up to 4 simultaneous)
    const projMeshes: THREE.Mesh[] = [];
    const projectiles: Projectile3D[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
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
        duration: 0.22,
      });
    }

    // Pooled Floating World-to-Screen Combat Numbers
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

    // Architecture & Dynamic Scene Caches
    let floorInstMesh: THREE.InstancedMesh | null = null;
    let wallInstMesh: THREE.InstancedMesh | null = null;
    let floorTileCoords: Point[] = [];
    let wallTileCoords: Point[] = [];
    let sconceList: Array<{ group: THREE.Group; wx: number; wz: number; gx: number; gy: number }> = [];
    let shrineHandle: { group: THREE.Group; helixGroup: THREE.Group; gx: number; gy: number } | null = null;
    let stairsGroup: { group: THREE.Group; gx: number; gy: number } | null = null;

    // Dedicated lightweight raycast targets (never scene.children recursively!)
    const raycastTargets: THREE.Object3D[] = [];
    const pickFloorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    pickFloorPlane.userData = { kind: 'ground' };
    scene.add(pickFloorPlane);

    // Dynamic Actor Caches
    const enemyMap = new Map<
      string,
      { handle: Enemy3DHandle; wx: number; wz: number; hitbox: THREE.Mesh; lastHp: number }
    >();
    const dyingGhosts: DyingEnemyGhost[] = [];
    const lootMap = new Map<string, { group: THREE.Group; gx: number; gy: number }>();
    let compEntry: {
      chickenKey: string;
      handle: Chicken3DHandle;
      wx: number;
      wz: number;
    } | null = null;

    // Dynamic Elemental Surface Meshes
    const surfacePlaneGeo = new THREE.PlaneGeometry(TILE_WORLD_SIZE * 0.92, TILE_WORLD_SIZE * 0.92);
    surfacePlaneGeo.rotateX(-Math.PI / 2);
    const fireTongueGeo = new THREE.ConeGeometry(0.19, 0.56, 5);
    const fireCoreGeo = new THREE.ConeGeometry(0.1, 0.32, 4);
    const surfaceMaterials: Record<Exclude<SurfaceType, 'none'>, THREE.MeshStandardMaterial> = {} as Record<
      Exclude<SurfaceType, 'none'>,
      THREE.MeshStandardMaterial
    >;
    for (const key of Object.keys(SURFACE_STYLES) as Array<Exclude<SurfaceType, 'none'>>) {
      const st = SURFACE_STYLES[key];
      surfaceMaterials[key] = new THREE.MeshStandardMaterial({
        color: st.color,
        emissive: st.emissive,
        emissiveIntensity: st.emissiveIntensity,
        roughness: st.roughness,
        metalness: key === 'water' || key === 'oil' || key === 'ice' ? 0.35 : 0.05,
        transparent: true,
        opacity: st.opacity,
        depthWrite: false,
      });
    }
    const fireTongueMat = new THREE.MeshBasicMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const fireCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    let lastSurfaceSignature = '';
    const fireFlames: THREE.Object3D[] = [];

    const rebuildFloorArchitecture = (gs: GameState) => {
      // Clear previous floor architecture & props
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
            // Only instantiate walls adjacent to at least 1 non-wall tile to keep instance count lean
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

            // Place corner architectural stone pillars where walls meet open floor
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

            // Deterministic 3D Wall Torch Sconces flush against north/south/east/west walls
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
                const sconce = createWallSconce3DModel();
                sconce.position.set(sx, 1.88, sz);
                sconce.rotation.y = sRot;
                propsGroup.add(sconce);
                sconceList.push({ group: sconce, wx: sx, wz: sz, gx: x, gy: y });
              }
            }

            if (t.terrain === 'shrine') {
              const built = createShrine3DModel(textures.contactShadow);
              built.group.position.set(wx, 0, wz);
              const hitbox = new THREE.Mesh(
                new THREE.CylinderGeometry(0.95, 0.95, 2.5, 8),
                new THREE.MeshBasicMaterial({ visible: false })
              );
              hitbox.position.y = 1.25;
              hitbox.userData = { kind: 'tile', gx: x, gy: y };
              built.group.add(hitbox);
              propsGroup.add(built.group);
              shrineHandle = { group: built.group, helixGroup: built.helixGroup, gx: x, gy: y };
            } else if (t.terrain === 'stairs') {
              const stGroup = createStairs3DModel();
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

      // Floor InstancedMesh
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

      // Wall InstancedMesh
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
        const bInst = new THREE.InstancedMesh(beamGeo, pillarMat, beamPositions.length);
        beamPositions.forEach((b, i) => {
          _pos.set(b.x, WALL_HEIGHT - 0.12, b.z);
          _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rotY);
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
      // Build compact signature of active surfaces so we only rebuild meshes when surfaces change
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

      while (surfacesGroup.children.length > 0) {
        surfacesGroup.remove(surfacesGroup.children[0]);
      }
      fireFlames.length = 0;

      for (let i = 0; i < floorTileCoords.length; i++) {
        const pt = floorTileCoords[i];
        const t = gs.tiles[pt.y][pt.x];
        if (t.surface === 'none' || !t.explored) continue;
        const style = SURFACE_STYLES[t.surface];
        const mat = surfaceMaterials[t.surface];
        const { wx, wz } = gridToWorld(pt.x, pt.y);

        const slab = new THREE.Mesh(surfacePlaneGeo, mat);
        slab.position.set(wx, style.y, wz);
        surfacesGroup.add(slab);

        if (t.surface === 'fire' && t.visible) {
          for (const [ox, oz] of [[-0.48, -0.36], [0.44, 0.34], [0.02, -0.04]]) {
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
        anim.pitch = -0.05;
        anim.targetPitch = -0.05;
        for (const [, entry] of enemyMap) actorsGroup.remove(entry.handle.group);
        enemyMap.clear();
        for (const [, l] of lootMap) propsGroup.remove(l.group);
        lootMap.clear();
        seenEventsRef.current.clear();
      }

      updateVisibilityShading(gs);
      syncDynamicSurfaces(gs);

      // Sync Ground Loot 3D models
      const liveLootIds = new Set<string>();
      for (const gl of gs.groundLoot) {
        liveLootIds.add(gl.id);
        let entry = lootMap.get(gl.id);
        if (!entry) {
          const group = createLoot3DModel(gl.item.kind, gl.item.rarity, textures.contactShadow);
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
        const key = `${chick.id}|${chick.visuals.primaryColor}|${chick.visuals.crestStyle}`;
        const { wx, wz } = gridToWorld(gs.companion.x, gs.companion.y);
        if (!compEntry || compEntry.chickenKey !== key) {
          if (compEntry) actorsGroup.remove(compEntry.handle.group);
          const handle = createChicken3DModel(chick.visuals, chick.breedTier, textures.contactShadow);
          handle.group.position.set(wx, 0, wz);
          actorsGroup.add(handle.group);
          compEntry = { chickenKey: key, handle, wx, wz };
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
          const handle = createEnemy3DModel(enemy.archetype, enemy.isBoss, textures.contactShadow);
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
          entry = { handle, wx, wz, hitbox, lastHp: enemy.hp };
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
        } else {
          entry.handle.statusRing.visible = false;
        }
      }

      for (const [id, entry] of Array.from(enemyMap.entries())) {
        if (!liveEnemyIds.has(id)) {
          // Give defeated enemy a 0.38s KO topple transition before removal
          entry.handle.group.remove(entry.hitbox);
          dyingGhosts.push({
            handle: entry.handle,
            wx: entry.wx,
            wz: entry.wz,
            bornAt: nowSec,
            duration: 0.38,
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

      // Update Enemy Telegraph InstancedMesh
      let telIdx = 0;
      for (const enemy of gs.enemies) {
        if (enemy.hp <= 0 || !enemy.telegraph) continue;
        for (const pt of enemy.telegraph.tiles) {
          if (telIdx >= 48) break;
          if (!gs.tiles[pt.y]?.[pt.x]?.visible) continue;
          const { wx, wz } = gridToWorld(pt.x, pt.y);
          _pos.set(wx, 0.03, wz);
          _quat.identity();
          _mat4.compose(_pos, _quat, _scale);
          telegraphInst.setMatrixAt(telIdx++, _mat4);
        }
      }
      telegraphInst.count = telIdx;
      telegraphInst.instanceMatrix.needsUpdate = true;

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

      // Process newly emitted VisualEvents
      for (const ev of gs.visualEvents) {
        if (seenEventsRef.current.has(ev.id)) continue;
        seenEventsRef.current.add(ev.id);

        const { wx, wz } = gridToWorld(ev.x, ev.y);

        if (ev.kind === 'shake') {
          anim.trauma = Math.min(1, anim.trauma + (ev.intensity && ev.intensity > 8 ? 0.65 : 0.42));
          continue;
        }

        if (ev.kind === 'damage' && ev.targetId) {
          hitFlashUntilRef.current.set(ev.targetId, nowSec + 0.14);
          if (ev.targetId === 'hero') {
            anim.trauma = Math.min(1, anim.trauma + 0.45);
          }
        }

        if (ev.kind === 'slash') {
          if (ev.fromX === gs.hero.x && ev.fromY === gs.hero.y) {
            anim.swordSwingAt = nowSec;
          }
          spawnBurst3D(wx, 1.05, wz, ev.color, 9, 0.9);
        } else if (ev.kind === 'projectile' && ev.fromX !== undefined && ev.fromY !== undefined) {
          anim.spellCastAt = nowSec;
          const pSlot = projectiles.find((p) => !p.active) ?? projectiles[0];
          const slotIdx = projectiles.indexOf(pSlot);
          const startW = gridToWorld(ev.fromX, ev.fromY);
          // Launch from hero's left spell catalyst hand
          const rightX = Math.cos(anim.yaw);
          const rightZ = -Math.sin(anim.yaw);
          pSlot.active = true;
          pSlot.fromX = startW.wx - rightX * 0.35;
          pSlot.fromY = EYE_HEIGHT - 0.22;
          pSlot.fromZ = startW.wz - rightZ * 0.35;
          pSlot.toX = wx;
          pSlot.toY = 0.85;
          pSlot.toZ = wz;
          pSlot.bornAt = nowSec;
          pSlot.duration = 0.22;
          (projMeshes[slotIdx].material as THREE.MeshBasicMaterial).color.set(ev.color);
          projMeshes[slotIdx].visible = true;
        } else if (ev.kind === 'combo' || ev.kind === 'burst' || ev.kind === 'death' || ev.kind === 'lightning_chain') {
          spawnBurst3D(wx, 0.85, wz, ev.color, ev.kind === 'combo' || ev.kind === 'death' ? 20 : 10, 1.25);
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
          else if (t.surface === 'water' || t.surface === 'electrified_water') ctx.fillStyle = '#0284c7';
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

      // Draw 3D First-Person View Cone + Hero Dot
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

    // Expose step-turn handler for keyboard Q/E & mobile turn buttons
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

    // Initial dungeon build & shader pre-warm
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

      // 1. Smoothly damp Hero 3D camera position & walk gait head-bob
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
      const bobY = Math.sin(anim.bobPhase) * Math.min(0.065, moveSpeed * 0.012);

      // Smoothly damp camera yaw & pitch
      anim.yaw += shortestAngleDelta(anim.yaw, anim.targetYaw) * dampFast;
      anim.pitch += (anim.targetPitch - anim.pitch) * dampFast;

      // Trauma-squared camera shake
      anim.trauma = Math.max(0, anim.trauma - dt * 2.4);
      const shakeAmt = anim.trauma * anim.trauma;
      const shakeYaw = (Math.random() - 0.5) * 0.09 * shakeAmt;
      const shakePitch = (Math.random() - 0.5) * 0.09 * shakeAmt;

      camera.position.set(anim.wx, EYE_HEIGHT + bobY, anim.wz);
      camera.rotation.set(anim.pitch + shakePitch, anim.yaw + shakeYaw, 0);

      // Keep directional shadow frustum anchored around hero
      keyLight.position.set(anim.wx + 8, 16, anim.wz + 7);
      keyLight.target.position.set(anim.wx, 0, anim.wz);

      // Subtle torchlight flicker
      heroTorch.intensity = 5.2 + Math.sin(nowSec * 9.5) * 0.25 + Math.cos(nowSec * 15.3) * 0.15;

      // 2. First-Person Viewmodel Animations (aspect-responsive for both desktop & portrait phone)
      const handX = Math.min(0.42, Math.max(0.18, camera.aspect * 0.35));
      const handY = camera.aspect < 0.8 ? -0.29 : -0.35;
      const idleSwayX = Math.sin(nowSec * 1.9) * 0.007;
      const idleSwayY = Math.cos(nowSec * 1.9 * 2) * 0.006 - bobY * 0.55;

      const swingElapsed = nowSec - anim.swordSwingAt;
      if (swingElapsed >= 0 && swingElapsed < 0.32) {
        const p = swingElapsed / 0.32;
        const slashArc = Math.sin(p * Math.PI);
        fpRig.swordPivot.position.set(handX - slashArc * 0.28, handY + slashArc * 0.1, -0.62 - slashArc * 0.2);
        fpRig.swordPivot.rotation.set(-0.48 - slashArc * 0.95, -0.38 + slashArc * 0.8, 0.32 + slashArc * 0.85);
      } else {
        fpRig.swordPivot.position.set(handX + idleSwayX, handY + idleSwayY, -0.62);
        fpRig.swordPivot.rotation.set(-0.48, -0.38, 0.32);
      }

      const castElapsed = nowSec - anim.spellCastAt;
      const castThrust = castElapsed >= 0 && castElapsed < 0.26 ? Math.sin((castElapsed / 0.26) * Math.PI) : 0;
      fpRig.orbPivot.position.set(-handX - idleSwayX, handY + 0.02 + idleSwayY + castThrust * 0.08, -0.6 - castThrust * 0.2);
      const orbCore = fpRig.orbPivot.getObjectByName('orbCore');
      if (orbCore) {
        orbCore.rotation.y = nowSec * 2.1;
        orbCore.rotation.x = nowSec * 1.3;
      }

      // 3. Companion 3D Glide, Hop, Wing Flap & Gaze
      if (compEntry && compEntry.handle.group.visible && gs.companion) {
        const cTarget = gridToWorld(gs.companion.x, gs.companion.y);
        const dx = cTarget.wx - compEntry.wx;
        const dz = cTarget.wz - compEntry.wz;
        compEntry.wx += dx * dampMed;
        compEntry.wz += dz * dampMed;
        const cMoving = Math.hypot(dx, dz);
        const hopY = Math.min(0.24, cMoving * 0.32) + Math.abs(Math.sin(nowSec * 3.8)) * 0.03;
        compEntry.handle.group.position.set(compEntry.wx, hopY, compEntry.wz);

        // Face nearest visible enemy or hero's forward direction
        let lookX = compEntry.wx - Math.sin(anim.yaw) * 3;
        let lookZ = compEntry.wz - Math.cos(anim.yaw) * 3;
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
        compEntry.handle.group.lookAt(lookX, hopY, lookZ);
        const flap = Math.sin(nowSec * 12) * (cMoving > 0.05 ? 0.55 : 0.12);
        compEntry.handle.wingL.rotation.z = flap;
        compEntry.handle.wingR.rotation.z = -flap;
        compEntry.handle.setFlash((hitFlashUntilRef.current.get('companion') ?? 0) > nowSec);
      }

      // 4. Enemies 3D Glide, Idle/Windup Posture, Hit-Flash & HP Billboarding
      for (const enemy of gs.enemies) {
        const entry = enemyMap.get(enemy.id);
        if (!entry || !entry.handle.group.visible) continue;
        const eTarget = gridToWorld(enemy.x, enemy.y);
        entry.wx += (eTarget.wx - entry.wx) * dampMed;
        entry.wz += (eTarget.wz - entry.wz) * dampMed;
        const bob = Math.sin(nowSec * 3.2 + enemy.x) * 0.035;
        entry.handle.group.position.set(entry.wx, Math.max(0, bob), entry.wz);
        entry.handle.group.lookAt(anim.wx, 0, anim.wz);
        entry.handle.setFlash((hitFlashUntilRef.current.get(enemy.id) ?? 0) > nowSec);

        if (enemy.archetype === 'voltaic_wisp') {
          entry.handle.animPart.rotation.y = nowSec * 2.6;
        } else if (enemy.telegraph) {
          entry.handle.animPart.position.y = 1.2 + Math.sin(nowSec * 14) * 0.08;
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
        g.handle.group.scale.setScalar(Math.max(0.05, 1 - t * 0.45));
      }

      // 5. Animate Shrine Helix, Loot Bob, Fire Tongues, Sconce Flames & Accent Lights
      if (shrineHandle && shrineHandle.group.visible) {
        shrineHandle.helixGroup.rotation.y = nowSec * 1.4;
        shrineHandle.helixGroup.position.y = 1.65 + Math.sin(nowSec * 2.4) * 0.08;
      }

      for (const [, lEntry] of lootMap) {
        if (!lEntry.group.visible) continue;
        const bob = lEntry.group.getObjectByName('bobGroup');
        if (bob) {
          bob.rotation.y = nowSec * 1.8;
          bob.position.y = 0.34 + Math.sin(nowSec * 3.2 + lEntry.gx) * 0.06;
        }
      }

      for (const f of fireFlames) {
        const ph = (f.userData.phase as number) || 0;
        f.scale.y = 0.8 + Math.sin(nowSec * 11 + ph) * 0.28;
      }

      // Assign the 4 pooled PointLights to nearest visible shrine / sconces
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
          flame.scale.y = 1.25 + Math.sin(nowSec * 13 + sc.wx) * 0.25;
        }
        if (lightIdx < accentLights.length && gs.tiles[sc.gy]?.[sc.gx]?.visible) {
          if (Math.hypot(sc.wx - anim.wx, sc.wz - anim.wz) < 16) {
            const pl = accentLights[lightIdx++];
            pl.color.setHex(0xf97316);
            pl.intensity = 2.4 + Math.sin(nowSec * 10 + sc.wz) * 0.3;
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

      // 7. Advance 3D Projectiles & Pooled Instanced Particles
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

      // 8. Project Floating World-to-Screen Combat Numbers (guarded by v.z >= -1 && v.z <= 1)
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
        // Render one crisp static backdrop frame behind open modals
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

    // Start loop immediately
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
      renderer.dispose();
      if (domEl.parentElement === container) {
        container.removeChild(domEl);
      }
    };
  }, [turnTriggerRef]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-[#090b10]">
      {/* Isolated Three.js WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="dungeon-3d-viewport"
        aria-label="Emberclutch First-Person 3D Dungeon Viewport"
        className="w-full h-full cursor-crosshair"
      />

      {/* Pooled World-to-Screen Floating Combat Labels (zero React re-renders) */}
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

      {/* Desktop Top-Right First-Person Radar Minimap with Live View Frustum Cone */}
      <div
        className="hidden md:block fixed top-[66px] right-4 z-10 pointer-events-none p-1 rounded-sm bg-[#0b0d12]/88 border border-[#e2d6c2]/22 shadow-lg"
        aria-hidden="true"
      >
        <canvas ref={minimapRef} className="block pixelated" />
      </div>
    </div>
  );
};
