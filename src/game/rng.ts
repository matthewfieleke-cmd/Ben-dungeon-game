export interface SeededRng {
  next: () => number; // [0, 1)
  int: (min: number, max: number) => number; // inclusive [min, max]
  pick: <T>(arr: readonly T[]) => T;
  chance: (probability: number) => boolean;
}

export function createRng(seed: number): SeededRng {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number) => {
    if (max <= min) return min;
    return Math.floor(next() * (max - min + 1)) + min;
  };

  const pick = <T>(arr: readonly T[]): T => {
    return arr[Math.floor(next() * arr.length)];
  };

  const chance = (probability: number) => next() < probability;

  return { next, int, pick, chance };
}
