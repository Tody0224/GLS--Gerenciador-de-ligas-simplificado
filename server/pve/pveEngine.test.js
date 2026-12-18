import { describe, expect, it } from 'vitest';
import showdownPkg from 'pokemon-showdown';
const { Dex } = showdownPkg;
import {
  CompetitiveBattleAI,
  estimateExpectedDamageFrac,
  getGuaranteedSpeciesAbilityId,
  getTypeEffectiveness,
  PvEBattleStateTracker,
} from './battleAiEngine.js';
import {
  computeNextStreak,
  getDailyChallengeForDate,
  getDailyTowerSummary,
  getTowerFloorMeta,
  getWeeklyTowerSummary,
  parseTeamPreviewSummary,
  ROGUELIKE_AUGMENTS_DOUBLES_FORMAT,
  ROGUELIKE_AUGMENTS_SINGLES_FORMAT,
  ROGUELIKE_DOUBLES_FORMAT,
  ROGUELIKE_SINGLES_FORMAT,
} from './pveCatalog.js';
import {
  applyAugmentImmediateEffects,
  applyBossAugmentToMembers,
  BOSS_AUGMENT_CATALOG,
  computeAugmentModifiers,
  getBossAugmentForFloor,
  PLAYER_AUGMENT_CATALOG,
} from './towerAugments.js';
import { PvEManager } from './pveManager.js';
import {
  createShowdownLocalServer,
  validateTeamAgainstFormat,
} from '../showdownLocalServer.js';
import {
  BALANCED_POKEMON_POOL,
  formatEntryToPokePasteBlock,
  generateDailyBalancedMatchup,
  getMovesetVariantsForPoolEntry,
} from './balancedRandomTeamBuilder.js';
import {
  advancePartyEvolutions,
  buildMemberPreview,
  buildRoguelikeBossForFloor,
  buildRoguelikePartyPokePaste,
  buildRoguelikePartyPreviews,
  getCuratedShopMovesForMember,
  getSpeciesDexKey,
  isMoveLegalForSpecies,
  ROGUELIKE_EVOLUTION_LINES,
  rollSelectiveRandomChoices,
  rollTowerShopItems,
  TOWER_SHOP_COSTS,
  TOWER_SHOP_ITEMS,
  TOWER_SHOP_STOCK_SIZE,
} from './roguelikeTowerEngine.js';

