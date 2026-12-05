import * as THREE from 'three';
import { ChickenVisuals, EnemyArchetype, LootRarity, BreedTier } from './types';

/**
 * Procedural Pixel-Art PBR Textures & Composite 3-12 Part 3D Models.
 * Zero external assets or 404s. Every actor, prop, and first-person rig is
 * assembled from 3-12 distinct parts with varied roughness/metalness and
 * grounded at y = 0 with a soft radial contact shadow disc at y = 0.015.
 */

export interface DungeonTextures {
  wallColor: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  floorColor: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  ceilingColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makePixelTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  isColor: boolean,
  maxAnisotropy: number,
  repeat = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  if (repeat !== 1) {
    tex.repeat.set(repeat, repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createDungeonTextures(renderer: THREE.WebGLRenderer): DungeonTextures {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Crisp 32x32 pixel-stone ashlar masonry albedo
  const wallColor = makePixelTexture(
    32,
    (ctx) => {
      ctx.fillStyle = '#181c24'; // dark mortar
      ctx.fillRect(0, 0, 32, 32);

      const courses = [
        { y: 1, h: 7, offsets: [1, 17] },
        { y: 9, h: 7, offsets: [-6, 10, 26] },
        { y: 17, h: 7, offsets: [2, 18] },
        { y: 25, h: 6, offsets: [-4, 12, 28] },
      ];
      const tones = ['#394254', '#333b4b', '#3f495c', '#2e3645'];
      let idx = 0;
      for (const c of courses) {
        for (const ox of c.offsets) {
          const bx = ox;
          const bw = 15;
          ctx.fillStyle = tones[idx++ % tones.length];
          ctx.fillRect(bx, c.y, bw, c.h);
          // Top pixel highlight & bottom bevel shadow
          ctx.fillStyle = '#505c73';
          ctx.fillRect(bx, c.y, bw, 1);
          ctx.fillStyle = '#222834';
          ctx.fillRect(bx, c.y + c.h - 1, bw, 1);
        }
      }
      // Subtle moss & crack pixels
      ctx.fillStyle = '#36533b';
      ctx.fillRect(5, 25, 2, 2);
      ctx.fillRect(21, 15, 2, 1);
      ctx.fillStyle = '#12151c';
      ctx.fillRect(13, 3, 1, 4);
    },
    true,
    maxAniso
  );

  // Matching linear grayscale bump map for physical stone mortar relief
  const wallBump = makePixelTexture(
    32,
    (ctx) => {
      ctx.fillStyle = '#222222';
      ctx.fillRect(0, 0, 32, 32);
      const courses = [
        { y: 1, h: 7, offsets: [1, 17] },
        { y: 9, h: 7, offsets: [-6, 10, 26] },
        { y: 17, h: 7, offsets: [2, 18] },
        { y: 25, h: 6, offsets: [-4, 12, 28] },
      ];
      for (const c of courses) {
        for (const ox of c.offsets) {
          ctx.fillStyle = '#cccccc';
          ctx.fillRect(ox, c.y, 15, c.h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ox, c.y, 15, 1);
        }
      }
    },
    false,
    maxAniso
  );

  // Crisp 32x32 pixel flagstone floor albedo
  const floorColor = makePixelTexture(
    32,
    (ctx) => {
      ctx.fillStyle = '#14171f';
      ctx.fillRect(0, 0, 32, 32);
      const slabs = [
        { x: 1, y: 1, w: 14, h: 14, col: '#2b3240' },
        { x: 16, y: 1, w: 15, h: 9, col: '#262c39' },
        { x: 16, y: 11, w: 15, h: 10, col: '#303847' },
        { x: 1, y: 16, w: 14, h: 15, col: '#282f3c' },
        { x: 16, y: 22, w: 15, h: 9, col: '#2c3342' },
      ];
      for (const s of slabs) {
        ctx.fillStyle = s.col;
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = '#3c4558';
        ctx.fillRect(s.x, s.y, s.w, 1);
        ctx.fillStyle = '#1c212b';
        ctx.fillRect(s.x, s.y + s.h - 1, s.w, 1);
      }
      ctx.fillStyle = '#334d38';
      ctx.fillRect(14, 15, 2, 2);
    },
    true,
    maxAniso
  );

  const floorBump = makePixelTexture(
    32,
    (ctx) => {
      ctx.fillStyle = '#1f1f1f';
      ctx.fillRect(0, 0, 32, 32);
      const slabs = [
        { x: 1, y: 1, w: 14, h: 14 },
        { x: 16, y: 1, w: 15, h: 9 },
        { x: 16, y: 11, w: 15, h: 10 },
        { x: 1, y: 16, w: 14, h: 15 },
        { x: 16, y: 22, w: 15, h: 9 },
      ];
      for (const s of slabs) {
        ctx.fillStyle = '#bdbdbd';
        ctx.fillRect(s.x, s.y, s.w, s.h);
      }
    },
    false,
    maxAniso
  );

  const ceilingColor = makePixelTexture(
    16,
    (ctx) => {
      ctx.fillStyle = '#141720';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#1d222e';
      ctx.fillRect(1, 1, 6, 14);
      ctx.fillRect(9, 1, 6, 14);
    },
    true,
    maxAniso
  );

  // Soft radial contact shadow texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  return {
    wallColor,
    wallBump,
    floorColor,
    floorBump,
    ceilingColor,
    contactShadow,
    dispose: () => {
      wallColor.dispose();
      wallBump.dispose();
      floorColor.dispose();
      floorBump.dispose();
      ceilingColor.dispose();
      contactShadow.dispose();
    },
  };
}

export function createContactShadowDisc(shadowTex: THREE.CanvasTexture, radius = 0.65): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  return mesh;
}

/**
 * First-Person Viewmodel Rig (attached to Camera):
 * - Right hand: 6-part Runed Steel Broadsword
 * - Left hand: 4-part Arcane Spell Catalyst Gauntlet & Floating Crystal Orb
 */
export interface FirstPersonViewRig {
  root: THREE.Group;
  swordPivot: THREE.Group;
  orbPivot: THREE.Group;
  orbCoreMat: THREE.MeshStandardMaterial;
}

export function createFirstPersonRig(): FirstPersonViewRig {
  const root = new THREE.Group();

  // Right Hand: Runed Broadsword (6 distinct parts, sleek angled first-person RPG framing)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.42, -0.36, -0.62);
  swordPivot.rotation.set(-0.48, -0.38, 0.32);

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.86, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe59a38, roughness: 0.25, metalness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.85,
    roughness: 0.35,
    metalness: 0.15,
  });

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), brassMat);
  pommel.position.set(0, -0.12, 0);
  swordPivot.add(pommel);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.14, 8), gripMat);
  grip.position.set(0, -0.04, 0);
  swordPivot.add(grip);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.024, 0.036), brassMat);
  guard.position.set(0, 0.035, 0);
  swordPivot.add(guard);

  const bladeLower = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.34, 0.014), steelMat);
  bladeLower.position.set(0, 0.215, 0);
  swordPivot.add(bladeLower);

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.033, 0.11, 4), steelMat);
  bladeTip.rotation.y = Math.PI / 4;
  bladeTip.scale.set(1, 1, 0.35);
  bladeTip.position.set(0, 0.44, 0);
  swordPivot.add(bladeTip);

  const fullerRune = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.22, 0.018), runeMat);
  fullerRune.position.set(0, 0.19, 0);
  swordPivot.add(fullerRune);

  root.add(swordPivot);

  // Left Hand: Arcane Catalyst Gauntlet & Floating Crystal (4 distinct parts)
  const orbPivot = new THREE.Group();
  orbPivot.position.set(-0.42, -0.35, -0.6);
  orbPivot.rotation.set(-0.12, 0.28, -0.14);

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c3a, roughness: 0.52, metalness: 0.72 });
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8), ironMat);
  cuff.rotation.x = Math.PI / 3;
  cuff.position.set(0, -0.07, 0.07);
  orbPivot.add(cuff);

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.08, 0.015), brassMat);
    prong.position.set(Math.cos(ang) * 0.052, 0.025, Math.sin(ang) * 0.052);
    prong.rotation.z = -Math.cos(ang) * 0.28;
    orbPivot.add(prong);
  }

  const orbCoreMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.1,
  });
  const orbCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), orbCoreMat);
  orbCore.position.set(0, 0.075, 0);
  orbCore.name = 'orbCore';
  orbPivot.add(orbCore);

  root.add(orbPivot);

  return { root, swordPivot, orbPivot, orbCoreMat };
}

