import { SkillBranch, SkillNode, SpellDefinition, SpellId } from './types';

export const SPELL_DEFINITIONS: Record<SpellId, SpellDefinition> = {
  firebolt: {
    id: 'firebolt',
    name: 'Firebolt',
    key: '1',
    element: 'fire',
    manaCost: 6,
    cooldown: 0,
    range: 6,
    radius: 0,
    baseDamage: 14,
    role: 'Ignites targets & surfaces',
    comboHint: 'Oil -> Blast · Water/Ice -> Steam · Gas -> Explosion',
  },
  frost_nova: {
    id: 'frost_nova',
    name: 'Frost Nova',
    key: '2',
    element: 'frost',
    manaCost: 10,
    cooldown: 3,
    range: 4,
    radius: 1,
    baseDamage: 11,
    role: '3x3 chill & flash-freeze',
    comboHint: 'Water -> Flash Freeze · Fire -> Thermal Shock',
  },
  chain_lightning: {
    id: 'chain_lightning',
    name: 'Chain Lightning',
    key: '3',
    element: 'lightning',
    manaCost: 12,
    cooldown: 3,
    range: 6,
    radius: 0,
    baseDamage: 16,
    role: 'Arcs across water & steam',
    comboHint: 'Water -> Flood Electro-Chain · Steam -> Storm Surge',
  },
  oil_flask: {
    id: 'oil_flask',
    name: 'Alchemist Oil',
    key: '4',
    element: 'oil',
    manaCost: 5,
    cooldown: 2,
    range: 5,
    radius: 1,
    baseDamage: 0,
    role: 'Coats 3x3 tiles in slick oil',
    comboHint: 'Prime enemies & tiles before Firebolt detonation',
  },
  solar_flare: {
    id: 'solar_flare',
    name: 'Solar Cataclysm',
    key: '5',
    element: 'fire',
    manaCost: 18,
    cooldown: 5,
    range: 5,
    radius: 2,
    baseDamage: 28,
    role: 'Massive 5x5 arcane firestorm',
    comboHint: 'Unlocked via Volcanic Nova skill',
    requiredSkill: 'pyro_nova',
  },
};

export const SKILL_BRANCH_META: Record<
  SkillBranch,
  { title: string; subtitle: string; accent: string }
> = {
  pyro_alchemy: {
    title: 'Pyro-Alchemy',
    subtitle: 'Combustion, oil traps, and explosive hazard chains',
    accent: '#ef5b25',
  },
  cryo_voltaic: {
    title: 'Cryo-Voltaic Arcana',
    subtitle: 'Freeze control, water conduction, and storm surges',
    accent: '#38bdf8',
  },
  vanguard_flock: {
    title: 'Vanguard & Husbandry',
    subtitle: 'Melee resilience, battle-chicken synergy, and genetic mastery',
    accent: '#e59a38',
  },
};

export const SKILL_TREE: readonly SkillNode[] = [
  // --- Branch 1: Pyro-Alchemy ---
  {
    id: 'pyro_spark',
    name: 'Kindling Focus',
    branch: 'pyro_alchemy',
    tier: 1,
    col: 0,
    cost: 1,
    requires: [],
    summary: 'Sharpen flame conduits.',
    effectText: '+20% Fire damage · +6 Max Mana',
  },
  {
    id: 'pyro_oil',
    name: 'Tar Alchemist',
    branch: 'pyro_alchemy',
    tier: 2,
    col: 0,
    cost: 1,
    requires: ['pyro_spark'],
    summary: 'Refined oil slicks burn hotter and wider.',
    effectText: '+35% Oil Detonation damage · Alchemist Oil cooldown -1',
  },
  {
    id: 'pyro_steam',
    name: 'Scalding Vapor',
    branch: 'pyro_alchemy',
    tier: 2,
    col: 1,
    cost: 1,
    requires: ['pyro_spark'],
    summary: 'Steam clouds sear enemy lungs and blind ranged foes.',
    effectText: 'Steam deals +8 burn damage & restores 3 Mana per reaction',
  },
  {
    id: 'pyro_ward',
    name: 'Cinder Stride',
    branch: 'pyro_alchemy',
    tier: 3,
    col: 0,
    cost: 1,
    requires: ['pyro_oil'],
    summary: 'Walk unhindered across your own flames.',
    effectText: 'Hero & Companion take 75% less Fire hazard damage',
  },
  {
    id: 'pyro_nova',
    name: 'Volcanic Nova',
    branch: 'pyro_alchemy',
    tier: 4,
    col: 0,
    cost: 2,
    requires: ['pyro_ward', 'pyro_steam'],
    summary: 'Unleash an apocalyptic solar firestorm.',
    effectText: 'Unlocks [5] Solar Cataclysm spell · +25% all Fire reactions',
    unlocksSpell: 'solar_flare',
  },

  // --- Branch 2: Cryo-Voltaic Arcana ---
  {
    id: 'cryo_chill',
    name: 'Hoarfrost Edge',
    branch: 'cryo_voltaic',
    tier: 1,
    col: 0,
    cost: 1,
    requires: [],
    summary: 'Deepen frost spells and mana reserves.',
    effectText: '+20% Frost & Lightning damage · +8 Max Mana',
  },
  {
    id: 'cryo_shatter',
    name: 'Brittle Shatter',
    branch: 'cryo_voltaic',
    tier: 2,
    col: 0,
    cost: 1,
    requires: ['cryo_chill'],
    summary: 'Frozen targets fracture under follow-up strikes.',
    effectText: '+45% damage against Frozen enemies',
  },
  {
    id: 'volt_conduct',
    name: 'Superconductor',
    branch: 'cryo_voltaic',
    tier: 2,
    col: 1,
    cost: 1,
    requires: ['cryo_chill'],
    summary: 'Amplify electrical chains across puddles and steam.',
    effectText: '+35% Electro-Conduction & Storm Surge damage',
  },
  {
    id: 'volt_siphon',
    name: 'Static Siphon',
    branch: 'cryo_voltaic',
    tier: 3,
    col: 1,
    cost: 1,
    requires: ['volt_conduct'],
    summary: 'Harvest stray voltage from every spell cast.',
    effectText: '+2 Mana regenerated every turn · +4 Spell Power',
  },
  {
    id: 'tempest_crown',
    name: 'Tempest Sovereign',
    branch: 'cryo_voltaic',
    tier: 4,
    col: 0,
    cost: 2,
    requires: ['cryo_shatter', 'volt_siphon'],
    summary: 'Mastery over frostbite and storm lightning.',
    effectText: 'Elemental combos grant +10 Shield · +15% Crit Chance',
  },

  // --- Branch 3: Vanguard & Husbandry ---
  {
    id: 'van_iron',
    name: 'Iron Resolve',
    branch: 'vanguard_flock',
    tier: 1,
    col: 0,
    cost: 1,
    requires: [],
    summary: 'Harden body and armor for deep crypt dives.',
    effectText: '+25 Max HP · +3 DEF',
  },
  {
    id: 'van_bond',
    name: 'Bloodline Bond',
    branch: 'vanguard_flock',
    tier: 2,
    col: 0,
    cost: 1,
    requires: ['van_iron'],
    summary: 'Channel your battle chicken’s DNA into shared combat might.',
    effectText: 'Companion gains +30% HP & +5 ATK · Hero gains +4 ATK',
  },
  {
    id: 'van_forage',
    name: 'Alchemical Husbandry',
    branch: 'vanguard_flock',
    tier: 2,
    col: 1,
    cost: 1,
    requires: ['van_iron'],
    summary: 'Accelerate coop production and genetic mutation stability.',
    effectText: '+50% Coop resource yield · +12% rare breeding mutation chance',
  },
  {
    id: 'van_predator',
    name: 'Predator Instinct',
    branch: 'vanguard_flock',
    tier: 3,
    col: 0,
    cost: 1,
    requires: ['van_bond'],
    summary: 'Lethal flanking strikes alongside your companion.',
    effectText: '+12% Crit Chance · +8% Lifesteal on melee attacks',
  },
  {
    id: 'van_sovereign',
    name: 'Sovereign Flock',
    branch: 'vanguard_flock',
    tier: 4,
    col: 0,
    cost: 2,
    requires: ['van_predator', 'van_forage'],
    summary: 'Unbreakable kinship between explorer and apex lineage.',
    effectText: '+35 Max HP · Companion revives on floor descent · +25% Combo DMG',
  },
];

