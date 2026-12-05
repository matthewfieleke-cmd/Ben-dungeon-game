import {
  CardinalFacing,
  Chicken,
  CombatLogEntry,
  CoopResources,
  ElementType,
  Enemy,
  EquipSlot,
  GameState,
  Hero,
  LootItem,
  Point,
  SpellId,
  VisualEvent,
} from './types';
import { createRng } from './rng';
import { emptyStatus, generateDungeonFloor } from './dungeon';
import { applyElementToTile, inBounds, tickEnvironmentSurfaces } from './elements';
import { canUnlockSkill, computeSkillModifiers, SKILL_TREE, SPELL_DEFINITIONS } from './skills';
import { createStarterEquipment, generateConsumable, generateEquipment, sumEquipmentStats } from './loot';
import { FACING_DELTAS, rotateFacing } from './firstPerson';
import { getWeaponArchetype, getWeaponEnchantment, WEAPON_SPECS } from './weapons';

export interface DerivedHeroStats {
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  spellPower: number;
  critChance: number;
  dodgeChance: number;
  lifesteal: number;
  fireBonus: number;
  frostBonus: number;
  lightningBonus: number;
  reactionMultiplier: number;
  companionMaxHp: number;
  companionAtk: number;
  fertilityBonus: number;
}

export function getDerivedStats(hero: Hero, activeChicken: Chicken | null): DerivedHeroStats {
  const skillMods = computeSkillModifiers(hero.unlockedSkills);
  const gear = sumEquipmentStats(hero.equipment);

  const levelHp = (hero.level - 1) * 14;
  const levelAtk = (hero.level - 1) * 2;
  const levelMp = (hero.level - 1) * 4;

  const chickenCrit = activeChicken?.stats.critBonus ?? 0;
  const chickenDodge = activeChicken?.stats.dodgeBonus ?? 0;
  const chickenReaction = activeChicken?.stats.reactionBonus ?? 0;
  const chickenHp = activeChicken?.stats.hp ?? 30;
  const chickenAtk = activeChicken?.stats.atk ?? 5;

  return {
    maxHp: 90 + levelHp + skillMods.maxHp + gear.maxHp,
    maxMp: 42 + levelMp + skillMods.maxMp + gear.maxMp,
    atk: hero.baseAtk + levelAtk + skillMods.atk + gear.atk,
    def: hero.baseDef + skillMods.def + gear.def,
    spellPower: skillMods.spellPower + gear.spellPower,
    critChance: Math.min(0.75, 0.08 + skillMods.critChance + gear.critChance + chickenCrit),
    dodgeChance: Math.min(0.45, 0.04 + chickenDodge),
    lifesteal: skillMods.lifesteal + gear.lifesteal,
    fireBonus: gear.fireBonus,
    frostBonus: gear.frostBonus,
    lightningBonus: gear.lightningBonus,
    reactionMultiplier: skillMods.comboMult * (1 + chickenReaction),
    companionMaxHp: Math.round((chickenHp + gear.companionHp) * skillMods.companionHpMult),
    companionAtk: chickenAtk + gear.companionAtk + skillMods.companionAtkBonus,
    fertilityBonus: skillMods.fertilityBonus + gear.fertilityBonus,
  };
}

export function getChickenMaxHp(hero: Hero, chicken: Chicken): number {
  return getDerivedStats(hero, chicken).companionMaxHp;
}

export function getChickenCurrentHp(state: GameState, chicken: Chicken): number {
  const maxHp = getChickenMaxHp(state.hero, chicken);
  if (state.companion && state.companion.chickenId === chicken.id) {
    return Math.max(0, Math.min(maxHp, state.companion.hp));
  }
  const stored = state.chickenHp[chicken.id];
  if (typeof stored === 'number') {
    return Math.max(0, Math.min(maxHp, stored));
  }
  return maxHp;
}

export function isAtDnaShrine(state: GameState): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = state.hero.x + dx;
      const ty = state.hero.y + dy;
      if (inBounds(state.tiles, tx, ty) && state.tiles[ty][tx].terrain === 'shrine') {
        return true;
      }
    }
  }
  return false;
}

function applyUnequippedRecoveryInPlace(state: GameState, flock: Chicken[], amount: number): void {
  if (amount <= 0) return;
  const activeId = state.companion?.chickenId ?? null;
  for (const ch of flock) {
    if (ch.id === activeId) continue;
    const stored = state.chickenHp[ch.id];
    if (typeof stored !== 'number') continue;
    const maxHp = getChickenMaxHp(state.hero, ch);
    if (stored < maxHp) {
      state.chickenHp[ch.id] = Math.min(maxHp, stored + amount);
    }
  }
}

export function recoverUnequippedChickens(
  prevState: GameState,
  flock: Chicken[],
  amount = 1
): GameState {
  if (prevState.isDead || amount <= 0) return prevState;
  const activeId = prevState.companion?.chickenId ?? null;
  let needsUpdate = false;
  for (const ch of flock) {
    if (ch.id === activeId) continue;
    const stored = prevState.chickenHp[ch.id];
    if (typeof stored === 'number' && stored < getChickenMaxHp(prevState.hero, ch)) {
      needsUpdate = true;
      break;
    }
  }
  if (!needsUpdate) return prevState;
  const next = cloneState(prevState);
  applyUnequippedRecoveryInPlace(next, flock, amount);
  return next;
}

function pushLog(state: GameState, text: string, tone: CombatLogEntry['tone'] = 'neutral') {
  state.log.unshift({
    id: state.nextId++,
    turn: state.turn,
    text,
    tone,
  });
  if (state.log.length > 40) {
    state.log.length = 40;
  }
}

function pushVisual(state: GameState, ev: Omit<VisualEvent, 'id'>) {
  state.visualEvents.push({
    ...ev,
    id: state.nextId++,
  });
}

export function computeVisibility(state: GameState, radius = 8): void {
  const { tiles, hero } = state;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      tiles[y][x].visible = false;
    }
  }

  // Bresenham raycasting around hero
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let rx = hero.x + 0.5;
    let ry = hero.y + 0.5;

    for (let d = 0; d <= radius; d += 0.45) {
      const tx = Math.floor(rx);
      const ty = Math.floor(ry);
      if (!inBounds(tiles, tx, ty)) break;
      const t = tiles[ty][tx];
      t.visible = true;
      t.explored = true;
      if (t.terrain === 'wall') break;
      if (t.surface === 'steam' && d > 1.5) break; // Steam obscures line of sight!
      rx += dx * 0.45;
      ry += dy * 0.45;
    }
  }
  tiles[hero.y][hero.x].visible = true;
  tiles[hero.y][hero.x].explored = true;
}

