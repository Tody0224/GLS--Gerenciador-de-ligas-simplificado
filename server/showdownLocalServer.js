import { WebSocketServer } from 'ws';
import showdownPkg from 'pokemon-showdown';

const { BattleStream, Dex, Teams, TeamValidator, toID } = showdownPkg;

const SOCKJS_WS_REGEX = /^\/showdown\/[^/]+\/[^/]+\/websocket\/?(?:\?.*)?$/;
const RAW_WS_REGEX = /^\/showdown\/websocket\/?(?:\?.*)?$/;

const DEFAULT_FORMATS_PACKET =
  '|formats|,1|GLS Torneio|[Gen 9] Custom Game,e|[Gen 9] Doubles Custom Game,e|[Gen 9] OU,e|[Gen 9] VGC 2025 Reg G,e';

function extractSideProtocol(lines, viewerSide) {
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith('|split|')) {
      const splitSide = line.slice('|split|'.length).trim();
      const secretLine = lines[i + 1] ?? '';
      const publicLine = lines[i + 2] ?? '';
      out.push(viewerSide === splitSide ? secretLine : publicLine);
      i += 2;
    } else {
      out.push(line);
    }
  }
  return out;
}

export function normalizeShowdownFormat(rawFormat) {
  const raw = String(rawFormat || '').trim();
  const atIdx = raw.indexOf('@@@');
  const basePart = atIdx >= 0 ? raw.slice(0, atIdx) : raw;
  const rulesPart = atIdx >= 0 ? raw.slice(atIdx + 3) : '';

  const baseCandidate = toID(basePart);
  const baseFmt = baseCandidate ? Dex.formats.get(baseCandidate) : null;
  const baseId =
    baseFmt && baseFmt.exists
      ? baseFmt.id
      : baseCandidate.includes('double')
      ? 'gen9doublescustomgame'
      : 'gen9customgame';

  const cleanedRules = rulesPart
    .split(',')
    .map((rule) => rule.trim())
    .filter(Boolean);

  if (cleanedRules.length === 0) return baseId;

  const fullFormat = `${baseId}@@@${cleanedRules.join(',')}`;
  try {
    Dex.formats.getRuleTable(Dex.formats.get(fullFormat));
    return fullFormat;
  } catch (err) {
    console.warn('[ShowdownLocalServer] Regras customizadas inválidas, usando formato base:', err.message);
    return baseId;
  }
}

