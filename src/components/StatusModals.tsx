import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Chicken, GameState, MetaProgress } from '../game/types';

interface PauseModalProps {
  gameState: GameState;
  muted: boolean;
  onToggleMute: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  gameState,
  muted,
  onToggleMute,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-md max-h-[94dvh] overflow-y-auto bg-[#14171d] border border-[#e2d6c2]/24 rounded-lg p-5 sm:p-6 shadow-2xl space-y-5 sm:space-y-6">
        <div className="text-center space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#f0eae0] tracking-wide">
            Expedition Paused
          </h2>
          <p className="text-xs text-[#9a958b] font-mono-tabular">
            Floor {gameState.floor} · Turn {gameState.turn} · Seed #{gameState.seed}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center font-mono-tabular">
          <div className="p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/12">
            <div className="text-[11px] text-[#9a958b]">Kills</div>
            <div className="text-lg font-bold text-[#f0eae0]">{gameState.kills}</div>
          </div>
          <div className="p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/12">
            <div className="text-[11px] text-[#9a958b]">Combos</div>
            <div className="text-lg font-bold text-[#fbbf24]">{gameState.combosTriggered}</div>
          </div>
          <div className="p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/12">
            <div className="text-[11px] text-[#9a958b]">Hero Lvl</div>
            <div className="text-lg font-bold text-[#38bdf8]">{gameState.hero.level}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] py-3 rounded-md bg-[#e59a38] hover:bg-[#f0aa4d] active:bg-[#d1872a] text-[#111318] font-semibold text-sm cursor-pointer transition-colors"
          >
            Resume Expedition
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="w-full min-h-[44px] py-2.5 rounded-md bg-[#191d25] hover:bg-[#232935] border border-[#e2d6c2]/14 text-[#d6cfc2] font-medium text-xs cursor-pointer transition-colors flex items-center justify-center gap-2"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4 text-[#e59a38]" />}
            <span>{muted ? 'Audio Muted — Tap to Unmute' : 'Audio On — Tap to Mute'}</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[44px] py-2.5 rounded-md bg-[#1e232d] hover:bg-[#282f3d] border border-[#e2d6c2]/16 text-[#f0eae0] font-medium text-xs cursor-pointer transition-colors"
          >
            Abandon &amp; Start Fresh Seed
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full min-h-[44px] py-2.5 rounded-md bg-transparent hover:bg-[#1e232d] text-[#a59f94] hover:text-[#f0eae0] font-medium text-xs cursor-pointer transition-colors"
          >
            Return to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  gameState: GameState;
  activeChicken: Chicken | null;
  meta: MetaProgress;
  onStartNewRun: () => void;
  onOpenCoop: () => void;
  onReturnTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  gameState,
  activeChicken,
  meta,
  onStartNewRun,
  onOpenCoop,
  onReturnTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Permadeath Defeat Summary"
    >
      <div className="w-full max-w-lg max-h-[94dvh] overflow-y-auto bg-[#14171d] border border-[#ef4444]/40 rounded-lg p-5 sm:p-6 shadow-2xl space-y-5 sm:space-y-6">
        <div className="text-center space-y-1.5">
          <div className="text-xs font-mono-tabular text-[#f87171] tracking-widest">
            PERMADEATH · RUN ARCHIVED
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f0eae0] tracking-wide">
            Expedition Fallen
          </h2>
          <p className="text-xs text-[#c4beb4]">{gameState.causeOfDeath}</p>
          <p className="text-[11px] text-[#9a958b]">
            All run equipment, hero levels, and floor progress have been permanently lost. Your Sanctum Coop bloodlines endure for the next descent.
          </p>
        </div>

        {/* 3 Key Run Metrics */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center font-mono-tabular">
          <div className="p-2.5 sm:p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/12">
            <div className="text-[11px] text-[#9a958b]">Floor Reached</div>
            <div className="text-lg sm:text-xl font-bold text-[#e59a38]">
              {gameState.floor} <span className="text-[11px] text-[#9a958b]">/ Best {meta.bestFloor}</span>
            </div>
          </div>
          <div className="p-2.5 sm:p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/12">
            <div className="text-[11px] text-[#9a958b]">Enemies Slain</div>
            <div className="text-lg sm:text-xl font-bold text-[#f0eae0]">{gameState.kills}</div>
          </div>
          <div className="p-2.5 sm:p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/12">
            <div className="text-[11px] text-[#9a958b]">Combos</div>
            <div className="text-lg sm:text-xl font-bold text-[#fbbf24]">{gameState.combosTriggered}</div>
          </div>
        </div>

        {/* Companion & Fallen Chronicles */}
        <div className="p-3.5 rounded-md bg-[#101318] border border-[#e2d6c2]/12 space-y-2 text-xs">
          <div className="flex justify-between gap-2 text-[#d6cfc2]">
            <span className="shrink-0">Active Companion</span>
            <span className="font-semibold text-right truncate">
              {activeChicken ? `${activeChicken.name} (${activeChicken.breedName})` : 'None'}
            </span>
          </div>
          <div className="flex justify-between gap-2 text-[#9a958b] font-mono-tabular">
            <span>Turns Survived · Level</span>
            <span>{gameState.turn} turns · Lv {gameState.hero.level}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onStartNewRun}
            className="flex-1 min-h-[46px] py-3 px-4 rounded-md bg-[#e59a38] hover:bg-[#f0aa4d] active:bg-[#d1872a] text-[#111318] font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
          >
            Begin New Expedition
          </button>
          <button
            type="button"
            onClick={onOpenCoop}
            className="min-h-[44px] py-3 px-4 rounded-md bg-[#1e232d] hover:bg-[#282f3d] border border-[#e2d6c2]/16 text-[#f0eae0] font-medium text-xs cursor-pointer transition-colors whitespace-nowrap"
          >
            Choose Next Companion
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="min-h-[44px] py-3 px-3 rounded-md bg-transparent hover:bg-[#1e232d] text-[#a59f94] text-xs cursor-pointer transition-colors"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
