import { ElementType, Point, SurfaceType, Tile } from './types';

export interface ReactionResult {
  reactionName: string | null;
  affectedTiles: Point[];
  bonusDamage: number;
  damageElement: ElementType;
  applyStatus?: 'burning' | 'frozen' | 'shocked' | 'poisoned' | 'oiled';
  statusDuration?: number;
  color: string;
  description: string;
}

export function inBounds(tiles: Tile[][], x: number, y: number): boolean {
  return y >= 0 && y < tiles.length && x >= 0 && x < (tiles[0]?.length ?? 0);
}

/**
 * Flood-fills contiguous tiles matching any surface in `matchSurfaces` up to `maxCount`.
 */
export function floodFillSurface(
  tiles: Tile[][],
  startX: number,
  startY: number,
  matchSurfaces: SurfaceType[],
  maxCount = 24
): Point[] {
  if (!inBounds(tiles, startX, startY)) return [];
  const origin = tiles[startY][startX];
  if (!matchSurfaces.includes(origin.surface)) return [];

  const visited = new Set<string>();
  const queue: Point[] = [{ x: startX, y: startY }];
  const result: Point[] = [];
  visited.add(`${startX},${startY}`);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0 && result.length < maxCount) {
    const curr = queue.shift()!;
    result.push(curr);

    for (const [dx, dy] of dirs) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key) || !inBounds(tiles, nx, ny)) continue;
      const t = tiles[ny][nx];
      if (t.terrain === 'wall') continue;
      if (matchSurfaces.includes(t.surface)) {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return result;
}

/**
 * Applies an elemental impact to a single tile (x, y) and resolves dynamic environmental reactions.
 * Mutates `tiles` surfaces cleanly and returns structured reaction metadata for combat damage & VFX.
 */
