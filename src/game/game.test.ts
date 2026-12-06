import test from 'node:test';
import assert from 'node:assert/strict';
import {
  breedChickens,
  buildChicken,
  composeStrand,
  createStarterFlock,
  decodeGenome,
  forecastBreeding,
} from './genetics';
import { generateDungeonFloor, hasReachablePath } from './dungeon';
import { applyElementToTile, tickEnvironmentSurfaces } from './elements';
import {
  castSpellAt,
  cloneState,
  createNewRun,
  equipInventoryItem,
  getChickenCurrentHp,
  getChickenMaxHp,
  isAtDnaShrine,
  performPlayerMoveOrAttack,
  performWaitTurn,
  recoverUnequippedChickens,
  syncCompanionStats,
  unlockSkillNode,
} from './engine';
import { canUnlockSkill, computeSkillModifiers } from './skills';
import { chooseTacticalStep, evaluateBestEnemyMove } from './enemyAi';
import { Enemy, Tile } from './types';

function makeFlatGrid(w: number, h: number): Tile[][] {
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => ({
      x,
      y,
      terrain: 'floor',
      surface: 'none',
      surfaceTimer: 0,
      explored: true,
      visible: true,
      roomId: 0,
    }))
  );
}

test('DNA genetics decodes dominant vs homozygous recessive elite alleles and classifies Mythic breeds', () => {
  const mythicStrand = composeStrand({
    PLM: 'GTA',
    SPU: 'GGG',
    CRN: 'CCC',
    ARC: 'GGA',
    MET: 'TAG',
    VEL: 'GCC',
    MUT: 'GCG',
    ROY: 'CGC',
  });

  const wyrm = buildChicken({
    id: 'test-wyrm',
    name: 'Apex',
    generation: 5,
    maternalStrand: mythicStrand,
    paternalStrand: mythicStrand,
  });

  assert.equal(wyrm.breedName, 'Prismatic Wyrm-Fowl');
  assert.equal(wyrm.breedTier, 'Mythic');
  assert.equal(wyrm.stats.elementalAffinity, 'solar');
  assert.ok(wyrm.loci.every((l) => l.zygosity === 'homozygous' && l.isRecessiveElite));

  // Heterozygous pairing with dominant ATG masks recessive GTA
  const domStrand = composeStrand({
    PLM: 'ATG',
    SPU: 'AAA',
    CRN: 'TTT',
    ARC: 'CAT',
    MET: 'TAT',
    VEL: 'CTT',
    MUT: 'ATT',
    ROY: 'GTT',
  });
  const hetLoci = decodeGenome(domStrand, mythicStrand);
  assert.equal(hetLoci[0].expressed, 'ATG');
  assert.equal(hetLoci[0].zygosity, 'heterozygous');
  assert.equal(hetLoci[0].isRecessiveElite, false);
});

test('Chicken breeding inherits strands, respects locus lock, and forecasts probabilities', () => {
  const flock = createStarterFlock();
  const [ignis, rime] = flock;
  assert.equal(flock.length, 3);

  const forecast = forecastBreeding(ignis, rime, { useMutagen: true, lockedLocus: 'PLM' });
  assert.ok(forecast.expectedAtkRange[0] > 0);
  assert.ok(forecast.expectedAtkRange[1] >= forecast.expectedAtkRange[0]);
  assert.equal(forecast.locusPreviews.length, 8);
  // Both Ignis & Rime carry recessive GTA on paternal strand, so locking PLM guarantees elite homozygosity!
  const plmPreview = forecast.locusPreviews.find((p) => p.key === 'PLM')!;
  assert.equal(plmPreview.eliteHomozygousOdds, 1);

  const { chick } = breedChickens(ignis, rime, 'offspring-1', {
    lockedLocus: 'PLM',
    seed: 12345,
  });
  assert.equal(chick.generation, 2);
  assert.equal(chick.maternalStrand.length, 24);
  assert.equal(chick.paternalStrand.length, 24);
  assert.equal(chick.loci[0].expressed, 'GTA');
});

