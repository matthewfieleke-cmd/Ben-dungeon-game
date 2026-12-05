import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { Chicken, GameState, LocusKey, MetaProgress } from '../game/types';
import {
  forecastBreeding,
  GENE_LOCI,
  RARE_BREED_RECIPES,
} from '../game/genetics';
import { getChickenCurrentHp, getChickenMaxHp } from '../game/engine';
import { ChickenAvatar } from './ChickenAvatar';

interface CoopDnaModalProps {
  meta: MetaProgress;
  gameState: GameState;
  fertilityBonus: number;
  inDungeon: boolean;
  canAccessDnaShrine: boolean;
  onSelectActiveChicken: (chickenId: string) => void;
  onBreed: (sireId: string, damId: string, useMutagen: boolean, lockedLocus: LocusKey | null) => Chicken | null;
  onCraftYolkHeal: () => void;
  onCraftFeatherMana: () => void;
  onReleaseChicken: (chickenId: string) => void;
  onClose: () => void;
}

type CoopTab = 'flock' | 'breed' | 'dna';

const BASE_COLORS: Record<string, string> = {
  A: '#ef5b25', // Adenine - ember orange
  T: '#38bdf8', // Thymine - frost sky
  C: '#4ade80', // Cytosine - emerald
  G: '#facc15', // Guanine - gold
};

const TIER_TEXT_COLORS: Record<string, string> = {
  Common: '#b8b2a6',
  Heritage: '#4ade80',
  Exotic: '#38bdf8',
  Mythic: '#f59e0b',
};