export function createNewRun(seed: number, activeChicken: Chicken | null): GameState {
  const floorData = generateDungeonFloor(seed, 1);
  const equipment = createStarterEquipment();

  const hero: Hero = {
    x: floorData.playerSpawn.x,
    y: floorData.playerSpawn.y,
    facing: floorData.spawnFacing,
    hp: 102,
    maxHp: 102,
    mp: 42,
    maxMp: 42,
    baseAtk: 10,
    baseDef: 2,
    level: 1,
    xp: 0,
    xpToNext: 65,
    skillPoints: 1, // Start with 1 Skill Point so players can immediately customize their build!
    unlockedSkills: [],
    equipment,
    inventory: [
      generateEquipment(createRng(seed + 5), 1, 'starter-spear', {
        slot: 'weapon',
        forcedWeaponBase: 'Voltaic Spear',
        forcedPrefix: 'Crackling',
      }),
      generateEquipment(createRng(seed + 9), 1, 'starter-cleaver', {
        slot: 'weapon',
        forcedWeaponBase: 'Basalt Cleaver',
      }),
      generateConsumable(createRng(seed + 11), 1, 'starter-potion', 'health_potion'),
      generateConsumable(createRng(seed + 17), 1, 'starter-oil', 'oil_bomb'),
    ],
    spellCooldowns: {
      firebolt: 0,
      frost_nova: 0,
      chain_lightning: 0,
      oil_flask: 0,
      solar_flare: 0,
    },
    status: emptyStatus(),
  };

  const derived = getDerivedStats(hero, activeChicken);
  hero.maxHp = derived.maxHp;
  hero.hp = derived.maxHp;
  hero.maxMp = derived.maxMp;
  hero.mp = derived.maxMp;

  const state: GameState = {
    seed,
    floor: 1,
    turn: 1,
    width: floorData.width,
    height: floorData.height,
    tiles: floorData.tiles,
    hero,
    companion: activeChicken
      ? {
          chickenId: activeChicken.id,
          x: floorData.companionSpawn.x,
          y: floorData.companionSpawn.y,
          hp: derived.companionMaxHp,
          maxHp: derived.companionMaxHp,
          status: emptyStatus(),
          abilityCooldown: 0,
        }
      : null,
    chickenHp: activeChicken ? { [activeChicken.id]: derived.companionMaxHp } : {},
    enemies: floorData.enemies,
    groundLoot: floorData.groundLoot,
    kills: 0,
    combosTriggered: 0,
    selectedSpell: null,
    log: [],
    visualEvents: [],
    nextId: floorData.nextId + 50,
    isDead: false,
    causeOfDeath: '',
    resourceCycleCounter: 0,
  };

  computeVisibility(state);
  pushLog(
    state,
    `Entered Crypt Floor 1 (Seed #${seed}). ${activeChicken ? `${activeChicken.name} (${activeChicken.breedName}) marches beside you.` : ''}`,
    'neutral'
  );
  pushLog(state, 'Tip: Combine Oil + Firebolt or Water + Chain Lightning for devastating combos.', 'combo');
  return state;
}

export function syncCompanionStats(state: GameState, activeChicken: Chicken | null): void {
  const derived = getDerivedStats(state.hero, activeChicken);
  const hpDiff = derived.maxHp - state.hero.maxHp;
  state.hero.maxHp = derived.maxHp;
  if (hpDiff > 0) state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + hpDiff);
  else state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp);

  const mpDiff = derived.maxMp - state.hero.maxMp;
  state.hero.maxMp = derived.maxMp;
  if (mpDiff > 0) state.hero.mp = Math.min(state.hero.maxMp, state.hero.mp + mpDiff);
  else state.hero.mp = Math.min(state.hero.maxMp, state.hero.mp);

  if (!activeChicken) {
    if (state.companion) {
      state.chickenHp[state.companion.chickenId] = Math.max(0, state.companion.hp);
    }
    state.companion = null;
    return;
  }

  if (!state.companion || state.companion.chickenId !== activeChicken.id) {
    if (state.companion) {
      state.chickenHp[state.companion.chickenId] = Math.max(0, state.companion.hp);
    }

    const fwd = FACING_DELTAS[state.hero.facing];
    const right = FACING_DELTAS[rotateFacing(state.hero.facing, 1)];
    const candidates = [
      { x: state.hero.x + fwd.dx + right.dx, y: state.hero.y + fwd.dy + right.dy },
      { x: state.hero.x + right.dx, y: state.hero.y + right.dy },
      { x: state.hero.x + 1, y: state.hero.y },
      { x: state.hero.x - 1, y: state.hero.y },
      { x: state.hero.x, y: state.hero.y + 1 },
      { x: state.hero.x, y: state.hero.y - 1 },
    ];
    const spot =
      candidates.find((c) => inBounds(state.tiles, c.x, c.y) && state.tiles[c.y][c.x].terrain !== 'wall') ?? {
        x: state.hero.x,
        y: state.hero.y,
      };

    const storedHp = state.chickenHp[activeChicken.id];
    const startHp =
      typeof storedHp === 'number'
        ? Math.max(0, Math.min(derived.companionMaxHp, storedHp))
        : derived.companionMaxHp;

    state.chickenHp[activeChicken.id] = startHp;
    state.companion = {
      chickenId: activeChicken.id,
      x: spot.x,
      y: spot.y,
      hp: startHp,
      maxHp: derived.companionMaxHp,
      status: emptyStatus(),
      abilityCooldown: 0,
    };
  } else {
    const oldMax = state.companion.maxHp;
    const diff = derived.companionMaxHp - oldMax;
    state.companion.maxHp = derived.companionMaxHp;
    if (state.companion.hp > 0) {
      state.companion.hp = Math.max(
        1,
        Math.min(derived.companionMaxHp, state.companion.hp + (diff > 0 ? diff : 0))
      );
    }
    state.chickenHp[activeChicken.id] = state.companion.hp;
  }
}