test('Procedural dungeon guarantees connectivity, open spawn, and Floor 3 boss', () => {
  for (const seed of [101, 4096, 99991]) {
    const floor1 = generateDungeonFloor(seed, 1);
    assert.equal(floor1.tiles[floor1.playerSpawn.y][floor1.playerSpawn.x].terrain, 'floor');
    assert.equal(floor1.tiles[floor1.stairsPos.y][floor1.stairsPos.x].terrain, 'stairs');
    assert.equal(hasReachablePath(floor1.tiles, floor1.playerSpawn, floor1.stairsPos), true);
    // Ensure spawn room has >= 2 open adjacent tiles
    let openAdj = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (floor1.tiles[floor1.playerSpawn.y + dy][floor1.playerSpawn.x + dx].terrain !== 'wall') openAdj++;
    }
    assert.ok(openAdj >= 2);
  }

  const floor3 = generateDungeonFloor(777, 3);
  assert.ok(floor3.enemies.some((e) => e.isBoss && e.archetype === 'obsidian_warden'));
});

test('Dynamic elemental interactions trigger flood-fill reactions and decay over turns', () => {
  const grid = makeFlatGrid(6, 6);
  // Paint 3 connected oil tiles
  grid[2][2].surface = 'oil';
  grid[2][3].surface = 'oil';
  grid[2][4].surface = 'oil';

  const blast = applyElementToTile(grid, 2, 2, 'fire');
  assert.equal(blast.reactionName, 'OIL DETONATION');
  assert.equal(blast.affectedTiles.length, 3);
  assert.equal(grid[2][4].surface, 'fire');

  // Paint 3 connected water tiles -> Lightning electro-conduction
  grid[4][1].surface = 'water';
  grid[4][2].surface = 'water';
  grid[4][3].surface = 'water';
  const shock = applyElementToTile(grid, 1, 4, 'lightning');
  assert.equal(shock.reactionName, 'ELECTRO-CONDUCTION');
  assert.equal(shock.affectedTiles.length, 3);
  assert.equal(grid[4][3].surface, 'electrified_water');

  // Flash freeze electrified water -> Ice
  const freeze = applyElementToTile(grid, 1, 4, 'frost');
  assert.equal(freeze.reactionName, 'FLASH FREEZE');
  assert.equal(grid[4][3].surface, 'ice');

  // Fire on ice -> Thermal Melt into Steam
  const steam = applyElementToTile(grid, 1, 4, 'fire');
  assert.equal(steam.reactionName, 'THERMAL MELT');
  assert.equal(grid[4][1].surface, 'steam');

  // Surface decay restores temporary steam to none after timers run out
  for (let i = 0; i < 6; i++) tickEnvironmentSurfaces(grid);
  assert.equal(grid[4][1].surface, 'none');
});

test('Skill tree enforces prerequisites and unlocks modifiers & spells', () => {
  assert.equal(canUnlockSkill('pyro_spark', [], 1), true);
  assert.equal(canUnlockSkill('pyro_oil', [], 1), false); // missing prerequisite
  assert.equal(canUnlockSkill('pyro_oil', ['pyro_spark'], 1), true);
  assert.equal(canUnlockSkill('pyro_nova', ['pyro_spark', 'pyro_oil', 'pyro_steam', 'pyro_ward'], 1), false); // costs 2
  assert.equal(canUnlockSkill('pyro_nova', ['pyro_spark', 'pyro_oil', 'pyro_steam', 'pyro_ward'], 2), true);

  const mods = computeSkillModifiers(['van_iron', 'pyro_spark', 'volt_siphon']);
  assert.equal(mods.maxHp, 25);
  assert.equal(mods.maxMp, 6);
  assert.equal(mods.manaRegenBonus, 2);
});

