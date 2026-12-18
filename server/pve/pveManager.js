import crypto from 'node:crypto';
import { CompetitiveBattleAI } from './battleAiEngine.js';
import {
  computeNextStreak,
  getDailyChallengeForDate,
  getDailyEntryKey,
  getDailyTowerSummary,
  getEffectiveCurrentStreak,
  getTodayDateKey,
  getTowerFloorMeta,
  MAX_DAILY_RANKED_ATTEMPTS,
  ROGUELIKE_AUGMENTS_DOUBLES_FORMAT,
  ROGUELIKE_AUGMENTS_SINGLES_FORMAT,
  ROGUELIKE_DOUBLES_FORMAT,
  ROGUELIKE_SINGLES_FORMAT,
  TOWER_SECTORS,
  TOWER_TOTAL_FLOORS,
} from './pveCatalog.js';
import showdownPkg from 'pokemon-showdown';
import {
  advancePartyEvolutions,
  buildMemberPreview,
  buildRoguelikeBossForFloor,
  buildRoguelikePartyPokePaste,
  buildRoguelikePartyPreviews,
  getBuildForMember,
  getCuratedShopMovesForMember,
  getEvolutionLine,
  getLegalAbilitiesForMember,
  getLineDexKey,
  getStageBranches,
  getTowerCoinsRewardForFloor,
  getTowerCoinsRewardForTier,
  getTowerTrainerForTier,
  isAbilityLegalForSpecies,
  isMoveLegalForSpecies,
  resolveStageFromLine,
  resolveUniqueChoicePreviews,
  resolveUniqueTeamBuilds,
  rollSelectiveRandomChoices,
  rollTowerShopItems,
  sanitizeCustomMovesForStage,
  TOWER_ENEMY_TIER_CONFIG,
  TOWER_ENEMY_TIERS,
  TOWER_SHOP_COSTS,
  TOWER_SHOP_DIVISIONS,
  TOWER_SHOP_ITEMS,
} from './roguelikeTowerEngine.js';
import {
  applyAugmentImmediateEffects,
  applyBossAugmentToMembers,
  AUGMENT_BASE_LEVEL,
  AUGMENT_TIER_LABELS,
  computeAugmentModifiers,
  getBossAugmentForFloor,
  getPlayerAugmentById,
  PLAYER_AUGMENT_FLOORS,
  rerollAugmentDraftSlot,
  rollAugmentDraftForFloor,
  serializePlayerAugment,
} from './towerAugments.js';

const { Dex } = showdownPkg;

const PVE_SESSION_TTL_MS = 45 * 60 * 1000;
export const MAX_TOWER_SAVES = 3;
const PVE_TOKEN_SECRET =
  process.env.SHOWDOWN_TOKEN_SECRET ||
  process.env.SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');

function signPvEToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', PVE_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPvEToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto
    .createHmac('sha256', PVE_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  try {
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function sanitizeNick(name, fallback = 'Treinador') {
  const cleaned = String(name || fallback)
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned || fallback;
}

export class PvEManager {
  constructor({ showdownLocalServer, storage, aiDecisionDelayMs = 550 }) {
    this.showdownLocalServer = showdownLocalServer;
    this.storage = storage;
    this.aiDecisionDelayMs = aiDecisionDelayMs;
    this.sessions = new Map();
    this.roomToSessionId = new Map();

    this._cleanupTimer = setInterval(() => this.cleanupExpiredSessions(), 5 * 60 * 1000);
    if (typeof this._cleanupTimer.unref === 'function') {
      this._cleanupTimer.unref();
    }
  }

  cleanupExpiredSessions() {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      const age = now - (session.completedAt || session.createdAt);
      if (age > PVE_SESSION_TTL_MS) {
        if (session.battleRoomId) {
          this.roomToSessionId.delete(session.battleRoomId);
          if (session.status === 'active') {
            this.showdownLocalServer?.forfeitPvERoom?.(session.battleRoomId);
          }
        }
        this.sessions.delete(sessionId);
      }
    }
  }

  createDefaultProfile(userId) {
    return {
      userId,
      currentStreak: 0,
      bestStreak: 0,
      lastDailyWinDate: null,
      unlockedTowerFloor: 1,
      bestTowerFloor: 0,
      totalWins: 0,
      totalBattles: 0,
      towerRun: null,
      towerSaves: [],
      updatedAt: new Date().toISOString(),
    };
  }

  isSaveableTowerRun(run) {
    if (!run || !run.runId) return false;
    if (!['drafting_starter', 'augment_draft', 'ready', 'reward_draft'].includes(run.phase)) {
      return false;
    }
    if (run.phase === 'drafting_starter' && (run.pendingChoices || []).length !== 6) return false;
    if (
      (run.phase === 'ready' || run.phase === 'reward_draft' || run.phase === 'augment_draft') &&
      (run.party || []).length < 4
    ) {
      return false;
    }
    return true;
  }

  normalizeTowerSaves(profile) {
    const rawList = [];
    if (Array.isArray(profile?.towerSaves)) {
      rawList.push(...profile.towerSaves);
    }
    if (profile?.towerRun && this.isSaveableTowerRun(profile.towerRun)) {
      rawList.push(profile.towerRun);
    }

    const byId = new Map();
    for (const candidate of rawList) {
      if (!this.isSaveableTowerRun(candidate)) continue;
      const existing = byId.get(candidate.runId);
      if (
        !existing ||
        String(candidate.updatedAt || '') >= String(existing.updatedAt || '')
      ) {
        byId.set(candidate.runId, candidate);
      }
    }

    return Array.from(byId.values())
      .sort((a, b) =>
        String(b.updatedAt || b.startedAt || '').localeCompare(
          String(a.updatedAt || a.startedAt || '')
        )
      )
      .slice(0, MAX_TOWER_SAVES);
  }

  applyTowerRunState(profile, nextActiveRun, { removeRunId = null } = {}) {
    const now = new Date().toISOString();
    let saves = this.normalizeTowerSaves(profile);

    if (removeRunId) {
      saves = saves.filter((s) => s.runId !== removeRunId);
    }

    if (nextActiveRun && nextActiveRun.runId) {
      if (this.isSaveableTowerRun(nextActiveRun)) {
        const filtered = saves.filter((s) => s.runId !== nextActiveRun.runId);
        saves = [nextActiveRun, ...filtered]
          .sort((a, b) =>
            String(b.updatedAt || b.startedAt || '').localeCompare(
              String(a.updatedAt || a.startedAt || '')
            )
          )
          .slice(0, MAX_TOWER_SAVES);
      } else {
        // Run encerrada (vitória/derrota) libera o slot de save automaticamente
        saves = saves.filter((s) => s.runId !== nextActiveRun.runId);
      }
    }

    return {
      ...profile,
      towerRun: nextActiveRun,
      towerSaves: saves,
      updatedAt: now,
    };
  }

  serializeTowerSaveSummary(run, todayDateKey = getTodayDateKey(), activeRunId = null) {
    if (!run || !run.runId) return null;
    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const cycleKey = run.dateKey || run.weekKey || todayDateKey;
    const dailyInfo = getDailyTowerSummary(cycleKey);
    const party = (run.party || [])
      .map((member) => buildMemberPreview(member, format))
      .filter(Boolean)
      .map((p) => ({
        species: p.species,
        spriteId: p.spriteId,
        dexNum: p.dexNum,
      }));

    const towerMode = run.towerMode === 'augments' ? 'augments' : 'classic';
    const activeAugmentsCount = Array.isArray(run.activeAugments) ? run.activeAugments.length : 0;

    return {
      runId: run.runId,
      dateKey: cycleKey,
      dateLabel: dailyInfo.dateRangeLabel,
      isToday: cycleKey === todayDateKey,
      themeName: dailyInfo.themeName,
      format,
      formatLabel:
        format === 'doubles' ? 'Doubles (VGC · Escolhe 4)' : 'Singles (Gen 9)',
      towerMode,
      activeAugmentsCount,
      phase: run.phase,
      currentFloor: Math.max(1, Math.min(TOWER_TOTAL_FLOORS, Number(run.currentFloor) || 1)),
      totalFloors: TOWER_TOTAL_FLOORS,
      floorsCleared: Number(run.floorsCleared) || 0,
      coins: Number(run.coins) || 0,
      party,
      isActive: Boolean(activeRunId && activeRunId === run.runId),
      startedAt: run.startedAt || null,
      updatedAt: run.updatedAt || null,
    };
  }

  serializeTowerSavesList(profile, todayDateKey = getTodayDateKey()) {
    const activeRunId = profile?.towerRun?.runId || null;
    return this.normalizeTowerSaves(profile)
      .map((r) => this.serializeTowerSaveSummary(r, todayDateKey, activeRunId))
      .filter(Boolean);
  }

  serializeDailyChallenge(dailyChallenge) {
    const rentalOptions = (dailyChallenge.rentalOptions || []).map((opt, idx) => ({
      id: opt.id || `rental-${idx + 1}`,
      index: typeof opt.index === 'number' ? opt.index : idx,
      name: opt.name || `Opção ${idx + 1}`,
      preview: opt.preview || [],
    }));

    return {
      dateKey: dailyChallenge.dateKey,
      challengeId: dailyChallenge.challengeId,
      title: dailyChallenge.title,
      subtitle: dailyChallenge.subtitle,
      format: dailyChallenge.format,
      formatLabel: dailyChallenge.formatLabel,
      difficulty: dailyChallenge.difficulty,
      difficultyLabel: dailyChallenge.difficultyLabel,
      opponentName: dailyChallenge.opponentName,
      opponentTitle: dailyChallenge.opponentTitle,
      archetype: dailyChallenge.archetype,
      briefing: dailyChallenge.briefing,
      rulesSummary: dailyChallenge.rulesSummary,
      maxRankedAttempts: dailyChallenge.maxRankedAttempts,
      opponentPreview: dailyChallenge.opponentPreview,
      rentalTeamName: dailyChallenge.rentalTeamName,
      rentalPreview: dailyChallenge.rentalPreview,
      rentalOptions,
    };
  }

  ensureFloorUsage(run, floorNum) {
    const safeFloor = Math.max(1, Number(floorNum ?? run?.currentFloor) || 1);
    const prevRuntime = run?.augmentRuntime || {};
    const prevUsage =
      prevRuntime.floorUsage && prevRuntime.floorUsage.floor === safeFloor
        ? { ...prevRuntime.floorUsage }
        : {
            floor: safeFloor,
            shopRerollsUsed: 0,
            freeAnyUsed: 0,
            freeMoveUsed: 0,
            freeItemUsed: 0,
            recruitRerollsUsed: 0,
          };
    return {
      ...prevRuntime,
      floorUsage: prevUsage,
    };
  }

  resolveEffectiveEnemyTier(run, floorMeta, tierOverride = null) {
    if (floorMeta?.isMilestone) return 'milestone';
    if (tierOverride && TOWER_ENEMY_TIERS.includes(tierOverride)) return tierOverride;
    if (run?.selectedEnemyTier && TOWER_ENEMY_TIERS.includes(run.selectedEnemyTier)) {
      return run.selectedEnemyTier;
    }
    return 'normal';
  }

  buildBossDataForRun({ run, floorNum, format, cycleKey, tierOverride = null }) {
    const towerMode = run?.towerMode === 'augments' ? 'augments' : 'classic';
    const mods = computeAugmentModifiers(run);
    const floorMeta = getTowerFloorMeta(floorNum, cycleKey);
    const effectiveTier = this.resolveEffectiveEnemyTier(run, floorMeta, tierOverride);
    const bossAugment =
      towerMode === 'augments'
        ? getBossAugmentForFloor({ floorNumber: floorNum, cycleKey })
        : null;
    const extraEnemyLevelBonus =
      towerMode === 'augments'
        ? mods.enemyLevelBonus + (floorMeta.isMilestone ? mods.milestoneBossExtraLevelBonus : 0)
        : 0;
    const explicitLevelBase = towerMode === 'augments' ? AUGMENT_BASE_LEVEL : null;
    const trainer = getTowerTrainerForTier({
      floorNumber: floorNum,
      tier: effectiveTier,
      seedKey: `daily-tower-${cycleKey}`,
      baseBossName: floorMeta.bossName,
      baseBossTitle: floorMeta.bossTitle,
    });
    const tierCfg = TOWER_ENEMY_TIER_CONFIG[effectiveTier] || TOWER_ENEMY_TIER_CONFIG.normal;

    const bossData = buildRoguelikeBossForFloor({
      floorNumber: floorNum,
      format,
      seedKey: `daily-tower-${cycleKey}`,
      excludeLineIds: [],
      explicitLevelBase,
      tier: effectiveTier,
      transformMembers:
        towerMode === 'augments' && (bossAugment || extraEnemyLevelBonus !== 0)
          ? (members) =>
              applyBossAugmentToMembers({
                members,
                bossAugment,
                format,
                extraEnemyLevelBonus,
              }).members
          : null,
    });

    return {
      bossData,
      bossAugment,
      floorMeta: {
        ...floorMeta,
        bossName: trainer.name,
        bossTitle: trainer.title,
        difficulty: floorMeta.isMilestone ? floorMeta.difficulty : tierCfg.difficulty,
        difficultyLabel: floorMeta.isMilestone ? floorMeta.difficultyLabel : tierCfg.difficultyLabel,
        tier: effectiveTier,
        tierLabel: tierCfg.label,
        rewardMultiplier: tierCfg.rewardMultiplier,
        difficultyNote: tierCfg.difficultyNote,
      },
    };
  }

  buildFloorEnemyOptions({ run, floorNum, format, cycleKey }) {
    const floorMeta = getTowerFloorMeta(floorNum, cycleKey);
    const mods = computeAugmentModifiers(run);
    const interestCoins =
      mods.interestRatePct > 0
        ? Math.min(
            mods.interestMaxCoins,
            Math.floor((Number(run?.coins) || 0) * (mods.interestRatePct / 100))
          )
        : 0;

    const tiers = floorMeta.isMilestone ? ['milestone'] : TOWER_ENEMY_TIERS;
    return tiers.map((tier) => {
      const { bossData, bossAugment, floorMeta: tierMeta } = this.buildBossDataForRun({
        run,
        floorNum,
        format,
        cycleKey,
        tierOverride: tier,
      });
      const baseCoins = getTowerCoinsRewardForTier(floorNum, floorMeta.isMilestone, tier);
      const estimatedCoins = Math.max(0, Math.round(baseCoins * mods.coinsMultiplier) + interestCoins);
      const summary = bossData.summary || {
        dominantType: 'Normal',
        dominantTypeLabel: 'Normal',
        specialty: 'Equilibrado',
        keySprites: [],
      };
      return {
        tier,
        label: tierMeta.tierLabel,
        trainerName: tierMeta.bossName,
        trainerTitle: tierMeta.bossTitle,
        specialty: summary.specialty,
        dominantType: summary.dominantType,
        dominantTypeLabel: summary.dominantTypeLabel,
        keySprites: summary.keySprites,
        teamSize: bossData.teamSize,
        rewardMultiplier: tierMeta.rewardMultiplier,
        estimatedCoins,
        difficulty: tierMeta.difficulty,
        difficultyLabel: tierMeta.difficultyLabel,
        difficultyNote: tierMeta.difficultyNote,
        isMilestone: Boolean(floorMeta.isMilestone),
        bossAugment: bossAugment
          ? {
              id: bossAugment.id,
              floor: bossAugment.floor,
              name: bossAugment.name,
              icon: bossAugment.icon,
              summary: bossAugment.summary,
              description: bossAugment.description,
            }
          : null,
      };
    });
  }

  buildTowerMapNodes({ run, cycleKey, currentFloor, phase }) {
    const towerMode = run?.towerMode === 'augments' ? 'augments' : 'classic';
    const historyByFloor = new Map(
      (Array.isArray(run?.routeHistory) ? run.routeHistory : []).map((entry) => [
        Number(entry.floor),
        entry,
      ])
    );
    const clearedCount = Math.max(0, Number(run?.floorsCleared) || 0);
    const nodes = [];
    for (let floor = 1; floor <= TOWER_TOTAL_FLOORS; floor += 1) {
      const meta = getTowerFloorMeta(floor, cycleKey);
      const historyEntry = historyByFloor.get(floor) || null;
      let state = 'upcoming';
      if (phase === 'victory' || floor <= clearedCount) {
        state = 'cleared';
      } else if (floor === currentFloor && phase !== 'victory') {
        state = 'current';
      }
      nodes.push({
        floor,
        sectorId: meta.sectorId,
        sectorName: meta.sectorName,
        isMilestone: Boolean(meta.isMilestone),
        hasAugment: towerMode === 'augments' && PLAYER_AUGMENT_FLOORS.includes(floor),
        state,
        historyEntry,
      });
    }
    return nodes;
  }

  serializeTowerRun(run, currentCycleKey = getTodayDateKey()) {
    if (!run || !run.runId) return null;
    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const towerMode = run.towerMode === 'augments' ? 'augments' : 'classic';
    const cycleKey = run.dateKey || run.weekKey || currentCycleKey;
    const mods = computeAugmentModifiers(run);
    const explicitLevelBase = towerMode === 'augments' ? AUGMENT_BASE_LEVEL : null;

    const party = buildRoguelikePartyPreviews(run.party || [], format, {
      explicitLevelBase,
      teamLevelBonus: mods.playerLevelBonus,
    });

    const pendingChoices = resolveUniqueChoicePreviews(
      run.pendingChoices || [],
      run.party || [],
      format,
      {
        explicitLevelBase,
        teamLevelBonus: mods.playerLevelBonus,
      }
    );

    const pendingBranchEvolutions = (run.pendingBranchEvolutions || [])
      .map((pending) => {
        const member = (run.party || [])[pending.partyIndex];
        const line = member ? getEvolutionLine(member.lineId) : null;
        if (!member || !line) return null;
        const maxStage = line.stages.length - 1;
        if ((member.stageIndex || 0) >= pending.targetStageIndex) return null;
        const branches = getStageBranches(line, pending.targetStageIndex);
        const isBranched = branches.length > 0 && !member.branchId;
        const fromSp = Dex.species.get(pending.fromSpecies || '');
        const currentPreview = buildMemberPreview(member, format, {
          explicitLevelBase,
          teamLevelBonus: mods.playerLevelBonus,
        });
        const existingMoves = currentPreview?.moves || [];

        const buildOptPreview = (branchIdVal) => {
          const effectiveBranchId = branchIdVal === '__linear__' ? null : branchIdVal;
          const targetStage = resolveStageFromLine(
            line,
            pending.targetStageIndex,
            effectiveBranchId
          );
          const baseBuild = format === 'doubles' ? targetStage.doubles : targetStage.singles;
          const preservedMoves = sanitizeCustomMovesForStage(
            targetStage.species,
            existingMoves,
            baseBuild.moves
          );
          const isFinal = pending.targetStageIndex >= maxStage;
          const nextCustomItem =
            isFinal && member.customItem === 'Eviolite' ? null : member.customItem || null;
          const nextCustomAbility =
            member.customAbility && isAbilityLegalForSpecies(targetStage.species, member.customAbility)
              ? member.customAbility
              : null;
          return buildMemberPreview(
            {
              ...member,
              stageIndex: pending.targetStageIndex,
              branchId: effectiveBranchId,
              customItem: nextCustomItem,
              customMoves: preservedMoves,
              customAbility: nextCustomAbility,
            },
            format,
            {
              explicitLevelBase,
              teamLevelBonus: mods.playerLevelBonus,
            }
          );
        };

        const options = isBranched
          ? branches
              .map(({ branchId }) => {
                const preview = buildOptPreview(branchId);
                return preview ? { branchId, preview } : null;
              })
              .filter(Boolean)
          : (() => {
              const bId = member.branchId || '__linear__';
              const preview = buildOptPreview(bId);
              return preview ? [{ branchId: bId, preview }] : [];
            })();

        if (options.length === 0) return null;

        return {
          partyIndex: pending.partyIndex,
          lineId: member.lineId,
          fromSpecies: pending.fromSpecies,
          fromSpriteId:
            fromSp?.exists && fromSp.spriteid
              ? fromSp.spriteid
              : String(pending.fromSpecies || '').toLowerCase(),
          fromDexNum: fromSp?.exists ? fromSp.num : 0,
          targetStageIndex: pending.targetStageIndex,
          isBranched,
          autoTriggeredByFloor7: false,
          options,
        };
      })
      .filter(Boolean);

    const floorNum = Math.max(1, Math.min(TOWER_TOTAL_FLOORS, Number(run.currentFloor) || 1));
    const currentFloorMeta = getTowerFloorMeta(floorNum, cycleKey);
    const routeHistory = Array.isArray(run.routeHistory) ? run.routeHistory : [];
    const mapNodes = this.buildTowerMapNodes({
      run,
      cycleKey,
      currentFloor: floorNum,
      phase: run.phase,
    });
    const selectedEnemyTier = currentFloorMeta.isMilestone
      ? 'milestone'
      : TOWER_ENEMY_TIERS.includes(run.selectedEnemyTier)
        ? run.selectedEnemyTier
        : null;
    const chosenShopDivision =
      run.phase === 'reward_draft' && TOWER_SHOP_DIVISIONS.includes(run.chosenShopDivision)
        ? run.chosenShopDivision
        : null;

    let enemyOptions = [];
    let currentBoss = null;

    if (run.phase === 'ready') {
      enemyOptions = this.buildFloorEnemyOptions({
        run,
        floorNum,
        format,
        cycleKey,
      });
    }

    if ((run.phase === 'ready' && currentFloorMeta.isMilestone) || run.phase === 'defeated') {
      const { bossData, bossAugment, floorMeta } = this.buildBossDataForRun({
        run,
        floorNum,
        format,
        cycleKey,
      });
      currentBoss = {
        floor: floorMeta.floor,
        sectorId: floorMeta.sectorId,
        sectorName: floorMeta.sectorName,
        isMilestone: floorMeta.isMilestone,
        difficulty: floorMeta.difficulty,
        difficultyLabel: floorMeta.difficultyLabel,
        bossName: floorMeta.bossName,
        bossTitle: floorMeta.bossTitle,
        teamSize: bossData.teamSize,
        preview: run.phase === 'defeated' ? bossData.preview : [],
        bossAugment: bossAugment
          ? {
              id: bossAugment.id,
              floor: bossAugment.floor,
              name: bossAugment.name,
              icon: bossAugment.icon,
              summary: bossAugment.summary,
              description: bossAugment.description,
            }
          : null,
      };
    }

    const activeAugments =
      towerMode === 'augments' && Array.isArray(run.activeAugments)
        ? run.activeAugments
            .map((entry) => serializePlayerAugment(getPlayerAugmentById(entry.id), entry.floor))
            .filter(Boolean)
        : [];

    let pendingAugmentDraft = null;
    if (towerMode === 'augments' && run.phase === 'augment_draft' && run.pendingAugmentDraft) {
      const draft = run.pendingAugmentDraft;
      const upcomingBossAugment = getBossAugmentForFloor({
        floorNumber: draft.floor,
        cycleKey,
      });
      const upcomingMeta = getTowerFloorMeta(draft.floor, cycleKey);
      pendingAugmentDraft = {
        floor: draft.floor,
        pickIndex: activeAugments.length + 1,
        totalPicks: PLAYER_AUGMENT_FLOORS.length,
        tier: draft.tier,
        tierLabel: AUGMENT_TIER_LABELS[draft.tier] || draft.tier,
        options: (draft.optionIds || [])
          .map((id) => serializePlayerAugment(getPlayerAugmentById(id)))
          .filter(Boolean),
        rerolledSlots: Array.isArray(draft.rerolledSlots)
          ? draft.rerolledSlots.slice(0, 3).map(Boolean)
          : [false, false, false],
        upcomingBossName: upcomingBossAugment ? upcomingMeta.bossName : null,
        upcomingBossAugment: upcomingBossAugment
          ? {
              id: upcomingBossAugment.id,
              floor: upcomingBossAugment.floor,
              name: upcomingBossAugment.name,
              icon: upcomingBossAugment.icon,
              summary: upcomingBossAugment.summary,
              description: upcomingBossAugment.description,
            }
          : null,
      };
    }

    const shopAvailable = run.phase === 'reward_draft';
    const shopStock = shopAvailable ? this.getShopStockForRun(run, format, floorNum) : [];
    const shop = {
      available: shopAvailable,
      costs: mods.shopCosts,
      items: shopStock,
      stockSize: mods.shopStockSize,
      freeShopRerollsRemaining: mods.freeShopRerollsRemaining,
      freeAnyShopRemaining: mods.freeAnyShopRemaining,
      freeMoveSwapRemaining: mods.freeMoveSwapRemaining,
      freeItemSwapRemaining: mods.freeItemSwapRemaining,
      itemShopBlocked: mods.itemShopBlocked,
      itemShopBlockedBy: mods.itemShopBlockedBy,
      moveOptionsByPartyIndex: shopAvailable
        ? (run.party || []).map((member) => getCuratedShopMovesForMember(member, format, 18))
        : [],
      abilityOptionsByPartyIndex: shopAvailable
        ? (run.party || []).map((member) => getLegalAbilitiesForMember(member, format))
        : [],
    };

    const dailyInfo = getDailyTowerSummary(cycleKey);
    return {
      runId: run.runId,
      dateKey: cycleKey,
      dateLabel: dailyInfo.dateRangeLabel,
      themeName: dailyInfo.themeName,
      isToday: cycleKey === currentCycleKey,
      weekKey: cycleKey,
      towerMode,
      format,
      formatLabel:
        format === 'doubles'
          ? towerMode === 'augments'
            ? 'Doubles (VGC · Escolhe 4 · Augments)'
            : 'Doubles (VGC · Escolhe 4 · Nv. 50)'
          : towerMode === 'augments'
            ? 'Singles (Gen 9 · Augments)'
            : 'Singles (Gen 9)',
      phase: run.phase,
      currentFloor: floorNum,
      totalFloors: TOWER_TOTAL_FLOORS,
      floorsCleared: run.floorsCleared || 0,
      coins: Number(run.coins) || 0,
      lastCoinsEarned: Number(run.lastCoinsEarned) || 0,
      starterTarget: 4,
      starterPoolSize: 6,
      party,
      pendingChoices,
      pendingBranchEvolutions,
      lastEvolutions: Array.isArray(run.lastEvolutions) ? run.lastEvolutions : [],
      activeAugments,
      pendingAugmentDraft,
      lastAugmentNotice: run.lastAugmentNotice || null,
      augmentModifiers:
        towerMode === 'augments'
          ? {
              shopDiscountPct: mods.shopDiscountPct,
              coinsBonusPct: mods.coinsBonusPct,
              interestRatePct: mods.interestRatePct,
              interestMaxCoins: mods.interestMaxCoins,
              playerLevelBonus: mods.playerLevelBonus,
              enemyLevelBonus: mods.enemyLevelBonus,
              milestoneBossExtraLevelBonus: mods.milestoneBossExtraLevelBonus,
              recruitCount: mods.recruitCount,
              freeRecruitRerollsRemaining: mods.freeRecruitRerollsRemaining,
              recruitBlocked: mods.recruitBlocked,
              recruitBlockedBy: mods.recruitBlockedBy,
              itemShopBlocked: mods.itemShopBlocked,
              itemShopBlockedBy: mods.itemShopBlockedBy,
              forceFinalEvolutionFloor: mods.forceFinalEvolutionFloor,
              coinPenaltyFloorsLeft: mods.coinPenaltyFloorsLeft,
            }
          : null,
      shop: {
        ...shop,
        chosenDivision: chosenShopDivision,
      },
      selectedEnemyTier,
      chosenShopDivision,
      routeHistory,
      mapNodes,
      enemyOptions,
      currentBoss,
      startedAt: run.startedAt || null,
      updatedAt: run.updatedAt || null,
    };
  }

  createEmptyDailyEntry(userId, dateKey) {
    return {
      userId,
      dateKey,
      attemptsUsed: 0,
      completed: false,
      bestScore: 0,
      bestBreakdown: null,
      bestTeamSource: null,
      bestTurns: null,
      bestRemainingPokemon: null,
      updatedAt: null,
    };
  }

  getShopStockForRun(run, format = 'singles', floorNum = null) {
    const safeFloor = Math.max(1, Number(floorNum ?? run?.currentFloor) || 1);
    const mods = computeAugmentModifiers(run);
    const floorUsage = run?.augmentRuntime?.floorUsage;
    const rerollsUsed =
      floorUsage && floorUsage.floor === safeFloor ? Number(floorUsage.shopRerollsUsed) || 0 : 0;
    const seedKey = `${run?.runId || 'run'}:f${safeFloor}:c${Number(run?.floorsCleared) || 0}:r${rerollsUsed}`;
    const hasPreEvoFloor = safeFloor < mods.forceFinalEvolutionFloor;
    return rollTowerShopItems({
      seedKey,
      format,
      party: hasPreEvoFloor ? [{ lineId: 'trapinch', stageIndex: 0 }] : [],
      count: mods.shopStockSize,
    });
  }

  async getOverviewForUser(userId, username) {
    const todayDateKey = getTodayDateKey();
    const dailyTower = getDailyTowerSummary(todayDateKey);
    const singlesChallenge = getDailyChallengeForDate(todayDateKey, 'singles', userId);
    const doublesChallenge = getDailyChallengeForDate(todayDateKey, 'doubles', userId);

    const rawProfile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const effectiveStreak = getEffectiveCurrentStreak(rawProfile, todayDateKey);
    const profile = {
      userId: rawProfile.userId || userId,
      currentStreak: effectiveStreak,
      bestStreak: rawProfile.bestStreak || 0,
      lastDailyWinDate: rawProfile.lastDailyWinDate || null,
      unlockedTowerFloor: Math.max(
        1,
        Math.min(TOWER_TOTAL_FLOORS, rawProfile.unlockedTowerFloor || 1)
      ),
      bestTowerFloor: Math.max(0, Math.min(TOWER_TOTAL_FLOORS, rawProfile.bestTowerFloor || 0)),
      totalWins: rawProfile.totalWins || 0,
      totalBattles: rawProfile.totalBattles || 0,
      updatedAt: rawProfile.updatedAt || new Date().toISOString(),
    };

    const singlesEntryKey = getDailyEntryKey(todayDateKey, 'singles');
    const doublesEntryKey = getDailyEntryKey(todayDateKey, 'doubles');

    const [
      singlesEntryRaw,
      doublesEntryRaw,
      legacyTodayEntry,
      singlesLeaderboard,
      doublesLeaderboard,
    ] = await Promise.all([
      this.storage.getPvEDailyEntry(userId, singlesEntryKey),
      this.storage.getPvEDailyEntry(userId, doublesEntryKey),
      this.storage.getPvEDailyEntry(userId, todayDateKey),
      this.buildFriendsLeaderboard({
        userId,
        username,
        dateKey: todayDateKey,
        entryKey: singlesEntryKey,
      }),
      this.buildFriendsLeaderboard({
        userId,
        username,
        dateKey: todayDateKey,
        entryKey: doublesEntryKey,
      }),
    ]);

    const singlesEntry =
      singlesEntryRaw ||
      (legacyTodayEntry && getDailyChallengeForDate(todayDateKey).format === 'singles'
        ? legacyTodayEntry
        : this.createEmptyDailyEntry(userId, todayDateKey));

    const doublesEntry =
      doublesEntryRaw ||
      (legacyTodayEntry && getDailyChallengeForDate(todayDateKey).format === 'doubles'
        ? legacyTodayEntry
        : this.createEmptyDailyEntry(userId, todayDateKey));

    const defaultFormat = getDailyChallengeForDate(todayDateKey).format;
    const defaultChallenge = defaultFormat === 'doubles' ? doublesChallenge : singlesChallenge;
    const defaultEntry = defaultFormat === 'doubles' ? doublesEntry : singlesEntry;
    const defaultLeaderboard = defaultFormat === 'doubles' ? doublesLeaderboard : singlesLeaderboard;

    // Mantém runs salvas (inclusive de dias anteriores); só descarta formatos legados corrompidos (< 4 iniciais)
    let activeRawRun = rawProfile.towerRun || null;
    if (activeRawRun) {
      const isOldDraftFormat =
        activeRawRun.phase === 'drafting_starter' && (activeRawRun.pendingChoices || []).length !== 6;
      const isOldPartySize =
        (activeRawRun.phase === 'ready' ||
          activeRawRun.phase === 'reward_draft' ||
          activeRawRun.phase === 'augment_draft') &&
        (activeRawRun.party || []).length < 4;
      if (isOldDraftFormat || isOldPartySize) {
        activeRawRun = null;
        await this.storage.savePvEProfile(
          this.applyTowerRunState(rawProfile, null, { removeRunId: rawProfile.towerRun?.runId })
        );
      }
    }

    const hydratedProfile = { ...rawProfile, towerRun: activeRawRun };
    const towerRun = this.serializeTowerRun(activeRawRun, todayDateKey);
    const savedRuns = this.serializeTowerSavesList(hydratedProfile, todayDateKey);

    return {
      todayDateKey,
      profile,
      dailyChallenge: this.serializeDailyChallenge(defaultChallenge),
      todayEntry: defaultEntry,
      friendsLeaderboard: defaultLeaderboard,
      dailyByFormat: {
        singles: {
          challenge: this.serializeDailyChallenge(singlesChallenge),
          todayEntry: singlesEntry,
          friendsLeaderboard: singlesLeaderboard,
        },
        doubles: {
          challenge: this.serializeDailyChallenge(doublesChallenge),
          todayEntry: doublesEntry,
          friendsLeaderboard: doublesLeaderboard,
        },
      },
      tower: {
        weekly: dailyTower,
        sectors: TOWER_SECTORS.map((s) => ({
          id: s.id,
          name: s.name,
          floorsRange: s.floorsRange,
          difficulty: s.difficulty,
          description: s.description,
        })),
        bestFloor: profile.bestTowerFloor,
        totalFloors: TOWER_TOTAL_FLOORS,
        activeRun: towerRun,
        savedRuns,
        maxSaves: MAX_TOWER_SAVES,
      },
    };
  }

  async buildFriendsLeaderboard({ userId, username, dateKey, entryKey = dateKey }) {
    const acceptedFriends = await this.storage.getAcceptedFriendsForUser(userId);
    const scopedUsers = new Map();
    scopedUsers.set(userId, { userId, username: username || 'Você', isSelf: true });

    for (const friend of acceptedFriends) {
      if (!friend?.userId) continue;
      scopedUsers.set(friend.userId, {
        userId: friend.userId,
        username: friend.username,
        isSelf: friend.userId === userId,
      });
    }

    const userIds = Array.from(scopedUsers.keys());
    const [entries, legacyEntries, profiles] = await Promise.all([
      this.storage.getPvEDailyEntriesForUsers(userIds, entryKey),
      entryKey !== dateKey
        ? this.storage.getPvEDailyEntriesForUsers(userIds, dateKey)
        : Promise.resolve([]),
      this.storage.getPvEProfilesForUsers(userIds),
    ]);

    const entryByUser = new Map();
    const defaultFormat = getDailyChallengeForDate(dateKey).format;
    const matchesLegacyFormat = entryKey === getDailyEntryKey(dateKey, defaultFormat);
    if (matchesLegacyFormat) {
      for (const legacy of legacyEntries) {
        entryByUser.set(legacy.userId, legacy);
      }
    }
    for (const entry of entries) {
      entryByUser.set(entry.userId, entry);
    }
    const profileByUser = new Map(profiles.map((p) => [p.userId, p]));

    const rows = userIds.map((uid) => {
      const meta = scopedUsers.get(uid);
      const entry = entryByUser.get(uid);
      const prof = profileByUser.get(uid);
      const streak = getEffectiveCurrentStreak(prof, dateKey);

      return {
        userId: uid,
        username: meta.username,
        isSelf: meta.isSelf,
        completed: Boolean(entry?.completed),
        attemptsUsed: entry?.attemptsUsed || 0,
        bestTurns: entry?.bestTurns ?? null,
        bestRemainingPokemon: entry?.bestRemainingPokemon ?? null,
        currentStreak: streak,
        bestStreak: prof?.bestStreak || 0,
        bestTowerFloor: prof?.bestTowerFloor || 0,
        status: entry?.completed
          ? 'completed'
          : (entry?.attemptsUsed || 0) > 0
            ? 'attempted'
            : 'pending',
      };
    });

    // Ranking puramente por Streak Diário (atual -> recorde -> concluído hoje)
    rows.sort((a, b) => {
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
      if (a.completed !== b.completed) return a.completed ? -1 : 1;
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return a.username.localeCompare(b.username);
    });

    return rows.map((row, index) => ({
      rank: index + 1,
      ...row,
    }));
  }

  // ======================================================
  // TORRE ROGUELIKE: INICIAR, DRAFTAR E REINICIAR RUN
  // ======================================================

  async startTowerRun({ userId, format = 'singles', towerMode = 'classic' }) {
    if (!userId) {
      throw new Error('Sessão inválida para iniciar a Torre Roguelike.');
    }

    const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
    const normalizedTowerMode = towerMode === 'augments' ? 'augments' : 'classic';
    const todayDateKey = getTodayDateKey();
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);

    const existingSaves = this.normalizeTowerSaves(profile);
    if (existingSaves.length >= MAX_TOWER_SAVES) {
      throw new Error(
        `Limite de ${MAX_TOWER_SAVES} saves na Torre atingido. Apague um save antigo para iniciar uma nova escalada.`
      );
    }

    const runId = `run-${crypto.randomBytes(8).toString('hex')}`;
    const choices = rollSelectiveRandomChoices({
      party: [],
      floorNumber: 1,
      format: normalizedFormat,
      seedKey: `${userId}:${runId}:${todayDateKey}:starter-6`,
      count: 6,
      explicitLevelBase: normalizedTowerMode === 'augments' ? AUGMENT_BASE_LEVEL : null,
    });

    const now = new Date().toISOString();
    const towerRun = {
      runId,
      dateKey: todayDateKey,
      weekKey: todayDateKey,
      towerMode: normalizedTowerMode,
      format: normalizedFormat,
      phase: 'drafting_starter',
      currentFloor: 1,
      floorsCleared: 0,
      coins: 0,
      lastCoinsEarned: 0,
      party: [],
      pendingChoices: choices.map((c) => ({
        choiceId: c.choiceId,
        lineId: c.lineId,
        stageIndex: 0,
        branchId: c.branchId || null,
        setIndex: c.setIndex || 0,
        levelOffset: 0,
        customItem: c.customItem || null,
      })),
      pendingBranchEvolutions: [],
      lastEvolutions: [],
      activeAugments: [],
      pendingAugmentDraft: null,
      augmentRuntime: {},
      lastAugmentNotice: null,
      selectedEnemyTier: null,
      chosenShopDivision: null,
      routeHistory: [],
      startedAt: now,
      updatedAt: now,
    };

    const nextProfile = this.applyTowerRunState(profile, towerRun);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(towerRun, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async pickTowerChoice({
    userId,
    choiceId,
    choiceIds = null,
    replaceIndex = null,
    skip = false,
    proceed = false,
  }) {
    if (!userId) {
      throw new Error('Sessão inválida para escolher Pokémon.');
    }

    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run) {
      throw new Error('Nenhuma escalada ativa na Torre Roguelike.');
    }
    if (run.phase !== 'drafting_starter' && run.phase !== 'reward_draft') {
      throw new Error('Não há escolha de Pokémon pendente nesta etapa.');
    }

    const todayDateKey = getTodayDateKey();
    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const mods = computeAugmentModifiers(run);
    const nextParty = Array.isArray(run.party) ? run.party.map((m) => ({ ...m })) : [];
    const now = new Date().toISOString();

    if (run.phase === 'drafting_starter') {
      const requestedIds = Array.isArray(choiceIds)
        ? Array.from(new Set(choiceIds.map((id) => String(id || '').trim()).filter(Boolean)))
        : choiceId
          ? [String(choiceId).trim()]
          : [];

      if (requestedIds.length !== 4) {
        throw new Error('Escolha exatamente 4 dos 6 Pokémon Base para iniciar a Torre.');
      }

      const resolvedStarterChoices = resolveUniqueChoicePreviews(
        run.pendingChoices || [],
        [],
        format
      );
      const availableById = new Map(resolvedStarterChoices.map((c) => [c.choiceId, c]));
      const pickedList = requestedIds.map((id) => availableById.get(id)).filter(Boolean);
      if (pickedList.length !== 4) {
        throw new Error('Uma ou mais opções iniciais escolhidas são inválidas.');
      }

      const seenStarterDexKeys = new Set();
      for (const picked of pickedList) {
        const dexKey = getLineDexKey(picked.lineId);
        if (dexKey && seenStarterDexKeys.has(dexKey)) {
          throw new Error('Não é permitido escolher dois Pokémon da mesma espécie na equipe inicial.');
        }
        if (dexKey) seenStarterDexKeys.add(dexKey);
      }

      run.party = pickedList.map((picked) => ({
        lineId: picked.lineId,
        stageIndex: 0,
        branchId: picked.branchId || null,
        setIndex: picked.setIndex || 0,
        customItem: picked.customItem || null,
        levelOffset: 0,
        battlesWon: 0,
      }));
      run.currentFloor = 1;
      run.pendingChoices = [];
      run.pendingBranchEvolutions = [];

      // No modo Augments, o Andar 1 (Nível 1) exige obrigatoriamente a escolha do 1º Augment antes da 1ª luta!
      if (run.towerMode === 'augments') {
        run.phase = 'augment_draft';
        run.pendingAugmentDraft = rollAugmentDraftForFloor({
          floorNumber: 1,
          runId: run.runId,
          userId,
          activeAugmentIds: [],
        });
      } else {
        run.phase = 'ready';
      }
    } else if (run.phase === 'reward_draft') {
      if (proceed) {
        const hasPendingRecruit = Array.isArray(run.pendingChoices) && run.pendingChoices.length > 0;
        if (hasPendingRecruit && nextParty.length < 6 && !mods.recruitBlocked) {
          throw new Error('Escolha 1 dos Pokémon disponíveis para fortalecer sua equipe antes de avançar.');
        }

        const activeAugs = Array.isArray(run.activeAugments) ? run.activeAugments : [];
        const needsFloorAugment =
          run.towerMode === 'augments' &&
          PLAYER_AUGMENT_FLOORS.includes(run.currentFloor) &&
          !activeAugs.some((a) => a.floor === run.currentFloor);

        run.pendingChoices = [];
        run.pendingBranchEvolutions = [];
        run.lastEvolutions = [];
        run.lastCoinsEarned = 0;

        if (needsFloorAugment) {
          run.phase = 'augment_draft';
          run.pendingAugmentDraft = rollAugmentDraftForFloor({
            floorNumber: run.currentFloor,
            runId: run.runId,
            userId,
            activeAugmentIds: activeAugs.map((a) => a.id),
          });
        } else {
          run.phase = 'ready';
        }
      } else if (skip) {
        if (nextParty.length < 6 && !mods.recruitBlocked) {
          throw new Error('Escolha 1 dos Pokémon disponíveis para fortalecer sua equipe.');
        }
        run.pendingChoices = [];
      } else {
        const resolvedRewardChoices = resolveUniqueChoicePreviews(
          run.pendingChoices || [],
          nextParty,
          format
        );
        const picked = resolvedRewardChoices.find((c) => c.choiceId === choiceId);
        if (!picked) {
          throw new Error('Opção de recompensa inválida.');
        }
        const newMember = {
          lineId: picked.lineId,
          stageIndex: picked.stageIndex || 0,
          branchId: picked.branchId || null,
          setIndex: picked.setIndex || 0,
          customItem: picked.customItem || null,
          levelOffset: Number(picked.levelOffset) || 0,
          battlesWon: 0,
        };

        const pickedDexKey = getLineDexKey(picked.lineId);
        if (nextParty.length < 6) {
          const hasDuplicate = nextParty.some(
            (m) => m.lineId === picked.lineId || (pickedDexKey && getLineDexKey(m.lineId) === pickedDexKey)
          );
          if (hasDuplicate) {
            throw new Error('Sua equipe já possui um Pokémon desta espécie.');
          }
          nextParty.push(newMember);
        } else {
          const idx = Number(replaceIndex);
          if (!Number.isInteger(idx) || idx < 0 || idx >= nextParty.length) {
            throw new Error('Selecione qual Pokémon da equipe será substituído.');
          }
          const hasDuplicate = nextParty.some(
            (m, i) =>
              i !== idx &&
              (m.lineId === picked.lineId || (pickedDexKey && getLineDexKey(m.lineId) === pickedDexKey))
          );
          if (hasDuplicate) {
            throw new Error('Outro Pokémon da sua equipe já é desta espécie.');
          }
          nextParty[idx] = newMember;
          // Remove eventual evolução opcional pendente do Pokémon substituído
          if (Array.isArray(run.pendingBranchEvolutions)) {
            run.pendingBranchEvolutions = run.pendingBranchEvolutions.filter(
              (p) => p.partyIndex !== idx
            );
          }
        }

        // Mantém em reward_draft para NÃO pular a Loja da Torre automaticamente
        run.party = nextParty;
        run.pendingChoices = [];
      }
    }

    run.updatedAt = now;
    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async chooseTowerAugment({ userId, augmentId }) {
    if (!userId) {
      throw new Error('Sessão inválida para escolher Augment.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.towerMode !== 'augments' || run.phase !== 'augment_draft' || !run.pendingAugmentDraft) {
      throw new Error('Não há escolha de Augment pendente nesta etapa.');
    }

    const requestedId = String(augmentId || '').trim();
    const draft = run.pendingAugmentDraft;
    if (!Array.isArray(draft.optionIds) || !draft.optionIds.includes(requestedId)) {
      throw new Error('Carta de Augment selecionada não faz parte das opções atuais.');
    }
    const aug = getPlayerAugmentById(requestedId);
    if (!aug) {
      throw new Error('Augment inválido.');
    }

    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const todayDateKey = getTodayDateKey();
    const now = new Date().toISOString();

    const activeAugments = Array.isArray(run.activeAugments) ? [...run.activeAugments] : [];
    activeAugments.push({
      id: aug.id,
      floor: draft.floor,
      tier: aug.tier,
    });

    const applied = applyAugmentImmediateEffects({ run, augment: aug, format });

    run.activeAugments = activeAugments;
    run.party = applied.nextParty;
    run.coins = applied.nextCoins;
    run.lastEvolutions = applied.evolutions;
    run.pendingBranchEvolutions = applied.pendingBranchEvolutions;
    run.augmentRuntime = applied.augmentRuntime;
    run.lastAugmentNotice =
      applied.notices.length > 0
        ? `${aug.name}: ${applied.notices.join(' · ')}.`
        : `${aug.name} ativado na run!`;
    run.pendingAugmentDraft = null;
    run.phase = 'ready';
    run.updatedAt = now;

    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async rerollTowerAugmentSlot({ userId, slotIndex }) {
    if (!userId) {
      throw new Error('Sessão inválida para trocar carta de Augment.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.towerMode !== 'augments' || run.phase !== 'augment_draft' || !run.pendingAugmentDraft) {
      throw new Error('Não há seleção de Augment aberta para trocar cartas.');
    }

    const activeIds = (run.activeAugments || []).map((a) => a.id);
    const nextDraft = rerollAugmentDraftSlot({
      draft: run.pendingAugmentDraft,
      slotIndex,
      activeAugmentIds: activeIds,
      seedKey: `${userId}:${run.runId}`,
    });

    const todayDateKey = getTodayDateKey();
    run.pendingAugmentDraft = nextDraft;
    run.updatedAt = new Date().toISOString();

    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async rerollTowerShopStock({ userId }) {
    if (!userId) {
      throw new Error('Sessão inválida para atualizar vitrine.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.phase !== 'reward_draft') {
      throw new Error('A vitrine da Loja só pode ser atualizada na tela de recompensa.');
    }

    if (run.chosenShopDivision !== 'items') {
      throw new Error(
        run.chosenShopDivision
          ? 'A Loja de Itens está trancada neste andar. Escolha disponível novamente após a próxima vitória.'
          : 'Escolha primeiro a Loja de Itens na bifurcação antes de atualizar a vitrine.'
      );
    }
    const mods = computeAugmentModifiers(run);
    if (mods.itemShopBlocked) {
      throw new Error(`A aba de itens está bloqueada pelo Augment ${mods.itemShopBlockedBy}.`);
    }
    if (mods.freeShopRerollsRemaining <= 0) {
      throw new Error('Você não tem mais atualizações gratuitas da vitrine neste andar.');
    }

    const todayDateKey = getTodayDateKey();
    const runtime = this.ensureFloorUsage(run, run.currentFloor);
    runtime.floorUsage.shopRerollsUsed = (Number(runtime.floorUsage.shopRerollsUsed) || 0) + 1;
    run.augmentRuntime = runtime;
    run.updatedAt = new Date().toISOString();

    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async rerollTowerRecruitChoices({ userId }) {
    if (!userId) {
      throw new Error('Sessão inválida para atualizar opções de recrutamento.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.phase !== 'reward_draft' || !(run.pendingChoices || []).length) {
      throw new Error('Não há draft de recrutamento aberto para atualizar.');
    }

    const mods = computeAugmentModifiers(run);
    if (mods.recruitBlocked) {
      throw new Error(`Recrutamento bloqueado pelo Augment ${mods.recruitBlockedBy}.`);
    }
    if (mods.freeRecruitRerollsRemaining <= 0) {
      throw new Error('Você não tem reroll gratuito de recrutamento disponível neste andar.');
    }

    const todayDateKey = getTodayDateKey();
    const runtime = this.ensureFloorUsage(run, run.currentFloor);
    runtime.floorUsage.recruitRerollsUsed = (Number(runtime.floorUsage.recruitRerollsUsed) || 0) + 1;
    const prevLineIds = (run.pendingChoices || []).map((c) => c.lineId);

    const nextChoices = rollSelectiveRandomChoices({
      party: run.party || [],
      floorNumber: run.currentFloor,
      format: run.format || 'singles',
      seedKey: `${userId}:${run.runId}:recruit-reroll-f${run.currentFloor}-${runtime.floorUsage.recruitRerollsUsed}`,
      count: mods.recruitCount,
      excludeLineIds: prevLineIds,
      forceFinalFloor: mods.forceFinalEvolutionFloor,
      stageBoost: mods.recruitStageBoost,
      forceFinal: mods.recruitForceFinal,
      bonusLevel: mods.recruitBonusLevel,
      explicitLevelBase: run.towerMode === 'augments' ? AUGMENT_BASE_LEVEL : null,
      teamLevelBonus: mods.playerLevelBonus,
    });

    run.augmentRuntime = runtime;
    run.pendingChoices = nextChoices.map((c) => ({
      choiceId: c.choiceId,
      lineId: c.lineId,
      stageIndex: c.stageIndex,
      branchId: c.branchId || null,
      setIndex: c.setIndex || 0,
      levelOffset: Number(c.levelOffset) || 0,
      customItem: c.customItem || null,
    }));
    run.updatedAt = new Date().toISOString();

    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async chooseTowerBranchEvolution({ userId, partyIndex, branchId, skip = false }) {
    if (!userId) {
      throw new Error('Sessão inválida para escolher evolução.');
    }

    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run) {
      throw new Error('Nenhuma escalada ativa na Torre Roguelike.');
    }

    const todayDateKey = getTodayDateKey();

    const idx = Number(partyIndex);
    const pendingList = Array.isArray(run.pendingBranchEvolutions)
      ? [...run.pendingBranchEvolutions]
      : [];
    const pendingPos = pendingList.findIndex((p) => p.partyIndex === idx);
    if (pendingPos === -1) {
      throw new Error('Nenhuma evolução pendente para este Pokémon.');
    }

    const pending = pendingList[pendingPos];
    const member = Array.isArray(run.party) ? run.party[idx] : null;
    if (!member) {
      throw new Error('Pokémon não encontrado na equipe.');
    }

    const shouldSkip = Boolean(skip) || String(branchId || '').trim() === '__skip__';
    const now = new Date().toISOString();

    if (shouldSkip) {
      // Jogador optou por NÃO evoluir — mantém forma atual, Eviolite, habilidade e golpes
      pendingList.splice(pendingPos, 1);
      run.pendingBranchEvolutions = pendingList;
      run.updatedAt = now;

      const nextProfile = this.applyTowerRunState(profile, run);
      await this.storage.savePvEProfile(nextProfile);

      return {
        ok: true,
        skipped: true,
        towerRun: this.serializeTowerRun(run, todayDateKey),
        savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
        maxSaves: MAX_TOWER_SAVES,
      };
    }

    const line = getEvolutionLine(member.lineId);
    const branches = getStageBranches(line, pending.targetStageIndex);
    const isBranched = branches.length > 0 && !member.branchId;
    const requestedBranchId = String(branchId || '').trim();

    let effectiveBranchId = member.branchId || null;
    if (isBranched) {
      const chosenBranch = branches.find((b) => b.branchId === requestedBranchId);
      if (!chosenBranch) {
        throw new Error('Opção de evolução ramificada inválida.');
      }
      effectiveBranchId = chosenBranch.branchId;
    }

    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const targetStage = resolveStageFromLine(line, pending.targetStageIndex, effectiveBranchId);
    const isFinal = pending.targetStageIndex >= line.stages.length - 1;

    let nextCustomItem = member.customItem || null;
    if (isFinal && nextCustomItem === 'Eviolite') {
      nextCustomItem = null;
    }

    // Preserva rigorosamente o moveset atual do Pokémon ao evoluir
    const currentPreview = buildMemberPreview(member, format);
    const existingMoves = currentPreview?.moves || [];
    const baseBuild = format === 'doubles' ? targetStage.doubles : targetStage.singles;
    const nextCustomMoves = sanitizeCustomMovesForStage(
      targetStage.species,
      existingMoves,
      baseBuild.moves
    );

    const nextCustomAbility =
      member.customAbility && isAbilityLegalForSpecies(targetStage.species, member.customAbility)
        ? member.customAbility
        : null;

    const nextParty = run.party.map((m, i) =>
      i === idx
        ? {
            ...m,
            stageIndex: pending.targetStageIndex,
            branchId: effectiveBranchId,
            customItem: nextCustomItem,
            customMoves: nextCustomMoves,
            customAbility: nextCustomAbility,
          }
        : m
    );

    pendingList.splice(pendingPos, 1);

    run.party = nextParty;
    run.pendingBranchEvolutions = pendingList;
    run.lastEvolutions = [
      ...(Array.isArray(run.lastEvolutions) ? run.lastEvolutions : []),
      {
        lineId: member.lineId,
        fromSpecies: pending.fromSpecies,
        toSpecies: targetStage.species,
      },
    ];
    run.updatedAt = now;

    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async buyTowerShop({
    userId,
    kind,
    partyIndex,
    itemName,
    moveSlotIndex,
    moveName,
    abilityName,
  }) {
    if (!userId) {
      throw new Error('Sessão inválida para usar a Loja da Torre.');
    }

    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.phase !== 'reward_draft') {
      throw new Error('A Loja da Torre só fica aberta entre vitórias na tela de recompensa.');
    }

    const todayDateKey = getTodayDateKey();

    const idx = Number(partyIndex);
    if (!Number.isInteger(idx) || !Array.isArray(run.party) || idx < 0 || idx >= run.party.length) {
      throw new Error('Selecione um Pokémon válido da sua equipe.');
    }

    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const member = { ...run.party[idx] };
    const resolved = getBuildForMember(member, format);
    if (!resolved) {
      throw new Error('Não foi possível resolver os dados deste Pokémon.');
    }

    const requiredDivision =
      kind === 'item' ? 'items' : kind === 'move' ? 'moves' : kind === 'ability' ? 'abilities' : null;
    if (!requiredDivision) {
      throw new Error('Ação da Loja da Torre inválida.');
    }
    if (!run.chosenShopDivision) {
      throw new Error('Escolha primeiro qual divisão da loja você deseja abrir neste andar.');
    }
    if (run.chosenShopDivision !== requiredDivision) {
      throw new Error(
        'Esta divisão da loja está trancada neste andar. Outra escolha será liberada após a próxima vitória.'
      );
    }

    const mods = computeAugmentModifiers(run);
    const currentCoins = Number(run.coins) || 0;
    const now = new Date().toISOString();

    if (kind === 'item') {
      if (mods.itemShopBlocked) {
        throw new Error(
          `A aba de troca de itens está bloqueada pelo Augment ${mods.itemShopBlockedBy}.`
        );
      }
      const cost = mods.shopCosts.itemSwap;
      if (currentCoins < cost) {
        throw new Error(`Moedas insuficientes (${currentCoins}/${cost}).`);
      }

      const floorNum = Math.max(1, Number(run.currentFloor) || 1);
      const currentStock = this.getShopStockForRun(run, format, floorNum);
      const requestedItemName = String(itemName || '').trim();
      const catalogEntry = currentStock.find((it) => it.name === requestedItemName);
      if (!catalogEntry) {
        const existsInGlobal = TOWER_SHOP_ITEMS.some((it) => it.name === requestedItemName);
        throw new Error(
          existsInGlobal
            ? 'Este item não está no estoque sorteado deste andar.'
            : 'Item selecionado não está disponível na Loja da Torre.'
        );
      }

      const line = getEvolutionLine(member.lineId);
      const isFinal = line ? resolved.stageIdx >= line.stages.length - 1 : true;
      if (catalogEntry.requiresNotFullyEvolved && isFinal) {
        throw new Error('Eviolite só pode ser equipado em Pokémon que ainda podem evoluir.');
      }
      const uniquePartyBuilds = resolveUniqueTeamBuilds(run.party, format);
      const effectiveMemberItem = uniquePartyBuilds[idx]?.resolved?.item || resolved.item;
      if (Dex.toID(effectiveMemberItem) === Dex.toID(catalogEntry.name)) {
        throw new Error(`${resolved.stage.species} já está segurando ${catalogEntry.name}.`);
      }
      if (
        catalogEntry.name === 'Assault Vest' &&
        resolved.moves.some((mv) => Dex.moves.get(mv)?.category === 'Status')
      ) {
        throw new Error(
          `${resolved.stage.species} possui golpe de Status e não pode usar Assault Vest.`
        );
      }
      const duplicateHolder = uniquePartyBuilds.find(
        (entry, otherIdx) =>
          otherIdx !== idx && Dex.toID(entry.resolved?.item) === Dex.toID(catalogEntry.name)
      );
      if (duplicateHolder) {
        throw new Error(
          `Item Clause: outro Pokémon da equipe já está usando ${catalogEntry.name}.`
        );
      }

      if (mods.freeItemSwapRemaining > 0) {
        const runtime = this.ensureFloorUsage(run, run.currentFloor);
        runtime.floorUsage.freeItemUsed = (Number(runtime.floorUsage.freeItemUsed) || 0) + 1;
        run.augmentRuntime = runtime;
      } else if (mods.freeAnyShopRemaining > 0) {
        const runtime = this.ensureFloorUsage(run, run.currentFloor);
        runtime.floorUsage.freeAnyUsed = (Number(runtime.floorUsage.freeAnyUsed) || 0) + 1;
        run.augmentRuntime = runtime;
      }

      member.customItem = catalogEntry.name;
      run.party = run.party.map((m, i) => (i === idx ? member : m));
      run.coins = currentCoins - cost;
      run.updatedAt = now;

      const nextProfile = this.applyTowerRunState(profile, run);
      await this.storage.savePvEProfile(nextProfile);

      return {
        ok: true,
        coinsSpent: cost,
        towerRun: this.serializeTowerRun(run, todayDateKey),
        savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
        maxSaves: MAX_TOWER_SAVES,
      };
    }

    if (kind === 'move') {
      const cost = mods.shopCosts.moveSwap;
      if (currentCoins < cost) {
        throw new Error(`Moedas insuficientes (${currentCoins}/${cost}).`);
      }

      const slot = Number(moveSlotIndex);
      if (!Number.isInteger(slot) || slot < 0 || slot > 3) {
        throw new Error('Escolha qual dos 4 golpes será substituído.');
      }

      const requestedMove = String(moveName || '').trim();
      if (!isMoveLegalForSpecies(resolved.stage.species, requestedMove)) {
        throw new Error(`${resolved.stage.species} não pode aprender ${requestedMove}.`);
      }

      const canonicalMove = Dex.moves.get(requestedMove);
      if (
        resolved.item === 'Assault Vest' &&
        canonicalMove.category === 'Status'
      ) {
        throw new Error(
          `${resolved.stage.species} usa Assault Vest e não pode aprender golpe de Status. Troque o item primeiro.`
        );
      }

      const nextMoves = resolved.moves.slice(0, 4);
      if (nextMoves.some((m) => Dex.toID(m) === canonicalMove.id)) {
        throw new Error(`${resolved.stage.species} já conhece ${canonicalMove.name}.`);
      }

      if (mods.freeMoveSwapRemaining > 0) {
        const runtime = this.ensureFloorUsage(run, run.currentFloor);
        runtime.floorUsage.freeMoveUsed = (Number(runtime.floorUsage.freeMoveUsed) || 0) + 1;
        run.augmentRuntime = runtime;
      } else if (mods.freeAnyShopRemaining > 0) {
        const runtime = this.ensureFloorUsage(run, run.currentFloor);
        runtime.floorUsage.freeAnyUsed = (Number(runtime.floorUsage.freeAnyUsed) || 0) + 1;
        run.augmentRuntime = runtime;
      }

      nextMoves[slot] = canonicalMove.name;
      member.customMoves = nextMoves;
      run.party = run.party.map((m, i) => (i === idx ? member : m));
      run.coins = currentCoins - cost;
      run.updatedAt = now;

      const nextProfile = this.applyTowerRunState(profile, run);
      await this.storage.savePvEProfile(nextProfile);

      return {
        ok: true,
        coinsSpent: cost,
        towerRun: this.serializeTowerRun(run, todayDateKey),
        savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
        maxSaves: MAX_TOWER_SAVES,
      };
    }

    if (kind === 'ability') {
      const cost = mods.shopCosts.abilitySwap;
      if (currentCoins < cost) {
        throw new Error(`Moedas insuficientes (${currentCoins}/${cost}).`);
      }

      const requestedAbility = String(abilityName || '').trim();
      if (!isAbilityLegalForSpecies(resolved.stage.species, requestedAbility)) {
        throw new Error(
          `${resolved.stage.species} não pode possuir a habilidade ${requestedAbility}.`
        );
      }

      const canonicalAbility = Dex.abilities.get(requestedAbility);
      if (Dex.toID(resolved.ability) === canonicalAbility.id) {
        throw new Error(`${resolved.stage.species} já está usando ${canonicalAbility.name}.`);
      }

      if (!mods.freeAbilitySwap && mods.freeAnyShopRemaining > 0) {
        const runtime = this.ensureFloorUsage(run, run.currentFloor);
        runtime.floorUsage.freeAnyUsed = (Number(runtime.floorUsage.freeAnyUsed) || 0) + 1;
        run.augmentRuntime = runtime;
      }

      member.customAbility = canonicalAbility.name;
      run.party = run.party.map((m, i) => (i === idx ? member : m));
      run.coins = currentCoins - cost;
      run.updatedAt = now;

      const nextProfile = this.applyTowerRunState(profile, run);
      await this.storage.savePvEProfile(nextProfile);

      return {
        ok: true,
        coinsSpent: cost,
        towerRun: this.serializeTowerRun(run, todayDateKey),
        savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
        maxSaves: MAX_TOWER_SAVES,
      };
    }

    throw new Error('Ação da Loja da Torre inválida.');
  }

  async selectTowerEnemy({ userId, tier }) {
    if (!userId) {
      throw new Error('Sessão inválida para selecionar o oponente.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.phase !== 'ready') {
      throw new Error('Só é possível escolher o oponente antes de iniciar a batalha do andar.');
    }
    const todayDateKey = getTodayDateKey();
    const cycleKey = run.dateKey || run.weekKey || todayDateKey;
    const floorNum = Math.max(1, Math.min(TOWER_TOTAL_FLOORS, Number(run.currentFloor) || 1));
    const floorMeta = getTowerFloorMeta(floorNum, cycleKey);
    const requestedTier = String(tier || '').trim().toLowerCase();

    if (floorMeta.isMilestone) {
      if (requestedTier !== 'milestone') {
        throw new Error('Este andar é um Chefe de Marco único de convergência.');
      }
      run.selectedEnemyTier = 'milestone';
    } else {
      if (!TOWER_ENEMY_TIERS.includes(requestedTier)) {
        throw new Error('Escolha uma faixa válida: Fácil, Normal ou Difícil.');
      }
      run.selectedEnemyTier = requestedTier;
    }

    run.updatedAt = new Date().toISOString();
    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async chooseTowerShopDivision({ userId, division }) {
    if (!userId) {
      throw new Error('Sessão inválida para escolher a divisão da loja.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun ? { ...profile.towerRun } : null;
    if (!run || run.phase !== 'reward_draft') {
      throw new Error('A bifurcação da loja só fica disponível após uma vitória.');
    }

    const requested = String(division || '').trim().toLowerCase();
    if (!TOWER_SHOP_DIVISIONS.includes(requested)) {
      throw new Error('Escolha uma divisão válida: Itens, Golpes ou Habilidades.');
    }

    if (run.chosenShopDivision && run.chosenShopDivision !== requested) {
      throw new Error(
        'Você já escolheu a divisão da loja deste andar. Outra escolha será liberada após a próxima vitória.'
      );
    }

    const mods = computeAugmentModifiers(run);
    if (requested === 'items' && mods.itemShopBlocked) {
      throw new Error(
        `A Loja de Itens está bloqueada pelo Augment ${mods.itemShopBlockedBy}.`
      );
    }

    run.chosenShopDivision = requested;
    if (Array.isArray(run.routeHistory) && run.routeHistory.length > 0) {
      const clearedFloor = Number(run.floorsCleared) || 0;
      run.routeHistory = run.routeHistory.map((entry) =>
        Number(entry.floor) === clearedFloor ? { ...entry, shopDivision: requested } : entry
      );
    }
    run.updatedAt = new Date().toISOString();

    const todayDateKey = getTodayDateKey();
    const nextProfile = this.applyTowerRunState(profile, run);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async loadTowerSave({ userId, runId }) {
    if (!userId) {
      throw new Error('Sessão inválida.');
    }
    const targetRunId = String(runId || '').trim();
    if (!targetRunId) {
      throw new Error('Informe qual save da Torre deseja continuar.');
    }

    const todayDateKey = getTodayDateKey();
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const saves = this.normalizeTowerSaves(profile);
    const found = saves.find((s) => s.runId === targetRunId);
    if (!found) {
      throw new Error('Save da Torre não encontrado.');
    }

    const resumedRun = {
      ...found,
      updatedAt: new Date().toISOString(),
    };
    const nextProfile = this.applyTowerRunState(profile, resumedRun);
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(resumedRun, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async pauseTowerRun({ userId }) {
    if (!userId) {
      throw new Error('Sessão inválida.');
    }
    const todayDateKey = getTodayDateKey();
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const preservedSaves = this.normalizeTowerSaves(profile);
    const nextProfile = {
      ...profile,
      towerRun: null,
      towerSaves: preservedSaves,
      updatedAt: new Date().toISOString(),
    };
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: null,
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async deleteTowerSave({ userId, runId }) {
    if (!userId) {
      throw new Error('Sessão inválida.');
    }
    const targetRunId = String(runId || '').trim();
    if (!targetRunId) {
      throw new Error('Informe qual save da Torre deseja apagar.');
    }

    const todayDateKey = getTodayDateKey();
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const nextActive =
      profile.towerRun && profile.towerRun.runId === targetRunId ? null : profile.towerRun;
    const nextProfile = this.applyTowerRunState(profile, nextActive, {
      removeRunId: targetRunId,
    });
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(nextProfile.towerRun, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  async abandonTowerRun({ userId, runId = null }) {
    if (!userId) {
      throw new Error('Sessão inválida.');
    }
    const todayDateKey = getTodayDateKey();
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const targetId = String(runId || profile.towerRun?.runId || '').trim() || null;
    const nextActive =
      !targetId || profile.towerRun?.runId === targetId ? null : profile.towerRun;
    const nextProfile = this.applyTowerRunState(profile, nextActive, {
      removeRunId: targetId,
    });
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(nextProfile.towerRun, todayDateKey),
      savedRuns: this.serializeTowerSavesList(nextProfile, todayDateKey),
      maxSaves: MAX_TOWER_SAVES,
    };
  }

  // ======================================================
  // SESSÃO DE BATALHA SHOWDOWN (DAILY & TORRE ROGUELIKE)
  // ======================================================

  async startSession({
    userId,
    username,
    mode,
    format,
    rentalOptionIndex = 0,
    clientBaseUrl = '/showdown-client',
  }) {
    if (!userId) {
      throw new Error('Sessão inválida para iniciar batalha PvE.');
    }

    const normalizedMode = mode === 'tower' ? 'tower' : 'daily';
    const todayDateKey = getTodayDateKey();

    let targetConfig;
    let isRankedAttempt = false;
    let finalPlayerPaste = '';
    let finalTeamName = '';
    let playerTeamSize = 6;
    let aiTeamSize = 6;
    let runId = null;

    if (normalizedMode === 'daily') {
      const requestedFormat = format === 'doubles' || format === 'singles' ? format : null;
      const daily = getDailyChallengeForDate(todayDateKey, requestedFormat, userId);
      const entryKey = getDailyEntryKey(todayDateKey, daily.format);
      const existingEntry = await this.storage.getPvEDailyEntry(userId, entryKey);
      const used = existingEntry?.attemptsUsed || 0;
      isRankedAttempt = used < MAX_DAILY_RANKED_ATTEMPTS;

      const options = Array.isArray(daily.rentalOptions) ? daily.rentalOptions : [];
      const safeIndex = Math.max(
        0,
        Math.min(Math.max(0, options.length - 1), Number(rentalOptionIndex) || 0)
      );
      const selectedRental = options[safeIndex];

      finalPlayerPaste = selectedRental?.pokePasteText || daily.rentalTeamPaste;
      finalTeamName = selectedRental?.name || daily.rentalTeamName;
      playerTeamSize = daily.format === 'doubles' ? 4 : 6;
      aiTeamSize = daily.format === 'doubles' ? 4 : 6;

      targetConfig = {
        mode: 'daily',
        dateKey: daily.dateKey,
        entryKey,
        challengeId: daily.challengeId,
        title: daily.title,
        format: daily.format,
        formatLabel: daily.formatLabel,
        showdownFormat: daily.showdownFormat,
        difficulty: daily.difficulty,
        difficultyLabel: daily.difficultyLabel,
        opponentName: daily.opponentName,
        opponentTitle: daily.opponentTitle,
        opponentTeamPaste: daily.opponentTeamPaste,
        seed: daily.seed + safeIndex * 101,
        floorNumber: null,
      };
    } else {
      const profile =
        (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
      const run = profile.towerRun;
      if (!run || run.phase !== 'ready' || !Array.isArray(run.party) || run.party.length < 4) {
        throw new Error(
          run?.phase === 'augment_draft'
            ? 'Escolha seu Augment antes de iniciar a batalha deste andar.'
            : 'Inicie a Torre Roguelike e escolha seus 4 Pokémon iniciais antes de batalhar.'
        );
      }
      const runCycleKey = run.dateKey || run.weekKey;
      const cycleKey = runCycleKey || todayDateKey;
      const floorNum = Math.max(1, Math.min(TOWER_TOTAL_FLOORS, Number(run.currentFloor) || 1));
      const runFormat = run.format === 'doubles' ? 'doubles' : 'singles';
      const towerMode = run.towerMode === 'augments' ? 'augments' : 'classic';
      const mods = computeAugmentModifiers(run);

      const showdownFormat =
        towerMode === 'augments'
          ? runFormat === 'doubles'
            ? ROGUELIKE_AUGMENTS_DOUBLES_FORMAT
            : ROGUELIKE_AUGMENTS_SINGLES_FORMAT
          : runFormat === 'doubles'
            ? ROGUELIKE_DOUBLES_FORMAT
            : ROGUELIKE_SINGLES_FORMAT;

      const { bossData, floorMeta } = this.buildBossDataForRun({
        run,
        floorNum,
        format: runFormat,
        cycleKey,
      });

      finalPlayerPaste = buildRoguelikePartyPokePaste(run.party, runFormat, {
        explicitLevelBase: towerMode === 'augments' ? AUGMENT_BASE_LEVEL : null,
        teamLevelBonus: towerMode === 'augments' ? mods.playerLevelBonus : 0,
      });
      finalTeamName =
        towerMode === 'augments'
          ? `Equipe Roguelike · Augments (${run.party.length} Pokémon)`
          : `Equipe Roguelike (${run.party.length} Pokémon)`;
      playerTeamSize = run.party.length;
      aiTeamSize = bossData.teamSize;
      runId = run.runId;

      targetConfig = {
        mode: 'tower',
        dateKey: todayDateKey,
        challengeId: `roguelike-${cycleKey}-${run.runId}-f${floorNum}`,
        title: `Andar ${floorNum} · ${floorMeta.bossName}`,
        format: runFormat,
        formatLabel:
          runFormat === 'doubles'
            ? towerMode === 'augments'
              ? `Doubles Augments (Escolhe 4 de ${run.party.length})`
              : `Doubles Roguelike (Escolhe 4 de ${run.party.length} · Nv. 50)`
            : towerMode === 'augments'
              ? `Singles Augments (${run.party.length}v${bossData.teamSize})`
              : `Singles Roguelike (${run.party.length}v${bossData.teamSize})`,
        showdownFormat,
        difficulty: floorMeta.difficulty,
        difficultyLabel: floorMeta.difficultyLabel,
        opponentName: floorMeta.bossName,
        opponentTitle: floorMeta.bossTitle,
        opponentTeamPaste: bossData.pokePasteText,
        seed: floorNum * 7919 + 31,
        floorNumber: floorNum,
        enemyTier: floorMeta.tier || 'normal',
        enemyDominantType: bossData.summary?.dominantType || null,
        enemyRewardMultiplier: floorMeta.rewardMultiplier || 1.0,
      };
    }

    const sessionId = `pve-${crypto.randomBytes(8).toString('hex')}`;
    const p1Nick = sanitizeNick(username || 'Treinador', 'Treinador');
    const p2Nick = sanitizeNick(targetConfig.opponentName, 'IA GLS');

    const aiAgent = new CompetitiveBattleAI({
      side: 'p2',
      difficulty: targetConfig.difficulty,
      seed: targetConfig.seed,
    });

    const session = {
      sessionId,
      userId,
      username: p1Nick,
      mode: targetConfig.mode,
      runId,
      dateKey: targetConfig.dateKey,
      entryKey: targetConfig.entryKey || targetConfig.dateKey,
      challengeId: targetConfig.challengeId,
      floorNumber: targetConfig.floorNumber,
      enemyTier: targetConfig.enemyTier || null,
      enemyDominantType: targetConfig.enemyDominantType || null,
      enemyRewardMultiplier: targetConfig.enemyRewardMultiplier || 1.0,
      title: targetConfig.title,
      format: targetConfig.format,
      formatLabel: targetConfig.formatLabel,
      showdownFormat: targetConfig.showdownFormat,
      difficulty: targetConfig.difficulty,
      difficultyLabel: targetConfig.difficultyLabel,
      playerAName: p1Nick,
      playerBName: p2Nick,
      opponentTitle: targetConfig.opponentTitle,
      teamSource: 'rental',
      teamName: finalTeamName,
      isRankedAttempt,
      battleRoomId: null,
      status: 'active',
      isCompleted: false,
      winnerName: null,
      playerWon: false,
      turns: 0,
      playerRemaining: playerTeamSize,
      aiRemaining: aiTeamSize,
      resultSummary: null,
      createdAt: Date.now(),
      completedAt: 0,
      aiAgent,
    };

    const roomInfo = await this.showdownLocalServer.startPvEBattle({
      p1Nick,
      p2Nick,
      p1TeamPaste: finalPlayerPaste,
      p2TeamPaste: targetConfig.opponentTeamPaste,
      format: targetConfig.showdownFormat,
      aiAgent,
      aiDecisionDelayMs: this.aiDecisionDelayMs,
      onBattleEnd: async (outcome) => {
        await this.finalizeSession(sessionId, outcome);
      },
    });

    session.battleRoomId = roomInfo.roomId;
    this.sessions.set(sessionId, session);
    this.roomToSessionId.set(roomInfo.roomId, sessionId);

    const token = signPvEToken({
      kind: 'pve',
      sessionId,
      userId,
      nick: p1Nick,
      opponentNick: p2Nick,
      format: targetConfig.showdownFormat,
      role: 'pve',
      battleRoomId: roomInfo.roomId,
      statusEndpoint: `/api/pve/sessions/${encodeURIComponent(sessionId)}/status`,
      roomEndpoint: `/api/pve/sessions/${encodeURIComponent(sessionId)}/room`,
    });

    const base = String(clientBaseUrl || '/showdown-client').replace(/\/$/, '');
    const battleUrl = `${base}/index.html?embed=1&token=${encodeURIComponent(token)}&room=${encodeURIComponent(roomInfo.roomId)}`;

    return {
      sessionId,
      battleRoomId: roomInfo.roomId,
      battleUrl,
      mode: session.mode,
      title: session.title,
      format: session.format,
      formatLabel: session.formatLabel,
      difficulty: session.difficulty,
      difficultyLabel: session.difficultyLabel,
      playerAName: session.playerAName,
      playerBName: session.playerBName,
      opponentTitle: session.opponentTitle,
      teamSource: session.teamSource,
      teamName: session.teamName,
      floorNumber: session.floorNumber,
      isRankedAttempt: session.isRankedAttempt,
    };
  }

  async finalizeSession(sessionId, outcome) {
    const session = this.sessions.get(sessionId);
    if (!session || session.isCompleted) return session?.resultSummary || null;

    session.isCompleted = true;
    session.status = 'completed';
    session.completedAt = Date.now();
    session.winnerName = outcome.winnerName || null;
    session.turns = Math.max(1, Number(outcome.turns) || session.aiAgent?.tracker?.turn || 1);

    const tracker = session.aiAgent?.tracker;
    const p1Rem =
      typeof outcome.p1Remaining === 'number'
        ? outcome.p1Remaining
        : tracker
          ? tracker.countRemaining('p1')
          : 0;
    const p2Rem =
      typeof outcome.p2Remaining === 'number'
        ? outcome.p2Remaining
        : tracker
          ? tracker.countRemaining('p2')
          : 0;

    session.playerRemaining = Math.max(0, p1Rem);
    session.aiRemaining = Math.max(0, p2Rem);

    const normalizedWinner = String(outcome.winnerName || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const normalizedP1 = session.playerAName.toLowerCase().replace(/[^a-z0-9]/g, '');
    session.playerWon = Boolean(normalizedWinner && normalizedWinner === normalizedP1);

    const existingProfile =
      (await this.storage.getPvEProfile(session.userId)) ||
      this.createDefaultProfile(session.userId);
    const now = new Date().toISOString();
    const nextProfile = {
      ...existingProfile,
      totalBattles: (existingProfile.totalBattles || 0) + 1,
      totalWins: (existingProfile.totalWins || 0) + (session.playerWon ? 1 : 0),
      updatedAt: now,
    };

    let streakInfo = {
      previousStreak: getEffectiveCurrentStreak(existingProfile, session.dateKey),
      currentStreak: getEffectiveCurrentStreak(existingProfile, session.dateKey),
      bestStreak: existingProfile.bestStreak || 0,
      incremented: false,
    };
    let towerUpdate = null;

    if (session.mode === 'daily') {
      const storageDateKey = session.entryKey || getDailyEntryKey(session.dateKey, session.format);
      const existingEntry = (await this.storage.getPvEDailyEntry(
        session.userId,
        storageDateKey
      )) || {
        userId: session.userId,
        dateKey: storageDateKey,
        attemptsUsed: 0,
        completed: false,
        bestScore: 0,
        bestBreakdown: null,
        bestTeamSource: 'rental',
        bestTurns: null,
        bestRemainingPokemon: null,
        updatedAt: now,
      };

      if (session.playerWon) {
        const streakCalc = computeNextStreak(existingProfile, session.dateKey);
        nextProfile.currentStreak = streakCalc.currentStreak;
        nextProfile.bestStreak = streakCalc.bestStreak;
        nextProfile.lastDailyWinDate = streakCalc.lastDailyWinDate;
        streakInfo = {
          previousStreak: getEffectiveCurrentStreak(existingProfile, session.dateKey),
          currentStreak: streakCalc.currentStreak,
          bestStreak: streakCalc.bestStreak,
          incremented: streakCalc.incremented,
        };
      }

      const nextEntry = {
        ...existingEntry,
        attemptsUsed: (existingEntry.attemptsUsed || 0) + 1,
        completed: existingEntry.completed || session.playerWon,
        bestTeamSource: 'rental',
        bestTurns:
          session.playerWon &&
          (existingEntry.bestTurns === null || session.turns < existingEntry.bestTurns)
            ? session.turns
            : existingEntry.bestTurns,
        bestRemainingPokemon:
          session.playerWon &&
          (existingEntry.bestRemainingPokemon === null ||
            session.playerRemaining > existingEntry.bestRemainingPokemon)
            ? session.playerRemaining
            : existingEntry.bestRemainingPokemon,
        updatedAt: now,
      };

      await this.storage.savePvEDailyEntry(nextEntry);
    } else if (session.mode === 'tower') {
      const floorNum = Number(session.floorNumber) || 1;
      const prevBest = existingProfile.bestTowerFloor || 0;
      const run = existingProfile.towerRun ? { ...existingProfile.towerRun } : null;
      let evolutions = [];
      let needsRewardDraft = false;
      let runEnded = false;
      let nextBest = prevBest;

      const floorMeta = getTowerFloorMeta(floorNum, run?.dateKey || run?.weekKey || getTodayDateKey());
      let coinsEarned = 0;
      let pendingBranchEvolutionsCount = 0;

      if (session.playerWon) {
        nextBest = Math.max(prevBest, floorNum);
        nextProfile.bestTowerFloor = nextBest;
        nextProfile.unlockedTowerFloor = Math.min(
          TOWER_TOTAL_FLOORS,
          Math.max(existingProfile.unlockedTowerFloor || 1, floorNum + 1)
        );

        if (run && (!session.runId || run.runId === session.runId)) {
          const mods = computeAugmentModifiers(run);
          const evoResult = advancePartyEvolutions({
            party: run.party || [],
            clearedFloor: floorNum,
            format: run.format || 'singles',
            forceFinalFloor: mods.forceFinalEvolutionFloor,
          });
          evolutions = evoResult.evolutions;
          const pendingBranches = (evoResult.pendingBranchEvolutions || []).map((p) => ({
            partyIndex: p.partyIndex,
            lineId: p.lineId,
            fromSpecies: p.fromSpecies,
            targetStageIndex: p.targetStageIndex,
            isBranched: Boolean(p.isBranched),
            autoTriggeredByFloor7: false,
          }));
          pendingBranchEvolutionsCount = pendingBranches.length;

          const effectiveTier = floorMeta.isMilestone
            ? 'milestone'
            : TOWER_ENEMY_TIERS.includes(session.enemyTier)
              ? session.enemyTier
              : 'normal';
          const baseCoins = getTowerCoinsRewardForTier(
            floorNum,
            floorMeta.isMilestone,
            effectiveTier
          );
          const scaledCoins = Math.round(baseCoins * mods.coinsMultiplier);
          const interestCoins =
            mods.interestRatePct > 0
              ? Math.min(
                  mods.interestMaxCoins,
                  Math.floor((Number(run.coins) || 0) * (mods.interestRatePct / 100))
                )
              : 0;
          coinsEarned = Math.max(0, scaledCoins + interestCoins);
          run.coins = (Number(run.coins) || 0) + coinsEarned;
          run.lastCoinsEarned = coinsEarned;
          run.party = evoResult.nextParty;
          run.floorsCleared = floorNum;
          run.lastEvolutions = evolutions;
          run.pendingBranchEvolutions = pendingBranches;
          run.lastAugmentNotice = null;
          run.selectedEnemyTier = null;
          run.chosenShopDivision = null;
          const prevHistory = Array.isArray(run.routeHistory)
            ? run.routeHistory.filter((h) => Number(h.floor) !== floorNum)
            : [];
          run.routeHistory = [
            ...prevHistory,
            {
              floor: floorNum,
              tier: effectiveTier,
              bossName: session.playerBName || floorMeta.bossName,
              dominantType: session.enemyDominantType || null,
              coinsEarned,
              shopDivision: null,
            },
          ].sort((a, b) => Number(a.floor) - Number(b.floor));
          if (run.augmentRuntime && Number(run.augmentRuntime.coinPenaltyFloorsLeft) > 0) {
            run.augmentRuntime = {
              ...run.augmentRuntime,
              coinPenaltyFloorsLeft: Math.max(0, Number(run.augmentRuntime.coinPenaltyFloorsLeft) - 1),
            };
          }
          run.updatedAt = now;

          if (floorNum >= TOWER_TOTAL_FLOORS) {
            run.phase = 'victory';
            run.pendingChoices = [];
            run.pendingBranchEvolutions = [];
            run.pendingAugmentDraft = null;
            runEnded = true;
          } else {
            const nextFloor = floorNum + 1;
            const rewardChoices = mods.recruitBlocked
              ? []
              : rollSelectiveRandomChoices({
                  party: run.party,
                  floorNumber: nextFloor,
                  format: run.format,
                  seedKey: `${session.userId}:${run.runId}:reward-f${floorNum}:${crypto.randomBytes(4).toString('hex')}`,
                  count: mods.recruitCount,
                  forceFinalFloor: mods.forceFinalEvolutionFloor,
                  stageBoost: mods.recruitStageBoost,
                  forceFinal: mods.recruitForceFinal,
                  bonusLevel: mods.recruitBonusLevel,
                  explicitLevelBase: run.towerMode === 'augments' ? AUGMENT_BASE_LEVEL : null,
                  teamLevelBonus: mods.playerLevelBonus,
                });
            run.phase = 'reward_draft';
            run.currentFloor = nextFloor;
            run.pendingChoices = rewardChoices.map((c) => ({
              choiceId: c.choiceId,
              lineId: c.lineId,
              stageIndex: c.stageIndex,
              branchId: c.branchId || null,
              setIndex: c.setIndex || 0,
              levelOffset: Number(c.levelOffset) || 0,
              customItem: c.customItem || null,
            }));
            needsRewardDraft = true;
          }
          const savedProfile = this.applyTowerRunState(nextProfile, run);
          nextProfile.towerRun = savedProfile.towerRun;
          nextProfile.towerSaves = savedProfile.towerSaves;
        }
      } else {
        if (run && (!session.runId || run.runId === session.runId)) {
          run.phase = 'defeated';
          run.pendingChoices = [];
          run.pendingBranchEvolutions = [];
          run.lastEvolutions = [];
          run.lastCoinsEarned = 0;
          run.updatedAt = now;
          const savedProfile = this.applyTowerRunState(nextProfile, run);
          nextProfile.towerRun = savedProfile.towerRun;
          nextProfile.towerSaves = savedProfile.towerSaves;
        }
        runEnded = true;
      }

      towerUpdate = {
        floorNumber: floorNum,
        clearedNow: session.playerWon,
        unlockedNextFloor:
          session.playerWon && floorNum < TOWER_TOTAL_FLOORS ? floorNum + 1 : null,
        bestFloor: nextBest,
        isMilestoneCleared: Boolean(session.playerWon && floorMeta.isMilestone),
        towerCompleted: session.playerWon && floorNum >= TOWER_TOTAL_FLOORS,
        evolutions,
        coinsEarned,
        pendingBranchEvolutionsCount,
        needsRewardDraft,
        runEnded,
      };
    }

    await this.storage.savePvEProfile(nextProfile);

    session.resultSummary = {
      sessionId: session.sessionId,
      mode: session.mode,
      title: session.title,
      playerWon: session.playerWon,
      winnerName: session.winnerName,
      turns: session.turns,
      playerRemaining: session.playerRemaining,
      aiRemaining: session.aiRemaining,
      teamSource: 'rental',
      teamName: session.teamName,
      difficulty: session.difficulty,
      difficultyLabel: session.difficultyLabel,
      scoreBreakdown: null,
      isNewDailyRecord: false,
      rankedAttemptCounted: false,
      streak: streakInfo,
      tower: towerUpdate,
    };

    return session.resultSummary;
  }

  getSessionStatus(sessionId, { userId, token } = {}) {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    let authorized = Boolean(userId && session.userId === userId);
    if (!authorized && token) {
      const payload = verifyPvEToken(token);
      if (
        payload &&
        payload.kind === 'pve' &&
        payload.sessionId === sessionId &&
        payload.userId === session.userId
      ) {
        authorized = true;
      }
    }
    if (!authorized) return { forbidden: true };

    return {
      ok: true,
      sessionId: session.sessionId,
      mode: session.mode,
      status: session.status,
      isCompleted: session.isCompleted,
      battleRoomId: session.battleRoomId,
      playerAReady: true,
      playerBReady: true,
      bothPlayersReady: true,
      scoreA: session.isCompleted && session.playerWon ? 1 : 0,
      scoreB: session.isCompleted && !session.playerWon ? 1 : 0,
      winnerId: session.isCompleted ? (session.playerWon ? session.userId : 'pve-ai') : null,
      winnerName: session.winnerName,
      lastGameWinnerId: session.isCompleted ? (session.playerWon ? session.userId : 'pve-ai') : null,
      resultSummary: session.resultSummary,
    };
  }

  leaveSession(sessionId, userId) {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    if (userId && session.userId !== userId) return false;

    if (!session.isCompleted && session.battleRoomId) {
      this.showdownLocalServer?.forfeitPvERoom?.(session.battleRoomId);
    }
    return true;
  }
}
