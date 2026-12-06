import * as THREE from 'three';
import { BreedTier, ChickenVisuals, EnemyArchetype, LootItem, LootRarity } from './types';
import { getWeaponArchetype, getWeaponEnchantment, WeaponArchetype } from './weapons';
import wallAlbedoSrc from '../assets/images/crypt_ashlar_wall_1796504891778.jpg';
import floorAlbedoSrc from '../assets/images/crypt_flagstone_floor_1796504891178.jpg';
import ceilingAlbedoSrc from '../assets/images/vault_stone_ceiling_1796504892837.jpg';

/**
 * Hyper-Realistic PBR Textures, 6 Bespoke Sculpted 3D Weapons, Articulated First-Person Gauntlets,
 * Sculpted Organic Avian Companion, and Multi-Part Articulated Crypt Enemies.
 */

const WALL_ALBEDO_URL = wallAlbedoSrc;
const FLOOR_ALBEDO_URL = floorAlbedoSrc;
const CEILING_ALBEDO_URL = ceilingAlbedoSrc;

export interface DungeonTextures {
  wallColor: THREE.Texture;
  wallBump: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  floorColor: THREE.Texture;
  floorBump: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  ceilingColor: THREE.Texture;
  steelColor: THREE.CanvasTexture;
  steelBump: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  waterPoolColor: THREE.CanvasTexture;
  oilSlickColor: THREE.CanvasTexture;
  grassPatchColor: THREE.CanvasTexture;
  bramblePatchColor: THREE.CanvasTexture;
  slashArcAlpha: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeSmoothTexture(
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
  ctx.imageSmoothingEnabled = true;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  if (repeat !== 1) {
    tex.repeat.set(repeat, repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createDungeonTextures(
  renderer: THREE.WebGLRenderer,
  onAsyncTextureLoaded?: (slot: 'wall' | 'floor' | 'ceiling', tex: THREE.Texture) => void
): DungeonTextures {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loadedTextures: THREE.Texture[] = [];

  // High-resolution procedural fallback stone albedo (displayed immediately before 8K JPG decode)
  const wallFallback = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#1b1f27';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rh + 3;
        const h = rh - 6;
        const offset = (r % 2) * (s * 0.25);
        for (let c = -1; c < 3; c++) {
          const x = c * (s * 0.5) + offset + 3;
          const w = s * 0.5 - 6;
          const g = ctx.createLinearGradient(x, y, x, y + h);
          g.addColorStop(0, '#464f61');
          g.addColorStop(0.5, '#353d4c');
          g.addColorStop(1, '#262c38');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w, h);
        }
      }
    },
    true,
    maxAniso
  );