test('Turn-based combat, spells, inventory equip, and permadeath work cleanly', () => {
  const [ignis] = createStarterFlock();
  let state = createNewRun(4242, ignis);

  // Unlock tier-1 skill immediately with starting skill point
  state = unlockSkillNode(state, 'van_iron', ignis);
  assert.ok(state.hero.unlockedSkills.includes('van_iron'));
  assert.equal(state.hero.skillPoints, 0);

  // Wait turn survives cleanly and advances turn counter
  const waited = performWaitTurn(state, ignis);
  assert.equal(waited.state.turn, state.turn + 1);
  assert.equal(waited.state.isDead, false);

  // Place an oil tile & enemy right next to hero and cast Firebolt -> triggers Oil Detonation
  const setup = waited.state;
  const tx = setup.hero.x;
  const ty = setup.hero.y + 1;
  setup.tiles[ty][tx].terrain = 'floor';
  setup.tiles[ty][tx].surface = 'oil';
  setup.enemies.push({
    id: 'test-foe',
    name: 'Test Stalker',
    archetype: 'mire_stalker',
    x: tx,
    y: ty,
    hp: 40,
    maxHp: 40,
    atk: 6,
    def: 0,
    xpValue: 20,
    isBoss: false,
    status: { burning: 0, frozen: 0, shocked: 0, poisoned: 0, oiled: 0, shield: 0 },
    telegraph: null,
    cooldown: 0,
    lastHitTurn: 0,
  });

  const castRes = castSpellAt(setup, 'firebolt', tx, ty, ignis);
  assert.equal(castRes.triggeredCombo, true);
  assert.ok(castRes.state.combosTriggered >= 1);

  // Move into open space
  const moveRes = performPlayerMoveOrAttack(castRes.state, 1, 0, ignis);
  assert.ok(moveRes.state.turn >= castRes.state.turn);

  // Equip item swaps cleanly
  const testSword = {
    id: 'test-sword',
    name: 'Test Glaive',
    rarity: 'rare' as const,
    kind: 'equipment' as const,
    slot: 'weapon' as const,
    stats: { atk: 12 },
    description: '+12 ATK',
    value: 15,
    floorFound: 1,
  };
  moveRes.state.hero.inventory.push(testSword);
  const equipped = equipInventoryItem(moveRes.state, 'test-sword', ignis);
  assert.equal(equipped.hero.equipment.weapon?.id, 'test-sword');
});

test('Chicken lost HP persists when unequipped and recovers over time while unequipped', () => {
  const flock = createStarterFlock();
  const [ignis, rime] = flock;
  let state = createNewRun(5151, ignis);

  const ignisMax = getChickenMaxHp(state.hero, ignis);
  assert.equal(state.companion?.hp, ignisMax);

  // Injure Ignis down to 10 HP
  state = cloneState(state);
  state.companion!.hp = 10;
  state.chickenHp[ignis.id] = 10;

  // Unequip Ignis by switching to Rime -> Ignis's lost HP must stay at 10
  syncCompanionStats(state, rime);
  assert.equal(state.companion?.chickenId, rime.id);
  assert.equal(getChickenCurrentHp(state, ignis), 10);

  // Switching straight back to Ignis should NOT restore lost HP
  syncCompanionStats(state, ignis);
  assert.equal(state.companion?.hp, 10);

  // Unequip Ignis again and wait 3 turns -> unequipped Ignis recovers +2 HP/turn (+6 HP -> 16 HP)
  syncCompanionStats(state, rime);
  for (let i = 0; i < 3; i++) {
    state = performWaitTurn(state, rime, flock).state;
  }
  assert.equal(getChickenCurrentHp(state, ignis), 16);

  // Real-time passive recovery helper also heals unequipped chickens and caps at maxHp
  const afterRealtime = recoverUnequippedChickens(state, flock, 4);
  assert.equal(getChickenCurrentHp(afterRealtime, ignis), 20);
  const capped = recoverUnequippedChickens(afterRealtime, flock, 500);
  assert.equal(getChickenCurrentHp(capped, ignis), ignisMax);

  // KO'd chicken (0 HP) recovers above 0 HP once unequipped
  const koState = cloneState(state);
  koState.chickenHp[ignis.id] = 0;
  const recoveredFromKo = recoverUnequippedChickens(koState, flock, 2);
  assert.equal(getChickenCurrentHp(recoveredFromKo, ignis), 2);
});

