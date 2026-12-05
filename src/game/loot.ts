import { ConsumableKind, EquipSlot, ItemStats, LootItem, LootRarity } from './types';
import { SeededRng } from './rng';

export const RARITY_COLORS: Record<LootRarity, string> = {
  common: '#b8b2a6',
  uncommon: '#4ade80',
  rare: '#38bdf8',
  epic: '#c084fc',
  mythic: '#f59e0b',
};

export const RARITY_LABELS: Record<LootRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  mythic: 'Mythic',
};

export const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: 'Weapon',
  armor: 'Armor',
  relic: 'Relic',
  spur_harness: 'Spur Harness',
};

const WEAPON_BASES = ['Basalt Cleaver', 'Runed Halberd', 'Cinder Glaive', 'Crypt Falchion', 'Voltaic Spear'];
const ARMOR_BASES = ['Ironbark Cuirass', 'Warden Mail', 'Obsidian Mantle', 'Frostweave Coat', 'Gilded Brigandine'];
const RELIC_BASES = ['Alchemist Astrolabe', 'Ember Idol', 'Stormglass Prism', 'Sovereign Medallion', 'Bloodline Signet'];
const SPUR_BASES = ['Bronze Talon Guards', 'Obsidian Battle Spurs', 'Aether Quill Harness', 'Phoenix Crest Barding', 'Storm-Wire Spurs'];

interface Affix {
  prefix: string;
  apply: (stats: ItemStats, scale: number) => void;
}

const AFFIXES: readonly Affix[] = [
  { prefix: 'Scorching', apply: (s, sc) => { s.fireBonus = (s.fireBonus ?? 0) + Math.round(4 * sc); s.spellPower = (s.spellPower ?? 0) + Math.round(2 * sc); } },
  { prefix: 'Glacial', apply: (s, sc) => { s.frostBonus = (s.frostBonus ?? 0) + Math.round(4 * sc); s.def = (s.def ?? 0) + Math.round(1.5 * sc); } },
  { prefix: 'Crackling', apply: (s, sc) => { s.lightningBonus = (s.lightningBonus ?? 0) + Math.round(4 * sc); s.critChance = Number(((s.critChance ?? 0) + 0.04 * sc).toFixed(2)); } },
  { prefix: 'Vampiric', apply: (s, sc) => { s.lifesteal = Number(((s.lifesteal ?? 0) + 0.04 * sc).toFixed(2)); s.atk = (s.atk ?? 0) + Math.round(2 * sc); } },
  { prefix: 'Stalwart', apply: (s, sc) => { s.maxHp = (s.maxHp ?? 0) + Math.round(14 * sc); s.def = (s.def ?? 0) + Math.round(2 * sc); } },
  { prefix: 'Runic', apply: (s, sc) => { s.maxMp = (s.maxMp ?? 0) + Math.round(8 * sc); s.spellPower = (s.spellPower ?? 0) + Math.round(3 * sc); } },
  { prefix: 'Broodlord', apply: (s, sc) => { s.companionAtk = (s.companionAtk ?? 0) + Math.round(3 * sc); s.companionHp = (s.companionHp ?? 0) + Math.round(12 * sc); s.fertilityBonus = Number(((s.fertilityBonus ?? 0) + 0.05 * sc).toFixed(2)); } },
];

export function rollRarity(rng: SeededRng, floor: number, guaranteedRare = false): LootRarity {
  const roll = rng.next() + (floor - 1) * 0.06;
  if (guaranteedRare) {
    if (roll > 1.05) return 'mythic';
    if (roll > 0.78) return 'epic';
    return 'rare';
  }
  if (roll > 1.12) return 'mythic';
  if (roll > 0.92) return 'epic';
  if (roll > 0.68) return 'rare';
  if (roll > 0.38) return 'uncommon';
  return 'common';
}