export function validateCustomShowdownRules(rawBaseFormat, rawCustomRules) {
  const baseCandidate = toID(String(rawBaseFormat || ''));
  const baseFmt = baseCandidate ? Dex.formats.get(baseCandidate) : null;
  const baseId =
    baseFmt && baseFmt.exists
      ? baseFmt.id
      : baseCandidate.includes('double')
      ? 'gen9doublescustomgame'
      : 'gen9customgame';

  const rawList = Array.isArray(rawCustomRules)
    ? rawCustomRules
    : typeof rawCustomRules === 'string'
    ? rawCustomRules.split(/[,\n]/)
    : [];

  const seen = new Set();
  const cleanedRules = [];
  for (const item of rawList) {
    const trimmed = String(item || '').trim();
    if (!trimmed) continue;
    if (trimmed.length > 80 || /[@|;\r\n]/.test(trimmed)) {
      return {
        ok: false,
        error: `Regra customizada inválida: "${trimmed.slice(0, 40)}". Evite caracteres especiais.`,
      };
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleanedRules.push(trimmed);
    if (cleanedRules.length > 30) {
      return {
        ok: false,
        error: 'Limite máximo de 30 regras customizadas excedido.',
      };
    }
  }

  if (cleanedRules.length === 0) {
    return { ok: true, fullFormat: baseId, rules: [] };
  }

  try {
    for (const rule of cleanedRules) {
      Dex.formats.validateRule(rule, baseFmt || undefined);
    }
    const fullFormat = `${baseId}@@@${cleanedRules.join(',')}`;
    Dex.formats.getRuleTable(Dex.formats.get(fullFormat));
    return { ok: true, fullFormat, rules: cleanedRules };
  } catch (err) {
    return {
      ok: false,
      error: `Regra customizada inválida no Showdown (${err instanceof Error ? err.message : 'erro desconhecido'}).`,
    };
  }
}

export function translateValidationProblemsToPt(problems) {
  if (!Array.isArray(problems) || problems.length === 0) return [];
  const translated = [];
  for (const raw of problems) {
    const msg = String(raw || '').trim();
    if (!msg) continue;
    if (/Species Clause/i.test(msg)) {
      translated.push('Regra de Pokémon duplicado (Species Clause): sua equipe só pode ter um exemplar de cada espécie.');
    } else if (/Item Clause/i.test(msg)) {
      translated.push('Regra de item duplicado (Item Clause): cada Pokémon da equipe precisa segurar um item diferente.');
    } else if (/You must bring at least (\d+) Pok/i.test(msg)) {
      const match = msg.match(/You must bring at least (\d+)/i);
      translated.push(`Sua equipe precisa ter pelo menos ${match?.[1] || 4} Pokémon para este formato.`);
    } else if (/^\(You have more than (?:one|1) (.+)\)$/i.test(msg)) {
      const itemOrMon = msg.match(/^\(You have more than (?:one|1) (.+)\)$/i)?.[1];
      if (itemOrMon) translated.push(`Duplicata encontrada: ${itemOrMon}.`);
    } else {
      translated.push(msg);
    }
  }
  return [...new Set(translated)];
}

export function validateTeamAgainstFormat(pokePasteText, rawFormat) {
  if (!pokePasteText || typeof pokePasteText !== 'string') return [];
  const fullFormat = normalizeShowdownFormat(rawFormat);
  try {
    const sets = Teams.import(pokePasteText);
    if (!sets || !sets.length) return [];
    const validator = new TeamValidator(fullFormat);
    const problems = validator.validateTeam(sets);
    return translateValidationProblemsToPt(problems);
  } catch (err) {
    console.warn('[ShowdownLocalServer] Aviso na validação do time:', err.message);
    return [];
  }
}

export function preparePackedTeamForFormat(packedTeam, fullFormat) {
  if (!packedTeam || typeof packedTeam !== 'string') return '';
  try {
    const sets = Teams.unpack(packedTeam);
    if (!sets || !sets.length) return packedTeam;

    const validator = new TeamValidator(fullFormat);
    validator.validateTeam(sets);

    const ruleTable = Dex.formats.getRuleTable(Dex.formats.get(fullFormat));
    if (ruleTable.adjustLevel) {
      for (const set of sets) {
        set.level = ruleTable.adjustLevel;
      }
    }

    return Teams.pack(sets) || packedTeam;
  } catch {
    return packedTeam;
  }
}

export function packPokePaste(pokePasteText, rawFormat = '') {
  if (!pokePasteText || typeof pokePasteText !== 'string') return '';
  try {
    const imported = Teams.import(pokePasteText);
    if (!imported || !imported.length) return '';
    const packed = Teams.pack(imported) || '';
    if (!packed) return '';
    return rawFormat ? preparePackedTeamForFormat(packed, normalizeShowdownFormat(rawFormat)) : packed;
  } catch {
    return '';
  }
}

export class ShowdownLocalServer {
  constructor({ onBattleCreated, onBattleWin, getFallbackTeamForNick } = {}) {
    this.onBattleCreated = onBattleCreated || null;
    this.onBattleWin = onBattleWin || null;
    this.getFallbackTeamForNick = getFallbackTeamForNick || null;

    this.wss = new WebSocketServer({ noServer: true });
    this.guestSeq = 1000;
    this.roomSeq = 0;

    this.clients = new Set();
    this.clientsByUserId = new Map();
    this.pendingChallenges = new Map();
    this.pendingAccepts = new Map();
    this.rooms = new Map();

    this.cleanupTimer = setInterval(() => this.cleanupStaleState(), 60 * 1000);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  registerExpressRoutes(app) {
    app.get('/showdown/info', (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      return res.json({
        websocket: true,
        origins: ['*:*'],
        cookie_needed: false,
        entropy: Math.floor(Math.random() * 2000000000),
      });
    });
  }

  attachToHttpServer(httpServer) {
    httpServer.on('upgrade', (request, socket, head) => {
      const url = request.url || '';
      const isSockJs = SOCKJS_WS_REGEX.test(url);
      const isRawWs = RAW_WS_REGEX.test(url);

      if (!isSockJs && !isRawWs) {
        return;
      }

      this.wss.handleUpgrade(request, socket, head, (ws) => {
        this.handleConnection(ws, isSockJs);
      });
    });
  }

  handleConnection(ws, isSockJs) {
    const guestNick = `Guest ${++this.guestSeq}`;
    const client = {
      ws,
      isSockJs,
      nick: guestNick,
      userid: toID(guestNick),
      named: false,
      packedTeam: '',
      rooms: new Set(),
      heartbeatTimer: null,
    };

    this.clients.add(client);

    if (isSockJs) {
      if (ws.readyState === ws.OPEN) {
        ws.send('o');
      }
      client.heartbeatTimer = setInterval(() => {
        if (ws.readyState === ws.OPEN) {
          ws.send('h');
        }
      }, 25000);
      if (typeof client.heartbeatTimer.unref === 'function') {
        client.heartbeatTimer.unref();
      }
    }

    const challstr = `4|local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    this.sendToClient(
      client,
      `|challstr|${challstr}\n|updateuser| ${client.nick}|0|1|{}\n${DEFAULT_FORMATS_PACKET}`
    );

    ws.on('message', (rawBuf) => {
      const rawText = rawBuf.toString();
      const frames = this.parseIncomingFrames(rawText, isSockJs);
      for (const frame of frames) {
        if (typeof frame === 'string' && frame.length > 0) {
          this.handleCommand(client, frame);
        }
      }
    });

    ws.on('close', () => {
      this.handleDisconnect(client);
    });

    ws.on('error', () => {
      this.handleDisconnect(client);
    });
  }

  parseIncomingFrames(rawText, isSockJs) {
    if (!isSockJs) return [rawText];
    const trimmed = rawText.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (typeof parsed === 'string') return [parsed];
    } catch {
      // Fallback para texto simples
    }
    return [trimmed];
  }

  sendToClient(client, payload) {
    if (!client || !client.ws || client.ws.readyState !== client.ws.OPEN) return;
    try {
      if (client.isSockJs) {
        client.ws.send(`a${JSON.stringify([payload])}`);
      } else {
        client.ws.send(payload);
      }
    } catch {
      // Ignora erros de socket fechado
    }
  }

  addClientUserIndex(client) {
    if (!client.userid) return;
    let bucket = this.clientsByUserId.get(client.userid);
    if (!bucket) {
      bucket = new Set();
      this.clientsByUserId.set(client.userid, bucket);
    }
    bucket.add(client);
  }

  removeClientUserIndex(client) {
    if (!client.userid) return;
    const bucket = this.clientsByUserId.get(client.userid);
    if (!bucket) return;
    bucket.delete(client);
    if (bucket.size === 0) {
      this.clientsByUserId.delete(client.userid);
    }
  }

  getActiveClientByUserId(userid) {
    const bucket = this.clientsByUserId.get(userid);
    if (!bucket || bucket.size === 0) return null;
    let latest = null;
    for (const c of bucket) {
      if (c.ws && c.ws.readyState === c.ws.OPEN) {
        latest = c;
      }
    }
    return latest;
  }

  handleDisconnect(client) {
    if (!this.clients.has(client)) return;
    this.clients.delete(client);
    if (client.heartbeatTimer) {
      clearInterval(client.heartbeatTimer);
      client.heartbeatTimer = null;
    }
    this.removeClientUserIndex(client);
    for (const roomId of client.rooms) {
      const room = this.rooms.get(roomId);
      if (room) {
        room.clients.delete(client);
      }
    }
    client.rooms.clear();
  }

  handleCommand(client, rawFrame) {
    const pipeIdx = rawFrame.indexOf('|');
    if (pipeIdx < 0) return;

    const roomId = rawFrame.slice(0, pipeIdx).trim();
    const message = rawFrame.slice(pipeIdx + 1).trim();
    if (!message) return;

    if (!roomId) {
      this.handleGlobalCommand(client, message);
    } else {
      this.handleRoomCommand(client, roomId, message);
    }
  }

  handleGlobalCommand(client, message) {
    if (!message.startsWith('/')) return;

    const spaceIdx = message.indexOf(' ');
    const cmd = (spaceIdx >= 0 ? message.slice(1, spaceIdx) : message.slice(1)).toLowerCase();
    const arg = spaceIdx >= 0 ? message.slice(spaceIdx + 1).trim() : '';

    if (cmd === 'trn' || cmd === 'nick') {
      const requestedNick = arg.split(',')[0].trim().slice(0, 18);
      const nextId = toID(requestedNick);
      if (!nextId) return;

      this.removeClientUserIndex(client);
      client.nick = requestedNick;
      client.userid = nextId;
      client.named = true;
      this.addClientUserIndex(client);

      this.sendToClient(client, `|updateuser| ${client.nick}|1|1|{}`);
      this.sendChallengeUpdate(client.userid);
      return;
    }

    if (cmd === 'cmd') {
      const parts = arg.split(/\s+/);
      const subCmd = (parts[0] || '').toLowerCase();
      const subArg = parts.slice(1).join(' ').trim();
      if (subCmd === 'fullformat' && subArg) {
        const room = this.rooms.get(subArg);
        const fullFmt = room ? room.formatId : '';
        this.sendToClient(client, `|queryresponse|fullformat|${JSON.stringify(fullFmt)}`);
      }
      return;
    }

    if (cmd === 'utm' || cmd === 'useteam') {
      client.packedTeam = arg;
      return;
    }

    if (cmd === 'challenge') {
      const commaIdx = arg.indexOf(',');
      const targetId = toID(commaIdx >= 0 ? arg.slice(0, commaIdx) : arg);
      const format = commaIdx >= 0 ? arg.slice(commaIdx + 1).trim() : 'gen9customgame';
      if (!targetId || targetId === client.userid) return;

      // Se já existe uma sala ativa entre esses dois jogadores, apenas re-entra nela
      const existingRoom = this.findActiveBattleBetween(client.userid, targetId);
      if (existingRoom) {
        this.joinBattleRoom(client, existingRoom);
        const targetClient = this.getActiveClientByUserId(targetId);
        if (targetClient && !existingRoom.clients.has(targetClient)) {
          this.joinBattleRoom(targetClient, existingRoom);
        }
        return;
      }

      const pendingAccept = this.pendingAccepts.get(targetId);
      const targetClient = this.getActiveClientByUserId(targetId);
      if (
        pendingAccept &&
        pendingAccept.from === client.userid &&
        Date.now() - pendingAccept.createdAt < 15000 &&
        targetClient
      ) {
        this.pendingAccepts.delete(targetId);
        this.pendingChallenges.delete(client.userid);
        void this.startBattle({
          p1Client: client,
          p2Client: targetClient,
          format,
        });
        return;
      }

      // Se o oponente também desafiou este usuário (ex.: ambos clicaram em Rematch), inicia imediatamente
      const reverseChallenge = this.pendingChallenges.get(targetId);
      if (reverseChallenge && reverseChallenge.to === client.userid && targetClient) {
        this.pendingChallenges.delete(targetId);
        this.pendingChallenges.delete(client.userid);
        this.pendingAccepts.delete(client.userid);
        this.pendingAccepts.delete(targetId);
        this.sendChallengeUpdate(client.userid);
        this.sendChallengeUpdate(targetId);
        void this.startBattle({
          p1Client: targetClient,
          p2Client: client,
          format: reverseChallenge.format || format,
        });
        return;
      }

      this.pendingChallenges.set(client.userid, {
        to: targetId,
        format,
        createdAt: Date.now(),
      });
      this.sendChallengeUpdate(client.userid);
      this.sendChallengeUpdate(targetId);
      return;
    }

    if (cmd === 'accept') {
      const challengerId = toID(arg);
      if (!challengerId || challengerId === client.userid) return;

      const existingRoom = this.findActiveBattleBetween(challengerId, client.userid);
      if (existingRoom) {
        this.joinBattleRoom(client, existingRoom);
        return;
      }

      const challenge = this.pendingChallenges.get(challengerId);
      const challengerClient = this.getActiveClientByUserId(challengerId);

      if (challenge && challenge.to === client.userid && challengerClient) {
        this.pendingChallenges.delete(challengerId);
        this.pendingAccepts.delete(client.userid);
        this.sendChallengeUpdate(challengerId);
        this.sendChallengeUpdate(client.userid);
        void this.startBattle({
          p1Client: challengerClient,
          p2Client: client,
          format: challenge.format,
        });
        return;
      }

      // Guarda intenção de aceite por 15s para evitar corrida se /accept chegar antes do /challenge
      this.pendingAccepts.set(client.userid, {
        from: challengerId,
        createdAt: Date.now(),
      });
      return;
    }

    if (cmd === 'cancelchallenge') {
      const prev = this.pendingChallenges.get(client.userid);
      this.pendingChallenges.delete(client.userid);
      this.sendChallengeUpdate(client.userid);
      if (prev) this.sendChallengeUpdate(prev.to);
      return;
    }

    if (cmd === 'join' || cmd === 'j') {
      const targetRoomId = arg.trim();
      if (!targetRoomId) return;
      const room = this.rooms.get(targetRoomId);
      if (!room) {
        this.sendToClient(
          client,
          `>${targetRoomId}\n|noinit|nonexistent|A sala de batalha não foi encontrada ou já expirou.`
        );
        return;
      }
      this.joinBattleRoom(client, room);
      return;
    }

    if (cmd === 'leave' || cmd === 'part') {
      const targetRoomId = arg.trim();
      const room = this.rooms.get(targetRoomId);
      if (room) {
        room.clients.delete(client);
        client.rooms.delete(targetRoomId);
        this.sendToClient(client, `>${targetRoomId}\n|deinit`);
      }
    }
  }

  sendChallengeUpdate(userid) {
    const client = this.getActiveClientByUserId(userid);
    if (!client) return;

    const challengedFrom = {};
    for (const [fromId, ch] of this.pendingChallenges.entries()) {
      if (ch.to === userid) {
        challengedFrom[fromId] = ch.format;
      }
    }
    const outgoing = this.pendingChallenges.get(userid);
    const challengeTo = outgoing ? { to: outgoing.to, format: outgoing.format } : null;

    this.sendToClient(
      client,
      `|updatechallenges|${JSON.stringify({ challengesFrom: challengedFrom, challengeTo })}`
    );
  }

  findActiveBattleBetween(userA, userB) {
    for (const room of this.rooms.values()) {
      if (room.ended) continue;
      const matchesDirect = room.p1Id === userA && room.p2Id === userB;
      const matchesSwapped = room.p1Id === userB && room.p2Id === userA;
      if (matchesDirect || matchesSwapped) {
        return room;
      }
    }
    return null;
  }

  resolveTeamForClient(client) {
    if (client.packedTeam && client.packedTeam.trim()) {
      return client.packedTeam.trim();
    }
    if (this.getFallbackTeamForNick) {
      const fallback = this.getFallbackTeamForNick(client.userid);
      if (fallback) return fallback;
    }
    return '';
  }

  async startBattle({ p1Client, p2Client, format }) {
    const fullFormatId = normalizeShowdownFormat(format);
    const baseFormatId = fullFormatId.split('@@@')[0];
    const roomId = `battle-${baseFormatId}-${++this.roomSeq}`;

    const p1Team = preparePackedTeamForFormat(this.resolveTeamForClient(p1Client), fullFormatId);
    const p2Team = preparePackedTeamForFormat(this.resolveTeamForClient(p2Client), fullFormatId);

    const stream = new BattleStream();
    const room = {
      roomId,
      formatId: fullFormatId,
      p1Id: p1Client.userid,
      p2Id: p2Client.userid,
      p1Name: p1Client.nick,
      p2Name: p2Client.nick,
      stream,
      clients: new Set([p1Client, p2Client]),
      rawUpdateChunks: [],
      publicLogs: [],
      lastRequest: { p1: null, p2: null },
      rqid: { p1: 0, p2: 0 },
      rematchRequestedBy: new Set(),
      ended: false,
      winner: null,
      createdAt: Date.now(),
      endedAt: 0,
    };

    this.rooms.set(roomId, room);
    p1Client.rooms.add(roomId);
    p2Client.rooms.add(roomId);

    const initHeader =
      `>${roomId}\n` +
      `|init|battle\n` +
      `|title|${room.p1Name} vs. ${room.p2Name}\n` +
      `|j|☆${room.p1Name}\n` +
      `|j|☆${room.p2Name}`;

    this.sendToClient(p1Client, initHeader);
    this.sendToClient(p2Client, initHeader);

    if (this.onBattleCreated) {
      try {
        this.onBattleCreated({
          roomId,
          p1Id: room.p1Id,
          p2Id: room.p2Id,
          p1Name: room.p1Name,
          p2Name: room.p2Name,
          formatId: fullFormatId,
        });
      } catch (err) {
        console.error('[ShowdownLocalServer] Erro em onBattleCreated:', err);
      }
    }

    this.pumpBattleStream(room);

    try {
      await stream.write(
        `>start ${JSON.stringify({ formatid: fullFormatId })}\n` +
          `>player p1 ${JSON.stringify({ name: room.p1Name, team: p1Team })}\n` +
          `>player p2 ${JSON.stringify({ name: room.p2Name, team: p2Team })}`
      );
    } catch (err) {
      console.error(`[ShowdownLocalServer] Erro ao iniciar BattleStream (${roomId}):`, err);
      room.ended = true;
      room.endedAt = Date.now();
      const errPacket = `>${roomId}\n|error|Não foi possível iniciar o simulador para esta partida.`;
      for (const c of room.clients) {
        this.sendToClient(c, errPacket);
      }
    }
  }

  async startPvEBattle({
    p1Nick,
    p2Nick,
    p1TeamPaste,
    p2TeamPaste,
    format,
    aiAgent,
    aiDecisionDelayMs = 550,
    onBattleEnd = null,
  }) {
    let fullFormatId = normalizeShowdownFormat(format);
    if (!fullFormatId.toLowerCase().includes('terastal clause')) {
      fullFormatId += (fullFormatId.includes('@@@') ? ',' : '@@@') + 'Terastal Clause';
    }
    const baseFormatId = fullFormatId.split('@@@')[0];
    const roomId = `battle-${baseFormatId}-pve-${++this.roomSeq}`;

    const safeP1Name = String(p1Nick || 'Treinador').trim() || 'Treinador';
    let safeP2Name = String(p2Nick || 'IA GLS').trim() || 'IA GLS';
    if (toID(safeP1Name) === toID(safeP2Name)) {
      safeP2Name = `${safeP2Name} IA`;
    }

    const p1Packed = packPokePaste(p1TeamPaste || '');
    const p2Packed = packPokePaste(p2TeamPaste || '');
    const p1Team = preparePackedTeamForFormat(p1Packed, fullFormatId);
    const p2Team = preparePackedTeamForFormat(p2Packed, fullFormatId);

    const stream = new BattleStream();
    const room = {
      roomId,
      formatId: fullFormatId,
      p1Id: toID(safeP1Name),
      p2Id: toID(safeP2Name),
      p1Name: safeP1Name,
      p2Name: safeP2Name,
      stream,
      clients: new Set(),
      rawUpdateChunks: [],
      publicLogs: [],
      lastRequest: { p1: null, p2: null },
      rqid: { p1: 0, p2: 0 },
      rematchRequestedBy: new Set(),
      ended: false,
      winner: null,
      createdAt: Date.now(),
      endedAt: 0,
      pve: {
        aiAgent,
        aiDecisionDelayMs: Math.max(0, Number(aiDecisionDelayMs) || 0),
        onBattleEnd,
        pendingAiTimer: null,
        lastHandledRqid: 0,
        endNotified: false,
      },
    };

    this.rooms.set(roomId, room);
    this.pumpBattleStream(room);

    try {
      await stream.write(
        `>start ${JSON.stringify({ formatid: fullFormatId })}\n` +
          `>player p1 ${JSON.stringify({ name: room.p1Name, team: p1Team })}\n` +
          `>player p2 ${JSON.stringify({ name: room.p2Name, team: p2Team })}`
      );
    } catch (err) {
      console.error(`[ShowdownLocalServer] Erro ao iniciar BattleStream PvE (${roomId}):`, err);
      room.ended = true;
      room.endedAt = Date.now();
      throw err;
    }

    return {
      roomId,
      formatId: fullFormatId,
      p1Id: room.p1Id,
      p2Id: room.p2Id,
      p1Name: room.p1Name,
      p2Name: room.p2Name,
    };
  }

  forfeitBattleRoom(roomId, sideOrUserid) {
    const room = this.rooms.get(roomId);
    if (!room || room.ended) return false;

    let side = null;
    if (sideOrUserid === 'p1' || sideOrUserid === 'p2') {
      side = sideOrUserid;
    } else if (typeof sideOrUserid === 'string' && sideOrUserid) {
      const cleanTarget = toID(sideOrUserid);
      if (cleanTarget === room.p1Id || cleanTarget === toID(room.p1Name)) {
        side = 'p1';
      } else if (cleanTarget === room.p2Id || cleanTarget === toID(room.p2Name)) {
        side = 'p2';
      }
    }

    if (!side) return false;

    if (room.pve?.pendingAiTimer) {
      clearTimeout(room.pve.pendingAiTimer);
      room.pve.pendingAiTimer = null;
    }

    const forfeiterName = side === 'p1' ? room.p1Name : room.p2Name;
    const winnerName = side === 'p1' ? room.p2Name : room.p1Name;

    room.ended = true;
    room.endedAt = Date.now();
    room.winner = winnerName;

    const noticeLines = [
      `|-message|${forfeiterName} desistiu da partida.`,
      `|win|${winnerName}`,
    ];
    room.publicLogs.push(...noticeLines);
    for (const line of noticeLines) {
      for (const c of room.clients) {
        this.sendToClient(c, `>${room.roomId}\n${line}`);
      }
    }

    try {
      void Promise.resolve(room.stream.write(`>forcelose ${side}`)).catch(() => {});
    } catch (_) {}

    if (room.pve?.onBattleEnd && !room.pve.endNotified) {
      room.pve.endNotified = true;
      void Promise.resolve(
        room.pve.onBattleEnd({
          roomId: room.roomId,
          winnerName,
          p1Id: room.p1Id,
          p2Id: room.p2Id,
          turns: room.pve.aiAgent?.tracker?.turn || 1,
          p1Remaining: 0,
          p2Remaining: room.pve.aiAgent?.tracker?.countRemaining('p2') ?? 0,
          logs: room.publicLogs,
        })
      ).catch(() => {});
    } else if (this.onBattleWin) {
      void Promise.resolve(
        this.onBattleWin({
          roomId: room.roomId,
          winnerName,
          p1Id: room.p1Id,
          p2Id: room.p2Id,
          logs: room.publicLogs,
        })
      ).catch(() => {});
    }

    return true;
  }

  forfeitPvERoom(roomId) {
    return this.forfeitBattleRoom(roomId, 'p1');
  }

  schedulePvEAiDecision(room, parsedRequest) {
    if (!room?.pve?.aiAgent || room.ended || !parsedRequest || parsedRequest.wait) return;

    const reqId = Number(parsedRequest.rqid) || 0;
    if (reqId > 0 && reqId === room.pve.lastHandledRqid) return;
    room.pve.lastHandledRqid = reqId;

    if (room.pve.pendingAiTimer) {
      clearTimeout(room.pve.pendingAiTimer);
      room.pve.pendingAiTimer = null;
    }

    const executeDecision = () => {
      room.pve.pendingAiTimer = null;
      if (room.ended) return;
      let choice = 'default';
      try {
        const computed = room.pve.aiAgent.chooseAction(parsedRequest);
        if (typeof computed === 'string' && computed.trim()) {
          choice = computed.trim();
        }
      } catch (err) {
        console.error(`[ShowdownLocalServer] Erro na IA PvE (${room.roomId}):`, err);
        choice = 'default';
      }
      try {
        void Promise.resolve(room.stream.write(`>p2 ${choice}`)).catch(() => {});
      } catch {
        // Ignora escrita após encerramento do stream
      }
    };

    const delayMs = parsedRequest.teamPreview
      ? Math.min(180, room.pve.aiDecisionDelayMs)
      : room.pve.aiDecisionDelayMs;

    if (delayMs <= 0) {
      queueMicrotask(executeDecision);
    } else {
      room.pve.pendingAiTimer = setTimeout(executeDecision, delayMs);
    }
  }

  pumpBattleStream(room) {
    (async () => {
      try {
        for await (const chunk of room.stream) {
          const firstNl = chunk.indexOf('\n');
          const chunkType = firstNl >= 0 ? chunk.slice(0, firstNl).trim() : chunk.trim();
          const rest = firstNl >= 0 ? chunk.slice(firstNl + 1) : '';

          if (chunkType === 'sideupdate') {
            const sideNl = rest.indexOf('\n');
            if (sideNl < 0) continue;
            const side = rest.slice(0, sideNl).trim();
            let payload = rest.slice(sideNl + 1);

            let parsedRequest = null;
            if (payload.startsWith('|request|')) {
              const rawJson = payload.slice('|request|'.length).trim();
              if (rawJson) {
                try {
                  const parsed = JSON.parse(rawJson);
                  if (parsed && typeof parsed === 'object') {
                    room.rqid[side] = (room.rqid[side] || 0) + 1;
                    if (!parsed.rqid) parsed.rqid = room.rqid[side];
                    if (room.pve) {
                      if (Array.isArray(parsed.active)) {
                        for (const act of parsed.active) {
                          if (act && typeof act === 'object') {
                            delete act.canTerastallize;
                            delete act.canTerastall;
                          }
                        }
                      }
                      if (parsed.side && Array.isArray(parsed.side.pokemon)) {
                        for (const pk of parsed.side.pokemon) {
                          if (pk && typeof pk === 'object') {
                            delete pk.canTerastallize;
                            delete pk.canTerastall;
                            delete pk.teraType;
                          }
                        }
                      }
                    }
                    parsedRequest = parsed;
                    payload = `|request|${JSON.stringify(parsed)}`;
                  }
                } catch {
                  // Mantém payload original
                }
              }
              room.lastRequest[side] = payload;
            }

            if (side === 'p2' && room.pve?.aiAgent && !room.ended) {
              if (parsedRequest && !parsedRequest.wait) {
                this.schedulePvEAiDecision(room, parsedRequest);
              } else if (payload.startsWith('|error|[Invalid choice]')) {
                try {
                  void Promise.resolve(room.stream.write('>p2 default')).catch(() => {});
                } catch {
                  // Ignora escrita após encerramento do stream
                }
              }
            }

            const targetUserId = side === 'p1' ? room.p1Id : side === 'p2' ? room.p2Id : '';
            if (targetUserId) {
              for (const c of room.clients) {
                if (c.userid === targetUserId) {
                  this.sendToClient(c, `>${room.roomId}\n${payload}`);
                }
              }
            }
            continue;
          }

          if (chunkType === 'update') {
            const lines = rest.split('\n');
            room.rawUpdateChunks.push(lines);

            const spectatorLines = extractSideProtocol(lines, 'spectator');
            room.publicLogs.push(...spectatorLines);

            if (room.pve?.aiAgent) {
              try {
                room.pve.aiAgent.observeProtocol(spectatorLines);
              } catch (err) {
                console.error(`[ShowdownLocalServer] Erro ao observar protocolo PvE (${room.roomId}):`, err);
              }
            }

            const p1Payload = `>${room.roomId}\n${extractSideProtocol(lines, 'p1').join('\n')}`;
            const p2Payload = `>${room.roomId}\n${extractSideProtocol(lines, 'p2').join('\n')}`;
            const specPayload = `>${room.roomId}\n${spectatorLines.join('\n')}`;

            for (const c of room.clients) {
              if (c.userid === room.p1Id) {
                this.sendToClient(c, p1Payload);
              } else if (c.userid === room.p2Id) {
                this.sendToClient(c, p2Payload);
              } else {
                this.sendToClient(c, specPayload);
              }
            }

            if (!room.ended) {
              for (const line of spectatorLines) {
                if (line.startsWith('|win|')) {
                  room.ended = true;
                  room.endedAt = Date.now();
                  room.winner = line.slice('|win|'.length).trim();
                  if (room.pve?.pendingAiTimer) {
                    clearTimeout(room.pve.pendingAiTimer);
                    room.pve.pendingAiTimer = null;
                  }
                  if (room.pve?.onBattleEnd && !room.pve.endNotified) {
                    room.pve.endNotified = true;
                    void Promise.resolve(
                      room.pve.onBattleEnd({
                        roomId: room.roomId,
                        winnerName: room.winner,
                        p1Id: room.p1Id,
                        p2Id: room.p2Id,
                        turns: room.pve.aiAgent?.tracker?.turn || 1,
                        p1Remaining: room.pve.aiAgent?.tracker?.countRemaining('p1') ?? 0,
                        p2Remaining: room.pve.aiAgent?.tracker?.countRemaining('p2') ?? 0,
                        logs: room.publicLogs,
                      })
                    ).catch((err) => {
                      console.error('[ShowdownLocalServer] Erro em onBattleEnd PvE:', err);
                    });
                  } else if (this.onBattleWin) {
                    void Promise.resolve(
                      this.onBattleWin({
                        roomId: room.roomId,
                        winnerName: room.winner,
                        p1Id: room.p1Id,
                        p2Id: room.p2Id,
                        logs: room.publicLogs,
                      })
                    ).catch((err) => {
                      console.error('[ShowdownLocalServer] Erro em onBattleWin:', err);
                    });
                  }
                  break;
                }
                if (line === '|tie') {
                  room.ended = true;
                  room.endedAt = Date.now();
                  if (room.pve?.pendingAiTimer) {
                    clearTimeout(room.pve.pendingAiTimer);
                    room.pve.pendingAiTimer = null;
                  }
                  if (room.pve?.onBattleEnd && !room.pve.endNotified) {
                    room.pve.endNotified = true;
                    void Promise.resolve(
                      room.pve.onBattleEnd({
                        roomId: room.roomId,
                        winnerName: null,
                        p1Id: room.p1Id,
                        p2Id: room.p2Id,
                        turns: room.pve.aiAgent?.tracker?.turn || 1,
                        p1Remaining: room.pve.aiAgent?.tracker?.countRemaining('p1') ?? 0,
                        p2Remaining: room.pve.aiAgent?.tracker?.countRemaining('p2') ?? 0,
                        logs: room.publicLogs,
                      })
                    ).catch(() => {});
                  }
                  break;
                }
              }
            }
            continue;
          }

          if (chunkType === 'end') {
            room.ended = true;
            if (!room.endedAt) room.endedAt = Date.now();
          }
        }
      } catch (err) {
        console.error(`[ShowdownLocalServer] Erro no stream da sala ${room.roomId}:`, err);
      } finally {
        room.ended = true;
        if (room.pve?.pendingAiTimer) {
          clearTimeout(room.pve.pendingAiTimer);
          room.pve.pendingAiTimer = null;
        }
        if (!room.endedAt) room.endedAt = Date.now();
      }
    })();
  }

  joinBattleRoom(client, room) {
    room.clients.add(client);
    client.rooms.add(room.roomId);

    const viewerSide =
      client.userid === room.p1Id
        ? 'p1'
        : client.userid === room.p2Id
        ? 'p2'
        : 'spectator';

    const lines = [
      '|init|battle',
      `|title|${room.p1Name} vs. ${room.p2Name}`,
      `|j|☆${room.p1Name}`,
      `|j|☆${room.p2Name}`,
    ];

    for (const rawChunkLines of room.rawUpdateChunks) {
      lines.push(...extractSideProtocol(rawChunkLines, viewerSide));
    }

    this.sendToClient(client, `>${room.roomId}\n${lines.join('\n')}`);

    if ((viewerSide === 'p1' || viewerSide === 'p2') && room.lastRequest[viewerSide] && !room.ended) {
      this.sendToClient(client, `>${room.roomId}\n${room.lastRequest[viewerSide]}`);
    }
  }

  handleRoomCommand(client, roomId, message) {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const clientId = toID(client.userid || client.nick);
    const side =
      clientId && (clientId === room.p1Id || clientId === toID(room.p1Name))
        ? 'p1'
        : clientId && (clientId === room.p2Id || clientId === toID(room.p2Name))
        ? 'p2'
        : null;

    if (message.startsWith('/')) {
      const spaceIdx = message.indexOf(' ');
      const cmd = (spaceIdx >= 0 ? message.slice(1, spaceIdx) : message.slice(1)).toLowerCase();
      const rawArg = spaceIdx >= 0 ? message.slice(spaceIdx + 1).trim() : '';
      let cleanArg = rawArg.split('|')[0].trim();

      if (cmd === 'leave' || cmd === 'part' || cmd === 'leavebattle') {
        room.clients.delete(client);
        client.rooms.delete(roomId);
        this.sendToClient(client, `>${roomId}\n|deinit`);
        return;
      }

      if (cmd === 'timer') {
        this.sendToClient(client, `>${roomId}\n|inactiveoff|Timer gerenciado pelo campeonato GLS.`);
        return;
      }

      if (cmd === 'utm' || cmd === 'useteam') {
        client.packedTeam = rawArg;
        return;
      }

      if (cmd === 'rematch') {
        if (!side) return;
        const opponentId = side === 'p1' ? room.p2Id : room.p1Id;
        const activeRoom = this.findActiveBattleBetween(room.p1Id, room.p2Id);
        if (activeRoom && activeRoom.roomId !== room.roomId) {
          this.joinBattleRoom(client, activeRoom);
          return;
        }

        if (!room.rematchRequestedBy) {
          room.rematchRequestedBy = new Set();
        }
        const alreadyRequested = room.rematchRequestedBy.has(client.userid);
        room.rematchRequestedBy.add(client.userid);

        const oppClient = this.getActiveClientByUserId(opponentId);
        if (!oppClient) {
          this.sendToClient(
            client,
            `>${roomId}\n|c|~|O oponente saiu da arena e não está conectado para revanche.`
          );
          return;
        }

        if (room.rematchRequestedBy.has(room.p1Id) && room.rematchRequestedBy.has(room.p2Id)) {
          room.rematchRequestedBy.clear();
          const p1Client = side === 'p1' ? client : oppClient;
          const p2Client = side === 'p1' ? oppClient : client;
          void this.startBattle({
            p1Client,
            p2Client,
            format: room.formatId,
          });
          return;
        }

        if (!alreadyRequested) {
          const noticeLine = `|c|~|${client.nick} pediu revanche! Clique em Rematch para jogar novamente.`;
          room.publicLogs.push(noticeLine);
          for (const c of room.clients) {
            this.sendToClient(c, `>${roomId}\n${noticeLine}`);
          }
        }
        return;
      }

      if (!side || room.ended) return;

      if (room.pve && cleanArg) {
        cleanArg = cleanArg.replace(/\bterastallize\b|\bterastal\b/gi, '').trim();
      }

      if (cmd === 'choose' && cleanArg) {
        if (cleanArg === 'forfeit') {
          this.forfeitBattleRoom(room.roomId, side);
          return;
        }
        void room.stream.write(`>${side} ${cleanArg}`);
        return;
      }
      if (cmd === 'team' && cleanArg) {
        void room.stream.write(`>${side} team ${cleanArg}`);
        return;
      }
      if (cmd === 'move' && cleanArg) {
        void room.stream.write(`>${side} move ${cleanArg}`);
        return;
      }
      if (cmd === 'switch' && cleanArg) {
        void room.stream.write(`>${side} switch ${cleanArg}`);
        return;
      }
      if (cmd === 'shift' || cmd === 'pass' || cmd === 'default' || cmd === 'undo') {
        void room.stream.write(`>${side} ${cmd}`);
        return;
      }
      if (
        cmd === 'forfeit' ||
        cmd === 'surrender' ||
        cmd === 'concede' ||
        cmd === 'ff'
      ) {
        this.forfeitBattleRoom(room.roomId, side);
        return;
      }
      return;
    }

    // Chat dentro da sala de batalha
    const chatText = message.replace(/[\r\n]+/g, ' ').slice(0, 300).trim();
    if (!chatText) return;
    const chatLine = `|c| ${client.nick}|${chatText}`;
    room.publicLogs.push(chatLine);
    const packet = `>${roomId}\n${chatLine}`;
    for (const c of room.clients) {
      this.sendToClient(c, packet);
    }
  }

  cleanupStaleState() {
    const now = Date.now();
    for (const [k, ch] of this.pendingChallenges.entries()) {
      if (now - ch.createdAt > 120 * 1000) this.pendingChallenges.delete(k);
    }
    for (const [k, acc] of this.pendingAccepts.entries()) {
      if (now - acc.createdAt > 60 * 1000) this.pendingAccepts.delete(k);
    }
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.ended && room.endedAt && now - room.endedAt > 30 * 60 * 1000) {
        this.rooms.delete(roomId);
      } else if (!room.ended && room.clients.size === 0 && now - room.createdAt > 60 * 60 * 1000) {
        this.rooms.delete(roomId);
      }
    }
  }
}

export function createShowdownLocalServer(options) {
  return new ShowdownLocalServer(options);
}
