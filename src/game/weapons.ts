import { ElementType, LootItem } from './types';

export type WeaponArchetype =
  | 'ironblade'
  | 'basalt_cleaver'
  | 'runed_halberd'
  | 'cinder_glaive'
  | 'crypt_falchion'
  | 'voltaic_spear';

export type WeaponAttackMotion =
  | 'diagonal_slash'
  | 'overhead_cleave'
  | 'wide_sweep'
  | 'figure_eight'
  | 'rapid_twin_slice'
  | 'viper_thrust';

export interface WeaponSpec {
  archetype: WeaponArchetype;
  baseName: string;
  styleName: string;
  attackMotion: WeaponAttackMotion;
  swingDuration: number;
  basePosturePos: [number, number, number];
  basePostureRot: [number, number, number];
  trailColor: number;
  slashPlaneTilt: number;
  isThrust: boolean;
}

export const WEAPON_SPECS: Record<WeaponArchetype, WeaponSpec> = {
  ironblade: {
    archetype: 'ironblade',
    baseName: 'Traveler Ironblade',
    styleName: 'Damascus Cross-Slash',
    attackMotion: 'diagonal_slash',
    swingDuration: 0.42,
    basePosturePos: [0.35, -0.27, -0.58],
    basePostureRot: [-0.24, 0.52, 0.22],
    trailColor: 0xe2e8f0,
    slashPlaneTilt: -0.62,
    isThrust: false,
  },
  basalt_cleaver: {
    archetype: 'basalt_cleaver',
    baseName: 'Basalt Cleaver',
    styleName: 'Crushing Overhead Cleave',
    attackMotion: 'overhead_cleave',
    swingDuration: 0.54,
    basePosturePos: [0.36, -0.28, -0.58],
    basePostureRot: [-0.2, 0.62, 0.18],
    trailColor: 0xf97316,
    slashPlaneTilt: -1.42,
    isThrust: false,
  },
  runed_halberd: {
    archetype: 'runed_halberd',
    baseName: 'Runed Halberd',
    styleName: 'Wide Polearm Reap',
    attackMotion: 'wide_sweep',
    swingDuration: 0.5,
    basePosturePos: [0.38, -0.34, -0.64],
    basePostureRot: [-0.34, 0.56, 0.28],
    trailColor: 0x38bdf8,
    slashPlaneTilt: -0.12,
    isThrust: false,
  },
  cinder_glaive: {
    archetype: 'cinder_glaive',
    baseName: 'Cinder Glaive',
    styleName: 'Molten Figure-Eight Arc',
    attackMotion: 'figure_eight',
    swingDuration: 0.48,
    basePosturePos: [0.37, -0.33, -0.63],
    basePostureRot: [-0.3, 0.58, 0.3],
    trailColor: 0xfb923c,
    slashPlaneTilt: 0.52,
    isThrust: false,
  },
  crypt_falchion: {
    archetype: 'crypt_falchion',
    baseName: 'Crypt Falchion',
    styleName: 'Twin Scimitar Flurry',
    attackMotion: 'rapid_twin_slice',
    swingDuration: 0.4,
    basePosturePos: [0.34, -0.26, -0.56],
    basePostureRot: [-0.22, 0.58, 0.2],
    trailColor: 0xfde047,
    slashPlaneTilt: -0.22,
    isThrust: false,
  },
  voltaic_spear: {
    archetype: 'voltaic_spear',
    baseName: 'Voltaic Spear',
    styleName: 'Storm-Coil Viper Thrust',
    attackMotion: 'viper_thrust',
    swingDuration: 0.42,
    basePosturePos: [0.37, -0.31, -0.62],
    basePostureRot: [-0.52, 0.44, 0.22],
    trailColor: 0x38bdf8,
    slashPlaneTilt: 0,
    isThrust: true,
  },
};

export function getWeaponArchetype(item: LootItem | null | undefined): WeaponArchetype {
  if (!item) return 'ironblade';
  const n = item.name.toLowerCase();
  if (n.includes('cleaver')) return 'basalt_cleaver';
  if (n.includes('halberd')) return 'runed_halberd';
  if (n.includes('glaive')) return 'cinder_glaive';
  if (n.includes('falchion')) return 'crypt_falchion';
  if (n.includes('spear')) return 'voltaic_spear';
  return 'ironblade';
}

export interface WeaponEnchantVisual {
  element: ElementType | null;
  glowHex: number;
  glowCss: string;
  intensity: number;
}

