import {
  Chicken,
  CombatLogEntry,
  ElementType,
  Enemy,
  EnemyAiPosture,
  EnemyMoveKind,
  GameState,
  Point,
  SurfaceType,
  VisualEvent,
} from './types';
import { applyElementToTile, inBounds } from './elements';
import { createRng } from './rng';

export interface EnemyTurnHooks {
  damageEnemy: (
    state: GameState,
    enemy: Enemy,
    rawDamage: number,
    element: ElementType,
    activeChicken: Chicken | null,
    rng: ReturnType<typeof createRng>,
    allowCrit?: boolean
  ) => number;
  damageHero: (
    state: GameState,
    rawDamage: number,
    element: ElementType,
    sourceName: string,
    activeChicken: Chicken | null,
    rng: ReturnType<typeof createRng>
  ) => void;
  damageCompanion: (
    state: GameState,
    rawDamage: number,
    element: ElementType,
    sourceName: string,
    activeChicken: Chicken | null
  ) => void;
  pushLog: (state: GameState, text: string, tone?: CombatLogEntry['tone']) => void;
  pushVisual: (state: GameState, ev: Omit<VisualEvent, 'id'>) => void;
}

export interface EvaluatedMove {
  move: EnemyMoveKind | null;
  score: number;
  posture: EnemyAiPosture;
  intentLabel: string;
}

const NEIGHBOR_DIRS: Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

export function hasLineOfSight(state: GameState, from: Point, to: Point): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= 1.5) return true;
  const steps = Math.max(2, Math.ceil(dist * 2.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tx = Math.round(from.x + dx * t);
    const ty = Math.round(from.y + dy * t);
    if (!inBounds(state.tiles, tx, ty)) return false;
    const tile = state.tiles[ty][tx];
    if (tile.terrain === 'wall') return false;
    if (tile.surface === 'steam' && i > 2 && (tx !== to.x || ty !== to.y)) return false;
  }
  return true;
}

export function getSurfaceStepCost(surface: SurfaceType, enemy: Enemy): number {
  switch (surface) {
    case 'fire':
      return enemy.archetype === 'obsidian_warden' || enemy.archetype === 'basalt_golem' ? 4.5 : 14;
    case 'electrified_water':
      return enemy.archetype === 'voltaic_wisp' ? 1.5 : 15;
    case 'toxic_gas':
      return enemy.archetype === 'mire_stalker' ? 2.2 : 11;
    case 'oil':
      return enemy.status.burning > 0 ? 16 : 1.6;
    case 'bramble':
      return enemy.archetype === 'mire_stalker' ? 0.85 : 1.5;
    case 'grass':
      return enemy.archetype === 'mire_stalker' ? 0.8 : 1.0;
    case 'water':
      return enemy.archetype === 'voltaic_wisp' || enemy.archetype === 'mire_stalker' ? 0.9 : 1.25;
    case 'ice':
      return 1.2;
    case 'steam':
      return 1.4;
    default:
      return 1.0;
  }
}

/**
 * Computes a hazard-aware Dijkstra distance field outward from `goal` (bounded radius)
 * so enemies naturally route around burning flames, electrified pools, and poison clouds
 * whenever a safer corridor or chamber path exists.
 */
function computeTacticalDistanceMap(
  state: GameState,
  goal: Point,
  enemy: Enemy,
  maxRadius = 12
): Float32Array {
  const w = state.width;
  const h = state.height;
  const distMap = new Float32Array(w * h);
  distMap.fill(1e6);

  if (!inBounds(state.tiles, goal.x, goal.y)) return distMap;
  const queue: Array<{ x: number; y: number; cost: number }> = [{ x: goal.x, y: goal.y, cost: 0 }];
  distMap[goal.y * w + goal.x] = 0;

  while (queue.length > 0) {
    // Pop lowest-cost node (small bounded frontier <= ~140 tiles)
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[bestIdx].cost) bestIdx = i;
    }
    const cur = queue[bestIdx];
    queue[bestIdx] = queue[queue.length - 1];
    queue.pop();

    if (cur.cost > distMap[cur.y * w + cur.x] + 0.001) continue;
    if (Math.hypot(cur.x - goal.x, cur.y - goal.y) > maxRadius) continue;

    for (const dir of NEIGHBOR_DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!inBounds(state.tiles, nx, ny)) continue;
      const tile = state.tiles[ny][nx];
      if (tile.terrain === 'wall') continue;

      const stepLen = dir.x !== 0 && dir.y !== 0 ? 1.38 : 1.0;
      const hazardCost = getSurfaceStepCost(tile.surface, enemy);
      const nextCost = cur.cost + stepLen * hazardCost;
      const idx = ny * w + nx;
      if (nextCost + 0.01 < distMap[idx]) {
        distMap[idx] = nextCost;
        queue.push({ x: nx, y: ny, cost: nextCost });
      }
    }
  }
  return distMap;
}

/**
 * Selects the optimal next grid tile for `enemy` given its tactical posture:
 * - `'engage'` / `'enraged'` / `'fortify'`: closes distance along hazard-safe Dijkstra gradient.
 * - `'flank'`: encircles the target while penalizing tiles crowded by other allies.
 * - `'kite'`: maintains an optimal ranged band `[minRange, maxRange]` with line-of-sight.
 */
