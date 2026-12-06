export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type TileTerrain = 'wall' | 'floor' | 'stairs' | 'shrine';

export type ElementType = 'fire' | 'frost' | 'lightning' | 'poison' | 'oil' | 'physical';

export type SurfaceType =
  | 'none'
  | 'grass'
  | 'water'
  | 'oil'
  | 'fire'
  | 'ice'
  | 'toxic_gas'
  | 'steam'
  | 'electrified_water'
  | 'bramble';

export interface Tile {
  x: number;
  y: number;
  terrain: TileTerrain;
  surface: SurfaceType;
  surfaceTimer: number; // turns remaining for temporary surfaces (0 = permanent)
  explored: boolean;
  visible: boolean;
  roomId: number;
}

export interface Point {
  x: number;
  y: number;
}

export type LootRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

export type EquipSlot = 'weapon' | 'armor' | 'relic' | 'spur_harness';

export type ConsumableKind = 'health_potion' | 'mana_tonic' | 'oil_bomb' | 'mutagen_feed';

export interface ItemStats {
  atk?: number;
  def?: number;
  maxHp?: number;
  maxMp?: number;
  spellPower?: number;
  critChance?: number; // 0..1
  fireBonus?: number;
  frostBonus?: number;
  lightningBonus?: number;
  lifesteal?: number; // 0..1
  companionAtk?: number;
  companionHp?: number;
  fertilityBonus?: number; // boosts rare mutation chance
}

export interface LootItem {
  id: string;
  name: string;
  rarity: LootRarity;
  kind: 'equipment' | 'consumable';
  slot?: EquipSlot;
  consumableKind?: ConsumableKind;
  stats: ItemStats;
  description: string;
  value: number; // grain/shard value on salvage
  floorFound: number;
}

export interface GroundLoot {
  id: string;
  x: number;
  y: number;
  item: LootItem;
}

export type EnemyArchetype =
  | 'mire_stalker'
  | 'cinder_cultist'
  | 'basalt_golem'
  | 'voltaic_wisp'
  | 'obsidian_warden';

export type EnemyAiPosture = 'stalk' | 'engage' | 'flank' | 'kite' | 'fortify' | 'enraged';

export type EnemyMoveKind =
  | 'savage_bite'
  | 'raking_pounce'
  | 'venom_spit'
  | 'tail_whip'
  | 'cinder_bolt'
  | 'pitch_vial'
  | 'immolation_ward'
  | 'ritual_dagger'
  | 'seismic_slam'
  | 'fissure_wave'
  | 'magma_hurl'
  | 'stone_bulwark'
  | 'arc_lance'
  | 'static_discharge'
  | 'phase_blink'
  | 'ruin_cross'
  | 'abyssal_cleave'
  | 'hellfire_volley'
  | 'dread_command';

export interface EnemyTelegraph {
  kind: 'slam' | 'firebolt' | 'nova' | 'shock_arc' | 'fissure';
  moveId?: EnemyMoveKind;
  moveName?: string;
  tiles: Point[];
  element: ElementType;
  damage: number;
}

export interface StatusEffects {
  burning: number; // turns
  frozen: number; // turns (skips action)
  shocked: number; // turns (takes bonus damage)
  poisoned: number; // turns
  oiled: number; // turns (ignites for massive damage)
  shield: number; // flat absorb
}

export interface Enemy {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  xpValue: number;
  isBoss: boolean;
  status: StatusEffects;
  telegraph: EnemyTelegraph | null;
  cooldown: number;
  lastHitTurn: number;
  aiPosture?: EnemyAiPosture;
  abilityCooldowns?: Partial<Record<EnemyMoveKind, number>>;
  lastMove?: EnemyMoveKind;
  intentLabel?: string;
}

export type SpellId = 'firebolt' | 'frost_nova' | 'chain_lightning' | 'oil_flask' | 'solar_flare';

export interface SpellDefinition {
  id: SpellId;
  name: string;
  key: string;
  element: ElementType;
  manaCost: number;
  cooldown: number;
  range: number;
  radius: number;
  baseDamage: number;
  role: string;
  comboHint: string;
  requiredSkill?: string;
}

export type SkillBranch = 'pyro_alchemy' | 'cryo_voltaic' | 'vanguard_flock';

export interface SkillNode {
  id: string;
  name: string;
  branch: SkillBranch;
  tier: 1 | 2 | 3 | 4;
  col: number; // visual layout column within branch (0..1)
  cost: number;
  requires: string[];
  summary: string;
  effectText: string;
  unlocksSpell?: SpellId;
}

// --- Chicken Genetics & DNA System ---

export type Nucleotide = 'A' | 'T' | 'C' | 'G';
export type Codon = `${Nucleotide}${Nucleotide}${Nucleotide}`;

