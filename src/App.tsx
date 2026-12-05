import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CardinalFacing,
  Chicken,
  GameScreenState,
  GameState,
  LocusKey,
  MetaProgress,
  Point,
  SpellId,
} from './game/types';
import { breedChickens } from './game/genetics';
import {
  castSpellAt,
  cloneState,
  createNewRun,
  cycleEquippedWeapon,
  descendFloor,
  equipInventoryItem,
  getChickenCurrentHp,
  getDerivedStats,
  isAtDnaShrine,
  performPlayerMoveOrAttack,
  performWaitTurn,
  performWeaponAttackOrFlourish,
  recoverUnequippedChickens,
  salvageInventoryItem,
  setHeroFacing,
  syncCompanionStats,
  TurnOutcome,
  unlockSkillNode,
  useConsumableItem,
} from './game/engine';
import { relativeMoveToDelta, RelativeMoveDir } from './game/firstPerson';
import { loadMetaProgress, saveMetaProgress } from './game/storage';
import { soundEngine } from './game/audio';
import { TitleScreen } from './components/TitleScreen';
import { DungeonCanvas } from './components/DungeonCanvas';
import { GameHud } from './components/GameHud';
import { SkillTreeModal } from './components/SkillTreeModal';
import { InventoryModal } from './components/InventoryModal';
import { CoopDnaModal } from './components/CoopDnaModal';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { OfflineIndicator } from './components/OfflineIndicator';

type ActiveOverlay = 'none' | 'skills' | 'inventory' | 'coop';

function randomSeed(): number {
  return Math.floor(10000 + Math.random() * 89999);
}

