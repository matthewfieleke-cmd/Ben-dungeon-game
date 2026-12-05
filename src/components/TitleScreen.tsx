import React from 'react';
import { Chicken, MetaProgress } from '../game/types';
import { ChickenAvatar } from './ChickenAvatar';
import { PWAInstallButton } from './PWAInstallButton';
import titleBgSrc from '../assets/images/title_bg_1796497152478.jpg';

interface TitleScreenProps {
  meta: MetaProgress;
  activeChicken: Chicken | null;
  onStartGame: () => void;
  onOpenCoop: () => void;
}

const TITLE_BG_SRC = titleBgSrc;

export const TitleScreen: React.FC<TitleScreenProps> = ({
  meta,
  activeChicken,
  onStartGame,
  onOpenCoop,
}) => {
  return (
    <main
      className="relative w-screen h-[100dvh] overflow-hidden bg-[#0d0f12] text-[#f0eae0] flex flex-col justify-between safe-pt safe-pb"
      aria-label="Emberclutch Title Screen"
    >
      {/* Full-bleed Illustrated Key Art Backdrop (frames battle rooster cleanly on phones too) */}
      <img
        src={TITLE_BG_SRC}
        alt="Armored battle rooster perched before a runed subterranean dungeon archway"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-[76%_28%] md:object-center"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />

      {/* Desktop Left Scrim */}
      <div
        className="hidden md:block absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(11,13,17,0.92) 0%, rgba(11,13,17,0.78) 40%, rgba(11,13,17,0.28) 72%, rgba(11,13,17,0.45) 100%)',
        }}
      />

      {/* Mobile Portrait Bottom-Up Scrim keeping the battle rooster bright in the upper half */}
      <div
        className="block md:hidden absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,13,17,0.25) 0%, rgba(11,13,17,0.45) 36%, rgba(11,13,17,0.92) 64%, rgba(11,13,17,0.97) 100%)',
        }}
      />

      {/* Main Content (Lower thumb zone on mobile, left-third on desktop) */}
      <div className="relative z-10 flex-1 flex items-end md:items-center px-5 pb-4 md:pb-0 md:px-16 lg:px-20">
        <div className="max-w-lg w-full space-y-4 md:space-y-7">
          {/* Bespoke Inline SVG Title Crest Emblem */}
          <div>
            <svg
              viewBox="0 0 436 112"
              className="w-full max-w-[350px] sm:max-w-[420px] h-auto"
              role="img"
              aria-label="Emberclutch: Crypts and Genomes"
            >
              <defs>
                <linearGradient id="crestGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="55%" stopColor="#e59a38" />
                  <stop offset="100%" stopColor="#9a5b13" />
                </linearGradient>
              </defs>
              {/* Carved crest divider & DNA-spur emblem */}
              <g transform="translate(0, 6)">
                <path d="M4 22 L42 22 M58 22 L190 22" stroke="#e59a38" strokeOpacity="0.55" strokeWidth="1.2" />
                <polygon points="50,12 56,22 50,32 44,22" fill="none" stroke="#e59a38" strokeWidth="1.6" />
                <circle cx="50" cy="22" r="2.5" fill="#fde68a" />
              </g>
              {/* Primary Carved Display Wordmark */}
              <text
                x="2"
                y="78"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="800"
                fontSize="45"
                letterSpacing="2.8"
                fill="url(#crestGold)"
                stroke="#0b0d11"
                strokeWidth="4"
                paintOrder="stroke fill"
              >
                EMBERCLUTCH
              </text>
              <text
                x="3"
                y="102"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="500"
                fontSize="11.2"
                letterSpacing="1.5"
                fill="#d6cfc2"
              >
                FIRST-PERSON 3D CRYPTS · ELEMENTAL MAGIC · AVIAN DNA
              </text>
            </svg>
          </div>

          {/* Active Battle Companion Preview Strip (unboxed hairline framing) */}
          {activeChicken && (
            <div className="flex items-center gap-3.5 py-2.5 px-3.5 border border-[#e2d6c2]/15 bg-[#14171d]/88 rounded-md max-w-md">
              <ChickenAvatar chicken={activeChicken} size={48} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-[#9a958b]">Active Battle Companion</div>
                <div className="text-sm font-semibold text-[#f0eae0] truncate">
                  {activeChicken.name} <span className="text-[#9a958b] font-normal">· {activeChicken.breedName}</span>
                </div>
                <div className="text-xs font-mono-tabular text-[#d6cfc2] mt-0.5">
                  ATK {activeChicken.stats.atk} · HP {activeChicken.stats.hp} · Combo +{Math.round(activeChicken.stats.reactionBonus * 100)}%
                </div>
              </div>
            </div>
          )}

          {/* Primary + Secondary CTAs (Full-width 48px touch targets on mobile) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStartGame}
              className="min-h-[48px] px-7 py-3.5 rounded-md bg-[#e59a38] hover:bg-[#f0aa4d] active:scale-[0.99] text-[#111318] font-semibold text-sm tracking-wide transition-all cursor-pointer shadow-[0_6px_24px_rgba(229,154,56,0.28)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#fde68a]"
            >
              Start Expedition
            </button>
            <button
              type="button"
              onClick={onOpenCoop}
              className="min-h-[48px] px-5 py-3.5 rounded-md bg-[#1c2028]/92 hover:bg-[#262c37] border border-[#e2d6c2]/20 text-[#f0eae0] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e59a38]"
            >
              Battle Flock ({meta.chickens.length})
            </button>
            <PWAInstallButton />
          </div>

          {/* Quiet Historical Run Metadata (unboxed text, zero pills) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#a59f94] font-mono-tabular pt-0.5">
            <span>Best Floor {meta.bestFloor}</span>
            <span aria-hidden="true">·</span>
            <span>Breeds {meta.discoveredBreeds.length}</span>
            <span aria-hidden="true">·</span>
            <span>Fallen {meta.fallenRuns.length}</span>
            <span aria-hidden="true">·</span>
            <span>Permadeath</span>
          </div>
        </div>
      </div>

      {/* Single Flat Borderless Control Hint Line in Bottom Safe Margin */}
      <footer className="relative z-10 px-5 md:px-16 lg:px-20 pb-3 md:pb-6 text-[11px] md:text-xs text-[#b5afa4] tracking-wide">
        <span className="hidden md:inline">
          WASD Move &amp; Strafe · Q/E or Drag Look · V Strike · X Swap Weapon · 1-5 Spells · F Shrine/Stairs · G Flock · Esc Pause
        </span>
        <span className="inline md:hidden">
          Drag to look in 3D · Tap Strike/Swap · Use 3D thumb pad &amp; spells
        </span>
      </footer>
    </main>
  );
};
