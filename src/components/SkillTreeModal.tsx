import React, { useState } from 'react';
import { GameState, SkillBranch, SkillNode } from '../game/types';
import { canUnlockSkill, SKILL_BRANCH_META, SKILL_TREE } from '../game/skills';

interface SkillTreeModalProps {
  gameState: GameState;
  onUnlockSkill: (skillId: string) => void;
  onClose: () => void;
}

const BRANCHES: SkillBranch[] = ['pyro_alchemy', 'cryo_voltaic', 'vanguard_flock'];

export const SkillTreeModal: React.FC<SkillTreeModalProps> = ({
  gameState,
  onUnlockSkill,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string>(SKILL_TREE[0].id);
  const { unlockedSkills, skillPoints } = gameState.hero;
  const selectedNode = SKILL_TREE.find((n) => n.id === selectedId) ?? SKILL_TREE[0];

  const canBuySelected = canUnlockSkill(selectedNode.id, unlockedSkills, skillPoints);
  const isSelectedUnlocked = unlockedSkills.includes(selectedNode.id);

  return (
    <div
      className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Character Skill Tree"
    >
      <div className="w-full max-w-5xl max-h-[94dvh] bg-[#14171d] border border-[#e2d6c2]/22 rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-[#e2d6c2]/14 bg-[#191d25]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#f0eae0] tracking-wide truncate">
              <span className="sm:hidden">Skill Tree</span>
              <span className="hidden sm:inline">Arcane &amp; Vanguard Skill Tree</span>
            </h2>
            <p className="hidden sm:block text-xs text-[#9a958b] mt-0.5">
              Customize elemental combos, combat survivability, and battle-chicken bloodline synergy
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right font-mono-tabular">
              <div className="text-[10px] sm:text-[11px] text-[#9a958b]">Points</div>
              <div className="text-base sm:text-lg font-bold text-[#e59a38] leading-tight">{skillPoints} SP</div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Skill Tree"
              className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-md bg-[#232833] hover:bg-[#2e3544] text-xs font-medium text-[#f0eae0] cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>

        {/* Three-Branch Interactive Node Graph */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {BRANCHES.map((branchKey) => {
              const meta = SKILL_BRANCH_META[branchKey];
              const nodes = SKILL_TREE.filter((n) => n.branch === branchKey);

              // Group by tier (1..4)
              const tiers: Array<SkillNode[]> = [1, 2, 3, 4].map((t) =>
                nodes.filter((n) => n.tier === t)
              );

              return (
                <section
                  key={branchKey}
                  className="bg-[#191d25] border border-[#e2d6c2]/12 rounded-md p-4 flex flex-col gap-4"
                >
                  <div className="border-b border-[#e2d6c2]/10 pb-3">
                    <h3
                      className="font-display text-base font-bold"
                      style={{ color: meta.accent }}
                    >
                      {meta.title}
                    </h3>
                    <p className="text-xs text-[#9a958b] mt-0.5">{meta.subtitle}</p>
                  </div>

                  {/* Visual Tier Progression with Connector Indicators */}
                  <div className="flex flex-col gap-3 flex-1">
                    {tiers.map((tierNodes, tIdx) => (
                      <div key={tIdx} className="space-y-2">
                        {tIdx > 0 && (
                          <div className="flex justify-center" aria-hidden="true">
                            <div className="w-px h-3 bg-[#e2d6c2]/25" />
                          </div>
                        )}
                        <div
                          className={`grid gap-2.5 ${
                            tierNodes.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          {tierNodes.map((node) => {
                            const unlocked = unlockedSkills.includes(node.id);
                            const available = canUnlockSkill(node.id, unlockedSkills, skillPoints);
                            const isSelected = selectedId === node.id;

                            return (
                              <button
                                key={node.id}
                                type="button"
                                onClick={() => setSelectedId(node.id)}
                                className={`p-3 rounded-md border text-left transition-all cursor-pointer ${
                                  unlocked
                                    ? 'bg-[#242c22] border-[#4ade80]/60 text-[#f0eae0]'
                                    : available
                                      ? 'bg-[#262219] border-[#e59a38]/75 text-[#fef3c7] hover:bg-[#312b1f]'
                                      : 'bg-[#14171d] border-[#e2d6c2]/12 text-[#8d877d] hover:border-[#e2d6c2]/25'
                                } ${isSelected ? 'ring-2 ring-[#e59a38]' : ''}`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[11px] font-mono-tabular mb-1">
                                  <span>Tier {node.tier}</span>
                                  <span
                                    className={
                                      unlocked
                                        ? 'text-[#4ade80] font-semibold'
                                        : available
                                          ? 'text-[#fbbf24] font-semibold'
                                          : 'text-[#736e65]'
                                    }
                                  >
                                    {unlocked ? 'UNLOCKED' : `${node.cost} SP`}
                                  </span>
                                </div>
                                <div className="text-xs font-semibold leading-snug text-[#f0eae0]">
                                  {node.name}
                                </div>
                                <div className="text-[11px] text-[#a59f94] mt-1 leading-tight">
                                  {node.effectText}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        {/* Selected Node Action Bar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-[#e2d6c2]/14 bg-[#191d25] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#f0eae0]">
              <span>{selectedNode.name}</span>
              <span className="text-xs font-mono-tabular text-[#9a958b]">
                · T{selectedNode.tier} · {selectedNode.cost} SP
              </span>
            </div>
            <p className="text-xs text-[#c4beb4] mt-0.5">
              {selectedNode.summary} — <span className="text-[#fde68a]">{selectedNode.effectText}</span>
            </p>
            {selectedNode.requires.length > 0 && (
              <p className="text-[11px] text-[#9a958b] mt-1">
                Requires:{' '}
                {selectedNode.requires
                  .map((r) => SKILL_TREE.find((n) => n.id === r)?.name ?? r)
                  .join(', ')}
              </p>
            )}
          </div>
          <div className="shrink-0">
            {isSelectedUnlocked ? (
              <span className="inline-block px-4 py-2 text-xs font-semibold text-[#4ade80] font-mono-tabular">
                Mastery Learned
              </span>
            ) : (
              <button
                type="button"
                disabled={!canBuySelected}
                onClick={() => onUnlockSkill(selectedNode.id)}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-md bg-[#e59a38] hover:bg-[#f0aa4d] disabled:bg-[#2a2f3a] disabled:text-[#736e65] text-[#111318] font-semibold text-xs cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {canBuySelected
                  ? `Unlock ${selectedNode.name} (${selectedNode.cost} SP)`
                  : skillPoints < selectedNode.cost
                    ? 'Insufficient Skill Points'
                    : 'Prerequisite Locked'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