test('DNA Shrine spawns on every floor and isAtDnaShrine detects proximity accurately', () => {
  for (const seed of [101, 2048, 88888]) {
    const floor = generateDungeonFloor(seed, 1);
    assert.ok(floor.shrinePos, `Expected DNA Shrine on seed ${seed}`);
    assert.equal(floor.tiles[floor.shrinePos!.y][floor.shrinePos!.x].terrain, 'shrine');
    assert.equal(hasReachablePath(floor.tiles, floor.playerSpawn, floor.shrinePos!), true);
  }

  const [ignis] = createStarterFlock();
  const state = createNewRun(3030, ignis);
  // Locate shrine tile
  let shrinePt: { x: number; y: number } | null = null;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.tiles[y][x].terrain === 'shrine') {
        shrinePt = { x, y };
        break;
      }
    }
    if (shrinePt) break;
  }
  assert.ok(shrinePt);

  // Place hero far away -> isAtDnaShrine must be false
  state.hero.x = 0;
  state.hero.y = 0;
  assert.equal(isAtDnaShrine(state), false);

  // Place hero adjacent to shrine -> true
  state.hero.x = Math.max(0, shrinePt!.x - 1);
  state.hero.y = shrinePt!.y;
  assert.equal(isAtDnaShrine(state), true);

  // Place hero directly on shrine -> true
  state.hero.x = shrinePt!.x;
  state.hero.y = shrinePt!.y;
  assert.equal(isAtDnaShrine(state), true);
});

test('First-person 3D orientation, relative movement, wide corridors, and open spawn vista work accurately', async () => {
  const {
    FACING_DELTAS,
    facingToYaw,
    gridToWorld,
    relativeMoveToDelta,
    rotateFacing,
    worldToGrid,
    yawToFacing,
  } = await import('./firstPerson');
  const { setHeroFacing } = await import('./engine');

  // Round-trip cardinal facings <-> Three.js yaw angles
  for (const f of [0, 1, 2, 3] as const) {
    assert.equal(yawToFacing(facingToYaw(f)), f);
  }
  assert.equal(rotateFacing(0, 1), 1);
  assert.equal(rotateFacing(0, -1), 3);

  // Relative movement maps cleanly for East facing (dx=+1, dy=0)
  assert.deepEqual(relativeMoveToDelta(1, 'forward'), { dx: 1, dy: 0 });
  assert.deepEqual(relativeMoveToDelta(1, 'backward'), { dx: -1, dy: 0 });
  assert.deepEqual(relativeMoveToDelta(1, 'left'), { dx: 0, dy: -1 });
  assert.deepEqual(relativeMoveToDelta(1, 'right'), { dx: 0, dy: 1 });

  // Grid <-> World coordinate mapping round-trips cleanly
  const worldPt = gridToWorld(7, 11);
  assert.deepEqual(worldToGrid(worldPt.wx, worldPt.wz), { x: 7, y: 11 });

  // Every generated dungeon floor spawns the player facing an open vista (never facing a wall)
  const [ignis] = createStarterFlock();
  for (const seed of [101, 2048, 54134]) {
    const run = createNewRun(seed, ignis);
    const dir = FACING_DELTAS[run.hero.facing];
    const aheadTile = run.tiles[run.hero.y + dir.dy]?.[run.hero.x + dir.dx];
    assert.ok(aheadTile && aheadTile.terrain !== 'wall', `Seed ${seed} spawned facing a wall`);
  }

  const run = createNewRun(9090, ignis);
  const rotated = setHeroFacing(run, 2);
  assert.equal(rotated.hero.facing, 2);
});