  const wallBump = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#181818';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rh + 4;
        const h = rh - 8;
        const offset = (r % 2) * (s * 0.25);
        for (let c = -1; c < 3; c++) {
          const x = c * (s * 0.5) + offset + 4;
          const w = s * 0.5 - 8;
          ctx.fillStyle = '#c8c8c8';
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = '#ececec';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        }
      }
      // Fine stone pitting & chisel micro-relief
      for (let i = 0; i < 420; i++) {
        const px = (i * 73) % s;
        const py = (i * 137) % s;
        const shade = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.24)';
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.arc(px, py, 1 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso
  );

  const wallRoughness = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 180; i++) {
        const px = (i * 97) % s;
        const py = (i * 53) % s;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(90,90,90,0.28)' : 'rgba(240,240,240,0.22)';
        ctx.beginPath();
        ctx.arc(px, py, 4 + (i % 9), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso
  );

  const floorFallback = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#151921';
      ctx.fillRect(0, 0, s, s);
      const slabs = [
        [4, 4, 120, 118, '#2f3746'],
        [130, 4, 122, 78, '#2a313f'],
        [130, 88, 122, 82, '#343d4e'],
        [4, 128, 120, 124, '#2b3342'],
        [130, 176, 122, 76, '#303848'],
      ] as const;
      for (const [x, y, w, h, col] of slabs) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      }
    },
    true,
    maxAniso
  );

  const floorBump = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#1c1c1c';
      ctx.fillRect(0, 0, s, s);
      const slabs = [
        [4, 4, 120, 118],
        [130, 4, 122, 78],
        [130, 88, 122, 82],
        [4, 128, 120, 124],
        [130, 176, 122, 76],
      ] as const;
      for (const [x, y, w, h] of slabs) {
        ctx.fillStyle = '#c4c4c4';
        ctx.fillRect(x, y, w, h);
      }
      for (let i = 0; i < 360; i++) {
        const px = (i * 61) % s;
        const py = (i * 113) % s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(px, py, 3 + (i % 5), 2 + (i % 3));
      }
    },
    false,
    maxAniso
  );

  const floorRoughness = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#bcbcbc';
      ctx.fillRect(0, 0, s, s);
      // Subtle damp stone sheen patches
      for (let i = 0; i < 45; i++) {
        const px = (i * 83) % s;
        const py = (i * 149) % s;
        const g = ctx.createRadialGradient(px, py, 2, px, py, 26);
        g.addColorStop(0, 'rgba(65,65,65,0.55)');
        g.addColorStop(1, 'rgba(188,188,188,0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - 26, py - 26, 52, 52);
      }
    },
    false,
    maxAniso
  );

  const ceilingFallback = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#161a23';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#2a3140';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, s - 16, s - 16);
      ctx.strokeRect(36, 36, s - 72, s - 72);
    },
    true,
    maxAniso
  );

  // Pattern-welded Damascus Steel Albedo & Micro-Grain Bump Map for Weapons
  const steelColor = makeSmoothTexture(
    256,
    (ctx, s) => {
      const base = ctx.createLinearGradient(0, 0, s, s);
      base.addColorStop(0, '#d8e0ea');
      base.addColorStop(0.5, '#aeb9c7');
      base.addColorStop(1, '#dce4ee');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);

      ctx.lineWidth = 1.6;
      for (let y = -40; y < s + 40; y += 7) {
        ctx.strokeStyle = y % 14 === 0 ? 'rgba(58,68,84,0.34)' : 'rgba(248,250,252,0.32)';
        ctx.beginPath();
        for (let x = 0; x <= s; x += 8) {
          const wy = y + Math.sin(x * 0.065 + y * 0.04) * 9 + Math.cos(x * 0.13) * 3;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    },
    true,
    maxAniso,
    2
  );

  const steelBump = makeSmoothTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      ctx.lineWidth = 1.4;
      for (let y = -40; y < s + 40; y += 6) {
        ctx.strokeStyle = y % 12 === 0 ? '#5c5c5c' : '#a8a8a8';
        ctx.beginPath();
        for (let x = 0; x <= s; x += 8) {
          const wy = y + Math.sin(x * 0.065 + y * 0.04) * 9;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    },
    false,
    maxAniso,
    2
  );

  // Braided Cord-Wrapped Leather Grip Bump
  const leatherBump = makeSmoothTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#555555';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        const g = ctx.createLinearGradient(0, y, 0, y + 16);
        g.addColorStop(0, '#222222');
        g.addColorStop(0.5, '#e5e5e5');
        g.addColorStop(1, '#222222');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, s, 15);
      }
    },
    false,
    maxAniso,
    3
  );

  // Turned Dark Ash-Wood Grain Albedo
  const woodColor = makeSmoothTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#4a2c18';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 3) {
        ctx.fillStyle = x % 6 === 0 ? 'rgba(28,14,6,0.38)' : 'rgba(120,76,42,0.26)';
        ctx.fillRect(x, 0, 2, s);
      }
    },
    true,
    maxAniso,
    2
  );

  // Specular Liquid Ripple Bump Map for Water & Oil Pools
  const waterBump = makeSmoothTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 28; i++) {
        const cx = ((i * 47) % (s - 24)) + 12;
        const cy = ((i * 89) % (s - 24)) + 12;
        const r = 8 + (i % 14);
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, '#d8d8d8');
        g.addColorStop(0.6, '#585858');
        g.addColorStop(1, '#808080');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    false,
    maxAniso,
    2
  );

  // Tapered Crescent Slash Ribbon Alpha/Luminance Map
  const slashArcAlpha = (() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const hGrad = ctx.createLinearGradient(0, 0, 256, 0);
    hGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.22, 'rgba(255,255,255,0.45)');
    hGrad.addColorStop(0.78, 'rgba(255,255,255,1)');
    hGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 256, 64);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 64);
    vGrad.addColorStop(0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.18, 'rgba(255,255,255,1)');
    vGrad.addColorStop(0.55, 'rgba(255,255,255,0.65)');
    vGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 64);

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  })();

  // Soft Radial Contact Shadow Disc Texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // Helper for organic, non-square floor surface patches with soft shoreline alpha masks
  const makeOrganicPatchTexture = (
    drawInner: (ctx: CanvasRenderingContext2D, s: number) => void
  ): THREE.CanvasTexture => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;

    drawInner(ctx, size);

    // Mask into an organic multi-lobed puddle/patch silhouette so tiles never look like harsh squares
    ctx.globalCompositeOperation = 'destination-in';
    const maskGrad = ctx.createRadialGradient(128, 128, 62, 128, 128, 125);
    maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
    maskGrad.addColorStop(0.76, 'rgba(255,255,255,0.98)');
    maskGrad.addColorStop(0.92, 'rgba(255,255,255,0.62)');
    maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = maskGrad;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.12) {
      const r =
        114 +
        Math.sin(a * 3 + 0.7) * 7 +
        Math.cos(a * 5 - 0.4) * 5 +
        Math.sin(a * 7 + 1.2) * 3;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  // Crystal-Clear Turquoise Water Pool with Bright Caustic Web & Aqua Shoreline Foam
  const waterPoolColor = makeOrganicPatchTexture((ctx, s) => {
    const bg = ctx.createRadialGradient(s * 0.5, s * 0.5, 14, s * 0.5, s * 0.5, s * 0.48);
    bg.addColorStop(0, '#075985');
    bg.addColorStop(0.58, '#0284c7');
    bg.addColorStop(0.84, '#22d3ee');
    bg.addColorStop(0.95, '#a5f3fc');
    bg.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);

    // Intersecting bright cyan/white caustic Voronoï-style arcs
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 22; i++) {
      const cx = 36 + ((i * 53) % (s - 72));
      const cy = 36 + ((i * 89) % (s - 72));
      const r = 14 + (i % 5) * 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, (i % 4) * 0.8, (i % 4) * 0.8 + Math.PI * 1.25);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 14; i++) {
      const cx = 48 + ((i * 71) % (s - 96));
      const cy = 48 + ((i * 41) % (s - 96));
      ctx.beginPath();
      ctx.arc(cx, cy, 8 + (i % 4) * 5, 0, Math.PI * 1.5);
      ctx.stroke();
    }

    // Crisp frothy aqua shoreline ring
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.12) {
      const r = 104 + Math.sin(a * 3 + 0.7) * 6 + Math.cos(a * 5 - 0.4) * 4;
      const px = 128 + Math.cos(a) * r;
      const py = 128 + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  });

  // Viscous Black-Pitch Oil Slick with Unmistakable Rainbow Thin-Film Petrol Swirls
  const oilSlickColor = makeOrganicPatchTexture((ctx, s) => {
    const bg = ctx.createRadialGradient(s * 0.5, s * 0.5, 10, s * 0.5, s * 0.5, s * 0.5);
    bg.addColorStop(0, '#07050a');
    bg.addColorStop(0.65, '#120d18');
    bg.addColorStop(0.9, '#271a0c');
    bg.addColorStop(1, '#45270d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);

    // Swirling iridescent rainbow petrol bands (magenta, amber-gold, teal, violet)
    const rainbowBands = [
      'rgba(217, 70, 239, 0.52)', // iridescent magenta
      'rgba(245, 158, 11, 0.56)', // amber petrol gold
      'rgba(20, 184, 166, 0.50)', // oil-sheen teal
      'rgba(139, 92, 246, 0.48)', // deep violet
      'rgba(251, 191, 36, 0.42)', // warm gold highlight
    ];
    ctx.lineCap = 'round';
    for (let b = 0; b < 15; b++) {
      ctx.strokeStyle = rainbowBands[b % rainbowBands.length];
      ctx.lineWidth = 5 + (b % 4) * 2.5;
      ctx.beginPath();
      const baseY = 42 + b * 11.5;
      for (let x = 28; x <= s - 28; x += 8) {
        const wy =
          baseY +
          Math.sin(x * 0.045 + b * 0.9) * 16 +
          Math.cos(x * 0.09 - b * 0.5) * 7;
        if (x === 28) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    // Dark glossy tar pools inside the rainbow slick for high contrast
    for (let i = 0; i < 7; i++) {
      const px = 64 + ((i * 59) % 128);
      const py = 64 + ((i * 83) % 128);
      const g = ctx.createRadialGradient(px, py, 2, px, py, 24);
      g.addColorStop(0, 'rgba(6, 4, 10, 0.85)');
      g.addColorStop(1, 'rgba(6, 4, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Amber-bronze viscous meniscus rim
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.62)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 105, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Lush Emerald Subterranean Grass & Mossy Loam Turf Patch
  const grassPatchColor = makeOrganicPatchTexture((ctx, s) => {
    const bg = ctx.createRadialGradient(s * 0.5, s * 0.5, 14, s * 0.5, s * 0.5, s * 0.5);
    bg.addColorStop(0, '#0f2e18');
    bg.addColorStop(0.55, '#143d1f');
    bg.addColorStop(0.84, '#1b3119');
    bg.addColorStop(1, '#1c1917'); // dark loamy earth border
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);

    // Rich forest moss & soil micro-tufts
    const greens = ['#14532d', '#166534', '#15803d', '#365314', '#1c2b17'];
    for (let i = 0; i < 240; i++) {
      const px = 22 + ((i * 67) % (s - 44));
      const py = 22 + ((i * 109) % (s - 44));
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath();
      ctx.ellipse(px, py, 3 + (i % 5), 2 + (i % 3), (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine undergrowth strokes baked into the mossy turf base
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 140; i++) {
      const bx = 26 + ((i * 53) % (s - 52));
      const by = 30 + ((i * 97) % (s - 52));
      ctx.strokeStyle = i % 3 === 0 ? '#22c55e' : '#15803d';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + ((i % 5) - 2) * 3, by - 7, bx + ((i % 7) - 3) * 4, by - 12);
      ctx.stroke();
    }
  });

  // Dry Tangled Thorny Bramble Root Mat
  const bramblePatchColor = makeOrganicPatchTexture((ctx, s) => {
    ctx.fillStyle = '#231b10';
    ctx.fillRect(0, 0, s, s);
    const vineCols = ['#4d5e18', '#5c4020', '#3f6212', '#713f12'];
    for (let i = 0; i < 36; i++) {
      ctx.strokeStyle = vineCols[i % vineCols.length];
      ctx.lineWidth = 3 + (i % 3);
      ctx.beginPath();
      const sx = 20 + ((i * 43) % (s - 40));
      const sy = 20 + ((i * 79) % (s - 40));
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(
        128 + Math.sin(i) * 60,
        128 + Math.cos(i) * 60,
        128 - Math.cos(i * 2) * 55,
        128 + Math.sin(i * 2) * 55,
        s - sx,
        s - sy
      );
      ctx.stroke();
    }
  });

  // Load 8K Photorealistic Seamless PBR Albedo Maps generated via generate_image
  const loader = new THREE.TextureLoader();
  const loadPhotoMap = (url: string, slot: 'wall' | 'floor' | 'ceiling') => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        loadedTextures.push(tex);
        onAsyncTextureLoaded?.(slot, tex);
      },
      undefined,
      () => {
        // Resilient Zero-Broken-Image fallback: procedural stone map stays active
      }
    );
  };

  loadPhotoMap(WALL_ALBEDO_URL, 'wall');
  loadPhotoMap(FLOOR_ALBEDO_URL, 'floor');
  loadPhotoMap(CEILING_ALBEDO_URL, 'ceiling');

  return {
    wallColor: wallFallback,
    wallBump,
    wallRoughness,
    floorColor: floorFallback,
    floorBump,
    floorRoughness,
    ceilingColor: ceilingFallback,
    steelColor,
    steelBump,
    leatherBump,
    woodColor,
    waterBump,
    waterPoolColor,
    oilSlickColor,
    grassPatchColor,
    bramblePatchColor,
    slashArcAlpha,
    contactShadow,
    dispose: () => {
      wallFallback.dispose();
      wallBump.dispose();
      wallRoughness.dispose();
      floorFallback.dispose();
      floorBump.dispose();
      floorRoughness.dispose();
      ceilingFallback.dispose();
      steelColor.dispose();
      steelBump.dispose();
      leatherBump.dispose();
      woodColor.dispose();
      waterBump.dispose();
      waterPoolColor.dispose();
      oilSlickColor.dispose();
      grassPatchColor.dispose();
      bramblePatchColor.dispose();
      slashArcAlpha.dispose();
      contactShadow.dispose();
      for (const t of loadedTextures) t.dispose();
    },
  };
}

export function createContactShadowDisc(shadowTex: THREE.CanvasTexture, radius = 0.68): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  return mesh;
}

function extrudeCenteredBlade(
  shape: THREE.Shape,
  depth: number,
  bevelThickness = 0.004,
  bevelSize = 0.005
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  // Orient +shapeX toward -Z (forward cutting edge) so camera sees gleaming 3/4 Damascus flat + edge silhouette
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one of 6 bespoke, hyper-realistic multi-part 3D weapons pivoted at the grip center (0,0,0).
 */
export function createWeapon3DModel(
  item: LootItem | null | undefined,
  textures: DungeonTextures,
  isSoftwareGl: boolean
): THREE.Group {
  const archetype: WeaponArchetype = getWeaponArchetype(item);
  const enchant = getWeaponEnchantment(item);
  const group = new THREE.Group();
  group.name = `weapon_${archetype}`;

  const damascusSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    map: textures.steelColor,
    bumpMap: textures.steelBump,
    bumpScale: 0.008,
    metalness: 0.94,
    roughness: 0.17,
    anisotropy: 0.78,
    clearcoat: 0.25,
    clearcoatRoughness: 0.2,
  });

  const honedEdgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.98,
    roughness: 0.09,
    anisotropy: 0.85,
  });

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x262c38,
    bumpMap: textures.steelBump,
    bumpScale: 0.012,
    metalness: 0.84,
    roughness: 0.38,
  });

  const gildedBronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe5a23c,
    metalness: 0.92,
    roughness: 0.22,
    anisotropy: 0.65,
  });

  const leatherGripMat = new THREE.MeshStandardMaterial({
    color: 0x422312,
    bumpMap: textures.leatherBump,
    bumpScale: 0.018,
    roughness: 0.82,
    metalness: 0.06,
  });

  const ashWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    bumpMap: textures.woodColor,
    bumpScale: 0.014,
    roughness: 0.66,
    metalness: 0.06,
  });

  const enchantMat = new THREE.MeshStandardMaterial({
    color: enchant.glowHex,
    emissive: enchant.glowHex,
    emissiveIntensity: Math.max(0.28, enchant.intensity),
    roughness: 0.22,
    metalness: 0.25,
  });

  if (archetype === 'ironblade') {
    // 1. Turned Wheel Pommel + Coin Inlay
    const pommelPts = [
      new THREE.Vector2(0, -0.145),
      new THREE.Vector2(0.024, -0.14),
      new THREE.Vector2(0.032, -0.122),
      new THREE.Vector2(0.022, -0.102),
      new THREE.Vector2(0.015, -0.095),
    ];
    const pommel = new THREE.Mesh(new THREE.LatheGeometry(pommelPts, 20), gildedBronzeMat);
    group.add(pommel);

    // 2. Waisted Cord-Wrapped Leather Grip
    const gripPts = [
      new THREE.Vector2(0.015, -0.095),
      new THREE.Vector2(0.021, -0.045),
      new THREE.Vector2(0.018, 0.01),
      new THREE.Vector2(0.022, 0.045),
    ];
    const grip = new THREE.Mesh(new THREE.LatheGeometry(gripPts, 18), leatherGripMat);
    group.add(grip);

    // 3. Sculpted S-Curved Crossguard + Rain-Guard Chappe
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.036, -0.105),
      new THREE.Vector3(0, 0.048, -0.045),
      new THREE.Vector3(0, 0.05, 0),
      new THREE.Vector3(0, 0.052, 0.045),
      new THREE.Vector3(0, 0.064, 0.105),
    ]);
    const guard = new THREE.Mesh(new THREE.TubeGeometry(guardCurve, 20, 0.012, 10, false), gildedBronzeMat);
    group.add(guard);

    const chappe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.032, 12), darkIronMat);
    chappe.scale.set(0.65, 1, 1.25);
    chappe.position.y = 0.052;
    group.add(chappe);

    // 4. Double-Edged Tapered Damascus Arming Blade
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.055);
    bladeShape.lineTo(0.031, 0.075);
    bladeShape.lineTo(0.024, 0.48);
    bladeShape.lineTo(0, 0.62);
    bladeShape.lineTo(-0.024, 0.48);
    bladeShape.lineTo(-0.031, 0.075);
    bladeShape.closePath();
    const blade = new THREE.Mesh(extrudeCenteredBlade(bladeShape, 0.011, 0.004, 0.006), damascusSteelMat);
    group.add(blade);

    // 5. Recessed Blood-Fuller & Runic Inlay
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.36, 0.012), enchant.intensity > 0.2 ? enchantMat : darkIronMat);
    fuller.position.set(0, 0.26, 0);
    group.add(fuller);
  } else if (archetype === 'basalt_cleaver') {
    // 1. Heavy Skull-Crusher Pommel Ring + Riveted Two-Handed Leather Grip
    const buttCap = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 10, 18), darkIronMat);
    buttCap.position.y = -0.155;
    buttCap.rotation.y = Math.PI / 2;
    group.add(buttCap);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.2, 16), leatherGripMat);
    grip.position.y = -0.045;
    group.add(grip);

    // 2. Jagged Forged Bronze Bolster Collar
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.05, 0.095), gildedBronzeMat);
    bolster.position.set(0, 0.065, -0.01);
    group.add(bolster);

    // 3. Rough-Chiseled Volcanic Basalt War-Cleaver Slab with Hooked Spine
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x2c303a,
      bumpMap: textures.wallBump,
      bumpScale: 0.035,
      roughness: 0.78,
      metalness: 0.28,
    });
    const slabShape = new THREE.Shape();
    slabShape.moveTo(-0.032, 0.07);
    slabShape.lineTo(0.042, 0.075);
    slabShape.lineTo(0.078, 0.24);
    slabShape.lineTo(0.096, 0.49);
    slabShape.lineTo(0.035, 0.565);
    slabShape.lineTo(-0.048, 0.52);
    slabShape.lineTo(-0.025, 0.43); // brutal spine notch
    slabShape.lineTo(-0.044, 0.37);
    slabShape.lineTo(-0.035, 0.14);
    slabShape.closePath();
    const basaltBody = new THREE.Mesh(extrudeCenteredBlade(slabShape, 0.022, 0.006, 0.006), basaltMat);
    group.add(basaltBody);

    // 4. Razor-Honed Mirror-Steel Chopping Bevel along Forward Belly
    const edgeShape = new THREE.Shape();
    edgeShape.moveTo(0.036, 0.08);
    edgeShape.lineTo(0.052, 0.08);
    edgeShape.lineTo(0.088, 0.24);
    edgeShape.lineTo(0.108, 0.495);
    edgeShape.lineTo(0.042, 0.57);
    edgeShape.lineTo(0.028, 0.55);
    edgeShape.lineTo(0.084, 0.48);
    edgeShape.lineTo(0.066, 0.24);
    edgeShape.closePath();
    const honedBevel = new THREE.Mesh(extrudeCenteredBlade(edgeShape, 0.008, 0.003, 0.005), honedEdgeMat);
    group.add(honedBevel);

    // 5. Incandescent Magma Fissure Veins & Brass Rivets
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: enchant.element ? enchant.glowHex : 0xea580c,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    for (const [vy, vz, rot] of [
      [0.21, -0.025, -0.25],
      [0.34, -0.038, 0.18],
      [0.45, -0.032, -0.32],
    ]) {
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.115, 0.014), magmaMat);
      vein.position.set(0, vy, vz);
      vein.rotation.x = rot;
      group.add(vein);
    }
  } else if (archetype === 'runed_halberd') {
    // 1. Long Turned Ash-Wood Polearm Shaft + Brass Langet Bands
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.88, 16), ashWoodMat);
    shaft.position.y = 0.14;
    group.add(shaft);

    const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.021, 0.22, 16), leatherGripMat);
    gripWrap.position.y = -0.02;
    group.add(gripWrap);

    for (const by of [-0.14, 0.1, 0.34, 0.52]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16), gildedBronzeMat);
      band.position.y = by;
      group.add(band);
    }

    // 2. Sculpted Crescent Battle-Axe Head (Forward -Z)
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0.015, 0.35);
    axeShape.quadraticCurveTo(0.095, 0.36, 0.145, 0.28); // bearded lower horn
    axeShape.quadraticCurveTo(0.185, 0.43, 0.14, 0.57); // sweeping curved cutting edge
    axeShape.quadraticCurveTo(0.085, 0.51, 0.015, 0.51);
    axeShape.closePath();
    const axeBlade = new THREE.Mesh(extrudeCenteredBlade(axeShape, 0.01, 0.004, 0.006), damascusSteelMat);
    group.add(axeBlade);

    // 3. Rear Armor-Piercing Raven's-Beak Fluke (+Z)
    const flukeShape = new THREE.Shape();
    flukeShape.moveTo(-0.015, 0.49);
    flukeShape.quadraticCurveTo(-0.085, 0.49, -0.125, 0.41);
    flukeShape.quadraticCurveTo(-0.075, 0.44, -0.015, 0.42);
    flukeShape.closePath();
    const fluke = new THREE.Mesh(extrudeCenteredBlade(flukeShape, 0.01, 0.003, 0.004), damascusSteelMat);
    group.add(fluke);

    // 4. Diamond-Section Top Spear Spike + Glowing Runic Socket
    const spikeShape = new THREE.Shape();
    spikeShape.moveTo(0, 0.52);
    spikeShape.lineTo(0.024, 0.56);
    spikeShape.lineTo(0, 0.76);
    spikeShape.lineTo(-0.024, 0.56);
    spikeShape.closePath();
    const spike = new THREE.Mesh(extrudeCenteredBlade(spikeShape, 0.011, 0.004, 0.005), honedEdgeMat);
    group.add(spike);

    const runeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.15, 12), enchant.intensity > 0.15 ? enchantMat : gildedBronzeMat);
    runeCollar.position.y = 0.44;
    group.add(runeCollar);
  } else if (archetype === 'cinder_glaive') {
    // 1. Lacquered Crimson & Ebony Pole Shaft + Gold Cord Rings
    const lacquerMat = new THREE.MeshPhysicalMaterial({
      color: 0x691414,
      roughness: 0.22,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.72, 16), lacquerMat);
    shaft.position.y = 0.02;
    group.add(shaft);

    const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 16), leatherGripMat);
    gripWrap.position.y = -0.02;
    group.add(gripWrap);

    // 2. Sculpted Molten-Gold Dragon-Collar Tsuba Guard & Blackened Habaki
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.024, 16), gildedBronzeMat);
    tsuba.scale.set(0.82, 1, 1.28);
    tsuba.position.y = 0.26;
    group.add(tsuba);

    const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.045, 0.042), darkIronMat);
    habaki.position.set(0, 0.29, -0.004);
    group.add(habaki);

    // 3. Sweeping Curved Single-Edged Naginata Glaive Blade + Molten Tempered Edge
    const glaiveShape = new THREE.Shape();
    glaiveShape.moveTo(-0.018, 0.29);
    glaiveShape.lineTo(0.024, 0.29);
    glaiveShape.bezierCurveTo(0.048, 0.42, 0.078, 0.56, 0.028, 0.74); // sweeping belly to kissaki tip
    glaiveShape.bezierCurveTo(-0.008, 0.62, -0.024, 0.46, -0.018, 0.29); // curved spine
    glaiveShape.closePath();
    const glaiveBlade = new THREE.Mesh(extrudeCenteredBlade(glaiveShape, 0.009, 0.003, 0.005), damascusSteelMat);
    group.add(glaiveBlade);

    // Glowing Ember Hamon Temper Line along Cutting Curve
    const emberCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.31, -0.026),
      new THREE.Vector3(0, 0.46, -0.052),
      new THREE.Vector3(0, 0.6, -0.056),
      new THREE.Vector3(0, 0.72, -0.028),
    ]);
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: enchant.element ? enchant.glowHex : 0xf97316,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    const emberEdge = new THREE.Mesh(new THREE.TubeGeometry(emberCurve, 20, 0.0045, 8, false), emberMat);
    group.add(emberEdge);
  } else if (archetype === 'crypt_falchion') {
    // 1. Faceted Blood-Ruby Pommel + Ribbed Ebony Handle
    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1.0,
      ior: 1.77,
    });
    const ruby = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), rubyMat);
    ruby.position.y = -0.125;
    group.add(ruby);

    const ebonyGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.15, 16), darkIronMat);
    ebonyGrip.position.y = -0.03;
    group.add(ebonyGrip);

    // 2. Swept Brass Knuckle-Bow D-Guard Protecting the Fingers
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.048, 0.055),
      new THREE.Vector3(0, 0.048, -0.068),
      new THREE.Vector3(0, -0.01, -0.088),
      new THREE.Vector3(0, -0.085, -0.065),
      new THREE.Vector3(0, -0.105, -0.018),
    ]);
    const knuckleBow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 24, 0.0085, 10, false), gildedBronzeMat);
    group.add(knuckleBow);

    // 3. Wicked Clipped-Point Scimitar / Falchion Blade Widening Near the Tip
    const falchionShape = new THREE.Shape();
    falchionShape.moveTo(-0.02, 0.05);
    falchionShape.lineTo(0.026, 0.05);
    falchionShape.bezierCurveTo(0.044, 0.22, 0.082, 0.39, 0.088, 0.51); // broad curved belly
    falchionShape.lineTo(0.022, 0.595); // clipped yelman point
    falchionShape.bezierCurveTo(-0.006, 0.46, -0.022, 0.26, -0.02, 0.05);
    falchionShape.closePath();
    const falchionBlade = new THREE.Mesh(extrudeCenteredBlade(falchionShape, 0.01, 0.004, 0.006), damascusSteelMat);
    group.add(falchionBlade);

    if (enchant.intensity > 0.15) {
      const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.3, 0.009), enchantMat);
      runeStrip.position.set(0, 0.26, -0.018);
      runeStrip.rotation.x = -0.08;
      group.add(runeStrip);
    }
  } else {
    // voltaic_spear: Storm-Forged Partisan Spear with Induction Coils & Leaf Damascus Head
    const titaniumShaftMat = new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      bumpMap: textures.leatherBump,
      bumpScale: 0.01,
      metalness: 0.78,
      roughness: 0.32,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.76, 16), titaniumShaftMat);
    shaft.position.y = 0.04;
    group.add(shaft);

    // Copper Capacitor Coils
    const copperMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      metalness: 0.95,
      roughness: 0.18,
      anisotropy: 0.75,
    });
    for (const cy of [0.24, 0.28, 0.32]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 10, 20), copperMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.y = cy;
      group.add(coil);
    }

    // Twin Angled Induction Wings
    for (const dir of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.095, 0.042), copperMat);
      wing.position.set(0, 0.36, dir * 0.044);
      wing.rotation.x = dir * 0.48;
      group.add(wing);
    }

    // Broad Leaf-Shaped Damascus Partisan Spearhead
    const spearShape = new THREE.Shape();
    spearShape.moveTo(0, 0.34);
    spearShape.quadraticCurveTo(0.048, 0.42, 0.026, 0.56);
    spearShape.lineTo(0, 0.78);
    spearShape.lineTo(-0.026, 0.56);
    spearShape.quadraticCurveTo(-0.048, 0.42, 0, 0.34);
    spearShape.closePath();
    const spearHead = new THREE.Mesh(extrudeCenteredBlade(spearShape, 0.011, 0.004, 0.006), damascusSteelMat);
    group.add(spearHead);

    // Central Crackling Voltaic Filament Conduit
    const voltMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: enchant.element ? enchant.glowHex : 0x38bdf8,
      emissiveIntensity: 1.0,
      roughness: 0.15,
    });
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.38, 10), voltMat);
    conduit.position.y = 0.52;
    group.add(conduit);

    // Optical Storm-Glass Collar
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: isSoftwareGl ? 0.55 : 1,
      transmission: isSoftwareGl ? 0 : 0.86,
      roughness: 0.08,
      ior: 1.55,
      clearcoat: 1.0,
    });
    const glassSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.075, 16), glassMat);
    glassSleeve.position.y = 0.28;
    group.add(glassSleeve);
  }

  return group;
}

