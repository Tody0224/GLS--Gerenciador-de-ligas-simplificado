import { describe, expect, it } from 'vitest';
import { DEFAULT_DOUBLES_CUSTOM_RULES_LIST, ShowdownBridge } from './showdownBridge.js';

function makeValidDoublesTeam(membersOverride = null) {
  const base = membersOverride || [
    { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
    { pokemonId: 6, speciesName: 'charizard', heldItem: 'charcoal' },
    { pokemonId: 130, speciesName: 'gyarados', heldItem: 'sitrus-berry' },
    { pokemonId: 445, speciesName: 'garchomp', heldItem: 'focus-sash' },
  ];
  return {
    id: 't-1',
    name: 'Equipe Teste',
    members: base.map((m, idx) => ({
      slot: idx + 1,
      pokemonId: m.pokemonId,
      speciesName: m.speciesName,
      heldItem: m.heldItem,
      ability: null,
      nature: 'adamant',
      level: 50,
      moves: ['protect', 'tackle'],
      ivs: { hp: 31, attack: 31, defense: 31, specialAttack: 31, specialDefense: 31, speed: 31 },
      evs: { hp: 4, attack: 252, defense: 0, specialAttack: 0, specialDefense: 0, speed: 252 },
    })),
  };
}

describe('ShowdownBridge friendly battle rules and regulations', () => {
  it('defaults to Doubles with existing default custom rules', () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });

    const session = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      teamSnapshot: makeValidDoublesTeam(),
    });

    expect(session.battleFormat).toBe('doubles');
    expect(session.customRules).toEqual(DEFAULT_DOUBLES_CUSTOM_RULES_LIST);
    expect(session.format).toMatch(/^gen9doublescustomgame@@@/);
    expect(session.regulationName).toBeNull();
  });

  it('enforces regulation bans on both challenger and accepter and validates custom rules', () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });

    const regulationSnapshot = {
      id: 'reg-no-mewtwo',
      name: 'Sem Mewtwo',
      generation: 9,
      versionGroup: 'scarlet-violet',
      battleFormat: 'doubles',
      ruleType: 'allow_all_except_banned',
      allowedPokemonIds: [],
      bannedPokemonIds: [150],
    };

    expect(() =>
      bridge.createFriendlyBattle({
        challenger: { id: 'u1', username: 'Ash' },
        target: { id: 'u2', username: 'Gary' },
        battleFormat: 'doubles',
        customRules: ['Species Clause', 'Invalid Showdown Rule XYZ'],
        teamSnapshot: makeValidDoublesTeam(),
      })
    ).toThrow(/Regra customizada inválida/i);

    expect(() =>
      bridge.createFriendlyBattle({
        challenger: { id: 'u1', username: 'Ash' },
        target: { id: 'u2', username: 'Gary' },
        battleFormat: 'doubles',
        regulationSnapshot,
        teamSnapshot: makeValidDoublesTeam([
          { pokemonId: 150, speciesName: 'mewtwo', heldItem: 'life-orb' },
          { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
          { pokemonId: 6, speciesName: 'charizard', heldItem: 'charcoal' },
          { pokemonId: 130, speciesName: 'gyarados', heldItem: 'sitrus-berry' },
        ]),
      })
    ).toThrow(/mewtwo/i);

    const invite = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      battleFormat: 'doubles',
      customRules: ['Species Clause', 'Item Clause = 1', 'Sleep Clause Mod', 'Picked Team Size = 4'],
      regulationSnapshot,
      teamSnapshot: makeValidDoublesTeam(),
    });

    expect(invite.regulationName).toBe('Sem Mewtwo');
    expect(invite.customRules).toContain('Sleep Clause Mod');

    expect(() =>
      bridge.acceptFriendlyBattle({
        inviteId: invite.id,
        userId: 'u2',
        teamSnapshot: makeValidDoublesTeam([
          { pokemonId: 150, speciesName: 'mewtwo', heldItem: 'life-orb' },
          { pokemonId: 25, speciesName: 'pikachu', heldItem: 'light-ball' },
          { pokemonId: 6, speciesName: 'charizard', heldItem: 'charcoal' },
          { pokemonId: 130, speciesName: 'gyarados', heldItem: 'sitrus-berry' },
        ]),
      })
    ).toThrow(/mewtwo/i);

    const accepted = bridge.acceptFriendlyBattle({
      inviteId: invite.id,
      userId: 'u2',
      teamSnapshot: makeValidDoublesTeam(),
    });
    expect(accepted.status).toBe('ready');
  });

  it('lists spectatable friendly battles only for accepted friends and allows friend spectator sessions', () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });

    const invite = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      teamSnapshot: makeValidDoublesTeam(),
    });
    bridge.acceptFriendlyBattle({
      inviteId: invite.id,
      userId: 'u2',
      teamSnapshot: makeValidDoublesTeam(),
    });
    bridge.registerFriendlyBattleRoom(invite.id, 'battle-gen9doublescustomgame-1');

    // Amigo de u1 vê a batalha ao vivo
    const forFriend = bridge.listSpectatableFriendlyBattles('u3', new Set(['u1']));
    expect(forFriend).toHaveLength(1);
    expect(forFriend[0].id).toBe(invite.id);

    // Participante não vê em spectatableBattles (ele vê em invites)
    expect(bridge.listSpectatableFriendlyBattles('u1', new Set(['u2']))).toHaveLength(0);

    // Desconhecido sem amizade não vê e não pode gerar sessão de espectador
    expect(bridge.listSpectatableFriendlyBattles('u4', new Set(['u99']))).toHaveLength(0);
    expect(() =>
      bridge.prepareFriendlySpectatorSession({
        inviteId: invite.id,
        userId: 'u4',
        friendUserIds: new Set(['u99']),
      })
    ).toThrow(/amigos/i);

    const specSession = bridge.prepareFriendlySpectatorSession({
      inviteId: invite.id,
      userId: 'u3',
      friendUserIds: new Set(['u1']),
    });
    expect(specSession.role).toBe('spectator');
    expect(specSession.battleRoomId).toBe('battle-gen9doublescustomgame-1');

    expect(
      bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u4' })
    ).toBeNull();
    expect(
      bridge.getFriendlyBattleStatus({
        inviteId: invite.id,
        userId: 'u3',
        friendUserIds: new Set(['u1']),
      })?.battleRoomId
    ).toBe('battle-gen9doublescustomgame-1');
  });

  it('supports friendly battle rematches and accumulates score across rooms', async () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });
    const { createShowdownLocalServer } = await import('./showdownLocalServer.js');
    const server = createShowdownLocalServer({
      getFallbackTeamForNick: (nick) => bridge.getFallbackTeamForNick(nick),
      onBattleCreated: (evt) => bridge.handleLocalBattleCreated(evt),
      onBattleWin: (evt) => bridge.handleLocalBattleWin(evt),
    });

    const invite = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      teamSnapshot: makeValidDoublesTeam(),
    });
    const p1Session = bridge.buildFriendlyBattleSession(
      bridge.friendlyBattles.get(invite.id),
      'u1'
    );
    const p2Session = bridge.acceptFriendlyBattle({
      inviteId: invite.id,
      userId: 'u2',
      teamSnapshot: makeValidDoublesTeam(),
    });

    const fb = bridge.friendlyBattles.get(invite.id);
    const nickA = fb.playerA.nick;
    const nickB = fb.playerB.nick;

    // Simula Game 1 finalizado
    bridge.registerFriendlyBattleRoom(invite.id, 'battle-gen9doublescustomgame-10');
    await bridge.handleLocalBattleWin({
      roomId: 'battle-gen9doublescustomgame-10',
      winnerName: nickA,
      p1Id: nickA.toLowerCase(),
      p2Id: nickB.toLowerCase(),
      logs: [],
    });

    let summary = bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u1' });
    expect(summary.status).toBe('completed');
    expect(summary.scoreA).toBe(1);
    expect(summary.scoreB).toBe(0);

    // Simula Revanche (Game 2)
    const sentMessagesA = [];
    const sentMessagesB = [];
    const mockWsA = { readyState: 1, OPEN: 1, send: (m) => sentMessagesA.push(m) };
    const mockWsB = { readyState: 1, OPEN: 1, send: (m) => sentMessagesB.push(m) };
    const clientA = {
      ws: mockWsA,
      isSockJs: false,
      nick: nickA,
      userid: nickA.toLowerCase(),
      named: true,
      packedTeam: fb.playerA.packedTeam,
      rooms: new Set(['battle-gen9doublescustomgame-10']),
    };
    const clientB = {
      ws: mockWsB,
      isSockJs: false,
      nick: nickB,
      userid: nickB.toLowerCase(),
      named: true,
      packedTeam: fb.playerB.packedTeam,
      rooms: new Set(['battle-gen9doublescustomgame-10']),
    };
    server.clients.add(clientA);
    server.clients.add(clientB);
    server.addClientUserIndex(clientA);
    server.addClientUserIndex(clientB);
    server.rooms.set('battle-gen9doublescustomgame-10', {
      roomId: 'battle-gen9doublescustomgame-10',
      formatId: invite.format,
      p1Id: clientA.userid,
      p2Id: clientB.userid,
      p1Name: nickA,
      p2Name: nickB,
      clients: new Set([clientA, clientB]),
      rawUpdateChunks: [],
      publicLogs: [],
      lastRequest: { p1: null, p2: null },
      rqid: { p1: 0, p2: 0 },
      rematchRequestedBy: new Set(),
      ended: true,
      winner: nickA,
      createdAt: Date.now(),
      endedAt: Date.now(),
    });

    // Testar /cmd fullformat usado pelo cliente clássico
    server.handleGlobalCommand(clientA, '/cmd fullformat battle-gen9doublescustomgame-10');
    expect(sentMessagesA.some((m) => m.includes('|queryresponse|fullformat|'))).toBe(true);

    // Ambos clicam em Rematch -> envia /rematch para a sala encerrada
    server.handleRoomCommand(clientA, 'battle-gen9doublescustomgame-10', '/rematch');
    expect(sentMessagesB.some((m) => m.includes('pediu revanche'))).toBe(true);

    server.handleRoomCommand(clientB, 'battle-gen9doublescustomgame-10', '/rematch');
    // Aguarda startBattle async registrar nova sala
    await new Promise((r) => setTimeout(r, 50));

    summary = bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u1' });
    expect(summary.status).toBe('active');
    expect(summary.gameNumber).toBe(2);
    expect(summary.battleRoomId).toMatch(/^battle-gen9doublescustomgame-/);
    expect(summary.battleRoomId).not.toBe('battle-gen9doublescustomgame-10');

    // Finaliza o Game 2 com vitória do B
    await bridge.handleLocalBattleWin({
      roomId: summary.battleRoomId,
      winnerName: nickB,
      p1Id: clientA.userid,
      p2Id: clientB.userid,
      logs: [],
    });

    summary = bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u1' });
    expect(summary.scoreA).toBe(1);
    expect(summary.scoreB).toBe(1);
    expect(p1Session.challengerId).toBe('u1');
    expect(p2Session.targetId).toBe('u2');
  });

  it('forfeitFriendlyBattle encerra a partida corretamente, atribui vitória ao adversário sem duplicar placar, e Minimizar não desiste', async () => {
    const bridge = new ShowdownBridge({
      updateTournamentAtomically: async () => ({ ok: true }),
    });
    const { createShowdownLocalServer } = await import('./showdownLocalServer.js');
    const server = createShowdownLocalServer({
      getFallbackTeamForNick: (nick) => bridge.getFallbackTeamForNick(nick),
      onBattleCreated: (evt) => bridge.handleLocalBattleCreated(evt),
      onBattleWin: (evt) => bridge.handleLocalBattleWin(evt),
    });
    bridge.showdownLocalServer = server;

    const invite = bridge.createFriendlyBattle({
      challenger: { id: 'u1', username: 'Ash' },
      target: { id: 'u2', username: 'Gary' },
      teamSnapshot: makeValidDoublesTeam(),
    });
    bridge.acceptFriendlyBattle({
      inviteId: invite.id,
      userId: 'u2',
      teamSnapshot: makeValidDoublesTeam(),
    });

    const fb = bridge.friendlyBattles.get(invite.id);
    const sentA = [];
    const sentB = [];
    const clientA = {
      ws: { readyState: 1, OPEN: 1, send: (m) => sentA.push(m) },
      isSockJs: false,
      nick: fb.playerA.nick,
      userid: fb.playerA.nick.toLowerCase(),
      named: true,
      packedTeam: fb.playerA.packedTeam,
      rooms: new Set(),
    };
    const clientB = {
      ws: { readyState: 1, OPEN: 1, send: (m) => sentB.push(m) },
      isSockJs: false,
      nick: fb.playerB.nick,
      userid: fb.playerB.nick.toLowerCase(),
      named: true,
      packedTeam: fb.playerB.packedTeam,
      rooms: new Set(),
    };
    server.clients.add(clientA);
    server.clients.add(clientB);
    server.addClientUserIndex(clientA);
    server.addClientUserIndex(clientB);

    await server.startBattle({
      p1Client: clientA,
      p2Client: clientB,
      format: invite.format,
    });
    await new Promise((r) => setTimeout(r, 40));
    const roomId1 = bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u1' }).battleRoomId;
    const room = server.rooms.get(roomId1);
    expect(room).toBeTruthy();

    // Minimizar (forfeit: false) NÃO pode encerrar nem dar vitória
    const minimized = bridge.leaveFriendlyBattle({
      inviteId: invite.id,
      userId: 'u1',
      forfeit: false,
    });
    expect(minimized.status).toBe('active');
    expect(room.ended).toBe(false);

    // Desistir pelo botão (forfeitFriendlyBattle) encerra a sala e dá +1 exato para o adversário
    const afterForfeit = bridge.forfeitFriendlyBattle({
      inviteId: invite.id,
      userId: 'u1',
    });
    await new Promise((r) => setTimeout(r, 60));

    expect(afterForfeit.status).toBe('completed');
    expect(afterForfeit.winnerId).toBe('u2');
    expect(afterForfeit.scoreA).toBe(0);
    expect(afterForfeit.scoreB).toBe(1);
    expect(room.ended).toBe(true);
    expect(room.winner).toBe(fb.playerB.nick);

    // Chamar novamente é idempotente e nunca soma placar duplicado
    const repeat = bridge.forfeitFriendlyBattle({
      inviteId: invite.id,
      userId: 'u1',
    });
    expect(repeat.scoreB).toBe(1);

    // Agora testa /forfeit direto na sala em um Game 2 via comando Showdown
    await server.startBattle({
      p1Client: clientA,
      p2Client: clientB,
      format: invite.format,
    });
    await new Promise((r) => setTimeout(r, 40));
    const roomId2 = bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u1' }).battleRoomId;
    const room2 = server.rooms.get(roomId2);
    expect(room2).toBeTruthy();
    expect(room2.roomId).not.toBe(room.roomId);

    server.handleRoomCommand(clientB, room2.roomId, '/forfeit');
    await new Promise((r) => setTimeout(r, 80));

    const summary2 = bridge.getFriendlyBattleStatus({ inviteId: invite.id, userId: 'u1' });
    expect(room2.ended).toBe(true);
    expect(summary2.status).toBe('completed');
    expect(summary2.winnerId).toBe('u1');
    expect(summary2.scoreA).toBe(1);
    expect(summary2.scoreB).toBe(1);
  });
});