export function applyElementToTile(
  tiles: Tile[][],
  x: number,
  y: number,
  element: ElementType
): ReactionResult {
  if (!inBounds(tiles, x, y) || tiles[y][x].terrain === 'wall') {
    return {
      reactionName: null,
      affectedTiles: [],
      bonusDamage: 0,
      damageElement: element,
      color: '#ffffff',
      description: '',
    };
  }

  const tile = tiles[y][x];
  const current = tile.surface;

  // --- FIRE INTERACTIONS ---
  if (element === 'fire') {
    if (current === 'oil') {
      const pool = floodFillSurface(tiles, x, y, ['oil'], 18);
      for (const pt of pool) {
        tiles[pt.y][pt.x].surface = 'fire';
        tiles[pt.y][pt.x].surfaceTimer = 5;
      }
      return {
        reactionName: 'OIL DETONATION',
        affectedTiles: pool,
        bonusDamage: 18,
        damageElement: 'fire',
        applyStatus: 'burning',
        statusDuration: 3,
        color: '#ff6b2b',
        description: `Fire ignited ${pool.length} oil tiles in a violent blast!`,
      };
    }

    if (current === 'toxic_gas') {
      const cloud = floodFillSurface(tiles, x, y, ['toxic_gas'], 16);
      for (const pt of cloud) {
        tiles[pt.y][pt.x].surface = 'fire';
        tiles[pt.y][pt.x].surfaceTimer = 3;
      }
      return {
        reactionName: 'VOLATILE GAS BLAST',
        affectedTiles: cloud,
        bonusDamage: 22,
        damageElement: 'fire',
        applyStatus: 'burning',
        statusDuration: 3,
        color: '#a3e635',
        description: `Ignited toxic fumes across ${cloud.length} tiles!`,
      };
    }

    if (current === 'bramble' || current === 'grass') {
      const flora = floodFillSurface(tiles, x, y, ['bramble', 'grass'], 14);
      for (const pt of flora) {
        tiles[pt.y][pt.x].surface = 'fire';
        tiles[pt.y][pt.x].surfaceTimer = 4;
      }
      return {
        reactionName: current === 'grass' ? 'BRUSHFIRE' : 'WILDFIRE',
        affectedTiles: flora,
        bonusDamage: current === 'grass' ? 9 : 10,
        damageElement: 'fire',
        applyStatus: 'burning',
        statusDuration: 3,
        color: '#f97316',
        description: `Crypt ${current === 'grass' ? 'grass' : 'brambles'} burst into flames across ${flora.length} tiles!`,
      };
    }

    if (current === 'water' || current === 'electrified_water' || current === 'ice') {
      const cluster = floodFillSurface(tiles, x, y, [current], 6);
      for (const pt of cluster) {
        tiles[pt.y][pt.x].surface = 'steam';
        tiles[pt.y][pt.x].surfaceTimer = 4;
      }
      return {
        reactionName: current === 'ice' ? 'THERMAL MELT' : 'SCALDING STEAM',
        affectedTiles: cluster,
        bonusDamage: 11,
        damageElement: 'fire',
        color: '#e2e8f0',
        description: `Superheated ${current} erupted into obscuring scalding steam!`,
      };
    }

    // Default fire leaves burning ground
    tile.surface = 'fire';
    tile.surfaceTimer = 4;
    return {
      reactionName: null,
      affectedTiles: [{ x, y }],
      bonusDamage: 0,
      damageElement: 'fire',
      applyStatus: 'burning',
      statusDuration: 2,
      color: '#ef5b25',
      description: '',
    };
  }

  // --- FROST INTERACTIONS ---
  if (element === 'frost') {
    if (current === 'water' || current === 'electrified_water') {
      const pool = floodFillSurface(tiles, x, y, ['water', 'electrified_water'], 16);
      for (const pt of pool) {
        tiles[pt.y][pt.x].surface = 'ice';
        tiles[pt.y][pt.x].surfaceTimer = 6;
      }
      return {
        reactionName: 'FLASH FREEZE',
        affectedTiles: pool,
        bonusDamage: 12,
        damageElement: 'frost',
        applyStatus: 'frozen',
        statusDuration: 2,
        color: '#38bdf8',
        description: `Froze ${pool.length} water tiles solid, locking foes in ice!`,
      };
    }

    if (current === 'fire') {
      const flames = floodFillSurface(tiles, x, y, ['fire'], 8);
      for (const pt of flames) {
        tiles[pt.y][pt.x].surface = 'steam';
        tiles[pt.y][pt.x].surfaceTimer = 4;
      }
      return {
        reactionName: 'THERMAL SHOCK',
        affectedTiles: flames,
        bonusDamage: 15,
        damageElement: 'frost',
        color: '#bae6fd',
        description: `Quenched fire into high-pressure thermal shock steam!`,
      };
    }

    if (current === 'grass') {
      const patch = floodFillSurface(tiles, x, y, ['grass'], 10);
      for (const pt of patch) {
        tiles[pt.y][pt.x].surface = 'ice';
        tiles[pt.y][pt.x].surfaceTimer = 5;
      }
      return {
        reactionName: 'HOARFROST SNAP',
        affectedTiles: patch,
        bonusDamage: 9,
        damageElement: 'frost',
        applyStatus: 'frozen',
        statusDuration: 1,
        color: '#7dd3fc',
        description: `Dew-soaked grass flash-froze across ${patch.length} tiles!`,
      };
    }

    if (current === 'none') {
      tile.surface = 'ice';
      tile.surfaceTimer = 4;
    }
    return {
      reactionName: null,
      affectedTiles: [{ x, y }],
      bonusDamage: 0,
      damageElement: 'frost',
      applyStatus: 'frozen',
      statusDuration: 1,
      color: '#38bdf8',
      description: '',
    };
  }

  // --- LIGHTNING INTERACTIONS ---
  if (element === 'lightning') {
    if (current === 'water' || current === 'electrified_water') {
      const pool = floodFillSurface(tiles, x, y, ['water', 'electrified_water'], 22);
      for (const pt of pool) {
        tiles[pt.y][pt.x].surface = 'electrified_water';
        tiles[pt.y][pt.x].surfaceTimer = 3;
      }
      return {
        reactionName: 'ELECTRO-CONDUCTION',
        affectedTiles: pool,
        bonusDamage: 16,
        damageElement: 'lightning',
        applyStatus: 'shocked',
        statusDuration: 3,
        color: '#facc15',
        description: `Lightning surged across ${pool.length} connected water tiles!`,
      };
    }

    if (current === 'steam') {
      const cloud = floodFillSurface(tiles, x, y, ['steam'], 14);
      for (const pt of cloud) {
        tiles[pt.y][pt.x].surface = 'none';
        tiles[pt.y][pt.x].surfaceTimer = 0;
      }
      return {
        reactionName: 'STORM SURGE',
        affectedTiles: cloud,
        bonusDamage: 20,
        damageElement: 'lightning',
        applyStatus: 'shocked',
        statusDuration: 2,
        color: '#fde047',
        description: `Charged steam cloud detonated in a crackling Storm Surge!`,
      };
    }

    return {
      reactionName: null,
      affectedTiles: [{ x, y }],
      bonusDamage: 0,
      damageElement: 'lightning',
      applyStatus: 'shocked',
      statusDuration: 2,
      color: '#facc15',
      description: '',
    };
  }

  // --- OIL COATING ---
  if (element === 'oil') {
    if (current === 'fire') {
      tile.surface = 'fire';
      tile.surfaceTimer = 5;
      return {
        reactionName: 'OIL FLARE',
        affectedTiles: [{ x, y }],
        bonusDamage: 14,
        damageElement: 'fire',
        applyStatus: 'burning',
        statusDuration: 3,
        color: '#f97316',
        description: 'Oil poured onto open flame flared violently!',
      };
    }
    tile.surface = 'oil';
    tile.surfaceTimer = 0; // persistent until burned
    return {
      reactionName: null,
      affectedTiles: [{ x, y }],
      bonusDamage: 0,
      damageElement: 'oil',
      applyStatus: 'oiled',
      statusDuration: 4,
      color: '#a16207',
      description: '',
    };
  }

  // --- POISON ---
  if (element === 'poison') {
    if (current === 'none') {
      tile.surface = 'toxic_gas';
      tile.surfaceTimer = 5;
    }
    return {
      reactionName: null,
      affectedTiles: [{ x, y }],
      bonusDamage: 0,
      damageElement: 'poison',
      applyStatus: 'poisoned',
      statusDuration: 3,
      color: '#4ade80',
      description: '',
    };
  }

  return {
    reactionName: null,
    affectedTiles: [{ x, y }],
    bonusDamage: 0,
    damageElement: element,
    color: '#e5e7eb',
    description: '',
  };
}