/**
 * First-Person Viewmodel Rig (attached to Camera):
 * - Right hand: Articulated Steel & Leather Vambrace + Gauntlet Fingers gripping interchangeable 3D Weapon
 * - Left hand: Articulated Spellcaster Vambrace + Gimballed Astrolabe Rings + Optical Crystal Catalyst
 * - Center wake: 3D Slash Arc Ribbon & Thrust Shockwave Meshes synchronized with weapon attack kinematics
 */
export interface FirstPersonViewRig {
  root: THREE.Group;
  swordPivot: THREE.Group;
  weaponMount: THREE.Group;
  orbPivot: THREE.Group;
  gimbalOuter: THREE.Mesh;
  gimbalInner: THREE.Mesh;
  orbCoreMat: THREE.MeshPhysicalMaterial;
  slashGroup: THREE.Group;
  slashRibbonMat: THREE.MeshBasicMaterial;
  thrustConeGroup: THREE.Group;
  thrustConeMat: THREE.MeshBasicMaterial;
  setWeapon: (item: LootItem | null | undefined) => WeaponArchetype;
}

export function createFirstPersonRig(textures: DungeonTextures, isSoftwareGl: boolean): FirstPersonViewRig {
  const root = new THREE.Group();

  const plateSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    map: textures.steelColor,
    bumpMap: textures.steelBump,
    bumpScale: 0.006,
    metalness: 0.88,
    roughness: 0.26,
    anisotropy: 0.65,
  });
  const darkLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x321c10,
    bumpMap: textures.leatherBump,
    bumpScale: 0.014,
    roughness: 0.84,
    metalness: 0.06,
  });
  const brassTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xe59a38,
    metalness: 0.92,
    roughness: 0.22,
  });

  // --- RIGHT HAND: Armored Forearm + Articulated Gauntlet + Interchangeable Weapon Mount ---
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.38, -0.34, -0.62);
  swordPivot.rotation.set(-0.42, -0.34, 0.26);

  const rightArmGroup = new THREE.Group();
  // Armored forearm vambrace extending back toward player's right shoulder
  const rVambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.28, 14), plateSteelMat);
  rVambrace.rotation.x = Math.PI / 2.35;
  rVambrace.rotation.z = -0.18;
  rVambrace.position.set(0.035, -0.09, 0.16);
  rightArmGroup.add(rVambrace);

  const rCuffTrim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 8, 16), brassTrimMat);
  rCuffTrim.position.set(0.015, -0.04, 0.055);
  rCuffTrim.rotation.x = 0.35;
  rightArmGroup.add(rCuffTrim);

  // Gauntlet back-plate & leather palm gripping (0, 0, 0)
  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.072, 0.068), darkLeatherMat);
  rPalm.position.set(0.008, -0.018, 0.012);
  rightArmGroup.add(rPalm);

  const rKnucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.022), plateSteelMat);
  rKnucklePlate.position.set(0.024, -0.016, 0.004);
  rKnucklePlate.rotation.y = 0.22;
  rightArmGroup.add(rKnucklePlate);

  // 4 Curled Armored Fingers wrapping securely around the weapon grip
  for (let f = 0; f < 4; f++) {
    const fy = -0.044 + f * 0.019;
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.038, 4, 8), plateSteelMat);
    finger.rotation.x = Math.PI / 2;
    finger.rotation.z = 0.25;
    finger.position.set(-0.018, fy, -0.016);
    rightArmGroup.add(finger);
  }
  const rThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.036, 4, 8), plateSteelMat);
  rThumb.position.set(-0.016, 0.022, 0.018);
  rThumb.rotation.set(0.4, 0.3, -0.5);
  rightArmGroup.add(rThumb);

  swordPivot.add(rightArmGroup);

  const weaponMount = new THREE.Group();
  swordPivot.add(weaponMount);
  root.add(swordPivot);

  let currentWeaponKey = '';
  let currentArchetype: WeaponArchetype = 'ironblade';

  const setWeapon = (item: LootItem | null | undefined): WeaponArchetype => {
    const key = item ? `${item.id}|${item.name}|${item.rarity}` : 'default-ironblade';
    if (key === currentWeaponKey && weaponMount.children.length > 0) {
      return currentArchetype;
    }
    currentWeaponKey = key;
    currentArchetype = getWeaponArchetype(item);
    while (weaponMount.children.length > 0) {
      weaponMount.remove(weaponMount.children[0]);
    }
    const built = createWeapon3DModel(item, textures, isSoftwareGl);
    // Grip polearms higher up the shaft so their ornate heads frame cleanly in first-person
    if (
      currentArchetype === 'runed_halberd' ||
      currentArchetype === 'cinder_glaive' ||
      currentArchetype === 'voltaic_spear'
    ) {
      built.position.y = -0.11;
    }
    weaponMount.add(built);
    return currentArchetype;
  };
  setWeapon(null);

  // --- LEFT HAND: Articulated Spellcaster Vambrace + Gimballed Astrolabe Catalyst ---
  const orbPivot = new THREE.Group();
  orbPivot.position.set(-0.4, -0.35, -0.58);
  orbPivot.rotation.set(-0.14, 0.28, -0.14);

  const lVambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.26, 14), plateSteelMat);
  lVambrace.rotation.x = Math.PI / 2.4;
  lVambrace.rotation.z = 0.16;
  lVambrace.position.set(-0.028, -0.095, 0.14);
  orbPivot.add(lVambrace);

  const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.032, 0.072), darkLeatherMat);
  lPalm.position.set(0, -0.03, 0.02);
  orbPivot.add(lPalm);

  // 5 Open Spellcasting Gauntlet Fingers splayed upward around the floating crystal
  for (let i = 0; i < 5; i++) {
    const ang = -0.95 + i * 0.48;
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.044, 4, 8), plateSteelMat);
    finger.position.set(Math.sin(ang) * 0.048, 0.008, Math.cos(ang) * 0.048 - 0.01);
    finger.rotation.z = -Math.sin(ang) * 0.42;
    finger.rotation.x = Math.cos(ang) * 0.35;
    orbPivot.add(finger);
  }

  const gimbalOuter = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0045, 8, 28), brassTrimMat);
  gimbalOuter.position.set(0, 0.082, 0);
  orbPivot.add(gimbalOuter);

  const gimbalInner = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.004, 8, 24), brassTrimMat);
  gimbalInner.position.set(0, 0.082, 0);
  orbPivot.add(gimbalInner);

  const orbCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0xff8c42,
    emissive: 0xea580c,
    emissiveIntensity: 0.92,
    roughness: 0.1,
    metalness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.85 : 1,
    transmission: isSoftwareGl ? 0 : 0.72,
    ior: 1.8,
  });
  const orbCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.038, 1), orbCoreMat);
  orbCore.position.set(0, 0.082, 0);
  orbCore.name = 'orbCore';
  orbPivot.add(orbCore);

  root.add(orbPivot);

  // --- CAMERA-SPACE 3D SLASH ARC RIBBON & SPEAR THRUST SHOCKWAVE ---
  const slashGroup = new THREE.Group();
  slashGroup.position.set(0, -0.02, -1.05);
  slashGroup.visible = false;

  const ribbonGeo = new THREE.RingGeometry(0.46, 0.82, 32, 1, -Math.PI * 0.42, Math.PI * 0.84);
  const slashRibbonMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    alphaMap: textures.slashArcAlpha,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slashRibbon = new THREE.Mesh(ribbonGeo, slashRibbonMat);
  slashGroup.add(slashRibbon);
  root.add(slashGroup);

  const thrustConeGroup = new THREE.Group();
  thrustConeGroup.position.set(0.12, -0.08, -1.05);
  thrustConeGroup.visible = false;
  const thrustConeGeo = new THREE.ConeGeometry(0.18, 0.95, 20, 1, true);
  thrustConeGeo.rotateX(-Math.PI / 2);
  const thrustConeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    alphaMap: textures.slashArcAlpha,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const thrustCone = new THREE.Mesh(thrustConeGeo, thrustConeMat);
  thrustConeGroup.add(thrustCone);
  const shockRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.011, 8, 24), thrustConeMat);
  shockRing.position.z = 0.2;
  thrustConeGroup.add(shockRing);
  root.add(thrustConeGroup);

  return {
    root,
    swordPivot,
    weaponMount,
    orbPivot,
    gimbalOuter,
    gimbalInner,
    orbCoreMat,
    slashGroup,
    slashRibbonMat,
    thrustConeGroup,
    thrustConeMat,
    setWeapon,
  };
}

