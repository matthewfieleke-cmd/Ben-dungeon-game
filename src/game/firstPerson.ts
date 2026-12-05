import { CardinalFacing, Point, Tile } from './types';

/**
 * Pure First-Person 3D Orientation, Grid-to-World Coordinate Math,
 * and Relative Movement Helpers.
 *
 * Coordinate convention:
 * - Grid (x, y) maps to 3D world (x * TILE_WORLD_SIZE, 0, y * TILE_WORLD_SIZE).
 * - Three.js camera at yaw = 0 looks along -Z (North, dy = -1), with +X (East, dx = +1) to the right.
 * - Turning right (+1 cardinal step) subtracts Math.PI / 2 from yaw.
 */
export const TILE_WORLD_SIZE = 3.0;
export const WALL_HEIGHT = 3.2;
export const EYE_HEIGHT = 1.52;

export type RelativeMoveDir = 'forward' | 'backward' | 'left' | 'right';

export const FACING_DELTAS: Record<CardinalFacing, { dx: number; dy: number; label: 'N' | 'E' | 'S' | 'W' }> = {
  0: { dx: 0, dy: -1, label: 'N' }, // North (-Z)
  1: { dx: 1, dy: 0, label: 'E' },  // East  (+X)
  2: { dx: 0, dy: 1, label: 'S' },  // South (+Z)
  3: { dx: -1, dy: 0, label: 'W' }, // West  (-X)
};

export function rotateFacing(facing: CardinalFacing, deltaSteps: number): CardinalFacing {
  return ((((facing + deltaSteps) % 4) + 4) % 4) as CardinalFacing;
}

export function facingToYaw(facing: CardinalFacing): number {
  return -facing * (Math.PI / 2);
}

export function yawToFacing(yaw: number): CardinalFacing {
  // Forward vector in Three.js YXZ camera is (-sin(yaw), 0, -cos(yaw))
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  if (Math.abs(fx) > Math.abs(fz)) {
    return fx > 0 ? 1 : 3;
  }
  return fz > 0 ? 2 : 0;
}

export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function relativeMoveToDelta(
  facing: CardinalFacing,
  dir: RelativeMoveDir
): { dx: number; dy: number } {
  const targetFacing =
    dir === 'forward'
      ? facing
      : dir === 'right'
        ? rotateFacing(facing, 1)
        : dir === 'backward'
          ? rotateFacing(facing, 2)
          : rotateFacing(facing, -1);
  const d = FACING_DELTAS[targetFacing];
  return { dx: d.dx, dy: d.dy };
}

/**
 * Picks an initial cardinal facing at spawn that looks down the longest
 * unobstructed sightline (guaranteeing the player never spawns facing a wall).
 */
export function chooseOpenSpawnFacing(
  tiles: Tile[][],
  spawn: Point,
  goalHint?: Point
): CardinalFacing {
  const h = tiles.length;
  const w = tiles[0]?.length ?? 0;
  let bestFacing: CardinalFacing = 1;
  let bestScore = -1;

  for (const f of [0, 1, 2, 3] as CardinalFacing[]) {
    const { dx, dy } = FACING_DELTAS[f];
    let clearSteps = 0;
    for (let step = 1; step <= 10; step++) {
      const nx = spawn.x + dx * step;
      const ny = spawn.y + dy * step;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) break;
      if (tiles[ny][nx].terrain === 'wall') break;
      clearSteps++;
    }
    let alignBonus = 0;
    if (goalHint && clearSteps > 0) {
      const gx = goalHint.x - spawn.x;
      const gy = goalHint.y - spawn.y;
      const dot = gx * dx + gy * dy;
      if (dot > 0) alignBonus = 0.45;
    }
    const score = clearSteps + alignBonus;
    if (score > bestScore) {
      bestScore = score;
      bestFacing = f;
    }
  }

  return bestFacing;
}

export function gridToWorld(gx: number, gy: number): { wx: number; wz: number } {
  return {
    wx: gx * TILE_WORLD_SIZE,
    wz: gy * TILE_WORLD_SIZE,
  };
}

export function worldToGrid(wx: number, wz: number): Point {
  return {
    x: Math.round(wx / TILE_WORLD_SIZE),
    y: Math.round(wz / TILE_WORLD_SIZE),
  };
}