/**
 * Composite 9-Part 3D DNA Battle Chicken Companion
 * Driven directly by decoded genetic visuals (primary, secondary, comb, crestStyle, tailPlume, auraColor).
 */
export interface Chicken3DHandle {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  headGroup: THREE.Group;
  setFlash: (flashing: boolean) => void;
}

export function createChicken3DModel(
  visuals: ChickenVisuals,
  breedTier: BreedTier,
  shadowTex: THREE.CanvasTexture
): Chicken3DHandle {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(shadowTex, 0.55));

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visuals.primaryColor),
    roughness: 0.68,
    metalness: 0.08,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visuals.secondaryColor),
    roughness: 0.42,
    metalness: 0.18,
  });
  const combMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visuals.combColor),
    roughness: 0.35,
    metalness: 0.12,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xb45309,
    emissiveIntensity: 0.4,
    roughness: 0.22,
    metalness: 0.88,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.15, metalness: 0.4 });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const bodyMeshes: Array<{ mesh: THREE.Mesh; orig: THREE.Material }> = [];
  const register = (mesh: THREE.Mesh) => {
    bodyMeshes.push({ mesh, orig: mesh.material as THREE.Material });
    return mesh;
  };

  // Rare breed glowing ground rune ring
  if ((breedTier === 'Exotic' || breedTier === 'Mythic') && visuals.auraColor) {
    const ringGeo = new THREE.RingGeometry(0.42, 0.54, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(visuals.auraColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.022;
    group.add(ring);
  }

  // 1-2. Legs & Spurs
  for (const sx of [-0.13, 0.13]) {
    const leg = register(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), beakMat));
    leg.position.set(sx, 0.12, 0);
    group.add(leg);
    const foot = register(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.16), beakMat));
    foot.position.set(sx, 0.02, 0.03);
    group.add(foot);
  }

  // 3. Plump Voxel Body
  const body = register(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.52), primaryMat));
  body.position.set(0, 0.41, 0);
  group.add(body);

  // 4. Armored Breastplate / Collar Trim
  const breast = register(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.12), goldMat));
  breast.position.set(0, 0.42, 0.24);
  group.add(breast);

  // 5-6. Articulated Left & Right Wings
  const wingGeo = new THREE.BoxGeometry(0.09, 0.24, 0.36);
  const wingL = register(new THREE.Mesh(wingGeo, secondaryMat));
  wingL.position.set(-0.26, 0.43, -0.02);
  group.add(wingL);

  const wingR = register(new THREE.Mesh(wingGeo, secondaryMat));
  wingR.position.set(0.26, 0.43, -0.02);
  group.add(wingR);

  // 7. Tail Plume (DNA-driven)
  const tailCount = visuals.tailPlume === 'phoenix' ? 3 : visuals.tailPlume === 'voltaic' ? 2 : 1;
  for (let i = 0; i < tailCount; i++) {
    const feather = register(
      new THREE.Mesh(new THREE.BoxGeometry(0.1 + i * 0.04, 0.28 + i * 0.06, 0.18), secondaryMat)
    );
    feather.position.set((i - (tailCount - 1) / 2) * 0.09, 0.56 + i * 0.04, -0.3 - i * 0.05);
    feather.rotation.x = -0.45;
    group.add(feather);
  }

  // 8-9. Head, Beak, Wattle & Genetic Crest
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.18);

  const head = register(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.28), primaryMat));
  headGroup.add(head);

  const beak = register(new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 4), beakMat));
  beak.rotation.x = Math.PI / 2;
  beak.rotation.z = Math.PI / 4;
  beak.position.set(0, -0.01, 0.21);
  headGroup.add(beak);

  const wattle = register(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), combMat));
  wattle.position.set(0, -0.12, 0.14);
  headGroup.add(wattle);

  for (const ex of [-0.155, 0.155]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), eyeMat);
    eye.position.set(ex, 0.04, 0.06);
    headGroup.add(eye);
  }

  if (visuals.crestStyle === 'crown' || visuals.crestStyle === 'halo') {
    const crown = register(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.12, 6), goldMat));
    crown.position.set(0, 0.2, 0);
    headGroup.add(crown);
  } else {
    const crestMat =
      visuals.crestStyle === 'crystal'
        ? new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.7, roughness: 0.15, metalness: 0.3 })
        : combMat;
    const comb = register(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.22), crestMat));
    comb.position.set(0, 0.19, 0.01);
    headGroup.add(comb);
  }

  group.add(headGroup);

  const setFlash = (flashing: boolean) => {
    for (const item of bodyMeshes) {
      item.mesh.material = flashing ? flashMat : item.orig;
    }
  };

  return { group, wingL, wingR, headGroup, setFlash };
}