/**
 * Sculpted Smooth Multi-Part Organic & Armored 3D Battle Chicken Companion
 */
export interface Chicken3DHandle {
  group: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
  headGroup: THREE.Group;
  setFlash: (flashing: boolean) => void;
}

export function createChicken3DModel(
  visuals: ChickenVisuals,
  breedTier: BreedTier,
  shadowTex: THREE.CanvasTexture
): Chicken3DHandle {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(shadowTex, 0.58));

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visuals.primaryColor),
    bumpMap: shadowTex,
    bumpScale: 0.012,
    roughness: 0.52,
    metalness: 0.08,
    sheen: 0.85,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(visuals.secondaryColor),
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visuals.secondaryColor),
    roughness: 0.38,
    metalness: 0.18,
    sheen: 0.9,
    sheenRoughness: 0.24,
  });
  const combMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visuals.combColor),
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.45,
  });
  const talonMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.38,
    metalness: 0.35,
  });
  const armorGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe5a23c,
    metalness: 0.92,
    roughness: 0.2,
    anisotropy: 0.65,
  });
  const eyeCorneaMat = new THREE.MeshPhysicalMaterial({
    color: 0x090b10,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const bodyMeshes: Array<{ mesh: THREE.Mesh; orig: THREE.Material }> = [];
  const reg = (mesh: THREE.Mesh) => {
    bodyMeshes.push({ mesh, orig: mesh.material as THREE.Material });
    return mesh;
  };

  if ((breedTier === 'Exotic' || breedTier === 'Mythic') && visuals.auraColor) {
    const ringGeo = new THREE.RingGeometry(0.44, 0.56, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(visuals.auraColor),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    ring.position.y = 0.022;
    group.add(ring);
  }

  // 1. Scaled Avian Shanks, Three-Toed Talons & Forged Steel Battle Spurs
  for (const sx of [-0.125, 0.125]) {
    const shank = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.25, 10), talonMat));
    shank.position.set(sx, 0.13, 0);
    group.add(shank);

    for (const toeAng of [-0.42, 0, 0.42]) {
      const toe = reg(new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.1, 4, 8), talonMat));
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = toeAng;
      toe.position.set(sx + Math.sin(toeAng) * 0.04, 0.018, 0.05);
      group.add(toe);
    }

    // Rear metallic battle spur
    const spur = reg(new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.09, 8), armorGoldMat));
    spur.rotation.x = -Math.PI * 0.62;
    spur.position.set(sx, 0.09, -0.045);
    group.add(spur);
  }

  // 2. Sculpted Plump Avian Body (LatheGeometry teardrop profile)
  const bodyProfile = [
    new THREE.Vector2(0, -0.28),
    new THREE.Vector2(0.14, -0.24),
    new THREE.Vector2(0.22, -0.08),
    new THREE.Vector2(0.23, 0.08),
    new THREE.Vector2(0.17, 0.22),
    new THREE.Vector2(0, 0.28),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyProfile, 22);
  bodyGeo.rotateX(Math.PI / 2.25);
  bodyGeo.scale(0.95, 0.92, 1.08);
  const body = reg(new THREE.Mesh(bodyGeo, primaryMat));
  body.position.set(0, 0.42, 0.01);
  group.add(body);

  // 3. Sculpted Gilded Vanguard Breastplate Collar
  const breastGeo = new THREE.SphereGeometry(0.21, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
  breastGeo.rotateX(Math.PI * 0.46);
  const breast = reg(new THREE.Mesh(breastGeo, armorGoldMat));
  breast.position.set(0, 0.44, 0.08);
  group.add(breast);

  // 4-5. Layered Feathered Left & Right Wings (pivoted at shoulder for realistic wing-flap & pounce)
  const makeWing = (side: -1 | 1) => {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.21, 0.48, 0.06);

    const wShape = new THREE.Shape();
    wShape.moveTo(0, 0);
    wShape.quadraticCurveTo(0.14, 0.04, 0.34, -0.06);
    wShape.quadraticCurveTo(0.28, -0.22, 0.04, -0.2);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelSize: 0.01,
      bevelThickness: 0.01,
      bevelSegments: 2,
    });
    wGeo.rotateY(Math.PI / 2);
    const mainPinion = reg(new THREE.Mesh(wGeo, secondaryMat));
    mainPinion.position.set(side * 0.01, 0, 0.04);
    wingPivot.add(mainPinion);
    return wingPivot;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);
  group.add(wingL, wingR);

  // 6. Arched Sickle Tail Plumes (TubeGeometry curves driven by DNA)
  const plumeCount = visuals.tailPlume === 'phoenix' ? 5 : visuals.tailPlume === 'voltaic' ? 4 : 3;
  for (let i = 0; i < plumeCount; i++) {
    const spread = (i - (plumeCount - 1) / 2) * 0.075;
    const lift = 0.24 + (1 - Math.abs(spread) * 2) * 0.14;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spread * 0.3, 0.46, -0.22),
      new THREE.Vector3(spread * 0.9, 0.46 + lift, -0.38),
      new THREE.Vector3(spread * 1.35, 0.38 + lift * 0.65, -0.54),
    ]);
    const plume = reg(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.026, 8, false), secondaryMat));
    group.add(plume);
  }

  // 7. S-Curved Neck, Sculpted Head, Curved Raptor Beak, Glossy Eyes & Genetic Crest
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0.18);

  const neck = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.22, 16), primaryMat));
  neck.position.set(0, -0.06, -0.02);
  neck.rotation.x = 0.25;
  headGroup.add(neck);

  const skull = reg(new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 16), primaryMat));
  skull.scale.set(0.92, 0.96, 1.08);
  skull.position.set(0, 0.06, 0.02);
  headGroup.add(skull);

  const upperBeak = reg(new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 12), armorGoldMat));
  upperBeak.rotation.x = Math.PI / 2 + 0.16;
  upperBeak.position.set(0, 0.045, 0.18);
  headGroup.add(upperBeak);

  const wattle = reg(new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), combMat));
  wattle.scale.set(0.75, 1.35, 0.85);
  wattle.position.set(0, -0.035, 0.12);
  headGroup.add(wattle);

  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), eyeCorneaMat);
    eye.position.set(ex, 0.08, 0.075);
    headGroup.add(eye);
  }

  if (visuals.crestStyle === 'crown' || visuals.crestStyle === 'halo') {
    const crown = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.072, 0.095, 8), armorGoldMat));
    crown.position.set(0, 0.19, 0.01);
    headGroup.add(crown);
  } else {
    const crestMat =
      visuals.crestStyle === 'crystal'
        ? new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            emissive: 0x0284c7,
            emissiveIntensity: 0.65,
            roughness: 0.1,
            clearcoat: 1.0,
          })
        : combMat;
    for (let c = 0; c < 3; c++) {
      const lobe = reg(new THREE.Mesh(new THREE.SphereGeometry(0.042 + c * 0.006, 12, 12), crestMat));
      lobe.scale.set(0.48, 1.45, 1.05);
      lobe.position.set(0, 0.175 + (c === 1 ? 0.02 : 0), -0.04 + c * 0.055);
      headGroup.add(lobe);
    }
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
 * Complex 15-18 Part Articulated 3D Enemy Models for all 5 Archetypes
 * with Independent Multi-Limb Pivots, Telegraph Rune Rings, and Ward Shield Domes.
 */