test('All 6 hyper-realistic weapon archetypes map cleanly, cycle in loadout, and drive distinct multi-phase attack kinematics', async () => {
  const {
    WEAPON_SPECS,
    getWeaponArchetype,
    getWeaponEnchantment,
    sampleWeaponAttackPose,
  } = await import('./weapons');
  const { cycleEquippedWeapon, performWeaponAttackOrFlourish } = await import('./engine');

  const sampleItems = [
    { name: 'Traveler Ironblade', expected: 'ironblade' },
    { name: 'Molten Basalt Cleaver', expected: 'basalt_cleaver' },
    { name: 'Glacial Runed Halberd', expected: 'runed_halberd' },
    { name: 'Scorching Cinder Glaive', expected: 'cinder_glaive' },
    { name: 'Vampiric Crypt Falchion', expected: 'crypt_falchion' },
    { name: 'Crackling Voltaic Spear', expected: 'voltaic_spear' },
  ] as const;

  const seenArchetypes = new Set<string>();
  for (const entry of sampleItems) {
    const fakeItem = {
      id: entry.expected,
      name: entry.name,
      rarity: 'rare' as const,
      kind: 'equipment' as const,
      slot: 'weapon' as const,
      stats: { atk: 9 },
      description: '+9 ATK',
      value: 14,
      floorFound: 1,
    };
    const arch = getWeaponArchetype(fakeItem);
    assert.equal(arch, entry.expected);
    seenArchetypes.add(arch);

    // Boundary continuity at p = 0 and p = 1, active slash intensity during strike window
    const startPose = sampleWeaponAttackPose(arch, 0);
    const endPose = sampleWeaponAttackPose(arch, 1);
    const peakSlash = Math.max(
      sampleWeaponAttackPose(arch, 0.36).slashIntensity,
      sampleWeaponAttackPose(arch, 0.45).slashIntensity
    );
    assert.deepEqual(startPose.posOffset, [0, 0, 0]);
    assert.deepEqual(endPose.posOffset, [0, 0, 0]);
    assert.equal(startPose.slashIntensity, 0);
    assert.equal(endPose.slashIntensity, 0);
    assert.ok(peakSlash > 0.5, `${arch} should emit strong slashIntensity during strike window`);
    assert.ok(WEAPON_SPECS[arch].swingDuration >= 0.35);
    assert.ok(getWeaponEnchantment(fakeItem).glowCss.startsWith('#'));
  }
  assert.equal(seenArchetypes.size, 6);

  // Crypt Falchion executes a twin scimitar flurry with two distinct active slash peaks
  assert.ok(sampleWeaponAttackPose('crypt_falchion', 0.3).slashIntensity > 0.85);
  assert.ok(sampleWeaponAttackPose('crypt_falchion', 0.59).slashIntensity > 0.85);

  // Verify distinct physical trajectories: Voltaic Spear lunges forward (-Z), Basalt Cleaver lifts high (+Y) on windup
  const spearThrust = sampleWeaponAttackPose('voltaic_spear', 0.5);
  const cleaverWindup = sampleWeaponAttackPose('basalt_cleaver', 0.25);
  const halberdSweep = sampleWeaponAttackPose('runed_halberd', 0.55);
  assert.ok(spearThrust.posOffset[2] < -0.4, 'Voltaic spear should thrust deep forward along -Z');
  assert.ok(cleaverWindup.posOffset[1] > 0.18, 'Basalt cleaver should raise high overhead during windup');
  assert.ok(halberdSweep.posOffset[0] < -0.25, 'Runed halberd should sweep wide across horizontal X');

  // Verify new runs include contrasting spare weapons, cycleEquippedWeapon rotates them, and flourish emits hero slash event
  const [ignis] = createStarterFlock();
  const run = createNewRun(7171, ignis);
  assert.equal(getWeaponArchetype(run.hero.equipment.weapon), 'ironblade');
  const swapped1 = cycleEquippedWeapon(run, ignis);
  assert.equal(getWeaponArchetype(swapped1.hero.equipment.weapon), 'voltaic_spear');
  const swapped2 = cycleEquippedWeapon(swapped1, ignis);
  assert.equal(getWeaponArchetype(swapped2.hero.equipment.weapon), 'basalt_cleaver');

  const flourish = performWeaponAttackOrFlourish(swapped1, ignis);
  assert.equal(flourish.swungAir, true);
  assert.ok(
    flourish.state.visualEvents.some(
      (ev) => ev.kind === 'slash' && ev.actor === 'hero' && ev.weaponArchetype === 'voltaic_spear'
    )
  );
});

