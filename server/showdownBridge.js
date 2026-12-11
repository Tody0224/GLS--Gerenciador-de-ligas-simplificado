import WebSocket from 'ws';
import crypto from 'node:crypto';

const SHOWDOWN_WS_URL =
  process.env.SHOWDOWN_WS_URL || 'wss://sim3.psim.us/showdown/websocket';
const BRIDGE_SECRET =
  process.env.SHOWDOWN_BRIDGE_SECRET || 'gls-showdown-bridge-secret-change-me';

const READY_HEARTBEAT_TTL_MS = 25000;

const STAT_KEY_TO_SHOWDOWN = {
  hp: 'HP',
  attack: 'Atk',
  defense: 'Def',
  specialAttack: 'SpA',
  specialDefense: 'SpD',
  speed: 'Spe',
};

const ORDERED_STAT_KEYS = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
];

const POKEAPI_TO_SHOWDOWN_SPECIES = {
  'ogerpon-wellspring-mask': 'Ogerpon-Wellspring',
  'ogerpon-hearthflame-mask': 'Ogerpon-Hearthflame',
  'ogerpon-cornerstone-mask': 'Ogerpon-Cornerstone',
  'indeedee-female': 'Indeedee-F',
  'indeedee-male': 'Indeedee',
  'basculegion-female': 'Basculegion-F',
  'basculegion-male': 'Basculegion',
  'meowstic-female': 'Meowstic-F',
  'meowstic-male': 'Meowstic',
  'oinkologne-female': 'Oinkologne-F',
  'oinkologne-male': 'Oinkologne',
  'landorus-incarnate': 'Landorus',
  'thundurus-incarnate': 'Thundurus',
  'tornadus-incarnate': 'Tornadus',
  'enamorus-incarnate': 'Enamorus',
  'giratina-altered': 'Giratina',
  'shaymin-land': 'Shaymin',
  'keldeo-ordinary': 'Keldeo',
  'meloetta-aria': 'Meloetta',
  'aegislash-shield': 'Aegislash',
  'mimikyu-disguised': 'Mimikyu',
  'toxtricity-amped': 'Toxtricity',
  'palafin-zero': 'Palafin',
  'dudunsparce-two-segment': 'Dudunsparce',
  'maushold-family-of-four': 'Maushold-Four',
  'tatsugiri-curly': 'Tatsugiri',
  'lycanroc-midday': 'Lycanroc',
  'wishiwashi-solo': 'Wishiwashi',
  'eiscue-ice': 'Eiscue',
  'morpeko-full-belly': 'Morpeko',
  'zygarde-50': 'Zygarde',
  'oricorio-baile': 'Oricorio',
  'deoxys-normal': 'Deoxys',
  'wormadam-plant': 'Wormadam',
  'basculin-red-striped': 'Basculin',
  'darmanitan-standard': 'Darmanitan',
  'darmanitan-galar-standard': 'Darmanitan-Galar',
  'necrozma-dusk': 'Necrozma-Dusk-Mane',
  'necrozma-dawn': 'Necrozma-Dawn-Wings',
  'tauros-paldea-combat-breed': 'Tauros-Paldea-Combat',
  'tauros-paldea-blaze-breed': 'Tauros-Paldea-Blaze',
  'tauros-paldea-aqua-breed': 'Tauros-Paldea-Aqua',
  'chi-yu': 'Chi-Yu',
  'chien-pao': 'Chien-Pao',
  'ting-lu': 'Ting-Lu',
  'wo-chien': 'Wo-Chien',
  'ho-oh': 'Ho-Oh',
  'porygon-z': 'Porygon-Z',
  'jangmo-o': 'Jangmo-o',
  'hakamo-o': 'Hakamo-o',
  'kommo-o': 'Kommo-o',
  'type-null': 'Type: Null',
  'mr-mime': 'Mr. Mime',
  'mr-rime': 'Mr. Rime',
  'mime-jr': 'Mime Jr.',
  'urshifu-single-strike': 'Urshifu',
  'urshifu-rapid-strike': 'Urshifu-Rapid-Strike',
};