export interface Enemy3DHandle {
  group: THREE.Group;
  animPart: THREE.Object3D;
  secondaryPart: THREE.Object3D | null;
  headPivot: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  tailOrWings: THREE.Object3D | null;
  hpFill: THREE.Mesh;
  statusRing: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  shieldAura: THREE.Mesh;
  setFlash: (flashing: boolean) => void;
}

export function createEnemy3DModel(
  archetype: EnemyArchetype,
  isBoss: boolean,
  textures: DungeonTextures
): Enemy3DHandle {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(textures.contactShadow, isBoss ? 1.06 : 0.78));

  const bodyMeshes: Array<{ mesh: THREE.Mesh; orig: THREE.Material }> = [];
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const reg = (mesh: THREE.Mesh) => {
    bodyMeshes.push({ mesh, orig: mesh.material as THREE.Material });
    return mesh;
  };

  let animPart: THREE.Object3D = group;
  let secondaryPart: THREE.Object3D | null = null;
  let headPivot: THREE.Object3D | null = null;
  let leftArm: THREE.Object3D | null = null;
  let rightArm: THREE.Object3D | null = null;
  let tailOrWings: THREE.Object3D | null = null;

  if (archetype === 'mire_stalker') {
    // 16-Part Venomous Frilled Crypt Drake: Osteoderm Carapace, 4 Two-Segment Clawed Limbs,
    // Flaring Cobra Neck Frills, Bioluminescent Venom Sacs, Fanged Jaw & Barbed Stinger Tail
    const reptileHideMat = new THREE.MeshPhysicalMaterial({
      color: 0x2f5e37,
      bumpMap: textures.wallBump,
      bumpScale: 0.022,
      roughness: 0.38,
      metalness: 0.1,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    });
    const carapaceMat = new THREE.MeshStandardMaterial({
      color: 0x162d1b,
      roughness: 0.65,
      metalness: 0.28,
    });
    const underbellyMat = new THREE.MeshStandardMaterial({
      color: 0x657d52,
      roughness: 0.58,
      metalness: 0.06,
    });
    const venomGlowMat = new THREE.MeshPhysicalMaterial({
      color: 0x86efac,
      emissive: 0x22c55e,
      emissiveIntensity: 0.95,
      roughness: 0.12,
      clearcoat: 1.0,
    });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.22, metalness: 0.08 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 1.15,
      roughness: 0.08,
    });

    // Primary Muscular Torso + Pale Ribbed Underbelly
    const torso = reg(new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.62, 10, 18), reptileHideMat));
    torso.rotation.x = Math.PI / 2.12;
    torso.scale.set(1.14, 1, 0.88);
    torso.position.set(0, 0.54, -0.02);
    group.add(torso);

    const belly = reg(new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.52, 8, 14), underbellyMat));
    belly.rotation.x = Math.PI / 2.12;
    belly.scale.set(0.95, 1, 0.55);
    belly.position.set(0, 0.42, 0.02);
    group.add(belly);

    // 5 Interlocking Dorsal Osteoderm Armor Plates + Spines
    for (let i = 0; i < 5; i++) {
      const scute = reg(new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 - i * 0.012, 0), carapaceMat));
      scute.scale.set(1.3, 0.45, 1.15);
      scute.position.set(0, 0.78 - i * 0.035, 0.24 - i * 0.18);
      group.add(scute);

      const spine = reg(new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 7), carapaceMat));
      spine.position.set(0, 0.88 - i * 0.038, 0.22 - i * 0.18);
      spine.rotation.x = -0.38;
      group.add(spine);
    }

    // 4 Articulated Two-Segment Clawed Reptile Limbs (Thigh + Foreleg + Talons)
    for (const [lx, lz, isFront] of [
      [-0.35, 0.28, 1],
      [0.35, 0.28, 1],
      [-0.38, -0.28, 0],
      [0.38, -0.28, 0],
    ]) {
      const thigh = reg(new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.24, 6, 10), reptileHideMat));
      thigh.position.set(lx, 0.38, lz);
      thigh.rotation.z = lx > 0 ? -0.35 : 0.35;
      thigh.rotation.x = isFront ? 0.28 : -0.32;
      group.add(thigh);

      const shin = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.28, 8), carapaceMat));
      shin.position.set(lx * 1.18, 0.16, lz + (isFront ? 0.08 : -0.06));
      group.add(shin);

      for (const cx of [-0.04, 0, 0.04]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 6), fangMat);
        claw.rotation.x = Math.PI / 2.2;
        claw.position.set(lx * 1.18 + cx, 0.04, lz + (isFront ? 0.17 : 0.03));
        group.add(claw);
      }
    }

    // Articulated Muscular Whip-Tail with Glowing Venom Stinger Barb (`tailOrWings`)
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.48, -0.36);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, -0.1, -0.42),
      new THREE.Vector3(-0.05, -0.16, -0.82),
      new THREE.Vector3(0, 0.08, -1.08),
    ]);
    const tailMesh = reg(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.095, 9, false), reptileHideMat));
    tailPivot.add(tailMesh);
    const stingerBarb = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 7), venomGlowMat);
    stingerBarb.position.set(0, 0.14, -1.16);
    stingerBarb.rotation.x = -Math.PI / 2.6;
    tailPivot.add(stingerBarb);
    group.add(tailPivot);
    tailOrWings = tailPivot;

    // Articulated Head, Cobra Neck Frills (`leftArm`/`rightArm`), Venom Sacs & Snapping Jaw
    const hPivot = new THREE.Group();
    hPivot.position.set(0, 0.68, 0.44);

    const cranium = reg(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), reptileHideMat));
    cranium.scale.set(1.06, 0.72, 1.42);
    hPivot.add(cranium);

    // Horned Supraorbital Brow Ridges
    for (const bx of [-0.14, 0.14]) {
      const brow = reg(new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 6), carapaceMat));
      brow.position.set(bx, 0.13, 0.04);
      brow.rotation.x = -Math.PI / 2.5;
      brow.rotation.z = bx > 0 ? -0.3 : 0.3;
      hPivot.add(brow);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), eyeMat);
      eye.position.set(bx * 1.08, 0.07, 0.19);
      hPivot.add(eye);

      // Pulsing Bioluminescent Throat Venom Gland Sacs
      const sac = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), venomGlowMat);
      sac.scale.set(0.85, 0.75, 1.15);
      sac.position.set(bx * 1.25, -0.07, -0.04);
      hPivot.add(sac);
    }

    // Left & Right Flaring Cobra Threat Frills
    const frillShape = new THREE.Shape();
    frillShape.moveTo(0, -0.14);
    frillShape.quadraticCurveTo(0.28, -0.08, 0.34, 0.12);
    frillShape.quadraticCurveTo(0.2, 0.24, 0, 0.16);
    frillShape.closePath();
    const frillGeo = new THREE.ExtrudeGeometry(frillShape, { depth: 0.016, bevelEnabled: false });

    const frillL = new THREE.Group();
    frillL.position.set(-0.16, 0.02, -0.06);
    const frillMeshL = reg(new THREE.Mesh(frillGeo, carapaceMat));
    frillMeshL.scale.x = -1;
    frillMeshL.rotation.y = 0.45;
    frillL.add(frillMeshL);
    hPivot.add(frillL);

    const frillR = new THREE.Group();
    frillR.position.set(0.16, 0.02, -0.06);
    const frillMeshR = reg(new THREE.Mesh(frillGeo, carapaceMat));
    frillMeshR.rotation.y = -0.45;
    frillR.add(frillMeshR);
    hPivot.add(frillR);

    leftArm = frillL;
    rightArm = frillR;

    // Upper Sabre Fangs + Articulated Lower Jaw
    for (const fx of [-0.11, 0.11]) {
      const uFang = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.1, 6), fangMat);
      uFang.rotation.x = Math.PI;
      uFang.position.set(fx, -0.05, 0.27);
      hPivot.add(uFang);
    }

    const lowerJaw = new THREE.Group();
    lowerJaw.position.set(0, -0.07, 0.03);
    const jawMesh = reg(new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), carapaceMat));
    jawMesh.scale.set(0.92, 0.44, 1.36);
    jawMesh.position.z = 0.09;
    lowerJaw.add(jawMesh);
    for (const fx of [-0.09, -0.03, 0.03, 0.09]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.075, 6), fangMat);
      fang.position.set(fx, 0.055, 0.24);
      lowerJaw.add(fang);
    }
    hPivot.add(lowerJaw);

    group.add(hPivot);
    headPivot = hPivot;
    animPart = hPivot;
    secondaryPart = lowerJaw;
  } else if (archetype === 'cinder_cultist') {
    // 16-Part Pyromancer Alchemist: Layered Crimson Velvet Robe, Belt Pitch Flasks,
    // Horned Bronze Sun-Mask, Floating Ember Halo, Right Brazier Staff & Left Pitch Vial + Kris Dagger
    const velvetMat = new THREE.MeshPhysicalMaterial({
      color: 0x7f1d1d,
      roughness: 0.78,
      metalness: 0.04,
      sheen: 0.9,
      sheenRoughness: 0.32,
      sheenColor: new THREE.Color(0xfca5a5),
    });
    const darkLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x291d18,
      bumpMap: textures.leatherBump,
      bumpScale: 0.015,
      roughness: 0.82,
      metalness: 0.1,
    });
    const bronzeGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xe59a38,
      metalness: 0.92,
      roughness: 0.2,
      anisotropy: 0.72,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 1.15,
      roughness: 0.16,
    });
    const pitchGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      emissive: 0x92400e,
      emissiveIntensity: 0.75,
      roughness: 0.08,
      clearcoat: 1.0,
    });

    const robePts = [
      new THREE.Vector2(0.54, 0.02),
      new THREE.Vector2(0.45, 0.38),
      new THREE.Vector2(0.31, 0.88),
      new THREE.Vector2(0.34, 1.18),
      new THREE.Vector2(0.25, 1.36),
      new THREE.Vector2(0, 1.4),
    ];
    const robe = reg(new THREE.Mesh(new THREE.LatheGeometry(robePts, 22), velvetMat));
    group.add(robe);

    // Alchemist Belt + 3 Hip Pitch Vials
    const belt = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.11, 18), darkLeatherMat));
    belt.position.y = 0.86;
    group.add(belt);
    for (let i = -1; i <= 1; i++) {
      const hipVial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), pitchGlassMat);
      hipVial.scale.set(0.85, 1.25, 0.85);
      hipVial.position.set(-0.28 + i * 0.06, 0.82, 0.2 + Math.abs(i) * -0.05);
      group.add(hipVial);
    }

    // Hammered Gold Scalloped Mantle & Twin Engraved Pauldrons
    const mantle = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.44, 0.26, 18), bronzeGoldMat));
    mantle.position.y = 1.24;
    group.add(mantle);
    for (const px of [-0.38, 0.38]) {
      const pauldron = reg(
        new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), bronzeGoldMat)
      );
      pauldron.position.set(px, 1.3, 0.02);
      pauldron.rotation.z = px > 0 ? -0.4 : 0.4;
      group.add(pauldron);
    }

    // Floating Pyromantic Sun-Halo behind Shoulders (`tailOrWings`)
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 1.54, -0.18);
    const haloRing = reg(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 10, 28), bronzeGoldMat));
    haloGroup.add(haloRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 6), emberMat);
      ray.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0);
      ray.rotation.z = a - Math.PI / 2;
      haloGroup.add(ray);
    }
    group.add(haloGroup);
    tailOrWings = haloGroup;

    // Cowl + Horned Bronze Sun-Mask (`headPivot`)
    const hPivot = new THREE.Group();
    hPivot.position.set(0, 1.52, 0.03);
    const cowl = reg(new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), velvetMat));
    cowl.scale.set(0.96, 1.14, 1.08);
    hPivot.add(cowl);

    const mask = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.26, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84), bronzeGoldMat));
    mask.position.set(0, -0.02, 0.11);
    hPivot.add(mask);

    for (const hx of [-0.14, 0.14]) {
      const horn = reg(new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.22, 8), bronzeGoldMat));
      horn.position.set(hx, 0.18, 0.12);
      horn.rotation.z = hx > 0 ? -0.35 : 0.35;
      horn.rotation.x = 0.2;
      hPivot.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), emberMat);
      eye.position.set(hx * 0.48, 0.01, 0.26);
      hPivot.add(eye);
    }
    group.add(hPivot);
    headPivot = hPivot;

    // Right Arm + Sun-Brazier Staff (`animPart` / `rightArm`)
    const staffPivot = new THREE.Group();
    staffPivot.position.set(0.44, 1.02, 0.18);
    const rSleeve = reg(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 10), velvetMat));
    rSleeve.rotation.x = Math.PI / 2.4;
    rSleeve.position.set(-0.04, 0.12, -0.08);
    staffPivot.add(rSleeve);

    const shaft = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 1.76, 12), bronzeGoldMat));
    staffPivot.add(shaft);
    const cageOuter = reg(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 22), bronzeGoldMat));
    cageOuter.position.y = 0.94;
    staffPivot.add(cageOuter);
    const cageInner = reg(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.014, 8, 18), bronzeGoldMat));
    cageInner.rotation.y = Math.PI / 2;
    cageInner.position.y = 0.94;
    staffPivot.add(cageInner);
    const flameCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 1), emberMat);
    flameCore.position.y = 0.94;
    staffPivot.add(flameCore);
    group.add(staffPivot);
    animPart = staffPivot;
    rightArm = staffPivot;

    // Left Arm + Alchemical Pitch Vial & Sacrificial Kris Dagger (`leftArm` / `secondaryPart`)
    const offhandPivot = new THREE.Group();
    offhandPivot.position.set(-0.42, 1.06, 0.22);
    const lSleeve = reg(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 10), velvetMat));
    lSleeve.rotation.x = Math.PI / 2.3;
    lSleeve.position.set(0.04, 0.08, -0.08);
    offhandPivot.add(lSleeve);

    const heldFlask = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), pitchGlassMat);
    heldFlask.position.set(0, -0.02, 0.14);
    offhandPivot.add(heldFlask);
    const flaskNeck = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.08, 10), bronzeGoldMat));
    flaskNeck.position.set(0, 0.08, 0.14);
    offhandPivot.add(flaskNeck);

    const krisBlade = reg(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.34, 6), bronzeGoldMat));
    krisBlade.rotation.x = Math.PI / 2;
    krisBlade.position.set(-0.08, -0.08, 0.22);
    offhandPivot.add(krisBlade);

    group.add(offhandPivot);
    leftArm = offhandPivot;
    secondaryPart = offhandPivot;
  } else if (archetype === 'basalt_golem') {
    // 17-Part Tectonic Siege Construct: Columnar Basalt Greaves, Caged Spinning Magma Core,
    // Volcanic Back Crystal Spires, Recessed Monolith Crown & Independent Clawed Siege Gauntlets
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x474e5c,
      bumpMap: textures.wallBump,
      bumpScale: 0.055,
      roughness: 0.86,
      metalness: 0.16,
    });
    const obsidianTrim = new THREE.MeshPhysicalMaterial({
      color: 0x1e2430,
      roughness: 0.28,
      metalness: 0.75,
      clearcoat: 0.68,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xea580c,
      emissiveIntensity: 1.2,
      roughness: 0.18,
    });

    // Heavy Pillar Legs + Obsidian Knee Guards
    for (const lx of [-0.32, 0.32]) {
      const leg = reg(new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), basaltMat));
      leg.scale.set(0.92, 1.38, 0.98);
      leg.position.set(lx, 0.35, 0);
      group.add(leg);

      const knee = reg(new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), obsidianTrim));
      knee.position.set(lx, 0.5, 0.22);
      group.add(knee);
    }

    const pelvis = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.28, 8), obsidianTrim));
    pelvis.position.set(0, 0.72, 0);
    group.add(pelvis);

    // Split Basalt Chest Framing Exposed Spinning Magma Core (`secondaryPart`)
    for (const cx of [-0.28, 0.28]) {
      const ribSlab = reg(new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), basaltMat));
      ribSlab.scale.set(0.88, 1.08, 0.84);
      ribSlab.position.set(cx, 1.14, 0);
      group.add(ribSlab);
    }
    const magmaCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), magmaMat);
    magmaCore.position.set(0, 1.14, 0.14);
    group.add(magmaCore);
    secondaryPart = magmaCore;

    // Dorsal Volcanic Crystal Spires (`tailOrWings`)
    const dorsalGroup = new THREE.Group();
    dorsalGroup.position.set(0, 1.44, -0.24);
    for (const [sx, sy, rotZ] of [
      [-0.24, 0.08, 0.38],
      [0.24, 0.08, -0.38],
      [-0.1, 0.22, 0.16],
      [0.1, 0.22, -0.16],
    ]) {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42, 6), magmaMat);
      crystal.position.set(sx, sy, 0);
      crystal.rotation.x = -0.35;
      crystal.rotation.z = rotZ;
      dorsalGroup.add(crystal);
    }
    group.add(dorsalGroup);
    tailOrWings = dorsalGroup;

    // Recessed Monolith Head + Furnace Visor (`headPivot`)
    const hPivot = new THREE.Group();
    hPivot.position.set(0, 1.64, 0.1);
    const head = reg(new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), obsidianTrim));
    head.scale.set(1.08, 0.92, 0.96);
    hPivot.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.09), magmaMat);
    visor.position.set(0, 0, 0.21);
    hPivot.add(visor);
    group.add(hPivot);
    headPivot = hPivot;

    // Dual Articulated Siege-Gauntlet Arms (`animPart` + independent `leftArm` & `rightArm`)
    const armsPivot = new THREE.Group();
    armsPivot.position.set(0, 1.32, 0);

    const buildSiegeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.72, 0, 0);

      const pauldron = reg(new THREE.Mesh(new THREE.DodecahedronGeometry(0.27, 0), obsidianTrim));
      pauldron.position.set(0, 0.1, 0);
      arm.add(pauldron);

      const bicep = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.38, 8), basaltMat));
      bicep.position.set(side * 0.04, -0.18, 0.05);
      arm.add(bicep);

      const gauntlet = reg(new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), basaltMat));
      gauntlet.scale.set(0.92, 1.35, 1.05);
      gauntlet.position.set(side * 0.06, -0.56, 0.18);
      arm.add(gauntlet);

      const runeBand = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 8, 16), magmaMat);
      runeBand.rotation.x = Math.PI / 2;
      runeBand.position.set(side * 0.06, -0.46, 0.18);
      arm.add(runeBand);

      for (const cx of [-0.1, 0, 0.1]) {
        const claw = reg(new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.2, 6), obsidianTrim));
        claw.rotation.x = Math.PI * 0.88;
        claw.position.set(side * 0.06 + cx, -0.88, 0.26);
        arm.add(claw);
      }
      return arm;
    };

    const lArm = buildSiegeArm(-1);
    const rArm = buildSiegeArm(1);
    armsPivot.add(lArm, rArm);
    group.add(armsPivot);

    animPart = armsPivot;
    leftArm = lArm;
    rightArm = rArm;
  } else if (archetype === 'voltaic_wisp') {
    // 16-Part Storm-Archon Construct: Multi-Shell Plasma Core, Crowned Lightning Mask,
    // Triple Counter-Rotating Copper Astrolabe Rings & 4 Articulated Storm-Crystal Conductor Wings
    const plasmaMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x0284c7,
      emissiveIntensity: 1.25,
      roughness: 0.06,
      clearcoat: 1.0,
    });
    const sparkCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 1.4,
      roughness: 0.05,
    });
    const copperMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.32,
      metalness: 0.95,
      roughness: 0.16,
      anisotropy: 0.78,
    });

    const floatRoot = new THREE.Group();
    floatRoot.position.set(0, 1.14, 0);

    const core = reg(new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 2), plasmaMat));
    floatRoot.add(core);
    const innerSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), sparkCoreMat);
    floatRoot.add(innerSpark);

    // Crowned Archon Visage (`headPivot`)
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.26, 0.18);
    for (const [cx, rotZ] of [
      [-0.14, 0.35],
      [0, 0],
      [0.14, -0.35],
    ]) {
      const spire = reg(new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 6), copperMat));
      spire.position.set(cx, 0.1, 0);
      spire.rotation.z = rotZ;
      crownGroup.add(spire);
    }
    floatRoot.add(crownGroup);
    headPivot = crownGroup;

    // Triple Astrolabe Gyroscope Rings
    const gyroOuter = reg(new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.026, 12, 32), copperMat));
    gyroOuter.rotation.x = Math.PI / 3;
    floatRoot.add(gyroOuter);

    const gyroInner = new THREE.Group();
    const ringMid = reg(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.02, 10, 28), copperMat));
    ringMid.rotation.y = Math.PI / 3;
    const ringEq = reg(new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.016, 8, 24), plasmaMat));
    ringEq.rotation.x = Math.PI / 2;
    gyroInner.add(ringMid, ringEq);
    floatRoot.add(gyroInner);

    // 4 Articulated Conductor Wing-Vanes (`leftArm` & `rightArm` wing pairs)
    const buildWingPair = (side: -1 | 1) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.42, 0.04, -0.05);
      for (const [vy, rotZ, len] of [
        [0.2, side * -0.45, 0.56],
        [-0.2, side * -1.05, 0.46],
      ]) {
        const frame = reg(new THREE.Mesh(new THREE.BoxGeometry(0.045, len, 0.09), copperMat));
        frame.position.set(side * 0.22, vy, 0);
        frame.rotation.z = rotZ;
        wingPivot.add(frame);

        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), plasmaMat);
        crystal.scale.set(0.55, 2.2, 0.85);
        crystal.position.set(side * 0.34, vy * 1.15, 0);
        crystal.rotation.z = rotZ;
        wingPivot.add(crystal);
      }
      return wingPivot;
    };

    const wingPairL = buildWingPair(-1);
    const wingPairR = buildWingPair(1);
    group.add(floatRoot);
    // Attach wing pairs to group at float height so they face forward cleanly while rings spin
    const wingRig = new THREE.Group();
    wingRig.position.set(0, 1.14, 0);
    wingRig.add(wingPairL, wingPairR);
    group.add(wingRig);

    animPart = floatRoot;
    secondaryPart = gyroInner;
    leftArm = wingPairL;
    rightArm = wingPairR;
    tailOrWings = wingRig;
  } else {
    // obsidian_warden (Boss — 18 Parts): Fluted Volcanic-Glass Gothic Plate, Crimson Warlord Cape,
    // Horned Dread-Helm, Floating 6-Blade Iron Halo, Left Obsidian Tower Shield & Right Ruin Greatsword
    const obsidianArmorMat = new THREE.MeshPhysicalMaterial({
      color: 0x171923,
      map: textures.steelColor,
      bumpMap: textures.steelBump,
      bumpScale: 0.008,
      roughness: 0.12,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      anisotropy: 0.7,
    });
    const royalGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      metalness: 0.95,
      roughness: 0.18,
      anisotropy: 0.78,
    });
    const furnaceMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xdc2626,
      emissiveIntensity: 1.2,
      roughness: 0.18,
    });
    const capeMat = new THREE.MeshPhysicalMaterial({
      color: 0x691414,
      roughness: 0.82,
      sheen: 0.85,
      sheenColor: new THREE.Color(0xf87171),
      side: THREE.DoubleSide,
    });

    for (const lx of [-0.34, 0.34]) {
      const greave = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.86, 16), obsidianArmorMat));
      greave.position.set(lx, 0.43, 0);
      group.add(greave);

      const sabaton = reg(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 8), royalGoldMat));
      sabaton.rotation.x = Math.PI / 2;
      sabaton.position.set(lx, 0.09, 0.14);
      group.add(sabaton);
    }

    // Sculpted Fluted Gothic Cuirass + Molten Furnace Heart
    const cuirassPts = [
      new THREE.Vector2(0.38, 0.78),
      new THREE.Vector2(0.34, 1.04),
      new THREE.Vector2(0.58, 1.48),
      new THREE.Vector2(0.46, 1.74),
      new THREE.Vector2(0, 1.78),
    ];
    const cuirass = reg(new THREE.Mesh(new THREE.LatheGeometry(cuirassPts, 20), obsidianArmorMat));
    cuirass.scale.set(1.06, 1, 0.78);
    group.add(cuirass);

    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), furnaceMat);
    heart.position.set(0, 1.34, 0.38);
    group.add(heart);

    // Sweeping Warlord Mantle Cape
    const capeGeo = new THREE.CylinderGeometry(0.42, 0.72, 1.42, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    const cape = reg(new THREE.Mesh(capeGeo, capeMat));
    cape.position.set(0, 0.94, -0.14);
    group.add(cape);

    // Floating 6-Spoke Blazing Iron Halo (`tailOrWings`)
    const bossHalo = new THREE.Group();
    bossHalo.position.set(0, 1.88, -0.34);
    const haloRing = reg(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.028, 10, 32), royalGoldMat));
    bossHalo.add(haloRing);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 6), furnaceMat);
      spike.position.set(Math.cos(ang) * 0.75, Math.sin(ang) * 0.75, 0);
      spike.rotation.z = ang - Math.PI / 2;
      bossHalo.add(spike);
    }
    group.add(bossHalo);
    tailOrWings = bossHalo;

    for (const px of [-0.68, 0.68]) {
      const pauldron = reg(
        new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), royalGoldMat)
      );
      pauldron.position.set(px, 1.6, 0);
      pauldron.rotation.z = px > 0 ? -0.35 : 0.35;
      group.add(pauldron);
    }

    // Dread-Helm + Gilded Horns (`headPivot`)
    const hPivot = new THREE.Group();
    hPivot.position.set(0, 1.98, 0.04);
    const helm = reg(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.46, 16), obsidianArmorMat));
    hPivot.add(helm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.065, 0.08), furnaceMat);
    visor.position.set(0, 0, 0.21);
    hPivot.add(visor);

    for (const hx of [-0.26, 0.26]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(hx * 0.8, 0.14, 0),
        new THREE.Vector3(hx * 1.45, 0.36, 0.06),
        new THREE.Vector3(hx * 1.15, 0.62, 0.14),
      ]);
      const horn = reg(new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.048, 8, false), royalGoldMat));
      hPivot.add(horn);
    }
    group.add(hPivot);
    headPivot = hPivot;

    // Left Arm: Runed Obsidian Tower Aegis Shield (`leftArm` / `secondaryPart`)
    const shieldPivot = new THREE.Group();
    shieldPivot.position.set(-0.74, 1.3, 0.28);
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, -0.58);
    shieldShape.quadraticCurveTo(0.36, -0.38, 0.38, 0.32);
    shieldShape.lineTo(0, 0.46);
    shieldShape.lineTo(-0.38, 0.32);
    shieldShape.quadraticCurveTo(-0.36, -0.38, 0, -0.58);
    const shieldBody = reg(
      new THREE.Mesh(extrudeCenteredBlade(shieldShape, 0.06, 0.015, 0.015), obsidianArmorMat)
    );
    shieldPivot.add(shieldBody);
    const shieldRim = reg(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 20), royalGoldMat));
    shieldRim.position.z = 0.045;
    shieldPivot.add(shieldRim);
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), furnaceMat);
    shieldBoss.position.z = 0.06;
    shieldPivot.add(shieldBoss);
    group.add(shieldPivot);
    leftArm = shieldPivot;
    secondaryPart = shieldPivot;

    // Right Arm: Colossal Obsidian-Flame Ruin Greatsword (`animPart` / `rightArm`)
    const swordPivot = new THREE.Group();
    swordPivot.position.set(0.78, 1.38, 0.24);
    const gsShape = new THREE.Shape();
    gsShape.moveTo(0, -0.2);
    gsShape.lineTo(0.1, -0.08);
    gsShape.lineTo(0.072, 1.18);
    gsShape.lineTo(0, 1.48);
    gsShape.lineTo(-0.072, 1.18);
    gsShape.lineTo(-0.1, -0.08);
    gsShape.closePath();
    const gsBlade = reg(new THREE.Mesh(extrudeCenteredBlade(gsShape, 0.034, 0.008, 0.008), obsidianArmorMat));
    swordPivot.add(gsBlade);

    const gsFlame = new THREE.Mesh(new THREE.BoxGeometry(0.042, 1.22, 0.042), furnaceMat);
    gsFlame.position.y = 0.56;
    swordPivot.add(gsFlame);

    const gsGuard = reg(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.56), royalGoldMat));
    gsGuard.position.y = -0.22;
    swordPivot.add(gsGuard);

    group.add(swordPivot);
    animPart = swordPivot;
    rightArm = swordPivot;
  }

  // World-space Billboard HP Bar
  const barY = isBoss ? 2.82 : 2.02;
  const barW = isBoss ? 1.48 : 1.0;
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

  // Elemental Status Ring
  const sRingGeo = new THREE.RingGeometry(0.56, 0.69, 28);
  sRingGeo.rotateX(-Math.PI / 2);
  const statusRing = new THREE.Mesh(
    sRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  statusRing.position.y = 0.028;
  statusRing.visible = false;
  group.add(statusRing);

  // Rotating Telegraph Warning Rune Ring (visible while charging a telegraphed attack)
  const telRingGeo = new THREE.RingGeometry(isBoss ? 0.86 : 0.68, isBoss ? 1.06 : 0.84, 6);
  telRingGeo.rotateX(-Math.PI / 2);
  const telegraphRing = new THREE.Mesh(
    telRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    })
  );
  telegraphRing.position.y = 0.036;
  telegraphRing.visible = false;
  group.add(telegraphRing);

  // Protective Ward / Bulwark Shield Dome (visible when enemy.status.shield > 0)
  const shieldAura = new THREE.Mesh(
    new THREE.IcosahedronGeometry(isBoss ? 1.15 : 0.82, 1),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  shieldAura.position.y = isBoss ? 1.25 : 0.95;
  shieldAura.visible = false;
  group.add(shieldAura);

  const setFlash = (flashing: boolean) => {
    for (const item of bodyMeshes) {
      item.mesh.material = flashing ? flashMat : item.orig;
    }
  };

  return {
    group,
    animPart,
    secondaryPart,
    headPivot,
    leftArm,
    rightArm,
    tailOrWings,
    hpFill,
    statusRing,
    telegraphRing,
    shieldAura,
    setFlash,
  };
}

