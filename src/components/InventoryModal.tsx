import React from 'react';
import { Chicken, EquipSlot, GameState } from '../game/types';
import { RARITY_COLORS, RARITY_LABELS, SLOT_LABELS } from '../game/loot';
import { getDerivedStats } from '../game/engine';
import { getWeaponArchetype, WEAPON_SPECS } from '../game/weapons';
import { WeaponIcon } from './WeaponIcon';

interface InventoryModalProps {
  gameState: GameState;
  activeChicken: Chicken | null;
  onEquip: (itemId: string) => void;
  onUseConsumable: (itemId: string) => void;
  onSalvage: (itemId: string) => void;
  onClose: () => void;
}

const SLOTS: EquipSlot[] = ['weapon', 'armor', 'relic', 'spur_harness'];

export const InventoryModal: React.FC<InventoryModalProps> = ({
  gameState,
  activeChicken,
  onEquip,
  onUseConsumable,
  onSalvage,
  onClose,
}) => {
  const { hero } = gameState;
  const derived = getDerivedStats(hero, activeChicken);

  return (
    <div
      className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Inventory and Equipment"
    >
      <div className="w-full max-w-5xl max-h-[94dvh] bg-[#14171d] border border-[#e2d6c2]/22 rounded-lg shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-[#e2d6c2]/14 bg-[#191d25]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#f0eae0] tracking-wide truncate">
              Expedition Pack &amp; Loadout
            </h2>
            <p className="hidden sm:block text-xs text-[#9a958b] mt-0.5">
              Equip bespoke 3D weapons and dungeon relics, outfit your battle chicken’s spur harness, or salvage spare loot for Coop Grain
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Inventory"
            className="min-h-[40px] px-3.5 py-2 rounded-md bg-[#232833] hover:bg-[#2e3544] text-xs font-medium text-[#f0eae0] cursor-pointer transition-colors shrink-0"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* Left Column: Equipped Slots & Derived Combat Stats */}
          <div className="lg:col-span-5 space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-[#c4beb4] tracking-wider mb-3">
                Equipped Loadout
              </h3>
              <div className="space-y-2.5">
                {SLOTS.map((slot) => {
                  const item = hero.equipment[slot];
                  const isWeapon = slot === 'weapon' && item;
                  const weaponSpec = isWeapon ? WEAPON_SPECS[getWeaponArchetype(item)] : null;
                  return (
                    <div
                      key={slot}
                      className="p-3 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#9a958b]">
                        <span>{SLOT_LABELS[slot]}</span>
                        {item && (
                          <span style={{ color: RARITY_COLORS[item.rarity] }} className="font-semibold">
                            {RARITY_LABELS[item.rarity]}
                          </span>
                        )}
                      </div>
                      {item ? (
                        <div className="flex items-center gap-2.5 mt-0.5">
                          {isWeapon && (
                            <div className="w-9 h-9 rounded-sm bg-[#11141a] border border-[#e2d6c2]/14 flex items-center justify-center shrink-0">
                              <WeaponIcon item={item} size={28} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-[#f0eae0] truncate">{item.name}</div>
                            {weaponSpec && (
                              <div className="text-[11px] text-[#e59a38] truncate">
                                Style: {weaponSpec.styleName}
                              </div>
                            )}
                            <div className="text-xs font-mono-tabular text-[#c4beb4]">{item.description}</div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-[#736e65] italic">Empty Slot</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Derived Combat Summary */}
            <div className="p-4 rounded-md bg-[#191d25] border border-[#e2d6c2]/14">
              <h3 className="text-xs font-semibold text-[#e59a38] mb-3">
                Derived Combat Attributes
              </h3>
              <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs font-mono-tabular">
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Hero ATK</span>
                  <span className="text-[#f0eae0] font-semibold">{derived.atk}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Hero DEF</span>
                  <span className="text-[#f0eae0] font-semibold">{derived.def}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Spell Power</span>
                  <span className="text-[#38bdf8] font-semibold">+{derived.spellPower}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Crit Chance</span>
                  <span className="text-[#fbbf24] font-semibold">{Math.round(derived.critChance * 100)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Dodge</span>
                  <span className="text-[#f0eae0]">{Math.round(derived.dodgeChance * 100)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Combo Mult</span>
                  <span className="text-[#f97316] font-semibold">x{derived.reactionMultiplier.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">Flock ATK</span>
                  <span className="text-[#4ade80] font-semibold">{derived.companionAtk}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9a958b]">DNA Mut Bonus</span>
                  <span className="text-[#c084fc]">+{Math.round(derived.fertilityBonus * 100)}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Backpack Items */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-[#c4beb4] tracking-wider">
                Satchel ({hero.inventory.length}/18)
              </h3>
              <span className="text-[11px] text-[#9a958b]">
                Salvaging yields Coop Grain for Chicken Breeding
              </span>
            </div>

            {hero.inventory.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-[#e2d6c2]/15 rounded-md text-xs text-[#9a958b]">
                Your satchel is empty. Slay crypt foes or explore rooms to gather gear and consumables.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {hero.inventory.map((item) => {
                  const isWeapon = item.kind === 'equipment' && item.slot === 'weapon';
                  const weaponSpec = isWeapon ? WEAPON_SPECS[getWeaponArchetype(item)] : null;
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-md bg-[#191d25] border border-[#e2d6c2]/14 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span style={{ color: RARITY_COLORS[item.rarity] }} className="font-semibold">
                            {RARITY_LABELS[item.rarity]} · {item.slot ? SLOT_LABELS[item.slot] : 'Consumable'}
                          </span>
                          <span className="font-mono-tabular text-[#9a958b]">F{item.floorFound}</span>
                        </div>
                        <div className="flex items-center gap-2.5 mt-1.5">
                          {isWeapon && (
                            <div className="w-8 h-8 rounded-sm bg-[#11141a] border border-[#e2d6c2]/14 flex items-center justify-center shrink-0">
                              <WeaponIcon item={item} size={24} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-[#f0eae0] truncate">{item.name}</div>
                            {weaponSpec && (
                              <div className="text-[11px] text-[#e59a38] truncate">
                                {weaponSpec.styleName}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-[#c4beb4] mt-1 leading-snug">{item.description}</div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#e2d6c2]/10">
                        {item.kind === 'equipment' ? (
                          <button
                            type="button"
                            onClick={() => onEquip(item.id)}
                            className="flex-1 min-h-[40px] px-3 py-1.5 rounded-sm bg-[#e59a38] hover:bg-[#f0aa4d] text-[#111318] font-semibold text-xs cursor-pointer transition-colors"
                          >
                            Equip
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onUseConsumable(item.id)}
                            className="flex-1 min-h-[40px] px-3 py-1.5 rounded-sm bg-[#2563eb] hover:bg-[#3b82f6] text-white font-semibold text-xs cursor-pointer transition-colors"
                          >
                            Use
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSalvage(item.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-sm bg-[#232833] hover:bg-[#2f3644] text-[#d6cfc2] text-xs cursor-pointer transition-colors whitespace-nowrap"
                        >
                          Salvage (+{item.value}G)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