/**
 * Composite 5-10 Part 3D Enemy Models for all 5 Archetypes
 */
export interface Enemy3DHandle {
  group: THREE.Group;
  animPart: THREE.Object3D;
  hpFill: THREE.Mesh;
  statusRing: THREE.Mesh;
  setFlash: (flashing: boolean) => void;
}

export function createEnemy3DModel(
  archetype: EnemyArchetype,
  isBoss: boolean,
  shadowTex: THREE.CanvasTexture
): Enemy3DHandle {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(shadowTex, isBoss ? 0.95 : 0.7));

  const bodyMeshes: Array<{ mesh: THREE.Mesh; orig: THREE.Material }> = [];
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const reg = (mesh: THREE.Mesh) => {
    bodyMeshes.push({ mesh, orig: mesh.material as THREE.Material });
    return mesh;
  };

  let animPart: THREE.Object3D = group;

  if (archetype === 'mire_stalker') {
    const hideMat = new THREE.MeshStandardMaterial({ color: 0x467349, roughness: 0.78, metalness: 0.08 });
    const spineMat = new THREE.MeshStandardMaterial({ color: 0x243f26, roughness: 0.45, metalness: 0.22 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.6, roughness: 0.2 });

    const torso = reg(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.92), hideMat));
    torso.position.set(0, 0.54, 0);
    group.add(torso);

    const head = reg(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.48), hideMat));
    head.position.set(0, 0.68, 0.46);
    group.add(head);
    animPart = head;

    for (const ex of [-0.16, 0.16]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.06), eyeMat);
      eye.position.set(ex, 0.08, 0.23);
      head.add(eye);
    }

    for (let i = 0; i < 3; i++) {
      const spine = reg(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 4), spineMat));
      spine.position.set(0, 0.88, 0.18 - i * 0.28);
      group.add(spine);
    }

    for (const [lx, lz] of [[-0.32, 0.28], [0.32, 0.28], [-0.32, -0.28], [0.32, -0.28]]) {
      const leg = reg(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), spineMat));
      leg.position.set(lx, 0.21, lz);
      group.add(leg);
    }
  } else if (archetype === 'cinder_cultist') {
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.82, metalness: 0.06 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.84 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.9, metalness: 0.1 });
    const flameMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf97316, emissiveIntensity: 1.8, roughness: 0.2 });

    const robe = reg(new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.38, 8), robeMat));
    robe.position.set(0, 0.69, 0);
    group.add(robe);

    const mantle = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.26, 8), trimMat));
    mantle.position.set(0, 1.18, 0);
    group.add(mantle);

    const hood = reg(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.44), robeMat));
    hood.position.set(0, 1.48, 0.02);
    group.add(hood);

    const faceVoid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.1), darkMat);
    faceVoid.position.set(0, 1.46, 0.2);
    group.add(faceVoid);

    for (const ex of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), flameMat);
      eye.position.set(ex, 1.48, 0.25);
      group.add(eye);
    }

    const staffGroup = new THREE.Group();
    staffGroup.position.set(0.46, 0.85, 0.22);
    const shaft = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.65, 6), trimMat));
    staffGroup.add(shaft);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), flameMat);
    orb.position.set(0, 0.92, 0);
    staffGroup.add(orb);
    group.add(staffGroup);
    animPart = staffGroup;
  } else if (archetype === 'basalt_golem') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c606b, roughness: 0.85, metalness: 0.15 });
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x3f434c, roughness: 0.55, metalness: 0.38 });
    const magmaMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xea580c, emissiveIntensity: 1.7, roughness: 0.25 });

    for (const lx of [-0.28, 0.28]) {
      const leg = reg(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.34), slabMat));
      leg.position.set(lx, 0.31, 0);
      group.add(leg);
    }

    const torso = reg(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.82, 0.62), stoneMat));
    torso.position.set(0, 1.0, 0);
    group.add(torso);

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.66), magmaMat);
    core.position.set(0, 1.02, 0);
    group.add(core);

    const head = reg(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.44), slabMat));
    head.position.set(0, 1.56, 0.06);
    group.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.06), magmaMat);
    visor.position.set(0, 1.58, 0.27);
    group.add(visor);

    const arms = new THREE.Group();
    arms.position.set(0, 1.15, 0);
    for (const ax of [-0.64, 0.64]) {
      const arm = reg(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.82, 0.32), stoneMat));
      arm.position.set(ax, -0.22, 0.12);
      arms.add(arm);
    }
    group.add(arms);
    animPart = arms;
  } else if (archetype === 'voltaic_wisp') {
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 2.0, roughness: 0.1 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.8, roughness: 0.22, metalness: 0.88 });

    const floatRoot = new THREE.Group();
    floatRoot.position.set(0, 1.05, 0);

    const core = reg(new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat));
    floatRoot.add(core);

    const ring1 = reg(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 18), ringMat));
    ring1.rotation.x = Math.PI / 3;
    floatRoot.add(ring1);

    const ring2 = reg(new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 6, 18), ringMat));
    ring2.rotation.y = Math.PI / 3;
    floatRoot.add(ring2);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const shard = reg(new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), ringMat));
      shard.position.set(Math.cos(a) * 0.62, Math.sin(a * 2) * 0.12, Math.sin(a) * 0.62);
      floatRoot.add(shard);
    }

    group.add(floatRoot);
    animPart = floatRoot;
  } else {
    // obsidian_warden (Floor 3 Boss)
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x1b1926, roughness: 0.24, metalness: 0.82 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.92 });
    const fireMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xef4444, emissiveIntensity: 2.0, roughness: 0.2 });

    for (const lx of [-0.34, 0.34]) {
      const leg = reg(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.78, 0.38), obsMat));
      leg.position.set(lx, 0.39, 0);
      group.add(leg);
    }

    const cuirass = reg(new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.98, 0.68), obsMat));
    cuirass.position.set(0, 1.22, 0);
    group.add(cuirass);

    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), fireMat);
    heart.position.set(0, 1.24, 0.32);
    group.add(heart);

    for (const px of [-0.72, 0.72]) {
      const pauldron = reg(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.52), goldMat));
      pauldron.position.set(px, 1.56, 0);
      group.add(pauldron);
    }

    const helm = reg(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.48), obsMat));
    helm.position.set(0, 1.94, 0.04);
    group.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.06), fireMat);
    visor.position.set(0, 1.94, 0.28);
    group.add(visor);

    for (const hx of [-0.3, 0.3]) {
      const horn = reg(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.48, 5), goldMat));
      horn.position.set(hx, 2.28, 0.04);
      horn.rotation.z = hx > 0 ? -0.35 : 0.35;
      group.add(horn);
    }

    const weaponGroup = new THREE.Group();
    weaponGroup.position.set(0.84, 1.25, 0.28);
    const blade = reg(new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.75, 0.06), fireMat));
    blade.position.y = 0.4;
    weaponGroup.add(blade);
    const cross = reg(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.12), goldMat));
    cross.position.y = -0.35;
    weaponGroup.add(cross);
    group.add(weaponGroup);
    animPart = weaponGroup;
  }

  // World-space Billboard HP Bar above enemy head
  const barY = isBoss ? 2.62 : 1.92;
  const barW = isBoss ? 1.45 : 0.98;
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW + 0.06, 0.13),
    new THREE.MeshBasicMaterial({ color: 0x090b10, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, barY, 0);
  hpBg.name = 'hpBillboard';
  group.add(hpBg);

  const hpFillGeo = new THREE.PlaneGeometry(barW, 0.08);
  hpFillGeo.translate(barW / 2, 0, 0.005);
  const hpFill = new THREE.Mesh(
    hpFillGeo,
    new THREE.MeshBasicMaterial({ color: isBoss ? 0xf59e0b : 0xef4444, side: THREE.DoubleSide })
  );
  hpFill.position.set(-barW / 2, 0, 0);
  hpBg.add(hpFill);

  // Status floor ring (frozen / burning / shocked)
  const sRingGeo = new THREE.RingGeometry(0.55, 0.68, 20);
  sRingGeo.rotateX(-Math.PI / 2);
  const statusRing = new THREE.Mesh(
    sRingGeo,
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
  );
  statusRing.position.y = 0.028;
  statusRing.visible = false;
  group.add(statusRing);

  const setFlash = (flashing: boolean) => {
    for (const item of bodyMeshes) {
      item.mesh.material = flashing ? flashMat : item.orig;
    }
  };

  return { group, animPart, hpFill, statusRing, setFlash };
}