/**
 * 3D Crypt DNA Shrine (Turned Stone Column Pedestal + Crystalline Basin + Double-Helix DNA)
 */
export function createShrine3DModel(textures: DungeonTextures): {
  group: THREE.Group;
  helixGroup: THREE.Group;
} {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(textures.contactShadow, 1.08));

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x4b5568,
    bumpMap: textures.wallBump,
    bumpScale: 0.04,
    roughness: 0.68,
    metalness: 0.14,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe59a38,
    roughness: 0.2,
    metalness: 0.92,
    anisotropy: 0.7,
  });
  const basinMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.95,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  const altarProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.96, 0),
    new THREE.Vector2(0.92, 0.16),
    new THREE.Vector2(0.72, 0.26),
    new THREE.Vector2(0.52, 0.56),
    new THREE.Vector2(0.68, 0.82),
    new THREE.Vector2(0.62, 0.9),
    new THREE.Vector2(0, 0.9),
  ];
  const altar = new THREE.Mesh(new THREE.LatheGeometry(altarProfile, 24), stoneMat);
  group.add(altar);

  const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.038, 12, 28), goldMat);
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = 0.88;
  group.add(goldRim);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.48, 0.05, 24), basinMat);
  basin.position.y = 0.91;
  group.add(basin);

  const helixGroup = new THREE.Group();
  helixGroup.position.y = 1.68;

  const strandAMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 1.05, roughness: 0.15 });
  const strandBMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xd97706, emissiveIntensity: 1.0, roughness: 0.15 });
  const rungMat = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0x9333ea, emissiveIntensity: 0.9, roughness: 0.25 });

  const rungs = 10;
  for (let i = 0; i < rungs; i++) {
    const t = i / (rungs - 1) - 0.5;
    const y = t * 1.18;
    const ang = i * 0.68;
    const r = 0.28;

    const nodeA = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 14), strandAMat);
    nodeA.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    helixGroup.add(nodeA);

    const nodeB = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 14), strandBMat);
    nodeB.position.set(-Math.cos(ang) * r, y, -Math.sin(ang) * r);
    helixGroup.add(nodeB);

    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, r * 2, 8), rungMat);
    rung.position.y = y;
    rung.rotation.z = Math.PI / 2;
    rung.rotation.y = -ang;
    helixGroup.add(rung);
  }

  group.add(helixGroup);
  return { group, helixGroup };
}