export function descendFloor(
  state: GameState,
  activeChicken: Chicken | null,
  flock: Chicken[] = []
): GameState {
  const nextFloor = state.floor + 1;
  const floorData = generateDungeonFloor(state.seed, nextFloor, state.width, state.height, state.nextId);
  const next = cloneState(state);
  next.visualEvents = [];
  next.floor = nextFloor;
  next.tiles = floorData.tiles;
  next.enemies = floorData.enemies;
  next.groundLoot = floorData.groundLoot;
  next.nextId = floorData.nextId + 20;
  next.hero.x = floorData.playerSpawn.x;
  next.hero.y = floorData.playerSpawn.y;
  next.hero.facing = floorData.spawnFacing;
  next.selectedSpell = null;

  const derived = getDerivedStats(next.hero, activeChicken);
  next.hero.hp = Math.min(derived.maxHp, next.hero.hp + Math.round(derived.maxHp * 0.2));
  next.hero.mp = Math.min(derived.maxMp, next.hero.mp + Math.round(derived.maxMp * 0.35));

  const hasRevive = next.hero.unlockedSkills.includes('van_sovereign');
  if (next.companion && activeChicken) {
    next.companion.x = floorData.companionSpawn.x;
    next.companion.y = floorData.companionSpawn.y;
    if (next.companion.hp <= 0 && hasRevive) {
      next.companion.hp = Math.round(derived.companionMaxHp * 0.75);
      pushLog(next, `Sovereign Flock revived ${activeChicken.name} on Floor ${nextFloor}!`, 'heal');
    } else if (next.companion.hp > 0) {
      next.companion.hp = Math.min(derived.companionMaxHp, next.companion.hp + 12);
    }
    next.chickenHp[activeChicken.id] = next.companion.hp;
  }

  applyUnequippedRecoveryInPlace(next, flock, 10);

  computeVisibility(next);
  pushLog(
    next,
    `Descended to Crypt Floor ${nextFloor}${nextFloor % 3 === 0 ? ' — Boss Chamber Detected!' : ''}.`,
    nextFloor % 3 === 0 ? 'danger' : 'neutral'
  );
  return next;
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function setHeroFacing(prevState: GameState, nextFacing: CardinalFacing): GameState {
  if (prevState.hero.facing === nextFacing) return prevState;
  const next = cloneState(prevState);
  next.visualEvents = [];
  next.hero.facing = nextFacing;
  return next;
}

function awardXp(state: GameState, amount: number, activeChicken: Chicken | null) {
  state.hero.xp += amount;
  while (state.hero.xp >= state.hero.xpToNext) {
    state.hero.xp -= state.hero.xpToNext;
    state.hero.level += 1;
    state.hero.skillPoints += 1;
    state.hero.xpToNext = Math.round(state.hero.xpToNext * 1.42);
    syncCompanionStats(state, activeChicken);
    state.hero.hp = state.hero.maxHp;
    state.hero.mp = state.hero.maxMp;
    pushLog(state, `Level Up! Reached Level ${state.hero.level} (+1 Skill Point, Vitality restored).`, 'heal');
    pushVisual(state, {
      kind: 'heal',
      x: state.hero.x,
      y: state.hero.y,
      text: `LVL ${state.hero.level}!`,
      color: '#f59e0b',
    });
  }
}

function damageEnemy(
  state: GameState,
  enemy: Enemy,
  rawDamage: number,
  element: ElementType,
  activeChicken: Chicken | null,
  rng: ReturnType<typeof createRng>,
  allowCrit = true
): number {
  const derived = getDerivedStats(state.hero, activeChicken);
  const skillMods = computeSkillModifiers(state.hero.unlockedSkills);

  let dmg = rawDamage;
  if (enemy.status.frozen > 0) {
    dmg = Math.round(dmg * skillMods.shatterMult);
  }
  if (enemy.status.shocked > 0) {
    dmg = Math.round(dmg * 1.25);
  }
  if (element === 'fire' && enemy.status.oiled > 0) {
    dmg = Math.round(dmg * 1.65);
    enemy.status.oiled = 0;
    enemy.status.burning = Math.max(enemy.status.burning, 3);
    pushLog(state, `Oiled ${enemy.name} erupted in flames!`, 'combo');
  }

  let isCrit = false;
  if (allowCrit && rng.chance(derived.critChance)) {
    dmg = Math.round(dmg * 1.65);
    isCrit = true;
  }

  const finalDmg = Math.max(1, dmg - (element === 'physical' ? enemy.def : Math.floor(enemy.def * 0.4)));
  enemy.hp -= finalDmg;
  enemy.lastHitTurn = state.turn;

  const elemColor: Record<ElementType, string> = {
    fire: '#ff6b2b',
    frost: '#38bdf8',
    lightning: '#facc15',
    poison: '#4ade80',
    oil: '#d97706',
    physical: '#f8fafc',
  };

  pushVisual(state, {
    kind: 'damage',
    x: enemy.x,
    y: enemy.y,
    text: isCrit ? `${finalDmg}!` : `${finalDmg}`,
    color: isCrit ? '#fbbf24' : elemColor[element],
    element,
    targetId: enemy.id,
  });

  if (element === 'physical' && derived.lifesteal > 0) {
    const heal = Math.max(1, Math.round(finalDmg * derived.lifesteal));
    state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + heal);
  }

  if (enemy.hp <= 0) {
    state.kills += 1;
    pushLog(state, `${enemy.name} slain (+${enemy.xpValue} XP).`, 'damage');
    pushVisual(state, { kind: 'death', x: enemy.x, y: enemy.y, color: elemColor[element] });
    pushVisual(state, { kind: 'shake', x: enemy.x, y: enemy.y, color: '#ffffff', intensity: enemy.isBoss ? 12 : 5 });
    awardXp(state, enemy.xpValue, activeChicken);

    // Loot drop chance (100% on Boss, 38% on normal enemies)
    if (enemy.isBoss || rng.chance(0.38)) {
      const item =
        enemy.isBoss || rng.chance(0.5)
          ? generateEquipment(rng, state.floor, `drop-${state.nextId++}`, { guaranteedRare: enemy.isBoss })
          : generateConsumable(rng, state.floor, `drop-${state.nextId++}`);
      state.groundLoot.push({
        id: `gloot-${state.nextId++}`,
        x: enemy.x,
        y: enemy.y,
        item,
      });
      pushLog(state, `${enemy.name} dropped ${item.name}!`, 'loot');
    }
  }

  return finalDmg;
}

function damageHero(state: GameState, rawDamage: number, element: ElementType, sourceName: string, activeChicken: Chicken | null, rng: ReturnType<typeof createRng>) {
  if (state.isDead) return;
  const derived = getDerivedStats(state.hero, activeChicken);
  const skillMods = computeSkillModifiers(state.hero.unlockedSkills);

  if (element === 'physical' && rng.chance(derived.dodgeChance)) {
    pushVisual(state, { kind: 'miss', x: state.hero.x, y: state.hero.y, text: 'DODGE', color: '#94a3b8' });
    pushLog(state, `Dodged ${sourceName}'s strike!`, 'neutral');
    return;
  }

  let dmg = rawDamage;
  if (element === 'fire' && skillMods.fireHazardResist > 0) {
    dmg = Math.round(dmg * (1 - skillMods.fireHazardResist));
  }
  dmg = Math.max(1, dmg - (element === 'physical' ? derived.def : Math.floor(derived.def * 0.35)));

  if (state.hero.status.shield > 0) {
    const absorbed = Math.min(state.hero.status.shield, dmg);
    state.hero.status.shield -= absorbed;
    dmg -= absorbed;
  }

  if (dmg > 0) {
    state.hero.hp = Math.max(0, state.hero.hp - dmg);
    pushVisual(state, {
      kind: 'damage',
      x: state.hero.x,
      y: state.hero.y,
      text: `-${dmg}`,
      color: '#ef4444',
      element,
      targetId: 'hero',
    });
    pushVisual(state, { kind: 'shake', x: state.hero.x, y: state.hero.y, color: '#ef4444', intensity: 8 });
    pushLog(state, `${sourceName} dealt ${dmg} ${element} damage.`, 'danger');
  }

  if (state.hero.hp <= 0) {
    state.isDead = true;
    state.causeOfDeath = `Slain by ${sourceName} on Floor ${state.floor}`;
    pushLog(state, `PERMADEATH: You fell to ${sourceName}.`, 'danger');
  }
}