/**
 * 3D Crypt DNA Shrine (8-part altar + rotating Double-Helix DNA hologram)
 */
export function createShrine3DModel(shadowTex: THREE.CanvasTexture): {
  group: THREE.Group;
  helixGroup: THREE.Group;
} {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(shadowTex, 1.05));

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4354, roughness: 0.76, metalness: 0.16 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe59a38, roughness: 0.24, metalness: 0.88 });
  const basinMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 0.28, 8), stoneMat);
  base.position.y = 0.14;
  group.add(base);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.52, 8), stoneMat);
  pedestal.position.y = 0.54;
  group.add(pedestal);

  const goldCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.08, 8), goldMat);
  goldCollar.position.y = 0.82;
  group.add(goldCollar);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.06, 12), basinMat);
  basin.position.y = 0.88;
  group.add(basin);

  // Rotating 3D Double-Helix DNA Hologram
  const helixGroup = new THREE.Group();
  helixGroup.position.y = 1.65;

  const strandAMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.6, roughness: 0.2 });
  const strandBMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.5, roughness: 0.2 });
  const rungMat = new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 1.2, roughness: 0.3 });

  const rungs = 8;
  for (let i = 0; i < rungs; i++) {
    const t = i / (rungs - 1) - 0.5;
    const y = t * 1.15;
    const ang = i * 0.72;
    const r = 0.28;

    const nodeA = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), strandAMat);
    nodeA.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    helixGroup.add(nodeA);

    const nodeB = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), strandBMat);
    nodeB.position.set(-Math.cos(ang) * r, y, -Math.sin(ang) * r);
    helixGroup.add(nodeB);

    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, r * 2, 6), rungMat);
    rung.position.y = y;
    rung.rotation.z = Math.PI / 2;
    rung.rotation.y = -ang;
    helixGroup.add(rung);
  }

  group.add(helixGroup);
  return { group, helixGroup };
}

