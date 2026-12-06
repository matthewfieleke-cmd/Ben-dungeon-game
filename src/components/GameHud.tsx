import React, { useEffect, useRef } from 'react';
import { Chicken, CoopResources, GameState, Point, SpellId } from '../game/types';
import { SPELL_DEFINITIONS } from '../game/skills';
import { isAtDnaShrine } from '../game/engine';
import { FACING_DELTAS, RelativeMoveDir } from '../game/firstPerson';
import { getWeaponArchetype, WEAPON_SPECS } from '../game/weapons';
import { ChickenAvatar } from './ChickenAvatar';
import { WeaponIcon } from './WeaponIcon';

interface GameHudProps {
  gameState: GameState;
  activeChicken: Chicken | null;
  resources: CoopResources;
  hoverTile: Point | null;
  muted: boolean;
  hudCollapsed: boolean;
  onToggleHudCollapse: () => void;
  onRelativeMove: (dir: RelativeMoveDir) => void;
  onTurnStep: (deltaSteps: number) => void;
  onWeaponAttack: () => void;
  onCycleWeapon: () => void;
  onSelectSpell: (spell: SpellId | null) => void;
  onWait: () => void;
  onInteractTile: () => void;
  onOpenSkills: () => void;
  onOpenInventory: () => void;
  onOpenCoop: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const SURFACE_LABELS: Record<string, string> = {
  none: 'Stone Floor',
  grass: 'Lush Crypt Grass (Ignites into Brushfire · Freezes into Hoarfrost)',
  water: 'Crystal Water Pool (Conducts Lightning · Freezes into Ice)',
  oil: 'Iridescent Pitch Oil (Ignites violently with Fire)',
  fire: 'Burning Flames (Deals Fire DoT · Melts Ice)',
  ice: 'Frozen Ice (Melts into Steam with Fire)',
  toxic_gas: 'Toxic Gas (Explodes with Fire · Poisons)',
  steam: 'Scalding Steam (Blocks LoS · Storm Surge with Volt)',
  electrified_water: 'Electrified Water (High Shock Damage)',
  bramble: 'Dry Brambles (Burns into Wildfire)',
};

const COMPASS_NAMES: Record<number, string> = {
  0: 'North',
  1: 'East',
  2: 'South',
  3: 'West',
};

export const GameHud: React.FC<GameHudProps> = ({
  gameState,
  activeChicken,
  resources,
  hoverTile,
  muted,
  hudCollapsed,
  onToggleHudCollapse,
  onRelativeMove,
  onTurnStep,
  onWeaponAttack,
  onCycleWeapon,
  onSelectSpell,
  onWait,
  onInteractTile,
  onOpenSkills,
  onOpenInventory,
  onOpenCoop,
  onToggleMute,
  onPause,
}) => {
  const { hero, companion } = gameState;
  const equippedWeapon = hero.equipment.weapon;
  const activeWeaponArch = getWeaponArchetype(equippedWeapon);
  const activeWeaponSpec = WEAPON_SPECS[activeWeaponArch];
  const spareWeaponCount = hero.inventory.filter(
    (item) => item.kind === 'equipment' && item.slot === 'weapon'
  ).length;
  const hpPct = Math.max(0, Math.min(100, (hero.hp / Math.max(1, hero.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hero.mp / Math.max(1, hero.maxMp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hero.xp / Math.max(1, hero.xpToNext)) * 100));

  // Trailing damage ghost bar ref
  const ghostHpRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ghostHpRef.current;
    if (!el) return;
    const t = window.setTimeout(() => {
      el.style.width = `${hpPct}%`;
    }, 260);
    return () => window.clearTimeout(t);
  }, [hpPct]);

  const standingTile = gameState.tiles[hero.y]?.[hero.x];
  const canDescend = standingTile?.terrain === 'stairs';
  const onShrine = isAtDnaShrine(gameState);
  const facingMeta = FACING_DELTAS[hero.facing] ?? FACING_DELTAS[0];

  const hoveredTarget = (() => {
    if (!hoverTile) return null;
    const t = gameState.tiles[hoverTile.y]?.[hoverTile.x];
    if (!t || !t.explored) return null;
    if (t.terrain === 'wall') return { label: 'Dungeon Wall', kind: 'wall' as const };
    const enemy = gameState.enemies.find(
      (e) => e.hp > 0 && e.x === hoverTile.x && e.y === hoverTile.y && t.visible
    );
    if (enemy) {
      const statuses = [
        enemy.status.shield > 0 ? `Shield ${enemy.status.shield}` : '',
        enemy.status.burning > 0 ? 'Burning' : '',
        enemy.status.frozen > 0 ? 'Frozen' : '',
        enemy.status.shocked > 0 ? 'Shocked' : '',
        enemy.status.poisoned > 0 ? 'Poisoned' : '',
        enemy.status.oiled > 0 ? 'Oiled' : '',
      ].filter(Boolean);
      const intentTag = enemy.telegraph
        ? `⚠ ${enemy.telegraph.moveName ?? enemy.telegraph.kind.toUpperCase()}`
        : enemy.intentLabel ?? '';
      return {
        label: `${enemy.name} · HP ${Math.round(enemy.hp)}/${Math.round(enemy.maxHp)}${intentTag ? ` · ${intentTag}` : ''}${statuses.length ? ` · ${statuses.join(', ')}` : ''}`,
        kind: 'enemy' as const,
      };
    }
    if (t.terrain === 'stairs') {
      return {
        label: 'Spiral Stairs Down — Step onto stairs and press [F] to descend',
        kind: 'stairs' as const,
      };
    }
    if (t.terrain === 'shrine') {
      return {
        label: 'Crypt DNA Shrine — Approach & press [F] to breed and inspect DNA',
        kind: 'shrine' as const,
      };
    }
    const loot = gameState.groundLoot.find((l) => l.x === hoverTile.x && l.y === hoverTile.y && t.visible);
    if (loot) {
      return {
        label: `${loot.item.name} (${loot.item.rarity}) — Step onto tile to collect`,
        kind: 'loot' as const,
      };
    }
    return {
      label: SURFACE_LABELS[t.surface] ?? 'Stone Floor',
      kind: t.surface !== 'none' ? ('surface' as const) : ('floor' as const),
    };
  })();

  const availableSpells: SpellId[] = ['firebolt', 'frost_nova', 'chain_lightning', 'oil_flask'];
  if (hero.unlockedSkills.includes('pyro_nova')) {
    availableSpells.push('solar_flare');
  }

  const latestLog = gameState.log[0];
  const spellAccents: Record<string, string> = {
    fire: '#ef5b25',
    frost: '#38bdf8',
    lightning: '#facc15',
    oil: '#d97706',
    poison: '#4ade80',
    physical: '#e2e8f0',
  };

  const reticleAccent = gameState.selectedSpell
    ? '#fbbf24'
    : hoveredTarget?.kind === 'enemy'
      ? '#f87171'
      : hoveredTarget?.kind === 'shrine'
        ? '#c084fc'
        : hoveredTarget?.kind === 'stairs' || hoveredTarget?.kind === 'loot'
          ? '#fde68a'
          : '#e2d6c2';

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-2.5 sm:p-3.5 md:p-4 safe-pt safe-pb">
      {/* Subtle Peripheral Low-HP Vignette */}
      {hpPct < 32 && (
        <div
          className="fixed inset-0 pointer-events-none z-0"
          style={{
            boxShadow: 'inset 0 0 96px rgba(220, 38, 38, 0.38)',
          }}
        />
      )}

      {/* First-Person Center Aiming Crosshair (0,0 Gaze Anchor) */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex flex-col items-center"
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" className="w-7 h-7 opacity-85">
          <g stroke="#090b10" strokeWidth="2.8" strokeLinecap="round">
            <line x1="16" y1="5" x2="16" y2="10" />
            <line x1="16" y1="22" x2="16" y2="27" />
            <line x1="5" y1="16" x2="10" y2="16" />
            <line x1="22" y1="16" x2="27" y2="16" />
          </g>
          <g stroke={reticleAccent} strokeWidth="1.5" strokeLinecap="round">
            <line x1="16" y1="5" x2="16" y2="10" />
            <line x1="16" y1="22" x2="16" y2="27" />
            <line x1="5" y1="16" x2="10" y2="16" />
            <line x1="22" y1="16" x2="27" y2="16" />
          </g>
          <circle cx="16" cy="16" r="1.5" fill={reticleAccent} stroke="#090b10" strokeWidth="1" />
        </svg>
        {hoveredTarget && hoveredTarget.kind !== 'floor' && hoveredTarget.kind !== 'wall' && (
          <div className="mt-1.5 px-2 py-0.5 rounded-xs bg-[#0d0f14]/86 border border-[#e2d6c2]/18 text-[11px] font-medium text-[#f0eae0] whitespace-nowrap hud-text-shadow">
            {hoveredTarget.label}
          </div>
        )}
      </div>

      {/* ================= MOBILE TOP BAR (< md) ================= */}
      <div className="relative z-10 flex md:hidden items-center justify-between gap-2 w-full">
        {/* Compact Vitality + Floor + Compass + Companion Capsule */}
        <div
          className="pointer-events-auto flex-1 min-w-0 bg-[#14171d]/94 border border-[#e2d6c2]/18 rounded-md px-2.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
          aria-label="Mobile Hero Status"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular leading-none mb-1.5">
            <span className="font-display font-bold text-[#e59a38] whitespace-nowrap">
              F{gameState.floor} · {facingMeta.label}
            </span>
            <span className="text-[#f0eae0] whitespace-nowrap">
              HP {Math.round(hero.hp)}/{Math.round(hero.maxHp)}
            </span>
            <span className="text-[#7dd3fc] whitespace-nowrap">
              MP {Math.round(hero.mp)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-2 bg-[#0b0d11] rounded-xs overflow-hidden border border-white/10">
              <div className="h-full bg-[#dc2626]" style={{ width: `${hpPct}%` }} />
            </div>
            <div className="h-2 bg-[#0b0d11] rounded-xs overflow-hidden border border-white/10">
              <div className="h-full bg-[#2563eb]" style={{ width: `${mpPct}%` }} />
            </div>
          </div>
          {activeChicken && companion && (
            <div className="flex items-center justify-between gap-2 mt-1 text-[10px] text-[#c4beb4] leading-none">
              <span className="truncate">{activeChicken.name}</span>
              <span className="font-mono-tabular text-[#4ade80] shrink-0">
                {companion.hp > 0 ? `${Math.round(companion.hp)} HP` : 'KO'}
              </span>
            </div>
          )}
        </div>

        {/* 44x44 Touch Utility Icons */}
        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSkills();
            }}
            aria-label="Open Skill Tree"
            className="relative w-11 h-11 rounded-md bg-[#14171d]/94 active:bg-[#252b38] border border-[#e2d6c2]/20 flex flex-col items-center justify-center text-[#e59a38]"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="5" r="2.5" />
              <circle cx="6" cy="18" r="2.5" />
              <circle cx="18" cy="18" r="2.5" />
              <path d="M12 7.5V12M12 12L7.5 16M12 12L16.5 16" />
            </svg>
            <span className="text-[9px] text-[#d6cfc2] leading-none mt-0.5">
              {hero.skillPoints > 0 ? `+${hero.skillPoints}SP` : 'Skills'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenInventory();
            }}
            aria-label="Open Inventory and Loot"
            className="w-11 h-11 rounded-md bg-[#14171d]/94 active:bg-[#252b38] border border-[#e2d6c2]/20 flex flex-col items-center justify-center text-[#cbd5e1]"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 7h12l1 13H5L6 7z" />
              <path d="M9 7V5a3 3 0 0 1 6 0v2" />
            </svg>
            <span className="text-[9px] text-[#d6cfc2] leading-none mt-0.5">Loot</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCoop();
            }}
            aria-label={onShrine ? 'Open Crypt DNA Shrine' : 'Open Battle Flock'}
            className={`w-11 h-11 rounded-md bg-[#14171d]/94 active:bg-[#252b38] border flex flex-col items-center justify-center ${
              onShrine
                ? 'border-[#c084fc]/70 text-[#e9d5ff]'
                : 'border-[#e59a38]/45 text-[#fde68a]'
            }`}
          >
            <svg viewBox="0 0 24 24" className={`w-4 h-4 ${onShrine ? 'text-[#c084fc]' : 'text-[#e59a38]'}`} fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M7 3c0 5 10 5 10 10s-10 5-10 8" />
              <path d="M17 3c0 5-10 5-10 10s10 5 10 8" />
            </svg>
            <span className={`text-[9px] leading-none mt-0.5 ${onShrine ? 'text-[#e9d5ff]' : 'text-[#fde68a]'}`}>
              {onShrine ? 'Shrine' : 'Flock'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            className="w-11 h-11 rounded-md bg-[#14171d]/94 active:bg-[#252b38] border border-[#e2d6c2]/20 flex items-center justify-center text-[#d6cfc2]"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* ================= DESKTOP TOP PERIMETER ROW (md:) ================= */}
      <div className="relative z-10 hidden md:flex items-start justify-between gap-4">
        {/* Top-Left Compact Vitality & Companion Cluster */}
        <div
          className="pointer-events-auto bg-[#14171d]/92 border border-[#e2d6c2]/18 rounded-md px-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.65)] w-[312px]"
          aria-label="Hero and Companion Status"
        >
          {/* Floor, Compass & Turn Header */}
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="font-display text-sm font-bold text-[#e59a38] tracking-wide whitespace-nowrap shrink-0">
              Floor {gameState.floor} · {facingMeta.label}
            </span>
            <span className="text-[11px] font-mono-tabular text-[#c4beb4] whitespace-nowrap shrink-0">
              Lvl {hero.level} · Turn {gameState.turn}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#9a958b] mb-2 pb-1.5 border-b border-[#e2d6c2]/10">
            <span className="whitespace-nowrap">Grain {Math.round(resources.grain)}</span>
            <span className="whitespace-nowrap">Yolks {Math.round(resources.vitalityYolks)}</span>
            <span className="whitespace-nowrap">Spores {Math.round(resources.mutagenSpores)}</span>
          </div>

          {/* Hero HP Bar with Trailing Damage Ghost Bar */}
          <div className="space-y-1.5">
            <div>
              <div className="flex justify-between text-[11px] font-mono-tabular mb-0.5">
                <span className="text-[#d6cfc2] font-medium">
                  HP {Math.round(hero.hp)}/{Math.round(hero.maxHp)}
                  {hero.status.shield > 0 ? ` (+${Math.round(hero.status.shield)} Shield)` : ''}
                </span>
                <span className={hpPct < 32 ? 'text-[#f87171] font-semibold' : 'text-[#9a958b]'}>
                  {hpPct < 32 ? 'CRITICAL' : `FACING ${facingMeta.label}`}
                </span>
              </div>
              <div className="relative h-2.5 bg-[#0b0d11] rounded-xs overflow-hidden border border-white/10">
                <div
                  ref={ghostHpRef}
                  className="absolute inset-y-0 left-0 bg-[#fca5a5]/70 transition-[width] duration-300"
                  style={{ width: `${hpPct}%` }}
                />
                <div
                  className="relative h-full bg-[#dc2626] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {/* Hero Mana Bar */}
            <div>
              <div className="flex justify-between text-[11px] font-mono-tabular mb-0.5">
                <span className="text-[#bae6fd]">MP {Math.round(hero.mp)}/{Math.round(hero.maxMp)}</span>
                <span className="text-[#9a958b]">XP {Math.round(hero.xp)}/{Math.round(hero.xpToNext)}</span>
              </div>
              <div className="h-2 bg-[#0b0d11] rounded-xs overflow-hidden border border-white/10">
                <div
                  className="h-full bg-[#2563eb] transition-[width] duration-150"
                  style={{ width: `${mpPct}%` }}
                />
              </div>
              <div className="h-1 bg-[#0b0d11] rounded-xs overflow-hidden mt-1">
                <div
                  className="h-full bg-[#e59a38]"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Active Battle Chicken Compact Readout */}
          {activeChicken && companion && (
            <div className="mt-2.5 pt-2 border-t border-[#e2d6c2]/12 flex items-center gap-2.5">
              <ChickenAvatar chicken={activeChicken} size={34} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#f0eae0] truncate">{activeChicken.name}</span>
                  <span className="font-mono-tabular text-[11px] text-[#4ade80] shrink-0">
                    {companion.hp > 0 ? `${Math.round(companion.hp)}/${Math.round(companion.maxHp)} HP` : 'KO'}
                  </span>
                </div>
                <div className="text-[11px] text-[#9a958b] truncate">
                  {activeChicken.breedName} · +{Math.round(activeChicken.stats.reactionBonus * 100)}% Combo
                </div>
              </div>
            </div>
          )}

          {/* Equipped 3D Weapon & Quick-Swap Strip */}
          <div className="mt-2 pt-2 border-t border-[#e2d6c2]/12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-sm bg-[#0f1218] border border-[#e2d6c2]/14 flex items-center justify-center shrink-0">
                <WeaponIcon item={equippedWeapon} size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#f0eae0] truncate">
                  {equippedWeapon ? equippedWeapon.name : 'Unarmed Gauntlet'}
                </div>
                <div className="text-[10.5px] text-[#e59a38] truncate">
                  {activeWeaponSpec.styleName}
                </div>
              </div>
            </div>
            {spareWeaponCount > 0 && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleWeapon();
                }}
                aria-label="Swap Equipped Weapon [X]"
                className="px-2 py-1.5 rounded-sm bg-[#1b1f28] hover:bg-[#262c39] border border-[#e2d6c2]/18 text-[11px] font-medium text-[#fde68a] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Swap [X]
              </button>
            )}
          </div>
        </div>

        {/* Top-Right Compact Utility Control Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSkills();
            }}
            aria-label="Open Skill Tree"
            className="relative h-10 px-3 rounded-md bg-[#14171d]/92 hover:bg-[#222733] border border-[#e2d6c2]/20 text-xs font-medium text-[#f0eae0] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#e59a38]" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="5" r="2.5" />
              <circle cx="6" cy="18" r="2.5" />
              <circle cx="18" cy="18" r="2.5" />
              <path d="M12 7.5V12M12 12L7.5 16M12 12L16.5 16" />
            </svg>
            <span>Skills [T]</span>
            {hero.skillPoints > 0 && (
              <span className="ml-0.5 text-[11px] font-mono-tabular font-bold text-[#fbbf24]">
                ({hero.skillPoints})
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenInventory();
            }}
            aria-label="Open Inventory and Loot"
            className="h-10 px-3 rounded-md bg-[#14171d]/92 hover:bg-[#222733] border border-[#e2d6c2]/20 text-xs font-medium text-[#f0eae0] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#cbd5e1]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 7h12l1 13H5L6 7z" />
              <path d="M9 7V5a3 3 0 0 1 6 0v2" />
            </svg>
            <span>Loot [I] ({hero.inventory.length})</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCoop();
            }}
            aria-label={onShrine ? 'Open Crypt DNA Shrine' : 'Open Battle Flock'}
            className={`h-10 px-3 rounded-md bg-[#14171d]/92 hover:bg-[#222733] border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              onShrine
                ? 'border-[#c084fc]/70 text-[#e9d5ff]'
                : 'border-[#e59a38]/40 text-[#fde68a]'
            }`}
          >
            <svg viewBox="0 0 24 24" className={`w-4 h-4 ${onShrine ? 'text-[#c084fc]' : 'text-[#e59a38]'}`} fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M7 3c0 5 10 5 10 10s-10 5-10 8" />
              <path d="M17 3c0 5-10 5-10 10s10 5 10 8" />
              <line x1="8" y1="7" x2="16" y2="7" />
              <line x1="8" y1="17" x2="16" y2="17" />
            </svg>
            <span>{onShrine ? 'DNA Shrine [F/G]' : 'Flock [G]'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title="Mute [M]"
            className="w-10 h-10 rounded-md bg-[#14171d]/92 hover:bg-[#222733] border border-[#e2d6c2]/20 text-[#d6cfc2] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.5 5.5a9 9 0 0 1 0 13" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Game"
            title="Pause [P / Esc]"
            className="w-10 h-10 rounded-md bg-[#14171d]/92 hover:bg-[#222733] border border-[#e2d6c2]/20 text-[#d6cfc2] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* ================= MOBILE FIRST-PERSON THUMB-ZONE DECK (< md) ================= */}
      <div className="relative z-10 flex md:hidden flex-col gap-2 w-full">
        {/* Compact 1-line Status / Spell Targeting Prompt */}
        <div className="pointer-events-auto flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#14171d]/92 border border-[#e2d6c2]/14 text-[11px] leading-tight">
          {gameState.selectedSpell ? (
            <>
              <span className="text-[#fbbf24] font-medium truncate">
                Tap a 3D tile to cast {SPELL_DEFINITIONS[gameState.selectedSpell].name}
              </span>
              <button
                type="button"
                onClick={() => onSelectSpell(null)}
                className="px-2.5 py-1 rounded-sm bg-[#2b2218] text-[#fde68a] font-semibold shrink-0"
              >
                Cancel
              </button>
            </>
          ) : (
            <span className="text-[#d6cfc2] truncate">
              {latestLog ? `T${latestLog.turn} · ${latestLog.text}` : 'Drag to look · Tap tiles or use 3D pad'}
            </span>
          )}
        </div>

        {/* Bottom Ergonomic Split: Spells Left + Tactile 3x3 First-Person Pad Right */}
        <div className="flex items-end justify-between gap-2">
          {/* Left: Compact 2-Column Touch Spells + Contextual Action */}
          <div className="pointer-events-auto flex-1 min-w-0 flex flex-col gap-1.5">
            {(canDescend || onShrine) && (
              <button
                type="button"
                onClick={onInteractTile}
                className="w-full min-h-[44px] px-3 py-2 rounded-md bg-[#e59a38] active:bg-[#f0aa4d] text-[#111318] font-bold text-xs shadow-md whitespace-nowrap truncate"
              >
                {canDescend ? `Descend to Floor ${gameState.floor + 1}` : 'Open DNA Shrine (Breed & DNA)'}
              </button>
            )}

            <div className="grid grid-cols-2 gap-1.5 bg-[#14171d]/94 border border-[#e2d6c2]/18 rounded-md p-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.7)]">
              {availableSpells.map((spellId) => {
                const def = SPELL_DEFINITIONS[spellId];
                const cd = hero.spellCooldowns[spellId];
                const disabled = cd > 0 || hero.mp < def.manaCost;
                const isSelected = gameState.selectedSpell === spellId;
                const accent = spellAccents[def.element] ?? '#e59a38';

                const mobileSpellNames: Record<SpellId, string> = {
                  firebolt: 'Firebolt',
                  frost_nova: 'Frost Nova',
                  chain_lightning: 'Lightning',
                  oil_flask: 'Oil Flask',
                  solar_flare: 'Solar Flare',
                };

                return (
                  <button
                    key={spellId}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectSpell(isSelected ? null : spellId)}
                    aria-label={`${def.name} (${def.manaCost} Mana)`}
                    className={`min-h-[44px] px-2 py-1.5 rounded-sm border text-left transition-colors disabled:opacity-40 ${
                      isSelected
                        ? 'bg-[#2a2318] border-[#e59a38] text-[#fef3c7]'
                        : 'bg-[#1b1f28] active:bg-[#282e3b] border-[#e2d6c2]/14 text-[#f0eae0]'
                    }`}
                  >
                    <div
                      className="text-[11px] font-semibold truncate leading-tight"
                      style={{ color: isSelected ? '#fde68a' : accent }}
                    >
                      {mobileSpellNames[spellId]}
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[#9a958b] mt-0.5">
                      {cd > 0 ? `CD ${cd}t` : `${def.manaCost} MP`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: First-Person 3x3 Thumb Pad (Turn L / Forward / Turn R / Strafe L / Wait / Strafe R / Back) */}
          <div
            className="pointer-events-auto shrink-0 grid grid-cols-3 gap-1 bg-[#14171d]/94 border border-[#e2d6c2]/18 rounded-lg p-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.7)]"
            aria-label="First-Person 3D Touch Controls"
          >
            <button
              type="button"
              onClick={() => onTurnStep(-1)}
              aria-label="Turn Left 90 Degrees"
              className="w-11 h-11 rounded-md bg-[#181c24] active:bg-[#e59a38] active:text-[#111318] border border-[#e2d6c2]/20 flex flex-col items-center justify-center text-[#fde68a]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M9 14L4 9l5-5" />
                <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
              </svg>
              <span className="text-[8px] font-semibold leading-none mt-0.5">TURN L</span>
            </button>

            <button
              type="button"
              onClick={() => onRelativeMove('forward')}
              aria-label="Move Forward"
              className="w-11 h-11 rounded-md bg-[#1f2430] active:bg-[#e59a38] active:text-[#111318] border border-[#e2d6c2]/20 flex items-center justify-center text-[#f0eae0]"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M18 15l-6-6-6 6" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => onTurnStep(1)}
              aria-label="Turn Right 90 Degrees"
              className="w-11 h-11 rounded-md bg-[#181c24] active:bg-[#e59a38] active:text-[#111318] border border-[#e2d6c2]/20 flex flex-col items-center justify-center text-[#fde68a]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M15 14l5-5-5-5" />
                <path d="M4 20v-7a4 4 0 0 1 4-4h12" />
              </svg>
              <span className="text-[8px] font-semibold leading-none mt-0.5">TURN R</span>
            </button>

            <button
              type="button"
              onClick={() => onRelativeMove('left')}
              aria-label="Strafe Left"
              className="w-11 h-11 rounded-md bg-[#1f2430] active:bg-[#e59a38] active:text-[#111318] border border-[#e2d6c2]/16 flex items-center justify-center text-[#f0eae0]"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>

            <button
              type="button"
              onClick={onWait}
              aria-label="Wait Turn"
              className="w-11 h-11 rounded-md bg-[#181c24] active:bg-[#2a3140] border border-[#e59a38]/35 flex flex-col items-center justify-center text-[#fde68a]"
            >
              <span className="text-[10px] font-bold leading-none">WAIT</span>
              <span className="text-[9px] font-mono-tabular text-[#9a958b] leading-none mt-0.5">+3MP</span>
            </button>

            <button
              type="button"
              onClick={() => onRelativeMove('right')}
              aria-label="Strafe Right"
              className="w-11 h-11 rounded-md bg-[#1f2430] active:bg-[#e59a38] active:text-[#111318] border border-[#e2d6c2]/16 flex items-center justify-center text-[#f0eae0]"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>

            <button
              type="button"
              onClick={onWeaponAttack}
              aria-label="Strike with Weapon"
              className="w-11 h-11 rounded-md bg-[#281d17] active:bg-[#e59a38] active:text-[#111318] border border-[#e59a38]/45 flex flex-col items-center justify-center text-[#fde68a]"
            >
              <WeaponIcon item={equippedWeapon} size={18} />
              <span className="text-[8px] font-bold leading-none mt-0.5">STRIKE</span>
            </button>
            <button
              type="button"
              onClick={() => onRelativeMove('backward')}
              aria-label="Step Backward"
              className="w-11 h-11 rounded-md bg-[#1f2430] active:bg-[#e59a38] active:text-[#111318] border border-[#e2d6c2]/16 flex items-center justify-center text-[#f0eae0]"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              disabled={spareWeaponCount === 0}
              onClick={onCycleWeapon}
              aria-label="Swap Weapon"
              className="w-11 h-11 rounded-md bg-[#181c24] active:bg-[#2a3140] disabled:opacity-40 border border-[#e2d6c2]/20 flex flex-col items-center justify-center text-[#cbd5e1]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#e59a38]" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
              </svg>
              <span className="text-[8px] font-semibold leading-none mt-0.5">SWAP</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= DESKTOP UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK (md:) ================= */}
      <div className="relative z-10 hidden md:flex flex-col items-center w-full">
        <div className="pointer-events-auto flex flex-col items-center w-full max-w-[min(1140px,96vw)]">
          {/* Collapse / Expand Cinema Toggle Tab */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHudCollapse();
            }}
            aria-expanded={!hudCollapsed}
            aria-label={hudCollapsed ? 'Show Tactical Controls [H]' : 'Hide Tactical Controls [H]'}
            className="px-3.5 py-1 rounded-t-md bg-[#14171d]/92 hover:bg-[#1f2430] border border-b-0 border-[#e2d6c2]/18 text-[11px] font-medium text-[#d6cfc2] cursor-pointer whitespace-nowrap transition-colors"
          >
            {hudCollapsed ? '▴ Show Controls [H]' : '▾ Hide Controls [H]'}
          </button>

          {!hudCollapsed && (
            <div className="w-full bg-[#14171d]/94 border border-[#e2d6c2]/18 rounded-md p-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.72)] flex flex-col gap-2">
              {/* Top Targeting / Control Hint Bar */}
              <div className="flex items-center justify-between gap-4 text-xs px-1">
                {gameState.selectedSpell ? (
                  <span className="text-[#fbbf24] font-medium truncate">
                    Targeting {SPELL_DEFINITIONS[gameState.selectedSpell].name} — Click a 3D tile in range ({SPELL_DEFINITIONS[gameState.selectedSpell].comboHint}) · Esc to cancel
                  </span>
                ) : hoveredTarget ? (
                  <span className="text-[#d6cfc2] truncate">{hoveredTarget.label}</span>
                ) : (
                  <span className="text-[#9a958b] truncate">
                    WASD Move &amp; Strafe · Q/E or Drag Look · V Strike · X Swap Weapon · Click 3D tiles/foes · F Shrine/Stairs
                  </span>
                )}
                <span className="text-[11px] font-mono-tabular text-[#9a958b] whitespace-nowrap shrink-0">
                  Facing {COMPASS_NAMES[hero.facing] ?? facingMeta.label}
                </span>
              </div>

              {/* Unified Dock Row: Turn + Spells + Wait + Interact | Compact Combat Log */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* 90-Degree Camera Turn Buttons */}
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTurnStep(-1);
                    }}
                    aria-label="Turn Left 90 Degrees [Q]"
                    className="px-2.5 py-2 rounded-sm bg-[#1b1f28] hover:bg-[#252a36] border border-[#e2d6c2]/14 text-xs text-[#fde68a] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <div className="font-semibold">↶ [Q]</div>
                    <div className="text-[10px] font-mono-tabular text-[#9a958b]">Turn L</div>
                  </button>

                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTurnStep(1);
                    }}
                    aria-label="Turn Right 90 Degrees [E]"
                    className="px-2.5 py-2 rounded-sm bg-[#1b1f28] hover:bg-[#252a36] border border-[#e2d6c2]/14 text-xs text-[#fde68a] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <div className="font-semibold">[E] ↷</div>
                    <div className="text-[10px] font-mono-tabular text-[#9a958b]">Turn R</div>
                  </button>

                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onWeaponAttack();
                    }}
                    aria-label={`Strike with ${equippedWeapon?.name ?? 'Weapon'} [V]`}
                    className="px-2.5 py-2 rounded-sm bg-[#251c16] hover:bg-[#33261d] border border-[#e59a38]/40 text-xs text-[#fde68a] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <div className="font-semibold">[V] Strike</div>
                    <div className="text-[10px] font-mono-tabular text-[#e59a38] truncate max-w-[92px]">
                      {equippedWeapon ? equippedWeapon.name.split(' ').slice(-1)[0] : 'Melee'}
                    </div>
                  </button>

                  <div className="w-px h-9 bg-[#e2d6c2]/14 mx-0.5" />

                  {/* Elemental Spells */}
                  {availableSpells.map((spellId) => {
                    const def = SPELL_DEFINITIONS[spellId];
                    const cd = hero.spellCooldowns[spellId];
                    const affordable = hero.mp >= def.manaCost;
                    const isSelected = gameState.selectedSpell === spellId;
                    const disabled = cd > 0 || !affordable;
                    const accent = spellAccents[def.element] ?? '#e59a38';

                    return (
                      <button
                        key={spellId}
                        type="button"
                        tabIndex={-1}
                        disabled={disabled}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSelectSpell(isSelected ? null : spellId);
                        }}
                        aria-label={`${def.name} [${def.key}] (${def.manaCost} Mana)`}
                        className={`relative px-2 py-1.5 rounded-sm border text-left transition-colors min-w-[92px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-[#2a2318] border-[#e59a38] text-[#fef3c7]'
                            : 'bg-[#1b1f28] hover:bg-[#252a36] border-[#e2d6c2]/14 text-[#f0eae0]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 text-xs font-semibold whitespace-nowrap">
                          <span className="truncate" style={{ color: isSelected ? '#fde68a' : accent }}>
                            [{def.key}] {def.name}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-tabular text-[#9a958b] mt-0.5 whitespace-nowrap">
                          <span>{def.manaCost} MP</span>
                          <span>{cd > 0 ? `CD ${cd}t` : def.radius > 0 ? `${def.radius * 2 + 1}x${def.radius * 2 + 1}` : 'Single'}</span>
                        </div>
                      </button>
                    );
                  })}

                  <div className="w-px h-9 bg-[#e2d6c2]/14 mx-0.5" />

                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onWait();
                    }}
                    aria-label="Wait Turn [Space]"
                    className="px-2.5 py-2 rounded-sm bg-[#1b1f28] hover:bg-[#252a36] border border-[#e2d6c2]/14 text-xs text-[#d6cfc2] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <div className="font-semibold">[Space] Wait</div>
                    <div className="text-[10.5px] font-mono-tabular text-[#9a958b]">+3 MP</div>
                  </button>

                  {(canDescend || onShrine) && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onInteractTile();
                      }}
                      aria-label={canDescend ? 'Descend to Next Floor [F]' : 'Use Crypt DNA Shrine [F]'}
                      className="px-3 py-2 rounded-sm bg-[#e59a38] hover:bg-[#f0aa4d] text-[#111318] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      <div>{canDescend ? '[F] Descend Floor' : '[F] DNA Shrine'}</div>
                      <div className="text-[10.5px] font-normal">
                        {canDescend ? `Enter Floor ${gameState.floor + 1}` : 'Breed & Inspect DNA'}
                      </div>
                    </button>
                  )}
                </div>

                {/* Integrated Compact Combat & Reaction Feed */}
                <div
                  className="bg-[#0e1117] border border-[#e2d6c2]/12 rounded-sm px-2.5 py-1.5 lg:w-[272px] max-h-[62px] overflow-y-auto shrink-0"
                  aria-label="Combat and Elemental Log"
                >
                  <div className="space-y-1 text-[11px] leading-snug">
                    {gameState.log.slice(0, 6).map((entry) => {
                      const colorClass =
                        entry.tone === 'combo'
                          ? 'text-[#fbbf24] font-medium'
                          : entry.tone === 'danger'
                            ? 'text-[#f87171]'
                            : entry.tone === 'heal'
                              ? 'text-[#4ade80]'
                              : entry.tone === 'loot'
                                ? 'text-[#38bdf8]'
                                : entry.tone === 'breed'
                                  ? 'text-[#c084fc]'
                                  : 'text-[#c4beb4]';
                      return (
                        <div key={entry.id} className={`${colorClass} truncate`}>
                          <span className="font-mono-tabular text-[#736e65] mr-1.5">T{entry.turn}</span>
                          {entry.text}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