function damageCompanion(
  state: GameState,
  rawDamage: number,
  element: ElementType,
  sourceName: string,
  activeChicken: Chicken | null
) {
  if (!state.companion || state.companion.hp <= 0) return;
  const skillMods = computeSkillModifiers(state.hero.unlockedSkills);
  let dmg = rawDamage;
  if (element === 'fire' && skillMods.fireHazardResist > 0) {
    dmg = Math.round(dmg * (1 - skillMods.fireHazardResist));
  }
  const cDef = activeChicken?.stats.def ?? 0;
  const finalDmg = Math.max(1, dmg - Math.floor(cDef * 0.5));
  state.companion.hp = Math.max(0, state.companion.hp - finalDmg);
  state.chickenHp[state.companion.chickenId] = state.companion.hp;

  pushVisual(state, {
    kind: 'damage',
    x: state.companion.x,
    y: state.companion.y,
    text: `-${finalDmg}`,
    color: '#fb7185',
    element,
    targetId: 'companion',
  });

  if (state.companion.hp === 0) {
    pushLog(
      state,
      `${activeChicken?.name ?? 'Companion'} fell to ${sourceName}! Unequip to let them recover in the Flock.`,
      'danger'
    );
  }
}

export interface TurnOutcome {
  state: GameState;
  producedResources: Partial<CoopResources> | null;
  mutagenFound: number;
  triggeredCombo: boolean;
  soundCue: 'step' | 'hit' | 'spell' | 'combo' | 'loot' | 'hurt' | 'death' | 'level' | 'stairs' | null;
}

export function performPlayerMoveOrAttack(
  prevState: GameState,
  dx: number,
  dy: number,
  activeChicken: Chicken | null,
  flock: Chicken[] = []
): TurnOutcome {
  if (prevState.isDead) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }

  const state = cloneState(prevState);
  state.visualEvents = [];
  const rng = createRng((state.seed ^ (state.turn * 7919) ^ (dx * 31 + dy * 17)) >>> 0);

  const tx = state.hero.x + dx;
  const ty = state.hero.y + dy;

  if (!inBounds(state.tiles, tx, ty) || state.tiles[ty][tx].terrain === 'wall') {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }

  let soundCue: TurnOutcome['soundCue'] = 'step';
  const targetEnemy = state.enemies.find((e) => e.hp > 0 && e.x === tx && e.y === ty);

  if (targetEnemy) {
    const derived = getDerivedStats(state.hero, activeChicken);
    const wArch = getWeaponArchetype(state.hero.equipment.weapon);
    const wEnchant = getWeaponEnchantment(state.hero.equipment.weapon);
    const elemBonusDmg = Math.floor((derived.fireBonus + derived.frostBonus + derived.lightningBonus) * 0.5);
    pushVisual(state, {
      kind: 'slash',
      fromX: state.hero.x,
      fromY: state.hero.y,
      x: tx,
      y: ty,
      color: wEnchant.element ? wEnchant.glowCss : '#f59e0b',
      element: wEnchant.element ?? 'physical',
      actor: 'hero',
      weaponArchetype: wArch,
    });
    damageEnemy(state, targetEnemy, derived.atk + elemBonusDmg, 'physical', activeChicken, rng, true);
    soundCue = 'hit';
  } else {
    if (state.companion && state.companion.hp > 0 && state.companion.x === tx && state.companion.y === ty) {
      state.companion.x = state.hero.x;
      state.companion.y = state.hero.y;
    }
    state.hero.x = tx;
    state.hero.y = ty;

    const lootIdx = state.groundLoot.findIndex((g) => g.x === tx && g.y === ty);
    if (lootIdx !== -1) {
      const pickup = state.groundLoot[lootIdx];
      if (state.hero.inventory.length < 18) {
        state.hero.inventory.push(pickup.item);
        state.groundLoot.splice(lootIdx, 1);
        pushLog(state, `Picked up ${pickup.item.name}.`, 'loot');
        soundCue = 'loot';
      } else {
        pushLog(state, `Inventory full! Salvage an item to pick up ${pickup.item.name}.`, 'neutral');
      }
    }
  }

  return finishTurn(state, activeChicken, flock, rng, soundCue, false);
}

export function performWaitTurn(
  prevState: GameState,
  activeChicken: Chicken | null,
  flock: Chicken[] = []
): TurnOutcome {
  if (prevState.isDead) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }
  const state = cloneState(prevState);
  state.visualEvents = [];
  const rng = createRng((state.seed ^ (state.turn * 6151)) >>> 0);
  state.hero.mp = Math.min(state.hero.maxMp, state.hero.mp + 3);
  return finishTurn(state, activeChicken, flock, rng, 'step', false);
}

