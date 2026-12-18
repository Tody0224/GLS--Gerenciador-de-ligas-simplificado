import crypto from 'node:crypto';
import {
  packPokePaste,
  validateCustomShowdownRules,
  validateTeamAgainstFormat,
} from './showdownLocalServer.js';

const BRIDGE_SECRET =
  process.env.SHOWDOWN_BRIDGE_SECRET || crypto.randomBytes(32).toString('hex');

const READY_HEARTBEAT_TTL_MS = 25000;
const FRIENDLY_INVITE_TTL_MS = 30 * 60 * 1000;

export const DEFAULT_DOUBLES_CUSTOM_RULES =
  'Species Clause,Nickname Clause,Endless Battle Clause,HP Percentage Mod,Item Clause = 1,Adjust Level = 50,Picked Team Size = 4,Terastal Clause';
export const DEFAULT_DOUBLES_CUSTOM_RULES_LIST = DEFAULT_DOUBLES_CUSTOM_RULES.split(',');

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

export function propagateTopCutBracket(allMatches, matchId, scoreA, scoreB, winnerId) {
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
    this.connected = true;
    this.activeMatches = new Map();
    this.pendingRooms = new Map();
    this.finalizedRooms = new Set();
    this.friendlyBattles = new Map();
  }

  connect() {
    this.connected = true;
  }

  cleanupFriendlyBattles() {
    const now = Date.now();
    for (const [id, fb] of this.friendlyBattles.entries()) {
      const refTime = fb.updatedAtMs || fb.createdAtMs || 0;
      if (now - refTime > FRIENDLY_INVITE_TTL_MS) {
        this.friendlyBattles.delete(id);
      }
    }
  }

  getFallbackTeamForNick(userid) {
    const normalized = String(userid || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normalized) return '';
    for (const state of this.pendingRooms.values()) {
      if (state.playerA?.nick?.toLowerCase() === normalized && state.playerA.packedTeam) {
        return state.playerA.packedTeam;
      }
      if (state.playerB?.nick?.toLowerCase() === normalized && state.playerB.packedTeam) {
        return state.playerB.packedTeam;
      }
    }
    for (const fb of this.friendlyBattles.values()) {
      if (fb.playerA?.nick?.toLowerCase() === normalized && fb.playerA.packedTeam) {
        return fb.playerA.packedTeam;
      }
      if (fb.playerB?.nick?.toLowerCase() === normalized && fb.playerB.packedTeam) {
        return fb.playerB.packedTeam;
      }
    }
    return '';
  }

  findPendingStateByPlayerNicks(p1Id, p2Id) {
    const id1 = String(p1Id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const id2 = String(p2Id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!id1 || !id2) return null;

    for (const state of this.pendingRooms.values()) {
      const nickA = String(state.playerA?.nick || '').toLowerCase();
      const nickB = String(state.playerB?.nick || '').toLowerCase();
      if ((nickA === id1 && nickB === id2) || (nickA === id2 && nickB === id1)) {
        return state;
      }
    }
    return null;
  }

  findFriendlyBattleByPlayerNicks(p1Id, p2Id) {
    const id1 = String(p1Id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const id2 = String(p2Id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!id1 || !id2) return null;

    for (const fb of this.friendlyBattles.values()) {
      if (fb.status === 'declined' || fb.status === 'cancelled') continue;
      const nickA = String(fb.playerA?.nick || '').toLowerCase();
      const nickB = String(fb.playerB?.nick || '').toLowerCase();
      if ((nickA === id1 && nickB === id2) || (nickA === id2 && nickB === id1)) {
        return fb;
      }
    }
    return null;
  }

  findFriendlyBattleByRoomId(roomId) {
    if (!roomId) return null;
    for (const fb of this.friendlyBattles.values()) {
      if (fb.battleRoomId === roomId) return fb;
    }
    return null;
  }

  handleLocalBattleCreated({ roomId, p1Id, p2Id }) {
    if (!roomId || !String(roomId).startsWith('battle-')) return;
    const state = this.findPendingStateByPlayerNicks(p1Id, p2Id);
    if (state) {
      this.registerBattleRoom(state.tournamentId, state.matchId, roomId, state.gameNumber);
      return;
    }

    const fb = this.findFriendlyBattleByPlayerNicks(p1Id, p2Id);
    if (fb) {
      this.registerFriendlyBattleRoom(fb.id, roomId);
    }
  }

  async handleLocalBattleWin({ roomId, winnerName, p1Id, p2Id, logs }) {
    if (!roomId || this.finalizedRooms.has(roomId)) return;

    let matchMeta = this.activeMatches.get(roomId);
    if (!matchMeta) {
      const state = this.findPendingStateByPlayerNicks(p1Id, p2Id);
      if (state) {
        matchMeta = {
          tournamentId: state.tournamentId,
          matchId: state.matchId,
          gameNumber: state.gameNumber,
          playerA: state.playerA,
          playerB: state.playerB,
          logs: [],
        };
        this.activeMatches.set(roomId, matchMeta);
      }
    }

    if (matchMeta) {
      matchMeta.logs = Array.isArray(logs) ? logs : [];
      await this.finalizeBattleGame(roomId, matchMeta, winnerName);
      return;
    }

    const fb = this.findFriendlyBattleByPlayerNicks(p1Id, p2Id) || this.findFriendlyBattleByRoomId(roomId);
    if (fb) {
      this.finalizeFriendlyBattle(fb, roomId, winnerName);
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

  verifySignedToken(token) {
    if (typeof token !== 'string' || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', BRIDGE_SECRET).update(encoded).digest('hex');
    const sigBuf = Buffer.from(sig, 'utf-8');
    const expBuf = Buffer.from(expected, 'utf-8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
      if (payload?.exp && Date.now() > payload.exp) return null;
      return payload;
    } catch {
      return null;
    }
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
      const rawCustom = String(tournament.showdownFormat).trim();
      if (rawCustom.includes('@@@')) {
        const [base, rules] = rawCustom.split('@@@');
        const cleanedRules = rules
          .split(',')
          .map((r) => r.trim())
          .filter(Boolean)
          .join(',');
        return cleanedRules ? `${base.trim()}@@@${cleanedRules}` : base.trim();
      }
      if (/doublescustomgame$/i.test(rawCustom)) {
        return `${rawCustom}@@@${DEFAULT_DOUBLES_CUSTOM_RULES}`;
      }
      return rawCustom;
    }

    const reg = tournament.regulationSnapshot || {};
    const gen = Number.isInteger(reg.generation) ? reg.generation : 9;
    const isDoubles = reg.battleFormat === 'doubles';
    return isDoubles
      ? `gen${gen}doublescustomgame@@@${DEFAULT_DOUBLES_CUSTOM_RULES}`
      : `gen${gen}customgame`;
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

    const formatProblems = validateTeamAgainstFormat(pokePasteText, state.format);
    if (formatProblems.length > 0) {
      throw new Error(formatProblems.join(' '));
    }

    const now = Date.now();
    const packedTeam = packPokePaste(pokePasteText, state.format);
    if (isPlayerA) {
      state.playerA.ready = true;
      state.playerA.lastSeenAt = now;
      if (packedTeam) state.playerA.packedTeam = packedTeam;
    } else {
      state.playerB.ready = true;
      state.playerB.lastSeenAt = now;
      if (packedTeam) state.playerB.packedTeam = packedTeam;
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

  registerBattleRoom(tournamentId, matchId, battleRoomId, gameNumber = 1) {
    if (!battleRoomId || !String(battleRoomId).startsWith('battle-')) return;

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
    }
  }

  async finalizeBattleGame(roomId, matchMeta, winnerNick) {
    if (this.finalizedRooms.has(roomId)) return;
    this.finalizedRooms.add(roomId);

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
      this.activeMatches.delete(roomId);
      this.pendingRooms.delete(
        `${matchMeta.tournamentId}:${matchMeta.matchId}:g${matchMeta.gameNumber}`
      );
    }
  }

  // ==========================================
  // BATALHAS AMISTOSAS (ENTRE AMIGOS OU POR NICK)
  // ==========================================

  sanitizeRegulationSnapshot(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
    if (!name) return null;
    const generation =
      Number.isInteger(Number(raw.generation)) &&
      Number(raw.generation) >= 1 &&
      Number(raw.generation) <= 9
        ? Number(raw.generation)
        : 9;
    const battleFormat = raw.battleFormat === 'singles' ? 'singles' : 'doubles';
    const ruleType = raw.ruleType === 'only_selected' ? 'only_selected' : 'allow_all_except_banned';
    const allowedPokemonIds = Array.isArray(raw.allowedPokemonIds)
      ? raw.allowedPokemonIds
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
          .slice(0, 1500)
      : [];
    const bannedPokemonIds = Array.isArray(raw.bannedPokemonIds)
      ? raw.bannedPokemonIds
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
          .slice(0, 1500)
      : [];

    return {
      id: typeof raw.id === 'string' ? raw.id.slice(0, 100) : 'friendly-reg',
      name,
      generation,
      versionGroup:
        typeof raw.versionGroup === 'string' && raw.versionGroup.trim()
          ? raw.versionGroup.trim().slice(0, 60)
          : 'scarlet-violet',
      battleFormat,
      ruleType,
      allowedPokemonIds: [...new Set(allowedPokemonIds)],
      bannedPokemonIds: [...new Set(bannedPokemonIds)],
    };
  }

  buildFriendlyFormatConfig(battleFormat = 'doubles', generation = 9, customRules = undefined) {
    const safeFormat = battleFormat === 'singles' ? 'singles' : 'doubles';
    const safeGen =
      Number.isInteger(Number(generation)) && Number(generation) >= 1 && Number(generation) <= 9
        ? Number(generation)
        : 9;
    const baseFormat =
      safeFormat === 'singles' ? `gen${safeGen}customgame` : `gen${safeGen}doublescustomgame`;

    const hasExplicitRules =
      customRules !== undefined && customRules !== null;
    const rawRules = hasExplicitRules
      ? customRules
      : safeFormat === 'doubles'
      ? DEFAULT_DOUBLES_CUSTOM_RULES_LIST
      : [];

    const validated = validateCustomShowdownRules(baseFormat, rawRules);
    if (!validated.ok) {
      throw new Error(validated.error || 'Regras customizadas inválidas.');
    }

    return {
      battleFormat: safeFormat,
      generation: safeGen,
      format: validated.fullFormat,
      customRules: validated.rules,
    };
  }

  buildFriendlyFormatString(battleFormat = 'doubles', generation = 9, customRules = undefined) {
    return this.buildFriendlyFormatConfig(battleFormat, generation, customRules).format;
  }

  serializeFriendlyBattleSummary(fb) {
    const playerAReady = this.isPlayerCurrentlyReady(fb.playerA);
    const playerBReady = this.isPlayerCurrentlyReady(fb.playerB);
    const bothPlayersReady = Boolean(fb.acceptedAt) && playerAReady && playerBReady;

    return {
      id: fb.id,
      status: fb.status,
      battleFormat: fb.battleFormat,
      generation: fb.generation,
      format: fb.format,
      customRules: Array.isArray(fb.customRules) ? fb.customRules : [],
      regulation: fb.regulationSnapshot || null,
      regulationName: fb.regulationSnapshot?.name || null,
      challengerId: fb.playerA.userId,
      challengerUsername: fb.playerA.displayName,
      targetId: fb.playerB.userId,
      targetUsername: fb.playerB.displayName,
      playerAReady,
      playerBReady,
      bothPlayersReady,
      battleRoomId: fb.battleRoomId,
      winnerId: fb.winnerId,
      winnerName: fb.winnerName,
      scoreA: fb.scoreA,
      scoreB: fb.scoreB,
      gameNumber: fb.gameNumber || 1,
      isCompleted: fb.status === 'completed',
      createdAt: fb.createdAt,
      updatedAt: fb.updatedAt,
    };
  }

  buildFriendlyBattleSession(fb, userId) {
    const isPlayerA = fb.playerA.userId === userId;
    const isPlayerB = fb.playerB.userId === userId;
    if (!isPlayerA && !isPlayerB) {
      throw new Error('Você não participa desta batalha amistosa.');
    }

    const me = isPlayerA ? fb.playerA : fb.playerB;
    const opponent = isPlayerA ? fb.playerB : fb.playerA;

    const payload = {
      kind: 'friendly',
      inviteId: fb.id,
      userId: me.userId,
      nick: me.nick,
      opponentNick: opponent.nick,
      role: isPlayerA ? 'challenger' : 'accepter',
      format: fb.format,
      pokePasteText: me.pokePasteText || '',
      matchKey: `friendly:${fb.id}:g1`,
      battleRoomId: fb.battleRoomId,
      statusEndpoint: `/api/friendly-battles/${fb.id}/status`,
      roomEndpoint: `/api/friendly-battles/${fb.id}/room`,
      exp: Date.now() + 1000 * 60 * 60,
    };

    const token = this.signTokenPayload(payload);
    const summary = this.serializeFriendlyBattleSummary(fb);
    return { token, ...summary };
  }

  validateFriendlyTeam(teamSnapshot, format, regulationSnapshot = null) {
    if (!teamSnapshot || !Array.isArray(teamSnapshot.members)) {
      throw new Error('Selecione uma equipe válida antes de batalhar.');
    }
    const activeMembers = teamSnapshot.members.filter(Boolean);
    if (activeMembers.length === 0) {
      throw new Error('A equipe selecionada está vazia.');
    }
    if (teamSnapshot.members.length > 6) {
      throw new Error('A equipe ultrapassa o limite máximo de 6 Pokémon.');
    }

    if (regulationSnapshot) {
      for (const member of activeMembers) {
        const pid = Number(member.pokemonId);
        const allowed =
          regulationSnapshot.ruleType === 'only_selected'
            ? regulationSnapshot.allowedPokemonIds.includes(pid)
            : !regulationSnapshot.bannedPokemonIds.includes(pid);
        if (!allowed) {
          const speciesLabel = String(member.speciesName || `#${pid}`).replace(/-/g, ' ');
          throw new Error(
            `${speciesLabel} não é permitido na regulação "${regulationSnapshot.name}".`
          );
        }
      }
    }

    const pokePasteText = serializeTeamSnapshotToPokePaste(teamSnapshot);
    if (!pokePasteText.trim()) {
      throw new Error('Não foi possível preparar os Pokémon da equipe selecionada.');
    }
    const problems = validateTeamAgainstFormat(pokePasteText, format);
    if (problems.length > 0) {
      throw new Error(problems.join(' '));
    }
    const packedTeam = packPokePaste(pokePasteText, format);
    return { pokePasteText, packedTeam };
  }

  createFriendlyBattle({
    challenger,
    target,
    battleFormat = 'doubles',
    generation = 9,
    customRules = undefined,
    regulationSnapshot = null,
    teamSnapshot,
  }) {
    this.cleanupFriendlyBattles();
    if (!challenger?.id || !target?.id) {
      throw new Error('Treinadores inválidos para a batalha amistosa.');
    }
    if (challenger.id === target.id) {
      throw new Error('Você não pode convidar a si mesmo para uma batalha amistosa.');
    }

    const sanitizedRegulation = this.sanitizeRegulationSnapshot(regulationSnapshot);
    const effectiveGen =
      Number.isInteger(Number(generation)) && Number(generation) >= 1 && Number(generation) <= 9
        ? Number(generation)
        : sanitizedRegulation?.generation ?? 9;

    const formatConfig = this.buildFriendlyFormatConfig(battleFormat, effectiveGen, customRules);
    const { pokePasteText, packedTeam } = this.validateFriendlyTeam(
      teamSnapshot,
      formatConfig.format,
      sanitizedRegulation
    );

    // Cancela convites pendentes antigos idênticos do mesmo desafiante para o mesmo oponente
    for (const existing of this.friendlyBattles.values()) {
      if (
        existing.status === 'pending' &&
        existing.playerA.userId === challenger.id &&
        existing.playerB.userId === target.id
      ) {
        existing.status = 'cancelled';
        existing.updatedAt = new Date().toISOString();
        existing.updatedAtMs = Date.now();
      }
    }

    const inviteId = crypto.randomUUID();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const fb = {
      id: inviteId,
      status: 'pending',
      battleFormat: formatConfig.battleFormat,
      generation: formatConfig.generation,
      format: formatConfig.format,
      customRules: formatConfig.customRules,
      regulationSnapshot: sanitizedRegulation,
      playerA: {
        userId: challenger.id,
        displayName: challenger.username,
        nick: this.buildMatchBattleNick(`fr:${inviteId}`, 'A'),
        ready: true,
        lastSeenAt: nowMs,
        pokePasteText,
        packedTeam,
      },
      playerB: {
        userId: target.id,
        displayName: target.username,
        nick: this.buildMatchBattleNick(`fr:${inviteId}`, 'B'),
        ready: false,
        lastSeenAt: 0,
        pokePasteText: '',
        packedTeam: '',
      },
      battleRoomId: null,
      acceptedAt: null,
      winnerId: null,
      winnerName: null,
      scoreA: 0,
      scoreB: 0,
      gameNumber: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    this.friendlyBattles.set(inviteId, fb);
    return this.buildFriendlyBattleSession(fb, challenger.id);
  }

  acceptFriendlyBattle({ inviteId, userId, teamSnapshot }) {
    this.cleanupFriendlyBattles();
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) {
      throw new Error('Convite de batalha amistosa não encontrado ou expirado.');
    }
    if (fb.playerB.userId !== userId) {
      throw new Error('Apenas o treinador convidado pode aceitar este desafio.');
    }
    if (fb.status === 'declined' || fb.status === 'cancelled' || fb.status === 'completed') {
      throw new Error('Este convite de batalha não está mais disponível.');
    }

    const { pokePasteText, packedTeam } = this.validateFriendlyTeam(
      teamSnapshot,
      fb.format,
      fb.regulationSnapshot
    );
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    fb.playerB.pokePasteText = pokePasteText;
    fb.playerB.packedTeam = packedTeam;
    fb.playerB.ready = true;
    fb.playerB.lastSeenAt = nowMs;
    fb.acceptedAt = fb.acceptedAt || nowIso;
    if (!fb.battleRoomId) {
      fb.status = 'ready';
    }
    fb.updatedAt = nowIso;
    fb.updatedAtMs = nowMs;

    return this.buildFriendlyBattleSession(fb, userId);
  }

  joinFriendlyBattle({ inviteId, userId, teamSnapshot = null }) {
    this.cleanupFriendlyBattles();
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) {
      throw new Error('Batalha amistosa não encontrada ou expirada.');
    }
    if (fb.playerA.userId !== userId && fb.playerB.userId !== userId) {
      throw new Error('Você não participa desta batalha amistosa.');
    }
    if (fb.status === 'declined' || fb.status === 'cancelled') {
      throw new Error('Este convite de batalha foi cancelado ou recusado.');
    }

    const isPlayerA = fb.playerA.userId === userId;
    const slot = isPlayerA ? fb.playerA : fb.playerB;

    if (!slot.packedTeam && teamSnapshot) {
      const { pokePasteText, packedTeam } = this.validateFriendlyTeam(
        teamSnapshot,
        fb.format,
        fb.regulationSnapshot
      );
      slot.pokePasteText = pokePasteText;
      slot.packedTeam = packedTeam;
    }

    if (!slot.packedTeam) {
      throw new Error('Selecione sua equipe antes de entrar na arena.');
    }

    const nowMs = Date.now();
    slot.ready = true;
    slot.lastSeenAt = nowMs;
    fb.updatedAt = new Date(nowMs).toISOString();
    fb.updatedAtMs = nowMs;

    return this.buildFriendlyBattleSession(fb, userId);
  }

  declineFriendlyBattle({ inviteId, userId }) {
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) return null;
    if (fb.playerA.userId !== userId && fb.playerB.userId !== userId) {
      throw new Error('Você não participa desta batalha amistosa.');
    }
    if (fb.status === 'completed') return this.serializeFriendlyBattleSummary(fb);

    fb.status = fb.playerA.userId === userId ? 'cancelled' : 'declined';
    fb.updatedAt = new Date().toISOString();
    fb.updatedAtMs = Date.now();
    return this.serializeFriendlyBattleSummary(fb);
  }

  leaveFriendlyBattle({ inviteId, userId, forfeit = false }) {
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) return null;
    if (forfeit) {
      return this.forfeitFriendlyBattle({ inviteId, userId });
    }
    if (fb.status === 'pending' || fb.status === 'ready') {
      if (fb.playerA.userId === userId) {
        fb.playerA.ready = false;
        fb.playerA.lastSeenAt = 0;
      } else if (fb.playerB.userId === userId) {
        fb.playerB.ready = false;
        fb.playerB.lastSeenAt = 0;
      }
    }
    return this.serializeFriendlyBattleSummary(fb);
  }

  forfeitFriendlyBattle({ inviteId, userId }) {
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) return null;

    const isPlayerA = fb.playerA.userId === userId;
    const isPlayerB = fb.playerB.userId === userId;
    if (!isPlayerA && !isPlayerB) return null;

    if (fb.status === 'completed' || fb.status === 'declined' || fb.status === 'cancelled') {
      return this.serializeFriendlyBattleSummary(fb);
    }

    const forfeitingPlayer = isPlayerA ? fb.playerA : fb.playerB;
    const winningPlayer = isPlayerA ? fb.playerB : fb.playerA;

    let targetRoomId = fb.battleRoomId || null;
    if (!targetRoomId && this.showdownLocalServer?.findActiveBattleBetween) {
      const nickAId = this.sanitizeNick(fb.playerA.nick).toLowerCase();
      const nickBId = this.sanitizeNick(fb.playerB.nick).toLowerCase();
      const activeRoom = this.showdownLocalServer.findActiveBattleBetween(nickAId, nickBId);
      if (activeRoom?.roomId) {
        targetRoomId = activeRoom.roomId;
      }
    }

    // Marca a sala como finalizada antes de encerrar no ShowdownLocalServer para evitar pontuação duplicada via onBattleWin
    if (targetRoomId) {
      this.finalizedRooms.add(targetRoomId);
      fb.battleRoomId = targetRoomId;
    }

    fb.winnerId = winningPlayer.userId;
    fb.winnerName = winningPlayer.displayName;
    if (isPlayerA) {
      fb.scoreB = (fb.scoreB || 0) + 1;
    } else {
      fb.scoreA = (fb.scoreA || 0) + 1;
    }
    fb.status = 'completed';
    fb.updatedAt = new Date().toISOString();
    fb.updatedAtMs = Date.now();

    if (targetRoomId && this.showdownLocalServer?.forfeitBattleRoom) {
      this.showdownLocalServer.forfeitBattleRoom(targetRoomId, forfeitingPlayer.nick);
    }

    return this.serializeFriendlyBattleSummary(fb);
  }

  getFriendlyBattleStatus({
    inviteId,
    userId,
    allowSpectator = false,
    friendUserIds = null,
  }) {
    this.cleanupFriendlyBattles();
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) return null;

    const isParticipant = fb.playerA.userId === userId || fb.playerB.userId === userId;
    const friendSet =
      friendUserIds instanceof Set
        ? friendUserIds
        : friendUserIds
        ? new Set(friendUserIds)
        : null;
    const isFriendOfParticipant =
      Boolean(friendSet) &&
      (friendSet.has(fb.playerA.userId) || friendSet.has(fb.playerB.userId));

    if (!isParticipant && !allowSpectator && !isFriendOfParticipant) {
      return null;
    }

    if (isParticipant) {
      const nowMs = Date.now();
      if (fb.playerA.userId === userId && fb.playerA.ready) {
        fb.playerA.lastSeenAt = nowMs;
      } else if (fb.playerB.userId === userId && fb.playerB.ready) {
        fb.playerB.lastSeenAt = nowMs;
      }
    }

    return this.serializeFriendlyBattleSummary(fb);
  }

  prepareFriendlySpectatorSession({ inviteId, userId, friendUserIds = null }) {
    this.cleanupFriendlyBattles();
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) {
      throw new Error('Batalha amistosa não encontrada ou expirada.');
    }
    if (fb.status === 'declined' || fb.status === 'cancelled') {
      throw new Error('Esta batalha amistosa foi cancelada.');
    }

    const friendSet =
      friendUserIds instanceof Set
        ? friendUserIds
        : friendUserIds
        ? new Set(friendUserIds)
        : new Set();
    const isParticipant = fb.playerA.userId === userId || fb.playerB.userId === userId;
    const isFriendOfParticipant =
      friendSet.has(fb.playerA.userId) || friendSet.has(fb.playerB.userId);

    if (!isParticipant && !isFriendOfParticipant) {
      throw new Error('Você só pode assistir batalhas amistosas de amigos adicionados.');
    }

    const suffix = crypto.randomBytes(4).toString('hex');
    const spectatorNick = `glsS${suffix}`;
    const payload = {
      kind: 'friendly',
      inviteId: fb.id,
      userId: userId || `spec-${suffix}`,
      nick: spectatorNick,
      role: 'spectator',
      format: fb.format,
      matchKey: `friendly:${fb.id}:g${fb.gameNumber || 1}`,
      battleRoomId: fb.battleRoomId,
      statusEndpoint: `/api/friendly-battles/${fb.id}/status`,
      exp: Date.now() + 1000 * 60 * 60,
    };

    const token = this.signTokenPayload(payload);
    const summary = this.serializeFriendlyBattleSummary(fb);
    return { token, role: 'spectator', ...summary };
  }

  registerFriendlyBattleRoom(inviteId, battleRoomId, userId = '') {
    if (!battleRoomId || !String(battleRoomId).startsWith('battle-')) return false;
    const fb = this.friendlyBattles.get(inviteId);
    if (!fb) return false;
    if (userId && fb.playerA.userId !== userId && fb.playerB.userId !== userId) {
      return false;
    }
    if (this.finalizedRooms.has(battleRoomId)) {
      if (!fb.battleRoomId) fb.battleRoomId = battleRoomId;
      return true;
    }

    if (fb.battleRoomId && fb.battleRoomId !== battleRoomId) {
      fb.gameNumber = (fb.gameNumber || 1) + 1;
      fb.winnerId = null;
      fb.winnerName = null;
    }

    fb.battleRoomId = battleRoomId;
    fb.status = 'active';
    fb.updatedAt = new Date().toISOString();
    fb.updatedAtMs = Date.now();
    return true;
  }

  finalizeFriendlyBattle(fb, roomId, winnerNick) {
    if (!fb || this.finalizedRooms.has(roomId)) return;
    this.finalizedRooms.add(roomId);

    const sanitizedWinner = this.sanitizeNick(winnerNick).toLowerCase();
    const nickA = this.sanitizeNick(fb.playerA.nick).toLowerCase();
    const nickB = this.sanitizeNick(fb.playerB.nick).toLowerCase();

    if (sanitizedWinner === nickA) {
      fb.winnerId = fb.playerA.userId;
      fb.winnerName = fb.playerA.displayName;
      fb.scoreA = (fb.scoreA || 0) + 1;
    } else if (sanitizedWinner === nickB) {
      fb.winnerId = fb.playerB.userId;
      fb.winnerName = fb.playerB.displayName;
      fb.scoreB = (fb.scoreB || 0) + 1;
    } else {
      fb.winnerName = winnerNick || 'Vencedor';
    }

    fb.battleRoomId = roomId;
    fb.status = 'completed';
    fb.updatedAt = new Date().toISOString();
    fb.updatedAtMs = Date.now();
  }

  listFriendlyBattlesForUser(userId) {
    this.cleanupFriendlyBattles();
    if (!userId) return [];
    const results = [];
    for (const fb of this.friendlyBattles.values()) {
      if (fb.playerA.userId !== userId && fb.playerB.userId !== userId) continue;
      if (fb.status === 'declined' || fb.status === 'cancelled') continue;
      // Exibe batalhas completadas apenas nos últimos 2 minutos para feedback imediato
      if (fb.status === 'completed' && Date.now() - (fb.updatedAtMs || 0) > 2 * 60 * 1000) {
        continue;
      }
      results.push(this.serializeFriendlyBattleSummary(fb));
    }
    return results.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  listSpectatableFriendlyBattles(viewerUserId, friendUserIds) {
    this.cleanupFriendlyBattles();
    if (!viewerUserId) return [];
    const friendSet =
      friendUserIds instanceof Set
        ? friendUserIds
        : friendUserIds
        ? new Set(friendUserIds)
        : new Set();
    if (friendSet.size === 0) return [];

    const results = [];
    for (const fb of this.friendlyBattles.values()) {
      if (fb.playerA.userId === viewerUserId || fb.playerB.userId === viewerUserId) continue;
      const involvesFriend =
        friendSet.has(fb.playerA.userId) || friendSet.has(fb.playerB.userId);
      if (!involvesFriend) continue;

      const playerAReady = this.isPlayerCurrentlyReady(fb.playerA);
      const playerBReady = this.isPlayerCurrentlyReady(fb.playerB);
      const isLiveActive = fb.status === 'active' && Boolean(fb.battleRoomId);
      const isLiveReady = fb.status === 'ready' && (playerAReady || playerBReady);
      if (!isLiveActive && !isLiveReady) continue;

      results.push(this.serializeFriendlyBattleSummary(fb));
    }
    return results.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }
}