/**
 * Advances environmental surface timers each turn (fire burns out, electrified water discharges back to water,
 * ice melts back to water, steam/gas dissipate, and fire slowly spreads to adjacent oil/brambles).
 */
export function tickEnvironmentSurfaces(tiles: Tile[][]): void {
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  const igniteQueue: Point[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = tiles[y][x];
      if (tile.surface === 'fire') {
        // Check orthogonal neighbors for flammable oil/bramble
        const neighbors = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (inBounds(tiles, nx, ny)) {
            const nt = tiles[ny][nx];
            if (nt.surface === 'oil' || nt.surface === 'bramble' || nt.surface === 'grass') {
              igniteQueue.push({ x: nx, y: ny });
            }
          }
        }
      }

      if (tile.surfaceTimer > 0) {
        tile.surfaceTimer -= 1;
        if (tile.surfaceTimer === 0) {
          if (tile.surface === 'electrified_water' || tile.surface === 'ice') {
            tile.surface = 'water';
          } else {
            tile.surface = 'none';
          }
        }
      }
    }
  }

  for (const pt of igniteQueue) {
    const t = tiles[pt.y][pt.x];
    if (t.surface === 'oil' || t.surface === 'bramble' || t.surface === 'grass') {
      t.surface = 'fire';
      t.surfaceTimer = 4;
    }
  }
}