export function castSpellAt(
  prevState: GameState,
  spellId: SpellId,
  targetX: number,
  targetY: number,
  activeChicken: Chicken | null,
  flock: Chicken[] = []
): TurnOutcome {
  if (prevState.isDead) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }
  const spell = SPELL_DEFINITIONS[spellId];
  if (!spell) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }
  if (spell.requiredSkill && !prevState.hero.unlockedSkills.includes(spell.requiredSkill)) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }
  if (prevState.hero.spellCooldowns[spellId] > 0 || prevState.hero.mp < spell.manaCost) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }
  const dist = Math.hypot(targetX - prevState.hero.x, targetY - prevState.hero.y);
  if (dist > spell.range + 0.5 || !inBounds(prevState.tiles, targetX, targetY) || prevState.tiles[targetY][targetX].terrain === 'wall') {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }

  const state = cloneState(prevState);
  state.visualEvents = [];
  const rng = createRng((state.seed ^ (state.turn * 104729) ^ (targetX * 19 + targetY * 37)) >>> 0);
  const derived = getDerivedStats(state.hero, activeChicken);
  const skillMods = computeSkillModifiers(state.hero.unlockedSkills);

  state.hero.mp -= spell.manaCost;
  const cdRed = spellId === 'oil_flask' ? skillMods.oilCooldownReduction : 0;
  state.hero.spellCooldowns[spellId] = Math.max(0, spell.cooldown - cdRed);
  state.selectedSpell = null;

  const spellColors: Record<ElementType, string> = {
    fire: '#ff6b2b',
    frost: '#38bdf8',
    lightning: '#facc15',
    oil: '#d97706',
    poison: '#4ade80',
    physical: '#f8fafc',
  };
  pushVisual(state, {
    kind: 'projectile',
    fromX: state.hero.x,
    fromY: state.hero.y,
    x: targetX,
    y: targetY,
    color: spellColors[spell.element],
    element: spell.element,
  });

  const targetTiles: Point[] = [];
  for (let dy = -spell.radius; dy <= spell.radius; dy++) {
    for (let dx = -spell.radius; dx <= spell.radius; dx++) {
      const nx = targetX + dx;
      const ny = targetY + dy;
      if (inBounds(state.tiles, nx, ny) && state.tiles[ny][nx].terrain !== 'wall') {
        targetTiles.push({ x: nx, y: ny });
      }
    }
  }

  let elemMult = 1;
  let elemBonus = 0;
  if (spell.element === 'fire') {
    elemMult = skillMods.fireMult;
    elemBonus = derived.fireBonus;
  } else if (spell.element === 'frost') {
    elemMult = skillMods.frostMult;
    elemBonus = derived.frostBonus;
  } else if (spell.element === 'lightning') {
    elemMult = skillMods.lightningMult;
    elemBonus = derived.lightningBonus;
  }

  const spellDamage =
    spell.baseDamage > 0 ? Math.round((spell.baseDamage + derived.spellPower + elemBonus) * elemMult) : 0;

  let triggeredCombo = false;
  const comboHitIds = new Set<string>();

  for (const pt of targetTiles) {
    const reaction = applyElementToTile(state.tiles, pt.x, pt.y, spell.element);

    // Direct spell hit on enemy at this tile
    const directEnemy = state.enemies.find((e) => e.hp > 0 && e.x === pt.x && e.y === pt.y);
    if (directEnemy) {
      if (spellDamage > 0) {
        damageEnemy(state, directEnemy, spellDamage, spell.element, activeChicken, rng, true);
      }
      if (reaction.applyStatus && reaction.statusDuration) {
        directEnemy.status[reaction.applyStatus] = Math.max(
          directEnemy.status[reaction.applyStatus],
          reaction.statusDuration
        );
      }
    }

    // Dynamic Elemental Reaction across flood-filled tiles!
    if (reaction.reactionName) {
      triggeredCombo = true;
      state.combosTriggered += 1;

      let reactMult = derived.reactionMultiplier;
      if (reaction.reactionName.includes('OIL')) reactMult *= skillMods.oilBlastMult;
      if (reaction.reactionName.includes('ELECTRO') || reaction.reactionName.includes('STORM')) {
        reactMult *= skillMods.conductMult;
      }
      const comboDmg = Math.round(reaction.bonusDamage * reactMult);

      pushLog(state, `${reaction.reactionName}! ${reaction.description}`, 'combo');
      pushVisual(state, {
        kind: spell.element === 'lightning' ? 'lightning_chain' : 'combo',
        x: pt.x,
        y: pt.y,
        text: reaction.reactionName,
        color: reaction.color,
        element: reaction.damageElement,
        chainTiles: reaction.affectedTiles,
      });
      pushVisual(state, { kind: 'shake', x: pt.x, y: pt.y, color: reaction.color, intensity: 10 });

      if (skillMods.comboShield > 0) {
        state.hero.status.shield = Math.min(35, state.hero.status.shield + skillMods.comboShield);
      }
      if (reaction.reactionName.includes('STEAM') && skillMods.steamManaRestore > 0) {
        state.hero.mp = Math.min(state.hero.maxMp, state.hero.mp + skillMods.steamManaRestore);
      }

      for (const rPt of reaction.affectedTiles) {
        const hitEnemy = state.enemies.find((e) => e.hp > 0 && e.x === rPt.x && e.y === rPt.y);
        if (hitEnemy && !comboHitIds.has(hitEnemy.id)) {
          comboHitIds.add(hitEnemy.id);
          damageEnemy(state, hitEnemy, comboDmg, reaction.damageElement, activeChicken, rng, false);
          if (reaction.applyStatus && reaction.statusDuration) {
            hitEnemy.status[reaction.applyStatus] = Math.max(
              hitEnemy.status[reaction.applyStatus],
              reaction.statusDuration
            );
          }
        }
      }
    } else {
      pushVisual(state, {
        kind: 'burst',
        x: pt.x,
        y: pt.y,
        color: reaction.color,
        element: spell.element,
      });
    }
  }

  return finishTurn(state, activeChicken, flock, rng, triggeredCombo ? 'combo' : 'spell', triggeredCombo);
}

export function useConsumableItem(
  prevState: GameState,
  itemId: string,
  activeChicken: Chicken | null
): TurnOutcome {
  const idx = prevState.hero.inventory.findIndex((i) => i.id === itemId);
  if (idx === -1) {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }
  const item = prevState.hero.inventory[idx];
  if (item.kind !== 'consumable') {
    return { state: prevState, producedResources: null, mutagenFound: 0, triggeredCombo: false, soundCue: null };
  }

  const state = cloneState(prevState);
  state.visualEvents = [];
  state.hero.inventory.splice(idx, 1);
  let mutagenFound = 0;

  if (item.consumableKind === 'health_potion') {
    const heal = item.stats.maxHp ?? 40;
    state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + heal);
    if (state.companion && state.companion.hp > 0) {
      state.companion.hp = Math.min(state.companion.maxHp, state.companion.hp + Math.round(state.companion.maxHp * 0.5));
      state.chickenHp[state.companion.chickenId] = state.companion.hp;
    }
    pushLog(state, `Drank ${item.name} (+${heal} HP).`, 'heal');
    pushVisual(state, { kind: 'heal', x: state.hero.x, y: state.hero.y, text: `+${heal} HP`, color: '#4ade80' });
  } else if (item.consumableKind === 'mana_tonic') {
    const mp = item.stats.maxMp ?? 25;
    state.hero.mp = Math.min(state.hero.maxMp, state.hero.mp + mp);
    for (const k of Object.keys(state.hero.spellCooldowns) as SpellId[]) {
      state.hero.spellCooldowns[k] = Math.max(0, state.hero.spellCooldowns[k] - 1);
    }
    pushLog(state, `Drank ${item.name} (+${mp} MP, cooldowns reduced).`, 'heal');
    pushVisual(state, { kind: 'heal', x: state.hero.x, y: state.hero.y, text: `+${mp} MP`, color: '#38bdf8' });
  } else if (item.consumableKind === 'oil_bomb') {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = state.hero.x + dx;
        const ny = state.hero.y + dy;
        if (dx === 0 && dy === 0) continue;
        if (inBounds(state.tiles, nx, ny) && state.tiles[ny][nx].terrain !== 'wall') {
          applyElementToTile(state.tiles, nx, ny, 'oil');
          const e = state.enemies.find((en) => en.hp > 0 && en.x === nx && en.y === ny);
          if (e) e.status.oiled = 4;
        }
      }
    }
    pushLog(state, 'Shattered Pitch Flask! Surrounding floor coated in flammable oil.', 'combo');
  } else if (item.consumableKind === 'mutagen_feed') {
    mutagenFound = 2;
    pushLog(state, 'Stored +2 Mutagenic Spores in the Sanctum Coop!', 'breed');
  }

  return {
    state,
    producedResources: null,
    mutagenFound,
    triggeredCombo: false,
    soundCue: 'loot',
  };
}

export function equipInventoryItem(
  prevState: GameState,
  itemId: string,
  activeChicken: Chicken | null
): GameState {
  const idx = prevState.hero.inventory.findIndex((i) => i.id === itemId);
  if (idx === -1) return prevState;
  const item = prevState.hero.inventory[idx];
  if (item.kind !== 'equipment' || !item.slot) return prevState;

  const state = cloneState(prevState);
  const slot: EquipSlot = item.slot;
  const old = state.hero.equipment[slot];
  state.hero.inventory.splice(idx, 1);
  if (old) {
    state.hero.inventory.push(old);
  }
  state.hero.equipment[slot] = item;
  syncCompanionStats(state, activeChicken);
  pushLog(state, `Equipped ${item.name}.`, 'loot');
  return state;
}