/**
 * 3D Spiral Descent Stairwell Monument
 */
export function createStairs3DModel(): THREE.Group {
  const group = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe59a38, roughness: 0.28, metalness: 0.82 });
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x4b5568, roughness: 0.78, metalness: 0.15 });
  const abyssMat = new THREE.MeshBasicMaterial({ color: 0x050609 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.6, roughness: 0.2 });

  // Dark stairwell opening flush above floor
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), abyssMat);
  opening.rotation.x = -Math.PI / 2;
  opening.position.y = 0.02;
  group.add(opening);

  // Brass curb frame (4 bars)
  for (const [bx, bz, bw, bd] of [
    [0, -1.0, 2.12, 0.14],
    [0, 1.0, 2.12, 0.14],
    [-1.0, 0, 0.14, 1.9],
    [1.0, 0, 0.14, 1.9],
  ]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.12, bd), rimMat);
    curb.position.set(bx, 0.06, bz);
    group.add(curb);
  }

  // Visible stepped stone treads descending into the crypt
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.38), stepMat);
    step.position.set(0, 0.03 - i * 0.05, -0.65 + i * 0.42);
    group.add(step);
  }

  // 4 Corner Beacon Bollards so the exit reads clearly in 3D first-person view
  for (const [cx, cz] of [[-0.98, -0.98], [0.98, -0.98], [-0.98, 0.98], [0.98, 0.98]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.48, 6), rimMat);
    post.position.set(cx, 0.24, cz);
    group.add(post);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), beaconMat);
    gem.position.set(cx, 0.54, cz);
    group.add(gem);
  }

  return group;
}

