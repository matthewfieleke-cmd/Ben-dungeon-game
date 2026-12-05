import {
  BreedTier,
  Chicken,
  ChickenStats,
  ChickenVisuals,
  Codon,
  DecodedLocus,
  GeneLocusMeta,
  LocusKey,
  Nucleotide,
} from './types';
import { createRng, SeededRng } from './rng';

export const NUCLEOTIDES: readonly Nucleotide[] = ['A', 'T', 'C', 'G'];

export const GENE_LOCI: readonly GeneLocusMeta[] = [
  {
    key: 'PLM',
    name: 'Plumage Affinity',
    index: 0,
    description: 'Controls elemental feather alignment, aura hue, and active companion strike element.',
    statLabel: 'Element',
  },
  {
    key: 'SPU',
    name: 'Spur Ossification',
    index: 1,
    description: 'Determines keratin density of battle spurs, boosting Companion ATK and Hero Crit.',
    statLabel: 'ATK / Crit',
  },
  {
    key: 'CRN',
    name: 'Crest & Marrow',
    index: 2,
    description: 'Governs bone reinforcement and comb crown, elevating Companion HP and Armor.',
    statLabel: 'HP / DEF',
  },
  {
    key: 'ARC',
    name: 'Arcane Resonance',
    index: 3,
    description: 'Amplifies elemental chain reactions triggered by the hero and companion.',
    statLabel: 'Combo DMG',
  },
  {
    key: 'MET',
    name: 'Metabolic Yield',
    index: 4,
    description: 'Regulates egg-laying and alchemical feather production every 6 dungeon turns.',
    statLabel: 'Resources',
  },
  {
    key: 'VEL',
    name: 'Stride Tendons',
    index: 5,
    description: 'Improves reflex agility, granting passive dodge rating during crypt exploration.',
    statLabel: 'Dodge',
  },
  {
    key: 'MUT',
    name: 'Mutagenic Helix',
    index: 6,
    description: 'Influences spontaneous beneficial point mutations during selective breeding.',
    statLabel: 'Mutation',
  },
  {
    key: 'ROY',
    name: 'Sovereign Motif',
    index: 7,
    description: 'Hidden recessive lineage codon required to unlock Rare & Mythic bloodlines.',
    statLabel: 'Lineage',
  },
];

interface AlleleSpec {
  codon: Codon;
  label: string;
  dominance: number; // Higher dominance expresses when heterozygous; recessive elites have low dominance (1)
  tier: 1 | 2 | 3 | 4;
  isRecessiveElite?: boolean;
  statSummary: string;
}