const NucleotideCodon: React.FC<{ codon: string; highlight?: boolean }> = ({ codon, highlight }) => (
  <span
    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-xs font-mono-tabular text-xs font-bold tracking-wider ${
      highlight ? 'bg-[#2c2516] ring-1 ring-[#e59a38]/75' : 'bg-[#0e1116]'
    }`}
  >
    {codon.split('').map((base, idx) => (
      <span key={idx} style={{ color: BASE_COLORS[base] ?? '#f0eae0' }}>
        {base}
      </span>
    ))}
  </span>
);

export const CoopDnaModal: React.FC<CoopDnaModalProps> = ({
  meta,
  gameState,
  fertilityBonus,
  inDungeon,
  canAccessDnaShrine,
  onSelectActiveChicken,
  onBreed,
  onCraftYolkHeal,
  onCraftFeatherMana,
  onReleaseChicken,
  onClose,
}) => {
  const [tab, setTab] = useState<CoopTab>('flock');
  const [sireId, setSireId] = useState<string>(meta.chickens[0]?.id ?? '');
  const [damId, setDamId] = useState<string>(meta.chickens[1]?.id ?? meta.chickens[0]?.id ?? '');
  const [useMutagen, setUseMutagen] = useState<boolean>(false);
  const [lockedLocus, setLockedLocus] = useState<LocusKey | null>(null);
  const [lastHatched, setLastHatched] = useState<Chicken | null>(null);

  const [inspectId, setInspectId] = useState<string>(meta.activeChickenId || meta.chickens[0]?.id || '');
  const [compareId, setCompareId] = useState<string>('');

  // Enforce DNA Shrine gating: revert to flock tab if player leaves shrine context
  useEffect(() => {
    if (!canAccessDnaShrine && tab !== 'flock') {
      setTab('flock');
    }
  }, [canAccessDnaShrine, tab]);

  const sire = meta.chickens.find((c) => c.id === sireId) ?? meta.chickens[0];
  const dam = meta.chickens.find((c) => c.id === damId) ?? meta.chickens[1] ?? meta.chickens[0];
  const inspected = meta.chickens.find((c) => c.id === inspectId) ?? meta.chickens[0];
  const compared = compareId ? meta.chickens.find((c) => c.id === compareId) ?? null : null;

  const grainCost = 12;
  const sporeCost = useMutagen ? 1 : 0;
  const featherCost = lockedLocus ? 3 : 0;

  const canAffordBreed =
    Boolean(sire && dam && sire.id !== dam.id) &&
    meta.resources.grain >= grainCost &&
    meta.resources.mutagenSpores >= sporeCost &&
    meta.resources.arcaneFeathers >= featherCost &&
    meta.chickens.length < 16;

  const forecast = useMemo(() => {
    if (!sire || !dam) return null;
    return forecastBreeding(sire, dam, {
      useMutagen,
      lockedLocus,
      fertilityBonus,
    });
  }, [sire, dam, useMutagen, lockedLocus, fertilityBonus]);

  const handleHatch = () => {
    if (!sire || !dam || !canAffordBreed) return;
    const hatched = onBreed(sire.id, dam.id, useMutagen, lockedLocus);
    if (hatched) {
      setLastHatched(hatched);
      setInspectId(hatched.id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-black/78 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sanctum Coop and DNA Sequencer"
    >
      <div className="w-full max-w-6xl max-h-[94dvh] bg-[#14171d] border border-[#e2d6c2]/22 rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header & Segmented Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-4 px-4 sm:px-6 py-3 sm:py-4 border-b border-[#e2d6c2]/14 bg-[#191d25]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-xl font-bold text-[#f0eae0] tracking-wide flex items-center gap-2">
                <span>{canAccessDnaShrine ? 'Crypt DNA Shrine & Coop' : 'Battle Flock'}</span>
                {canAccessDnaShrine && <Sparkles className="w-4 h-4 text-[#38bdf8] shrink-0" />}
              </h2>
              <p className="hidden sm:block text-xs text-[#9a958b] mt-0.5">
                {canAccessDnaShrine
                  ? 'Shrine active — inspect diploid DNA strands, cross-breed recessive elite loci, or swap companions'
                  : 'Switch companions anytime; unequipped birds recover lost HP over time. Visit a Crypt DNA Shrine to breed or view DNA.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sanctum Coop"
              className="md:hidden min-h-[40px] px-3 py-2 rounded-md bg-[#232833] active:bg-[#2e3544] text-xs font-medium text-[#f0eae0] shrink-0"
            >
              Close
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Functional Segmented Tab Bar */}
            <div className="flex-1 md:flex-none grid grid-cols-3 md:flex items-center gap-1 p-1 bg-[#0e1116] rounded-md border border-[#e2d6c2]/12" role="tablist">
              {(
                [
                  { id: 'flock', label: `Flock (${meta.chickens.length})`, short: `Flock (${meta.chickens.length})`, locked: false },
                  { id: 'breed', label: 'Breeding Chamber', short: 'Breeding', locked: !canAccessDnaShrine },
                  { id: 'dna', label: 'DNA Sequencer', short: 'DNA', locked: !canAccessDnaShrine },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  disabled={t.locked}
                  title={t.locked ? 'Visit a Crypt DNA Shrine in the dungeon to unlock Breeding & DNA sequencing' : undefined}
                  onClick={() => {
                    if (!t.locked) setTab(t.id);
                  }}
                  className={`min-h-[40px] md:min-h-0 px-2.5 sm:px-3.5 py-1.5 rounded-sm text-xs font-medium transition-colors whitespace-nowrap flex items-center justify-center gap-1 ${
                    tab === t.id
                      ? 'bg-[#e59a38] text-[#111318] font-semibold cursor-pointer'
                      : t.locked
                        ? 'text-[#6c675e] opacity-60 cursor-not-allowed'
                        : 'text-[#c4beb4] hover:text-[#f0eae0] cursor-pointer'
                  }`}
                >
                  {t.locked && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
                  <span className="hidden sm:inline">{t.label}</span>
                  <span className="inline sm:hidden">{t.short}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Sanctum Coop"
              className="hidden md:inline-flex px-3.5 py-2 rounded-md bg-[#232833] hover:bg-[#2e3544] text-xs font-medium text-[#f0eae0] cursor-pointer transition-colors shrink-0"
            >
              Close [Esc]
            </button>
          </div>
        </div>

        {/* Live Coop Resource Vault Strip (unboxed tabular counters + functional alchemy buttons) */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#101318] border-b border-[#e2d6c2]/12 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular">
            <span>
              <span className="text-[#9a958b]">Grain:</span>{' '}
              <span className="text-[#f59e0b] font-semibold">{meta.resources.grain}</span>
            </span>
            <span>
              <span className="text-[#9a958b]">Feathers:</span>{' '}
              <span className="text-[#38bdf8] font-semibold">{meta.resources.arcaneFeathers}</span>
            </span>
            <span>
              <span className="text-[#9a958b]">Yolks:</span>{' '}
              <span className="text-[#4ade80] font-semibold">{meta.resources.vitalityYolks}</span>
            </span>
            <span>
              <span className="text-[#9a958b]">Spores:</span>{' '}
              <span className="text-[#c084fc] font-semibold">{meta.resources.mutagenSpores}</span>
            </span>
          </div>

          {inDungeon && (
            <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                disabled={meta.resources.vitalityYolks < 2}
                onClick={onCraftYolkHeal}
                className="min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-sm bg-[#1f2c22] hover:bg-[#293d2d] disabled:opacity-40 border border-[#4ade80]/40 text-[#86efac] text-[11px] font-medium cursor-pointer disabled:cursor-not-allowed text-center"
              >
                <span className="sm:hidden">Yolk Heal (2Y → +35 HP)</span>
                <span className="hidden sm:inline">Brew Yolk Salve (2 Yolks → +35 HP)</span>
              </button>
              <button
                type="button"
                disabled={meta.resources.arcaneFeathers < 3}
                onClick={onCraftFeatherMana}
                className="min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-sm bg-[#1a2636] hover:bg-[#22344b] disabled:opacity-40 border border-[#38bdf8]/40 text-[#7dd3fc] text-[11px] font-medium cursor-pointer disabled:cursor-not-allowed text-center"
              >
                <span className="sm:hidden">Feather MP (3F → +20 MP)</span>
                <span className="hidden sm:inline">Feather Infusion (3 Feathers → +20 MP)</span>
              </button>
            </div>
          )}
        </div>

        {/* TAB CONTENT */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* TAB 1: FLOCK & ACTIVE COMPANION */}
          {tab === 'flock' && (
            <div className="space-y-4">
              {!canAccessDnaShrine && (
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-md bg-[#121923] border border-[#38bdf8]/30 text-xs text-[#bae6fd]">
                  <Lock className="w-4 h-4 text-[#38bdf8] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <span className="font-semibold text-[#e0f2fe]">DNA Shrine Required for Breeding &amp; Sequencing:</span>{' '}
                    You can swap your active Battle Chicken at any time. To breed offspring or inspect DNA strands, find a glowing blue{' '}
                    <span className="text-[#fde047] font-medium">Crypt DNA Shrine</span> on any dungeon floor and approach it.
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9a958b]">
                <span>
                  Lost companion HP stays lost when unequipped, and resting unequipped birds steadily recover HP over time and turns.
                </span>
                <span className="font-mono-tabular shrink-0">
                  Discovered Breeds: {meta.discoveredBreeds.length}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {meta.chickens.map((ch) => {
                  const isActive = ch.id === meta.activeChickenId;
                  const maxHp = getChickenMaxHp(gameState.hero, ch);
                  const curHp = inDungeon ? getChickenCurrentHp(gameState, ch) : maxHp;
                  const hpPct = Math.max(0, Math.min(100, (curHp / Math.max(1, maxHp)) * 100));
                  const isKo = inDungeon && curHp <= 0;
                  const isResting = inDungeon && !isActive && curHp < maxHp;

                  return (
                    <div
                      key={ch.id}
                      className={`p-4 rounded-md border flex flex-col justify-between gap-3 transition-colors ${
                        isActive
                          ? 'bg-[#211e18] border-[#e59a38]/75'
                          : 'bg-[#191d25] border-[#e2d6c2]/14'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <ChickenAvatar chicken={ch} size={58} className="shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#f0eae0] truncate">{ch.name}</span>
                            <span
                              className="text-[11px] font-semibold shrink-0"
                              style={{ color: TIER_TEXT_COLORS[ch.breedTier] }}
                            >
                              {ch.breedTier}
                            </span>
                          </div>
                          <div className="text-xs text-[#d6cfc2] truncate">{ch.breedName}</div>
                          <div className="text-[11px] text-[#9a958b] font-mono-tabular mt-0.5">
                            Gen {ch.generation} · {ch.stats.elementalAffinity.toUpperCase()}
                          </div>
                        </div>
                      </div>

                      {/* Persistent Health & Resting Recovery Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                          <span className={isKo ? 'text-[#f87171] font-semibold' : 'text-[#d6cfc2]'}>
                            HP {curHp}/{maxHp}
                          </span>
                          <span
                            className={
                              isKo
                                ? 'text-[#f87171]'
                                : isResting
                                  ? 'text-[#4ade80]'
                                  : isActive
                                    ? 'text-[#fbbf24]'
                                    : 'text-[#9a958b]'
                            }
                          >
                            {isKo
                              ? isActive
                                ? 'KO · Unequip to Heal'
                                : 'Resting (Recovering)'
                              : isResting
                                ? 'Resting (+HP/time)'
                                : isActive
                                  ? 'Deployed'
                                  : 'Ready'}
                          </span>
                        </div>
                        <div className="h-2 bg-[#0b0d11] rounded-xs overflow-hidden border border-white/10">
                          <div
                            className={`h-full transition-[width] duration-300 ${
                              isKo
                                ? 'bg-[#ef4444]'
                                : hpPct < 40
                                  ? 'bg-[#f59e0b]'
                                  : 'bg-[#4ade80]'
                            }`}
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px] font-mono-tabular border-t border-[#e2d6c2]/10 pt-2.5">
                        <div className="flex justify-between">
                          <span className="text-[#9a958b]">ATK / Max</span>
                          <span className="text-[#f0eae0]">{ch.stats.atk} / {maxHp}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9a958b]">Combo</span>
                          <span className="text-[#fbbf24]">+{Math.round(ch.stats.reactionBonus * 100)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9a958b]">Crit / Dodge</span>
                          <span className="text-[#f0eae0]">
                            +{Math.round(ch.stats.critBonus * 100)}% / +{Math.round(ch.stats.dodgeBonus * 100)}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#9a958b]">Yield / 6t</span>
                          <span className="text-[#4ade80]">
                            {ch.stats.grainPerCycle}G {ch.stats.feathersPerCycle > 0 ? `${ch.stats.feathersPerCycle}F` : ''}
                            {ch.stats.yolkPerCycle > 0 ? ` ${ch.stats.yolkPerCycle}Y` : ''}
                          </span>
                        </div>
                      </div>

                      <p className="text-[11px] text-[#a59f94] leading-snug">{ch.traitNote}</p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isActive || isKo}
                          onClick={() => onSelectActiveChicken(ch.id)}
                          className={`flex-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                            isActive
                              ? 'bg-[#2a2519] text-[#e59a38] cursor-default'
                              : isKo
                                ? 'bg-[#241c1e] text-[#9a7b7e] cursor-not-allowed'
                                : 'bg-[#e59a38] hover:bg-[#f0aa4d] text-[#111318] cursor-pointer'
                          }`}
                        >
                          {isActive ? 'Active Companion' : isKo ? 'Recovering (0 HP)' : 'Deploy Companion'}
                        </button>
                        <button
                          type="button"
                          disabled={!canAccessDnaShrine}
                          title={canAccessDnaShrine ? 'Inspect full diploid DNA sequence' : 'Approach a Crypt DNA Shrine to inspect DNA'}
                          onClick={() => {
                            if (!canAccessDnaShrine) return;
                            setInspectId(ch.id);
                            setTab('dna');
                          }}
                          className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-sm bg-[#232833] hover:bg-[#2f3644] disabled:opacity-45 disabled:cursor-not-allowed text-xs text-[#d6cfc2] cursor-pointer whitespace-nowrap flex items-center gap-1"
                        >
                          {!canAccessDnaShrine && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
                          <span>DNA</span>
                        </button>
                        {!isActive && meta.chickens.length > 2 && (
                          <button
                            type="button"
                            onClick={() => onReleaseChicken(ch.id)}
                            aria-label={`Release ${ch.name}`}
                            className="min-h-[38px] sm:min-h-0 px-2 py-1.5 rounded-sm bg-[#271c1e] hover:bg-[#3a2326] text-xs text-[#fca5a5] cursor-pointer"
                            title="Retire bird for +6 Grain"
                          >
                            Retire
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: BREEDING CHAMBER */}
          {tab === 'breed' && canAccessDnaShrine && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Parent Selection & Splicing Options */}
              <div className="lg:col-span-7 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Sire Selector */}
                  <div className="p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 space-y-3">
                    <label htmlFor="sire-select" className="block text-xs font-semibold text-[#e59a38]">
                      Sire (Paternal Strand Donor)
                    </label>
                    <select
                      id="sire-select"
                      value={sire?.id ?? ''}
                      onChange={(e) => setSireId(e.target.value)}
                      className="w-full px-3 py-2 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/20 text-xs text-[#f0eae0]"
                    >
                      {meta.chickens.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.breedName} (Gen {c.generation})
                        </option>
                      ))}
                    </select>
                    {sire && (
                      <div className="flex items-center gap-3 pt-1">
                        <ChickenAvatar chicken={sire} size={52} />
                        <div className="text-xs font-mono-tabular space-y-0.5">
                          <div className="text-[#f0eae0] font-semibold">{sire.breedName}</div>
                          <div className="text-[#9a958b]">ATK {sire.stats.atk} · HP {sire.stats.hp}</div>
                          <div className="text-[#c084fc]">
                            Elite Alleles: {sire.loci.filter((l) => l.tier === 4 || l.maternal !== l.paternal).length}/8
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dam Selector */}
                  <div className="p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 space-y-3">
                    <label htmlFor="dam-select" className="block text-xs font-semibold text-[#38bdf8]">
                      Dam (Maternal Strand Donor)
                    </label>
                    <select
                      id="dam-select"
                      value={dam?.id ?? ''}
                      onChange={(e) => setDamId(e.target.value)}
                      className="w-full px-3 py-2 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/20 text-xs text-[#f0eae0]"
                    >
                      {meta.chickens.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.breedName} (Gen {c.generation})
                        </option>
                      ))}
                    </select>
                    {dam && (
                      <div className="flex items-center gap-3 pt-1">
                        <ChickenAvatar chicken={dam} size={52} />
                        <div className="text-xs font-mono-tabular space-y-0.5">
                          <div className="text-[#f0eae0] font-semibold">{dam.breedName}</div>
                          <div className="text-[#9a958b]">ATK {dam.stats.atk} · HP {dam.stats.hp}</div>
                          <div className="text-[#c084fc]">
                            Elite Alleles: {dam.loci.filter((l) => l.tier === 4 || l.maternal !== l.paternal).length}/8
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Mutagenic & Gene Splicing Modifiers */}
                <div className="p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 space-y-4">
                  <h3 className="text-xs font-semibold text-[#f0eae0]">
                    Alchemical Splicing Controls
                  </h3>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useMutagen}
                      onChange={(e) => setUseMutagen(e.target.checked)}
                      className="mt-0.5 accent-[#c084fc]"
                    />
                    <div className="text-xs">
                      <span className="font-semibold text-[#e9d5ff]">
                        Infuse Mutagenic Spore Catalyst (Costs 1 Spore)
                      </span>
                      <p className="text-[#9a958b] mt-0.5">
                        Increases beneficial point mutation rate by +25%, evolving standard codons upward toward rare recessive elite alleles.
                      </p>
                    </div>
                  </label>

                  <div className="space-y-1.5">
                    <label htmlFor="locus-lock" className="block text-xs font-semibold text-[#7dd3fc]">
                      DNA Locus Splice Lock (Optional · Costs 3 Arcane Feathers)
                    </label>
                    <select
                      id="locus-lock"
                      value={lockedLocus ?? ''}
                      onChange={(e) => setLockedLocus((e.target.value || null) as LocusKey | null)}
                      className="w-full px-3 py-2 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/20 text-xs text-[#f0eae0]"
                    >
                      <option value="">None — Standard Mendelian 50/50 Segregation</option>
                      {GENE_LOCI.map((l) => (
                        <option key={l.key} value={l.key}>
                          Lock {l.key} ({l.name}) — Force highest-tier allele from both parents
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Primary Hatch CTA */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-md bg-[#1b1915] border border-[#e59a38]/35">
                  <div className="text-xs font-mono-tabular text-[#d6cfc2]">
                    Cost: {grainCost} Grain
                    {sporeCost > 0 ? ` · ${sporeCost} Spore` : ''}
                    {featherCost > 0 ? ` · ${featherCost} Feathers` : ''}
                    {sire?.id === dam?.id ? ' · Choose 2 distinct parents' : ''}
                  </div>
                  <button
                    type="button"
                    disabled={!canAffordBreed}
                    onClick={handleHatch}
                    className="px-6 py-2.5 rounded-md bg-[#e59a38] hover:bg-[#f0aa4d] disabled:bg-[#2a2f3a] disabled:text-[#736e65] text-[#111318] font-bold text-xs cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    Breed &amp; Hatch Offspring
                  </button>
                </div>

                {/* Newly Hatched Reveal Banner */}
                {lastHatched && (
                  <div className="p-4 rounded-md bg-[#1b241d] border border-[#4ade80]/50 flex items-center gap-4">
                    <ChickenAvatar chicken={lastHatched} size={62} className="shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[#4ade80]">
                        Hatched New Gen {lastHatched.generation} Fowl!
                      </div>
                      <div className="text-sm font-bold text-[#f0eae0]">
                        {lastHatched.name}{' '}
                        <span style={{ color: TIER_TEXT_COLORS[lastHatched.breedTier] }}>
                          ({lastHatched.breedName} · {lastHatched.breedTier})
                        </span>
                      </div>
                      <div className="text-xs font-mono-tabular text-[#d6cfc2] mt-0.5">
                        ATK {lastHatched.stats.atk} · HP {lastHatched.stats.hp} · Combo +{Math.round(lastHatched.stats.reactionBonus * 100)}%
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectActiveChicken(lastHatched.id)}
                        className="px-3 py-1.5 rounded-sm bg-[#e59a38] text-[#111318] font-semibold text-xs cursor-pointer"
                      >
                        Deploy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectId(lastHatched.id);
                          setTab('dna');
                        }}
                        className="px-3 py-1.5 rounded-sm bg-[#232833] text-[#f0eae0] text-xs cursor-pointer"
                      >
                        View DNA
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Live Punnett Offspring Forecast */}
              <div className="lg:col-span-5 space-y-4">
                {forecast && (
                  <div className="p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 space-y-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#e59a38]">
                        Punnett Offspring Forecast
                      </h3>
                      <p className="text-[11px] text-[#9a958b] mt-0.5">
                        Simulated Mendelian segregation across 8 diploid loci
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs font-mono-tabular">
                      <div className="p-2.5 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/10">
                        <div className="text-[11px] text-[#9a958b]">Exotic+ Breed Odds</div>
                        <div className="text-base font-bold text-[#38bdf8]">
                          {Math.round(forecast.rareBreedChance * 100)}%
                        </div>
                      </div>
                      <div className="p-2.5 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/10">
                        <div className="text-[11px] text-[#9a958b]">Mythic Apex Odds</div>
                        <div className="text-base font-bold text-[#f59e0b]">
                          {Math.round(forecast.mythicChance * 100)}%
                        </div>
                      </div>
                      <div className="p-2.5 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/10">
                        <div className="text-[11px] text-[#9a958b]">Expected ATK</div>
                        <div className="text-sm font-semibold text-[#f0eae0]">
                          {forecast.expectedAtkRange[0]} – {forecast.expectedAtkRange[1]}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/10">
                        <div className="text-[11px] text-[#9a958b]">Expected HP</div>
                        <div className="text-sm font-semibold text-[#f0eae0]">
                          {forecast.expectedHpRange[0]} – {forecast.expectedHpRange[1]}
                        </div>
                      </div>
                    </div>

                    {forecast.possibleRareBreeds.length > 0 && (
                      <div className="text-xs">
                        <div className="text-[#9a958b] mb-1">Achievable Rare Breeds from this pairing:</div>
                        <div className="text-[#fde68a] font-medium">
                          {forecast.possibleRareBreeds.join(' · ')}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 border-t border-[#e2d6c2]/10 pt-3">
                      <div className="text-[11px] font-semibold text-[#c4beb4]">
                        Locus Allele Pool &amp; Recessive Elite Odds
                      </div>
                      {forecast.locusPreviews.map((lp) => (
                        <div key={lp.key} className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                          <span className="text-[#d6cfc2] w-32 shrink-0 whitespace-nowrap">
                            {lp.key} · {lp.name.split(' ')[0]}
                          </span>
                          <span className="text-[#9a958b] truncate flex-1">
                            {lp.candidateAlleles.join('/')}
                          </span>
                          <span
                            className={`whitespace-nowrap shrink-0 ${
                              lp.eliteHomozygousOdds > 0 ? 'text-[#fbbf24] font-semibold' : 'text-[#736e65]'
                            }`}
                          >
                            {Math.round(lp.eliteHomozygousOdds * 100)}% Elite
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DNA SEQUENCE INSPECTOR */}
          {tab === 'dna' && canAccessDnaShrine && inspected && (
            <div className="space-y-6">
              {/* Selector Bar */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14">
                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3 w-full sm:w-auto">
                  <div className="w-full sm:w-auto">
                    <label htmlFor="dna-subject" className="block text-[11px] text-[#9a958b] mb-1">
                      Inspect Specimen Genome
                    </label>
                    <select
                      id="dna-subject"
                      value={inspected.id}
                      onChange={(e) => setInspectId(e.target.value)}
                      className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-1.5 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/20 text-xs text-[#f0eae0]"
                    >
                      {meta.chickens.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.breedName} ({c.breedTier})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="w-full sm:w-auto">
                    <label htmlFor="dna-compare" className="block text-[11px] text-[#9a958b] mb-1">
                      Compare Mate Genome (Optional)
                    </label>
                    <select
                      id="dna-compare"
                      value={compareId}
                      onChange={(e) => setCompareId(e.target.value)}
                      className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-1.5 rounded-sm bg-[#0e1116] border border-[#e2d6c2]/20 text-xs text-[#f0eae0]"
                    >
                      <option value="">None</option>
                      {meta.chickens
                        .filter((c) => c.id !== inspected.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} — {c.breedName}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Base Legend */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular">
                  <span style={{ color: BASE_COLORS.A }}>A Adenine</span>
                  <span style={{ color: BASE_COLORS.T }}>T Thymine</span>
                  <span style={{ color: BASE_COLORS.C }}>C Cytosine</span>
                  <span style={{ color: BASE_COLORS.G }}>G Guanine</span>
                </div>
              </div>

              {/* Full 24-Base Raw Double-Strand Readout */}
              <div className="p-4 rounded-md bg-[#0f1217] border border-[#e2d6c2]/16 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <ChickenAvatar chicken={inspected} size={48} />
                    <div>
                      <div className="text-sm font-bold text-[#f0eae0]">
                        {inspected.name}{' '}
                        <span style={{ color: TIER_TEXT_COLORS[inspected.breedTier] }}>
                          · {inspected.breedName} ({inspected.breedTier})
                        </span>
                      </div>
                      <div className="text-xs text-[#9a958b]">
                        24-Base Diploid Chromosomal Sequence · Recessive Elite alleles express only when Homozygous (both strands match)
                      </div>
                    </div>
                  </div>
                </div>

                {/* Maternal 5' -> 3' & Paternal 3' -> 5' Strands */}
                <div className="space-y-2 overflow-x-auto pb-1">
                  <div className="flex items-center gap-2 min-w-max">
                    <span className="w-24 text-[11px] font-mono-tabular text-[#38bdf8] shrink-0">
                      Maternal 5&apos;→3&apos;
                    </span>
                    <div className="flex items-center gap-2">
                      {inspected.loci.map((l) => (
                        <div key={`m-${l.key}`} className="flex flex-col items-center gap-0.5">
                          <span className="text-[10px] font-mono-tabular text-[#736e65]">{l.key}</span>
                          <NucleotideCodon codon={l.maternal} highlight={l.isRecessiveElite} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 min-w-max">
                    <span className="w-24 text-[11px] font-mono-tabular text-[#e59a38] shrink-0">
                      Paternal 3&apos;→5&apos;
                    </span>
                    <div className="flex items-center gap-2">
                      {inspected.loci.map((l) => (
                        <NucleotideCodon key={`p-${l.key}`} codon={l.paternal} highlight={l.isRecessiveElite} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile 8-Locus Stacked Cards (< md) */}
              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {inspected.loci.map((locus, idx) => {
                  const compLocus = compared?.loci[idx];
                  return (
                    <div
                      key={`mob-${locus.key}`}
                      className="p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-tabular text-xs font-bold text-[#e59a38]">{locus.key}</span>
                          <span className="text-xs text-[#d6cfc2] ml-2">{locus.name}</span>
                        </div>
                        <span
                          className={`text-[10.5px] font-mono-tabular ${
                            locus.isRecessiveElite
                              ? 'text-[#fbbf24] font-semibold'
                              : locus.zygosity === 'homozygous'
                                ? 'text-[#4ade80]'
                                : 'text-[#9a958b]'
                          }`}
                        >
                          {locus.isRecessiveElite ? 'ELITE' : locus.zygosity === 'homozygous' ? 'Homozygous' : 'Carrier'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#9a958b]">Strands:</span>
                          <NucleotideCodon codon={locus.maternal} />
                          <span className="text-[#736e65]">/</span>
                          <NucleotideCodon codon={locus.paternal} />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#9a958b]">Active:</span>
                          <NucleotideCodon codon={locus.expressed} highlight={locus.isRecessiveElite} />
                        </div>
                      </div>
                      <div className="text-xs text-[#f0eae0]">
                        <span className="font-medium">{locus.traitLabel}</span>
                        <span className="text-[#9a958b]"> · {locus.statSummary}</span>
                      </div>
                      {compLocus && (
                        <div className="pt-1.5 border-t border-[#e2d6c2]/10 flex items-center gap-2 text-[11px] font-mono-tabular text-[#9a958b]">
                          <span>{compared?.name}:</span>
                          <NucleotideCodon codon={compLocus.maternal} />
                          <span>/</span>
                          <NucleotideCodon codon={compLocus.paternal} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop 8-Locus Detailed Decoder Table (md:) */}
              <div className="hidden md:block overflow-x-auto border border-[#e2d6c2]/14 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#191d25] text-[#9a958b] border-b border-[#e2d6c2]/14">
                      <th className="py-2.5 px-3 font-medium">Locus</th>
                      <th className="py-2.5 px-3 font-medium">Maternal / Paternal</th>
                      <th className="py-2.5 px-3 font-medium">Expressed</th>
                      <th className="py-2.5 px-3 font-medium">Zygosity</th>
                      <th className="py-2.5 px-3 font-medium">Active Trait &amp; Effect</th>
                      {compared && <th className="py-2.5 px-3 font-medium">{compared.name} Alleles</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2d6c2]/10 font-mono-tabular">
                    {inspected.loci.map((locus, idx) => {
                      const compLocus = compared?.loci[idx];
                      return (
                        <tr key={locus.key} className="bg-[#14171d] hover:bg-[#191d25]">
                          <td className="py-2.5 px-3">
                            <span className="font-bold text-[#e59a38]">{locus.key}</span>
                            <div className="text-[11px] font-sans text-[#9a958b]">{locus.name}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <NucleotideCodon codon={locus.maternal} />
                              <span className="text-[#736e65]">/</span>
                              <NucleotideCodon codon={locus.paternal} />
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <NucleotideCodon codon={locus.expressed} highlight={locus.isRecessiveElite} />
                          </td>
                          <td className="py-2.5 px-3 text-[11px]">
                            <span
                              className={
                                locus.isRecessiveElite
                                  ? 'text-[#fbbf24] font-semibold'
                                  : locus.zygosity === 'homozygous'
                                    ? 'text-[#4ade80]'
                                    : 'text-[#c4beb4]'
                              }
                            >
                              {locus.isRecessiveElite
                                ? 'HOMOZYGOUS ELITE'
                                : locus.zygosity === 'homozygous'
                                  ? 'Homozygous'
                                  : 'Heterozygous (Carrier)'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-sans">
                            <div className="text-[#f0eae0] font-medium">{locus.traitLabel}</div>
                            <div className="text-[11px] text-[#9a958b]">{locus.statSummary}</div>
                          </td>
                          {compLocus && (
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1">
                                <NucleotideCodon codon={compLocus.maternal} />
                                <span className="text-[#736e65]">/</span>
                                <NucleotideCodon codon={compLocus.paternal} />
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Rare Breed Genetic Codex */}
              <div className="p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#e59a38]">
                  Rare Breed Genetic Blueprints
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {RARE_BREED_RECIPES.map((recipe) => {
                    const discovered = meta.discoveredBreeds.includes(recipe.name);
                    return (
                      <div
                        key={recipe.name}
                        className="p-3 rounded-sm bg-[#12151b] border border-[#e2d6c2]/12 space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#f0eae0]">{recipe.name}</span>
                          <span style={{ color: TIER_TEXT_COLORS[recipe.tier] }} className="font-semibold text-[11px]">
                            {discovered ? `${recipe.tier} · Owned` : recipe.tier}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#fde68a]">{recipe.hint}</div>
                        <p className="text-[11px] text-[#9a958b] leading-snug">{recipe.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