export type LocusKey = 'PLM' | 'SPU' | 'CRN' | 'ARC' | 'MET' | 'VEL' | 'MUT' | 'ROY';

export interface GeneLocusMeta {
  key: LocusKey;
  name: string;
  index: number; // 0..7 (each locus = 3 bases -> 24-base strand)
  description: string;
  statLabel: string;
}

export interface DecodedLocus {
  key: LocusKey;
  name: string;
  maternal: Codon;
  paternal: Codon;
  expressed: Codon;
  zygosity: 'homozygous' | 'heterozygous';
  traitLabel: string;
  tier: 1 | 2 | 3 | 4; // 4 = rare/recessive elite expression
  isRecessiveElite: boolean;
  statSummary: string;
}

export type BreedTier = 'Common' | 'Heritage' | 'Exotic' | 'Mythic';

export interface ChickenStats {
  hp: number;
  atk: number;
  def: number;
  critBonus: number; // added to hero & chicken
  elementalAffinity: 'fire' | 'frost' | 'lightning' | 'poison' | 'solar';
  reactionBonus: number; // % bonus to elemental combos (0.10 = +10%)
  dodgeBonus: number; // % dodge bonus for hero
  grainPerCycle: number;
  feathersPerCycle: number;
  yolkPerCycle: number;
  sporesPerCycle: number;
  mutationFactor: number;
}

export interface ChickenVisuals {
  primaryColor: string;
  secondaryColor: string;
  combColor: string;
  auraColor: string | null;
  crestStyle: 'single' | 'crown' | 'flame' | 'crystal' | 'halo';
  tailPlume: 'standard' | 'swept' | 'phoenix' | 'voltaic';
}

export interface Chicken {
  id: string;
  name: string;
  generation: number;
  parents?: [string, string];
  maternalStrand: string; // 24-char ATCG string
  paternalStrand: string; // 24-char ATCG string
  breedName: string;
  breedTier: BreedTier;
  loci: DecodedLocus[];
  stats: ChickenStats;
  visuals: ChickenVisuals;
  traitNote: string;
}

export interface CoopResources {
  grain: number;
  arcaneFeathers: number;
  vitalityYolks: number;
  mutagenSpores: number;
}

export interface CompanionRuntime {
  chickenId: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  status: StatusEffects;
  abilityCooldown: number;
}

export type CardinalFacing = 0 | 1 | 2 | 3; // 0: North (-Y), 1: East (+X), 2: South (+Y), 3: West (-X)

export interface Hero {
  x: number;
  y: number;
  facing: CardinalFacing;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  baseAtk: number;
  baseDef: number;
  level: number;
  xp: number;
  xpToNext: number;
  skillPoints: number;
  unlockedSkills: string[];
  equipment: Record<EquipSlot, LootItem | null>;
  inventory: LootItem[];
  spellCooldowns: Record<SpellId, number>;
  status: StatusEffects;
}

export interface CombatLogEntry {
  id: number;
  turn: number;
  text: string;
  tone: 'neutral' | 'damage' | 'combo' | 'loot' | 'heal' | 'danger' | 'breed';
}

export interface VisualEvent {
  id: number;
  kind:
    | 'damage'
    | 'combo'
    | 'heal'
    | 'miss'
    | 'burst'
    | 'lightning_chain'
    | 'slash'
    | 'projectile'
    | 'shake'
    | 'death';
  x: number;
  y: number;
  fromX?: number;
  fromY?: number;
  text?: string;
  color: string;
  element?: ElementType;
  chainTiles?: Point[];
  intensity?: number;
  targetId?: string;
  actor?: 'hero' | 'companion' | 'enemy';
  actorId?: string;
  weaponArchetype?: string;
  enemyMoveKind?: EnemyMoveKind;
}

export interface FallenRunRecord {
  id: string;
  date: string;
  seed: number;
  floorReached: number;
  turns: number;
  kills: number;
  combosTriggered: number;
  heroLevel: number;
  companionName: string;
  companionBreed: string;
  causeOfDeath: string;
}

export interface GameState {
  seed: number;
  floor: number;
  turn: number;
  width: number;
  height: number;
  tiles: Tile[][];
  hero: Hero;
  companion: CompanionRuntime | null;
  chickenHp: Record<string, number>;
  enemies: Enemy[];
  groundLoot: GroundLoot[];
  kills: number;
  combosTriggered: number;
  selectedSpell: SpellId | null;
  log: CombatLogEntry[];
  visualEvents: VisualEvent[];
  nextId: number;
  isDead: boolean;
  causeOfDeath: string;
  resourceCycleCounter: number;
}

export interface MetaProgress {
  chickens: Chicken[];
  activeChickenId: string;
  resources: CoopResources;
  fallenRuns: FallenRunRecord[];
  discoveredBreeds: string[];
  bestFloor: number;
}