export function generateEquipment(
  rng: SeededRng,
  floor: number,
  id: string,
  opts?: { slot?: EquipSlot; guaranteedRare?: boolean; forcedWeaponBase?: string; forcedPrefix?: string }
): LootItem {
  const slots: EquipSlot[] = ['weapon', 'armor', 'relic', 'spur_harness'];
  const slot = opts?.slot ?? rng.pick(slots);
  const rarity = rollRarity(rng, floor, opts?.guaranteedRare);

  const rarityMult: Record<LootRarity, number> = {
    common: 1,
    uncommon: 1.35,
    rare: 1.75,
    epic: 2.25,
    mythic: 2.9,
  };
  const scale = (1 + (floor - 1) * 0.35) * rarityMult[rarity];
  const stats: ItemStats = {};

  let baseName = '';
  if (slot === 'weapon') {
    baseName = opts?.forcedWeaponBase ?? rng.pick(WEAPON_BASES);
    stats.atk = Math.max(3, Math.round(4 * scale));
    stats.critChance = Number((0.03 * rarityMult[rarity]).toFixed(2));
  } else if (slot === 'armor') {
    baseName = rng.pick(ARMOR_BASES);
    stats.def = Math.max(2, Math.round(2.5 * scale));
    stats.maxHp = Math.max(10, Math.round(12 * scale));
  } else if (slot === 'relic') {
    baseName = rng.pick(RELIC_BASES);
    stats.spellPower = Math.max(2, Math.round(3 * scale));
    stats.maxMp = Math.max(6, Math.round(7 * scale));
  } else {
    baseName = rng.pick(SPUR_BASES);
    stats.companionAtk = Math.max(3, Math.round(3.5 * scale));
    stats.companionHp = Math.max(10, Math.round(14 * scale));
    stats.fertilityBonus = Number((0.04 * rarityMult[rarity]).toFixed(2));
  }

  const affixCount =
    rarity === 'mythic' ? 2 : rarity === 'epic' ? 2 : rarity === 'rare' ? 1 : rarity === 'uncommon' ? 1 : 0;

  let prefix = '';
  const used = new Set<string>();
  if (opts?.forcedPrefix) {
    const forced = AFFIXES.find((a) => a.prefix === opts.forcedPrefix);
    if (forced) {
      used.add(forced.prefix);
      forced.apply(stats, scale * 0.65);
      prefix = forced.prefix;
    }
  }
  for (let i = used.size; i < affixCount; i++) {
    const affix = rng.pick(AFFIXES);
    if (used.has(affix.prefix)) continue;
    used.add(affix.prefix);
    affix.apply(stats, scale * 0.65);
    if (!prefix) prefix = affix.prefix;
  }

  const name = prefix ? `${prefix} ${baseName}` : baseName;
  const value = Math.round(6 * scale);

  return {
    id,
    name,
    rarity,
    kind: 'equipment',
    slot,
    stats,
    description: formatItemStats(stats),
    value,
    floorFound: floor,
  };
}

export function generateConsumable(rng: SeededRng, floor: number, id: string, forcedKind?: ConsumableKind): LootItem {
  const kind: ConsumableKind =
    forcedKind ??
    rng.pick(['health_potion', 'health_potion', 'mana_tonic', 'oil_bomb', 'mutagen_feed'] as const);

  if (kind === 'health_potion') {
    const heal = 35 + floor * 8;
    return {
      id,
      name: 'Crimson Draught',
      rarity: 'common',
      kind: 'consumable',
      consumableKind: kind,
      stats: { maxHp: heal },
      description: `Restores ${heal} HP to Hero & 50% HP to Companion.`,
      value: 4,
      floorFound: floor,
    };
  }
  if (kind === 'mana_tonic') {
    const mp = 24 + floor * 5;
    return {
      id,
      name: 'Aether Tonic',
      rarity: 'uncommon',
      kind: 'consumable',
      consumableKind: kind,
      stats: { maxMp: mp },
      description: `Restores ${mp} Mana and resets spell cooldowns by 1 turn.`,
      value: 5,
      floorFound: floor,
    };
  }
  if (kind === 'oil_bomb') {
    return {
      id,
      name: 'Pitch Flask',
      rarity: 'uncommon',
      kind: 'consumable',
      consumableKind: kind,
      stats: {},
      description: 'Coats nearby enemies & tiles in flammable Oil (ready to ignite).',
      value: 5,
      floorFound: floor,
    };
  }
  return {
    id,
    name: 'Mutagenic Spore Vial',
    rarity: 'rare',
    kind: 'consumable',
    consumableKind: 'mutagen_feed',
    stats: {},
    description: 'Adds +2 Mutagenic Spores to your Sanctum Coop for rare DNA splicing.',
    value: 10,
    floorFound: floor,
  };
}