export function chooseTacticalStep(
  state: GameState,
  enemy: Enemy,
  occupied: Set<string>,
  options: {
    posture: EnemyAiPosture;
    target?: Point;
    idealMinDist?: number;
    idealMaxDist?: number;
  }
): Point | null {
  const goal = options.target ?? { x: state.hero.x, y: state.hero.y };
  const distMap = computeTacticalDistanceMap(state, goal, enemy, 13);
  const w = state.width;

  let bestTile: Point | null = null;
  let bestScore = -1e9;

  for (const dir of NEIGHBOR_DIRS) {
    const nx = enemy.x + dir.x;
    const ny = enemy.y + dir.y;
    if (!inBounds(state.tiles, nx, ny)) continue;
    const tile = state.tiles[ny][nx];
    if (tile.terrain === 'wall') continue;
    if (occupied.has(`${nx},${ny}`)) continue;

    const euclid = Math.hypot(nx - goal.x, ny - goal.y);
    const hazardPenalty = (getSurfaceStepCost(tile.surface, enemy) - 1) * 4.5;
    let score = -hazardPenalty;

    // Count allied crowding around candidate tile so packs spread and flank
    let adjacentAllies = 0;
    for (const other of state.enemies) {
      if (other.id === enemy.id || other.hp <= 0) continue;
      if (Math.max(Math.abs(other.x - nx), Math.abs(other.y - ny)) <= 1) {
        adjacentAllies += 1;
      }
    }

    if (options.posture === 'kite') {
      const minD = options.idealMinDist ?? 2.8;
      const maxD = options.idealMaxDist ?? 5.0;
      if (euclid < minD) {
        score += (euclid - minD) * 7.5; // Retreat strongly from melee threat
      } else if (euclid > maxD) {
        score -= (euclid - maxD) * 5.0; // Step closer into spell range
      } else {
        score += 6.0 - Math.abs(euclid - (minD + maxD) * 0.5);
      }
      if (hasLineOfSight(state, { x: nx, y: ny }, goal)) {
        score += 4.5;
      }
      score -= adjacentAllies * 1.4;
    } else if (options.posture === 'flank') {
      const pathCost = distMap[ny * w + nx];
      score -= Math.min(80, pathCost) * 2.2;
      score -= adjacentAllies * 3.8; // Strongly prefer uncrowded flanking arcs
      // Prefer diagonal / side angles relative to hero's facing
      if (nx !== goal.x && ny !== goal.y) score += 0.9;
    } else {
      // 'engage', 'enraged', 'fortify', 'stalk'
      const pathCost = distMap[ny * w + nx];
      score -= Math.min(80, pathCost) * 2.8;
      score -= adjacentAllies * 1.5;
      // Tie-breaker toward Euclidean closeness
      score -= euclid * 0.35;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTile = { x: nx, y: ny };
    }
  }

  // Do not voluntarily step onto lethal hazards unless already standing on one or enraged
  if (bestTile) {
    const curSurface = state.tiles[enemy.y][enemy.x].surface;
    const nextSurface = state.tiles[bestTile.y][bestTile.x].surface;
    const nextIsLethal =
      nextSurface === 'fire' || nextSurface === 'electrified_water' || nextSurface === 'toxic_gas';
    const curIsLethal =
      curSurface === 'fire' || curSurface === 'electrified_water' || curSurface === 'toxic_gas';
    if (nextIsLethal && !curIsLethal && enemy.aiPosture !== 'enraged') {
      return null;
    }
  }

  return bestTile;
}

function getMoveCooldown(enemy: Enemy, move: EnemyMoveKind): number {
  return enemy.abilityCooldowns?.[move] ?? 0;
}

function setMoveCooldown(enemy: Enemy, move: EnemyMoveKind, turns: number): void {
  if (!enemy.abilityCooldowns) enemy.abilityCooldowns = {};
  enemy.abilityCooldowns[move] = turns;
}

function isFlammableSurface(s: SurfaceType): boolean {
  return s === 'oil' || s === 'grass' || s === 'bramble' || s === 'toxic_gas';
}

function isConductiveSurface(s: SurfaceType): boolean {
  return s === 'water' || s === 'steam' || s === 'electrified_water';
}

/**
 * Pure utility-scoring AI brain: inspects battlefield state, surface hazards, HP ratio,
 * companion proximity, line-of-sight, and per-move cooldowns to pick the smartest move
 * and tactical posture for any enemy archetype.
 */