export default function App() {
  const [meta, setMeta] = useState<MetaProgress>(() => loadMetaProgress());

  const activeChicken = useMemo<Chicken | null>(() => {
    return meta.chickens.find((c) => c.id === meta.activeChickenId) ?? meta.chickens[0] ?? null;
  }, [meta.chickens, meta.activeChickenId]);

  const initialAutoStart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [screen, setScreen] = useState<GameScreenState>(initialAutoStart ? 'playing' : 'title');
  const [overlay, setOverlay] = useState<ActiveOverlay>('none');
  const [gameState, setGameState] = useState<GameState>(() =>
    createNewRun(randomSeed(), activeChicken)
  );
  const [hoverTile, setHoverTile] = useState<Point | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);

  const turnTriggerRef = useRef<((deltaSteps: number) => void) | null>(null);

  // Persist meta progression (Sanctum Coop & Fallen Chronicles)
  useEffect(() => {
    saveMetaProgress(meta);
  }, [meta]);

  // Mirror screen state onto document.body.dataset.state for testability & shell hygiene
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Passive real-time HP recovery for resting unequipped chickens (+1 HP every 4s while playing)
  useEffect(() => {
    if (screen !== 'playing' || gameState.isDead) return;
    const timer = window.setInterval(() => {
      setGameState((prev) => recoverUnequippedChickens(prev, meta.chickens, 1));
    }, 4000);
    return () => window.clearInterval(timer);
  }, [screen, gameState.isDead, meta.chickens]);

  const atDnaShrine = useMemo(
    () => screen === 'playing' && isAtDnaShrine(gameState),
    [screen, gameState]
  );

  const recordPermadeath = useCallback(
    (deadState: GameState) => {
      setMeta((prev) => ({
        ...prev,
        bestFloor: Math.max(prev.bestFloor, deadState.floor),
        fallenRuns: [
          {
            id: `run-${Date.now()}`,
            date: new Date().toLocaleDateString(),
            seed: deadState.seed,
            floorReached: deadState.floor,
            turns: deadState.turn,
            kills: deadState.kills,
            combosTriggered: deadState.combosTriggered,
            heroLevel: deadState.hero.level,
            companionName: activeChicken?.name ?? 'None',
            companionBreed: activeChicken?.breedName ?? 'None',
            causeOfDeath: deadState.causeOfDeath || 'Perished in the crypts',
          },
          ...prev.fallenRuns.slice(0, 14),
        ],
      }));
    },
    [activeChicken]
  );

  const applyTurnOutcome = useCallback(
    (outcome: TurnOutcome) => {
      setGameState(outcome.state);
      if (outcome.soundCue) soundEngine.play(outcome.soundCue);

      if (outcome.producedResources || outcome.mutagenFound > 0) {
        setMeta((prev) => {
          const r = prev.resources;
          const p = outcome.producedResources ?? {};
          return {
            ...prev,
            bestFloor: Math.max(prev.bestFloor, outcome.state.floor),
            resources: {
              grain: r.grain + (p.grain ?? 0),
              arcaneFeathers: r.arcaneFeathers + (p.arcaneFeathers ?? 0),
              vitalityYolks: r.vitalityYolks + (p.vitalityYolks ?? 0),
              mutagenSpores: r.mutagenSpores + (p.mutagenSpores ?? 0) + outcome.mutagenFound,
            },
          };
        });
      }

      if (outcome.state.isDead) {
        recordPermadeath(outcome.state);
        // Brief dramatic beat before revealing Permadeath modal
        window.setTimeout(() => {
          setOverlay('none');
          setScreen('gameover');
        }, 420);
      }
    },
    [recordPermadeath]
  );

  const startNewExpedition = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const fresh = createNewRun(randomSeed(), activeChicken);
    setGameState(fresh);
    setOverlay('none');
    setScreen('playing');
    document.body.dataset.state = 'playing';
    soundEngine.play('stairs');
  }, [activeChicken]);

  const handleMove = useCallback(
    (dx: number, dy: number) => {
      if (screen !== 'playing' || overlay !== 'none') return;
      const res = performPlayerMoveOrAttack(gameState, dx, dy, activeChicken, meta.chickens);
      applyTurnOutcome(res);
    },
    [screen, overlay, gameState, activeChicken, meta.chickens, applyTurnOutcome]
  );

  const handleRelativeMove = useCallback(
    (dir: RelativeMoveDir) => {
      if (screen !== 'playing' || overlay !== 'none') return;
      const { dx, dy } = relativeMoveToDelta(gameState.hero.facing, dir);
      handleMove(dx, dy);
    },
    [screen, overlay, gameState.hero.facing, handleMove]
  );

  const handleTurnStep = useCallback(
    (deltaSteps: number) => {
      if (screen !== 'playing' || overlay !== 'none') return;
      turnTriggerRef.current?.(deltaSteps);
      soundEngine.play('step');
    },
    [screen, overlay]
  );

  const handleSyncFacing = useCallback((facing: CardinalFacing) => {
    setGameState((prev) => setHeroFacing(prev, facing));
  }, []);

  const handleWait = useCallback(() => {
    if (screen !== 'playing' || overlay !== 'none') return;
    const res = performWaitTurn(gameState, activeChicken, meta.chickens);
    applyTurnOutcome(res);
  }, [screen, overlay, gameState, activeChicken, meta.chickens, applyTurnOutcome]);

  const handleSelectSpell = useCallback(
    (spell: SpellId | null) => {
      if (screen !== 'playing' || overlay !== 'none') return;
      setGameState((prev) => ({
        ...prev,
        selectedSpell: spell,
      }));
    },
    [screen, overlay]
  );

  const handleCycleWeapon = useCallback(() => {
    if (screen !== 'playing' || overlay !== 'none') return;
    setGameState((prev) => {
      const next = cycleEquippedWeapon(prev, activeChicken);
      if (next !== prev) {
        soundEngine.play('loot');
      }
      return next;
    });
  }, [screen, overlay, activeChicken]);

  const handleWeaponAttack = useCallback(() => {
    if (screen !== 'playing' || overlay !== 'none') return;
    const res = performWeaponAttackOrFlourish(gameState, activeChicken, meta.chickens);
    if (res.outcome) {
      applyTurnOutcome(res.outcome);
    } else if (res.swungAir) {
      setGameState(res.state);
      soundEngine.play('hit');
    }
  }, [screen, overlay, gameState, activeChicken, meta.chickens, applyTurnOutcome]);

  const handleInteractTile = useCallback(() => {
    if (screen !== 'playing' || overlay !== 'none') return;
    const standing = gameState.tiles[gameState.hero.y]?.[gameState.hero.x];
    if (!standing) return;
    if (standing.terrain === 'stairs') {
      const nextFloorState = descendFloor(gameState, activeChicken, meta.chickens);
      setGameState(nextFloorState);
      setMeta((prev) => ({
        ...prev,
        bestFloor: Math.max(prev.bestFloor, nextFloorState.floor),
      }));
      soundEngine.play('stairs');
    } else if (isAtDnaShrine(gameState)) {
      setOverlay('coop');
    }
  }, [screen, overlay, gameState, activeChicken, meta.chickens]);

  const handleTileClick = useCallback(
    (tx: number, ty: number) => {
      if (screen !== 'playing' || overlay !== 'none') return;
      if (gameState.isDead) return;

      // If a spell is primed, cast at clicked 3D tile
      if (gameState.selectedSpell) {
        const res = castSpellAt(gameState, gameState.selectedSpell, tx, ty, activeChicken, meta.chickens);
        if (res.state !== gameState) {
          applyTurnOutcome(res);
        }
        return;
      }

      const dx = tx - gameState.hero.x;
      const dy = ty - gameState.hero.y;
      const clickedTile = gameState.tiles[ty]?.[tx];

      // Click on self or adjacent DNA shrine -> interact immediately
      if (clickedTile?.terrain === 'shrine' && Math.max(Math.abs(dx), Math.abs(dy)) <= 1) {
        setOverlay('coop');
        return;
      }

      // Click on self -> interact with stairs/shrine or wait
      if (dx === 0 && dy === 0) {
        if (clickedTile?.terrain === 'stairs' || isAtDnaShrine(gameState)) {
          handleInteractTile();
        } else {
          handleWait();
        }
        return;
      }

      // Adjacent cardinal tile -> move or melee attack
      const stepX = Math.sign(dx);
      const stepY = Math.sign(dy);
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (dx === 0 || dy === 0)) {
        handleMove(stepX, stepY);
        return;
      }

      // Distant click in 3D -> step one open cardinal tile toward target
      const primaryX = Math.abs(dx) >= Math.abs(dy);
      if (primaryX) {
        const candX = gameState.tiles[gameState.hero.y]?.[gameState.hero.x + stepX];
        if (candX && candX.terrain !== 'wall') {
          handleMove(stepX, 0);
          return;
        }
        if (stepY !== 0) {
          handleMove(0, stepY);
          return;
        }
      } else {
        const candY = gameState.tiles[gameState.hero.y + stepY]?.[gameState.hero.x];
        if (candY && candY.terrain !== 'wall') {
          handleMove(0, stepY);
          return;
        }
        if (stepX !== 0) {
          handleMove(stepX, 0);
          return;
        }
      }
    },
    [screen, overlay, gameState, activeChicken, meta.chickens, applyTurnOutcome, handleInteractTile, handleWait, handleMove]
  );

  // Coop & Genetics Handlers
  const handleSelectActiveChicken = useCallback(
    (chickenId: string) => {
      const nextChicken = meta.chickens.find((c) => c.id === chickenId) ?? null;
      if (!nextChicken) return;
      // Do not allow deploying a 0 HP knocked-out bird while in dungeon until it recovers
      if (screen === 'playing' && getChickenCurrentHp(gameState, nextChicken) <= 0) {
        return;
      }
      setMeta((prev) => ({
        ...prev,
        activeChickenId: chickenId,
      }));
      setGameState((gs) => {
        const nextGs = cloneState(gs);
        syncCompanionStats(nextGs, nextChicken);
        return nextGs;
      });
      soundEngine.play('loot');
    },
    [meta.chickens, screen, gameState]
  );

  const handleBreed = useCallback(
    (sireId: string, damId: string, useMutagen: boolean, lockedLocus: LocusKey | null): Chicken | null => {
      if (!atDnaShrine) return null;
      const sire = meta.chickens.find((c) => c.id === sireId);
      const dam = meta.chickens.find((c) => c.id === damId);
      if (!sire || !dam || sire.id === dam.id) return null;

      const grainCost = 12;
      const sporeCost = useMutagen ? 1 : 0;
      const featherCost = lockedLocus ? 3 : 0;

      if (
        meta.resources.grain < grainCost ||
        meta.resources.mutagenSpores < sporeCost ||
        meta.resources.arcaneFeathers < featherCost
      ) {
        return null;
      }

      const derived = getDerivedStats(gameState.hero, activeChicken);
      const { chick } = breedChickens(sire, dam, `chick-${Date.now()}-${Math.floor(Math.random() * 999)}`, {
        useMutagen,
        lockedLocus,
        fertilityBonus: derived.fertilityBonus,
      });

      setMeta((prev) => ({
        ...prev,
        chickens: [chick, ...prev.chickens],
        discoveredBreeds: Array.from(new Set([...prev.discoveredBreeds, chick.breedName])),
        resources: {
          ...prev.resources,
          grain: prev.resources.grain - grainCost,
          mutagenSpores: prev.resources.mutagenSpores - sporeCost,
          arcaneFeathers: prev.resources.arcaneFeathers - featherCost,
        },
      }));
      soundEngine.play('hatch');
      return chick;
    },
    [atDnaShrine, meta.chickens, meta.resources, gameState.hero, activeChicken]
  );

  const handleReleaseChicken = useCallback((chickenId: string) => {
    setMeta((prev) => {
      if (prev.chickens.length <= 2 || prev.activeChickenId === chickenId) return prev;
      return {
        ...prev,
        chickens: prev.chickens.filter((c) => c.id !== chickenId),
        resources: {
          ...prev.resources,
          grain: prev.resources.grain + 6,
        },
      };
    });
  }, []);

  const handleCraftYolkHeal = useCallback(() => {
    if (meta.resources.vitalityYolks < 2) return;
    setMeta((prev) => ({
      ...prev,
      resources: { ...prev.resources, vitalityYolks: prev.resources.vitalityYolks - 2 },
    }));
    setGameState((prev) => {
      const next = cloneState(prev);
      next.hero.hp = Math.min(next.hero.maxHp, next.hero.hp + 35);
      if (next.companion) {
        next.companion.hp = Math.min(next.companion.maxHp, Math.max(15, next.companion.hp + 25));
        next.chickenHp[next.companion.chickenId] = next.companion.hp;
      }
      return next;
    });
    soundEngine.play('loot');
  }, [meta.resources.vitalityYolks]);

  const handleCraftFeatherMana = useCallback(() => {
    if (meta.resources.arcaneFeathers < 3) return;
    setMeta((prev) => ({
      ...prev,
      resources: { ...prev.resources, arcaneFeathers: prev.resources.arcaneFeathers - 3 },
    }));
    setGameState((prev) => {
      const next = cloneState(prev);
      next.hero.mp = Math.min(next.hero.maxMp, next.hero.mp + 20);
      for (const k of Object.keys(next.hero.spellCooldowns) as SpellId[]) {
        next.hero.spellCooldowns[k] = 0;
      }
      return next;
    });
    soundEngine.play('spell');
  }, [meta.resources.arcaneFeathers]);

  // Unified Window Keyboard Controls (First-Person 3D: WASD move/strafe, Q/E or Left/Right turn, F interact, H collapse HUD)
  const handlersRef = useRef({
    screen,
    overlay,
    gameState,
    startNewExpedition,
    handleRelativeMove,
    handleTurnStep,
    handleWeaponAttack,
    handleCycleWeapon,
    handleWait,
    handleSelectSpell,
    handleInteractTile,
  });
  handlersRef.current = {
    screen,
    overlay,
    gameState,
    startNewExpedition,
    handleRelativeMove,
    handleTurnStep,
    handleWeaponAttack,
    handleCycleWeapon,
    handleWait,
    handleSelectSpell,
    handleInteractTile,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore keyboard shortcuts if typing in a select/input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        if (e.key === 'Escape') {
          setOverlay('none');
        }
        return;
      }

      const h = handlersRef.current;

      if (h.screen === 'title') {
        if (h.overlay !== 'none') {
          if (e.key === 'Escape') setOverlay('none');
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          h.startNewExpedition();
        }
        return;
      }

      if (h.screen === 'paused') {
        if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
          e.preventDefault();
          setScreen('playing');
        }
        return;
      }

      if (h.screen === 'gameover') {
        if (h.overlay !== 'none' && e.key === 'Escape') {
          setOverlay('none');
        }
        return;
      }

      // Playing state
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        e.preventDefault();
        if (h.overlay !== 'none') {
          setOverlay('none');
        } else if (h.gameState.selectedSpell) {
          h.handleSelectSpell(null);
        } else {
          setScreen('paused');
        }
        return;
      }

      if (key === 't') {
        e.preventDefault();
        setOverlay((o) => (o === 'skills' ? 'none' : 'skills'));
        return;
      }
      if (key === 'i') {
        e.preventDefault();
        setOverlay((o) => (o === 'inventory' ? 'none' : 'inventory'));
        return;
      }
      if (key === 'g') {
        e.preventDefault();
        setOverlay((o) => (o === 'coop' ? 'none' : 'coop'));
        return;
      }
      if (key === 'm') {
        e.preventDefault();
        setMuted(soundEngine.toggleMute());
        return;
      }
      if (key === 'h' && h.overlay === 'none') {
        e.preventDefault();
        setHudCollapsed((c) => !c);
        return;
      }
      if (key === 'p' && h.overlay === 'none') {
        e.preventDefault();
        setScreen('paused');
        return;
      }

      if (h.overlay !== 'none') return;

      // First-Person 3D Movement, Strafe & 90° Camera Turns
      if (key === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        h.handleRelativeMove('forward');
      } else if (key === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        h.handleRelativeMove('backward');
      } else if (key === 'a') {
        e.preventDefault();
        h.handleRelativeMove('left');
      } else if (key === 'd') {
        e.preventDefault();
        h.handleRelativeMove('right');
      } else if (key === 'q' || e.key === 'ArrowLeft') {
        e.preventDefault();
        h.handleTurnStep(-1);
      } else if (key === 'e' || e.key === 'ArrowRight') {
        e.preventDefault();
        h.handleTurnStep(1);
      } else if (key === 'v') {
        e.preventDefault();
        h.handleWeaponAttack();
      } else if (key === 'x') {
        e.preventDefault();
        h.handleCycleWeapon();
      } else if (e.key === ' ' || e.key === '.') {
        e.preventDefault();
        h.handleWait();
      } else if (key === 'f' || e.key === 'Enter') {
        e.preventDefault();
        h.handleInteractTile();
      } else if (key === '1') {
        h.handleSelectSpell(h.gameState.selectedSpell === 'firebolt' ? null : 'firebolt');
      } else if (key === '2') {
        h.handleSelectSpell(h.gameState.selectedSpell === 'frost_nova' ? null : 'frost_nova');
      } else if (key === '3') {
        h.handleSelectSpell(h.gameState.selectedSpell === 'chain_lightning' ? null : 'chain_lightning');
      } else if (key === '4') {
        h.handleSelectSpell(h.gameState.selectedSpell === 'oil_flask' ? null : 'oil_flask');
      } else if (key === '5' && h.gameState.hero.unlockedSkills.includes('pyro_nova')) {
        h.handleSelectSpell(h.gameState.selectedSpell === 'solar_flare' ? null : 'solar_flare');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const derivedFertility = useMemo(() => {
    return getDerivedStats(gameState.hero, activeChicken).fertilityBonus;
  }, [gameState.hero, activeChicken]);

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0d0f12] text-[#f0eae0]">
      {screen === 'title' ? (
        <TitleScreen
          meta={meta}
          activeChicken={activeChicken}
          onStartGame={startNewExpedition}
          onOpenCoop={() => setOverlay('coop')}
        />
      ) : (
        <>
          {/* Isolated Full-Bleed First-Person 3D WebGL Viewport */}
          <div className="fixed inset-0 z-0">
            <DungeonCanvas
              gameState={gameState}
              activeChicken={activeChicken}
              paused={screen !== 'playing' || overlay !== 'none'}
              turnTriggerRef={turnTriggerRef}
              onTileClick={handleTileClick}
              onSyncFacing={handleSyncFacing}
              onHoverTile={setHoverTile}
            />
          </div>

          {/* World-Matched First-Person Perimeter HUD */}
          <GameHud
            gameState={gameState}
            activeChicken={activeChicken}
            resources={meta.resources}
            hoverTile={hoverTile}
            muted={muted}
            hudCollapsed={hudCollapsed}
            onToggleHudCollapse={() => setHudCollapsed((c) => !c)}
            onRelativeMove={handleRelativeMove}
            onTurnStep={handleTurnStep}
            onWeaponAttack={handleWeaponAttack}
            onCycleWeapon={handleCycleWeapon}
            onSelectSpell={handleSelectSpell}
            onWait={handleWait}
            onInteractTile={handleInteractTile}
            onOpenSkills={() => setOverlay('skills')}
            onOpenInventory={() => setOverlay('inventory')}
            onOpenCoop={() => setOverlay('coop')}
            onToggleMute={() => setMuted(soundEngine.toggleMute())}
            onPause={() => setScreen('paused')}
          />
        </>
      )}

      {/* Interactive Modals */}
      {overlay === 'skills' && (
        <SkillTreeModal
          gameState={gameState}
          onUnlockSkill={(skillId) => {
            setGameState((prev) => unlockSkillNode(prev, skillId, activeChicken));
            soundEngine.play('level');
          }}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'inventory' && (
        <InventoryModal
          gameState={gameState}
          activeChicken={activeChicken}
          onEquip={(itemId) => {
            setGameState((prev) => equipInventoryItem(prev, itemId, activeChicken));
            soundEngine.play('loot');
          }}
          onUseConsumable={(itemId) => {
            const res = useConsumableItem(gameState, itemId, activeChicken);
            applyTurnOutcome(res);
          }}
          onSalvage={(itemId) => {
            const { state: nextGs, grainGained } = salvageInventoryItem(gameState, itemId);
            setGameState(nextGs);
            if (grainGained > 0) {
              setMeta((prev) => ({
                ...prev,
                resources: { ...prev.resources, grain: prev.resources.grain + grainGained },
              }));
              soundEngine.play('loot');
            }
          }}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'coop' && (
        <CoopDnaModal
          meta={meta}
          gameState={gameState}
          fertilityBonus={derivedFertility}
          inDungeon={screen === 'playing'}
          canAccessDnaShrine={atDnaShrine}
          onSelectActiveChicken={handleSelectActiveChicken}
          onBreed={handleBreed}
          onCraftYolkHeal={handleCraftYolkHeal}
          onCraftFeatherMana={handleCraftFeatherMana}
          onReleaseChicken={handleReleaseChicken}
          onClose={() => setOverlay('none')}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          gameState={gameState}
          muted={muted}
          onToggleMute={() => setMuted(soundEngine.toggleMute())}
          onResume={() => setScreen('playing')}
          onRestart={startNewExpedition}
          onReturnTitle={() => {
            setOverlay('none');
            setScreen('title');
          }}
        />
      )}

      {screen === 'gameover' && overlay === 'none' && (
        <GameOverModal
          gameState={gameState}
          activeChicken={activeChicken}
          meta={meta}
          onStartNewRun={startNewExpedition}
          onOpenCoop={() => setOverlay('coop')}
          onReturnTitle={() => setScreen('title')}
        />
      )}
      <OfflineIndicator />
    </div>
  );
}