test('Grass terrain spawns on Floor 1 and triggers BRUSHFIRE with fire and HOARFROST SNAP with frost', () => {
  const floor1 = generateDungeonFloor(202608, 1);
  let grassCount = 0;
  let waterCount = 0;
  let oilCount = 0;
  for (const row of floor1.tiles) {
    for (const tile of row) {
      if (tile.surface === 'grass') grassCount++;
      if (tile.surface === 'water') waterCount++;
      if (tile.surface === 'oil') oilCount++;
    }
  }
  assert.ok(grassCount >= 4, `Expected visible grass patches on Floor 1, got ${grassCount}`);
  assert.ok(waterCount >= 3, `Expected water pools on Floor 1, got ${waterCount}`);
  assert.ok(oilCount >= 3, `Expected oil slicks on Floor 1, got ${oilCount}`);

  // Fire on connected grass flood-fills into a BRUSHFIRE
  const grassGrid = makeFlatGrid(7, 7);
  for (let x = 1; x <= 5; x++) {
    grassGrid[3][x].surface = 'grass';
  }
  const brushRes = applyElementToTile(grassGrid, 2, 3, 'fire');
  assert.equal(brushRes.reactionName, 'BRUSHFIRE');
  assert.equal(brushRes.affectedTiles.length, 5);
  assert.equal(grassGrid[3][1].surface, 'fire');
  assert.equal(grassGrid[3][5].surface, 'fire');

  // Frost on connected grass flash-freezes into HOARFROST SNAP ice
  const frostGrid = makeFlatGrid(7, 7);
  for (let y = 1; y <= 4; y++) {
    frostGrid[y][3].surface = 'grass';
  }
  const snapRes = applyElementToTile(frostGrid, 3, 2, 'frost');
  assert.equal(snapRes.reactionName, 'HOARFROST SNAP');
  assert.equal(snapRes.affectedTiles.length, 4);
  assert.equal(frostGrid[1][3].surface, 'ice');
  assert.equal(frostGrid[4][3].surface, 'ice');
});