export function evaluateBestEnemyMove(state: GameState, enemy: Enemy): EvaluatedMove {
  const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
  const hero = state.hero;
  const distToHero = Math.hypot(hero.x - enemy.x, hero.y - enemy.y);
  const chebHero = Math.max(Math.abs(hero.x - enemy.x), Math.abs(hero.y - enemy.y));
  const adjHero = chebHero <= 1;
  const comp = state.companion && state.companion.hp > 0 ? state.companion : null;
  const adjComp = comp ? Math.max(Math.abs(comp.x - enemy.x), Math.abs(comp.y - enemy.y)) <= 1 : false;
  const hasLos = hasLineOfSight(state, enemy, hero);
  const heroSurface = state.tiles[hero.y]?.[hero.x]?.surface ?? 'none';

  // Count nearby flammable / conductive tiles around hero (3x3)
  let heroNearFlammable = isFlammableSurface(heroSurface);
  let heroNearConductive = isConductiveSurface(heroSurface);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const s = state.tiles[hero.y + dy]?.[hero.x + dx]?.surface;
      if (!s) continue;
      if (isFlammableSurface(s)) heroNearFlammable = true;
      if (isConductiveSurface(s)) heroNearConductive = true;
    }
  }

  const candidates: Array<{
    move: EnemyMoveKind;
    score: number;
    posture: EnemyAiPosture;
    intent: string;
  }> = [];

  const pushCandidate = (
    move: EnemyMoveKind,
    baseScore: number,
    posture: EnemyAiPosture,
    intent: string
  ) => {
    if (getMoveCooldown(enemy, move) > 0) return;
    // Slight variety penalty if enemy just used this exact move last turn
    const repeatPenalty = enemy.lastMove === move ? 14 : 0;
    candidates.push({ move, score: baseScore - repeatPenalty, posture, intent });
  };

  if (enemy.archetype === 'mire_stalker') {
    // 1. Raking Pounce: gap-closing leap when 2-3 tiles away with open landing tile
    if (!adjHero && distToHero >= 1.8 && distToHero <= 3.2 && hasLos) {
      const hasLanding = findAdjacentOpenTile(state, hero, enemy) !== null;
      if (hasLanding) {
        pushCandidate('raking_pounce', 84, 'flank', 'Coiling to Pounce');
      }
    }
    // 2. Venom Spit: ranged acid glob when mid-range or kiting
    if (!adjHero && distToHero >= 2.0 && distToHero <= 4.8 && hasLos) {
      const poisonBonus = hero.status.poisoned === 0 ? 14 : 0;
      pushCandidate('venom_spit', 72 + poisonBonus, 'flank', 'Brewing Venom Spit');
    }
    // 3. Tail Whip: 360-degree sweep hitting both hero & companion when surrounded
    if (adjHero || adjComp) {
      const multiTargetBonus = adjHero && adjComp ? 32 : 0;
      pushCandidate('tail_whip', 62 + multiTargetBonus, 'engage', 'Lashing Barbed Tail');
    }
    // 4. Savage Bite: vicious fang strike (bonus utility vs poisoned/oiled prey)
    if (adjHero || adjComp) {
      const preyBonus = hero.status.poisoned > 0 || hero.status.oiled > 0 ? 22 : 0;
      pushCandidate('savage_bite', 68 + preyBonus, 'engage', 'Snapping Fangs');
    }
  } else if (enemy.archetype === 'cinder_cultist') {
    // 1. Pitch Vial: alchemical setup — coats dry hero in flammable oil so Cinder Bolt detonates!
    if (
      distToHero >= 1.8 &&
      distToHero <= 5.6 &&
      hasLos &&
      !heroNearFlammable &&
      hero.status.oiled === 0
    ) {
      pushCandidate('pitch_vial', 88, 'kite', 'Readying Pitch Vial');
    }
    // 2. Cinder Bolt: telegraphed pyromantic cross — massive utility spike when hero is oiled or on grass/oil!
    if (distToHero <= 6.0 && hasLos && enemy.cooldown === 0) {
      const comboSpike = heroNearFlammable || hero.status.oiled > 0 ? 38 : 0;
      pushCandidate('cinder_bolt', 74 + comboSpike, 'kite', 'Channeling Cinder Bolt');
    }
    // 3. Immolation Ward: defensive flame barrier + retreat when pressured in melee or wounded
    if (adjHero || (hpRatio < 0.58 && enemy.status.shield === 0)) {
      pushCandidate('immolation_ward', adjHero ? 86 : 76, 'fortify', 'Weaving Flame Ward');
    }
    // 4. Ritual Dagger: scorching sacrificial melee fallback when cornered
    if (adjHero || adjComp) {
      pushCandidate('ritual_dagger', 58, 'kite', 'Brandishing Ritual Dagger');
    }
  } else if (enemy.archetype === 'basalt_golem') {
    // 1. Seismic Slam: 3x3 crushing shockwave telegraph when adjacent
    if (adjHero && enemy.cooldown === 0) {
      pushCandidate('seismic_slam', 90, 'engage', 'Raising Siege Fists');
    }
    // 2. Fissure Wave: directional tectonic line telegraph at 2-5 tile range
    if (!adjHero && distToHero >= 1.8 && distToHero <= 5.2 && hasLos && enemy.cooldown === 0) {
      const comboBonus = heroNearFlammable ? 16 : 0;
      pushCandidate('fissure_wave', 80 + comboBonus, 'engage', 'Sundering Fissure');
    }
    // 3. Magma Hurl: molten boulder throw at range leaving burning slag
    if (!adjHero && distToHero >= 2.4 && distToHero <= 5.8 && hasLos) {
      pushCandidate('magma_hurl', 74, 'engage', 'Hefting Magma Boulder');
    }
    // 4. Stone Bulwark: tectonic armor fortification + heavy fist crush
    if ((hpRatio < 0.72 && enemy.status.shield === 0) || adjHero || adjComp) {
      const shieldNeed = hpRatio < 0.72 && enemy.status.shield === 0 ? 24 : 0;
      pushCandidate('stone_bulwark', 64 + shieldNeed, 'fortify', 'Hardening Basalt Plates');
    }
  } else if (enemy.archetype === 'voltaic_wisp') {
    // 1. Phase Blink: astral teleport away when cornered in melee or low HP
    if (adjHero && hpRatio < 0.75) {
      const blinkSpot = findBlinkDestination(state, enemy, hero);
      if (blinkSpot) {
        pushCandidate('phase_blink', 89, 'kite', 'Phasing Astral Locus');
      }
    }
    // 2. Arc Lance: forked lightning telegraph — huge utility spike when hero is on water or steam!
    if (distToHero <= 4.8 && hasLos && enemy.cooldown === 0) {
      const waterSpike = heroNearConductive ? 36 : 0;
      pushCandidate('arc_lance', 76 + waterSpike, 'flank', 'Converging Arc Lance');
    }
    // 3. Static Discharge: instant AoE storm pulse within Chebyshev <= 2 (electrifies nearby water)
    if (chebHero <= 2 || adjComp) {
      const conductBonus = heroNearConductive ? 22 : 0;
      pushCandidate('static_discharge', 72 + conductBonus, 'flank', 'Overloading Storm Core');
    }
  } else {
    // obsidian_warden (Boss — enters 'enraged' below 55% HP!)
    const isEnraged = hpRatio <= 0.55;
    const bossPosture: EnemyAiPosture = isEnraged ? 'enraged' : 'engage';

    // 1. Ruin Cross: 5x5 cardinal cross (plus diagonal X when enraged!)
    if (distToHero <= 6.0 && enemy.cooldown === 0) {
      pushCandidate(
        'ruin_cross',
        isEnraged ? 96 : 88,
        bossPosture,
        isEnraged ? 'Cataclysmic Ruin Star' : 'Igniting Ruin Cross'
      );
    }
    // 2. Dread Command: Obsidian Aegis + rally nearby minions when damaged
    if (hpRatio < 0.7 && enemy.status.shield === 0) {
      pushCandidate('dread_command', 85, isEnraged ? 'enraged' : 'fortify', 'Invoking Dread Aegis');
    }
    // 3. Hellfire Volley: hurls molten pitch-and-flame orbs at mid-range
    if (!adjHero && distToHero >= 2.0 && distToHero <= 6.2 && hasLos) {
      pushCandidate('hellfire_volley', 81, bossPosture, 'Launching Hellfire Volley');
    }
    // 4. Abyssal Cleave: wide sweeping greatsword arc hitting hero & companion
    if (adjHero || adjComp) {
      pushCandidate('abyssal_cleave', isEnraged ? 86 : 78, bossPosture, 'Cleaving Obsidian Blade');
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length > 0 && candidates[0].score > 0) {
    const win = candidates[0];
    return {
      move: win.move,
      score: win.score,
      posture: win.posture,
      intentLabel: win.intent,
    };
  }

  // Default movement posture when no immediate attack is in range
  let fallbackPosture: EnemyAiPosture = 'engage';
  let fallbackIntent = 'Advancing';
  if (enemy.archetype === 'obsidian_warden' && hpRatio <= 0.55) {
    fallbackPosture = 'enraged';
    fallbackIntent = 'Relentless Pursuit';
  } else if (enemy.archetype === 'cinder_cultist') {
    fallbackPosture = 'kite';
    fallbackIntent = distToHero < 2.8 ? 'Kiting Back' : 'Positioning Sightline';
  } else if (enemy.archetype === 'voltaic_wisp' || enemy.archetype === 'mire_stalker') {
    fallbackPosture = 'flank';
    fallbackIntent = 'Flanking Prey';
  } else if (enemy.archetype === 'basalt_golem') {
    fallbackPosture = 'engage';
    fallbackIntent = 'Marching Forward';
  }

  return {
    move: null,
    score: 0,
    posture: fallbackPosture,
    intentLabel: fallbackIntent,
  };
}

