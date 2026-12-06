import {
  CardinalFacing,
  Enemy,
  EnemyArchetype,
  GroundLoot,
  Point,
  StatusEffects,
  SurfaceType,
  Tile,
} from './types';
import { createRng, SeededRng } from './rng';
import { generateConsumable, generateEquipment } from './loot';
import { chooseOpenSpawnFacing, FACING_DELTAS, rotateFacing } from './firstPerson';

export interface RoomRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface GeneratedFloor {
  width: number;
  height: number;
  tiles: Tile[][];
  rooms: RoomRect[];
  playerSpawn: Point;
  spawnFacing: CardinalFacing;
  companionSpawn: Point;
  stairsPos: Point;
  shrinePos: Point | null;
  enemies: Enemy[];
  groundLoot: GroundLoot[];
  nextId: number;
}

export function emptyStatus(): StatusEffects {
  return {
    burning: 0,
    frozen: 0,
    shocked: 0,
    poisoned: 0,
    oiled: 0,
    shield: 0,
  };
}

function inBoundsCheck(tiles: Tile[][], x: number, y: number): boolean {
  return y > 0 && y < tiles.length - 1 && x > 0 && x < (tiles[0]?.length ?? 0) - 1;
}

function createEnemy(
  rng: SeededRng,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  floor: number,
  idNum: number
): Enemy {
  const scale = 1 + (floor - 1) * 0.28;

  const specs: Record<
    EnemyArchetype,
    { name: string; hp: number; atk: number; def: number; xp: number; isBoss?: boolean }
  > = {
    mire_stalker: { name: 'Mire Stalker', hp: 30, atk: 8, def: 1, xp: 26 },
    cinder_cultist: { name: 'Cinder Cultist', hp: 24, atk: 9, def: 1, xp: 32 },
    basalt_golem: { name: 'Basalt Golem', hp: 48, atk: 12, def: 4, xp: 44 },
    voltaic_wisp: { name: 'Voltaic Wisp', hp: 22, atk: 10, def: 1, xp: 34 },
    obsidian_warden: { name: 'Obsidian Warden', hp: 122, atk: 16, def: 5, xp: 150, isBoss: true },
  };

  const base = specs[archetype];
  const jitter = 0.92 + rng.next() * 0.16;
  const maxHp = Math.round(base.hp * scale * jitter);

  return {
    id: `enemy-${floor}-${idNum}`,
    name: base.name,
    archetype,
    x,
    y,
    hp: maxHp,
    maxHp,
    atk: Math.round(base.atk * scale),
    def: Math.round(base.def + Math.floor((floor - 1) * 0.7)),
    xpValue: Math.round(base.xp * (1 + (floor - 1) * 0.2)),
    isBoss: Boolean(base.isBoss),
    status: emptyStatus(),
    telegraph: null,
    cooldown: 0,
    lastHitTurn: -10,
    aiPosture: 'stalk',
    abilityCooldowns: {},
    intentLabel: 'Stalking',
  };
}

function carveCorridor(tiles: Tile[][], x1: number, y1: number, x2: number, y2: number, rng: SeededRng) {
  let cx = x1;
  let cy = y1;
  const horizFirst = rng.chance(0.5);

  // Carve 2x2 brush so 3D first-person corridors are always >= 2 tiles wide
  const carveCell = (x: number, y: number) => {
    for (let oy = 0; oy <= 1; oy++) {
      for (let ox = 0; ox <= 1; ox++) {
        const nx = x + ox;
        const ny = y + oy;
        if (ny > 0 && ny < tiles.length - 1 && nx > 0 && nx < tiles[0].length - 1) {
          if (tiles[ny][nx].terrain === 'wall') {
            tiles[ny][nx].terrain = 'floor';
          }
        }
      }
    }
  };

  if (horizFirst) {
    while (cx !== x2) {
      carveCell(cx, cy);
      cx += cx < x2 ? 1 : -1;
    }
    while (cy !== y2) {
      carveCell(cx, cy);
      cy += cy < y2 ? 1 : -1;
    }
  } else {
    while (cy !== y2) {
      carveCell(cx, cy);
      cy += cy < y2 ? 1 : -1;
    }
    while (cx !== x2) {
      carveCell(cx, cy);
      cx += cx < x2 ? 1 : -1;
    }
  }
  carveCell(x2, y2);
}