/**
 * 3D Chiseled Descent Stairwell Monument
 */
export function createStairs3DModel(textures: DungeonTextures): THREE.Group {
  const group = new THREE.Group();
  const rimMat = new THREE.MeshPhysicalMaterial({ color: 0xe59a38, roughness: 0.24, metalness: 0.9, anisotropy: 0.6 });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x4b5568,
    bumpMap: textures.floorBump,
    bumpScale: 0.04,
    roughness: 0.72,
    metalness: 0.12,
  });
  const abyssMat = new THREE.MeshBasicMaterial({ color: 0x040508 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.05, roughness: 0.15 });

  const opening = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), abyssMat);
  opening.rotation.x = -Math.PI / 2;
  opening.position.y = 0.02;
  group.add(opening);

  for (const [bx, bz, bw, bd] of [
    [0, -1.0, 2.14, 0.14],
    [0, 1.0, 2.14, 0.14],
    [-1.0, 0, 0.14, 1.92],
    [1.0, 0, 0.14, 1.92],
  ]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.13, bd), rimMat);
    curb.position.set(bx, 0.065, bz);
    group.add(curb);
  }

  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.38), stepMat);
    step.position.set(0, 0.03 - i * 0.05, -0.65 + i * 0.42);
    group.add(step);
  }

  for (const [cx, cz] of [
    [-0.98, -0.98],
    [0.98, -0.98],
    [-0.98, 0.98],
    [0.98, 0.98],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.52, 14), rimMat);
    post.position.set(cx, 0.26, cz);
    group.add(post);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), beaconMat);
    gem.position.set(cx, 0.58, cz);
    group.add(gem);
  }

  return group;
}