export const LOCUS_ALLELES: Record<LocusKey, readonly AlleleSpec[]> = {
  PLM: [
    { codon: 'ATG', label: 'Ember Plume', dominance: 4, tier: 1, statSummary: 'Fire affinity · Ignites foes' },
    { codon: 'CGA', label: 'Frost Down', dominance: 3, tier: 2, statSummary: 'Frost affinity · Chills water' },
    { codon: 'GCT', label: 'Volt Hackle', dominance: 3, tier: 2, statSummary: 'Lightning affinity · Conducts arcs' },
    { codon: 'TAC', label: 'Blight Quill', dominance: 2, tier: 3, statSummary: 'Venom affinity · Poisons targets' },
    { codon: 'GTA', label: 'Solar Crest (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: 'Solar affinity · +18% all reactions' },
  ],
  SPU: [
    { codon: 'AAA', label: 'Blunt Claw', dominance: 4, tier: 1, statSummary: '+4 Companion ATK · +2% Crit' },
    { codon: 'AAC', label: 'Hooked Talon', dominance: 3, tier: 2, statSummary: '+7 Companion ATK · +5% Crit' },
    { codon: 'ACG', label: 'Obsidian Spur', dominance: 2, tier: 3, statSummary: '+11 Companion ATK · +9% Crit' },
    { codon: 'GGG', label: 'Wyrmblade Spur (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: '+16 Companion ATK · +15% Crit' },
  ],
  CRN: [
    { codon: 'TTT', label: 'Light Keel', dominance: 4, tier: 1, statSummary: '28 HP · +1 DEF' },
    { codon: 'TTC', label: 'Iron Comb', dominance: 3, tier: 2, statSummary: '40 HP · +3 DEF' },
    { codon: 'TCC', label: 'Basalt Sternum', dominance: 2, tier: 3, statSummary: '54 HP · +5 DEF' },
    { codon: 'CCC', label: 'Aegis Crown (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: '74 HP · +8 DEF' },
  ],
  ARC: [
    { codon: 'CAT', label: 'Dormant Pith', dominance: 4, tier: 1, statSummary: '+5% Elemental Combo DMG' },
    { codon: 'CAG', label: 'Runed Quill', dominance: 3, tier: 2, statSummary: '+14% Elemental Combo DMG' },
    { codon: 'CGG', label: 'Aether Channel', dominance: 2, tier: 3, statSummary: '+25% Elemental Combo DMG' },
    { codon: 'GGA', label: 'Prism Resonance (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: '+42% Elemental Combo DMG' },
  ],
  MET: [
    { codon: 'TAT', label: 'Forager Crop', dominance: 4, tier: 1, statSummary: '+2 Grain / cycle' },
    { codon: 'TAA', label: 'Golden Clutch', dominance: 3, tier: 2, statSummary: '+3 Grain · +1 Yolk / cycle' },
    { codon: 'TGA', label: 'Alchemical Gizzard', dominance: 2, tier: 3, statSummary: '+3 Grain · +2 Feathers · +1 Yolk' },
    { codon: 'TAG', label: 'Philosopher Clutch (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: '+5 Grain · +3 Feathers · +2 Yolks · +1 Spore' },
  ],
  VEL: [
    { codon: 'CTT', label: 'Steady Gait', dominance: 4, tier: 1, statSummary: '+3% Hero Dodge' },
    { codon: 'CTC', label: 'Swift Stride', dominance: 3, tier: 2, statSummary: '+7% Hero Dodge' },
    { codon: 'CTG', label: 'Gale Tendon', dominance: 2, tier: 3, statSummary: '+12% Hero Dodge' },
    { codon: 'GCC', label: 'Blink Feather (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: '+18% Hero Dodge' },
  ],
  MUT: [
    { codon: 'ATT', label: 'Stable Strand', dominance: 4, tier: 1, statSummary: '10% Base Mutation Chance' },
    { codon: 'ATC', label: 'Adaptive Helix', dominance: 3, tier: 2, statSummary: '18% Base Mutation Chance' },
    { codon: 'ATA', label: 'Volatile Splice', dominance: 2, tier: 3, statSummary: '28% Base Mutation Chance' },
    { codon: 'GCG', label: 'Chimeric Catalyst (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: '40% Elite Mutation Bias' },
  ],
  ROY: [
    { codon: 'GTT', label: 'Barnyard Stock', dominance: 4, tier: 1, statSummary: 'Standard Lineage' },
    { codon: 'GTC', label: 'Warden Blood', dominance: 3, tier: 2, statSummary: 'Heritage Lineage (+10% stats)' },
    { codon: 'GTG', label: 'Ancient Crest', dominance: 2, tier: 3, statSummary: 'Exotic Lineage (+20% stats)' },
    { codon: 'CGC', label: 'Sovereign Apex (Recessive)', dominance: 1, tier: 4, isRecessiveElite: true, statSummary: 'Mythic Lineage (+35% stats, Rare Breed key)' },
  ],
};

export interface RareBreedRecipe {
  name: string;
  tier: BreedTier;
  description: string;
  requirements: Partial<Record<LocusKey, Codon>>;
  hint: string;
}

export const RARE_BREED_RECIPES: readonly RareBreedRecipe[] = [
  {
    name: 'Prismatic Wyrm-Fowl',
    tier: 'Mythic',
    description: 'Legendary apex bloodline radiating solar fire, wyrmblade spurs, and sovereign DNA.',
    requirements: { PLM: 'GTA', SPU: 'GGG', ROY: 'CGC' },
    hint: 'Homozygous PLM(GTA) + SPU(GGG) + ROY(CGC)',
  },
  {
    name: 'Aetherial Golden Serama',
    tier: 'Mythic',
    description: 'Alchemical prodigy laying philosopher yolks and supercharging elemental combos.',
    requirements: { ARC: 'GGA', MET: 'TAG', ROY: 'CGC' },
    hint: 'Homozygous ARC(GGA) + MET(TAG) + ROY(CGC)',
  },
  {
    name: 'Pyro-Phoenix Bantam',
    tier: 'Exotic',
    description: 'Cinder-crested battle rooster whose plumage ignites dungeon oil and scorches foes.',
    requirements: { PLM: 'ATG', SPU: 'ACG', ROY: 'GTG' },
    hint: 'PLM(ATG) + SPU(ACG) + ROY(GTG or CGC)',
  },
  {
    name: 'Voltaic Silkie',
    tier: 'Exotic',
    description: 'Crackling storm-plumed fowl that magnifies lightning conduction across flooded halls.',
    requirements: { PLM: 'GCT', ARC: 'CGG' },
    hint: 'PLM(GCT) + ARC(CGG or GGA)',
  },
  {
    name: 'Glacial Brahma',
    tier: 'Exotic',
    description: 'Armored frost titan whose basalt sternum shields the hero in deep crypts.',
    requirements: { PLM: 'CGA', CRN: 'TCC' },
    hint: 'PLM(CGA) + CRN(TCC or CCC)',
  },
  {
    name: 'Blight-Spur Leghorn',
    tier: 'Heritage',
    description: 'Venom-quilled skirmisher favored for swift dungeon expeditions.',
    requirements: { PLM: 'TAC', VEL: 'CTG' },
    hint: 'PLM(TAC) + VEL(CTG or GCC)',
  },
];

function findAlleleSpec(locus: LocusKey, codon: string): AlleleSpec {
  const pool = LOCUS_ALLELES[locus];
  const exact = pool.find((a) => a.codon === codon);
  if (exact) return exact;
  // Deterministic fallback mapping if a novel point mutation creates an uncatalogued triplet
  let hash = 0;
  for (let i = 0; i < codon.length; i++) {
    hash = (hash * 31 + codon.charCodeAt(i)) % pool.length;
  }
  return pool[hash];
}

export function extractCodon(strand: string, locusIndex: number): Codon {
  const slice = strand.slice(locusIndex * 3, locusIndex * 3 + 3).toUpperCase();
  if (slice.length === 3 && /^[ATCG]{3}$/.test(slice)) {
    return slice as Codon;
  }
  return LOCUS_ALLELES[GENE_LOCI[locusIndex].key][0].codon;
}

export function decodeGenome(maternalStrand: string, paternalStrand: string): DecodedLocus[] {
  return GENE_LOCI.map((meta) => {
    const mCodon = extractCodon(maternalStrand, meta.index);
    const pCodon = extractCodon(paternalStrand, meta.index);
    const mSpec = findAlleleSpec(meta.key, mCodon);
    const pSpec = findAlleleSpec(meta.key, pCodon);

    const homozygous = mSpec.codon === pSpec.codon;
    // Higher dominance wins in heterozygous pairing; recessive elite ONLY expresses if homozygous!
    const expressedSpec = homozygous
      ? mSpec
      : mSpec.dominance >= pSpec.dominance
        ? mSpec
        : pSpec;

    return {
      key: meta.key,
      name: meta.name,
      maternal: mSpec.codon,
      paternal: pSpec.codon,
      expressed: expressedSpec.codon,
      zygosity: homozygous ? 'homozygous' : 'heterozygous',
      traitLabel: expressedSpec.label,
      tier: expressedSpec.tier,
      isRecessiveElite: Boolean(expressedSpec.isRecessiveElite && homozygous),
      statSummary: expressedSpec.statSummary,
    };
  });
}

export function classifyBreed(loci: DecodedLocus[]): {
  breedName: string;
  breedTier: BreedTier;
  traitNote: string;
} {
  const byKey = Object.fromEntries(loci.map((l) => [l.key, l])) as Record<LocusKey, DecodedLocus>;

  // Mythic checks (strict recessive homozygosity)
  if (byKey.PLM.expressed === 'GTA' && byKey.SPU.expressed === 'GGG' && byKey.ROY.expressed === 'CGC') {
    return {
      breedName: 'Prismatic Wyrm-Fowl',
      breedTier: 'Mythic',
      traitNote: 'Apex homozygous solar-wyrm genome. Sovereign combat & reaction mastery.',
    };
  }
  if (byKey.ARC.expressed === 'GGA' && byKey.MET.expressed === 'TAG' && byKey.ROY.expressed === 'CGC') {
    return {
      breedName: 'Aetherial Golden Serama',
      breedTier: 'Mythic',
      traitNote: 'Alchemical sovereign producing Philosopher Yolks & +42% spell combos.',
    };
  }
  if (byKey.ROY.expressed === 'CGC' && loci.filter((l) => l.tier === 4).length >= 2) {
    return {
      breedName: 'Sovereign Chimera Fowl',
      breedTier: 'Mythic',
      traitNote: 'Multi-locus recessive sovereign carrying rare mutated alleles.',
    };
  }

  // Exotic checks
  if (byKey.PLM.expressed === 'ATG' && (byKey.SPU.tier >= 3) && (byKey.ROY.tier >= 3)) {
    return {
      breedName: 'Pyro-Phoenix Bantam',
      breedTier: 'Exotic',
      traitNote: 'High-heat ember rooster with lethal obsidian spurs.',
    };
  }
  if (byKey.PLM.expressed === 'GCT' && byKey.ARC.tier >= 3) {
    return {
      breedName: 'Voltaic Silkie',
      breedTier: 'Exotic',
      traitNote: 'Charged plumes amplify chain lightning across flooded rooms.',
    };
  }
  if (byKey.PLM.expressed === 'CGA' && byKey.CRN.tier >= 3) {
    return {
      breedName: 'Glacial Brahma',
      breedTier: 'Exotic',
      traitNote: 'Heavy frost-plated defender that chills attackers.',
    };
  }
  if (byKey.PLM.expressed === 'GTA') {
    return {
      breedName: 'Sunburst Orpington',
      breedTier: 'Exotic',
      traitNote: 'Rare homozygous Solar Crest expression.',
    };
  }

  // Heritage checks
  if (byKey.PLM.expressed === 'TAC' && byKey.VEL.tier >= 3) {
    return {
      breedName: 'Blight-Spur Leghorn',
      breedTier: 'Heritage',
      traitNote: 'Agile venom-feathered duelist.',
    };
  }
  if (byKey.ROY.tier >= 2 || loci.filter((l) => l.tier >= 3).length >= 2) {
    const prefixMap: Record<string, string> = {
      ATG: 'Cinder',
      CGA: 'Rime',
      GCT: 'Spark',
      TAC: 'Briar',
      GTA: 'Gilded',
    };
    const prefix = prefixMap[byKey.PLM.expressed] ?? 'Crypt';
    return {
      breedName: `${prefix} Warden Gamefowl`,
      breedTier: 'Heritage',
      traitNote: 'Selective heritage lineage with elevated combat genetics.',
    };
  }

  const commonNames: Record<string, string> = {
    ATG: 'Red Hearth Hen',
    CGA: 'Slate Frost Pullet',
    GCT: 'Copper Spark Cockerel',
    TAC: 'Mossy Blight Bantam',
    GTA: 'Amber Dawn Chick',
  };
  return {
    breedName: commonNames[byKey.PLM.expressed] ?? 'Cryptland Fowl',
    breedTier: 'Common',
    traitNote: 'Hardy starter stock; inspect heterozygous loci to unlock hidden recessives.',
  };
}

export function deriveChickenStats(loci: DecodedLocus[], breedTier: BreedTier): ChickenStats {
  const byKey = Object.fromEntries(loci.map((l) => [l.key, l])) as Record<LocusKey, DecodedLocus>;

  const elemMap: Record<string, ChickenStats['elementalAffinity']> = {
    ATG: 'fire',
    CGA: 'frost',
    GCT: 'lightning',
    TAC: 'poison',
    GTA: 'solar',
  };
  const elementalAffinity = elemMap[byKey.PLM.expressed] ?? 'fire';

  const spuAtk = [0, 4, 7, 11, 16][byKey.SPU.tier];
  const spuCrit = [0, 0.02, 0.05, 0.09, 0.15][byKey.SPU.tier];
  const crnHp = [0, 28, 40, 54, 74][byKey.CRN.tier];
  const crnDef = [0, 1, 3, 5, 8][byKey.CRN.tier];
  const arcCombo = [0, 0.05, 0.14, 0.25, 0.42][byKey.ARC.tier] + (elementalAffinity === 'solar' ? 0.18 : 0);
  const velDodge = [0, 0.03, 0.07, 0.12, 0.18][byKey.VEL.tier];
  const mutRate = [0, 0.10, 0.18, 0.28, 0.40][byKey.MUT.tier];

  const metTable: Record<number, [number, number, number, number]> = {
    1: [2, 0, 0, 0],
    2: [3, 0, 1, 0],
    3: [3, 2, 1, 0],
    4: [5, 3, 2, 1],
  };
  const [grain, feathers, yolk, spores] = metTable[byKey.MET.tier];

  const royMult = [1, 1.0, 1.1, 1.2, 1.35][byKey.ROY.tier];
  const tierBonus = breedTier === 'Mythic' ? 1.18 : breedTier === 'Exotic' ? 1.08 : 1.0;
  const totalMult = royMult * tierBonus;

  return {
    hp: Math.round(crnHp * totalMult),
    atk: Math.round(spuAtk * totalMult),
    def: Math.round(crnDef * totalMult),
    critBonus: Number((spuCrit * (breedTier === 'Mythic' ? 1.2 : 1)).toFixed(3)),
    elementalAffinity,
    reactionBonus: Number((arcCombo * (breedTier === 'Mythic' ? 1.15 : 1)).toFixed(3)),
    dodgeBonus: velDodge,
    grainPerCycle: grain,
    feathersPerCycle: feathers,
    yolkPerCycle: yolk,
    sporesPerCycle: spores,
    mutationFactor: mutRate,
  };
}

export function deriveChickenVisuals(loci: DecodedLocus[], breedTier: BreedTier): ChickenVisuals {
  const byKey = Object.fromEntries(loci.map((l) => [l.key, l])) as Record<LocusKey, DecodedLocus>;

  const palettes: Record<string, { primary: string; secondary: string; comb: string; aura: string | null }> = {
    ATG: { primary: '#d9532f', secondary: '#f5a623', comb: '#ff3b30', aura: '#f97316' },
    CGA: { primary: '#5da9e9', secondary: '#d9f0ff', comb: '#38bdf8', aura: '#38bdf8' },
    GCT: { primary: '#eab308', secondary: '#fef08a', comb: '#facc15', aura: '#fde047' },
    TAC: { primary: '#4d9a5b', secondary: '#a7f3d0', comb: '#22c55e', aura: '#4ade80' },
    GTA: { primary: '#f59e0b', secondary: '#fffbeb', comb: '#fbbf24', aura: '#fcd34d' },
  };
  const base = palettes[byKey.PLM.expressed] ?? palettes.ATG;

  let crestStyle: ChickenVisuals['crestStyle'] = 'single';
  if (breedTier === 'Mythic') crestStyle = 'halo';
  else if (byKey.CRN.tier === 4 || byKey.ROY.tier >= 3) crestStyle = 'crown';
  else if (byKey.PLM.expressed === 'ATG' && byKey.SPU.tier >= 3) crestStyle = 'flame';
  else if (byKey.PLM.expressed === 'CGA' && byKey.CRN.tier >= 3) crestStyle = 'crystal';

  let tailPlume: ChickenVisuals['tailPlume'] = 'standard';
  if (breedTier === 'Mythic' || (byKey.PLM.expressed === 'ATG' && byKey.ROY.tier >= 3)) {
    tailPlume = 'phoenix';
  } else if (byKey.PLM.expressed === 'GCT' && byKey.ARC.tier >= 3) {
    tailPlume = 'voltaic';
  } else if (byKey.VEL.tier >= 2) {
    tailPlume = 'swept';
  }

  return {
    primaryColor: base.primary,
    secondaryColor: base.secondary,
    combColor: base.comb,
    auraColor: breedTier === 'Common' ? null : base.aura,
    crestStyle,
    tailPlume,
  };
}

const CHICK_PREFIXES = [
  'Cinder', 'Rime', 'Volt', 'Aether', 'Bramble', 'Ashen', 'Gilded', 'Sable', 'Pyro', 'Kestrel',
  'Onyx', 'Thorn', 'Solis', 'Cobalt', 'Vesper', 'Flint',
];
const CHICK_SUFFIXES = [
  'crest', 'spur', 'plume', 'talon', 'beak', 'wing', 'comb', 'stride', 'claw', 'feather',
];

export function generateChickenName(rng: SeededRng): string {
  return `${rng.pick(CHICK_PREFIXES)}${rng.pick(CHICK_SUFFIXES)}`;
}

export function buildChicken(params: {
  id: string;
  name: string;
  generation: number;
  parents?: [string, string];
  maternalStrand: string;
  paternalStrand: string;
}): Chicken {
  const loci = decodeGenome(params.maternalStrand, params.paternalStrand);
  const { breedName, breedTier, traitNote } = classifyBreed(loci);
  const stats = deriveChickenStats(loci, breedTier);
  const visuals = deriveChickenVisuals(loci, breedTier);

  return {
    id: params.id,
    name: params.name,
    generation: params.generation,
    parents: params.parents,
    maternalStrand: params.maternalStrand,
    paternalStrand: params.paternalStrand,
    breedName,
    breedTier,
    loci,
    stats,
    visuals,
    traitNote,
  };
}

export function composeStrand(codons: Record<LocusKey, Codon>): string {
  return GENE_LOCI.map((l) => codons[l.key]).join('');
}

export function createStarterFlock(): Chicken[] {
  // Starter 1: Balanced Ember Rooster carrying hidden recessive SPU(GGG) & ROY(CGC) on paternal strand!
  const emberMat = composeStrand({
    PLM: 'ATG',
    SPU: 'AAC',
    CRN: 'TTC',
    ARC: 'CAG',
    MET: 'TAA',
    VEL: 'CTC',
    MUT: 'ATC',
    ROY: 'GTC',
  });
  const emberPat = composeStrand({
    PLM: 'GTA', // Hidden recessive Solar!
    SPU: 'ACG',
    CRN: 'TTC',
    ARC: 'CGG',
    MET: 'TGA',
    VEL: 'CTC',
    MUT: 'ATA',
    ROY: 'GTG',
  });

  // Starter 2: Frost-Volt Hen carrying hidden recessive Solar PLM(GTA), Wyrmblade SPU(GGG), and Sovereign ROY(CGC)!
  const frostMat = composeStrand({
    PLM: 'CGA',
    SPU: 'AAC',
    CRN: 'TCC',
    ARC: 'CGG',
    MET: 'TGA',
    VEL: 'CTG',
    MUT: 'ATC',
    ROY: 'GTG',
  });
  const frostPat = composeStrand({
    PLM: 'GTA', // Hidden recessive Solar!
    SPU: 'GGG', // Hidden recessive Wyrmblade!
    CRN: 'CCC',
    ARC: 'GGA',
    MET: 'TAG',
    VEL: 'CTC',
    MUT: 'GCG',
    ROY: 'CGC', // Hidden recessive Sovereign!
  });

  // Starter 3: Voltaic Spark Hen for lightning synergies & high resource metabolism
  const voltMat = composeStrand({
    PLM: 'GCT',
    SPU: 'ACG',
    CRN: 'TTC',
    ARC: 'CGG',
    MET: 'TAA',
    VEL: 'CTC',
    MUT: 'ATA',
    ROY: 'GTC',
  });
  const voltPat = composeStrand({
    PLM: 'GCT',
    SPU: 'GGG',
    CRN: 'TCC',
    ARC: 'GGA',
    MET: 'TAG',
    VEL: 'GCC',
    MUT: 'ATC',
    ROY: 'CGC',
  });

  return [
    buildChicken({
      id: 'chick-ignis',
      name: 'Igniscrest',
      generation: 1,
      maternalStrand: emberMat,
      paternalStrand: emberPat,
    }),
    buildChicken({
      id: 'chick-rime',
      name: 'Rimeplume',
      generation: 1,
      maternalStrand: frostMat,
      paternalStrand: frostPat,
    }),
    buildChicken({
      id: 'chick-volta',
      name: 'Voltspur',
      generation: 1,
      maternalStrand: voltMat,
      paternalStrand: voltPat,
    }),
  ];
}

export interface BreedingOptions {
  useMutagen?: boolean;
  lockedLocus?: LocusKey | null; // Locks highest-tier allele from parents at this locus
  fertilityBonus?: number; // From equipment
  seed?: number;
}

export interface OffspringForecast {
  rareBreedChance: number; // 0..1
  mythicChance: number; // 0..1
  expectedAtkRange: [number, number];
  expectedHpRange: [number, number];
  possibleRareBreeds: string[];
  locusPreviews: Array<{
    key: LocusKey;
    name: string;
    eliteHomozygousOdds: number; // 0..1
    candidateAlleles: Codon[];
  }>;
}

export function breedChickens(
  sire: Chicken,
  dam: Chicken,
  id: string,
  options: BreedingOptions = {}
): { chick: Chicken; mutatedLoci: LocusKey[] } {
  const rng = createRng(options.seed ?? Date.now() ^ Math.floor(Math.random() * 1e9));
  const useMutagen = Boolean(options.useMutagen);
  const lockedLocus = options.lockedLocus ?? null;

  const baseMutRate =
    (sire.stats.mutationFactor + dam.stats.mutationFactor) / 2 +
    (useMutagen ? 0.25 : 0) +
    (options.fertilityBonus ?? 0);

  const maternalCodons: string[] = [];
  const paternalCodons: string[] = [];
  const mutatedLoci: LocusKey[] = [];

  for (const meta of GENE_LOCI) {
    const sireLocus = sire.loci[meta.index];
    const damLocus = dam.loci[meta.index];

    let fromDam: Codon = rng.chance(0.5) ? damLocus.maternal : damLocus.paternal;
    let fromSire: Codon = rng.chance(0.5) ? sireLocus.maternal : sireLocus.paternal;

    // Gene Splice Lock: guarantee the highest-tier allele available from each parent at the locked locus
    if (lockedLocus === meta.key) {
      const damSpecs = [findAlleleSpec(meta.key, damLocus.maternal), findAlleleSpec(meta.key, damLocus.paternal)];
      const sireSpecs = [findAlleleSpec(meta.key, sireLocus.maternal), findAlleleSpec(meta.key, sireLocus.paternal)];
      fromDam = damSpecs.sort((a, b) => b.tier - a.tier)[0].codon;
      fromSire = sireSpecs.sort((a, b) => b.tier - a.tier)[0].codon;
    }

    // Beneficial point mutation step (evolves an allele up a tier toward rare recessive!)
    const pool = LOCUS_ALLELES[meta.key];
    if (rng.chance(Math.min(0.65, baseMutRate))) {
      const targetStrand = rng.chance(0.5) ? 'dam' : 'sire';
      const currentCodon = targetStrand === 'dam' ? fromDam : fromSire;
      const currentIdx = pool.findIndex((a) => a.codon === currentCodon);
      const nextIdx = Math.min(pool.length - 1, Math.max(0, currentIdx) + 1);
      if (targetStrand === 'dam') fromDam = pool[nextIdx].codon;
      else fromSire = pool[nextIdx].codon;
      mutatedLoci.push(meta.key);
    }

    maternalCodons.push(fromDam);
    paternalCodons.push(fromSire);
  }

  const chick = buildChicken({
    id,
    name: generateChickenName(rng),
    generation: Math.max(sire.generation, dam.generation) + 1,
    parents: [sire.name, dam.name],
    maternalStrand: maternalCodons.join(''),
    paternalStrand: paternalCodons.join(''),
  });

  return { chick, mutatedLoci };
}

export function forecastBreeding(
  sire: Chicken,
  dam: Chicken,
  options: Omit<BreedingOptions, 'seed'> = {}
): OffspringForecast {
  // Exact Punnett preview per locus + deterministic Monte Carlo (60 trials) for breed & stat ranges
  const locusPreviews = GENE_LOCI.map((meta) => {
    const s = sire.loci[meta.index];
    const d = dam.loci[meta.index];
    const pairs: Array<[Codon, Codon]> = [
      [d.maternal, s.maternal],
      [d.maternal, s.paternal],
      [d.paternal, s.maternal],
      [d.paternal, s.paternal],
    ];
    let eliteCount = 0;
    for (const [a, b] of pairs) {
      const sa = findAlleleSpec(meta.key, a);
      const sb = findAlleleSpec(meta.key, b);
      if (sa.codon === sb.codon && sa.tier === 4) {
        eliteCount++;
      }
    }
    const candidates = Array.from(new Set<Codon>([d.maternal, d.paternal, s.maternal, s.paternal]));
    return {
      key: meta.key,
      name: meta.name,
      eliteHomozygousOdds: options.lockedLocus === meta.key && eliteCount > 0 ? 1 : eliteCount / 4,
      candidateAlleles: candidates,
    };
  });

  const trials = 60;
  let rareCount = 0;
  let mythicCount = 0;
  let minAtk = Infinity;
  let maxAtk = -Infinity;
  let minHp = Infinity;
  let maxHp = -Infinity;
  const rareSet = new Set<string>();

  for (let i = 0; i < trials; i++) {
    const { chick } = breedChickens(sire, dam, `sim-${i}`, {
      ...options,
      seed: 91021 + i * 7919,
    });
    if (chick.breedTier === 'Exotic' || chick.breedTier === 'Mythic') {
      rareCount++;
      rareSet.add(chick.breedName);
    }
    if (chick.breedTier === 'Mythic') {
      mythicCount++;
    }
    if (chick.stats.atk < minAtk) minAtk = chick.stats.atk;
    if (chick.stats.atk > maxAtk) maxAtk = chick.stats.atk;
    if (chick.stats.hp < minHp) minHp = chick.stats.hp;
    if (chick.stats.hp > maxHp) maxHp = chick.stats.hp;
  }

  return {
    rareBreedChance: Number((rareCount / trials).toFixed(2)),
    mythicChance: Number((mythicCount / trials).toFixed(2)),
    expectedAtkRange: [minAtk, maxAtk],
    expectedHpRange: [minHp, maxHp],
    possibleRareBreeds: Array.from(rareSet),
    locusPreviews,
  };
}