function findAdjacentOpenTile(
  state: GameState,
  target: Point,
  mover: Point,
  occupied?: Set<string>
): Point | null {
  let best: Point | null = null;
  let bestDist = 1e9;
  for (const d of NEIGHBOR_DIRS) {
    const nx = target.x + d.x;
    const ny = target.y + d.y;
    if (!inBounds(state.tiles, nx, ny)) continue;
    const t = state.tiles[ny][nx];
    if (t.terrain === 'wall') continue;
    if (t.surface === 'fire' || t.surface === 'electrified_water') continue;
    if (occupied && occupied.has(`${nx},${ny}`)) continue;
    if (!occupied) {
      const blocked =
        (state.hero.x === nx && state.hero.y === ny) ||
        (state.companion && state.companion.hp > 0 && state.companion.x === nx && state.companion.y === ny) ||
        state.enemies.some((e) => e.hp > 0 && e.x === nx && e.y === ny);
      if (blocked) continue;
    }
    const dist = Math.hypot(nx - mover.x, ny - mover.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = { x: nx, y: ny };
    }
  }
  return best;
}

function findBlinkDestination(
  state: GameState,
  enemy: Enemy,
  hero: Point,
  occupied?: Set<string>
): Point | null {
  let best: Point | null = null;
  let bestScore = -1e9;
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (!inBounds(state.tiles, nx, ny)) continue;
      const tile = state.tiles[ny][nx];
      if (tile.terrain === 'wall') continue;
      if (tile.surface === 'fire' || tile.surface === 'toxic_gas') continue;
      const isOccupied = occupied
        ? occupied.has(`${nx},${ny}`)
        : (state.hero.x === nx && state.hero.y === ny) ||
          (state.companion && state.companion.hp > 0 && state.companion.x === nx && state.companion.y === ny) ||
          state.enemies.some((e) => e.hp > 0 && e.x === nx && e.y === ny);
      if (isOccupied) continue;

      const dHero = Math.hypot(nx - hero.x, ny - hero.y);
      if (dHero < 2.6 || dHero > 4.6) continue;
      if (!hasLineOfSight(state, { x: nx, y: ny }, hero)) continue;
      const score = 10 - Math.abs(dHero - 3.5) + (tile.surface === 'water' ? 2 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { x: nx, y: ny };
      }
    }
  }
  return best;
}

function applyEnemyTileElement(
  state: GameState,
  x: number,
  y: number,
  element: ElementType,
  sourceName: string,
  activeChicken: Chicken | null,
  rng: ReturnType<typeof createRng>,
  hooks: EnemyTurnHooks,
  hitTracker: Set<string>
) {
  const reaction = applyElementToTile(state.tiles, x, y, element);
  if (reaction.reactionName) {
    hooks.pushLog(state, `${sourceName} triggered ${reaction.reactionName}!`, 'danger');
    hooks.pushVisual(state, {
      kind: element === 'lightning' ? 'lightning_chain' : 'combo',
      x,
      y,
      text: reaction.reactionName,
      color: reaction.color,
      element: reaction.damageElement,
      chainTiles: reaction.affectedTiles,
    });
    const reactDmg = Math.max(6, Math.round(reaction.bonusDamage * 0.55));
    for (const pt of reaction.affectedTiles) {
      if (state.hero.x === pt.x && state.hero.y === pt.y && !hitTracker.has('hero')) {
        hitTracker.add('hero');
        hooks.damageHero(state, reactDmg, reaction.damageElement, `${sourceName}'s ${reaction.reactionName}`, activeChicken, rng);
      }
      if (
        state.companion &&
        state.companion.hp > 0 &&
        state.companion.x === pt.x &&
        state.companion.y === pt.y &&
        !hitTracker.has('comp')
      ) {
        hitTracker.add('comp');
        hooks.damageCompanion(state, Math.round(reactDmg * 0.7), reaction.damageElement, reaction.reactionName, activeChicken);
      }
    }
  }
}