/**
 * Hyper-Realistic 3D Ground Loot:
 * - Weapons render their exact bespoke 3D Weapon Model!
 * - Consumables render a blown-glass alchemist flask with cork & glowing liquid meniscus!
 * - Armor/Relics/Spurs render sculpted 3D gear trophies!
 */
export function createLoot3DModel(
  item: LootItem,
  textures: DungeonTextures,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.add(createContactShadowDisc(textures.contactShadow, 0.48));

  const rarityColors: Record<LootRarity, number> = {
    common: 0xcbd5e1,
    uncommon: 0x4ade80,
    rare: 0x38bdf8,
    epic: 0xc084fc,
    mythic: 0xf59e0b,
  };
  const col = rarityColors[item.rarity];

  const ringGeo = new THREE.RingGeometry(0.32, 0.41, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
  );
  ring.position.y = 0.02;
  group.add(ring);

  const bobGroup = new THREE.Group();
  bobGroup.name = 'bobGroup';
  bobGroup.position.y = 0.36;

  if (item.kind === 'equipment' && item.slot === 'weapon') {
    const weaponMesh = createWeapon3DModel(item, textures, isSoftwareGl);
    weaponMesh.scale.setScalar(0.95);
    weaponMesh.rotation.set(0.35, 0, 0.58);
    weaponMesh.position.y = -0.14;
    bobGroup.add(weaponMesh);
  } else if (item.kind === 'consumable') {
    const liquidHex =
      item.consumableKind === 'health_potion'
        ? 0xdc2626
        : item.consumableKind === 'mana_tonic'
          ? 0x0284c7
          : item.consumableKind === 'oil_bomb'
            ? 0x92400e
            : 0x9333ea;

    // Optical Blown-Glass Alchemist Vial + Glowing Liquid Core
    const flaskPts = [
      new THREE.Vector2(0, -0.18),
      new THREE.Vector2(0.16, -0.14),
      new THREE.Vector2(0.19, -0.02),
      new THREE.Vector2(0.13, 0.09),
      new THREE.Vector2(0.055, 0.14),
      new THREE.Vector2(0.068, 0.22),
    ];
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 1,
      transmission: isSoftwareGl ? 0 : 0.9,
      roughness: 0.06,
      ior: 1.52,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const flask = new THREE.Mesh(new THREE.LatheGeometry(flaskPts, 20), glassMat);
    flask.renderOrder = 2;
    bobGroup.add(flask);

    const liquidMat = new THREE.MeshStandardMaterial({
      color: liquidHex,
      emissive: liquidHex,
      emissiveIntensity: 0.85,
      roughness: 0.15,
    });
    const liquid = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), liquidMat);
    liquid.position.y = -0.04;
    bobGroup.add(liquid);

    const brassRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.064, 0.012, 8, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xe59a38, metalness: 0.9, roughness: 0.22 })
    );
    brassRim.rotation.x = Math.PI / 2;
    brassRim.position.y = 0.2;
    bobGroup.add(brassRim);

    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.04, 0.075, 12),
      new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.88 })
    );
    cork.position.y = 0.25;
    bobGroup.add(cork);
  } else {
    // Sculpted Steel/Gold Relic or Cuirass Trophy
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: col,
      map: textures.steelColor,
      metalness: 0.9,
      roughness: 0.2,
      clearcoat: 0.6,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xe59a38, metalness: 0.92, roughness: 0.22 });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), metalMat);
    bobGroup.add(core);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 10, 24), goldMat);
    halo.rotation.x = Math.PI / 3;
    bobGroup.add(halo);
  }

  group.add(bobGroup);
  return group;
}

/**
 * 3D Wrought-Iron Wall Torch Sconce with Brazier Basket & Layered Flame
 */
export function createWallSconce3DModel(textures: DungeonTextures): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x222733,
    bumpMap: textures.steelBump,
    bumpScale: 0.012,
    roughness: 0.48,
    metalness: 0.82,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.9 });
  const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const escutcheon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), ironMat);
  escutcheon.rotation.x = Math.PI / 2;
  escutcheon.scale.set(0.85, 1, 1.45);
  group.add(escutcheon);

  const bracketCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0.01),
    new THREE.Vector3(0, -0.05, 0.14),
    new THREE.Vector3(0, 0.04, 0.22),
  ]);
  const bracket = new THREE.Mesh(new THREE.TubeGeometry(bracketCurve, 10, 0.022, 8, false), ironMat);
  group.add(bracket);

  const basket = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 16), ironMat);
  basket.rotation.x = Math.PI / 2 - 0.2;
  basket.position.set(0, 0.2, 0.23);
  group.add(basket);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.026, 0.36, 12), woodMat);
  shaft.position.set(0, 0.1, 0.21);
  shaft.rotation.x = 0.2;
  group.add(shaft);

  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 12), outerFlameMat);
  flameOuter.position.set(0, 0.35, 0.25);
  flameOuter.name = 'flame';
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 10), innerFlameMat);
  flameInner.position.set(0, -0.03, 0);
  flameOuter.add(flameInner);

  return group;
}