export function cycleEquippedWeapon(prevState: GameState, activeChicken: Chicken | null): GameState {
  const idx = prevState.hero.inventory.findIndex((i) => i.kind === 'equipment' && i.slot === 'weapon');
  if (idx === -1) return prevState;
  const state = cloneState(prevState);
  state.visualEvents = [];
  const nextWeapon = state.hero.inventory[idx];
  const oldWeapon = state.hero.equipment.weapon;
  state.hero.inventory.splice(idx, 1);
  if (oldWeapon) {
    state.hero.inventory.push(oldWeapon);
  }
  state.hero.equipment.weapon = nextWeapon;
  syncCompanionStats(state, activeChicken);
  const spec = WEAPON_SPECS[getWeaponArchetype(nextWeapon)];
  pushLog(state, `Readied ${nextWeapon.name} (${spec.styleName}).`, 'loot');
  return state;
}

export function performWeaponAttackOrFlourish(
  prevState: GameState,
  activeChicken: Chicken | null,
  flock: Chicken[] = []
): { outcome: TurnOutcome | null; state: GameState; swungAir: boolean } {
  if (prevState.isDead) {
    return { outcome: null, state: prevState, swungAir: false };
  }
  const fwd = FACING_DELTAS[prevState.hero.facing];
  const tx = prevState.hero.x + fwd.dx;
  const ty = prevState.hero.y + fwd.dy;
  const targetEnemy = prevState.enemies.find((e) => e.hp > 0 && e.x === tx && e.y === ty);
  if (targetEnemy) {
    const outcome = performPlayerMoveOrAttack(prevState, fwd.dx, fwd.dy, activeChicken, flock);
    return { outcome, state: outcome.state, swungAir: false };
  }
  const state = cloneState(prevState);
  state.visualEvents = [];
  const wArch = getWeaponArchetype(state.hero.equipment.weapon);
  const wEnchant = getWeaponEnchantment(state.hero.equipment.weapon);
  pushVisual(state, {
    kind: 'slash',
    fromX: state.hero.x,
    fromY: state.hero.y,
    x: tx,
    y: ty,
    color: wEnchant.element ? wEnchant.glowCss : '#e2e8f0',
    element: wEnchant.element ?? 'physical',
    actor: 'hero',
    weaponArchetype: wArch,
  });
  return { outcome: null, state, swungAir: true };
}

export function salvageInventoryItem(
  prevState: GameState,
  itemId: string
): { state: GameState; grainGained: number } {
  const idx = prevState.hero.inventory.findIndex((i) => i.id === itemId);
  if (idx === -1) return { state: prevState, grainGained: 0 };
  const state = cloneState(prevState);
  const [removed] = state.hero.inventory.splice(idx, 1);
  pushLog(state, `Salvaged ${removed.name} for +${removed.value} Grain.`, 'neutral');
  return { state, grainGained: removed.value };
}

export function unlockSkillNode(
  prevState: GameState,
  skillId: string,
  activeChicken: Chicken | null
): GameState {
  if (!canUnlockSkill(skillId, prevState.hero.unlockedSkills, prevState.hero.skillPoints)) {
    return prevState;
  }
  const node = SKILL_TREE.find((n) => n.id === skillId)!;
  const state = cloneState(prevState);
  state.hero.skillPoints -= node.cost;
  state.hero.unlockedSkills.push(skillId);
  syncCompanionStats(state, activeChicken);
  pushLog(state, `Unlocked Skill: ${node.name} (${node.effectText}).`, 'heal');
  return state;
}

function stepTowards(state: GameState, from: Point, to: Point, occupied: Set<string>): Point | null {
  const candidates: Point[] = [];
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);

  if (dx !== 0) candidates.push({ x: from.x + dx, y: from.y });
  if (dy !== 0) candidates.push({ x: from.x, y: from.y + dy });
  if (dx !== 0 && dy !== 0) candidates.push({ x: from.x + dx, y: from.y + dy });

  for (const pt of candidates) {
    if (!inBounds(state.tiles, pt.x, pt.y)) continue;
    if (state.tiles[pt.y][pt.x].terrain === 'wall') continue;
    if (occupied.has(`${pt.x},${pt.y}`)) continue;
    return pt;
  }
  return null;
}

function runCompanionTurn(
  state: GameState,
  activeChicken: Chicken | null,
  rng: ReturnType<typeof createRng>,
  occupied: Set<string>
) {
  if (!state.companion || !activeChicken || state.companion.hp <= 0) return;
  const comp = state.companion;
  const derived = getDerivedStats(state.hero, activeChicken);

  // Find closest visible enemy within 6 tiles
  const liveEnemies = state.enemies.filter((e) => e.hp > 0);
  let target: Enemy | null = null;
  let bestD = 99;
  for (const e of liveEnemies) {
    const d = Math.hypot(e.x - comp.x, e.y - comp.y);
    if (d < bestD && state.tiles[e.y][e.x].visible) {
      bestD = d;
      target = e;
    }
  }

  if (target) {
    const cheb = Math.max(Math.abs(target.x - comp.x), Math.abs(target.y - comp.y));
    if (cheb <= 1) {
      const elem: ElementType =
        activeChicken.stats.elementalAffinity === 'solar' ? 'fire' : activeChicken.stats.elementalAffinity;
      pushVisual(state, {
        kind: 'slash',
        fromX: comp.x,
        fromY: comp.y,
        x: target.x,
        y: target.y,
        color: activeChicken.visuals.primaryColor,
        element: elem,
        actor: 'companion',
        actorId: comp.chickenId,
      });
      damageEnemy(state, target, derived.companionAtk, elem, activeChicken, rng, true);
      if (comp.abilityCooldown <= 0) {
        applyElementToTile(state.tiles, target.x, target.y, elem);
        comp.abilityCooldown = 3;
      }
      return;
    }

    // Move toward target if within 5 tiles of hero
    if (Math.hypot(target.x - state.hero.x, target.y - state.hero.y) <= 6) {
      const nextPos = stepTowards(state, comp, target, occupied);
      if (nextPos) {
        occupied.delete(`${comp.x},${comp.y}`);
        comp.x = nextPos.x;
        comp.y = nextPos.y;
        occupied.add(`${comp.x},${comp.y}`);
      }
      return;
    }
  }

  // Otherwise escort hero slightly forward-right so companion stays visible in first-person view
  const fwd = FACING_DELTAS[state.hero.facing];
  const right = FACING_DELTAS[rotateFacing(state.hero.facing, 1)];
  const escortSpot: Point = {
    x: state.hero.x + fwd.dx + right.dx,
    y: state.hero.y + fwd.dy + right.dy,
  };
  const desiredGoal =
    inBounds(state.tiles, escortSpot.x, escortSpot.y) &&
    state.tiles[escortSpot.y][escortSpot.x].terrain !== 'wall' &&
    !occupied.has(`${escortSpot.x},${escortSpot.y}`)
      ? escortSpot
      : state.hero;

  const distToGoal = Math.hypot(desiredGoal.x - comp.x, desiredGoal.y - comp.y);
  if (distToGoal > (desiredGoal === state.hero ? 1.8 : 0.5)) {
    const nextPos = stepTowards(state, comp, desiredGoal, occupied);
    if (nextPos) {
      occupied.delete(`${comp.x},${comp.y}`);
      comp.x = nextPos.x;
      comp.y = nextPos.y;
      occupied.add(`${comp.x},${comp.y}`);
    }
  }
}