describe('PvE Engine, Daily 3-Rentals & Roguelike Tower Integration', () => {
  it('todos os Pokémon do pool aleatório balanceado têm builds válidas em Singles e Doubles VGC', () => {
    expect(BALANCED_POKEMON_POOL.length).toBeGreaterThanOrEqual(45);
    const singlesFmt = 'gen9customgame@@@Species Clause,Sleep Clause Mod,OHKO Clause,Evasion Clause';
    const doublesFmt =
      'gen9doublescustomgame@@@Species Clause,Item Clause=1,Picked Team Size=4,Adjust Level=50';

    for (const entry of BALANCED_POKEMON_POOL) {
      const singlesPaste = formatEntryToPokePasteBlock(entry, 'singles', entry.singles.item);
      const singlesProblems = validateTeamAgainstFormat(singlesPaste, singlesFmt);
      expect(singlesProblems, `Singles inválido para ${entry.species}`).toEqual([]);
    }

    const uniqueTestItems = ['Focus Sash', 'Sitrus Berry', 'Leftovers', 'Life Orb'];
    for (let i = 0; i < BALANCED_POKEMON_POOL.length; i += 4) {
      const slice = BALANCED_POKEMON_POOL.slice(i, i + 4);
      while (slice.length < 4) {
        slice.push(BALANCED_POKEMON_POOL[slice.length]);
      }
      const doublesPaste = slice
        .map((entry, idx) => formatEntryToPokePasteBlock(entry, 'doubles', uniqueTestItems[idx]))
        .join('\n\n');
      const doublesProblems = validateTeamAgainstFormat(doublesPaste, doublesFmt);
      expect(
        doublesProblems,
        `Doubles inválido para lote ${slice.map((s) => s.species).join(', ')}`
      ).toEqual([]);
    }

    // Verifica que o gerador diário cria 1 oponente + 3 opções de equipe emprestada distintas e válidas
    const matchup = generateDailyBalancedMatchup({
      seedKey: 'test-daily-3-rentals-2026',
      format: 'doubles',
      rentalCount: 3,
    });
    expect(matchup.rentalOptions).toHaveLength(3);
    expect(validateTeamAgainstFormat(matchup.opponentTeamPaste, doublesFmt)).toEqual([]);

    const oppNames = new Set(
      matchup.opponentTeamPaste.split('\n\n').map((b) => b.split('@')[0].trim())
    );
    expect(oppNames.size).toBe(6);

    const rentalSignatures = new Set();
    for (const opt of matchup.rentalOptions) {
      expect(validateTeamAgainstFormat(opt.pokePasteText, doublesFmt)).toEqual([]);
      expect(Math.abs(matchup.opponentPower - opt.totalPower)).toBeLessThanOrEqual(1);
      const names = opt.pokePasteText.split('\n\n').map((b) => b.split('@')[0].trim());
      expect(names).toHaveLength(6);
      for (const n of names) {
        expect(oppNames.has(n)).toBe(false);
      }
      rentalSignatures.add(names.slice().sort().join(','));
    }
    expect(rentalSignatures.size).toBe(3);
  });

  it('TODAS as 30 linhas evolutivas da Torre Roguelike (Base, Intermediário e Final) são 100% válidas em Singles e Doubles', () => {
    expect(ROGUELIKE_EVOLUTION_LINES.length).toBeGreaterThanOrEqual(28);

    for (const line of ROGUELIKE_EVOLUTION_LINES) {
      for (let stageIdx = 0; stageIdx < line.stages.length; stageIdx++) {
        const stage = line.stages[stageIdx];
        const singlesPaste = buildRoguelikePartyPokePaste(
          [{ lineId: line.lineId, stageIndex: stageIdx, battlesWon: 0 }],
          'singles'
        );
        const singlesProblems = validateTeamAgainstFormat(singlesPaste, ROGUELIKE_SINGLES_FORMAT);
        expect(
          singlesProblems,
          `Roguelike Singles inválido: ${line.lineId} stage ${stageIdx} (${stage.species})`
        ).toEqual([]);

        const fillerLineIds = ROGUELIKE_EVOLUTION_LINES.filter((other) => other.lineId !== line.lineId)
          .slice(0, 3)
          .map((other) => other.lineId);
        const doublesPaste = buildRoguelikePartyPokePaste(
          [
            { lineId: line.lineId, stageIndex: stageIdx, battlesWon: 0 },
            ...fillerLineIds.map((id) => ({ lineId: id, stageIndex: 0, battlesWon: 0 })),
          ],
          'doubles'
        );
        const doublesProblems = validateTeamAgainstFormat(doublesPaste, ROGUELIKE_DOUBLES_FORMAT);
        expect(
          doublesProblems,
          `Roguelike Doubles inválido: ${line.lineId} stage ${stageIdx} (${stage.species})`
        ).toEqual([]);
      }
    }

    // Valida escalonamento dos chefes dos andares 1..15 em ambos formatos (4v4 -> 5v5 -> 6v6)
    for (let floor = 1; floor <= 15; floor++) {
      for (const fmt of ['singles', 'doubles']) {
        const boss = buildRoguelikeBossForFloor({
          floorNumber: floor,
          format: fmt,
          seedKey: 'weekly-tower-2026-W51',
        });
        const expectedSize = Math.min(6, Math.max(4, floor + 3));
        expect(boss.teamSize).toBe(expectedSize);
        const showdownFmt = fmt === 'doubles' ? ROGUELIKE_DOUBLES_FORMAT : ROGUELIKE_SINGLES_FORMAT;
        expect(
          validateTeamAgainstFormat(boss.pokePasteText, showdownFmt),
          `Chefe Andar ${floor} (${fmt})`
        ).toEqual([]);
      }
    }
  });

  it('getDailyChallengeForDate gera 3 opções emprestadas aleatórias por usuário e alterna entre dias', () => {
    const singlesU1 = getDailyChallengeForDate('2026-12-17', 'singles', 'user-alpha');
    const singlesU2 = getDailyChallengeForDate('2026-12-17', 'singles', 'user-beta');
    const doublesDay = getDailyChallengeForDate('2026-12-17', 'doubles', 'user-alpha');

    expect(singlesU1.rentalOptions).toHaveLength(3);
    expect(singlesU2.rentalOptions).toHaveLength(3);
    expect(doublesDay.rentalOptions).toHaveLength(3);
    expect(singlesU1.opponentPreview).toHaveLength(6);
    expect(doublesDay.opponentPreview).toHaveLength(6);

    // Oponente do dia é igual para ambos usuários, mas as 3 equipes emprestadas mudam por usuário
    expect(singlesU1.opponentTeamPaste).toBe(singlesU2.opponentTeamPaste);
    const u1Sig = singlesU1.rentalOptions.map((o) => o.pokePasteText).join('||');
    const u2Sig = singlesU2.rentalOptions.map((o) => o.pokePasteText).join('||');
    expect(u1Sig).not.toBe(u2Sig);

    const nextDayDoubles = getDailyChallengeForDate('2026-12-18', 'doubles', 'user-alpha');
    expect(nextDayDoubles.opponentTeamPaste).not.toBe(doublesDay.opponentTeamPaste);
    expect(nextDayDoubles.rentalOptions[0].pokePasteText).not.toBe(
      doublesDay.rentalOptions[0].pokePasteText
    );
  });

  it('Torre Roguelike rotaciona tema, chefes e escalações todo dia e sem Protect nos times da IA', () => {
    const dayA = getDailyTowerSummary('2026-12-17');
    const dayB = getDailyTowerSummary('2026-12-18');
    expect(dayA.dateKey).toBe('2026-12-17');
    expect(dayB.dateKey).toBe('2026-12-18');
    expect(dayA.themeName).not.toBe(dayB.themeName);
    expect(dayA.dateRangeLabel).not.toBe(dayB.dateRangeLabel);
    expect(dayA.resetLabel).toMatch(/todos os dias/i);

    const metaA = getTowerFloorMeta(1, '2026-12-17');
    const metaB = getTowerFloorMeta(1, '2026-12-18');
    expect(metaA.bossName).not.toBe(metaB.bossName);

    const bossA = buildRoguelikeBossForFloor({
      floorNumber: 1,
      format: 'doubles',
      seedKey: 'daily-tower-2026-12-17',
    });
    const bossASingles = buildRoguelikeBossForFloor({
      floorNumber: 1,
      format: 'singles',
      seedKey: 'daily-tower-2026-12-17',
    });
    const bossB = buildRoguelikeBossForFloor({
      floorNumber: 1,
      format: 'doubles',
      seedKey: 'daily-tower-2026-12-18',
    });
    // Mesmo elenco global da IA no mesmo dia (inclusive entre Singles e Doubles)
    expect(bossA.preview.map((p) => p.species)).toEqual(
      bossASingles.preview.map((p) => p.species)
    );
    // Troca o elenco global no dia seguinte
    expect(bossA.pokePasteText).not.toBe(bossB.pokePasteText);

    // ZERO Protect em todos os 15 andares da IA (Singles e Doubles)
    for (let floor = 1; floor <= 15; floor++) {
      for (const fmt of ['singles', 'doubles']) {
        const boss = buildRoguelikeBossForFloor({
          floorNumber: floor,
          format: fmt,
          seedKey: 'daily-tower-2026-12-18',
        });
        expect(boss.pokePasteText).not.toMatch(/^\-\s*(Protect|Detect)\s*$/mi);
        for (const mon of boss.preview) {
          expect(
            mon.moves.map((m) => m.toLowerCase()),
            `Protect encontrado no Chefe Andar ${floor} (${fmt}) - ${mon.species}`
          ).not.toContain('protect');
        }
      }
    }

    // ZERO Protect nos times adversários da IA do Desafio Diário (Singles e Doubles)
    for (const fmt of ['singles', 'doubles']) {
      for (const dateKey of ['2026-12-17', '2026-12-18', '2026-12-19']) {
        const daily = getDailyChallengeForDate(dateKey, fmt, 'user-check');
        expect(daily.opponentTeamPaste).not.toMatch(/^\-\s*(Protect|Detect)\s*$/mi);
        for (const mon of daily.opponentPreview) {
          expect(
            mon.moves.map((m) => m.toLowerCase()),
            `Protect encontrado no oponente IA Diário ${dateKey} (${fmt}) - ${mon.species}`
          ).not.toContain('protect');
        }
      }
    }
  });

  it('evolução automática roguelike e random seletivo funcionam conforme progressão', () => {
    // 3 estágios: Trapinch -> Vibrava (2 vitórias) -> Flygon (4 vitórias)
    // 2 estágios: Shellos -> Gastrodon (3 vitórias)
    let party = [
      { lineId: 'trapinch', stageIndex: 0, battlesWon: 0 },
      { lineId: 'shellos', stageIndex: 0, battlesWon: 0 },
    ];

    let step = advancePartyEvolutions({ party, clearedFloor: 1 });
    expect(step.evolutions).toHaveLength(0);
    expect(step.pendingBranchEvolutions).toHaveLength(0);
    party = step.nextParty;

    step = advancePartyEvolutions({ party, clearedFloor: 2 });
    expect(step.evolutions).toHaveLength(0);
    expect(step.nextParty[0].stageIndex).toBe(0); // nunca evolui automaticamente
    expect(step.pendingBranchEvolutions.map((p) => [p.lineId, p.options[0].preview.species])).toEqual([
      ['trapinch', 'Vibrava'],
    ]);
    // Simula jogador aceitando a evolução opcional Trapinch -> Vibrava
    party = step.nextParty.map((m, i) => (i === 0 ? { ...m, stageIndex: 1 } : m));

    step = advancePartyEvolutions({ party, clearedFloor: 3 });
    expect(step.evolutions).toHaveLength(0);
    expect(step.pendingBranchEvolutions.map((p) => [p.lineId, p.options[0].preview.species])).toEqual([
      ['shellos', 'Gastrodon'],
    ]);
    // Simula jogador aceitando a evolução opcional Shellos -> Gastrodon
    party = step.nextParty.map((m, i) => (i === 1 ? { ...m, stageIndex: 1 } : m));

    step = advancePartyEvolutions({ party, clearedFloor: 4 });
    expect(step.evolutions).toHaveLength(0);
    expect(step.pendingBranchEvolutions.map((p) => [p.lineId, p.options[0].preview.species])).toEqual([
      ['trapinch', 'Flygon'],
    ]);
    party = step.nextParty.map((m, i) => (i === 0 ? { ...m, stageIndex: 2 } : m));
    expect(party[0].stageIndex).toBe(2);
    expect(party[1].stageIndex).toBe(1);

    // Random seletivo nunca repete linhas da equipe e entrega 3 opções distintas
    const choices = rollSelectiveRandomChoices({
      party,
      floorNumber: 5,
      format: 'doubles',
      seedKey: 'selective-test',
      count: 3,
    });
    expect(choices).toHaveLength(3);
    const choiceIds = new Set(choices.map((c) => c.lineId));
    expect(choiceIds.size).toBe(3);
    expect(choiceIds.has('trapinch')).toBe(false);
    expect(choiceIds.has('shellos')).toBe(false);
  });

  it('computeNextStreak progride corretamente em dias consecutivos e reseta após falha', () => {
    const s1 = computeNextStreak(
      { currentStreak: 0, bestStreak: 0, lastDailyWinDate: null },
      '2026-12-16'
    );
    expect(s1.currentStreak).toBe(1);
    expect(s1.incremented).toBe(true);

    const s2 = computeNextStreak(s1, '2026-12-17');
    expect(s2.currentStreak).toBe(2);
    expect(s2.bestStreak).toBe(2);

    const sSameDay = computeNextStreak(s2, '2026-12-17');
    expect(sSameDay.currentStreak).toBe(2);
    expect(sSameDay.incremented).toBe(false);

    const sGap = computeNextStreak(s2, '2026-12-20');
    expect(sGap.currentStreak).toBe(1);
    expect(sGap.bestStreak).toBe(2);
  });

  it('motor de IA respeita imunidades e evita fogo amigo em Doubles', () => {
    expect(getTypeEffectiveness('Ice', ['Dragon', 'Ground'])).toBe(4);
    expect(getTypeEffectiveness('Ground', ['Flying'])).toBe(0);

    const tracker = new PvEBattleStateTracker('p2');
    const dmgIntoLevitate = estimateExpectedDamageFrac({
      moveId: 'earthquake',
      attacker: { species: 'Garchomp', level: 100, hpFrac: 1, boosts: {} },
      attackerStats: { hp: 357, atk: 359, def: 226, spa: 176, spd: 206, spe: 333 },
      defender: { species: 'Rotom-Wash', level: 100, hpFrac: 1, revealedAbility: 'Levitate', boosts: {} },
      defenderStats: { hp: 304, atk: 149, def: 344, spa: 246, spd: 251, spe: 208 },
      defenderSideConditions: {},
      tracker,
    });
    expect(dmgIntoLevitate.frac).toBe(0);

    const ai = new CompetitiveBattleAI({ side: 'p2', difficulty: 'master', seed: 99 });
    ai.observeProtocol([
      '|gametype|doubles',
      '|switch|p1a: Incineroar|Incineroar, L50|100/100',
      '|switch|p1b: Rillaboom|Rillaboom, L50|100/100',
      '|switch|p2a: Garchomp|Garchomp, L50|100/100',
      '|switch|p2b: Heatran|Heatran, L50|100/100',
      '|turn|1',
    ]);
    const choice = ai.chooseAction({
      active: [
        {
          moves: [
            { move: 'Earthquake', id: 'earthquake', target: 'allAdjacent' },
            { move: 'Stomping Tantrum', id: 'stompingtantrum', target: 'normal' },
          ],
        },
        {
          moves: [
            { move: 'Heat Wave', id: 'heatwave', target: 'allAdjacentFoes' },
            { move: 'Protect', id: 'protect', target: 'self' },
          ],
        },
      ],
      side: {
        pokemon: [
          {
            details: 'Garchomp, L50',
            condition: '183/183',
            active: true,
            stats: { atk: 182, def: 115, spa: 90, spd: 105, spe: 169 },
            moves: ['earthquake', 'stompingtantrum'],
            baseAbility: 'roughskin',
            item: 'lifeorb',
            teraType: 'Ground',
          },
          {
            details: 'Heatran, L50',
            condition: '198/198',
            active: true,
            stats: { atk: 99, def: 126, spa: 200, spd: 126, spe: 97 },
            moves: ['heatwave', 'protect'],
            baseAbility: 'flashfire',
            item: 'leftovers',
            teraType: 'Grass',
          },
        ],
      },
    });
    expect(choice).not.toBe('move 1, move 1');
  });

  it('ciclo completo: Desafio Diário (Opção 2) + Torre Roguelike 2v2 em Doubles e Singles no BattleStream + placar por Streak', async () => {
    const localServer = createShowdownLocalServer({});
    const profiles = new Map();
    const dailyEntries = new Map();

    const storage = {
      async getPvEProfile(uid) {
        return profiles.get(uid) || null;
      },
      async getPvEProfilesForUsers(uids) {
        return uids.map((u) => profiles.get(u)).filter(Boolean);
      },
      async savePvEProfile(p) {
        profiles.set(p.userId, p);
      },
      async getPvEDailyEntry(uid, dk) {
        return dailyEntries.get(`${uid}__${dk}`) || null;
      },
      async getPvEDailyEntriesForUsers(uids, dk) {
        return uids.map((u) => dailyEntries.get(`${u}__${dk}`)).filter(Boolean);
      },
      async savePvEDailyEntry(e) {
        dailyEntries.set(`${e.userId}__${e.dateKey}`, e);
      },
      async getAcceptedFriendsForUser(uid) {
        return uid === 'u1' ? [{ userId: 'u-friend', username: 'cynthia' }] : [];
      },
    };

    const today = getDailyChallengeForDate().dateKey;
    await storage.savePvEProfile({
      userId: 'u-friend',
      currentStreak: 5,
      bestStreak: 7,
      lastDailyWinDate: today,
      bestTowerFloor: 4,
    });
    await storage.savePvEProfile({
      userId: 'u-stranger',
      currentStreak: 99,
      bestStreak: 99,
      lastDailyWinDate: today,
    });

    const manager = new PvEManager({
      showdownLocalServer: localServer,
      storage,
      aiDecisionDelayMs: 0,
    });

    async function playFullBattleToEnd(roomId) {
      const room = localServer.rooms.get(roomId);
      expect(room).toBeTruthy();
      const p1Bot = new CompetitiveBattleAI({ side: 'p1', difficulty: 'tactical', seed: 777 });

      const deadline = Date.now() + 12000;
      let lastRqid = 0;
      let seenChunks = 0;

      while (!room.ended && Date.now() < deadline) {
        while (seenChunks < room.rawUpdateChunks.length) {
          p1Bot.observeProtocol(room.rawUpdateChunks[seenChunks]);
          seenChunks += 1;
        }
        const rawReq = room.lastRequest.p1;
        if (rawReq && rawReq.startsWith('|request|')) {
          const parsed = JSON.parse(rawReq.slice('|request|'.length));
          if (parsed && !parsed.wait && parsed.rqid !== lastRqid) {
            lastRqid = parsed.rqid;
            const cmd = p1Bot.chooseAction(parsed) || 'default';
            await Promise.resolve(room.stream.write(`>p1 ${cmd}`));
          }
        }
        await new Promise((r) => setTimeout(r, 15));
      }

      expect(room.ended).toBe(true);
      await new Promise((r) => setTimeout(r, 40));
    }

    // 1. Desafio Diário com Opção 2 (índice 1) em Singles
    const dailySession = await manager.startSession({
      userId: 'u1',
      username: 'TreinadorTeste',
      mode: 'daily',
      format: 'singles',
      rentalOptionIndex: 1,
    });
    expect(dailySession.teamName).toContain('Opção 2');
    await playFullBattleToEnd(dailySession.battleRoomId);
    const dailyStatus = manager.getSessionStatus(dailySession.sessionId, { userId: 'u1' });
    expect(dailyStatus.isCompleted).toBe(true);
    expect(dailyStatus.resultSummary.scoreBreakdown).toBeNull();

    // 2. Torre Roguelike: 6 Base sorteados por usuário -> escolhe 4 -> 4v4 no Andar 1 contra IA global!
    const startRunU1 = await manager.startTowerRun({ userId: 'u1', format: 'doubles' });
    const startRunU2 = await manager.startTowerRun({ userId: 'u-friend', format: 'singles' });
    expect(startRunU1.towerRun.phase).toBe('drafting_starter');
    expect(startRunU1.towerRun.starterTarget).toBe(4);
    expect(startRunU1.towerRun.pendingChoices).toHaveLength(6);
    expect(startRunU2.towerRun.pendingChoices).toHaveLength(6);

    // Cada usuário recebe um sorteio distinto de 6 Pokémon Base
    const poolU1 = startRunU1.towerRun.pendingChoices.map((c) => c.lineId).sort().join(',');
    const poolU2 = startRunU2.towerRun.pendingChoices.map((c) => c.lineId).sort().join(',');
    expect(poolU1).not.toBe(poolU2);

    // Escolhe 4 de 6 Pokémon Base de uma vez e vai direto para o Andar 1 (4v4)
    const chosenFourIds = startRunU1.towerRun.pendingChoices.slice(0, 4).map((c) => c.choiceId);
    const picked = await manager.pickTowerChoice({
      userId: 'u1',
      choiceIds: chosenFourIds,
    });
    const pickedU2 = await manager.pickTowerChoice({
      userId: 'u-friend',
      choiceIds: startRunU2.towerRun.pendingChoices.slice(0, 4).map((c) => c.choiceId),
    });
    expect(picked.towerRun.phase).toBe('ready');
    expect(picked.towerRun.party).toHaveLength(4);
    expect(picked.towerRun.enemyOptions).toHaveLength(3);
    expect(picked.towerRun.enemyOptions[1].teamSize).toBe(4);

    // As 3 opções de inimigo do andar são globais entre todos os usuários no dia
    expect(picked.towerRun.enemyOptions.map((o) => o.trainerName)).toEqual(
      pickedU2.towerRun.enemyOptions.map((o) => o.trainerName)
    );
    expect(picked.towerRun.enemyOptions.map((o) => o.keySprites.map((s) => s.species))).toEqual(
      pickedU2.towerRun.enemyOptions.map((o) => o.keySprites.map((s) => s.species))
    );

    const towerSession = await manager.startSession({
      userId: 'u1',
      username: 'TreinadorTeste',
      mode: 'tower',
    });
    await playFullBattleToEnd(towerSession.battleRoomId);
    const towerStatus = manager.getSessionStatus(towerSession.sessionId, { userId: 'u1' });
    expect(towerStatus.isCompleted).toBe(true);
    expect(towerStatus.resultSummary.tower).toBeTruthy();

    // Verifica que overview traz rotação diária da Torre e placar entre amigos ordena por Streak
    const overview = await manager.getOverviewForUser('u1', 'TreinadorTeste');
    expect(overview.tower.weekly).toBeTruthy();
    expect(overview.tower.weekly.weekKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(overview.friendsLeaderboard[0].userId).toBe('u-friend');
    expect(overview.friendsLeaderboard[0].currentStreak).toBe(5);
    expect(overview.friendsLeaderboard.map((r) => r.userId)).not.toContain('u-stranger');
  }, 25000);

  it('remove completamente Terastallization do PvE (regras, payloads, comandos e zero Tera Blast)', async () => {
    expect(ROGUELIKE_SINGLES_FORMAT).toContain('Terastal Clause');
    expect(ROGUELIKE_DOUBLES_FORMAT).toContain('Terastal Clause');

    // Nenhum moveset da Torre ou do Pool Balanceado pode conter Tera Blast
    for (const line of ROGUELIKE_EVOLUTION_LINES) {
      for (const stage of line.stages) {
        const variants = stage.branches ? Object.values(stage.branches) : [stage];
        for (const variant of variants) {
          for (const fmt of ['singlesSets', 'doublesSets']) {
            for (const set of variant[fmt] || []) {
              expect(
                set.moves.map((m) => m.toLowerCase()),
                `Tera Blast encontrado em ${variant.species} (${fmt})`
              ).not.toContain('tera blast');
            }
          }
        }
      }
    }
    for (const entry of BALANCED_POKEMON_POOL) {
      for (const fmt of ['singles', 'doubles']) {
        const variants = getMovesetVariantsForPoolEntry(entry, fmt);
        for (const set of variants) {
          expect(
            set.moves.map((m) => m.toLowerCase()),
            `Tera Blast encontrado no pool ${entry.species} (${fmt})`
          ).not.toContain('tera blast');
        }
      }
    }

    // Inicia batalha PvE real no Showdown local e verifica ausência de canTerastallize no |request|
    const localServer = createShowdownLocalServer({});
    const teamA = buildRoguelikePartyPokePaste(
      [{ lineId: 'trapinch', stageIndex: 2, battlesWon: 6 }],
      'singles'
    );
    const teamB = buildRoguelikePartyPokePaste(
      [{ lineId: 'growlithe-hisui', stageIndex: 1, battlesWon: 6 }],
      'singles'
    );
    const started = await localServer.startPvEBattle({
      format: ROGUELIKE_SINGLES_FORMAT,
      p1Nick: 'PlayerPvE',
      p2Nick: 'BossPvE',
      p1TeamPaste: teamA,
      p2TeamPaste: teamB,
    });
    const room = localServer.rooms.get(started.roomId);
    expect(room).toBeTruthy();
    const deadline = Date.now() + 5000;
    while (!room.lastRequest.p1 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 15));
    }
    expect(room.lastRequest.p1).toBeTruthy();
    const reqJson = JSON.parse(room.lastRequest.p1.slice('|request|'.length));
    expect(reqJson.active?.[0]?.canTerastallize).toBeUndefined();
    expect(reqJson.active?.[0]?.canTerastall).toBeUndefined();
    for (const p of reqJson.side?.pokemon || []) {
      expect(p.teraType).toBeUndefined();
    }

    // Enviar comando com terastallize deve ter o sufixo removido pelo servidor PvE
    const fakeClient = { userid: room.p1Id, nick: 'PlayerPvE', ws: { readyState: 1, OPEN: 1, send: () => {} }, rooms: new Set([room.roomId]) };
    localServer.handleRoomCommand(fakeClient, room.roomId, '/choose move 1 terastallize');
    await room.stream.write('>p2 move 1');
    await new Promise((r) => setTimeout(r, 80));
    const joinedLogs = room.publicLogs.join('\n');
    expect(joinedLogs).not.toContain('|-terastallize|');
  });

  it('todos os Pokémon da Torre e do Pool Balanceado possuem 2+ movesets distintos e legais', () => {
    for (const line of ROGUELIKE_EVOLUTION_LINES) {
      for (const stage of line.stages) {
        const variants = stage.branches ? Object.values(stage.branches) : [stage];
        for (const variant of variants) {
          const sp = Dex.species.get(variant.species);
          expect(sp.exists, `Espécie inválida: ${variant.species}`).toBe(true);
          const allowedAbilities = Object.values(sp.abilities);

          for (const key of ['singlesSets', 'doublesSets']) {
            const sets = variant[key];
            expect(sets.length, `${variant.species} ${key} precisa de >= 2 sets`).toBeGreaterThanOrEqual(2);
            const sigs = new Set();
            for (const set of sets) {
              expect(
                allowedAbilities,
                `Habilidade inválida ${set.ability} em ${variant.species}`
              ).toContain(set.ability);
              expect(set.moves).toHaveLength(4);
              for (const mv of set.moves) {
                expect(
                  isMoveLegalForSpecies(variant.species, mv),
                  `Golpe ilegal "${mv}" em ${variant.species} (${key})`
                ).toBe(true);
              }
              sigs.add(set.moves.slice().sort().join('|') + '@' + set.item);
            }
            expect(sigs.size, `${variant.species} ${key} precisa de variação real`).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }

    for (const entry of BALANCED_POKEMON_POOL) {
      for (const fmt of ['singles', 'doubles']) {
        const variants = getMovesetVariantsForPoolEntry(entry, fmt);
        expect(variants.length, `Pool ${entry.species} ${fmt} precisa de >= 2 sets`).toBeGreaterThanOrEqual(2);
        for (const set of variants) {
          expect(set.moves).toHaveLength(4);
          for (const mv of set.moves) {
            expect(
              isMoveLegalForSpecies(entry.species, mv),
              `Golpe ilegal "${mv}" no pool ${entry.species} (${fmt})`
            ).toBe(true);
          }
        }
      }
    }
  });

  it('IA reconhece habilidades únicas (Gastly -> Levitate), respeita ocultas e aprende por experiência durante toda a batalha', () => {
    // 1. Conhecimento público legítimo: Gastly só tem Levitate
    expect(getGuaranteedSpeciesAbilityId('Gastly')).toBe('levitate');
    expect(getGuaranteedSpeciesAbilityId('Rotom-Wash')).toBe('levitate');
    // Multi-habilidade: NÃO pode roubar info oculta antes da revelação
    expect(getGuaranteedSpeciesAbilityId('Bronzong')).toBeFalsy();
    expect(getGuaranteedSpeciesAbilityId('Gastrodon')).toBeFalsy();

    const aiGastly = new CompetitiveBattleAI({ side: 'p2', difficulty: 'master', seed: 42 });
    aiGastly.observeProtocol([
      '|gametype|singles',
      '|switch|p1a: Gastly|Gastly, L50|100/100',
      '|switch|p2a: Excadrill|Excadrill, L50|100/100',
      '|turn|1',
    ]);
    const vsGastly = aiGastly.chooseAction({
      active: [
        {
          moves: [
            { move: 'Earthquake', id: 'earthquake', target: 'allAdjacent' },
            { move: 'Iron Head', id: 'ironhead', target: 'normal' },
          ],
        },
      ],
      side: {
        pokemon: [
          {
            details: 'Excadrill, L50',
            condition: '185/185',
            active: true,
            stats: { atk: 187, def: 80, spa: 63, spd: 85, spe: 154 },
            moves: ['earthquake', 'ironhead'],
            baseAbility: 'sandrush',
            item: 'focussash',
          },
        ],
      },
    });
    // Deve escolher Iron Head (move 2), nunca Earthquake (move 1) contra Gastly
    expect(vsGastly).toBe('move 2');

    // 2. Aprendizado por experiência contra Bronzong (pode ter Levitate ou Heatproof)
    const aiLearn = new CompetitiveBattleAI({ side: 'p2', difficulty: 'master', seed: 42 });
    aiLearn.observeProtocol([
      '|gametype|singles',
      '|switch|p1a: Bronzong|Bronzong, L50|100/100',
      '|switch|p2a: Garchomp|Garchomp, L50|100/100',
      '|turn|1',
    ]);
    // Antes de descobrir Levitate, Earthquake parece forte contra Steel
    const reqVsBronzong = {
      active: [
        {
          moves: [
            { move: 'Earthquake', id: 'earthquake', target: 'allAdjacent' },
            { move: 'Crunch', id: 'crunch', target: 'normal' },
          ],
        },
      ],
      side: {
        pokemon: [
          {
            details: 'Garchomp, L50',
            condition: '183/183',
            active: true,
            stats: { atk: 182, def: 115, spa: 90, spd: 105, spe: 169 },
            moves: ['earthquake', 'crunch'],
            baseAbility: 'roughskin',
            item: 'lifeorb',
          },
        ],
      },
    };
    expect(aiLearn.chooseAction(reqVsBronzong)).toBe('move 1');

    // IA tenta Earthquake, erra por imunidade e aprende que este Bronzong tem Levitate
    aiLearn.observeProtocol([
      '|move|p2a: Garchomp|Earthquake|p1a: Bronzong',
      '|-immune|p1a: Bronzong|[from] ability: Levitate',
      '|turn|2',
      // Mesmo se Bronzong sair e voltar depois, a IA lembra durante toda a batalha!
      '|switch|p1a: Incineroar|Incineroar, L50|100/100',
      '|turn|3',
      '|switch|p1a: Bronzong|Bronzong, L50|100/100',
      '|turn|4',
    ]);
    expect(aiLearn.chooseAction(reqVsBronzong)).toBe('move 2');

    // 3. Aprendizado por cura/absorção (Gastrodon Storm Drain)
    const aiStorm = new CompetitiveBattleAI({ side: 'p2', difficulty: 'master', seed: 11 });
    aiStorm.observeProtocol([
      '|gametype|singles',
      '|switch|p1a: Gastrodon|Gastrodon, L50|100/100',
      '|switch|p2a: Milotic|Milotic, L50|100/100',
      '|turn|1',
      '|move|p2a: Milotic|Scald|p1a: Gastrodon',
      '|-ability|p1a: Gastrodon|Storm Drain|boost',
      '|-boost|p1a: Gastrodon|spa|1',
      '|turn|2',
    ]);
    const choiceVsGastrodon = aiStorm.chooseAction({
      active: [
        {
          moves: [
            { move: 'Scald', id: 'scald', target: 'normal' },
            { move: 'Ice Beam', id: 'icebeam', target: 'normal' },
          ],
        },
      ],
      side: {
        pokemon: [
          {
            details: 'Milotic, L50',
            condition: '202/202',
            active: true,
            stats: { atk: 72, def: 144, spa: 120, spd: 145, spe: 101 },
            moves: ['scald', 'icebeam'],
            baseAbility: 'competitive',
            item: 'leftovers',
          },
        ],
      },
    });
    expect(choiceVsGastrodon).toBe('move 2');
  });

  it('IA nunca combina Helping Hand + Protect/Status/Fake Out em Doubles e evita Protect sem sentido em Singles', () => {
    const aiDoubles = new CompetitiveBattleAI({ side: 'p2', difficulty: 'master', seed: 7 });
    aiDoubles.observeProtocol([
      '|gametype|doubles',
      '|switch|p1a: Garchomp|Garchomp, L50|100/100',
      '|switch|p1b: Arcanine|Arcanine, L50|100/100',
      '|switch|p2a: Clefairy|Clefairy, L50|100/100',
      '|switch|p2b: Flutter Mane|Flutter Mane, L50|100/100',
      '|turn|1',
    ]);
    const doublesChoice = aiDoubles.chooseAction({
      active: [
        {
          moves: [
            { move: 'Helping Hand', id: 'helpinghand', target: 'adjacentAlly' },
            { move: 'Dazzling Gleam', id: 'dazzlinggleam', target: 'allAdjacentFoes' },
          ],
        },
        {
          moves: [
            { move: 'Protect', id: 'protect', target: 'self' },
            { move: 'Moonblast', id: 'moonblast', target: 'normal' },
          ],
        },
      ],
      side: {
        pokemon: [
          {
            details: 'Clefairy, L50',
            condition: '177/177',
            active: true,
            stats: { atk: 58, def: 110, spa: 80, spd: 85, spe: 55 },
            moves: ['helpinghand', 'dazzlinggleam'],
            baseAbility: 'friendguard',
            item: 'eviolite',
          },
          {
            details: 'Flutter Mane, L50',
            condition: '131/131',
            active: true,
            stats: { atk: 67, def: 75, spa: 187, spd: 155, spe: 205 },
            moves: ['protect', 'moonblast'],
            baseAbility: 'protosynthesis',
            item: 'choicespecs',
          },
        ],
      },
    });
    // Helping Hand (move 1) jamais pode ser pareado com Protect (move 1)
    expect(doublesChoice).not.toMatch(/^move 1\b.*,\s*move 1\b/);

    // Singles: sem Leftovers/Wish/burn no alvo, IA ataca ao invés de spamar Protect
    const aiSingles = new CompetitiveBattleAI({ side: 'p2', difficulty: 'master', seed: 13 });
    aiSingles.observeProtocol([
      '|gametype|singles',
      '|switch|p1a: Scizor|Scizor, L50|100/100',
      '|switch|p2a: Arcanine|Arcanine, L50|100/100',
      '|turn|1',
    ]);
    const singlesChoice = aiSingles.chooseAction({
      active: [
        {
          moves: [
            { move: 'Protect', id: 'protect', target: 'self' },
            { move: 'Flare Blitz', id: 'flareblitz', target: 'normal' },
          ],
        },
      ],
      side: {
        pokemon: [
          {
            details: 'Arcanine, L50',
            condition: '165/165',
            active: true,
            stats: { atk: 162, def: 100, spa: 120, spd: 100, spe: 161 },
            moves: ['protect', 'flareblitz'],
            baseAbility: 'intimidate',
            item: 'lifeorb',
          },
        ],
      },
    });
    expect(singlesChoice).toBe('move 2');
  });

  it('evoluções ramificadas (Scyther -> Scizor/Kleavor), regra Andar 7+ 100% evoluído, loja de moedas e sprites Hisui', async () => {
    // 1. Sprites Hisui e formas alternativas retornam spriteId exato do Showdown
    const hisuiChecks = [
      [{ lineId: 'growlithe-hisui', stageIndex: 1, battlesWon: 4 }, 'arcanine-hisui'],
      [{ lineId: 'oshawott', stageIndex: 2, battlesWon: 6 }, 'samurott-hisui'],
      [{ lineId: 'goomy', stageIndex: 2, branchId: 'goodra-hisui', battlesWon: 6 }, 'goodra-hisui'],
      [{ lineId: 'cyndaquil', stageIndex: 2, battlesWon: 6 }, 'typhlosion-hisui'],
      [{ lineId: 'zorua-hisui', stageIndex: 1, battlesWon: 4 }, 'zoroark-hisui'],
      [{ lineId: 'wooper-paldea', stageIndex: 0, battlesWon: 0 }, 'wooper-paldea'],
      [{ lineId: 'scyther', stageIndex: 1, branchId: 'kleavor', battlesWon: 4 }, 'kleavor'],
    ];
    for (const [member, expectedSpriteId] of hisuiChecks) {
      const preview = buildMemberPreview(member, 'singles');
      expect(preview.spriteId).toBe(expectedSpriteId);
      const paste = buildRoguelikePartyPokePaste([member], 'singles');
      const parsed = parseTeamPreviewSummary(paste);
      expect(parsed[0].spriteId).toBe(expectedSpriteId);
    }

    // 2. Andar 7+: ZERO Pokémon não evoluídos nos chefes da IA e nos recrutamentos
    for (let floor = 7; floor <= 15; floor++) {
      for (const fmt of ['singles', 'doubles']) {
        const boss = buildRoguelikeBossForFloor({
          floorNumber: floor,
          format: fmt,
          seedKey: 'floor7-rule-check',
        });
        for (const mon of boss.preview) {
          const sp = Dex.species.get(mon.species);
          expect(
            sp.evos?.length || 0,
            `Boss Andar ${floor} (${fmt}) trouxe não evoluído: ${mon.species}`
          ).toBe(0);
        }

        const recruits = rollSelectiveRandomChoices({
          party: [],
          floorNumber: floor,
          format: fmt,
          seedKey: `floor7-recruit-${floor}-${fmt}`,
          count: 3,
        });
        for (const rec of recruits) {
          const sp = Dex.species.get(rec.species);
          expect(
            sp.evos?.length || 0,
            `Recruta Andar ${floor} (${fmt}) trouxe não evoluído: ${rec.species}`
          ).toBe(0);
        }
      }
    }

    // 3. Ao concluir o Andar 6 (entrando no Andar 7), membros do jogador NÃO evoluem automaticamente:
    // tanto lineares (Trapinch) quanto ramificados (Scyther) viram opções opcionais em pendingBranchEvolutions
    const stepFloor6 = advancePartyEvolutions({
      party: [
        { lineId: 'trapinch', stageIndex: 0, battlesWon: 0, customItem: 'Eviolite' },
        { lineId: 'scyther', stageIndex: 0, battlesWon: 0 },
      ],
      clearedFloor: 6,
      format: 'singles',
    });
    expect(stepFloor6.evolutions).toHaveLength(0);
    expect(stepFloor6.nextParty[0].stageIndex).toBe(0); // NÃO evoluiu automaticamente no Andar 7!
    expect(stepFloor6.nextParty[1].stageIndex).toBe(0);
    expect(stepFloor6.pendingBranchEvolutions).toHaveLength(2);
    expect(stepFloor6.pendingBranchEvolutions[0].lineId).toBe('trapinch');
    expect(stepFloor6.pendingBranchEvolutions[0].isBranched).toBe(false);
    expect(stepFloor6.pendingBranchEvolutions[0].options).toHaveLength(1);
    expect(stepFloor6.pendingBranchEvolutions[1].lineId).toBe('scyther');
    expect(stepFloor6.pendingBranchEvolutions[1].isBranched).toBe(true);
    expect(
      stepFloor6.pendingBranchEvolutions[1].options.map((o) => o.preview.species).sort()
    ).toEqual(['Kleavor', 'Scizor']);

    // 4. Fluxo completo no PvEManager: recusar evolução (manter Eviolite), escolher ramificada + comprar na loja
    const localServer = createShowdownLocalServer({});
    const profiles = new Map();
    const storage = {
      async getPvEProfile(uid) { return profiles.get(uid) || null; },
      async getPvEProfilesForUsers(uids) { return uids.map((u) => profiles.get(u)).filter(Boolean); },
      async savePvEProfile(p) { profiles.set(p.userId, p); },
      async getPvEDailyEntry() { return null; },
      async getPvEDailyEntriesForUsers() { return []; },
      async savePvEDailyEntry() {},
      async getAcceptedFriendsForUser() { return []; },
    };
    const manager = new PvEManager({ showdownLocalServer: localServer, storage, aiDecisionDelayMs: 0 });
    await manager.startTowerRun({ userId: 'u-shop', format: 'singles' });
    const profile = await storage.getPvEProfile('u-shop');
    // Coloca a run em reward_draft com moedas, Trapinch (com Eviolite) e Scyther com evoluções opcionais pendentes
    profile.towerRun.phase = 'reward_draft';
    profile.towerRun.currentFloor = 7;
    profile.towerRun.highestFloorCleared = 6;
    profile.towerRun.coins = 300;
    profile.towerRun.lastCoinsEarned = 165;
    profile.towerRun.party = [
      { lineId: 'trapinch', stageIndex: 0, battlesWon: 6, setIndex: 0, customItem: 'Eviolite' },
      { lineId: 'scyther', stageIndex: 0, battlesWon: 6, setIndex: 0 },
    ];
    profile.towerRun.pendingBranchEvolutions = stepFloor6.pendingBranchEvolutions;
    profile.towerRun.pendingChoices = rollSelectiveRandomChoices({
      party: profile.towerRun.party,
      floorNumber: 7,
      format: 'singles',
      seedKey: 'shop-test',
      count: 3,
    });
    await storage.savePvEProfile(profile);

    // Recusa evoluir Trapinch -> mantém Trapinch com Eviolite intacto
    const kept = await manager.chooseTowerBranchEvolution({
      userId: 'u-shop',
      partyIndex: 0,
      branchId: '__skip__',
      skip: true,
    });
    expect(kept.skipped).toBe(true);
    expect(kept.towerRun.pendingBranchEvolutions).toHaveLength(1);
    expect(kept.towerRun.party[0].species).toBe('Trapinch');
    expect(kept.towerRun.party[0].item).toBe('Eviolite');

    // Escolhe evoluir Scyther -> Kleavor
    const evolved = await manager.chooseTowerBranchEvolution({
      userId: 'u-shop',
      partyIndex: 1,
      branchId: 'kleavor',
    });
    expect(evolved.towerRun.pendingBranchEvolutions).toHaveLength(0);
    expect(evolved.towerRun.party[1].species).toBe('Kleavor');
    expect(evolved.towerRun.party[1].spriteId).toBe('kleavor');
    expect(evolved.towerRun.shop).toBeTruthy();
    expect(evolved.towerRun.shop.items).toHaveLength(TOWER_SHOP_STOCK_SIZE);

    // Estoque da loja sorteia itens competitivos aleatórios diferentes entre andares
    const otherFloorStock = rollTowerShopItems({
      seedKey: 'different-floor-seed',
      format: 'singles',
      party: profile.towerRun.party,
      count: TOWER_SHOP_STOCK_SIZE,
    });
    expect(otherFloorStock).toHaveLength(TOWER_SHOP_STOCK_SIZE);
    const currentNames = evolved.towerRun.shop.items.map((it) => it.name).sort().join(',');
    const otherNames = otherFloorStock.map((it) => it.name).sort().join(',');
    expect(currentNames).not.toBe(otherNames);

    // Escolhe a divisão de Itens na bifurcação antes de comprar
    await manager.chooseTowerShopDivision({ userId: 'u-shop', division: 'items' });

    // Rejeita item fora do estoque aleatório atual do andar
    const rolledNameSet = new Set(evolved.towerRun.shop.items.map((it) => it.name));
    const unrolledItem = TOWER_SHOP_ITEMS.find(
      (it) => !rolledNameSet.has(it.name) && it.name !== evolved.towerRun.party[0].item
    );
    expect(unrolledItem).toBeTruthy();
    await expect(
      manager.buyTowerShop({
        userId: 'u-shop',
        kind: 'item',
        partyIndex: 0,
        itemName: unrolledItem.name,
      })
    ).rejects.toThrow(/estoque/i);

    // Compra troca de item do estoque sorteado no Flygon (70 moedas)
    const buyableItem = evolved.towerRun.shop.items.find(
      (it) =>
        it.name !== evolved.towerRun.party[0].item &&
        it.name !== 'Assault Vest' &&
        !it.requiresNotFullyEvolved
    );
    expect(buyableItem).toBeTruthy();
    const afterItem = await manager.buyTowerShop({
      userId: 'u-shop',
      kind: 'item',
      partyIndex: 0,
      itemName: buyableItem.name,
    });
    expect(afterItem.towerRun.coins).toBe(300 - TOWER_SHOP_COSTS.itemSwap);
    expect(afterItem.towerRun.party[0].item).toBe(buyableItem.name);

    // Tentar comprar golpe com a divisão de Itens trancada é rejeitado pelo servidor
    await expect(
      manager.buyTowerShop({
        userId: 'u-shop',
        kind: 'move',
        partyIndex: 0,
        moveSlotIndex: 3,
        moveName: 'Earthquake',
      })
    ).rejects.toThrow(/trancada/i);

    // Simula próximo andar para testar a divisão de Golpes separadamente
    const profMoveFloor = await storage.getPvEProfile('u-shop');
    profMoveFloor.towerRun.chosenShopDivision = 'moves';
    await storage.savePvEProfile(profMoveFloor);

    // Rejeita golpe ilegal na loja (Spore no Flygon)
    await expect(
      manager.buyTowerShop({
        userId: 'u-shop',
        kind: 'move',
        partyIndex: 0,
        moveSlotIndex: 3,
        moveName: 'Spore',
      })
    ).rejects.toThrow(/não pode aprender/i);

    // Compra golpe legal da loja no Trapinch mantido sem evoluir (90 moedas)
    const legalOptions = getCuratedShopMovesForMember(
      { lineId: 'trapinch', stageIndex: 0, battlesWon: 6, setIndex: 0 },
      'singles'
    );
    expect(legalOptions.length).toBeGreaterThan(0);
    const chosenMove = legalOptions[0].name;
    const afterMove = await manager.buyTowerShop({
      userId: 'u-shop',
      kind: 'move',
      partyIndex: 0,
      moveSlotIndex: 3,
      moveName: chosenMove,
    });
    expect(afterMove.towerRun.coins).toBe(300 - TOWER_SHOP_COSTS.itemSwap - TOWER_SHOP_COSTS.moveSwap);
    expect(afterMove.towerRun.party[0].moves[3]).toBe(chosenMove);

    // Simula próximo andar para testar a divisão de Habilidades separadamente
    const profAbilityFloor = await storage.getPvEProfile('u-shop');
    profAbilityFloor.towerRun.chosenShopDivision = 'abilities';
    await storage.savePvEProfile(profAbilityFloor);

    // Rejeita habilidade ilegal na loja (Wonder Guard no Kleavor)
    await expect(
      manager.buyTowerShop({
        userId: 'u-shop',
        kind: 'ability',
        partyIndex: 1,
        abilityName: 'Wonder Guard',
      })
    ).rejects.toThrow(/habilidade/i);

    // Compra troca de habilidade legal no Kleavor (80 moedas)
    const kleavorAbilities = afterMove.towerRun.shop.abilityOptionsByPartyIndex[1];
    expect(kleavorAbilities.length).toBeGreaterThanOrEqual(2);
    const currentKleavorAbility = afterMove.towerRun.party[1].ability;
    const altAbility = kleavorAbilities.find((ab) => ab.name !== currentKleavorAbility);
    expect(altAbility).toBeTruthy();

    const afterAbility = await manager.buyTowerShop({
      userId: 'u-shop',
      kind: 'ability',
      partyIndex: 1,
      abilityName: altAbility.name,
    });
    expect(afterAbility.towerRun.coins).toBe(
      300 - TOWER_SHOP_COSTS.itemSwap - TOWER_SHOP_COSTS.moveSwap - TOWER_SHOP_COSTS.abilitySwap
    );
    expect(afterAbility.towerRun.party[1].ability).toBe(altAbility.name);

    const updatedProfile = await storage.getPvEProfile('u-shop');
    const updatedPaste = buildRoguelikePartyPokePaste(updatedProfile.towerRun.party, 'singles');
    expect(updatedPaste).toContain(`Ability: ${altAbility.name}`);
    expect(validateTeamAgainstFormat(updatedPaste, ROGUELIKE_SINGLES_FORMAT)).toEqual([]);

    // Recoloca uma evolução opcional pendente no Trapinch para confirmar que NÃO bloqueia recrutamento nem loja nem avanço
    const profWithOpt = await storage.getPvEProfile('u-shop');
    profWithOpt.towerRun.pendingBranchEvolutions = [stepFloor6.pendingBranchEvolutions[0]];
    await storage.savePvEProfile(profWithOpt);

    // Escolher o Pokémon de recrutamento NÃO pula a loja automaticamente e funciona mesmo com evolução opcional pendente
    const recruitChoiceId = afterAbility.towerRun.pendingChoices[0].choiceId;
    const afterRecruit = await manager.pickTowerChoice({
      userId: 'u-shop',
      choiceId: recruitChoiceId,
    });
    expect(afterRecruit.towerRun.phase).toBe('reward_draft');
    expect(afterRecruit.towerRun.pendingChoices).toHaveLength(0);
    expect(afterRecruit.towerRun.shop.available).toBe(true);
    expect(afterRecruit.towerRun.party).toHaveLength(3);
    expect(afterRecruit.towerRun.pendingBranchEvolutions).toHaveLength(1);

    // Só sai da tela da loja quando o jogador clicar explicitamente em Avançar (proceed: true)
    const afterProceed = await manager.pickTowerChoice({
      userId: 'u-shop',
      proceed: true,
    });
    expect(afterProceed.towerRun.phase).toBe('ready');
    expect(afterProceed.towerRun.party[0].species).toBe('Trapinch'); // continua sem evoluir!
  });

  it('batalhas Doubles PvE (Desafio Diário e Torre Roguelike) usam Bring-6 Pick-4 e a IA escolhe exatamente 4 Pokémon', () => {
    expect(ROGUELIKE_DOUBLES_FORMAT).toContain('Picked Team Size=4');
    expect(ROGUELIKE_DOUBLES_FORMAT).toContain('Terastal Clause');

    const ai = new CompetitiveBattleAI({
      aiSideId: 'p2',
      opponentSideId: 'p1',
      format: 'doubles',
      difficulty: 'elite',
    });
    const pickCmd = ai.chooseAction({
      teamPreview: true,
      maxChosenTeamSize: 4,
      side: {
        id: 'p2',
        pokemon: [
          { ident: 'p2: Incineroar', details: 'Incineroar, L50, M', condition: '100/100', active: false, stats: { atk: 135, def: 110, spa: 90, spd: 110, spe: 80 }, moves: ['fakeout', 'flareblitz', 'knockoff', 'partingshot'], baseAbility: 'intimidate', item: 'sitrusberry' },
          { ident: 'p2: Flutter Mane', details: 'Flutter Mane, L50', condition: '100/100', active: false, stats: { atk: 55, def: 75, spa: 187, spd: 155, spe: 205 }, moves: ['moonblast', 'shadowball', 'dazzlinggleam', 'icywind'], baseAbility: 'protosynthesis', item: 'focusash' },
          { ident: 'p2: Rillaboom', details: 'Rillaboom, L50, M', condition: '100/100', active: false, stats: { atk: 175, def: 110, spa: 72, spd: 95, spe: 105 }, moves: ['fakeout', 'grassyglide', 'woodhammer', 'uturn'], baseAbility: 'grassysurge', item: 'assaultvest' },
          { ident: 'p2: Landorus', details: 'Landorus-Therian, L50, M', condition: '100/100', active: false, stats: { atk: 197, def: 110, spa: 112, spd: 100, spe: 143 }, moves: ['stompingtantrum', 'rockslide', 'uturn', 'crunch'], baseAbility: 'intimidate', item: 'choicescarf' },
          { ident: 'p2: Amoonguss', details: 'Amoonguss, L50, F', condition: '100/100', active: false, stats: { atk: 85, def: 120, spa: 105, spd: 115, spe: 50 }, moves: ['spore', 'ragepowder', 'pollenpuff', 'sludgebomb'], baseAbility: 'regenerator', item: 'rockyhelmet' },
          { ident: 'p2: Chien-Pao', details: 'Chien-Pao, L50', condition: '100/100', active: false, stats: { atk: 172, def: 100, spa: 99, spd: 85, spe: 205 }, moves: ['iciclecrash', 'suckerpunch', 'sacredsword', 'iceshard'], baseAbility: 'swordofruin', item: 'lifeorb' },
        ],
      },
    });
    expect(pickCmd).toMatch(/^team [1-6]{4}$/);
    const digits = pickCmd.replace('team ', '').split('');
    expect(new Set(digits).size).toBe(4);
  });

  it('memória da Torre suporta até 3 saves por conta (inclusive de dias anteriores), pausar, continuar e apagar', async () => {
    const localServer = createShowdownLocalServer({});
    const profiles = new Map();
    const storage = {
      async getPvEProfile(uid) { return profiles.get(uid) || null; },
      async getPvEProfilesForUsers(uids) { return uids.map((u) => profiles.get(u)).filter(Boolean); },
      async savePvEProfile(p) { profiles.set(p.userId, p); },
      async getPvEDailyEntry() { return null; },
      async getPvEDailyEntriesForUsers() { return []; },
      async savePvEDailyEntry() {},
      async getAcceptedFriendsForUser() { return []; },
    };
    const manager = new PvEManager({ showdownLocalServer: localServer, storage, aiDecisionDelayMs: 0 });

    // 1. Cria Save #1 (Singles), escolhe 4 iniciais e simula que foi salvo em um dia anterior
    const s1 = await manager.startTowerRun({ userId: 'u-saves', format: 'singles' });
    await manager.pickTowerChoice({
      userId: 'u-saves',
      choiceIds: s1.towerRun.pendingChoices.slice(0, 4).map((c) => c.choiceId),
    });
    const prof1 = await storage.getPvEProfile('u-saves');
    prof1.towerRun.dateKey = '2026-12-10';
    prof1.towerRun.weekKey = '2026-12-10';
    prof1.towerSaves = prof1.towerSaves.map((r) =>
      r.runId === s1.towerRun.runId ? { ...r, dateKey: '2026-12-10', weekKey: '2026-12-10' } : r
    );
    await storage.savePvEProfile(prof1);

    // Recarrega o overview (simulando fechar o site e voltar em outro dia) — Save #1 permanece ativo!
    const overviewAfterReopen = await manager.getOverviewForUser('u-saves', 'JogadorSaves');
    expect(overviewAfterReopen.tower.activeRun?.runId).toBe(s1.towerRun.runId);
    expect(overviewAfterReopen.tower.activeRun?.dateKey).toBe('2026-12-10');
    expect(overviewAfterReopen.tower.activeRun?.isToday).toBe(false);
    expect(overviewAfterReopen.tower.savedRuns).toHaveLength(1);
    expect(overviewAfterReopen.tower.maxSaves).toBe(3);

    // 2. Pausa Save #1 (sem apagar) e cria Save #2 (Doubles) e Save #3 (Singles)
    const paused = await manager.pauseTowerRun({ userId: 'u-saves' });
    expect(paused.towerRun).toBeNull();
    expect(paused.savedRuns).toHaveLength(1);

    const s2 = await manager.startTowerRun({ userId: 'u-saves', format: 'doubles' });
    expect(s2.savedRuns).toHaveLength(2);
    await manager.pauseTowerRun({ userId: 'u-saves' });

    const s3 = await manager.startTowerRun({ userId: 'u-saves', format: 'singles' });
    expect(s3.savedRuns).toHaveLength(3);

    // 3. Tentar criar um 4º save deve ser bloqueado até apagar um dos 3 existentes
    await expect(
      manager.startTowerRun({ userId: 'u-saves', format: 'doubles' })
    ).rejects.toThrow(/Limite de 3 saves/i);

    // 4. Carrega o Save #1 (de um dia anterior) e confirma que pode iniciar batalha normalmente
    const loadedOld = await manager.loadTowerSave({ userId: 'u-saves', runId: s1.towerRun.runId });
    expect(loadedOld.towerRun.runId).toBe(s1.towerRun.runId);
    expect(loadedOld.towerRun.dateKey).toBe('2026-12-10');
    const oldSession = await manager.startSession({
      userId: 'u-saves',
      username: 'JogadorSaves',
      mode: 'tower',
    });
    expect(oldSession.battleRoomId).toBeTruthy();

    // 5. Apaga Save #2 e verifica que libera vaga para iniciar um novo save
    const afterDelete = await manager.deleteTowerSave({ userId: 'u-saves', runId: s2.towerRun.runId });
    expect(afterDelete.savedRuns).toHaveLength(2);
    expect(afterDelete.savedRuns.map((s) => s.runId)).not.toContain(s2.towerRun.runId);
    expect(afterDelete.towerRun?.runId).toBe(s1.towerRun.runId);

    const s4 = await manager.startTowerRun({ userId: 'u-saves', format: 'doubles' });
    expect(s4.savedRuns).toHaveLength(3);
  });

  it('Modo Augments (Cartas Táticas): Augment obrigatório no Andar 1, reroll individual, marcos 5/10, modificadores de loja/risco, Chefes Marco e persistência em save', async () => {
    expect(PLAYER_AUGMENT_CATALOG.length).toBeGreaterThanOrEqual(24);
    expect(BOSS_AUGMENT_CATALOG.length).toBe(6);

    const localServer = createShowdownLocalServer({});
    const profiles = new Map();
    const storage = {
      async getPvEProfile(uid) { return profiles.get(uid) || null; },
      async getPvEProfilesForUsers(uids) { return uids.map((u) => profiles.get(u)).filter(Boolean); },
      async savePvEProfile(p) { profiles.set(p.userId, p); },
      async getPvEDailyEntry() { return null; },
      async getPvEDailyEntriesForUsers() { return []; },
      async savePvEDailyEntry() {},
      async getAcceptedFriendsForUser() { return []; },
    };
    const manager = new PvEManager({ showdownLocalServer: localServer, storage, aiDecisionDelayMs: 0 });

    // 1. Inicia run no modo Augments (Doubles) e escolhe 4 iniciais -> entra OBRIGATORIAMENTE em augment_draft no Andar 1
    const started = await manager.startTowerRun({
      userId: 'u-aug',
      format: 'doubles',
      towerMode: 'augments',
    });
    expect(started.towerRun.towerMode).toBe('augments');
    expect(started.towerRun.phase).toBe('drafting_starter');

    const afterStarters = await manager.pickTowerChoice({
      userId: 'u-aug',
      choiceIds: started.towerRun.pendingChoices.slice(0, 4).map((c) => c.choiceId),
    });
    expect(afterStarters.towerRun.phase).toBe('augment_draft');
    expect(afterStarters.towerRun.currentFloor).toBe(1);
    expect(afterStarters.towerRun.pendingAugmentDraft).toBeTruthy();
    expect(afterStarters.towerRun.pendingAugmentDraft.floor).toBe(1);
    expect(afterStarters.towerRun.pendingAugmentDraft.pickIndex).toBe(1);
    expect(afterStarters.towerRun.pendingAugmentDraft.totalPicks).toBe(3);
    expect(afterStarters.towerRun.pendingAugmentDraft.options).toHaveLength(3);
    expect(afterStarters.towerRun.pendingAugmentDraft.rerolledSlots).toEqual([false, false, false]);
    expect(afterStarters.towerRun.pendingAugmentDraft.upcomingBossAugment).toBeNull();

    // Não permite iniciar batalha do Andar 1 antes de escolher o 1º Augment
    await expect(
      manager.startSession({ userId: 'u-aug', username: 'AugPlayer', mode: 'tower' })
    ).rejects.toThrow(/Augment/i);

    // 2. Reroll individual gratuito no slot 1 (troca só o slot 1, bloqueia 2º reroll no mesmo slot)
    const originalIds = afterStarters.towerRun.pendingAugmentDraft.options.map((o) => o.id);
    const afterReroll = await manager.rerollTowerAugmentSlot({ userId: 'u-aug', slotIndex: 1 });
    const rerolledIds = afterReroll.towerRun.pendingAugmentDraft.options.map((o) => o.id);
    expect(rerolledIds[0]).toBe(originalIds[0]);
    expect(rerolledIds[2]).toBe(originalIds[2]);
    expect(rerolledIds[1]).not.toBe(originalIds[1]);
    expect(new Set(rerolledIds).size).toBe(3);
    expect(afterReroll.towerRun.pendingAugmentDraft.rerolledSlots).toEqual([false, true, false]);

    await expect(
      manager.rerollTowerAugmentSlot({ userId: 'u-aug', slotIndex: 1 })
    ).rejects.toThrow(/reroll gratuito/i);

    // 3. Persistência no save durante augment_draft: pausar e recarregar preserva cartas e rerolledSlots exatos
    await manager.pauseTowerRun({ userId: 'u-aug' });
    const reloaded = await manager.loadTowerSave({
      userId: 'u-aug',
      runId: started.towerRun.runId,
    });
    expect(reloaded.towerRun.phase).toBe('augment_draft');
    expect(reloaded.towerRun.pendingAugmentDraft.options.map((o) => o.id)).toEqual(rerolledIds);
    expect(reloaded.towerRun.pendingAugmentDraft.rerolledSlots).toEqual([false, true, false]);
    expect(reloaded.savedRuns[0].towerMode).toBe('augments');
    expect(reloaded.savedRuns[0].phase).toBe('augment_draft');

    // 4. Escolhe o 1º Augment -> avança para ready no Andar 1 com 1 Augment ativo
    const chosenFirstId = reloaded.towerRun.pendingAugmentDraft.options[0].id;
    const afterFirstPick = await manager.chooseTowerAugment({
      userId: 'u-aug',
      augmentId: chosenFirstId,
    });
    expect(afterFirstPick.towerRun.phase).toBe('ready');
    expect(afterFirstPick.towerRun.activeAugments).toHaveLength(1);
    expect(afterFirstPick.towerRun.activeAugments[0].id).toBe(chosenFirstId);
    expect(afterFirstPick.towerRun.enemyOptions).toHaveLength(3);
    expect(afterFirstPick.towerRun.enemyOptions.every((o) => o.bossAugment === null)).toBe(true);

    // 5. Transição para Andar 5 (1º Chefe Marco): reward_draft -> proceed -> augment_draft com upcomingBossAugment visível
    const prof = await storage.getPvEProfile('u-aug');
    prof.towerRun.phase = 'reward_draft';
    prof.towerRun.currentFloor = 5;
    prof.towerRun.highestFloorCleared = 4;
    prof.towerRun.pendingChoices = [];
    prof.towerRun.pendingBranchEvolutions = [];
    prof.towerRun.activeAugments = [{ id: 'vitrine-expandida', floor: 1 }];
    await storage.savePvEProfile(prof);

    // Verifica reroll gratuito da vitrine da loja fornecido por Vitrine Expandida
    const overviewShop = await manager.getOverviewForUser('u-aug', 'AugPlayer');
    expect(overviewShop.tower.activeRun.shop.items.length).toBeGreaterThanOrEqual(11);
    expect(overviewShop.tower.activeRun.shop.freeShopRerollsRemaining).toBe(1);
    const beforeShopNames = overviewShop.tower.activeRun.shop.items.map((i) => i.name).join(',');
    // Escolhe a divisão de Itens antes de usar o reroll gratuito da vitrine
    await manager.chooseTowerShopDivision({ userId: 'u-aug', division: 'items' });
    const afterShopReroll = await manager.rerollTowerShopStock({ userId: 'u-aug' });
    expect(afterShopReroll.towerRun.shop.freeShopRerollsRemaining).toBe(0);
    expect(afterShopReroll.towerRun.shop.items.map((i) => i.name).join(',')).not.toBe(beforeShopNames);
    await expect(manager.rerollTowerShopStock({ userId: 'u-aug' })).rejects.toThrow(/reroll|gratuita|esgotad/i);

    // Avançar do reward_draft no Andar 5 abre o 2º Augment Draft (Andar 5) com preview do Chefe Marco
    const floor5Draft = await manager.pickTowerChoice({ userId: 'u-aug', proceed: true });
    expect(floor5Draft.towerRun.phase).toBe('augment_draft');
    expect(floor5Draft.towerRun.pendingAugmentDraft.floor).toBe(5);
    expect(floor5Draft.towerRun.pendingAugmentDraft.pickIndex).toBe(2);
    expect(floor5Draft.towerRun.pendingAugmentDraft.upcomingBossAugment).toBeTruthy();
    expect(floor5Draft.towerRun.pendingAugmentDraft.upcomingBossAugment.floor).toBe(5);

    const expectedFloor5BossAug = getBossAugmentForFloor({
      floorNumber: 5,
      cycleKey: floor5Draft.towerRun.dateKey,
    });
    expect(floor5Draft.towerRun.pendingAugmentDraft.upcomingBossAugment.id).toBe(
      expectedFloor5BossAug.id
    );

    // Força escolha de Tudo ou Nada no draft do Andar 5 para validar risco/recompensa + níveis dinâmicos no Showdown
    const profF5 = await storage.getPvEProfile('u-aug');
    profF5.towerRun.pendingAugmentDraft.optionIds[0] = 'tudo-ou-nada';
    await storage.savePvEProfile(profF5);

    const afterFloor5Aug = await manager.chooseTowerAugment({
      userId: 'u-aug',
      augmentId: 'tudo-ou-nada',
    });
    expect(afterFloor5Aug.towerRun.phase).toBe('ready');
    expect(afterFloor5Aug.towerRun.activeAugments.map((a) => a.id)).toContain('tudo-ou-nada');
    expect(afterFloor5Aug.towerRun.currentBoss.bossAugment?.id).toBe(expectedFloor5BossAug.id);
    // Jogador ganhou +1 nível (Nv. 51) — rebalanceado para interferir menos nas batalhas
    expect(afterFloor5Aug.towerRun.party[0].level).toBe(51);

    // Inicia batalha real no Showdown no modo Augments e valida que o nível 51 é preservado sem clamp para 50
    const augSession = await manager.startSession({
      userId: 'u-aug',
      username: 'AugPlayer',
      mode: 'tower',
    });
    expect(augSession.format).toBe('doubles');
    const augRoom = localServer.rooms.get(augSession.battleRoomId);
    expect(augRoom).toBeTruthy();
    const deadline = Date.now() + 5000;
    while (!augRoom.lastRequest.p1 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 15));
    }
    const reqJson = JSON.parse(augRoom.lastRequest.p1.slice('|request|'.length));
    expect(reqJson.side.pokemon[0].details).toContain('L51');

    // 6. Valida bloqueio da loja de itens com Tudo ou Nada + Draft de Campeão (5 opções + reroll)
    const profRisk = await storage.getPvEProfile('u-aug');
    profRisk.towerRun.phase = 'reward_draft';
    profRisk.towerRun.currentFloor = 6;
    profRisk.towerRun.coins = 500;
    profRisk.towerRun.activeAugments = [
      { id: 'tudo-ou-nada', floor: 1 },
      { id: 'draft-de-campeao', floor: 5 },
    ];
    profRisk.towerRun.pendingChoices = rollSelectiveRandomChoices({
      party: profRisk.towerRun.party,
      floorNumber: 6,
      format: 'doubles',
      seedKey: 'champ-draft-test',
      count: 5,
      bonusLevel: 2,
    });
    await storage.savePvEProfile(profRisk);

    const riskOverview = await manager.getOverviewForUser('u-aug', 'AugPlayer');
    expect(riskOverview.tower.activeRun.shop.itemShopBlocked).toBe(true);
    expect(riskOverview.tower.activeRun.pendingChoices).toHaveLength(5);
    expect(riskOverview.tower.activeRun.augmentModifiers.freeRecruitRerollsRemaining).toBe(1);

    await expect(
      manager.chooseTowerShopDivision({ userId: 'u-aug', division: 'items' })
    ).rejects.toThrow(/bloquead/i);

    await expect(
      manager.buyTowerShop({
        userId: 'u-aug',
        kind: 'item',
        partyIndex: 0,
        itemName: 'Life Orb',
      })
    ).rejects.toThrow(/divisão|bloquead/i);

    const beforeRecruitIds = riskOverview.tower.activeRun.pendingChoices.map((c) => c.lineId).join(',');
    const afterRecruitReroll = await manager.rerollTowerRecruitChoices({ userId: 'u-aug' });
    expect(afterRecruitReroll.towerRun.pendingChoices).toHaveLength(5);
    expect(afterRecruitReroll.towerRun.pendingChoices.map((c) => c.lineId).join(',')).not.toBe(
      beforeRecruitIds
    );
    expect(afterRecruitReroll.towerRun.augmentModifiers.freeRecruitRerollsRemaining).toBe(0);

    // 7. Valida que TODOS os Chefes Marco (5, 10, 15) com qualquer Augment de Chefe geram times 100% válidos e sem Protect
    for (const floor of [5, 10, 15]) {
      for (const fmt of ['singles', 'doubles']) {
        const bossAug = getBossAugmentForFloor({
          floorNumber: floor,
          cycleKey: '2026-12-18',
        });
        expect(bossAug).toBeTruthy();
        const boss = buildRoguelikeBossForFloor({
          floorNumber: floor,
          format: fmt,
          seedKey: 'daily-tower-2026-12-18',
          includeExplicitLevels: true,
          teamLevelOffset: bossAug.effects.bossLevelDelta || 0,
        });
        const showdownFmt =
          fmt === 'doubles'
            ? ROGUELIKE_AUGMENTS_DOUBLES_FORMAT
            : ROGUELIKE_AUGMENTS_SINGLES_FORMAT;
        expect(validateTeamAgainstFormat(boss.pokePasteText, showdownFmt)).toEqual([]);
        expect(boss.pokePasteText).not.toMatch(/^\-\s*(Protect|Detect)\s*$/mi);
      }
    }
  });

  it('Rebalanceamento dos Augments: limita bônus de combate, descontos e evita evoluções globais imediatas', () => {
    for (const aug of PLAYER_AUGMENT_CATALOG) {
      const fx = aug.effects || {};
      expect(fx.playerLevelBonus || 0, `${aug.id} playerLevelBonus`).toBeLessThanOrEqual(1);
      expect(fx.enemyLevelBonus || 0, `${aug.id} enemyLevelBonus`).toBeLessThanOrEqual(1);
      expect(
        fx.milestoneBossExtraLevelBonus || 0,
        `${aug.id} milestoneBossExtraLevelBonus`
      ).toBeLessThanOrEqual(1);
      expect(Boolean(fx.instantEvolveFinal), `${aug.id} instantEvolveFinal`).toBe(false);
      expect(fx.instantEvolveSteps || 0, `${aug.id} instantEvolveSteps`).toBe(0);
      expect(Boolean(fx.instantFinalAce), `${aug.id} instantFinalAce`).toBe(false);
      expect(fx.instantEliteItemsCount || 0, `${aug.id} instantEliteItemsCount`).toBeLessThanOrEqual(1);
      expect(fx.shopDiscountPct || 0, `${aug.id} shopDiscountPct`).toBeLessThanOrEqual(30);
      expect(fx.coinsBonusPct || 0, `${aug.id} coinsBonusPct`).toBeLessThanOrEqual(45);
      expect(fx.instantCoins || 0, `${aug.id} instantCoins`).toBeLessThanOrEqual(160);
    }

    for (const bossAug of BOSS_AUGMENT_CATALOG) {
      const fx = bossAug.effectsForFloor(15);
      expect(fx.bossLevelBonus || 0, `${bossAug.id} bossLevelBonus`).toBeLessThanOrEqual(1);
      expect(fx.bossEarlyFinalCount || 0, `${bossAug.id} bossEarlyFinalCount`).toBeLessThanOrEqual(2);
      expect(Boolean(fx.bossEliteItems), `${bossAug.id} bossEliteItems`).toBe(false);
      expect(Boolean(fx.bossDefensiveItems), `${bossAug.id} bossDefensiveItems`).toBe(false);
      expect(Boolean(fx.bossOptimalAbilities), `${bossAug.id} bossOptimalAbilities`).toBe(false);
      expect(Boolean(fx.bossCoverageMoves), `${bossAug.id} bossCoverageMoves`).toBe(false);
      if (fx.bossEliteItemsCount) expect(fx.bossEliteItemsCount).toBeLessThanOrEqual(2);
      if (fx.bossDefensiveItemsCount) expect(fx.bossDefensiveItemsCount).toBeLessThanOrEqual(2);
      if (fx.bossOptimalAbilitiesLimit) expect(fx.bossOptimalAbilitiesLimit).toBeLessThanOrEqual(2);
      if (fx.bossCoverageMovesLimit) expect(fx.bossCoverageMovesLimit).toBeLessThanOrEqual(2);
    }

    // Despertar de Habilidade agora corta 50% do custo da Loja (80 -> 40) sem otimizar o time inteiro de graça
    const modsAbility = computeAugmentModifiers({
      towerMode: 'augments',
      currentFloor: 1,
      activeAugments: [{ id: 'despertar-de-habilidade', floor: 1 }],
    });
    expect(modsAbility.freeAbilitySwap).toBe(false);
    expect(modsAbility.shopCosts.abilitySwap).toBe(40);
    expect(modsAbility.freeShopRerollsRemaining).toBe(1);

    // Forma Suprema evolui APENAS 1 Pokémon (líder) em +1 estágio, mantendo o resto em estágio 0
    const formaSuprema = PLAYER_AUGMENT_CATALOG.find((a) => a.id === 'forma-suprema');
    const applied = applyAugmentImmediateEffects({
      run: {
        runId: 'test-bal',
        currentFloor: 1,
        coins: 100,
        party: [
          { lineId: 'chimchar', stageIndex: 0, branchId: null, setIndex: 0, battlesWon: 0 },
          { lineId: 'piplup', stageIndex: 0, branchId: null, setIndex: 0, battlesWon: 0 },
          { lineId: 'gastly', stageIndex: 0, branchId: null, setIndex: 0, battlesWon: 0 },
        ],
      },
      augment: formaSuprema,
      format: 'doubles',
    });
    expect(applied.nextParty[0].stageIndex).toBe(1);
    expect(applied.nextParty[1].stageIndex).toBe(0);
    expect(applied.nextParty[2].stageIndex).toBe(0);

    // Boss Arsenal Competitivo aplica no máximo 2 itens
    const bossRes = applyBossAugmentToMembers({
      members: [
        { lineId: 'chimchar', stageIndex: 2, branchId: null, setIndex: 0 },
        { lineId: 'piplup', stageIndex: 2, branchId: null, setIndex: 0 },
        { lineId: 'gastly', stageIndex: 2, branchId: null, setIndex: 0 },
        { lineId: 'deino', stageIndex: 2, branchId: null, setIndex: 0 },
      ],
      bossAugment: getBossAugmentForFloor({ floorNumber: 10, cycleKey: '2026-12-18' }),
      format: 'doubles',
    });
    expect(bossRes.members.length).toBe(4);
    expect(bossRes.members.filter((m) => Boolean(m.customItem)).length).toBeLessThanOrEqual(2);
    expect(bossRes.members.filter((m) => Boolean(m.customAbility)).length).toBeLessThanOrEqual(2);
    expect(bossRes.members.filter((m) => Boolean(m.customMoves)).length).toBeLessThanOrEqual(2);
    for (const m of bossRes.members) {
      expect(m.levelOffset || 0).toBeLessThanOrEqual(1);
    }

    // Teto defensivo de níveis acumulados (mesmo combinando 3 cartas de risco de nível)
    const stackedMods = computeAugmentModifiers({
      towerMode: 'augments',
      currentFloor: 10,
      activeAugments: [
        { id: 'treino-espartano', floor: 1 },
        { id: 'tudo-ou-nada', floor: 5 },
        { id: 'ascensao-perigosa', floor: 10 },
      ],
    });
    expect(stackedMods.playerLevelBonus).toBeLessThanOrEqual(2);
  });

  it('garante pool expandido (90 linhas) e zero itens ou Pokémon repetidos no time do player e do inimigo (Singles e Doubles)', async () => {
    expect(ROGUELIKE_EVOLUTION_LINES.length).toBeGreaterThanOrEqual(85);
    const lineIds = new Set(ROGUELIKE_EVOLUTION_LINES.map((l) => l.lineId));
    expect(lineIds.size).toBe(ROGUELIKE_EVOLUTION_LINES.length);
    for (const expectedId of ['eevee', 'applin', 'tyrogue', 'poliwag', 'snorunt', 'rowlet', 'dratini', 'gible', 'larvitar', 'beldum', 'dreepy', 'larvesta']) {
      expect(lineIds.has(expectedId), `Linha esperada ausente: ${expectedId}`).toBe(true);
    }

    // 1. Mesmo forçando formas regionais da mesma espécie (ex.: Vulpix + Vulpix-Alola, Growlithe + Growlithe-Hisui),
    // resolveUniqueTeamBuilds/buildRoguelikePartyPokePaste/buildRoguelikePartyPreviews deduplicam por Pokédex
    const dupRegionalParty = [
      { lineId: 'vulpix', stageIndex: 1, setIndex: 0 },
      { lineId: 'vulpix-alola', stageIndex: 1, setIndex: 0 },
      { lineId: 'growlithe', stageIndex: 1, setIndex: 0 },
      { lineId: 'growlithe-hisui', stageIndex: 1, setIndex: 0 },
    ];
    for (const fmt of ['singles', 'doubles']) {
      const previews = buildRoguelikePartyPreviews(dupRegionalParty, fmt);
      const speciesKeys = previews.map((p) => getSpeciesDexKey(p.species));
      expect(new Set(speciesKeys).size).toBe(previews.length);
      expect(previews.length).toBe(2);
    }

    // 2. Equipe com 6 Pokémon cujos itens padrão colidem (ex.: 6 Eviolite / Focus Sash) recebe 6 itens únicos
    // e o preview exibido ao jogador bate 1:1 com o PokéPaste usado na batalha
    const collidingParty = [
      { lineId: 'dratini', stageIndex: 0, setIndex: 0 },
      { lineId: 'gible', stageIndex: 0, setIndex: 0 },
      { lineId: 'larvitar', stageIndex: 0, setIndex: 0 },
      { lineId: 'beldum', stageIndex: 0, setIndex: 0 },
      { lineId: 'mankey', stageIndex: 0, setIndex: 0 },
      { lineId: 'pawniard', stageIndex: 0, setIndex: 0 },
    ];
    for (const fmt of ['singles', 'doubles']) {
      const previews = buildRoguelikePartyPreviews(collidingParty, fmt);
      const paste = buildRoguelikePartyPokePaste(collidingParty, fmt);
      const pasteItems = paste
        .split('\n\n')
        .map((blk) => blk.split('\n')[0].split(' @ ')[1]?.trim());
      const previewItems = previews.map((p) => p.item);

      expect(previews.length).toBe(6);
      expect(pasteItems).toEqual(previewItems);
      expect(new Set(previewItems.map((it) => Dex.toID(it))).size).toBe(6);
      expect(new Set(previews.map((p) => getSpeciesDexKey(p.species))).size).toBe(6);
    }

    // 3. Random Seletivo não oferece forma regional da mesma espécie já presente na equipe
    const offerFromVulpix = rollSelectiveRandomChoices({
      party: [{ lineId: 'vulpix', stageIndex: 0, setIndex: 0 }],
      floorNumber: 3,
      format: 'doubles',
      seedKey: 'regional-species-check',
      count: 60,
    });
    expect(offerFromVulpix.some((c) => c.lineId === 'vulpix-alola')).toBe(false);
    expect(
      new Set(offerFromVulpix.map((c) => getSpeciesDexKey(c.preview.species))).size
    ).toBe(offerFromVulpix.length);

    // 4. Chefes da Torre nos Andares 1..15 (Singles e Doubles, incluindo Augments de Chefe em 5/10/15)
    // nunca têm espécies repetidas (nem regionais) nem itens repetidos em battle ou preview
    for (let floor = 1; floor <= 15; floor++) {
      for (const fmt of ['singles', 'doubles']) {
        const bossAug = [5, 10, 15].includes(floor)
          ? getBossAugmentForFloor({ floorNumber: floor, cycleKey: '2026-12-18' })
          : null;
        const boss = buildRoguelikeBossForFloor({
          floorNumber: floor,
          format: fmt,
          seedKey: 'no-dup-check-2026-12-18',
          transformMembers: bossAug
            ? (members) => applyBossAugmentToMembers({ members, bossAugment: bossAug, format: fmt }).members
            : null,
        });
        const bossSpeciesKeys = boss.preview.map((p) => getSpeciesDexKey(p.species));
        const bossItems = boss.preview.map((p) => Dex.toID(p.item));
        expect(new Set(bossSpeciesKeys).size, `Chefe F${floor} ${fmt} espécie repetida`).toBe(boss.preview.length);
        expect(new Set(bossItems).size, `Chefe F${floor} ${fmt} item repetido`).toBe(boss.preview.length);
        const pasteLines = boss.pokePasteText.split('\n\n').map((b) => b.split('\n')[0]);
        const pasteItems = pasteLines.map((l) => Dex.toID(l.split(' @ ')[1] || ''));
        expect(pasteItems).toEqual(bossItems);
      }
    }

    // 5. Desafio Diário (oponente + 3 rentals) sem espécies nem itens repetidos em Singles e Doubles
    for (const fmt of ['singles', 'doubles']) {
      const daily = generateDailyBalancedMatchup({
        seedKey: 'daily-no-dup-2026-12-18',
        playerSeedKey: 'u-check',
        format: fmt,
      });
      for (const paste of [daily.opponentTeamPaste, ...daily.rentalOptions.map((r) => r.pokePasteText)]) {
        const headers = paste.split('\n\n').map((b) => b.split('\n')[0]);
        const spKeys = headers.map((h) => getSpeciesDexKey(h.split(' @ ')[0]));
        const items = headers.map((h) => Dex.toID(h.split(' @ ')[1] || ''));
        expect(new Set(spKeys).size).toBe(headers.length);
        expect(new Set(items).size).toBe(headers.length);
      }
    }

    // 6. Loja da Torre bloqueia item duplicado também em Singles (não apenas em Doubles)
    const localServer = createShowdownLocalServer({});
    const profiles = new Map();
    const storage = {
      async getPvEProfile(uid) { return profiles.get(uid) || null; },
      async getPvEProfilesForUsers(uids) { return uids.map((u) => profiles.get(u)).filter(Boolean); },
      async savePvEProfile(p) { profiles.set(p.userId, p); },
      async getPvEDailyEntry() { return null; },
      async getPvEDailyEntriesForUsers() { return []; },
      async savePvEDailyEntry() {},
      async getAcceptedFriendsForUser() { return []; },
    };
    const manager = new PvEManager({ showdownLocalServer: localServer, storage, aiDecisionDelayMs: 0 });
    const runStart = await manager.startTowerRun({
      userId: 'u-item-clause',
      format: 'singles',
      towerMode: 'classic',
    });
    // Todos os 6 Pokémon iniciais exibidos no draft têm itens únicos (sem repetição de Eviolite/Focus Sash)
    const starterItems = runStart.towerRun.pendingChoices.map((c) => Dex.toID(c.preview.item));
    expect(starterItems).toHaveLength(6);
    expect(new Set(starterItems).size).toBe(6);

    const starterIds = runStart.towerRun.pendingChoices.slice(0, 4).map((c) => c.choiceId);
    const expectedPickedItems = runStart.towerRun.pendingChoices
      .slice(0, 4)
      .map((c) => c.preview.item);
    const afterStart = await manager.pickTowerChoice({
      userId: 'u-item-clause',
      choiceIds: starterIds,
    });
    expect(afterStart.towerRun.party.map((p) => p.item)).toEqual(expectedPickedItems);

    // Run antiga salva (como no print: Mankey, Deino, Goomy, Cleffa, Scorbunny, Larvesta sem customItem)
    // também exibe 6 itens distintos ao carregar via getOverviewForUser
    await storage.savePvEProfile({
      userId: 'u-legacy-draft',
      towerRun: {
        runId: 'run-legacy-draft',
        dateKey: '2026-12-18',
        format: 'doubles',
        towerMode: 'classic',
        phase: 'drafting_starter',
        currentFloor: 1,
        floorsCleared: 0,
        coins: 0,
        party: [],
        pendingChoices: [
          { choiceId: 'c1', lineId: 'mankey', stageIndex: 0, setIndex: 1 },
          { choiceId: 'c2', lineId: 'deino', stageIndex: 0, setIndex: 1 },
          { choiceId: 'c3', lineId: 'goomy', stageIndex: 0, setIndex: 0 },
          { choiceId: 'c4', lineId: 'cleffa', stageIndex: 0, setIndex: 1 },
          { choiceId: 'c5', lineId: 'scorbunny', stageIndex: 0, setIndex: 1 },
          { choiceId: 'c6', lineId: 'larvesta', stageIndex: 0, setIndex: 1 },
        ],
      },
      towerSaves: [],
    });
    const legacyOverview = await manager.getOverviewForUser('u-legacy-draft', 'LegacyUser');
    const legacyItems = legacyOverview.tower.activeRun.pendingChoices.map((c) => c.preview.item);
    expect(legacyItems).toHaveLength(6);
    expect(new Set(legacyItems.map((it) => Dex.toID(it))).size).toBe(6);

    const prof = await storage.getPvEProfile('u-item-clause');
    prof.towerRun.coins = 999;
    prof.towerRun.phase = 'reward_draft';
    await storage.savePvEProfile(prof);
    const shopOverview = await manager.getOverviewForUser('u-item-clause', 'ItemClauseTester');
    const partyWithItem = shopOverview.tower.activeRun.party;
    expect(new Set(partyWithItem.map((p) => Dex.toID(p.item))).size).toBe(partyWithItem.length);
    await manager.chooseTowerShopDivision({ userId: 'u-item-clause', division: 'items' });
    const targetItem = shopOverview.tower.activeRun.shop.items.find(
      (it) =>
        !it.requiresNotFullyEvolved &&
        it.name !== 'Assault Vest' &&
        partyWithItem[0].item !== it.name
    );
    expect(targetItem).toBeTruthy();
    const holderIdx = partyWithItem.findIndex((p) => p.item === targetItem.name);
    if (holderIdx >= 0) {
      const otherIdx = holderIdx === 0 ? 1 : 0;
      await expect(
        manager.buyTowerShop({
          userId: 'u-item-clause',
          kind: 'item',
          partyIndex: otherIdx,
          itemName: targetItem.name,
        })
      ).rejects.toThrow(/Item Clause/i);
    } else {
      await manager.buyTowerShop({
        userId: 'u-item-clause',
        kind: 'item',
        partyIndex: 0,
        itemName: targetItem.name,
      });
      await expect(
        manager.buyTowerShop({
          userId: 'u-item-clause',
          kind: 'item',
          partyIndex: 1,
          itemName: targetItem.name,
        })
      ).rejects.toThrow(/Item Clause/i);
    }
  });

  it('mapa vertical da Torre, 3 inimigos por andar (Fácil/Normal/Difícil) sem spoiler completo e trava de bifurcação da loja', async () => {
    const localServer = createShowdownLocalServer({});
    const profiles = new Map();
    const storage = {
      async getPvEProfile(uid) { return profiles.get(uid) || null; },
      async getPvEProfilesForUsers(uids) { return uids.map((u) => profiles.get(u)).filter(Boolean); },
      async savePvEProfile(p) { profiles.set(p.userId, p); },
      async getPvEDailyEntry() { return null; },
      async getPvEDailyEntriesForUsers() { return []; },
      async savePvEDailyEntry() {},
      async getAcceptedFriendsForUser() { return []; },
    };
    const manager = new PvEManager({ showdownLocalServer: localServer, storage, aiDecisionDelayMs: 0 });

    const started = await manager.startTowerRun({
      userId: 'u-map',
      format: 'singles',
      towerMode: 'classic',
    });
    const starterIds = started.towerRun.pendingChoices.slice(0, 4).map((c) => c.choiceId);
    const readyRun = await manager.pickTowerChoice({ userId: 'u-map', choiceIds: starterIds });
    expect(readyRun.towerRun.phase).toBe('ready');
    expect(readyRun.towerRun.mapNodes).toHaveLength(15);
    expect(readyRun.towerRun.mapNodes[0].state).toBe('current');
    expect(readyRun.towerRun.mapNodes[1].state).toBe('upcoming');

    // Andar 1 regular: 3 opções (easy, normal, hard), sem spoiler completo em currentBoss
    expect(readyRun.towerRun.currentBoss).toBeNull();
    expect(readyRun.towerRun.enemyOptions.map((o) => o.tier)).toEqual(['easy', 'normal', 'hard']);
    const [easyOpt, normalOpt, hardOpt] = readyRun.towerRun.enemyOptions;
    expect(easyOpt.estimatedCoins).toBeLessThan(normalOpt.estimatedCoins);
    expect(hardOpt.estimatedCoins).toBeGreaterThan(normalOpt.estimatedCoins);
    for (const opt of readyRun.towerRun.enemyOptions) {
      expect(opt.trainerName).toBeTruthy();
      expect(opt.specialty).toBeTruthy();
      expect(opt.dominantTypeLabel).toBeTruthy();
      expect(opt.keySprites.length).toBeGreaterThanOrEqual(2);
      expect(opt.keySprites.length).toBeLessThanOrEqual(3);
      expect(opt.preview).toBeUndefined();
    }

    // Seleciona faixa Difícil e valida persistência
    const selectedHard = await manager.selectTowerEnemy({ userId: 'u-map', tier: 'hard' });
    expect(selectedHard.towerRun.selectedEnemyTier).toBe('hard');

    // Todos os andares regulares têm 3 opções; marcos (5, 10, 15) convergem em 1; Andar 7+ 100% evoluídos em todas as faixas
    for (let floor = 1; floor <= 15; floor++) {
      const isMilestone = floor === 5 || floor === 10 || floor === 15;
      const prof = await storage.getPvEProfile('u-map');
      prof.towerRun.phase = 'ready';
      prof.towerRun.currentFloor = floor;
      prof.towerRun.floorsCleared = floor - 1;
      await storage.savePvEProfile(prof);
      const ov = await manager.getOverviewForUser('u-map', 'MapPlayer');
      if (isMilestone) {
        expect(ov.tower.activeRun.enemyOptions).toHaveLength(1);
        expect(ov.tower.activeRun.enemyOptions[0].tier).toBe('milestone');
        expect(ov.tower.activeRun.currentBoss?.preview || []).toHaveLength(0);
      } else {
        expect(ov.tower.activeRun.enemyOptions.map((o) => o.tier)).toEqual(['easy', 'normal', 'hard']);
        if (floor >= 7) {
          for (const tier of ['easy', 'normal', 'hard']) {
            const generated = buildRoguelikeBossForFloor({
              floorNumber: floor,
              format: 'singles',
              seedKey: `daily-tower-${ov.tower.activeRun.dateKey}`,
              tier,
            });
            for (const m of generated.preview) {
              expect(Dex.species.get(m.species).evos?.length || 0).toBe(0);
            }
          }
        }
      }
    }

    // Bifurcação da loja: não permite comprar antes de escolher, e trava as outras 2 após escolher
    const profReward = await storage.getPvEProfile('u-map');
    profReward.towerRun.phase = 'reward_draft';
    profReward.towerRun.currentFloor = 2;
    profReward.towerRun.floorsCleared = 1;
    profReward.towerRun.coins = 300;
    profReward.towerRun.chosenShopDivision = null;
    profReward.towerRun.routeHistory = [
      { floor: 1, tier: 'hard', bossName: hardOpt.trainerName, dominantType: hardOpt.dominantType, coinsEarned: 122, shopDivision: null },
    ];
    await storage.savePvEProfile(profReward);

    await expect(
      manager.buyTowerShop({ userId: 'u-map', kind: 'item', partyIndex: 0, itemName: 'Leftovers' })
    ).rejects.toThrow(/Escolha primeiro/i);

    const pickedDiv = await manager.chooseTowerShopDivision({ userId: 'u-map', division: 'moves' });
    expect(pickedDiv.towerRun.chosenShopDivision).toBe('moves');
    expect(pickedDiv.towerRun.routeHistory[0].shopDivision).toBe('moves');

    await expect(
      manager.chooseTowerShopDivision({ userId: 'u-map', division: 'abilities' })
    ).rejects.toThrow(/já escolheu/i);
    await expect(
      manager.buyTowerShop({ userId: 'u-map', kind: 'item', partyIndex: 0, itemName: 'Leftovers' })
    ).rejects.toThrow(/trancada/i);
  });
});