function paintHazardPatch(
  tiles: Tile[][],
  cx: number,
  cy: number,
  surface: SurfaceType,
  radius: number,
  rng: SeededRng
) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (ny <= 1 || ny >= tiles.length - 2 || nx <= 1 || nx >= tiles[0].length - 2) continue;
      const t = tiles[ny][nx];
      if (t.terrain !== 'floor') continue;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist <= radius || (dist === radius + 1 && rng.chance(0.45))) {
        t.surface = surface;
        t.surfaceTimer = 0;
      }
    }
  }
}

export function hasReachablePath(tiles: Tile[][], start: Point, goal: Point): boolean {
  const visited = new Set<string>();
  const queue: Point[] = [start];
  visited.add(`${start.x},${start.y}`);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.x === goal.x && curr.y === goal.y) return true;
    for (const [dx, dy] of dirs) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      if (ny < 0 || ny >= tiles.length || nx < 0 || nx >= tiles[0].length) continue;
      if (tiles[ny][nx].terrain === 'wall') continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

export function generateDungeonFloor(
  seed: number,
  floor: number,
  width = 34,
  height = 24,
  startId = 100
): GeneratedFloor {
  const floorSeed = (seed ^ (floor * 2654435761)) >>> 0;
  const rng = createRng(floorSeed);
  let nextId = startId;

  const tiles: Tile[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      x,
      y,
      terrain: 'wall',
      surface: 'none',
      surfaceTimer: 0,
      explored: false,
      visible: false,
      roomId: -1,
    }))
  );

  const rooms: RoomRect[] = [];
  const targetRooms = Math.min(11, 7 + Math.floor(floor / 2));

  for (let attempt = 0; attempt < 90 && rooms.length < targetRooms; attempt++) {
    const rw = rng.int(5, 8);
    const rh = rng.int(4, 7);
    const rx = rng.int(1, width - rw - 2);
    const ry = rng.int(1, height - rh - 2);

    const overlaps = rooms.some(
      (r) => rx <= r.x + r.w + 1 && rx + rw + 1 >= r.x && ry <= r.y + r.h + 1 && ry + rh + 1 >= r.y
    );
    if (overlaps) continue;

    const id = rooms.length;
    const room: RoomRect = {
      id,
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      cx: Math.floor(rx + rw / 2),
      cy: Math.floor(ry + rh / 2),
    };
    rooms.push(room);

    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        tiles[y][x].terrain = 'floor';
        tiles[y][x].roomId = id;
      }
    }
  }

  // Fallback guarantee: at least 2 rooms
  if (rooms.length < 2) {
    const r0: RoomRect = { id: 0, x: 2, y: 2, w: 7, h: 6, cx: 5, cy: 5 };
    const r1: RoomRect = { id: 1, x: width - 10, y: height - 9, w: 7, h: 6, cx: width - 7, cy: height - 6 };
    rooms.push(r0, r1);
    for (const r of [r0, r1]) {
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          tiles[y][x].terrain = 'floor';
          tiles[y][x].roomId = r.id;
        }
      }
    }
  }

  // Connect rooms in chain + 1-2 extra loops for tactical roguelike flanking
  for (let i = 1; i < rooms.length; i++) {
    carveCorridor(tiles, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy, rng);
  }
  if (rooms.length >= 4) {
    carveCorridor(tiles, rooms[0].cx, rooms[0].cy, rooms[rooms.length - 1].cx, rooms[rooms.length - 1].cy, rng);
  }

  // Spawn in Room 0 facing the clearest open corridor vista toward Room 1
  const spawnRoom = rooms[0];
  const playerSpawn: Point = { x: spawnRoom.cx, y: spawnRoom.cy };
  const spawnFacing = chooseOpenSpawnFacing(tiles, playerSpawn, rooms[1] ? { x: rooms[1].cx, y: rooms[1].cy } : undefined);
  const fwd = FACING_DELTAS[spawnFacing];
  const right = FACING_DELTAS[rotateFacing(spawnFacing, 1)];
  // Place companion 1 tile forward-right (in player's 3D peripheral view) if open, else adjacent
  const diagSpot = { x: playerSpawn.x + fwd.dx + right.dx, y: playerSpawn.y + fwd.dy + right.dy };
  const companionSpawn: Point =
    tiles[diagSpot.y]?.[diagSpot.x]?.terrain === 'floor'
      ? diagSpot
      : { x: playerSpawn.x + right.dx, y: playerSpawn.y + right.dy };

  // Farthest room gets stairs down
  let farthestRoom = rooms[rooms.length - 1];
  let bestDist = -1;
  for (let i = 1; i < rooms.length; i++) {
    const d = Math.hypot(rooms[i].cx - spawnRoom.cx, rooms[i].cy - spawnRoom.cy);
    if (d > bestDist) {
      bestDist = d;
      farthestRoom = rooms[i];
    }
  }
  const stairsPos: Point = { x: farthestRoom.cx, y: farthestRoom.cy };
  tiles[stairsPos.y][stairsPos.x].terrain = 'stairs';

  // Guarantee a Sanctum DNA Shrine on every floor (prefer a room distinct from spawn & stairs)
  let shrinePos: Point | null = null;
  const shrineCandidateRoom =
    rooms.find((r, idx) => idx > 0 && r.id !== farthestRoom.id) ??
    (rooms.length >= 2 ? rooms[0] : spawnRoom);
  if (shrineCandidateRoom.id === spawnRoom.id) {
    shrinePos = { x: spawnRoom.x + 1, y: spawnRoom.y + spawnRoom.h - 2 };
    if (
      (shrinePos.x === playerSpawn.x && shrinePos.y === playerSpawn.y) ||
      (shrinePos.x === companionSpawn.x && shrinePos.y === companionSpawn.y)
    ) {
      shrinePos = { x: spawnRoom.x + spawnRoom.w - 2, y: spawnRoom.y + 1 };
    }
  } else {
    shrinePos = { x: shrineCandidateRoom.cx, y: shrineCandidateRoom.cy };
  }
  tiles[shrinePos.y][shrinePos.x].terrain = 'shrine';

  // Place dynamic environmental terrain & hazards across rooms (Grass, Water, Oil, Brambles, Toxic Gas)
  // Place a safe lush crypt grass border patch in Room 0 so players immediately see overgrown crypt grass,
  // and guarantee distinct Oil, Water, and Grass chambers in Rooms 1-3!
  const fwdGrassSpot: Point = {
    x: playerSpawn.x + fwd.dx * 2 - right.dx * 2,
    y: playerSpawn.y + fwd.dy * 2 - right.dy * 2,
  };
  if (
    inBoundsCheck(tiles, fwdGrassSpot.x, fwdGrassSpot.y) &&
    tiles[fwdGrassSpot.y][fwdGrassSpot.x].terrain === 'floor'
  ) {
    paintHazardPatch(tiles, fwdGrassSpot.x, fwdGrassSpot.y, 'grass', 1, rng);
  } else {
    paintHazardPatch(tiles, spawnRoom.x + 1, spawnRoom.y + 1, 'grass', 1, rng);
  }

  const hazardPool: SurfaceType[] = ['grass', 'water', 'oil', 'bramble', 'toxic_gas'];
  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i];
    const surface: SurfaceType =
      i === 1 ? 'oil' : i === 2 ? 'water' : i === 3 ? 'grass' : rng.pick(hazardPool);
    const hx = rng.int(r.x + 1, Math.max(r.x + 1, r.x + r.w - 2));
    const hy = rng.int(r.y + 1, Math.max(r.y + 1, r.y + r.h - 2));
    paintHazardPatch(tiles, hx, hy, surface, rng.int(1, 2), rng);
    if (rng.chance(0.58)) {
      const secondaryPool: SurfaceType[] = ['grass', 'water', 'oil'];
      const s2 = secondaryPool[(i + floor) % secondaryPool.length];
      if (s2 !== surface) {
        paintHazardPatch(tiles, r.x + 1, r.y + 1, s2, 1, rng);
      }
    }
  }
  // Ensure stairs & shrine & spawn stay clean
  tiles[playerSpawn.y][playerSpawn.x].surface = 'none';
  tiles[companionSpawn.y][companionSpawn.x].surface = 'none';
  tiles[stairsPos.y][stairsPos.x].surface = 'none';
  if (shrinePos) tiles[shrinePos.y][shrinePos.x].surface = 'none';

  // Spawn Enemies across rooms (never in Room 0 so player survives opening turns safely)
  const enemies: Enemy[] = [];
  const occupied = new Set<string>([
    `${playerSpawn.x},${playerSpawn.y}`,
    `${companionSpawn.x},${companionSpawn.y}`,
    `${stairsPos.x},${stairsPos.y}`,
    ...(shrinePos ? [`${shrinePos.x},${shrinePos.y}`] : []),
  ]);

  const roster: EnemyArchetype[] =
    floor === 1
      ? ['mire_stalker', 'cinder_cultist', 'voltaic_wisp', 'basalt_golem']
      : ['mire_stalker', 'cinder_cultist', 'basalt_golem', 'voltaic_wisp'];

  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i];
    const isBossRoom = floor % 3 === 0 && r.id === farthestRoom.id;

    if (isBossRoom) {
      const bx = Math.max(r.x + 1, Math.min(r.x + r.w - 2, r.cx - 1));
      const by = r.cy;
      occupied.add(`${bx},${by}`);
      enemies.push(createEnemy(rng, 'obsidian_warden', bx, by, floor, nextId++));
    }

    const count = isBossRoom ? 1 : rng.int(1, Math.min(3, 1 + Math.floor((floor + 1) / 2)));
    for (let c = 0; c < count; c++) {
      for (let tries = 0; tries < 10; tries++) {
        const ex = rng.int(r.x, r.x + r.w - 1);
        const ey = rng.int(r.y, r.y + r.h - 1);
        const key = `${ex},${ey}`;
        if (occupied.has(key)) continue;
        occupied.add(key);
        const arch = rng.pick(roster);
        enemies.push(createEnemy(rng, arch, ex, ey, floor, nextId++));
        break;
      }
    }
  }

  // Place Ground Loot (equipment & consumables)
  const groundLoot: GroundLoot[] = [];
  // Guaranteed starter consumable 2 tiles forward-left in Room 0 so it's visible in the opening 3D frame
  const left = FACING_DELTAS[rotateFacing(spawnFacing, -1)];
  const visLootCandidate: Point = {
    x: playerSpawn.x + fwd.dx * 2 + left.dx,
    y: playerSpawn.y + fwd.dy * 2 + left.dy,
  };
  const starterLootPos: Point =
    tiles[visLootCandidate.y]?.[visLootCandidate.x]?.terrain === 'floor'
      ? visLootCandidate
      : { x: spawnRoom.x + 1, y: spawnRoom.y + 1 };
  if (starterLootPos.x !== playerSpawn.x || starterLootPos.y !== playerSpawn.y) {
    groundLoot.push({
      id: `gloot-${nextId}`,
      x: starterLootPos.x,
      y: starterLootPos.y,
      item: generateConsumable(rng, floor, `item-${nextId++}`, 'health_potion'),
    });
  }

  // Guaranteed forged weapon pickup 2 tiles forward in Room 0 so players immediately see & can collect a distinct 3D weapon
  const visWeaponCandidates: Point[] = [
    { x: playerSpawn.x + fwd.dx * 2, y: playerSpawn.y + fwd.dy * 2 },
    { x: playerSpawn.x + fwd.dx * 2 + right.dx, y: playerSpawn.y + fwd.dy * 2 + right.dy },
    { x: playerSpawn.x + fwd.dx, y: playerSpawn.y + fwd.dy },
  ];
  const starterWeaponPos = visWeaponCandidates.find(
    (p) =>
      tiles[p.y]?.[p.x]?.terrain === 'floor' &&
      (p.x !== companionSpawn.x || p.y !== companionSpawn.y) &&
      (p.x !== starterLootPos.x || p.y !== starterLootPos.y)
  );
  if (starterWeaponPos) {
    groundLoot.push({
      id: `gloot-${nextId}`,
      x: starterWeaponPos.x,
      y: starterWeaponPos.y,
      item: generateEquipment(rng, floor, `item-${nextId++}`, {
        slot: 'weapon',
        forcedWeaponBase: floor === 1 ? 'Cinder Glaive' : undefined,
        forcedPrefix: floor === 1 ? 'Scorching' : undefined,
      }),
    });
  }

  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i];
    if (rng.chance(0.68)) {
      const lx = rng.int(r.x, r.x + r.w - 1);
      const ly = rng.int(r.y, r.y + r.h - 1);
      if (tiles[ly][lx].terrain === 'floor') {
        const isEquip = rng.chance(0.55);
        const item = isEquip
          ? generateEquipment(rng, floor, `item-${nextId++}`, { guaranteedRare: r.id === farthestRoom.id })
          : generateConsumable(rng, floor, `item-${nextId++}`);
        groundLoot.push({
          id: `gloot-${nextId++}`,
          x: lx,
          y: ly,
          item,
        });
      }
    }
  }

  return {
    width,
    height,
    tiles,
    rooms,
    playerSpawn,
    spawnFacing,
    companionSpawn,
    stairsPos,
    shrinePos,
    enemies,
    groundLoot,
    nextId,
  };
}