function runEnemyTurns(
  state: GameState,
  activeChicken: Chicken | null,
  rng: ReturnType<typeof createRng>,
  occupied: Set<string>
) {
  let concurrentAttackers = 0;
  const maxConcurrentAttackers = 3;

  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || state.isDead) continue;

    // Status DoT ticks
    if (enemy.status.burning > 0) {
      enemy.status.burning -= 1;
      damageEnemy(state, enemy, 5, 'fire', activeChicken, rng, false);
      if (enemy.hp <= 0) continue;
    }
    if (enemy.status.poisoned > 0) {
      enemy.status.poisoned -= 1;
      damageEnemy(state, enemy, 4, 'poison', activeChicken, rng, false);
      if (enemy.hp <= 0) continue;
    }
    if (enemy.status.shocked > 0) enemy.status.shocked -= 1;
    if (enemy.status.oiled > 0) enemy.status.oiled -= 1;

    if (enemy.status.frozen > 0) {
      enemy.status.frozen -= 1;
      enemy.telegraph = null;
      continue; // Frozen skips turn!
    }

    if (enemy.cooldown > 0) enemy.cooldown -= 1;

    // Execute queued telegraph first!
    if (enemy.telegraph) {
      const tel = enemy.telegraph;
      enemy.telegraph = null;

      const focusPt = tel.tiles[0] ?? { x: state.hero.x, y: state.hero.y };
      pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: focusPt.x,
        y: focusPt.y,
        color: tel.element === 'fire' ? '#ef5b25' : tel.element === 'lightning' ? '#facc15' : '#ef4444',
        element: tel.element,
        actor: 'enemy',
        actorId: enemy.id,
      });

      for (const pt of tel.tiles) {
        pushVisual(state, { kind: 'burst', x: pt.x, y: pt.y, color: tel.element === 'fire' ? '#ef5b25' : '#facc15', element: tel.element });
        if (tel.element === 'fire' || tel.element === 'lightning') {
          applyElementToTile(state.tiles, pt.x, pt.y, tel.element);
        }
        if (state.hero.x === pt.x && state.hero.y === pt.y) {
          damageHero(state, tel.damage, tel.element, enemy.name, activeChicken, rng);
        }
        if (state.companion && state.companion.hp > 0 && state.companion.x === pt.x && state.companion.y === pt.y) {
          damageCompanion(state, Math.round(tel.damage * 0.7), tel.element, enemy.name, activeChicken);
        }
      }
      enemy.cooldown = enemy.isBoss ? 2 : 3;
      continue;
    }

    // Only act if player is within detection range (9 tiles) or enemy is visible
    const distToHero = Math.hypot(state.hero.x - enemy.x, state.hero.y - enemy.y);
    if (distToHero > 9 && !state.tiles[enemy.y][enemy.x].visible) continue;

    const adjHero = Math.max(Math.abs(state.hero.x - enemy.x), Math.abs(state.hero.y - enemy.y)) <= 1;

    // Archetype 1: Basalt Golem — Heavy Armored Charger with 1-turn 3x3 Slam Telegraph
    if (enemy.archetype === 'basalt_golem') {
      if (adjHero && enemy.cooldown === 0) {
        const slamTiles: Point[] = [];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = enemy.x + dx;
            const ny = enemy.y + dy;
            if ((dx !== 0 || dy !== 0) && inBounds(state.tiles, nx, ny) && state.tiles[ny][nx].terrain !== 'wall') {
              slamTiles.push({ x: nx, y: ny });
            }
          }
        }
        enemy.telegraph = {
          kind: 'slam',
          tiles: slamTiles,
          element: 'physical',
          damage: Math.round(enemy.atk * 1.45),
        };
        pushLog(state, `${enemy.name} raises its stone fists! Step out of the red slam zone!`, 'danger');
        continue;
      }
      // Slow move every turn toward hero
      const step = stepTowards(state, enemy, state.hero, occupied);
      if (step) {
        occupied.delete(`${enemy.x},${enemy.y}`);
        enemy.x = step.x;
        enemy.y = step.y;
        occupied.add(`${enemy.x},${enemy.y}`);
      }
      continue;
    }

    // Archetype 2: Cinder Cultist — Ranged Kiter that maintains distance and telegraphs Firebolt
    if (enemy.archetype === 'cinder_cultist') {
      if (distToHero <= 5.5 && enemy.cooldown === 0 && state.tiles[enemy.y][enemy.x].visible) {
        // Telegraph a 2-tile splash centered on hero's current spot
        enemy.telegraph = {
          kind: 'firebolt',
          tiles: [{ x: state.hero.x, y: state.hero.y }],
          element: 'fire',
          damage: Math.round(enemy.atk * 1.25),
        };
        pushLog(state, `${enemy.name} channels a Cinder Bolt at your tile!`, 'danger');
        continue;
      }
      if (distToHero < 2.6) {
        // Kite away from hero
        const away: Point = { x: enemy.x + Math.sign(enemy.x - state.hero.x), y: enemy.y + Math.sign(enemy.y - state.hero.y) };
        const step = stepTowards(state, enemy, away, occupied);
        if (step) {
          occupied.delete(`${enemy.x},${enemy.y}`);
          enemy.x = step.x;
          enemy.y = step.y;
          occupied.add(`${enemy.x},${enemy.y}`);
          continue;
        }
      }
      if (distToHero > 4.5) {
        const step = stepTowards(state, enemy, state.hero, occupied);
        if (step) {
          occupied.delete(`${enemy.x},${enemy.y}`);
          enemy.x = step.x;
          enemy.y = step.y;
          occupied.add(`${enemy.x},${enemy.y}`);
        }
      }
      continue;
    }

    // Archetype 3: Voltaic Wisp — Flanker/Orbiter that darts and telegraphs shock arcs
    if (enemy.archetype === 'voltaic_wisp') {
      if (distToHero <= 3.5 && enemy.cooldown === 0 && state.tiles[enemy.y][enemy.x].visible) {
        enemy.telegraph = {
          kind: 'shock_arc',
          tiles: [
            { x: state.hero.x, y: state.hero.y },
            ...(inBounds(state.tiles, state.hero.x + 1, state.hero.y) && state.tiles[state.hero.y][state.hero.x + 1].terrain !== 'wall'
              ? [{ x: state.hero.x + 1, y: state.hero.y }]
              : []),
          ],
          element: 'lightning',
          damage: Math.round(enemy.atk * 1.15),
        };
        continue;
      }
      // Orbit/flank step
      const flankTarget = {
        x: state.hero.x + (rng.chance(0.5) ? 2 : -2),
        y: state.hero.y + (rng.chance(0.5) ? 1 : -1),
      };
      const step = stepTowards(state, enemy, flankTarget, occupied);
      if (step) {
        occupied.delete(`${enemy.x},${enemy.y}`);
        enemy.x = step.x;
        enemy.y = step.y;
        occupied.add(`${enemy.x},${enemy.y}`);
      }
      continue;
    }

    // Archetype 4: Obsidian Warden (Boss) — Multi-tile Elemental Cross Telegraph + Heavy Melee
    if (enemy.archetype === 'obsidian_warden') {
      if (distToHero <= 5 && enemy.cooldown === 0) {
        const cross: Point[] = [];
        for (let r = -2; r <= 2; r++) {
          const p1 = { x: state.hero.x + r, y: state.hero.y };
          const p2 = { x: state.hero.x, y: state.hero.y + r };
          for (const p of [p1, p2]) {
            if (inBounds(state.tiles, p.x, p.y) && state.tiles[p.y][p.x].terrain !== 'wall') {
              if (!cross.some((c) => c.x === p.x && c.y === p.y)) cross.push(p);
            }
          }
        }
        enemy.telegraph = {
          kind: 'nova',
          tiles: cross,
          element: 'fire',
          damage: Math.round(enemy.atk * 1.35),
        };
        pushLog(state, `${enemy.name} ignites a Ruin Cross! Evade the telegraphed tiles!`, 'danger');
        continue;
      }
    }

    const adjComp =
      state.companion &&
      state.companion.hp > 0 &&
      Math.max(Math.abs(state.companion.x - enemy.x), Math.abs(state.companion.y - enemy.y)) <= 1;

    if (adjHero && concurrentAttackers < maxConcurrentAttackers) {
      concurrentAttackers += 1;
      pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: state.hero.x,
        y: state.hero.y,
        color: '#ef4444',
        actor: 'enemy',
        actorId: enemy.id,
      });
      damageHero(state, enemy.atk, 'physical', enemy.name, activeChicken, rng);
    } else if (adjComp && concurrentAttackers < maxConcurrentAttackers) {
      concurrentAttackers += 1;
      pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: state.companion!.x,
        y: state.companion!.y,
        color: '#fb7185',
        actor: 'enemy',
        actorId: enemy.id,
      });
      damageCompanion(state, Math.round(enemy.atk * 0.8), 'physical', enemy.name, activeChicken);
    } else if (!adjHero) {
      const step = stepTowards(state, enemy, state.hero, occupied);
      if (step) {
        occupied.delete(`${enemy.x},${enemy.y}`);
        enemy.x = step.x;
        enemy.y = step.y;
        occupied.add(`${enemy.x},${enemy.y}`);
      }
    }
  }
}