export interface AggregatedSkillModifiers {
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  spellPower: number;
  critChance: number;
  lifesteal: number;
  fireMult: number;
  frostMult: number;
  lightningMult: number;
  oilBlastMult: number;
  conductMult: number;
  shatterMult: number;
  comboMult: number;
  fireHazardResist: number;
  manaRegenBonus: number;
  steamManaRestore: number;
  comboShield: number;
  companionHpMult: number;
  companionAtkBonus: number;
  coopYieldMult: number;
  fertilityBonus: number;
  oilCooldownReduction: number;
}

export function canUnlockSkill(
  skillId: string,
  unlocked: readonly string[],
  skillPoints: number
): boolean {
  const node = SKILL_TREE.find((n) => n.id === skillId);
  if (!node) return false;
  if (unlocked.includes(skillId)) return false;
  if (skillPoints < node.cost) return false;
  return node.requires.every((req) => unlocked.includes(req));
}

export function computeSkillModifiers(unlocked: readonly string[]): AggregatedSkillModifiers {
  const has = (id: string) => unlocked.includes(id);

  return {
    maxHp: (has('van_iron') ? 25 : 0) + (has('van_sovereign') ? 35 : 0),
    maxMp: (has('pyro_spark') ? 6 : 0) + (has('cryo_chill') ? 8 : 0),
    atk: has('van_bond') ? 4 : 0,
    def: has('van_iron') ? 3 : 0,
    spellPower: has('volt_siphon') ? 4 : 0,
    critChance: (has('tempest_crown') ? 0.15 : 0) + (has('van_predator') ? 0.12 : 0),
    lifesteal: has('van_predator') ? 0.08 : 0,
    fireMult: 1 + (has('pyro_spark') ? 0.2 : 0) + (has('pyro_nova') ? 0.25 : 0),
    frostMult: 1 + (has('cryo_chill') ? 0.2 : 0),
    lightningMult: 1 + (has('cryo_chill') ? 0.2 : 0),
    oilBlastMult: 1 + (has('pyro_oil') ? 0.35 : 0),
    conductMult: 1 + (has('volt_conduct') ? 0.35 : 0),
    shatterMult: 1 + (has('cryo_shatter') ? 0.45 : 0),
    comboMult: 1 + (has('van_sovereign') ? 0.25 : 0),
    fireHazardResist: has('pyro_ward') ? 0.75 : 0,
    manaRegenBonus: has('volt_siphon') ? 2 : 0,
    steamManaRestore: has('pyro_steam') ? 3 : 0,
    comboShield: has('tempest_crown') ? 10 : 0,
    companionHpMult: has('van_bond') ? 1.3 : 1.0,
    companionAtkBonus: has('van_bond') ? 5 : 0,
    coopYieldMult: has('van_forage') ? 1.5 : 1.0,
    fertilityBonus: has('van_forage') ? 0.12 : 0,
    oilCooldownReduction: has('pyro_oil') ? 1 : 0,
  };
}