export function getWeaponEnchantment(item: LootItem | null | undefined): WeaponEnchantVisual {
  if (!item) {
    return { element: null, glowHex: 0xe2e8f0, glowCss: '#e2e8f0', intensity: 0 };
  }
  const s = item.stats;
  if ((s.fireBonus ?? 0) > 0 || item.name.includes('Cinder') || item.name.includes('Scorching')) {
    return { element: 'fire', glowHex: 0xf97316, glowCss: '#f97316', intensity: 0.85 };
  }
  if ((s.frostBonus ?? 0) > 0 || item.name.includes('Glacial')) {
    return { element: 'frost', glowHex: 0x38bdf8, glowCss: '#38bdf8', intensity: 0.85 };
  }
  if ((s.lightningBonus ?? 0) > 0 || item.name.includes('Voltaic') || item.name.includes('Crackling')) {
    return { element: 'lightning', glowHex: 0xfacc15, glowCss: '#facc15', intensity: 0.9 };
  }
  if ((s.lifesteal ?? 0) > 0 || item.name.includes('Vampiric')) {
    return { element: 'physical', glowHex: 0xef4444, glowCss: '#ef4444', intensity: 0.8 };
  }
  if ((s.spellPower ?? 0) > 0 || item.name.includes('Runed') || item.name.includes('Runic')) {
    return { element: 'frost', glowHex: 0x60a5fa, glowCss: '#60a5fa', intensity: 0.7 };
  }
  const rarityGlow: Record<LootItem['rarity'], { hex: number; css: string; int: number }> = {
    common: { hex: 0xe2e8f0, css: '#e2e8f0', int: 0.05 },
    uncommon: { hex: 0x4ade80, css: '#4ade80', int: 0.35 },
    rare: { hex: 0x38bdf8, css: '#38bdf8', int: 0.55 },
    epic: { hex: 0xc084fc, css: '#c084fc', int: 0.72 },
    mythic: { hex: 0xf59e0b, css: '#f59e0b', int: 0.92 },
  };
  const rg = rarityGlow[item.rarity];
  return { element: null, glowHex: rg.hex, glowCss: rg.css, intensity: rg.int };
}