export function runTacticalEnemyTurns(
  state: GameState,
  activeChicken: Chicken | null,
  rng: ReturnType<typeof createRng>,
  occupied: Set<string>,
  hooks: EnemyTurnHooks
): void {
  let concurrentDirectAttackers = 0;
  const maxConcurrentDirectAttackers = 3;

  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || state.isDead) continue;
    if (!enemy.abilityCooldowns) enemy.abilityCooldowns = {};

    // 1. Tick Status DoTs on Enemy
    if (enemy.status.burning > 0) {
      enemy.status.burning -= 1;
      hooks.damageEnemy(state, enemy, 5, 'fire', activeChicken, rng, false);
      if (enemy.hp <= 0) {
        occupied.delete(`${enemy.x},${enemy.y}`);
        continue;
      }
    }
    if (enemy.status.poisoned > 0) {
      enemy.status.poisoned -= 1;
      hooks.damageEnemy(state, enemy, 4, 'poison', activeChicken, rng, false);
      if (enemy.hp <= 0) {
        occupied.delete(`${enemy.x},${enemy.y}`);
        continue;
      }
    }
    if (enemy.status.shocked > 0) enemy.status.shocked -= 1;
    if (enemy.status.oiled > 0) enemy.status.oiled -= 1;

    // Tick per-ability cooldowns
    for (const k of Object.keys(enemy.abilityCooldowns) as EnemyMoveKind[]) {
      const cur = enemy.abilityCooldowns[k] ?? 0;
      if (cur > 0) enemy.abilityCooldowns[k] = cur - 1;
    }
    if (enemy.cooldown > 0) enemy.cooldown -= 1;

    if (enemy.status.frozen > 0) {
      enemy.status.frozen -= 1;
      enemy.telegraph = null;
      enemy.intentLabel = 'Frozen Solid';
      continue;
    }

    // 2. Resolve Queued Telegraph Attack!
    if (enemy.telegraph) {
      const tel = enemy.telegraph;
      enemy.telegraph = null;
      const moveKind = tel.moveId ?? 'seismic_slam';
      const moveTitle = tel.moveName ?? enemy.name;

      const focusPt = tel.tiles[0] ?? { x: state.hero.x, y: state.hero.y };
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: focusPt.x,
        y: focusPt.y,
        color:
          tel.element === 'fire'
            ? '#ef5b25'
            : tel.element === 'lightning'
              ? '#facc15'
              : '#ef4444',
        element: tel.element,
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: moveKind,
      });

      const reactionHitTracker = new Set<string>();
      for (const pt of tel.tiles) {
        hooks.pushVisual(state, {
          kind: 'burst',
          x: pt.x,
          y: pt.y,
          color:
            tel.element === 'fire'
              ? '#ef5b25'
              : tel.element === 'lightning'
                ? '#facc15'
                : '#f87171',
          element: tel.element,
        });
        if (tel.element === 'fire' || tel.element === 'lightning') {
          applyEnemyTileElement(
            state,
            pt.x,
            pt.y,
            tel.element,
            enemy.name,
            activeChicken,
            rng,
            hooks,
            reactionHitTracker
          );
        }
        if (state.hero.x === pt.x && state.hero.y === pt.y) {
          hooks.damageHero(state, tel.damage, tel.element, `${enemy.name} (${moveTitle})`, activeChicken, rng);
        }
        if (
          state.companion &&
          state.companion.hp > 0 &&
          state.companion.x === pt.x &&
          state.companion.y === pt.y
        ) {
          hooks.damageCompanion(
            state,
            Math.round(tel.damage * 0.72),
            tel.element,
            `${enemy.name} (${moveTitle})`,
            activeChicken
          );
        }
      }
      enemy.cooldown = enemy.isBoss ? 2 : 2;
      enemy.intentLabel = 'Recovering';
      continue;
    }

    // 3. Detection check (within 10 tiles or visible)
    const distToHero = Math.hypot(state.hero.x - enemy.x, state.hero.y - enemy.y);
    if (distToHero > 10 && !state.tiles[enemy.y][enemy.x].visible) {
      enemy.aiPosture = 'stalk';
      enemy.intentLabel = 'Lurking';
      continue;
    }

    // 4. Evaluate Best Tactical Move & Posture
    const plan = evaluateBestEnemyMove(state, enemy);
    enemy.aiPosture = plan.posture;
    enemy.intentLabel = plan.intentLabel;

    if (plan.move && concurrentDirectAttackers < maxConcurrentDirectAttackers) {
      const executed = executeEnemyMove(
        state,
        enemy,
        plan.move,
        activeChicken,
        rng,
        occupied,
        hooks
      );
      if (executed) {
        enemy.lastMove = plan.move;
        if (
          plan.move !== 'immolation_ward' &&
          plan.move !== 'stone_bulwark' &&
          plan.move !== 'phase_blink' &&
          plan.move !== 'dread_command' &&
          !enemy.telegraph
        ) {
          concurrentDirectAttackers += 1;
        }
        continue;
      }
    }

    // 5. Otherwise Reposition via Hazard-Aware Tactical Pathfinding
    const step = chooseTacticalStep(state, enemy, occupied, {
      posture: plan.posture,
      idealMinDist: enemy.archetype === 'cinder_cultist' ? 2.8 : 2.2,
      idealMaxDist: enemy.archetype === 'cinder_cultist' ? 5.0 : 4.2,
    });
    if (step) {
      occupied.delete(`${enemy.x},${enemy.y}`);
      enemy.x = step.x;
      enemy.y = step.y;
      occupied.add(`${enemy.x},${enemy.y}`);
    }
  }
}