/**
 * 3D Ground Loot (Potion Flask or Rarity Forged Weapon)
 */
export function createLoot3DModel(
  kind: 'equipment' | 'consumable',
  rarity: LootRarity,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(shadowTex, 0.42));

  const rarityColors: Record<LootRarity, number> = {
    common: 0xcbd5e1,
    uncommon: 0x4ade80,
    rare: 0x38bdf8,
    epic: 0xc084fc,
    mythic: 0xf59e0b,
  };
  const col = rarityColors[rarity];

  const glowMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.35,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe59a38, roughness: 0.24, metalness: 0.88 });
  const corkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85, metalness: 0.05 });

  // Rarity halo ring on floor
  const ringGeo = new THREE.RingGeometry(0.28, 0.36, 16);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
  );
  ring.position.y = 0.02;
  group.add(ring);

  const bobGroup = new THREE.Group();
  bobGroup.name = 'bobGroup';
  bobGroup.position.y = 0.32;

  if (kind === 'consumable') {
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 1), glowMat);
    bobGroup.add(bulb);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8), metalMat);
    neck.position.y = 0.2;
    bobGroup.add(neck);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.08, 8), corkMat);
    cork.position.y = 0.29;
    bobGroup.add(cork);
  } else {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.03), glowMat);
    blade.rotation.z = 0.45;
    bobGroup.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), metalMat);
    guard.position.set(0.08, -0.14, 0);
    guard.rotation.z = 0.45;
    bobGroup.add(guard);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), corkMat);
    hilt.position.set(0.14, -0.24, 0);
    hilt.rotation.z = 0.45;
    bobGroup.add(hilt);
  }

  group.add(bobGroup);
  return group;
}

/**
 * 3D Wall Torch Sconce mounted flush against interior stone walls
 */
export function createWallSconce3DModel(): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.55, metalness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3410, roughness: 0.85, metalness: 0.05 });
  const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.04), ironMat);
  group.add(plate);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.22), ironMat);
  arm.position.set(0, -0.04, 0.11);
  group.add(arm);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.36, 6), woodMat);
  shaft.position.set(0, 0.1, 0.2);
  shaft.rotation.x = 0.2;
  group.add(shaft);

  const flameOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), outerFlameMat);
  flameOuter.position.set(0, 0.32, 0.24);
  flameOuter.scale.set(0.85, 1.45, 0.85);
  flameOuter.name = 'flame';
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), innerFlameMat);
  flameInner.position.set(0, 0.31, 0.24);
  flameOuter.add(flameInner);

  return group;
}
