import crypto from 'node:crypto';
import { CompetitiveBattleAI } from './battleAiEngine.js';
import {
  computeNextStreak,
  getCurrentWeekKey,
  getDailyChallengeForDate,
  getDailyEntryKey,
  getEffectiveCurrentStreak,
  getTodayDateKey,
  getTowerFloorMeta,
  getWeeklyTowerSummary,
  MAX_DAILY_RANKED_ATTEMPTS,
  ROGUELIKE_DOUBLES_FORMAT,
  ROGUELIKE_SINGLES_FORMAT,
  TOWER_SECTORS,
  TOWER_TOTAL_FLOORS,
} from './pveCatalog.js';
import {
  advancePartyEvolutions,
  buildMemberPreview,
  buildRoguelikeBossForFloor,
  buildRoguelikePartyPokePaste,
  rollSelectiveRandomChoices,
} from './roguelikeTowerEngine.js';

const PVE_SESSION_TTL_MS = 45 * 60 * 1000;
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
      updatedAt: new Date().toISOString(),
    };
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

  serializeTowerRun(run, currentWeekKey = getCurrentWeekKey()) {
    if (!run || !run.runId) return null;
    const format = run.format === 'doubles' ? 'doubles' : 'singles';
    const weekKey = run.weekKey || currentWeekKey;
    const party = (run.party || [])
      .map((member) => buildMemberPreview(member, format))
      .filter(Boolean);

    const pendingChoices = (run.pendingChoices || [])
      .map((choice) => {
        const preview = buildMemberPreview(
          { lineId: choice.lineId, stageIndex: choice.stageIndex || 0, battlesWon: 0 },
          format
        );
        if (!preview) return null;
        return {
          choiceId: choice.choiceId,
          lineId: choice.lineId,
          stageIndex: choice.stageIndex || 0,
          preview,
        };
      })
      .filter(Boolean);

    const floorNum = Math.max(1, Math.min(TOWER_TOTAL_FLOORS, Number(run.currentFloor) || 1));
    const floorMeta = getTowerFloorMeta(floorNum, weekKey);
    let currentBoss = null;

    if (run.phase === 'ready' || run.phase === 'defeated') {
      const bossData = buildRoguelikeBossForFloor({
        floorNumber: floorNum,
        format,
        seedKey: `weekly-tower-${weekKey}`,
        excludeLineIds: [],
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
        preview: bossData.preview,
      };
    }

    return {
      runId: run.runId,
      weekKey,
      format,
      formatLabel: format === 'doubles' ? 'Doubles (VGC · Nv. 50)' : 'Singles (Gen 9)',
      phase: run.phase,
      currentFloor: floorNum,
      totalFloors: TOWER_TOTAL_FLOORS,
      floorsCleared: run.floorsCleared || 0,
      starterTarget: 4,
      starterPoolSize: 6,
      party,
      pendingChoices,
      lastEvolutions: Array.isArray(run.lastEvolutions) ? run.lastEvolutions : [],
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

  async getOverviewForUser(userId, username) {
    const todayDateKey = getTodayDateKey();
    const currentWeekKey = getCurrentWeekKey();
    const weeklyTower = getWeeklyTowerSummary(currentWeekKey);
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

    // Se a run ativa for de uma semana anterior ou do formato antigo (< 4 iniciais), renova automaticamente
    let activeRawRun = rawProfile.towerRun || null;
    if (activeRawRun) {
      const isOldWeek = activeRawRun.weekKey !== currentWeekKey;
      const isOldDraftFormat =
        activeRawRun.phase === 'drafting_starter' && (activeRawRun.pendingChoices || []).length !== 6;
      const isOldPartySize =
        (activeRawRun.phase === 'ready' || activeRawRun.phase === 'reward_draft') &&
        (activeRawRun.party || []).length < 4;
      if (isOldWeek || isOldDraftFormat || isOldPartySize) {
        activeRawRun = null;
        await this.storage.savePvEProfile({
          ...rawProfile,
          towerRun: null,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    const towerRun = this.serializeTowerRun(activeRawRun, currentWeekKey);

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
        weekly: weeklyTower,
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

  async startTowerRun({ userId, format = 'singles' }) {
    if (!userId) {
      throw new Error('Sessão inválida para iniciar a Torre Roguelike.');
    }

    const normalizedFormat = format === 'doubles' ? 'doubles' : 'singles';
    const currentWeekKey = getCurrentWeekKey();
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);

    const runId = `run-${crypto.randomBytes(8).toString('hex')}`;
    const choices = rollSelectiveRandomChoices({
      party: [],
      floorNumber: 1,
      format: normalizedFormat,
      seedKey: `${userId}:${runId}:${currentWeekKey}:starter-6`,
      count: 6,
    });

    const now = new Date().toISOString();
    const towerRun = {
      runId,
      weekKey: currentWeekKey,
      format: normalizedFormat,
      phase: 'drafting_starter',
      currentFloor: 1,
      floorsCleared: 0,
      party: [],
      pendingChoices: choices.map((c) => ({
        choiceId: c.choiceId,
        lineId: c.lineId,
        stageIndex: 0,
      })),
      lastEvolutions: [],
      startedAt: now,
      updatedAt: now,
    };

    const nextProfile = {
      ...profile,
      towerRun,
      updatedAt: now,
    };
    await this.storage.savePvEProfile(nextProfile);

    return {
      ok: true,
      towerRun: this.serializeTowerRun(towerRun, currentWeekKey),
    };
  }

  async pickTowerChoice({ userId, choiceId, choiceIds = null, replaceIndex = null, skip = false }) {
    if (!userId) {
      throw new Error('Sessão inválida para escolher Pokémon.');
    }

    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const run = profile.towerRun;
    if (!run) {
      throw new Error('Nenhuma escalada ativa na Torre Roguelike.');
    }
    if (run.phase !== 'drafting_starter' && run.phase !== 'reward_draft') {
      throw new Error('Não há escolha de Pokémon pendente nesta etapa.');
    }

    const currentWeekKey = getCurrentWeekKey();
    if (run.weekKey && run.weekKey !== currentWeekKey) {
      throw new Error('A Torre Semanal foi renovada! Inicie uma nova escalada para esta semana.');
    }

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

      const availableById = new Map((run.pendingChoices || []).map((c) => [c.choiceId, c]));
      const pickedList = requestedIds.map((id) => availableById.get(id)).filter(Boolean);
      if (pickedList.length !== 4) {
        throw new Error('Uma ou mais opções iniciais escolhidas são inválidas.');
      }

      run.party = pickedList.map((picked) => ({
        lineId: picked.lineId,
        stageIndex: 0,
        battlesWon: 0,
      }));
      run.phase = 'ready';
      run.currentFloor = 1;
      run.pendingChoices = [];
    } else if (run.phase === 'reward_draft') {
      if (skip) {
        if (nextParty.length < 6) {
          throw new Error('Escolha 1 dos 3 Pokémon para fortalecer sua equipe.');
        }
        run.phase = 'ready';
        run.pendingChoices = [];
        run.lastEvolutions = [];
      } else {
        const picked = (run.pendingChoices || []).find((c) => c.choiceId === choiceId);
        if (!picked) {
          throw new Error('Opção de recompensa inválida.');
        }
        const newMember = {
          lineId: picked.lineId,
          stageIndex: picked.stageIndex || 0,
          battlesWon: 0,
        };

        if (nextParty.length < 6) {
          nextParty.push(newMember);
        } else {
          const idx = Number(replaceIndex);
          if (!Number.isInteger(idx) || idx < 0 || idx >= nextParty.length) {
            throw new Error('Selecione qual Pokémon da equipe será substituído.');
          }
          nextParty[idx] = newMember;
        }

        run.party = nextParty;
        run.phase = 'ready';
        run.pendingChoices = [];
        run.lastEvolutions = [];
      }
    }

    run.updatedAt = now;
    await this.storage.savePvEProfile({
      ...profile,
      towerRun: run,
      updatedAt: now,
    });

    return {
      ok: true,
      towerRun: this.serializeTowerRun(run, currentWeekKey),
    };
  }

  async abandonTowerRun({ userId }) {
    if (!userId) {
      throw new Error('Sessão inválida.');
    }
    const profile =
      (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
    const now = new Date().toISOString();
    await this.storage.savePvEProfile({
      ...profile,
      towerRun: null,
      updatedAt: now,
    });
    return { ok: true };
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
      const currentWeekKey = getCurrentWeekKey();
      const profile =
        (await this.storage.getPvEProfile(userId)) || this.createDefaultProfile(userId);
      const run = profile.towerRun;
      if (!run || run.phase !== 'ready' || !Array.isArray(run.party) || run.party.length < 4) {
        throw new Error(
          'Inicie a Torre Roguelike e escolha seus 4 Pokémon iniciais antes de batalhar.'
        );
      }
      if (run.weekKey && run.weekKey !== currentWeekKey) {
        throw new Error('A Torre Semanal mudou! Inicie uma nova escalada para esta semana.');
      }

      const weekKey = run.weekKey || currentWeekKey;
      const floorNum = Math.max(1, Math.min(TOWER_TOTAL_FLOORS, Number(run.currentFloor) || 1));
      const floorMeta = getTowerFloorMeta(floorNum, weekKey);
      const runFormat = run.format === 'doubles' ? 'doubles' : 'singles';
      const showdownFormat =
        runFormat === 'doubles' ? ROGUELIKE_DOUBLES_FORMAT : ROGUELIKE_SINGLES_FORMAT;

      const bossData = buildRoguelikeBossForFloor({
        floorNumber: floorNum,
        format: runFormat,
        seedKey: `weekly-tower-${weekKey}`,
        excludeLineIds: [],
      });

      finalPlayerPaste = buildRoguelikePartyPokePaste(run.party, runFormat);
      finalTeamName = `Equipe Roguelike (${run.party.length} Pokémon)`;
      playerTeamSize = run.party.length;
      aiTeamSize = bossData.teamSize;
      runId = run.runId;

      targetConfig = {
        mode: 'tower',
        dateKey: todayDateKey,
        challengeId: `roguelike-${weekKey}-${run.runId}-f${floorNum}`,
        title: `Andar ${floorNum} · ${floorMeta.bossName}`,
        format: runFormat,
        formatLabel:
          runFormat === 'doubles'
            ? `Doubles Roguelike (${run.party.length}v${bossData.teamSize} · Nv. 50)`
            : `Singles Roguelike (${run.party.length}v${bossData.teamSize})`,
        showdownFormat,
        difficulty: floorMeta.difficulty,
        difficultyLabel: floorMeta.difficultyLabel,
        opponentName: floorMeta.bossName,
        opponentTitle: floorMeta.bossTitle,
        opponentTeamPaste: bossData.pokePasteText,
        seed: floorNum * 7919 + 31,
        floorNumber: floorNum,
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

      if (session.playerWon) {
        nextBest = Math.max(prevBest, floorNum);
        nextProfile.bestTowerFloor = nextBest;
        nextProfile.unlockedTowerFloor = Math.min(
          TOWER_TOTAL_FLOORS,
          Math.max(existingProfile.unlockedTowerFloor || 1, floorNum + 1)
        );

        if (run && (!session.runId || run.runId === session.runId)) {
          const evoResult = advancePartyEvolutions({
            party: run.party || [],
            clearedFloor: floorNum,
          });
          evolutions = evoResult.evolutions;
          run.party = evoResult.nextParty;
          run.floorsCleared = floorNum;
          run.lastEvolutions = evolutions;
          run.updatedAt = now;

          if (floorNum >= TOWER_TOTAL_FLOORS) {
            run.phase = 'victory';
            run.pendingChoices = [];
            runEnded = true;
          } else {
            const nextFloor = floorNum + 1;
            const rewardChoices = rollSelectiveRandomChoices({
              party: run.party,
              floorNumber: nextFloor,
              format: run.format,
              seedKey: `${session.userId}:${run.runId}:reward-f${floorNum}:${crypto.randomBytes(4).toString('hex')}`,
              count: 3,
            });
            run.phase = 'reward_draft';
            run.currentFloor = nextFloor;
            run.pendingChoices = rewardChoices.map((c) => ({
              choiceId: c.choiceId,
              lineId: c.lineId,
              stageIndex: c.stageIndex,
            }));
            needsRewardDraft = true;
          }
          nextProfile.towerRun = run;
        }
      } else {
        if (run && (!session.runId || run.runId === session.runId)) {
          run.phase = 'defeated';
          run.pendingChoices = [];
          run.lastEvolutions = [];
          run.updatedAt = now;
          nextProfile.towerRun = run;
        }
        runEnded = true;
      }

      const floorMeta = getTowerFloorMeta(floorNum, run?.weekKey || getCurrentWeekKey());
      towerUpdate = {
        floorNumber: floorNum,
        clearedNow: session.playerWon,
        unlockedNextFloor:
          session.playerWon && floorNum < TOWER_TOTAL_FLOORS ? floorNum + 1 : null,
        bestFloor: nextBest,
        isMilestoneCleared: Boolean(session.playerWon && floorMeta.isMilestone),
        towerCompleted: session.playerWon && floorNum >= TOWER_TOTAL_FLOORS,
        evolutions,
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