test('Tactical Enemy AI routes around lethal hazards, chains elemental surface combos, and varies multi-attack kits', () => {
  const [ignis] = createStarterFlock();
  const baseRun = createNewRun(9090, ignis);

  // Set up clean 9x9 open tactical arena inside baseRun
  const state = cloneState(baseRun);
  state.width = 9;
  state.height = 9;
  state.tiles = makeFlatGrid(9, 9);
  state.hero.x = 4;
  state.hero.y = 4;
  state.hero.status = { burning: 0, frozen: 0, poisoned: 0, shocked: 0, oiled: 0, shield: 0 };
  state.companion = null;

  const makeEnemy = (archetype: Enemy['archetype'], x: number, y: number): Enemy => ({
    id: `test-${archetype}`,
    name: archetype,
    archetype,
    x,
    y,
    hp: 60,
    maxHp: 60,
    atk: 12,
    def: 3,
    xpValue: 20,
    isBoss: archetype === 'obsidian_warden',
    telegraph: null,
    cooldown: 0,
    lastHitTurn: 0,
    aiPosture: 'engage',
    abilityCooldowns: {},
    intentLabel: 'Ready',
    status: { burning: 0, frozen: 0, shocked: 0, poisoned: 0, oiled: 0, shield: 0 },
  });

  // 1. Hazard-avoidant Dijkstra pathfinding: direct tile (4, 3) is burning fire; AI steps around via (3, 3) or (5, 3)
  const stalker = makeEnemy('mire_stalker', 4, 2);
  state.enemies = [stalker];
  state.tiles[3][4].surface = 'fire';
  const occupied = new Set<string>(['4,4', '4,2']);
  const safeStep = chooseTacticalStep(state, stalker, occupied, { posture: 'engage' });
  assert.ok(safeStep !== null, 'Stalker should find a safe flanking step');
  assert.notEqual(`${safeStep.x},${safeStep.y}`, '4,3', 'Stalker must avoid stepping directly onto burning fire');

  // When completely ringed by lethal fire and unenraged, enemy refuses to suicide into flames
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      state.tiles[2 + dy][4 + dx].surface = 'fire';
    }
  }
  const blockedByFire = chooseTacticalStep(state, stalker, occupied, { posture: 'engage' });
  assert.equal(blockedByFire, null, 'Unenraged enemy should hold position rather than step onto lethal fire');

  // Clear surfaces for AI utility evaluation checks
  state.tiles = makeFlatGrid(9, 9);

  // 2. Cinder Cultist combo intelligence: Pitch Vial on dry hero -> Cinder Bolt once oiled or on grass!
  const cultist = makeEnemy('cinder_cultist', 4, 1);
  state.enemies = [cultist];
  const dryChoice = evaluateBestEnemyMove(state, cultist);
  assert.equal(dryChoice.move, 'pitch_vial', 'Cultist should open with Pitch Vial when hero is dry on bare stone');
  assert.equal(dryChoice.posture, 'kite');

  state.tiles[4][4].surface = 'grass';
  const grassComboChoice = evaluateBestEnemyMove(state, cultist);
  assert.equal(grassComboChoice.move, 'cinder_bolt', 'Cultist should prioritize Cinder Bolt to ignite grass under hero');

  // 3. Voltaic Wisp spikes Arc Lance utility when hero stands in water, and Phase Blinks when cornered & wounded on dry ground
  state.tiles = makeFlatGrid(9, 9);
  state.tiles[4][4].surface = 'water';
  const wisp = makeEnemy('voltaic_wisp', 4, 1);
  state.enemies = [wisp];
  const waterWispChoice = evaluateBestEnemyMove(state, wisp);
  assert.equal(waterWispChoice.move, 'arc_lance');
  assert.ok(waterWispChoice.score >= 110, 'Arc Lance utility should spike strongly over conductive water');

  state.tiles[4][4].surface = 'none';
  wisp.x = 4;
  wisp.y = 3; // Adjacent to hero at (4,4)
  wisp.hp = 24; // 40% HP (< 75%)
  const corneredWispChoice = evaluateBestEnemyMove(state, wisp);
  assert.equal(corneredWispChoice.move, 'phase_blink', 'Wounded adjacent Wisp on dry stone should Phase Blink to safety');

  // 4. Mire Stalker opens with Venom Spit on unpoisoned prey, then leaps in with Raking Pounce on follow-up
  state.tiles = makeFlatGrid(9, 9);
  stalker.x = 4;
  stalker.y = 2; // 2 tiles from hero
  state.enemies = [stalker];
  const openerChoice = evaluateBestEnemyMove(state, stalker);
  assert.equal(openerChoice.move, 'venom_spit');
  stalker.lastMove = 'venom_spit';
  const variedChoice = evaluateBestEnemyMove(state, stalker);
  assert.equal(variedChoice.move, 'raking_pounce', 'Repeat penalty should chain Venom Spit into Raking Pounce');

  // 5. Obsidian Warden transitions to enraged below 55% HP and expands Ruin Cross into an 8-way star
  const warden = makeEnemy('obsidian_warden', 4, 2);
  warden.hp = 25; // <= 55% of 60
  state.enemies = [warden];
  const enragedEval = evaluateBestEnemyMove(state, warden);
  assert.equal(enragedEval.posture, 'enraged');
  assert.equal(enragedEval.move, 'ruin_cross');

  const afterBossTurn = performWaitTurn(state, ignis).state;
  const updatedWarden = afterBossTurn.enemies.find((e) => e.id === warden.id);
  assert.ok(updatedWarden?.telegraph, 'Enraged Obsidian Warden should plant Cataclysmic Ruin Star telegraph');
  assert.equal(updatedWarden?.telegraph?.moveName, 'Cataclysmic Ruin Star');
  assert.ok(
    (updatedWarden?.telegraph?.tiles.length ?? 0) > 9,
    'Enraged Ruin Star should cover both cardinal and diagonal rays (> 9 tiles)'
  );
});



