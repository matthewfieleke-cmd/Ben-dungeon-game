import { MetaProgress } from './types';
import { createStarterFlock } from './genetics';

const META_STORAGE_KEY = 'emberclutch_meta_v1';

export function createInitialMetaProgress(): MetaProgress {
  const starterFlock = createStarterFlock();
  return {
    chickens: starterFlock,
    activeChickenId: starterFlock[0].id,
    resources: {
      grain: 30,
      arcaneFeathers: 6,
      vitalityYolks: 4,
      mutagenSpores: 3,
    },
    fallenRuns: [],
    discoveredBreeds: Array.from(new Set(starterFlock.map((c) => c.breedName))),
    bestFloor: 1,
  };
}

export function loadMetaProgress(): MetaProgress {
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return createInitialMetaProgress();
    const parsed = JSON.parse(raw) as MetaProgress;
    if (!Array.isArray(parsed.chickens) || parsed.chickens.length === 0) {
      return createInitialMetaProgress();
    }
    return parsed;
  } catch {
    return createInitialMetaProgress();
  }
}

export function saveMetaProgress(meta: MetaProgress): void {
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}