function slugToShowdownName(slug) {
  const normalized = String(slug || '').trim().toLowerCase();
  if (!normalized) return '';
  if (POKEAPI_TO_SHOWDOWN_SPECIES[normalized]) {
    return POKEAPI_TO_SHOWDOWN_SPECIES[normalized];
  }
  return normalized
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function serializeTeamSnapshotToPokePaste(teamSnapshot) {
  if (!teamSnapshot || !Array.isArray(teamSnapshot.members)) return '';
  const blocks = [];

  for (const member of teamSnapshot.members) {
    if (!member) continue;
    const lines = [];
    const displaySpecies = slugToShowdownName(member.speciesName);
    const displayItem = member.heldItem ? slugToShowdownName(member.heldItem) : null;
    const trimmedNick = (member.nickname || '').trim();
    const hasNick =
      trimmedNick.length > 0 &&
      trimmedNick.toLowerCase() !== displaySpecies.toLowerCase();

    let header = hasNick ? `${trimmedNick} (${displaySpecies})` : displaySpecies;
    if (member.gender === 'M' || member.gender === 'F') {
      header = `${header} (${member.gender})`;
    }
    lines.push(displayItem ? `${header} @ ${displayItem}` : header);

    if (member.ability) {
      lines.push(`Ability: ${slugToShowdownName(member.ability)}`);
    }
    if (member.level && member.level !== 100) {
      lines.push(`Level: ${member.level}`);
    }
    if (member.shiny) {
      lines.push('Shiny: Yes');
    }

    if (member.evs) {
      const evParts = ORDERED_STAT_KEYS.filter(
        (key) => Number(member.evs[key] ?? 0) > 0
      ).map((key) => `${member.evs[key]} ${STAT_KEY_TO_SHOWDOWN[key]}`);
      if (evParts.length > 0) {
        lines.push(`EVs: ${evParts.join(' / ')}`);
      }
    }

    if (member.nature) {
      const formattedNature =
        member.nature.charAt(0).toUpperCase() + member.nature.slice(1).toLowerCase();
      lines.push(`${formattedNature} Nature`);
    }

    if (member.ivs) {
      const ivParts = ORDERED_STAT_KEYS.filter(
        (key) => Number(member.ivs[key] ?? 31) !== 31
      ).map((key) => `${member.ivs[key]} ${STAT_KEY_TO_SHOWDOWN[key]}`);
      if (ivParts.length > 0) {
        lines.push(`IVs: ${ivParts.join(' / ')}`);
      }
    }

    if (Array.isArray(member.moves)) {
      for (const move of member.moves) {
        if (move && String(move).trim()) {
          lines.push(`- ${slugToShowdownName(move)}`);
        }
      }
    }

    blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n');
}

function propagateTopCutBracket(allMatches, matchId, scoreA, scoreB, winnerId) {
  const nextMatches = allMatches.map((m) => ({ ...m }));
  const target = nextMatches.find((m) => m.id === matchId);
  if (!target) {
    return { updatedMatches: allMatches, championUserId: null };
  }

  target.scoreA = scoreA;
  target.scoreB = scoreB;
  target.winnerId = winnerId;
  target.isCompleted = true;

  let cursor = target;
  let isFirstStep = true;

  while (cursor.nextMatchId && cursor.nextMatchSlot) {
    const nextMatch = nextMatches.find((m) => m.id === cursor.nextMatchId);
    if (!nextMatch) break;

    if (isFirstStep) {
      if (cursor.nextMatchSlot === 'A') {
        nextMatch.playerAId = winnerId;
      } else {
        nextMatch.playerBId = winnerId;
      }
      isFirstStep = false;
    } else if (cursor.nextMatchSlot === 'A') {
      nextMatch.playerAId = null;
    } else {
      nextMatch.playerBId = null;
    }

    if (nextMatch.isCompleted) {
      nextMatch.isCompleted = false;
      nextMatch.winnerId = null;
      nextMatch.scoreA = 0;
      nextMatch.scoreB = 0;
    }

    cursor = nextMatch;
  }

  return {
    updatedMatches: nextMatches,
    championUserId: target.nextMatchId ? null : winnerId,
  };
}

export class ShowdownBridge {
  constructor({ updateTournamentAtomically, getTournamentById }) {
    this.updateTournamentAtomically = updateTournamentAtomically;
    this.getTournamentById = getTournamentById;
    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.hasLoggedOfflineWarning = false;
    this.arbiterNick = `glsRef${crypto.randomBytes(4).toString('hex')}`;
    this.activeMatches = new Map();
    this.pendingRooms = new Map();
    this.matchChats = new Map();
  }

  connect() {
    if (this.connecting) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.connecting = true;
    try {
      this.ws = new WebSocket(SHOWDOWN_WS_URL, {
        headers: {
          Origin: 'https://play.pokemonshowdown.com',
          'User-Agent': 'GLS-Tournament-Bridge/1.0',
        },
      });
    } catch (err) {
      this.connecting = false;
      console.error('[ShowdownBridge] Erro ao iniciar WebSocket:', err.message);
      setTimeout(() => this.connect(), 5000);
      return;
    }

    this.ws.on('open', () => {
      this.connecting = false;
      this.connected = true;
      this.hasLoggedOfflineWarning = false;
      this.arbiterAuthAttempts = 0;
      console.log(`[ShowdownBridge] Conectado ao servidor oficial Showdown em ${SHOWDOWN_WS_URL}`);
    });

    this.ws.on('message', (raw) => {
      this.handleProtocolMessage(raw.toString());
    });

    this.ws.on('error', (err) => {
      this.connecting = false;
      if (this.connected) {
        console.warn('[ShowdownBridge] Erro no WebSocket Showdown:', err.message);
      } else if (!this.hasLoggedOfflineWarning) {
        this.hasLoggedOfflineWarning = true;
        console.warn(
          `[ShowdownBridge] Não foi possível conectar ao Showdown em ${SHOWDOWN_WS_URL}: ${err.message}`
        );
      }
    });

    this.ws.on('close', () => {
      this.connecting = false;
      this.connected = false;
      setTimeout(() => this.connect(), 4000);
    });
  }

  async authenticateArbiter(challstr) {
    if (!challstr) return;
    this.arbiterAuthAttempts = (this.arbiterAuthAttempts || 0) + 1;
    const userid = this.arbiterNick.toLowerCase().replace(/[^a-z0-9]/g, '');
    try {
      const url =
        `https://play.pokemonshowdown.com/api/getassertion?userid=${encodeURIComponent(userid)}` +
        `&challstr=${encodeURIComponent(challstr)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'GLS-Tournament-Bridge/1.0' },
      });
      const assertion = res.ok ? (await res.text()).trim() : '';
      if (assertion && !assertion.startsWith(';')) {
        this.send(`|/trn ${this.arbiterNick},0,${assertion}`);
      } else {
        console.warn('[ShowdownBridge] Loginserver recusou assertion para árbitro:', assertion);
      }
    } catch (err) {
      console.warn('[ShowdownBridge] Erro ao autenticar árbitro no Showdown:', err.message);
    }
  }

  send(command) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(command);
    }
  }

  sanitizeNick(name) {
    const cleaned = String(name || 'Treinador')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 18);
    return cleaned || 'Treinador';
  }

  buildMatchBattleNick(matchId, side) {
    const hash = crypto
      .createHash('sha1')
      .update(`${matchId}:${side}`)
      .digest('hex')
      .slice(0, 12);
    return `gls${side}${hash}`;
  }

  signTokenPayload(payload) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', BRIDGE_SECRET).update(encoded).digest('hex');
    return `${encoded}.${sig}`;
  }

  isPlayerCurrentlyReady(playerSlot) {
    if (!playerSlot || !playerSlot.ready) return false;
    return Date.now() - (playerSlot.lastSeenAt || 0) <= READY_HEARTBEAT_TTL_MS;
  }

  getOrCreatePendingState(tournament, match, gameNumber) {
    const key = `${tournament.id}:${match.id}:g${gameNumber}`;
    let state = this.pendingRooms.get(key);

    if (!state) {
      const participantA = tournament.participants.find((p) => p.userId === match.playerAId);
      const participantB = tournament.participants.find((p) => p.userId === match.playerBId);

      state = {
        tournamentId: tournament.id,
        matchId: match.id,
        gameNumber,
        format: this.buildFormatString(tournament),
        playerA: {
          userId: participantA?.userId || match.playerAId || '',
          displayName: participantA?.username || 'JogadorA',
          nick: this.buildMatchBattleNick(match.id, 'A'),
          ready: false,
          lastSeenAt: 0,
        },
        playerB: {
          userId: participantB?.userId || match.playerBId || '',
          displayName: participantB?.username || 'JogadorB',
          nick: this.buildMatchBattleNick(match.id, 'B'),
          ready: false,
          lastSeenAt: 0,
        },
        battleRoomId: match.showdownBattleRoomId || null,
        status: match.showdownBattleRoomId ? 'active' : 'waiting',
      };
      this.pendingRooms.set(key, state);
    }

    return { key, state };
  }

  buildFormatString(tournament) {
    if (tournament.showdownFormat && String(tournament.showdownFormat).trim()) {
      const cleanCustom = String(tournament.showdownFormat).split('@')[0].trim();
      if (cleanCustom) return cleanCustom;
    }

    const reg = tournament.regulationSnapshot || {};
    const gen = Number.isInteger(reg.generation) ? reg.generation : 9;
    const isDoubles = reg.battleFormat === 'doubles';
    return isDoubles ? `gen${gen}doublescustomgame` : `gen${gen}customgame`;
  }

  validateAndBuildPlayerPaste(tournament, match, participant, fallbackTeamSnapshot = null) {
    const reg = tournament.regulationSnapshot || {};
    const voteOverrides = tournament.pokemonVoteOverrides || {};

    const isPokemonLegal = (pokemonId) => {
      const override = voteOverrides[String(pokemonId)];
      if (override === 'ban') return false;
      if (override === 'unban') return true;
      if (reg.ruleType === 'only_selected') {
        return Array.isArray(reg.allowedPokemonIds) && reg.allowedPokemonIds.includes(pokemonId);
      }
      return !(Array.isArray(reg.bannedPokemonIds) && reg.bannedPokemonIds.includes(pokemonId));
    };

    if (tournament.format === 'pokemon_auction') {
      const lineup = match.pokemonAuctionLineups?.[participant.userId];
      if (!lineup || !Array.isArray(lineup.selectedPokemonIds) || lineup.selectedPokemonIds.length === 0) {
        throw new Error('Salve sua seleção de Pokémon para esta partida antes de entrar na batalha.');
      }
      const roster = tournament.pokemonAuction?.rosters?.[participant.userId] || [];
      for (const pid of lineup.selectedPokemonIds) {
        if (!roster.includes(pid)) {
          throw new Error(`O Pokémon #${pid} não pertence ao seu elenco arrematado no leilão.`);
        }
        if (!isPokemonLegal(pid)) {
          throw new Error(`O Pokémon #${pid} está banido na regulação/votação do campeonato.`);
        }
      }

      const sourceTeam = participant.teamSnapshot || fallbackTeamSnapshot;
      if (sourceTeam && Array.isArray(sourceTeam.members)) {
        const filteredMembers = sourceTeam.members.filter(
          (m) => m && lineup.selectedPokemonIds.includes(m.pokemonId)
        );
        if (filteredMembers.length > 0) {
          return serializeTeamSnapshotToPokePaste({ ...sourceTeam, members: filteredMembers });
        }
      }

      throw new Error(
        'Vincule uma equipe com os builds dos Pokémon selecionados antes de iniciar a batalha.'
      );
    }

    const team = participant.teamSnapshot || fallbackTeamSnapshot;
    if (!team || !Array.isArray(team.members)) {
      throw new Error('Você precisa vincular uma equipe válida ao campeonato antes de batalhar.');
    }

    const activeMembers = team.members.filter(Boolean);
    if (activeMembers.length === 0) {
      throw new Error('Sua equipe vinculada está vazia.');
    }

    const draftPicks =
      tournament.format === 'snake_draft'
        ? tournament.draft?.picksByParticipant?.[participant.userId] || []
        : null;

    for (const member of activeMembers) {
      if (!isPokemonLegal(member.pokemonId)) {
        throw new Error(
          `O Pokémon "${member.speciesName}" está banido pela regulação ou votação do torneio.`
        );
      }
      if (draftPicks && !draftPicks.includes(member.pokemonId)) {
        throw new Error(
          `O Pokémon "${member.speciesName}" não foi escolhido por você no Draft Snake.`
        );
      }
    }

    return serializeTeamSnapshotToPokePaste(team);
  }

  preparePlayerSession({ tournament, match, userId, fallbackTeamSnapshot = null }) {
    if (!this.connected) this.connect();
    if (match.isCompleted || match.isBye) {
      throw new Error('Esta partida já foi concluída.');
    }
    if (match.playerAId !== userId && match.playerBId !== userId) {
      throw new Error('Apenas os dois jogadores desta mesa podem entrar como participantes.');
    }

    const participantA = tournament.participants.find((p) => p.userId === match.playerAId);
    const participantB = tournament.participants.find((p) => p.userId === match.playerBId);
    if (!participantA || !participantB) {
      throw new Error('Os dois treinadores da partida precisam estar definidos.');
    }

    const isPlayerA = userId === participantA.userId;
    const me = isPlayerA ? participantA : participantB;

    const pokePasteText = this.validateAndBuildPlayerPaste(
      tournament,
      match,
      me,
      fallbackTeamSnapshot
    );

    const gameNumber = (match.scoreA || 0) + (match.scoreB || 0) + 1;
    const { key, state } = this.getOrCreatePendingState(tournament, match, gameNumber);

    const now = Date.now();
    if (isPlayerA) {
      state.playerA.ready = true;
      state.playerA.lastSeenAt = now;
    } else {
      state.playerB.ready = true;
      state.playerB.lastSeenAt = now;
    }

    const playerAReady = this.isPlayerCurrentlyReady(state.playerA);
    const playerBReady = this.isPlayerCurrentlyReady(state.playerB);
    const bothPlayersReady = playerAReady && playerBReady;

    if (!state.battleRoomId) {
      state.status = bothPlayersReady ? 'ready' : 'waiting';
    }

    const payload = {
      userId: me.userId,
      nick: isPlayerA ? state.playerA.nick : state.playerB.nick,
      opponentNick: isPlayerA ? state.playerB.nick : state.playerA.nick,
      role: isPlayerA ? 'challenger' : 'accepter',
      format: state.format,
      pokePasteText,
      matchKey: key,
      tournamentId: tournament.id,
      matchId: match.id,
      battleRoomId: state.battleRoomId,
      exp: Date.now() + 1000 * 60 * 60,
    };

    return {
      token: this.signTokenPayload(payload),
      status: state.status,
      battleRoomId: state.battleRoomId,
      gameNumber,
      role: 'player',
      playerAReady,
      playerBReady,
      bothPlayersReady,
    };
  }

  prepareSpectatorSession({ tournament, match, userId }) {
    if (!this.connected) this.connect();
    if (match.isBye) {
      throw new Error('Partidas de BYE não possuem arena para assistir.');
    }

    const gameNumber = (match.scoreA || 0) + (match.scoreB || 0) + 1;
    const { key, state } = this.getOrCreatePendingState(tournament, match, gameNumber);

    const suffix = crypto.randomBytes(4).toString('hex');
    const spectatorNick = `glsS${suffix}`;

    const playerAReady = this.isPlayerCurrentlyReady(state.playerA);
    const playerBReady = this.isPlayerCurrentlyReady(state.playerB);
    const bothPlayersReady = playerAReady && playerBReady;

    const payload = {
      userId: userId || `spec-${suffix}`,
      nick: spectatorNick,
      role: 'spectator',
      format: state.format,
      matchKey: key,
      tournamentId: tournament.id,
      matchId: match.id,
      battleRoomId: state.battleRoomId,
      exp: Date.now() + 1000 * 60 * 60,
    };

    return {
      token: this.signTokenPayload(payload),
      status: state.status,
      battleRoomId: state.battleRoomId,
      gameNumber,
      role: 'spectator',
      playerAReady,
      playerBReady,
      bothPlayersReady,
    };
  }

  markPlayerLeave(tournamentId, matchId, userId, gameNumber = 1) {
    if (!userId) return;
    const key = `${tournamentId}:${matchId}:g${gameNumber}`;
    const state = this.pendingRooms.get(key);
    if (!state) return;

    if (state.playerA.userId === userId) {
      state.playerA.ready = false;
      state.playerA.lastSeenAt = 0;
    } else if (state.playerB.userId === userId) {
      state.playerB.ready = false;
      state.playerB.lastSeenAt = 0;
    }

    if (!state.battleRoomId) {
      state.status = 'waiting';
    }
  }

  getMatchBattleRuntimeStatus(tournament, match, viewerUserId = '') {
    const gameNumber = (match.scoreA || 0) + (match.scoreB || 0) + 1;
    const { state } = this.getOrCreatePendingState(tournament, match, gameNumber);

    const now = Date.now();
    if (viewerUserId) {
      if (state.playerA.userId === viewerUserId && state.playerA.ready) {
        state.playerA.lastSeenAt = now;
      } else if (state.playerB.userId === viewerUserId && state.playerB.ready) {
        state.playerB.lastSeenAt = now;
      }
    }

    const playerAReady = this.isPlayerCurrentlyReady(state.playerA);
    const playerBReady = this.isPlayerCurrentlyReady(state.playerB);
    const bothPlayersReady = playerAReady && playerBReady;

    if (!state.battleRoomId) {
      state.status = bothPlayersReady ? 'ready' : 'waiting';
    }

    return {
      gameNumber,
      status: state.status,
      battleRoomId: state.battleRoomId,
      playerAReady,
      playerBReady,
      bothPlayersReady,
    };
  }

  getChatMessages(tournamentId, matchId) {
    const chatKey = `${tournamentId}:${matchId}`;
    return this.matchChats.get(chatKey) || [];
  }

  appendChatMessage({ tournament, match, userId, username, text }) {
    const cleanText = String(text || '').trim().slice(0, 400);
    if (!cleanText) {
      throw new Error('Digite uma mensagem antes de enviar.');
    }

    let role = 'spectator';
    if (userId === match.playerAId) role = 'playerA';
    else if (userId === match.playerBId) role = 'playerB';
    else if (userId === tournament.organizerUserId) role = 'organizer';

    const participant = tournament.participants.find((p) => p.userId === userId);
    const resolvedUsername =
      participant?.username ||
      (userId === tournament.organizerUserId ? tournament.organizerUsername : null) ||
      String(username || 'Treinador').trim() ||
      'Treinador';

    const msg = {
      id: crypto.randomUUID(),
      userId: userId || 'anon',
      username: resolvedUsername,
      role,
      text: cleanText,
      createdAt: new Date().toISOString(),
    };

    const chatKey = `${tournament.id}:${match.id}`;
    const list = this.matchChats.get(chatKey) || [];
    list.push(msg);
    if (list.length > 200) {
      list.splice(0, list.length - 200);
    }
    this.matchChats.set(chatKey, list);
    return msg;
  }

  registerBattleRoom(tournamentId, matchId, battleRoomId, gameNumber = 1) {
    if (!battleRoomId || !String(battleRoomId).startsWith('battle-')) return;
    if (!this.connected) this.connect();

    const key = `${tournamentId}:${matchId}:g${gameNumber}`;
    const state = this.pendingRooms.get(key);

    if (state) {
      state.battleRoomId = battleRoomId;
      state.status = 'active';
    }

    if (!this.activeMatches.has(battleRoomId)) {
      this.activeMatches.set(battleRoomId, {
        tournamentId,
        matchId,
        gameNumber,
        playerA: state?.playerA || null,
        playerB: state?.playerB || null,
        logs: [],
      });
      this.send(`|/join ${battleRoomId}`);
    }
  }

  handleProtocolMessage(raw) {
    const lines = raw.split('\n');
    let currentRoom = '';

    for (const line of lines) {
      if (line.startsWith('>')) {
        currentRoom = line.slice(1).trim();
        continue;
      }

      if (!currentRoom) {
        if (line.startsWith('|challstr|')) {
          this.lastChallstr = line.slice('|challstr|'.length).trim();
          void this.authenticateArbiter(this.lastChallstr);
          continue;
        }
        if (line.startsWith('|nametaken|')) {
          if ((this.arbiterAuthAttempts || 0) < 3 && this.lastChallstr) {
            this.arbiterNick = `glsRef${crypto.randomBytes(4).toString('hex')}`;
            void this.authenticateArbiter(this.lastChallstr);
          }
          continue;
        }
        if (line.startsWith('|updateuser|')) {
          const parts = line.split('|');
          if (parts[3] === '1') {
            for (const roomId of this.activeMatches.keys()) {
              this.send(`|/join ${roomId}`);
            }
          }
          continue;
        }
      }

      const matchMeta = this.activeMatches.get(currentRoom);
      if (!matchMeta) continue;

      matchMeta.logs.push(line);

      if (line.startsWith('|win|')) {
        const winnerNick = line.split('|')[2]?.trim() || '';
        void this.finalizeBattleGame(currentRoom, matchMeta, winnerNick);
      }
    }
  }

  async finalizeBattleGame(roomId, matchMeta, winnerNick) {
    const sanitizedWinner = this.sanitizeNick(winnerNick).toLowerCase();

    try {
      await this.updateTournamentAtomically(matchMeta.tournamentId, (tournament) => {
        const match = (tournament.matches || []).find((m) => m.id === matchMeta.matchId);
        if (!match || match.isCompleted) {
          return { ok: false, status: 409, error: 'Partida já finalizada.' };
        }

        const pA = tournament.participants.find((p) => p.userId === match.playerAId);
        const pB = tournament.participants.find((p) => p.userId === match.playerBId);
        if (!pA || !pB) {
          return { ok: false, status: 400, error: 'Participantes não encontrados.' };
        }

        const battleNickA = this.sanitizeNick(
          matchMeta.playerA?.nick || this.buildMatchBattleNick(match.id, 'A')
        ).toLowerCase();
        const battleNickB = this.sanitizeNick(
          matchMeta.playerB?.nick || this.buildMatchBattleNick(match.id, 'B')
        ).toLowerCase();
        const fallbackNickA = this.sanitizeNick(pA.username).toLowerCase();
        const fallbackNickB = this.sanitizeNick(pB.username).toLowerCase();

        let gameWinnerId = null;
        if (sanitizedWinner === battleNickA || sanitizedWinner === fallbackNickA) {
          gameWinnerId = pA.userId;
        } else if (sanitizedWinner === battleNickB || sanitizedWinner === fallbackNickB) {
          gameWinnerId = pB.userId;
        } else {
          return { ok: false, status: 400, error: 'Vencedor não corresponde aos jogadores.' };
        }

        if (gameWinnerId === pA.userId) {
          match.scoreA = (match.scoreA || 0) + 1;
        } else {
          match.scoreB = (match.scoreB || 0) + 1;
        }

        const gamesToWin = tournament.seriesFormat === 'MD3' ? 2 : 1;
        const seriesWinnerId =
          match.scoreA >= gamesToWin
            ? pA.userId
            : match.scoreB >= gamesToWin
            ? pB.userId
            : null;

        match.showdownBattleRoomId = seriesWinnerId ? roomId : null;
        match.lastGameWinnerId = gameWinnerId;
        match.showdownReplayLog = [
          match.showdownReplayLog || '',
          `=== GAME ${matchMeta.gameNumber} (${roomId}) ===\n${matchMeta.logs.join('\n')}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        if (seriesWinnerId) {
          match.winnerId = seriesWinnerId;
          match.isCompleted = true;

          if (match.phase === 'top_cut') {
            const { updatedMatches, championUserId } = propagateTopCutBracket(
              tournament.matches,
              match.id,
              match.scoreA,
              match.scoreB,
              seriesWinnerId
            );
            tournament.matches = updatedMatches;
            if (championUserId) {
              tournament.championUserId = championUserId;
              tournament.status = 'finalizado';
            }
          }
        }

        tournament.updatedAt = new Date().toISOString();
        return { ok: true, tournament };
      });
    } catch (err) {
      console.error('[ShowdownBridge] Erro ao salvar resultado da batalha:', err);
    } finally {
      this.send(`|/leave ${roomId}`);
      this.activeMatches.delete(roomId);
      this.pendingRooms.delete(
        `${matchMeta.tournamentId}:${matchMeta.matchId}:g${matchMeta.gameNumber}`
      );
    }
  }
}