export function formatItemStats(stats: ItemStats): string {
  const parts: string[] = [];
  if (stats.atk) parts.push(`+${stats.atk} ATK`);
  if (stats.def) parts.push(`+${stats.def} DEF`);
  if (stats.maxHp) parts.push(`+${stats.maxHp} HP`);
  if (stats.maxMp) parts.push(`+${stats.maxMp} MP`);
  if (stats.spellPower) parts.push(`+${stats.spellPower} Spell`);
  if (stats.critChance) parts.push(`+${Math.round(stats.critChance * 100)}% Crit`);
  if (stats.fireBonus) parts.push(`+${stats.fireBonus} Fire`);
  if (stats.frostBonus) parts.push(`+${stats.frostBonus} Frost`);
  if (stats.lightningBonus) parts.push(`+${stats.lightningBonus} Volt`);
  if (stats.lifesteal) parts.push(`+${Math.round(stats.lifesteal * 100)}% Leech`);
  if (stats.companionAtk) parts.push(`+${stats.companionAtk} Flock ATK`);
  if (stats.companionHp) parts.push(`+${stats.companionHp} Flock HP`);
  if (stats.fertilityBonus) parts.push(`+${Math.round(stats.fertilityBonus * 100)}% DNA Mut`);
  return parts.join(' · ') || 'No stat modifiers';
}

export function sumEquipmentStats(equipment: Record<EquipSlot, LootItem | null>): Required<ItemStats> {
  const total: Required<ItemStats> = {
    atk: 0,
    def: 0,
    maxHp: 0,
    maxMp: 0,
    spellPower: 0,
    critChance: 0,
    fireBonus: 0,
    frostBonus: 0,
    lightningBonus: 0,
    lifesteal: 0,
    companionAtk: 0,
    companionHp: 0,
    fertilityBonus: 0,
  };

  for (const item of Object.values(equipment)) {
    if (!item) continue;
    const s = item.stats;
    total.atk += s.atk ?? 0;
    total.def += s.def ?? 0;
    total.maxHp += s.maxHp ?? 0;
    total.maxMp += s.maxMp ?? 0;
    total.spellPower += s.spellPower ?? 0;
    total.critChance += s.critChance ?? 0;
    total.fireBonus += s.fireBonus ?? 0;
    total.frostBonus += s.frostBonus ?? 0;
    total.lightningBonus += s.lightningBonus ?? 0;
    total.lifesteal += s.lifesteal ?? 0;
    total.companionAtk += s.companionAtk ?? 0;
    total.companionHp += s.companionHp ?? 0;
    total.fertilityBonus += s.fertilityBonus ?? 0;
  }
  return total;
}

export function createStarterEquipment(): Record<EquipSlot, LootItem | null> {
  return {
    weapon: {
      id: 'starter-blade',
      name: 'Traveler Ironblade',
      rarity: 'common',
      kind: 'equipment',
      slot: 'weapon',
      stats: { atk: 4, critChance: 0.04 },
      description: '+4 ATK · +4% Crit',
      value: 4,
      floorFound: 1,
    },
    armor: {
      id: 'starter-jerkin',
      name: 'Tanned Crypt Jerkin',
      rarity: 'common',
      kind: 'equipment',
      slot: 'armor',
      stats: { def: 2, maxHp: 12 },
      description: '+2 DEF · +12 HP',
      value: 4,
      floorFound: 1,
    },
    relic: null,
    spur_harness: {
      id: 'starter-spurs',
      name: 'Leather Spur Straps',
      rarity: 'common',
      kind: 'equipment',
      slot: 'spur_harness',
      stats: { companionAtk: 2, companionHp: 8 },
      description: '+2 Flock ATK · +8 Flock HP',
      value: 4,
      floorFound: 1,
    },
  };
}
