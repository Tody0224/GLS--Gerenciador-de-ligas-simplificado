import { describe, expect, it } from 'vitest';
import {
  CompetitiveBattleAI,
  estimateExpectedDamageFrac,
  getTypeEffectiveness,
  PvEBattleStateTracker,
} from './battleAiEngine.js';
import {
  computeNextStreak,
  getDailyChallengeForDate,
  getTowerFloorMeta,
  getWeeklyTowerSummary,
  ROGUELIKE_DOUBLES_FORMAT,
  ROGUELIKE_SINGLES_FORMAT,
} from './pveCatalog.js';
import { PvEManager } from './pveManager.js';
import {
  createShowdownLocalServer,
  validateTeamAgainstFormat,
} from '../showdownLocalServer.js';
import {
  BALANCED_POKEMON_POOL,
  formatEntryToPokePasteBlock,
  generateDailyBalancedMatchup,
} from './balancedRandomTeamBuilder.js';
import {
  advancePartyEvolutions,
  buildRoguelikeBossForFloor,
  buildRoguelikePartyPokePaste,
  ROGUELIKE_EVOLUTION_LINES,
  rollSelectiveRandomChoices,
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

        const doublesPaste = buildRoguelikePartyPokePaste(
          [
            { lineId: line.lineId, stageIndex: stageIdx, battlesWon: 0 },
            {
              lineId: line.lineId === 'shroomish' ? 'shellos' : 'shroomish',
              stageIndex: 0,
              battlesWon: 0,
            },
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

  it('Torre Roguelike rotaciona tema, chefes e escalações toda semana', () => {
    const weekA = getWeeklyTowerSummary('2026-W51');
    const weekB = getWeeklyTowerSummary('2026-W52');
    expect(weekA.weekKey).toBe('2026-W51');
    expect(weekB.weekKey).toBe('2026-W52');
    expect(weekA.themeName).not.toBe(weekB.themeName);
    expect(weekA.dateRangeLabel).not.toBe(weekB.dateRangeLabel);

    const metaA = getTowerFloorMeta(1, '2026-W51');
    const metaB = getTowerFloorMeta(1, '2026-W52');
    expect(metaA.bossName).not.toBe(metaB.bossName);

    const bossA = buildRoguelikeBossForFloor({
      floorNumber: 1,
      format: 'doubles',
      seedKey: 'weekly-tower-2026-W51',
    });
    const bossASingles = buildRoguelikeBossForFloor({
      floorNumber: 1,
      format: 'singles',
      seedKey: 'weekly-tower-2026-W51',
    });
    const bossB = buildRoguelikeBossForFloor({
      floorNumber: 1,
      format: 'doubles',
      seedKey: 'weekly-tower-2026-W52',
    });
    // Mesmo elenco global da IA na mesma semana (inclusive entre Singles e Doubles)
    expect(bossA.preview.map((p) => p.species)).toEqual(
      bossASingles.preview.map((p) => p.species)
    );
    // Troca o elenco global na semana seguinte
    expect(bossA.pokePasteText).not.toBe(bossB.pokePasteText);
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
    party = step.nextParty;

    step = advancePartyEvolutions({ party, clearedFloor: 2 });
    expect(step.evolutions).toEqual([
      { lineId: 'trapinch', fromSpecies: 'Trapinch', toSpecies: 'Vibrava' },
    ]);
    party = step.nextParty;

    step = advancePartyEvolutions({ party, clearedFloor: 3 });
    expect(step.evolutions).toEqual([
      { lineId: 'shellos', fromSpecies: 'Shellos', toSpecies: 'Gastrodon' },
    ]);
    party = step.nextParty;

    step = advancePartyEvolutions({ party, clearedFloor: 4 });
    expect(step.evolutions).toEqual([
      { lineId: 'trapinch', fromSpecies: 'Vibrava', toSpecies: 'Flygon' },
    ]);
    party = step.nextParty;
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
    expect(picked.towerRun.currentBoss.teamSize).toBe(4);

    // Os Pokémon usados pela IA da Torre são globais entre todos os usuários na semana
    expect(picked.towerRun.currentBoss.bossName).toBe(pickedU2.towerRun.currentBoss.bossName);
    expect(picked.towerRun.currentBoss.preview.map((p) => p.species)).toEqual(
      pickedU2.towerRun.currentBoss.preview.map((p) => p.species)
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

    // Verifica que overview traz weekly da Torre e placar entre amigos ordena por Streak
    const overview = await manager.getOverviewForUser('u1', 'TreinadorTeste');
    expect(overview.tower.weekly).toBeTruthy();
    expect(overview.tower.weekly.weekKey).toMatch(/^\d{4}-W\d{2}$/);
    expect(overview.friendsLeaderboard[0].userId).toBe('u-friend');
    expect(overview.friendsLeaderboard[0].currentStreak).toBe(5);
    expect(overview.friendsLeaderboard.map((r) => r.userId)).not.toContain('u-stranger');
  }, 25000);
});