export interface WeaponAttackPose {
  posOffset: [number, number, number];
  rotOffset: [number, number, number];
  slashIntensity: number;
  slashProgress: number;
  cameraKickPitch: number;
  cameraKickYaw: number;
  cameraKickRoll: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure multi-phase attack kinematics (windup -> active strike -> impact follow-through -> recovery)
 * uniquely tailored to each of the 6 weapon archetypes.
 * Guaranteed boundary continuity: returns all zeros at p <= 0 and p >= 1.
 */
export function sampleWeaponAttackPose(archetype: WeaponArchetype, rawP: number): WeaponAttackPose {
  if (rawP <= 0 || rawP >= 1) {
    return {
      posOffset: [0, 0, 0],
      rotOffset: [0, 0, 0],
      slashIntensity: 0,
      slashProgress: 0,
      cameraKickPitch: 0,
      cameraKickYaw: 0,
      cameraKickRoll: 0,
    };
  }

  const p = Math.max(0, Math.min(1, rawP));

  if (archetype === 'ironblade') {
    // Crisp Damascus Cross-Slash: draw high-right -> diagonal snap down-left -> guard return
    if (p < 0.24) {
      const w = smoothstep(0, 0.24, p);
      return {
        posOffset: [0.13 * w, 0.16 * w, 0.1 * w],
        rotOffset: [0.46 * w, -0.32 * w, -0.48 * w],
        slashIntensity: 0,
        slashProgress: 0,
        cameraKickPitch: 0.012 * w,
        cameraKickYaw: -0.014 * w,
        cameraKickRoll: -0.01 * w,
      };
    }
    if (p < 0.58) {
      const s = smoothstep(0.24, 0.58, p);
      const bell = Math.sin(s * Math.PI);
      return {
        posOffset: [0.13 - 0.58 * s, 0.16 - 0.36 * s, 0.1 - 0.38 * bell - 0.18 * s],
        rotOffset: [0.46 - 1.62 * s, -0.32 + 1.28 * s, -0.48 + 1.72 * s],
        slashIntensity: bell,
        slashProgress: s,
        cameraKickPitch: 0.012 - 0.036 * s,
        cameraKickYaw: -0.014 + 0.038 * s,
        cameraKickRoll: -0.01 + 0.028 * bell,
      };
    }
    const r = 1 - smoothstep(0.58, 1, p);
    return {
      posOffset: [-0.45 * r, -0.2 * r, -0.08 * r],
      rotOffset: [-1.16 * r, 0.96 * r, 1.24 * r],
      slashIntensity: 0,
      slashProgress: 1,
      cameraKickPitch: -0.024 * r,
      cameraKickYaw: 0.024 * r,
      cameraKickRoll: 0,
    };
  }

  if (archetype === 'basalt_cleaver') {
    // Heavy Two-Beat Overhead Cleave: high weighty lift -> brutal vertical smash -> slow haul up
    if (p < 0.3) {
      const w = smoothstep(0, 0.3, p);
      return {
        posOffset: [-0.1 * w, 0.29 * w, 0.14 * w],
        rotOffset: [0.76 * w, 0.16 * w, 0.14 * w],
        slashIntensity: 0,
        slashProgress: 0,
        cameraKickPitch: 0.024 * w,
        cameraKickYaw: 0,
        cameraKickRoll: -0.012 * w,
      };
    }
    if (p < 0.58) {
      const s = Math.pow(smoothstep(0.3, 0.58, p), 1.35);
      const bell = Math.sin(s * Math.PI);
      return {
        posOffset: [-0.1 - 0.14 * s, 0.29 - 0.66 * s, 0.14 - 0.48 * bell - 0.22 * s],
        rotOffset: [0.76 - 2.28 * s, 0.16 - 0.12 * s, 0.14 - 0.08 * s],
        slashIntensity: bell,
        slashProgress: s,
        cameraKickPitch: 0.024 - 0.082 * s,
        cameraKickYaw: 0,
        cameraKickRoll: 0.024 * bell,
      };
    }
    const r = 1 - smoothstep(0.58, 1, p);
    return {
      posOffset: [-0.24 * r, -0.37 * r, -0.08 * r],
      rotOffset: [-1.52 * r, 0.04 * r, 0.06 * r],
      slashIntensity: 0,
      slashProgress: 1,
      cameraKickPitch: -0.058 * r,
      cameraKickYaw: 0,
      cameraKickRoll: 0,
    };
  }

  if (archetype === 'runed_halberd') {
    // Wide Polearm Reap: level shaft right -> 160-deg horizontal sweep across viewport -> brace
    if (p < 0.26) {
      const w = smoothstep(0, 0.26, p);
      return {
        posOffset: [0.24 * w, 0.06 * w, 0.15 * w],
        rotOffset: [-0.22 * w, -0.62 * w, -1.04 * w],
        slashIntensity: 0,
        slashProgress: 0,
        cameraKickPitch: 0,
        cameraKickYaw: -0.024 * w,
        cameraKickRoll: -0.018 * w,
      };
    }
    if (p < 0.62) {
      const s = smoothstep(0.26, 0.62, p);
      const bell = Math.sin(s * Math.PI);
      return {
        posOffset: [0.24 - 0.84 * s, 0.06 - 0.04 * s, 0.15 - 0.48 * bell - 0.16 * s],
        rotOffset: [-0.22 - 0.35 * bell, -0.62 + 1.88 * s, -1.04 + 1.95 * s],
        slashIntensity: bell,
        slashProgress: s,
        cameraKickPitch: -0.014 * bell,
        cameraKickYaw: -0.024 + 0.064 * s,
        cameraKickRoll: -0.018 + 0.052 * s,
      };
    }
    const r = 1 - smoothstep(0.62, 1, p);
    return {
      posOffset: [-0.6 * r, 0.02 * r, -0.01 * r],
      rotOffset: [-0.22 * r, 1.26 * r, 0.91 * r],
      slashIntensity: 0,
      slashProgress: 1,
      cameraKickPitch: 0,
      cameraKickYaw: 0.04 * r,
      cameraKickRoll: 0.034 * r,
    };
  }

  if (archetype === 'cinder_glaive') {
    // Molten Figure-Eight Arc: low coil -> sweeping rising-to-falling molten arc with wrist spin
    if (p < 0.22) {
      const w = smoothstep(0, 0.22, p);
      return {
        posOffset: [-0.18 * w, -0.14 * w, 0.08 * w],
        rotOffset: [0.28 * w, 0.42 * w, 0.68 * w],
        slashIntensity: 0,
        slashProgress: 0,
        cameraKickPitch: -0.01 * w,
        cameraKickYaw: 0.015 * w,
        cameraKickRoll: 0.014 * w,
      };
    }
    if (p < 0.64) {
      const s = smoothstep(0.22, 0.64, p);
      const bell = Math.sin(s * Math.PI);
      const wave = Math.sin(s * Math.PI * 2);
      return {
        posOffset: [-0.18 + 0.46 * Math.sin(s * Math.PI * 0.85) - 0.28 * s, -0.14 + 0.28 * bell, 0.08 - 0.44 * bell],
        rotOffset: [0.28 - 1.48 * s, 0.42 - 1.16 * s, 0.68 - 1.84 * s + 0.22 * wave],
        slashIntensity: bell,
        slashProgress: s,
        cameraKickPitch: 0.022 * wave,
        cameraKickYaw: 0.015 - 0.042 * s,
        cameraKickRoll: -0.026 * bell,
      };
    }
    const r = 1 - smoothstep(0.64, 1, p);
    return {
      posOffset: [-0.18 * r, -0.14 * r, 0.08 * r],
      rotOffset: [-1.2 * r, -0.74 * r, -1.16 * r],
      slashIntensity: 0,
      slashProgress: 1,
      cameraKickPitch: 0,
      cameraKickYaw: -0.027 * r,
      cameraKickRoll: 0,
    };
  }

  if (archetype === 'crypt_falchion') {
    // Twin Scimitar Flurry: fast forehand slash -> immediate backhand cross-slice -> guard snap
    if (p < 0.15) {
      const w = smoothstep(0, 0.15, p);
      return {
        posOffset: [0.12 * w, 0.08 * w, 0.06 * w],
        rotOffset: [0.28 * w, -0.35 * w, -0.62 * w],
        slashIntensity: 0,
        slashProgress: 0,
        cameraKickPitch: 0,
        cameraKickYaw: -0.01 * w,
        cameraKickRoll: -0.01 * w,
      };
    }
    if (p < 0.44) {
      const s1 = smoothstep(0.15, 0.44, p);
      const bell1 = Math.sin(s1 * Math.PI);
      return {
        posOffset: [0.12 - 0.54 * s1, 0.08 - 0.12 * s1, 0.06 - 0.34 * bell1],
        rotOffset: [0.28 - 1.1 * s1, -0.35 + 1.25 * s1, -0.62 + 1.65 * s1],
        slashIntensity: bell1,
        slashProgress: s1 * 0.5,
        cameraKickPitch: -0.016 * bell1,
        cameraKickYaw: -0.01 + 0.034 * s1,
        cameraKickRoll: 0.022 * bell1,
      };
    }
    if (p < 0.74) {
      const s2 = smoothstep(0.44, 0.74, p);
      const bell2 = Math.sin(s2 * Math.PI);
      return {
        posOffset: [-0.42 + 0.52 * s2, -0.04 + 0.09 * bell2, -0.36 * bell2],
        rotOffset: [-0.82 + 0.94 * s2, 0.9 - 1.18 * s2, 1.03 - 1.45 * s2],
        slashIntensity: bell2,
        slashProgress: 0.5 + s2 * 0.5,
        cameraKickPitch: -0.018 * bell2,
        cameraKickYaw: 0.024 - 0.044 * s2,
        cameraKickRoll: -0.024 * bell2,
      };
    }
    const r = 1 - smoothstep(0.74, 1, p);
    return {
      posOffset: [0.1 * r, -0.04 * r, 0],
      rotOffset: [0.12 * r, -0.28 * r, -0.42 * r],
      slashIntensity: 0,
      slashProgress: 1,
      cameraKickPitch: 0,
      cameraKickYaw: -0.02 * r,
      cameraKickRoll: 0,
    };
  }

  // voltaic_spear: Viper Impaling Thrust — hip coil -> piston forward lunge + spiral twist -> snap back
  if (p < 0.24) {
    const w = smoothstep(0, 0.24, p);
    return {
      posOffset: [0.06 * w, -0.05 * w, 0.26 * w],
      rotOffset: [-0.58 * w, 0.24 * w, -0.22 * w],
      slashIntensity: 0,
      slashProgress: 0,
      cameraKickPitch: 0.012 * w,
      cameraKickYaw: 0,
      cameraKickRoll: -0.01 * w,
    };
  }
  if (p < 0.54) {
    const s = Math.pow(smoothstep(0.24, 0.54, p), 0.85);
    const bell = Math.sin(s * Math.PI);
    return {
      posOffset: [0.06 - 0.26 * s, -0.05 + 0.14 * s, 0.26 - 0.92 * s],
      rotOffset: [-0.58 - 0.26 * s, 0.24 + 0.08 * s, -0.22 + 1.35 * s],
      slashIntensity: bell,
      slashProgress: s,
      cameraKickPitch: 0.012 - 0.034 * s,
      cameraKickYaw: 0,
      cameraKickRoll: 0.022 * bell,
    };
  }
  const r = 1 - smoothstep(0.54, 1, p);
  return {
    posOffset: [-0.2 * r, 0.09 * r, -0.66 * r],
    rotOffset: [-0.84 * r, 0.32 * r, 1.13 * r],
    slashIntensity: 0,
    slashProgress: 1,
    cameraKickPitch: -0.022 * r,
    cameraKickYaw: 0,
    cameraKickRoll: 0,
  };
}