function executeEnemyMove(
  state: GameState,
  enemy: Enemy,
  move: EnemyMoveKind,
  activeChicken: Chicken | null,
  rng: ReturnType<typeof createRng>,
  occupied: Set<string>,
  hooks: EnemyTurnHooks
): boolean {
  const hero = state.hero;
  const comp = state.companion && state.companion.hp > 0 ? state.companion : null;
  const adjHero = Math.max(Math.abs(hero.x - enemy.x), Math.abs(hero.y - enemy.y)) <= 1;
  const adjComp = comp ? Math.max(Math.abs(comp.x - enemy.x), Math.abs(comp.y - enemy.y)) <= 1 : false;

  switch (move) {
    // ================= MIRE STALKER =================
    case 'raking_pounce': {
      const landing = findAdjacentOpenTile(state, hero, enemy, occupied);
      if (!landing) return false;
      const oldX = enemy.x;
      const oldY = enemy.y;
      occupied.delete(`${oldX},${oldY}`);
      enemy.x = landing.x;
      enemy.y = landing.y;
      occupied.add(`${enemy.x},${enemy.y}`);
      setMoveCooldown(enemy, 'raking_pounce', 3);
      enemy.intentLabel = 'Raking Pounce!';

      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: oldX,
        fromY: oldY,
        x: hero.x,
        y: hero.y,
        color: '#4ade80',
        element: 'physical',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'raking_pounce',
      });
      hooks.pushLog(state, `${enemy.name} leaps through the dark with a Raking Pounce!`, 'danger');
      hooks.damageHero(state, Math.round(enemy.atk * 1.15), 'physical', `${enemy.name} (Raking Pounce)`, activeChicken, rng);
      return true;
    }

    case 'venom_spit': {
      setMoveCooldown(enemy, 'venom_spit', 3);
      enemy.intentLabel = 'Venom Spit!';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#4ade80',
        element: 'poison',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'venom_spit',
      });
      hooks.pushVisual(state, {
        kind: 'projectile',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#4ade80',
        element: 'poison',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'venom_spit',
      });
      hero.status.poisoned = Math.max(hero.status.poisoned, 2);
      if (state.tiles[hero.y][hero.x].surface === 'none') {
        applyElementToTile(state.tiles, hero.x, hero.y, 'poison');
      }
      hooks.pushLog(state, `${enemy.name} spits caustic venom, poisoning you!`, 'danger');
      hooks.damageHero(state, Math.max(3, Math.round(enemy.atk * 0.85)), 'poison', `${enemy.name} (Venom Spit)`, activeChicken, rng);
      return true;
    }

    case 'tail_whip': {
      setMoveCooldown(enemy, 'tail_whip', 2);
      enemy.intentLabel = 'Barbed Tail Whip!';
      const targetPt = adjHero ? hero : comp ?? hero;
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: targetPt.x,
        y: targetPt.y,
        color: '#86efac',
        element: 'poison',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'tail_whip',
      });
      hooks.pushLog(state, `${enemy.name} lashes out in a 360° Barbed Tail Whip!`, 'danger');
      if (adjHero) {
        hero.status.poisoned = Math.max(hero.status.poisoned, 2);
        hooks.damageHero(state, Math.round(enemy.atk * 0.95), 'physical', `${enemy.name} (Tail Whip)`, activeChicken, rng);
      }
      if (adjComp && comp) {
        comp.status.poisoned = Math.max(comp.status.poisoned, 2);
        hooks.damageCompanion(state, Math.round(enemy.atk * 0.85), 'physical', `${enemy.name} (Tail Whip)`, activeChicken);
      }
      return true;
    }

    case 'savage_bite': {
      setMoveCooldown(enemy, 'savage_bite', 0);
      enemy.intentLabel = 'Savage Bite!';
      const targetIsHero = adjHero || !adjComp;
      const tPt = targetIsHero ? hero : comp!;
      const bonusMult =
        targetIsHero && (hero.status.poisoned > 0 || hero.status.oiled > 0) ? 1.3 : 1.0;
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: tPt.x,
        y: tPt.y,
        color: '#ef4444',
        element: 'physical',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'savage_bite',
      });
      if (targetIsHero && adjHero) {
        hooks.damageHero(state, Math.round(enemy.atk * bonusMult), 'physical', `${enemy.name} (Savage Bite)`, activeChicken, rng);
      } else if (comp) {
        hooks.damageCompanion(state, Math.round(enemy.atk * 0.85), 'physical', `${enemy.name} (Savage Bite)`, activeChicken);
      }
      return true;
    }

    // ================= CINDER CULTIST =================
    case 'pitch_vial': {
      setMoveCooldown(enemy, 'pitch_vial', 4);
      enemy.intentLabel = 'Hurling Pitch Vial!';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#d97706',
        element: 'oil',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'pitch_vial',
      });
      hooks.pushVisual(state, {
        kind: 'projectile',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#d97706',
        element: 'oil',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'pitch_vial',
      });
      const oilPts: Point[] = [
        { x: hero.x, y: hero.y },
        { x: hero.x + 1, y: hero.y },
        { x: hero.x - 1, y: hero.y },
        { x: hero.x, y: hero.y + 1 },
        { x: hero.x, y: hero.y - 1 },
      ];
      for (const p of oilPts) {
        if (inBounds(state.tiles, p.x, p.y) && state.tiles[p.y][p.x].terrain !== 'wall') {
          applyElementToTile(state.tiles, p.x, p.y, 'oil');
        }
      }
      hero.status.oiled = Math.max(hero.status.oiled, 3);
      hooks.pushLog(
        state,
        `${enemy.name} shatters an Alchemical Pitch Vial at your feet — step off the oil before fire hits!`,
        'danger'
      );
      return true;
    }

    case 'cinder_bolt': {
      setMoveCooldown(enemy, 'cinder_bolt', 2);
      const boltTiles: Point[] = [{ x: hero.x, y: hero.y }];
      for (const [ox, oy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = hero.x + ox;
        const ny = hero.y + oy;
        if (inBounds(state.tiles, nx, ny) && state.tiles[ny][nx].terrain !== 'wall') {
          if (isFlammableSurface(state.tiles[ny][nx].surface) || boltTiles.length < 3) {
            boltTiles.push({ x: nx, y: ny });
          }
        }
      }
      enemy.telegraph = {
        kind: 'firebolt',
        moveId: 'cinder_bolt',
        moveName: 'Cinder Bolt',
        tiles: boltTiles,
        element: 'fire',
        damage: Math.round(enemy.atk * 1.3),
      };
      enemy.intentLabel = 'Charging Cinder Bolt';
      hooks.pushLog(state, `${enemy.name} channels a Cinder Bolt sigil beneath you!`, 'danger');
      return true;
    }

    case 'immolation_ward': {
      setMoveCooldown(enemy, 'immolation_ward', 4);
      enemy.status.shield = Math.min(28, enemy.status.shield + 12);
      enemy.intentLabel = 'Immolation Ward (+12 Shield)';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: enemy.x,
        y: enemy.y,
        color: '#fb923c',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'immolation_ward',
      });
      hooks.pushVisual(state, {
        kind: 'burst',
        x: enemy.x,
        y: enemy.y,
        color: '#f97316',
        element: 'fire',
      });
      // Scorch adjacent hero tile if in melee, then kite back
      if (adjHero) {
        applyElementToTile(state.tiles, hero.x, hero.y, 'fire');
        hooks.damageHero(state, Math.max(3, Math.round(enemy.atk * 0.65)), 'fire', `${enemy.name} (Immolation Ward)`, activeChicken, rng);
      }
      const retreat = chooseTacticalStep(state, enemy, occupied, {
        posture: 'kite',
        idealMinDist: 3.2,
        idealMaxDist: 5.2,
      });
      if (retreat) {
        occupied.delete(`${enemy.x},${enemy.y}`);
        enemy.x = retreat.x;
        enemy.y = retreat.y;
        occupied.add(`${enemy.x},${enemy.y}`);
      }
      hooks.pushLog(state, `${enemy.name} weaves an Immolation Ward (+12 Shield) and retreats!`, 'danger');
      return true;
    }

    case 'ritual_dagger': {
      setMoveCooldown(enemy, 'ritual_dagger', 1);
      enemy.intentLabel = 'Ritual Dagger!';
      const targetPt = adjHero ? hero : comp ?? hero;
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: targetPt.x,
        y: targetPt.y,
        color: '#f97316',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'ritual_dagger',
      });
      if (adjHero) {
        hooks.damageHero(state, enemy.atk, 'fire', `${enemy.name} (Ritual Dagger)`, activeChicken, rng);
      } else if (comp) {
        hooks.damageCompanion(state, Math.round(enemy.atk * 0.85), 'fire', `${enemy.name} (Ritual Dagger)`, activeChicken);
      }
      return true;
    }

    // ================= BASALT GOLEM =================
    case 'seismic_slam': {
      setMoveCooldown(enemy, 'seismic_slam', 3);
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
        moveId: 'seismic_slam',
        moveName: 'Seismic Slam',
        tiles: slamTiles,
        element: 'physical',
        damage: Math.round(enemy.atk * 1.45),
      };
      enemy.intentLabel = 'Charging Seismic Slam';
      hooks.pushLog(state, `${enemy.name} raises both siege gauntlets for a 3×3 Seismic Slam!`, 'danger');
      return true;
    }

    case 'fissure_wave': {
      setMoveCooldown(enemy, 'fissure_wave', 3);
      const lineTiles: Point[] = [];
      const dx = hero.x - enemy.x;
      const dy = hero.y - enemy.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / dist;
      const uy = dy / dist;
      for (let step = 1; step <= 4; step++) {
        const nx = Math.round(enemy.x + ux * step);
        const ny = Math.round(enemy.y + uy * step);
        if (!inBounds(state.tiles, nx, ny) || state.tiles[ny][nx].terrain === 'wall') break;
        if (!lineTiles.some((p) => p.x === nx && p.y === ny)) {
          lineTiles.push({ x: nx, y: ny });
        }
      }
      if (lineTiles.length === 0) return false;
      enemy.telegraph = {
        kind: 'fissure',
        moveId: 'fissure_wave',
        moveName: 'Tectonic Fissure',
        tiles: lineTiles,
        element: 'fire',
        damage: Math.round(enemy.atk * 1.3),
      };
      enemy.intentLabel = 'Sundering Fissure';
      hooks.pushLog(state, `${enemy.name} cracks a molten Tectonic Fissure toward you!`, 'danger');
      return true;
    }

    case 'magma_hurl': {
      setMoveCooldown(enemy, 'magma_hurl', 3);
      enemy.intentLabel = 'Magma Hurl!';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#ea580c',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'magma_hurl',
      });
      hooks.pushVisual(state, {
        kind: 'projectile',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#ea580c',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'magma_hurl',
      });
      applyEnemyTileElement(
        state,
        hero.x,
        hero.y,
        'fire',
        enemy.name,
        activeChicken,
        rng,
        hooks,
        new Set<string>()
      );
      hooks.pushLog(state, `${enemy.name} hurls a molten slag boulder!`, 'danger');
      hooks.damageHero(state, Math.round(enemy.atk * 0.95), 'fire', `${enemy.name} (Magma Hurl)`, activeChicken, rng);
      return true;
    }

    case 'stone_bulwark': {
      setMoveCooldown(enemy, 'stone_bulwark', 4);
      enemy.status.shield = Math.min(36, enemy.status.shield + 16);
      enemy.intentLabel = 'Stone Bulwark (+16 Shield)';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: adjHero ? hero.x : enemy.x,
        y: adjHero ? hero.y : enemy.y,
        color: '#fbbf24',
        element: 'physical',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'stone_bulwark',
      });
      if (adjHero) {
        hooks.damageHero(state, enemy.atk, 'physical', `${enemy.name} (Gauntlet Crush)`, activeChicken, rng);
      } else if (adjComp && comp) {
        hooks.damageCompanion(state, Math.round(enemy.atk * 0.85), 'physical', `${enemy.name} (Gauntlet Crush)`, activeChicken);
      } else {
        hooks.pushLog(state, `${enemy.name} interlocks its obsidian plates (+16 Shield)!`, 'danger');
      }
      return true;
    }

    // ================= VOLTAIC WISP =================
    case 'arc_lance': {
      setMoveCooldown(enemy, 'arc_lance', 2);
      const arcTiles: Point[] = [{ x: hero.x, y: hero.y }];
      const dx = Math.sign(hero.x - enemy.x);
      const dy = Math.sign(hero.y - enemy.y);
      for (const [ox, oy] of [
        [dx, dy],
        [-dy, dx],
        [dy, -dx],
      ]) {
        const nx = hero.x + ox;
        const ny = hero.y + oy;
        if (
          (ox !== 0 || oy !== 0) &&
          inBounds(state.tiles, nx, ny) &&
          state.tiles[ny][nx].terrain !== 'wall' &&
          arcTiles.length < 3
        ) {
          arcTiles.push({ x: nx, y: ny });
        }
      }
      enemy.telegraph = {
        kind: 'shock_arc',
        moveId: 'arc_lance',
        moveName: 'Arc Lance',
        tiles: arcTiles,
        element: 'lightning',
        damage: Math.round(enemy.atk * 1.25),
      };
      enemy.intentLabel = 'Focusing Arc Lance';
      hooks.pushLog(state, `${enemy.name} aligns its copper rings to fire an Arc Lance!`, 'danger');
      return true;
    }

    case 'static_discharge': {
      setMoveCooldown(enemy, 'static_discharge', 3);
      enemy.intentLabel = 'Static Discharge!';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#facc15',
        element: 'lightning',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'static_discharge',
      });
      hooks.pushVisual(state, {
        kind: 'burst',
        x: enemy.x,
        y: enemy.y,
        color: '#38bdf8',
        element: 'lightning',
      });
      const hitTracker = new Set<string>();
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = enemy.x + dx;
          const ny = enemy.y + dy;
          if (inBounds(state.tiles, nx, ny) && isConductiveSurface(state.tiles[ny][nx].surface)) {
            applyEnemyTileElement(state, nx, ny, 'lightning', enemy.name, activeChicken, rng, hooks, hitTracker);
          }
        }
      }
      if (Math.max(Math.abs(hero.x - enemy.x), Math.abs(hero.y - enemy.y)) <= 2) {
        hero.status.shocked = Math.max(hero.status.shocked, 2);
        hooks.damageHero(state, Math.round(enemy.atk * 0.9), 'lightning', `${enemy.name} (Static Discharge)`, activeChicken, rng);
      }
      if (comp && Math.max(Math.abs(comp.x - enemy.x), Math.abs(comp.y - enemy.y)) <= 2) {
        hooks.damageCompanion(state, Math.round(enemy.atk * 0.75), 'lightning', `${enemy.name} (Static Discharge)`, activeChicken);
      }
      hooks.pushLog(state, `${enemy.name} releases a crackling Static Discharge!`, 'danger');
      return true;
    }

    case 'phase_blink': {
      const dest = findBlinkDestination(state, enemy, hero, occupied);
      if (!dest) return false;
      const oldX = enemy.x;
      const oldY = enemy.y;
      setMoveCooldown(enemy, 'phase_blink', 3);
      occupied.delete(`${oldX},${oldY}`);
      enemy.x = dest.x;
      enemy.y = dest.y;
      occupied.add(`${enemy.x},${enemy.y}`);
      enemy.intentLabel = 'Phase Blink!';

      hooks.pushVisual(state, {
        kind: 'burst',
        x: oldX,
        y: oldY,
        color: '#38bdf8',
        element: 'lightning',
      });
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: oldX,
        fromY: oldY,
        x: dest.x,
        y: dest.y,
        color: '#38bdf8',
        element: 'lightning',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'phase_blink',
      });
      if (adjHero) {
        hooks.damageHero(state, Math.max(2, Math.round(enemy.atk * 0.55)), 'lightning', `${enemy.name} (Blink Aftershock)`, activeChicken, rng);
      }
      hooks.pushLog(state, `${enemy.name} blinks across space in a flash of ozone!`, 'danger');
      return true;
    }

    // ================= OBSIDIAN WARDEN (BOSS) =================
    case 'ruin_cross': {
      setMoveCooldown(enemy, 'ruin_cross', 3);
      const isEnraged = enemy.hp / Math.max(1, enemy.maxHp) <= 0.55;
      const cross: Point[] = [];
      for (let r = -2; r <= 2; r++) {
        const pts: Point[] = [
          { x: hero.x + r, y: hero.y },
          { x: hero.x, y: hero.y + r },
        ];
        if (isEnraged && Math.abs(r) <= 2) {
          pts.push({ x: hero.x + r, y: hero.y + r });
          pts.push({ x: hero.x + r, y: hero.y - r });
        }
        for (const p of pts) {
          if (inBounds(state.tiles, p.x, p.y) && state.tiles[p.y][p.x].terrain !== 'wall') {
            if (!cross.some((c) => c.x === p.x && c.y === p.y)) cross.push(p);
          }
        }
      }
      enemy.telegraph = {
        kind: 'nova',
        moveId: 'ruin_cross',
        moveName: isEnraged ? 'Cataclysmic Ruin Star' : 'Ruin Cross',
        tiles: cross,
        element: 'fire',
        damage: Math.round(enemy.atk * (isEnraged ? 1.48 : 1.35)),
      };
      enemy.intentLabel = isEnraged ? 'Cataclysmic Ruin Star!' : 'Igniting Ruin Cross';
      hooks.pushLog(
        state,
        `${enemy.name} drives its greatsword down, igniting a ${isEnraged ? '8-way Ruin Star' : 'Ruin Cross'}!`,
        'danger'
      );
      return true;
    }

    case 'abyssal_cleave': {
      setMoveCooldown(enemy, 'abyssal_cleave', 2);
      enemy.intentLabel = 'Abyssal Cleave!';
      const tPt = adjHero ? hero : comp ?? hero;
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: tPt.x,
        y: tPt.y,
        color: '#f59e0b',
        element: 'physical',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'abyssal_cleave',
      });
      hooks.pushVisual(state, {
        kind: 'shake',
        x: enemy.x,
        y: enemy.y,
        color: '#f59e0b',
        intensity: 9,
      });
      if (adjHero) {
        hooks.damageHero(state, Math.round(enemy.atk * 1.2), 'physical', `${enemy.name} (Abyssal Cleave)`, activeChicken, rng);
      }
      if (adjComp && comp) {
        hooks.damageCompanion(state, Math.round(enemy.atk * 1.0), 'physical', `${enemy.name} (Abyssal Cleave)`, activeChicken);
      }
      return true;
    }

    case 'hellfire_volley': {
      setMoveCooldown(enemy, 'hellfire_volley', 3);
      enemy.intentLabel = 'Hellfire Volley!';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#ef5b25',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'hellfire_volley',
      });
      hooks.pushVisual(state, {
        kind: 'projectile',
        fromX: enemy.x,
        fromY: enemy.y,
        x: hero.x,
        y: hero.y,
        color: '#ef5b25',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'hellfire_volley',
      });
      if (inBounds(state.tiles, hero.x, hero.y)) {
        applyElementToTile(state.tiles, hero.x, hero.y, 'oil');
        applyEnemyTileElement(
          state,
          hero.x,
          hero.y,
          'fire',
          enemy.name,
          activeChicken,
          rng,
          hooks,
          new Set<string>(['hero'])
        );
      }
      hooks.damageHero(state, Math.round(enemy.atk * 1.05), 'fire', `${enemy.name} (Hellfire Volley)`, activeChicken, rng);
      return true;
    }

    case 'dread_command': {
      setMoveCooldown(enemy, 'dread_command', 4);
      enemy.status.shield = Math.min(45, enemy.status.shield + 20);
      for (const ally of state.enemies) {
        if (ally.id !== enemy.id && ally.hp > 0 && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) <= 6) {
          ally.status.shield = Math.min(25, ally.status.shield + 10);
        }
      }
      enemy.intentLabel = 'Dread Aegis (+20 Shield)';
      hooks.pushVisual(state, {
        kind: 'slash',
        fromX: enemy.x,
        fromY: enemy.y,
        x: enemy.x,
        y: enemy.y,
        color: '#f59e0b',
        element: 'fire',
        actor: 'enemy',
        actorId: enemy.id,
        enemyMoveKind: 'dread_command',
      });
      hooks.pushVisual(state, {
        kind: 'burst',
        x: enemy.x,
        y: enemy.y,
        color: '#f59e0b',
        element: 'fire',
      });
      hooks.pushLog(state, `${enemy.name} raises its Obsidian Tower Shield — Dread Command (+20 Shield)!`, 'danger');
      return true;
    }
  }
}