function finishTurn(
  state: GameState,
  activeChicken: Chicken | null,
  flock: Chicken[],
  rng: ReturnType<typeof createRng>,
  baseSound: TurnOutcome['soundCue'],
  triggeredCombo: boolean
): TurnOutcome {
  // Prune dead enemies
  state.enemies = state.enemies.filter((e) => e.hp > 0);

  const occupied = new Set<string>();
  occupied.add(`${state.hero.x},${state.hero.y}`);
  if (state.companion && state.companion.hp > 0) occupied.add(`${state.companion.x},${state.companion.y}`);
  for (const e of state.enemies) occupied.add(`${e.x},${e.y}`);

  // Companion acts
  if (state.companion && state.companion.abilityCooldown > 0) {
    state.companion.abilityCooldown -= 1;
  }
  runCompanionTurn(state, activeChicken, rng, occupied);
  state.enemies = state.enemies.filter((e) => e.hp > 0);

  // Enemies act
  const hpBefore = state.hero.hp;
  runEnemyTurns(state, activeChicken, rng, occupied);
  state.enemies = state.enemies.filter((e) => e.hp > 0);

  const heroTile = state.tiles[state.hero.y][state.hero.x];
  if (!state.isDead) {
    if (heroTile.surface === 'fire') {
      damageHero(state, 6, 'fire', 'Burning Floor', activeChicken, rng);
    } else if (heroTile.surface === 'toxic_gas') {
      damageHero(state, 5, 'poison', 'Toxic Gas', activeChicken, rng);
    } else if (heroTile.surface === 'electrified_water') {
      damageHero(state, 7, 'lightning', 'Electrified Water', activeChicken, rng);
    }
  }

  if (state.companion && state.companion.hp > 0 && !state.isDead) {
    const compTile = state.tiles[state.companion.y]?.[state.companion.x];
    if (compTile?.surface === 'fire') {
      damageCompanion(state, 5, 'fire', 'Burning Floor', activeChicken);
    } else if (compTile?.surface === 'toxic_gas') {
      damageCompanion(state, 4, 'poison', 'Toxic Gas', activeChicken);
    } else if (compTile?.surface === 'electrified_water') {
      damageCompanion(state, 6, 'lightning', 'Electrified Water', activeChicken);
    }
  }

  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    const et = state.tiles[e.y][e.x];
    if (et.surface === 'fire') damageEnemy(state, e, 6, 'fire', activeChicken, rng, false);
    else if (et.surface === 'toxic_gas') damageEnemy(state, e, 5, 'poison', activeChicken, rng, false);
    else if (et.surface === 'electrified_water') damageEnemy(state, e, 8, 'lightning', activeChicken, rng, false);
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);

  if (!state.isDead && flock.length > 0) {
    applyUnequippedRecoveryInPlace(state, flock, 2);
  }

  tickEnvironmentSurfaces(state.tiles);
  const skillMods = computeSkillModifiers(state.hero.unlockedSkills);
  state.hero.mp = Math.min(state.hero.maxMp, state.hero.mp + 2 + skillMods.manaRegenBonus);
  for (const k of Object.keys(state.hero.spellCooldowns) as SpellId[]) {
    if (state.hero.spellCooldowns[k] > 0) state.hero.spellCooldowns[k] -= 1;
  }

  // Passive Coop Resource Production Cycle (every 6 turns)
  let producedResources: Partial<CoopResources> | null = null;
  state.resourceCycleCounter += 1;
  if (state.resourceCycleCounter >= 6 && activeChicken && !state.isDead) {
    state.resourceCycleCounter = 0;
    const mult = skillMods.coopYieldMult;
    producedResources = {
      grain: Math.round(activeChicken.stats.grainPerCycle * mult),
      arcaneFeathers: Math.round(activeChicken.stats.feathersPerCycle * mult),
      vitalityYolks: Math.round(activeChicken.stats.yolkPerCycle * mult),
      mutagenSpores: activeChicken.stats.sporesPerCycle,
    };
    const parts: string[] = [];
    if (producedResources.grain) parts.push(`+${producedResources.grain} Grain`);
    if (producedResources.arcaneFeathers) parts.push(`+${producedResources.arcaneFeathers} Feathers`);
    if (producedResources.vitalityYolks) parts.push(`+${producedResources.vitalityYolks} Yolks`);
    if (producedResources.mutagenSpores) parts.push(`+${producedResources.mutagenSpores} Spores`);
    if (parts.length > 0) {
      pushLog(state, `Coop Harvest (${activeChicken.name}): ${parts.join(', ')}.`, 'breed');
    }
  }

  state.turn += 1;
  computeVisibility(state);

  let soundCue = baseSound;
  if (state.isDead) soundCue = 'death';
  else if (state.hero.hp < hpBefore && soundCue !== 'combo') soundCue = 'hurt';

  return {
    state,
    producedResources,
    mutagenFound: 0,
    triggeredCombo,
    soundCue,
  };
}
