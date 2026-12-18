import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  applyOrganizerRegulationUpdate,
  cancelOpenPokemonVotes,
  cancelPokemonVote,
  castPokemonVote,
  clearPokemonVoteHistory,
  deletePokemonVote,
  hasInvalidPokemonVoteTeams,
  mergeTournamentVotes,
  proposePokemonVote,
} from './tournamentPokemonVotes.js';
import { propagateTopCutBracket, ShowdownBridge } from './showdownBridge.js';
import { createShowdownLocalServer } from './showdownLocalServer.js';
import { kickTournamentParticipant } from './tournamentKick.js';
import { UserPresenceTracker } from './userPresence.js';
import { PvEManager } from './pve/pveManager.js';
import { getTodayDateKey } from './pve/pveCatalog.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = path.join(__dirname, '..', 'dist');

const DEMO_USER_ID = 'demo-trainer-001';
const DEMO_USERNAME = 'treinador';
const DEMO_PASSWORD = '1234';
const DEMO_RIVAL_CYNTHIA_ID = 'demo-trainer-cynthia';
const DEMO_RIVAL_RED_ID = 'demo-trainer-red';

process.on('uncaughtException', (err) => {
  console.error('[Process] Exceção não capturada (mantendo servidor ativo):', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Process] Promise rejeitada sem tratamento:', reason);
});

let pool = null;

if (DATABASE_URL) {
  try {
    const isLocal =
      DATABASE_URL.includes('localhost') ||
      DATABASE_URL.includes('127.0.0.1') ||
      DATABASE_URL.includes('sslmode=disable');

    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 4,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
    });

    pool.on('error', (err) => {
      console.error('Erro inesperado no pool PostgreSQL:', err);
    });
  } catch (err) {
    console.warn('[AI Studio] PostgreSQL não conectado — usando fallback local db.json:', err.message);
    pool = null;
  }
}

function hashPasswordServer(password, salt) {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${password}`, 'utf8')
    .digest('hex');
}

function generateSaltServer() {
  return crypto.randomBytes(16).toString('hex');
}

function buildConversationId(userAId, userBId) {
  return [userAId, userBId].sort().join('__');
}

function createInitialSeedData() {
  const now = new Date().toISOString();
  const seeds = [
    { id: DEMO_USER_ID, username: DEMO_USERNAME, password: DEMO_PASSWORD },
    { id: DEMO_RIVAL_CYNTHIA_ID, username: 'cynthia', password: DEMO_PASSWORD },
    { id: DEMO_RIVAL_RED_ID, username: 'red', password: DEMO_PASSWORD },
  ];

  const users = seeds.map((s) => {
    const salt = generateSaltServer();
    return {
      id: s.id,
      username: s.username,
      normalizedUsername: s.username.toLowerCase(),
      passwordHash: hashPasswordServer(s.password, salt),
      salt,
      createdAt: now,
    };
  });

  const friendships = [
    {
      id: 'seed-friend-cynthia',
      requesterId: DEMO_RIVAL_CYNTHIA_ID,
      requesterUsername: 'cynthia',
      addresseeId: DEMO_USER_ID,
      addresseeUsername: DEMO_USERNAME,
      status: 'accepted',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'seed-friend-red',
      requesterId: DEMO_RIVAL_RED_ID,
      requesterUsername: 'red',
      addresseeId: DEMO_USER_ID,
      addresseeUsername: DEMO_USERNAME,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const messages = [
    {
      id: 'seed-msg-1',
      conversationId: buildConversationId(DEMO_USER_ID, DEMO_RIVAL_CYNTHIA_ID),
      senderId: DEMO_RIVAL_CYNTHIA_ID,
      senderUsername: 'cynthia',
      recipientId: DEMO_USER_ID,
      text: 'Olá! Bem-vindo ao chat de treinadores. Você pode me enviar mensagens, compartilhar regulações ou convites de campeonato por aqui!',
      createdAt: now,
      readAt: null,
    },
  ];

  const todayKey = getTodayDateKey();
  const pveProfiles = {
    [DEMO_RIVAL_CYNTHIA_ID]: {
      userId: DEMO_RIVAL_CYNTHIA_ID,
      currentStreak: 3,
      bestStreak: 5,
      lastDailyWinDate: todayKey,
      unlockedTowerFloor: 7,
      bestTowerFloor: 6,
      totalWins: 11,
      totalBattles: 14,
      updatedAt: now,
    },
  };
  const pveDailyEntries = {
    [`${DEMO_RIVAL_CYNTHIA_ID}__${todayKey}`]: {
      userId: DEMO_RIVAL_CYNTHIA_ID,
      dateKey: todayKey,
      attemptsUsed: 1,
      completed: true,
      bestScore: 2140,
      bestBreakdown: {
        total: 2140,
        baseWinPoints: 1000,
        remainingBonus: 450,
        turnEfficiencyBonus: 288,
        ownTeamBonus: 261,
        difficultyBonus: 81,
        streakBonus: 60,
      },
      bestTeamSource: 'own',
      bestTurns: 9,
      bestRemainingPokemon: 3,
      updatedAt: now,
    },
  };

  return {
    users,
    friendships,
    messages,
    tournaments: [],
    deletedTournamentIds: [],
    accountSessions: [],
    accountData: {},
    pveProfiles,
    pveDailyEntries,
  };
}

function toPublicUser(u, isOnline = false) {
  return {
    id: u.id,
    username: u.username,
    normalizedUsername: u.normalizedUsername || u.username.toLowerCase(),
    passwordHash: '',
    salt: '',
    createdAt: u.createdAt,
    isOnline: Boolean(isOnline),
  };
}

// ==========================================
// CAMADA DE ARMAZENAMENTO LOCAL (FALLBACK JSON)
// ==========================================
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadLocalDatabase() {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialSeedData();
    saveLocalDatabase(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      tournaments: Array.isArray(parsed.tournaments) ? parsed.tournaments : [],
      deletedTournamentIds: Array.isArray(parsed.deletedTournamentIds) ? parsed.deletedTournamentIds : [],
      accountSessions: Array.isArray(parsed.accountSessions) ? parsed.accountSessions : [],
      accountData: parsed.accountData && typeof parsed.accountData === 'object' ? parsed.accountData : {},
      pveProfiles: parsed.pveProfiles && typeof parsed.pveProfiles === 'object' ? parsed.pveProfiles : {},
      pveDailyEntries: parsed.pveDailyEntries && typeof parsed.pveDailyEntries === 'object' ? parsed.pveDailyEntries : {},
    };
  } catch (err) {
    console.error('Erro ao ler db.json, recriando banco local:', err);
    const initial = createInitialSeedData();
    saveLocalDatabase(initial);
    return initial;
  }
}

function saveLocalDatabase(db) {
  ensureDataDir();
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

// ==========================================
// INICIALIZAÇÃO POSTGRESQL (NEON / SUPABASE)
// ==========================================
async function initPostgresDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS gls_users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      normalized_username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS gls_friendships (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      requester_username TEXT NOT NULL,
      addressee_id TEXT NOT NULL,
      addressee_username TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS gls_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      sender_username TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      attachment JSONB NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      read_at TIMESTAMPTZ NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS gls_tournaments (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS gls_deleted_tournaments (
      id TEXT PRIMARY KEY,
      deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS gls_account_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gls_account_data (
      user_id TEXT PRIMARY KEY,
      revision INTEGER NOT NULL,
      data JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gls_pve_profiles (
      user_id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS gls_pve_daily_entries (
      user_id TEXT NOT NULL,
      date_key TEXT NOT NULL,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, date_key)
    );
  `);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM gls_users');
  if (rows[0].total === 0) {
    const seed = createInitialSeedData();

    for (const u of seed.users) {
      await pool.query(
        `INSERT INTO gls_users (id, username, normalized_username, password_hash, salt, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [u.id, u.username, u.normalizedUsername, u.passwordHash, u.salt, u.createdAt]
      );
    }

    for (const f of seed.friendships) {
      await pool.query(
        `INSERT INTO gls_friendships (id, requester_id, requester_username, addressee_id, addressee_username, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO NOTHING`,
        [
          f.id,
          f.requesterId,
          f.requesterUsername,
          f.addresseeId,
          f.addresseeUsername,
          f.status,
          f.createdAt,
          f.updatedAt,
        ]
      );
    }

    for (const m of seed.messages) {
      await pool.query(
        `INSERT INTO gls_messages (id, conversation_id, sender_id, sender_username, recipient_id, text, attachment, created_at, read_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          m.id,
          m.conversationId,
          m.senderId,
          m.senderUsername,
          m.recipientId,
          m.text,
          m.attachment ? JSON.stringify(m.attachment) : null,
          m.createdAt,
          m.readAt,
        ]
      );
    }
  }
}

function mapPgFriendship(row) {
  return {
    id: row.id,
    requesterId: row.requester_id,
    requesterUsername: row.requester_username,
    addresseeId: row.addressee_id,
    addresseeUsername: row.addressee_username,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapPgMessage(row) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    senderUsername: row.sender_username,
    recipientId: row.recipient_id,
    text: row.text || '',
    ...(row.attachment ? { attachment: row.attachment } : {}),
    createdAt: new Date(row.created_at).toISOString(),
    readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
  };
}

const app = express();
const presenceTracker = new UserPresenceTracker();
app.use(cors());

app.get(['/healthz', '/api/health'], (_req, res) => {
  const mem = process.memoryUsage();
  res.status(200).json({
    ok: true,
    status: 'up',
    rssMB: Math.round(mem.rss / 1024 / 1024),
    heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
    showdownMode: 'official-smogon (sim3.psim.us)',
    showdownBridgeConnected: Boolean(showdownBridge?.connected),
  });
});

app.use(express.json({ limit: '10mb' }));

async function createAccountToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  if (pool) {
    await pool.query('INSERT INTO gls_account_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [tokenHash, userId, expiresAt]);
  } else {
    const db = loadLocalDatabase();
    db.accountSessions = db.accountSessions.filter((session) => session.expiresAt > new Date().toISOString());
    db.accountSessions.push({ tokenHash, userId, expiresAt });
    saveLocalDatabase(db);
  }
  return token;
}

async function accountUser(req) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.get('Authorization') || '');
  if (!match) return null;
  const hash = crypto.createHash('sha256').update(match[1]).digest('hex');
  if (pool) {
    const { rows } = await pool.query('SELECT user_id FROM gls_account_sessions WHERE token_hash = $1 AND expires_at > NOW()', [hash]);
    return rows[0]?.user_id ?? null;
  }
  const session = loadLocalDatabase().accountSessions.find((item) => item.tokenHash === hash && item.expiresAt > new Date().toISOString());
  return session?.userId ?? null;
}

app.delete('/api/account-session', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    const token = req.get('Authorization').slice('Bearer '.length);
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    if (pool) {
      await pool.query('DELETE FROM gls_account_sessions WHERE token_hash = $1', [hash]);
    } else {
      const db = loadLocalDatabase();
      db.accountSessions = db.accountSessions.filter((session) => session.tokenHash !== hash);
      saveLocalDatabase(db);
    }
    presenceTracker.markOffline(userId);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao encerrar sessão da conta:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao encerrar sessão da conta.' });
  }
});

app.post('/api/presence/heartbeat', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    presenceTracker.markOnline(userId);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, userId, onlineUserIds: presenceTracker.getOnlineUserIds() });
  } catch (err) {
    console.error('Erro em POST /api/presence/heartbeat:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao atualizar presença.' });
  }
});

app.post('/api/presence/offline', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    presenceTracker.markOffline(userId);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em POST /api/presence/offline:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao encerrar presença.' });
  }
});

app.get('/api/account-data', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para sincronizar seus dados.' });
    presenceTracker.markOnline(userId);
    if (pool) {
      const { rows } = await pool.query('SELECT revision, data FROM gls_account_data WHERE user_id = $1', [userId]);
      return res.json({ ok: true, revision: rows[0]?.revision ?? 0, data: rows[0]?.data ?? { teams: {}, regulations: {} } });
    }
    const saved = loadLocalDatabase().accountData[userId];
    return res.json({ ok: true, revision: saved?.revision ?? 0, data: saved?.data ?? { teams: {}, regulations: {} } });
  } catch (err) {
    console.error('Erro ao carregar dados da conta:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao carregar dados da conta.' });
  }
});

app.put('/api/account-data', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para sincronizar seus dados.' });
    presenceTracker.markOnline(userId);
    const { revision, data } = req.body ?? {};
    if (!Number.isSafeInteger(revision) || revision < 0 || !data || typeof data !== 'object' ||
        !data.teams || typeof data.teams !== 'object' || Array.isArray(data.teams) ||
        !data.regulations || typeof data.regulations !== 'object' || Array.isArray(data.regulations)) {
      return res.status(400).json({ ok: false, error: 'Dados da conta inválidos.' });
    }
    for (const entries of [data.teams, data.regulations]) {
      for (const [id, value] of Object.entries(entries)) {
        if (value !== null && (!value || typeof value !== 'object' || Array.isArray(value) || value.id !== id || value.ownerUserId !== userId)) {
          return res.status(400).json({ ok: false, error: 'Dados da conta inválidos.' });
        }
      }
    }
    if (pool) {
      const { rows } = await pool.query(
        `INSERT INTO gls_account_data (user_id, revision, data)
         SELECT $1, 1, $3::jsonb WHERE $2 = 0
         ON CONFLICT (user_id) DO UPDATE SET revision = gls_account_data.revision + 1, data = EXCLUDED.data
         WHERE gls_account_data.revision = $2
         RETURNING revision`,
        [userId, revision, JSON.stringify(data)]
      );
      // Existing records need an UPDATE because the INSERT's SELECT is empty for nonzero revisions.
      if (revision !== 0) {
        const updated = await pool.query(
          'UPDATE gls_account_data SET revision = revision + 1, data = $3::jsonb WHERE user_id = $1 AND revision = $2 RETURNING revision',
          [userId, revision, JSON.stringify(data)]
        );
        if (!updated.rows.length) return res.status(409).json({ ok: false, error: 'Dados alterados em outro dispositivo.' });
        return res.json({ ok: true, revision: updated.rows[0].revision });
      }
      if (!rows.length) return res.status(409).json({ ok: false, error: 'Dados alterados em outro dispositivo.' });
      return res.json({ ok: true, revision: rows[0].revision });
    }
    const db = loadLocalDatabase();
    const current = db.accountData[userId];
    if ((current?.revision ?? 0) !== revision) return res.status(409).json({ ok: false, error: 'Dados alterados em outro dispositivo.' });
    db.accountData[userId] = { revision: revision + 1, data };
    saveLocalDatabase(db);
    return res.json({ ok: true, revision: revision + 1 });
  } catch (err) {
    console.error('Erro ao salvar dados da conta:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao salvar dados da conta.' });
  }
});

// ==========================================
// HEALTH CHECK
// ==========================================
app.get('/api/health', async (_req, res) => {
  if (pool) {
    try {
      await pool.query('SELECT 1');
      return res.json({
        ok: true,
        status: 'online',
        storage: 'postgres',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        status: 'db_error',
        storage: 'postgres',
        error: err.message,
      });
    }
  }

  return res.json({
    ok: true,
    status: 'online',
    storage: 'local-json',
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// USUÁRIOS & AUTENTICAÇÃO
// ==========================================
app.get('/api/users', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (callerId) {
      presenceTracker.markOnline(callerId);
    }
    res.setHeader('Cache-Control', 'no-store');
    const onlineUserIds = presenceTracker.getOnlineUserIds();
    const onlineSet = new Set(onlineUserIds);

    if (pool) {
      const { rows } = await pool.query(
        'SELECT id, username, normalized_username, created_at FROM gls_users ORDER BY username ASC'
      );
      const users = rows.map((r) => ({
        id: r.id,
        username: r.username,
        normalizedUsername: r.normalized_username,
        passwordHash: '',
        salt: '',
        createdAt: new Date(r.created_at).toISOString(),
        isOnline: onlineSet.has(r.id),
      }));
      return res.json({ ok: true, users, onlineUserIds });
    }

    const db = loadLocalDatabase();
    const publicUsers = db.users
      .map((u) => toPublicUser(u, onlineSet.has(u.id)))
      .sort((a, b) => a.username.localeCompare(b.username));
    return res.json({ ok: true, users: publicUsers, onlineUserIds });
  } catch (err) {
    console.error('Erro em GET /api/users:', err);
    return res.status(500).json({ ok: false, error: 'Erro interno ao buscar usuários.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    const trimmed = typeof username === 'string' ? username.trim() : '';
    const normalized = trimmed.toLowerCase();

    if (trimmed.length < 3) {
      return res.status(400).json({
        ok: false,
        error: 'O nome de usuário deve ter pelo menos 3 caracteres.',
      });
    }

    if (!/^[a-zA-Z0-9_.-]+$/.test(trimmed)) {
      return res.status(400).json({
        ok: false,
        error: 'Use apenas letras, números, ponto, hífen ou underline no nome de usuário.',
      });
    }

    if (typeof password !== 'string' || password.length < 4) {
      return res.status(400).json({
        ok: false,
        error: 'A senha deve ter pelo menos 4 caracteres.',
      });
    }

    const salt = generateSaltServer();
    const passwordHash = hashPasswordServer(password, salt);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    if (pool) {
      const existing = await pool.query(
        'SELECT id FROM gls_users WHERE normalized_username = $1 LIMIT 1',
        [normalized]
      );
      if (existing.rows.length > 0) {
        return res.status(409).json({
          ok: false,
          error: 'Este nome de usuário já está em uso.',
        });
      }

      await pool.query(
        `INSERT INTO gls_users (id, username, normalized_username, password_hash, salt, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, trimmed, normalized, passwordHash, salt, createdAt]
      );

      const token = await createAccountToken(id);
      presenceTracker.markOnline(id);

      return res.status(201).json({
        ok: true,
        session: { userId: id, username: trimmed, token },
        user: {
          id,
          username: trimmed,
          normalizedUsername: normalized,
          passwordHash: '',
          salt: '',
          createdAt,
          isOnline: true,
        },
      });
    }

    const db = loadLocalDatabase();
    if (db.users.some((u) => (u.normalizedUsername || u.username.toLowerCase()) === normalized)) {
      return res.status(409).json({
        ok: false,
        error: 'Este nome de usuário já está em uso.',
      });
    }

    const newUser = {
      id,
      username: trimmed,
      normalizedUsername: normalized,
      passwordHash,
      salt,
      createdAt,
    };

    db.users.unshift(newUser);
    saveLocalDatabase(db);

    const token = await createAccountToken(newUser.id);
    presenceTracker.markOnline(newUser.id);

    return res.status(201).json({
      ok: true,
      session: { userId: newUser.id, username: newUser.username, token },
      user: toPublicUser(newUser, true),
    });
  } catch (err) {
    console.error('Erro em POST /api/auth/register:', err);
    return res.status(500).json({ ok: false, error: 'Erro interno ao criar conta.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    const trimmed = typeof username === 'string' ? username.trim() : '';
    const normalized = trimmed.toLowerCase();

    if (!trimmed || typeof password !== 'string' || !password) {
      return res.status(400).json({
        ok: false,
        error: 'Preencha o nome de usuário e a senha.',
      });
    }

    let user = null;

    if (pool) {
      const { rows } = await pool.query(
        'SELECT id, username, password_hash, salt FROM gls_users WHERE normalized_username = $1 LIMIT 1',
        [normalized]
      );
      if (rows.length > 0) {
        user = {
          id: rows[0].id,
          username: rows[0].username,
          passwordHash: rows[0].password_hash,
          salt: rows[0].salt,
        };
      }
    } else {
      const db = loadLocalDatabase();
      user =
        db.users.find(
          (u) => (u.normalizedUsername || u.username.toLowerCase()) === normalized
        ) || null;
    }

    if (!user) {
      return res.status(404).json({
        ok: false,
        error: 'Usuário não encontrado. Verifique o nome ou crie uma conta.',
      });
    }

    const computedHash = hashPasswordServer(password, user.salt);
    const isValid =
      computedHash === user.passwordHash ||
      (user.passwordHash === 'seed-hash-1234' && password === '1234');

    if (!isValid) {
      return res.status(401).json({
        ok: false,
        error: 'Senha incorreta. Tente novamente.',
      });
    }

    const token = await createAccountToken(user.id);
    presenceTracker.markOnline(user.id);

    return res.json({
      ok: true,
      session: { userId: user.id, username: user.username, token },
    });
  } catch (err) {
    console.error('Erro em POST /api/auth/login:', err);
    return res.status(500).json({ ok: false, error: 'Erro interno ao autenticar.' });
  }
});

app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { userId, currentPassword, newPassword } = req.body ?? {};

    if (!userId || typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ ok: false, error: 'Dados incompletos para alterar senha.' });
    }

    if (newPassword.length < 4) {
      return res.status(400).json({
        ok: false,
        error: 'A nova senha deve ter pelo menos 4 caracteres.',
      });
    }

    if (pool) {
      const { rows } = await pool.query(
        'SELECT id, password_hash, salt FROM gls_users WHERE id = $1 LIMIT 1',
        [userId]
      );
      if (rows.length === 0) {
        return res.status(404).json({ ok: false, error: 'Conta de usuário não encontrada.' });
      }

      const user = rows[0];
      const currentHash = hashPasswordServer(currentPassword, user.salt);
      const isCurrentValid =
        currentHash === user.password_hash ||
        (user.password_hash === 'seed-hash-1234' && currentPassword === '1234');

      if (!isCurrentValid) {
        return res.status(401).json({ ok: false, error: 'A senha atual está incorreta.' });
      }

      const newSalt = generateSaltServer();
      const newHash = hashPasswordServer(newPassword, newSalt);
      await pool.query(
        'UPDATE gls_users SET salt = $1, password_hash = $2 WHERE id = $3',
        [newSalt, newHash, userId]
      );

      return res.json({ ok: true });
    }

    const db = loadLocalDatabase();
    const userIndex = db.users.findIndex((u) => u.id === userId);
    if (userIndex === -1) {
      return res.status(404).json({ ok: false, error: 'Conta de usuário não encontrada.' });
    }

    const user = db.users[userIndex];
    const currentHash = hashPasswordServer(currentPassword, user.salt);
    const isCurrentValid =
      currentHash === user.passwordHash ||
      (user.passwordHash === 'seed-hash-1234' && currentPassword === '1234');

    if (!isCurrentValid) {
      return res.status(401).json({ ok: false, error: 'A senha atual está incorreta.' });
    }

    const newSalt = generateSaltServer();
    const newHash = hashPasswordServer(newPassword, newSalt);
    db.users[userIndex] = { ...user, salt: newSalt, passwordHash: newHash };
    saveLocalDatabase(db);

    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em POST /api/auth/change-password:', err);
    return res.status(500).json({ ok: false, error: 'Erro interno ao alterar senha.' });
  }
});

// ==========================================
// AMIZADES & SOLICITAÇÕES
// ==========================================
app.get('/api/friendships/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    if (pool) {
      const { rows } = await pool.query(
        `SELECT * FROM gls_friendships
         WHERE requester_id = $1 OR addressee_id = $1
         ORDER BY updated_at DESC`,
        [userId]
      );
      return res.json({ ok: true, friendships: rows.map(mapPgFriendship) });
    }

    const db = loadLocalDatabase();
    const friendships = db.friendships.filter(
      (f) => f.requesterId === userId || f.addresseeId === userId
    );
    return res.json({ ok: true, friendships });
  } catch (err) {
    console.error('Erro em GET /api/friendships:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao carregar amizades.' });
  }
});

app.post('/api/friendships/request', async (req, res) => {
  try {
    const { requesterId, targetUsername } = req.body ?? {};
    const trimmed = typeof targetUsername === 'string' ? targetUsername.trim() : '';

    if (!requesterId) {
      return res.status(401).json({ ok: false, error: 'Faça login para adicionar amigos.' });
    }

    if (!trimmed) {
      return res.status(400).json({ ok: false, error: 'Digite o nome de usuário do treinador.' });
    }

    const normalizedTarget = trimmed.toLowerCase();
    const now = new Date().toISOString();

    if (pool) {
      const reqRes = await pool.query(
        'SELECT id, username, normalized_username FROM gls_users WHERE id = $1 LIMIT 1',
        [requesterId]
      );
      if (reqRes.rows.length === 0) {
        return res.status(404).json({ ok: false, error: 'Sua sessão é inválida. Faça login novamente.' });
      }
      const requester = reqRes.rows[0];

      if (normalizedTarget === requester.normalized_username) {
        return res.status(400).json({ ok: false, error: 'Você não pode adicionar a si mesmo.' });
      }

      const targetRes = await pool.query(
        'SELECT id, username FROM gls_users WHERE normalized_username = $1 LIMIT 1',
        [normalizedTarget]
      );
      if (targetRes.rows.length === 0) {
        return res.status(404).json({
          ok: false,
          error: `Treinador "${trimmed}" não encontrado. Confira se ele já criou uma conta.`,
        });
      }
      const targetUser = targetRes.rows[0];

      const existingRes = await pool.query(
        `SELECT * FROM gls_friendships
         WHERE (requester_id = $1 AND addressee_id = $2)
            OR (requester_id = $2 AND addressee_id = $1)
         LIMIT 1`,
        [requester.id, targetUser.id]
      );

      if (existingRes.rows.length > 0) {
        const existing = existingRes.rows[0];

        if (existing.status === 'accepted') {
          return res.status(400).json({
            ok: false,
            error: `Você e ${targetUser.username} já são amigos!`,
          });
        }

        if (existing.status === 'pending') {
          if (existing.requester_id === requester.id) {
            return res.status(400).json({
              ok: false,
              error: `Você já enviou uma solicitação pendente para ${targetUser.username}.`,
            });
          }

          await pool.query(
            `UPDATE gls_friendships SET status = 'accepted', updated_at = $1 WHERE id = $2`,
            [now, existing.id]
          );
          return res.json({
            ok: true,
            message: `Solicitação de ${targetUser.username} aceita! Vocês agora são amigos.`,
          });
        }

        await pool.query(
          `UPDATE gls_friendships
           SET requester_id = $1, requester_username = $2,
               addressee_id = $3, addressee_username = $4,
               status = 'pending', updated_at = $5
           WHERE id = $6`,
          [requester.id, requester.username, targetUser.id, targetUser.username, now, existing.id]
        );
        return res.json({
          ok: true,
          message: `Solicitação de amizade enviada para ${targetUser.username}!`,
        });
      }

      await pool.query(
        `INSERT INTO gls_friendships (id, requester_id, requester_username, addressee_id, addressee_username, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7)`,
        [
          crypto.randomUUID(),
          requester.id,
          requester.username,
          targetUser.id,
          targetUser.username,
          now,
          now,
        ]
      );

      return res.status(201).json({
        ok: true,
        message: `Solicitação de amizade enviada para ${targetUser.username}!`,
      });
    }

    const db = loadLocalDatabase();
    const requester = db.users.find((u) => u.id === requesterId);
    if (!requester) {
      return res.status(404).json({ ok: false, error: 'Sua sessão é inválida. Faça login novamente.' });
    }

    if (normalizedTarget === (requester.normalizedUsername || requester.username.toLowerCase())) {
      return res.status(400).json({ ok: false, error: 'Você não pode adicionar a si mesmo.' });
    }

    const targetUser = db.users.find(
      (u) => (u.normalizedUsername || u.username.toLowerCase()) === normalizedTarget
    );

    if (!targetUser) {
      return res.status(404).json({
        ok: false,
        error: `Treinador "${trimmed}" não encontrado. Confira se ele já criou uma conta.`,
      });
    }

    const existingIndex = db.friendships.findIndex(
      (f) =>
        (f.requesterId === requester.id && f.addresseeId === targetUser.id) ||
        (f.requesterId === targetUser.id && f.addresseeId === requester.id)
    );

    if (existingIndex !== -1) {
      const existing = db.friendships[existingIndex];

      if (existing.status === 'accepted') {
        return res.status(400).json({
          ok: false,
          error: `Você e ${targetUser.username} já são amigos!`,
        });
      }

      if (existing.status === 'pending') {
        if (existing.requesterId === requester.id) {
          return res.status(400).json({
            ok: false,
            error: `Você já enviou uma solicitação pendente para ${targetUser.username}.`,
          });
        }

        db.friendships[existingIndex] = { ...existing, status: 'accepted', updatedAt: now };
        saveLocalDatabase(db);
        return res.json({
          ok: true,
          message: `Solicitação de ${targetUser.username} aceita! Vocês agora são amigos.`,
        });
      }

      db.friendships[existingIndex] = {
        ...existing,
        requesterId: requester.id,
        requesterUsername: requester.username,
        addresseeId: targetUser.id,
        addresseeUsername: targetUser.username,
        status: 'pending',
        updatedAt: now,
      };
      saveLocalDatabase(db);
      return res.json({
        ok: true,
        message: `Solicitação de amizade enviada para ${targetUser.username}!`,
      });
    }

    db.friendships.unshift({
      id: crypto.randomUUID(),
      requesterId: requester.id,
      requesterUsername: requester.username,
      addresseeId: targetUser.id,
      addresseeUsername: targetUser.username,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    saveLocalDatabase(db);

    return res.status(201).json({
      ok: true,
      message: `Solicitação de amizade enviada para ${targetUser.username}!`,
    });
  } catch (err) {
    console.error('Erro em POST /api/friendships/request:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao enviar solicitação.' });
  }
});

app.post('/api/friendships/:id/accept', async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date().toISOString();

    if (pool) {
      const result = await pool.query(
        `UPDATE gls_friendships SET status = 'accepted', updated_at = $1 WHERE id = $2`,
        [now, id]
      );
      if (result.rowCount === 0) {
        return res.status(404).json({ ok: false, error: 'Solicitação não encontrada.' });
      }
      return res.json({ ok: true });
    }

    const db = loadLocalDatabase();
    const idx = db.friendships.findIndex((f) => f.id === id);
    if (idx === -1) {
      return res.status(404).json({ ok: false, error: 'Solicitação não encontrada.' });
    }

    db.friendships[idx] = { ...db.friendships[idx], status: 'accepted', updatedAt: now };
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em accept friendship:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao aceitar solicitação.' });
  }
});

app.post('/api/friendships/:id/decline', async (req, res) => {
  try {
    if (pool) {
      await pool.query('DELETE FROM gls_friendships WHERE id = $1', [req.params.id]);
      return res.json({ ok: true });
    }
    const db = loadLocalDatabase();
    db.friendships = db.friendships.filter((f) => f.id !== req.params.id);
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em decline friendship:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao recusar solicitação.' });
  }
});

app.post('/api/friendships/:id/cancel', async (req, res) => {
  try {
    if (pool) {
      await pool.query('DELETE FROM gls_friendships WHERE id = $1', [req.params.id]);
      return res.json({ ok: true });
    }
    const db = loadLocalDatabase();
    db.friendships = db.friendships.filter((f) => f.id !== req.params.id);
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em cancel friendship:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao cancelar solicitação.' });
  }
});

app.delete('/api/friendships/:id', async (req, res) => {
  try {
    if (pool) {
      await pool.query('DELETE FROM gls_friendships WHERE id = $1', [req.params.id]);
      return res.json({ ok: true });
    }
    const db = loadLocalDatabase();
    db.friendships = db.friendships.filter((f) => f.id !== req.params.id);
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em delete friendship:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao remover amigo.' });
  }
});

// ==========================================
// MENSAGENS & CHAT
// ==========================================
app.get('/api/messages/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    if (pool) {
      const { rows } = await pool.query(
        `SELECT * FROM gls_messages
         WHERE sender_id = $1 OR recipient_id = $1
         ORDER BY created_at ASC`,
        [userId]
      );
      return res.json({ ok: true, messages: rows.map(mapPgMessage) });
    }

    const db = loadLocalDatabase();
    const messages = db.messages
      .filter((m) => m.senderId === userId || m.recipientId === userId)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return res.json({ ok: true, messages });
  } catch (err) {
    console.error('Erro em GET /api/messages:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao carregar mensagens.' });
  }
});

app.post('/api/messages', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (callerId) {
      presenceTracker.markOnline(callerId);
    }
    const { senderId, senderUsername, recipientId, text, attachment } = req.body ?? {};
    const trimmed = typeof text === 'string' ? text.trim() : '';

    if (!senderId || !recipientId) {
      return res.status(400).json({ ok: false, error: 'Remetente ou destinatário inválido.' });
    }

    if (!trimmed && !attachment) {
      return res.status(400).json({ ok: false, error: 'Digite uma mensagem antes de enviar.' });
    }

    const id = crypto.randomUUID();
    const conversationId = buildConversationId(senderId, recipientId);
    const createdAt = new Date().toISOString();

    if (pool) {
      const friendCheck = await pool.query(
        `SELECT id FROM gls_friendships
         WHERE status = 'accepted'
           AND ((requester_id = $1 AND addressee_id = $2)
             OR (requester_id = $2 AND addressee_id = $1))
         LIMIT 1`,
        [senderId, recipientId]
      );

      if (friendCheck.rows.length === 0) {
        return res.status(403).json({
          ok: false,
          error: 'Vocês precisam ser amigos para trocar mensagens.',
        });
      }

      const senderRes = await pool.query('SELECT username FROM gls_users WHERE id = $1 LIMIT 1', [
        senderId,
      ]);
      const resolvedUsername = senderRes.rows[0]?.username || senderUsername || 'Treinador';

      await pool.query(
        `INSERT INTO gls_messages (id, conversation_id, sender_id, sender_username, recipient_id, text, attachment, created_at, read_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL)`,
        [
          id,
          conversationId,
          senderId,
          resolvedUsername,
          recipientId,
          trimmed,
          attachment ? JSON.stringify(attachment) : null,
          createdAt,
        ]
      );

      return res.status(201).json({
        ok: true,
        message: {
          id,
          conversationId,
          senderId,
          senderUsername: resolvedUsername,
          recipientId,
          text: trimmed,
          ...(attachment ? { attachment } : {}),
          createdAt,
          readAt: null,
        },
      });
    }

    const db = loadLocalDatabase();
    const isFriend = db.friendships.some(
      (f) =>
        f.status === 'accepted' &&
        ((f.requesterId === senderId && f.addresseeId === recipientId) ||
          (f.requesterId === recipientId && f.addresseeId === senderId))
    );

    if (!isFriend) {
      return res.status(403).json({
        ok: false,
        error: 'Vocês precisam ser amigos para trocar mensagens.',
      });
    }

    const sender = db.users.find((u) => u.id === senderId);
    const newMsg = {
      id,
      conversationId,
      senderId,
      senderUsername: sender?.username || senderUsername || 'Treinador',
      recipientId,
      text: trimmed,
      ...(attachment ? { attachment } : {}),
      createdAt,
      readAt: null,
    };

    db.messages.push(newMsg);
    saveLocalDatabase(db);

    return res.status(201).json({ ok: true, message: newMsg });
  } catch (err) {
    console.error('Erro em POST /api/messages:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao enviar mensagem.' });
  }
});

app.post('/api/messages/read', async (req, res) => {
  try {
    const { userId, friendUserId } = req.body ?? {};
    if (!userId || !friendUserId) {
      return res.status(400).json({ ok: false, error: 'Parâmetros inválidos.' });
    }

    const convId = buildConversationId(userId, friendUserId);
    const now = new Date().toISOString();

    if (pool) {
      await pool.query(
        `UPDATE gls_messages SET read_at = $1
         WHERE conversation_id = $2 AND recipient_id = $3 AND read_at IS NULL`,
        [now, convId, userId]
      );
      return res.json({ ok: true });
    }

    const db = loadLocalDatabase();
    let changed = false;
    db.messages = db.messages.map((m) => {
      if (m.conversationId === convId && m.recipientId === userId && !m.readAt) {
        changed = true;
        return { ...m, readAt: now };
      }
      return m;
    });

    if (changed) saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em POST /api/messages/read:', err);
    return res.status(500).json({ ok: false });
  }
});

app.delete('/api/messages/:userId/:friendUserId', async (req, res) => {
  try {
    const convId = buildConversationId(req.params.userId, req.params.friendUserId);

    if (pool) {
      await pool.query('DELETE FROM gls_messages WHERE conversation_id = $1', [convId]);
      return res.json({ ok: true });
    }

    const db = loadLocalDatabase();
    db.messages = db.messages.filter((m) => m.conversationId !== convId);
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em DELETE /api/messages:', err);
    return res.status(500).json({ ok: false });
  }
});

// ==========================================
// CAMPEONATOS (SINCRONIZAÇÃO DE CONVITES E PARTIDAS)
// ==========================================
function isPokemonAllowedInTournamentRegulation(pokemonId, regulation) {
  if (regulation?.ruleType === 'only_selected') {
    return Array.isArray(regulation.allowedPokemonIds) &&
      regulation.allowedPokemonIds.includes(pokemonId);
  }
  return !Array.isArray(regulation?.bannedPokemonIds) ||
    !regulation.bannedPokemonIds.includes(pokemonId);
}

function toPublicTournament(tournament, viewerUserId = null) {
  let publicTournament = tournament;

  if (publicTournament.format === 'snake_draft' && publicTournament.draft) {
    publicTournament = {
      ...publicTournament,
      draft: {
        ...publicTournament.draft,
        currentRoundSubmissions: {},
      },
    };
  }

  if (
    publicTournament.format === 'pokemon_auction' &&
    Array.isArray(publicTournament.matches)
  ) {
    publicTournament = {
      ...publicTournament,
      matches: publicTournament.matches.map((match) => {
        if (match.isCompleted || !match.pokemonAuctionLineups) {
          return match;
        }
        const redactedLineups = {};
        for (const [uid, lineup] of Object.entries(match.pokemonAuctionLineups)) {
          if (viewerUserId && uid === viewerUserId) {
            redactedLineups[uid] = lineup;
          } else {
            redactedLineups[uid] = {
              selectedPokemonIds: [],
              activePokemonIds: [],
              submitted: true,
            };
          }
        }
        return {
          ...match,
          pokemonAuctionLineups: redactedLineups,
        };
      }),
    };
  }

  return publicTournament;
}

function mergePreservedAuctionLineups(incomingTournament, existingTournament) {
  if (
    !existingTournament ||
    existingTournament.format !== 'pokemon_auction' ||
    !Array.isArray(existingTournament.matches) ||
    !Array.isArray(incomingTournament.matches)
  ) {
    return incomingTournament;
  }

  const existingMatchesById = new Map(
    existingTournament.matches.map((match) => [match.id, match])
  );

  return {
    ...incomingTournament,
    matches: incomingTournament.matches.map((match) => {
      const existingMatch = existingMatchesById.get(match.id);
      if (!existingMatch?.pokemonAuctionLineups) {
        return match;
      }
      const mergedLineups = { ...(match.pokemonAuctionLineups ?? {}) };
      for (const [uid, existingLineup] of Object.entries(existingMatch.pokemonAuctionLineups)) {
        const incomingLineup = mergedLineups[uid];
        if (
          !incomingLineup ||
          !Array.isArray(incomingLineup.selectedPokemonIds) ||
          incomingLineup.selectedPokemonIds.length === 0
        ) {
          mergedLineups[uid] = existingLineup;
        }
      }
      return {
        ...match,
        pokemonAuctionLineups: mergedLineups,
      };
    }),
  };
}

function startTournamentSnakeDraft(tournament, organizerUserId, eligiblePokemonIds) {
  if (tournament.format !== 'snake_draft' || !tournament.draft) {
    return { ok: false, status: 400, error: 'Este campeonato não usa Draft Snake.' };
  }
  if (tournament.organizerUserId !== organizerUserId) {
    return { ok: false, status: 403, error: 'Somente o organizador pode iniciar o draft.' };
  }
  if (
    tournament.status !== 'inscricoes_abertas' ||
    tournament.draft.status !== 'not_started'
  ) {
    return { ok: false, status: 409, error: 'O draft já foi iniciado ou não pode ser iniciado.' };
  }
  if (!Array.isArray(tournament.participants) || tournament.participants.length < 2) {
    return {
      ok: false,
      status: 400,
      error: 'São necessários pelo menos 2 participantes para iniciar o draft.',
    };
  }
  if (
    !Array.isArray(eligiblePokemonIds) ||
    eligiblePokemonIds.some(
      (pokemonId) =>
        !Number.isInteger(pokemonId) ||
        pokemonId < 1 ||
        !isPokemonAllowedInTournamentRegulation(
          pokemonId,
          tournament.regulationSnapshot
        )
    )
  ) {
    return {
      ok: false,
      status: 400,
      error: 'A lista de Pokémon contém escolhas inválidas para a regulação.',
    };
  }

  const eligibleIds = [...new Set(eligiblePokemonIds)];
  const pickCount = 6;
  if (eligibleIds.length < tournament.participants.length * pickCount) {
    return {
      ok: false,
      status: 400,
      error: 'A regulação não possui Pokémon suficientes para todos os picks.',
    };
  }

  const participantOrder = tournament.participants.map((participant) => participant.userId);
  for (let index = participantOrder.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [participantOrder[index], participantOrder[randomIndex]] = [
      participantOrder[randomIndex],
      participantOrder[index],
    ];
  }

  tournament.draft = {
    status: 'in_progress',
    pickCount,
    currentRound: 1,
    participantOrder,
    eligiblePokemonIds: eligibleIds,
    picksByParticipant: Object.fromEntries(
      participantOrder.map((userId) => [userId, []])
    ),
    currentRoundAcceptedUserIds: [],
    currentRoundSubmittedUserIds: [],
    currentRoundSubmissions: {},
  };
  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

function resolveTournamentDraftPick(tournament, userId, pokemonId) {
  const draft = tournament.draft;
  if (tournament.format !== 'snake_draft' || !draft) {
    return { ok: false, status: 400, error: 'Este campeonato não usa Draft Snake.' };
  }
  if (draft.status !== 'in_progress') {
    return { ok: false, status: 409, error: 'O draft não está em andamento.' };
  }
  if (!tournament.participants.some((participant) => participant.userId === userId)) {
    return { ok: false, status: 403, error: 'Você não está inscrito neste draft.' };
  }
  if (!Number.isInteger(pokemonId) || pokemonId < 1) {
    return { ok: false, status: 400, error: 'ID de Pokémon inválido.' };
  }

  const submissions = draft.currentRoundSubmissions ?? {};
  const existingSubmission = submissions[userId];
  if (existingSubmission !== undefined) {
    return existingSubmission === pokemonId
      ? { ok: true, tournament }
      : { ok: false, status: 409, error: 'Você já enviou sua escolha desta rodada.' };
  }

  const picksByParticipant = draft.picksByParticipant ?? {};
  const userPicks = picksByParticipant[userId] ?? [];
  if (
    (draft.currentRoundAcceptedUserIds ?? []).includes(userId) &&
    userPicks[userPicks.length - 1] === pokemonId
  ) {
    return { ok: true, tournament };
  }
  if (userPicks.length >= draft.pickCount) {
    return { ok: false, status: 409, error: 'Você já completou seus picks do draft.' };
  }
  if (
    (draft.currentRoundAcceptedUserIds ?? []).includes(userId) ||
    !draft.participantOrder.includes(userId)
  ) {
    return { ok: false, status: 409, error: 'Seu pick desta rodada já foi confirmado.' };
  }
  if (
    !Array.isArray(draft.eligiblePokemonIds) ||
    !draft.eligiblePokemonIds.includes(pokemonId) ||
    !isPokemonAllowedInTournamentRegulation(pokemonId, tournament.regulationSnapshot)
  ) {
    return { ok: false, status: 400, error: 'Este Pokémon não está disponível na regulação.' };
  }

  const takenPokemonIds = new Set(Object.values(picksByParticipant).flat());
  if (takenPokemonIds.has(pokemonId)) {
    return {
      ok: false,
      status: 409,
      error: 'Este Pokémon já foi escolhido em uma rodada anterior.',
    };
  }

  const nextSubmissions = { ...submissions, [userId]: pokemonId };
  const acceptedUserIds = draft.currentRoundAcceptedUserIds ?? [];
  const activeUserIds = draft.participantOrder.filter(
    (participantId) =>
      (picksByParticipant[participantId]?.length ?? 0) < draft.pickCount &&
      !acceptedUserIds.includes(participantId)
  );
  draft.currentRoundSubmissions = nextSubmissions;
  draft.currentRoundSubmittedUserIds = Object.keys(nextSubmissions);

  if (activeUserIds.every((participantId) => nextSubmissions[participantId] !== undefined)) {
    const nextPicks = Object.fromEntries(
      Object.entries(picksByParticipant).map(([participantId, picks]) => [
        participantId,
        [...picks],
      ])
    );
    const claimedPokemonIds = new Set(takenPokemonIds);
    const priorityOrder =
      draft.currentRound % 2 === 0
        ? [...draft.participantOrder].reverse()
        : draft.participantOrder;

    for (const participantId of priorityOrder) {
      if (!activeUserIds.includes(participantId)) continue;
      const proposedPokemonId = nextSubmissions[participantId];
      if (proposedPokemonId === undefined || claimedPokemonIds.has(proposedPokemonId)) {
        continue;
      }
      nextPicks[participantId].push(proposedPokemonId);
      claimedPokemonIds.add(proposedPokemonId);
    }

    tournament.draft.picksByParticipant = nextPicks;
    const isDraftComplete = draft.participantOrder.every(
      (participantId) => (nextPicks[participantId]?.length ?? 0) >= draft.pickCount
    );
    const isRoundComplete = draft.participantOrder.every(
      (participantId) => (nextPicks[participantId]?.length ?? 0) >= draft.currentRound
    );

    if (isDraftComplete) {
      draft.status = 'completed';
      draft.currentRound = draft.pickCount;
      draft.currentRoundAcceptedUserIds = [...draft.participantOrder];
      draft.currentRoundSubmittedUserIds = [];
      draft.currentRoundSubmissions = {};
    } else if (isRoundComplete) {
      draft.currentRound += 1;
      draft.currentRoundAcceptedUserIds = [];
      draft.currentRoundSubmittedUserIds = [];
      draft.currentRoundSubmissions = {};
    } else {
      draft.currentRoundAcceptedUserIds = draft.participantOrder.filter(
        (participantId) =>
          (nextPicks[participantId]?.length ?? 0) >= draft.currentRound
      );
      draft.currentRoundSubmittedUserIds = [];
      draft.currentRoundSubmissions = {};
    }
  }

  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

function startTournamentPokemonAuction(tournament, organizerUserId, eligiblePokemonIds) {
  const auction = tournament.pokemonAuction;
  if (tournament.format !== 'pokemon_auction' || !auction) {
    return { ok: false, status: 400, error: 'Este campeonato não usa a modalidade Leilão.' };
  }
  if (tournament.organizerUserId !== organizerUserId) {
    return { ok: false, status: 403, error: 'Somente o organizador pode iniciar o leilão.' };
  }
  if (tournament.status !== 'inscricoes_abertas' || auction.status !== 'not_started') {
    return { ok: false, status: 409, error: 'O leilão já foi iniciado ou as inscrições foram encerradas.' };
  }
  if (!Array.isArray(tournament.participants) || tournament.participants.length < 2) {
    return { ok: false, status: 400, error: 'São necessários pelo menos 2 participantes para iniciar o leilão.' };
  }
  if (
    !Number.isInteger(auction.initialBudget) ||
    auction.initialBudget < auction.rosterSize ||
    !Number.isInteger(auction.minBidIncrement) ||
    auction.minBidIncrement < 1 ||
    !Number.isInteger(auction.durationSeconds) ||
    auction.durationSeconds < 10 ||
    auction.durationSeconds > 3600
  ) {
    return { ok: false, status: 400, error: 'As configurações de saldo, incremento ou duração são inválidas.' };
  }
  if (
    !Array.isArray(eligiblePokemonIds) ||
    eligiblePokemonIds.some(
      (pokemonId) =>
        !Number.isInteger(pokemonId) ||
        pokemonId < 1 ||
        !isPokemonAllowedInTournamentRegulation(pokemonId, tournament.regulationSnapshot)
    )
  ) {
    return { ok: false, status: 400, error: 'A lista de Pokémon contém escolhas inválidas para a regulação.' };
  }

  const eligibleIds = [...new Set(eligiblePokemonIds)];
  if (eligibleIds.length < tournament.participants.length * auction.rosterSize) {
    return {
      ok: false,
      status: 400,
      error: 'A regulação não possui Pokémon suficientes para todos os elencos.',
    };
  }

  const participantOrder = tournament.participants.map((participant) => participant.userId);
  for (let index = participantOrder.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [participantOrder[index], participantOrder[randomIndex]] = [
      participantOrder[randomIndex],
      participantOrder[index],
    ];
  }

  tournament.pokemonAuction = {
    ...auction,
    status: 'in_progress',
    currentRound: 1,
    participantOrder,
    nominatedUserIds: [],
    currentNominatorUserId: participantOrder[0],
    eligiblePokemonIds: eligibleIds,
    rosters: Object.fromEntries(participantOrder.map((userId) => [userId, []])),
    balances: Object.fromEntries(
      participantOrder.map((userId) => [userId, auction.initialBudget])
    ),
    lots: [],
    activeLotId: null,
  };
  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

function isAuctionBidAffordable(auction, userId, amount) {
  const balance = auction.balances[userId] ?? 0;
  const ownedCount = auction.rosters[userId]?.length ?? 0;
  const slotsAfterWin = auction.rosterSize - ownedCount - 1;
  return slotsAfterWin >= 0 && amount + slotsAfterWin <= balance;
}

function nominateTournamentAuctionPokemon(tournament, userId, pokemonId, openingBid) {
  const auction = tournament.pokemonAuction;
  if (tournament.format !== 'pokemon_auction' || !auction) {
    return { ok: false, status: 400, error: 'Este campeonato não usa a modalidade Leilão.' };
  }
  if (auction.status !== 'in_progress') {
    return { ok: false, status: 409, error: 'O leilão não está em andamento.' };
  }
  if (auction.activeLotId) {
    return { ok: false, status: 409, error: 'Aguarde o leilão atual terminar antes de indicar outro Pokémon.' };
  }
  if (auction.currentNominatorUserId !== userId) {
    return { ok: false, status: 403, error: 'Ainda não é sua vez de indicar um Pokémon.' };
  }
  if (
    !auction.eligiblePokemonIds.includes(pokemonId) ||
    !isPokemonAllowedInTournamentRegulation(pokemonId, tournament.regulationSnapshot)
  ) {
    return { ok: false, status: 400, error: 'Este Pokémon não está disponível na regulação.' };
  }
  if (auction.lots.some((lot) => lot.pokemonId === pokemonId)) {
    return { ok: false, status: 409, error: 'Este Pokémon já foi indicado neste leilão.' };
  }
  if (!Number.isInteger(openingBid) || openingBid < 1) {
    return { ok: false, status: 400, error: 'O lance inicial deve ser um inteiro positivo.' };
  }
  if (!isAuctionBidAffordable(auction, userId, openingBid)) {
    return {
      ok: false,
      status: 400,
      error: 'Seu saldo precisa cobrir o lance e reservar ao menos 1 crédito por vaga restante.',
    };
  }

  const now = new Date();
  const openedAt = now.toISOString();
  const lot = {
    id: crypto.randomUUID(),
    round: auction.currentRound,
    pokemonId,
    nominatorUserId: userId,
    openingBid,
    highestBid: openingBid,
    highestBidderUserId: userId,
    openedAt,
    closesAt: new Date(now.getTime() + auction.durationSeconds * 1000).toISOString(),
    bids: [{ userId, amount: openingBid, createdAt: openedAt }],
    status: 'open',
  };
  auction.lots.push(lot);
  auction.activeLotId = lot.id;
  tournament.updatedAt = openedAt;
  return { ok: true, tournament };
}

function submitTournamentAuctionBid(tournament, userId, amount) {
  const auction = tournament.pokemonAuction;
  if (tournament.format !== 'pokemon_auction' || !auction) {
    return { ok: false, status: 400, error: 'Este campeonato não usa a modalidade Leilão.' };
  }
  if (auction.status !== 'in_progress') {
    return { ok: false, status: 409, error: 'O leilão não está em andamento.' };
  }
  const lot = auction.lots.find((item) => item.id === auction.activeLotId);
  if (!lot || lot.status !== 'open') {
    return { ok: false, status: 409, error: 'Não há um Pokémon em leilão neste momento.' };
  }
  if (Date.now() >= Date.parse(lot.closesAt)) {
    return { ok: false, status: 409, error: 'O prazo deste leilão terminou; atualize o estado do lote.' };
  }
  if (!auction.participantOrder.includes(userId)) {
    return { ok: false, status: 403, error: 'Você não está inscrito neste leilão.' };
  }
  if ((auction.rosters[userId]?.length ?? 0) >= auction.rosterSize) {
    return { ok: false, status: 409, error: 'Seu elenco já está completo.' };
  }
  if (lot.highestBidderUserId === userId) {
    return { ok: false, status: 409, error: 'Você já possui o maior lance neste Pokémon.' };
  }
  if (!Number.isInteger(amount) || amount < lot.highestBid + auction.minBidIncrement) {
    return {
      ok: false,
      status: 400,
      error: `O lance deve ser de pelo menos ${lot.highestBid + auction.minBidIncrement} créditos.`,
    };
  }
  if (!isAuctionBidAffordable(auction, userId, amount)) {
    return {
      ok: false,
      status: 400,
      error: 'Seu saldo não cobre esse lance e a reserva mínima para completar o elenco.',
    };
  }
  if (!isPokemonAllowedInTournamentRegulation(lot.pokemonId, tournament.regulationSnapshot)) {
    return { ok: false, status: 400, error: 'Este Pokémon não está disponível na regulação.' };
  }

  const now = new Date();
  lot.highestBid = amount;
  lot.highestBidderUserId = userId;
  lot.closesAt = new Date(now.getTime() + auction.durationSeconds * 1000).toISOString();
  lot.bids.push({ userId, amount, createdAt: now.toISOString() });
  tournament.updatedAt = now.toISOString();
  return { ok: true, tournament };
}

function advanceAuctionNominator(auction, previousNominatorUserId) {
  const activeUsers = auction.participantOrder.filter(
    (userId) => (auction.rosters[userId]?.length ?? 0) < auction.rosterSize
  );
  if (activeUsers.length === 0) {
    auction.status = 'completed';
    auction.currentNominatorUserId = null;
    return;
  }

  let candidates = activeUsers.filter((userId) => !auction.nominatedUserIds.includes(userId));
  if (candidates.length === 0) {
    auction.currentRound += 1;
    auction.nominatedUserIds = [];
    candidates = activeUsers;
  }

  const previousIndex = auction.participantOrder.indexOf(previousNominatorUserId);
  candidates.sort((a, b) => {
    const aDistance =
      (auction.participantOrder.indexOf(a) - previousIndex + auction.participantOrder.length) %
      auction.participantOrder.length;
    const bDistance =
      (auction.participantOrder.indexOf(b) - previousIndex + auction.participantOrder.length) %
      auction.participantOrder.length;
    return aDistance - bDistance;
  });
  auction.currentNominatorUserId = candidates[0];
}

function resolveTournamentAuctionLot(tournament) {
  const auction = tournament.pokemonAuction;
  if (tournament.format !== 'pokemon_auction' || !auction) {
    return { ok: false, status: 400, error: 'Este campeonato não usa a modalidade Leilão.' };
  }
  if (auction.status !== 'in_progress') {
    return { ok: false, status: 409, error: 'O leilão não está em andamento.' };
  }
  const lot = auction.lots.find((item) => item.id === auction.activeLotId);
  if (!lot || lot.status !== 'open') {
    return { ok: true, tournament };
  }
  if (Date.now() < Date.parse(lot.closesAt)) {
    return { ok: false, status: 409, error: 'O prazo do leilão ainda não terminou.' };
  }

  const winnerUserId = lot.highestBidderUserId;
  auction.rosters[winnerUserId] = [...(auction.rosters[winnerUserId] ?? []), lot.pokemonId];
  auction.balances[winnerUserId] = (auction.balances[winnerUserId] ?? 0) - lot.highestBid;
  lot.status = 'sold';
  lot.winnerUserId = winnerUserId;
  lot.finalPrice = lot.highestBid;
  auction.activeLotId = null;
  if (!auction.nominatedUserIds.includes(lot.nominatorUserId)) {
    auction.nominatedUserIds.push(lot.nominatorUserId);
  }
  advanceAuctionNominator(auction, lot.nominatorUserId);
  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

function submitTournamentAuctionLineup(tournament, userId, matchId, selectedPokemonIds, activePokemonIds) {
  if (tournament.format !== 'pokemon_auction' || !tournament.pokemonAuction) {
    return { ok: false, status: 400, error: 'Este campeonato não usa a modalidade Leilão.' };
  }
  if (!Array.isArray(selectedPokemonIds) || !Array.isArray(activePokemonIds)) {
    return { ok: false, status: 400, error: 'A seleção da partida está inválida.' };
  }
  const match = tournament.matches.find((item) => item.id === matchId);
  if (
    !match ||
    (match.playerAId !== userId && match.playerBId !== userId) ||
    match.isBye ||
    match.isCompleted
  ) {
    return { ok: false, status: 403, error: 'Você não pode alterar a seleção desta partida.' };
  }
  const roster = tournament.pokemonAuction.rosters[userId] ?? [];
  if (
    roster.length !== tournament.pokemonAuction.rosterSize ||
    new Set(selectedPokemonIds).size !== tournament.pokemonAuction.selectionCount ||
    selectedPokemonIds.length !== tournament.pokemonAuction.selectionCount ||
    selectedPokemonIds.some((pokemonId) => !roster.includes(pokemonId))
  ) {
    return { ok: false, status: 400, error: 'Selecione 6 Pokémon únicos do seu elenco de 10.' };
  }
  if (
    new Set(activePokemonIds).size !== tournament.pokemonAuction.fieldCount ||
    activePokemonIds.length !== tournament.pokemonAuction.fieldCount ||
    activePokemonIds.some((pokemonId) => !selectedPokemonIds.includes(pokemonId))
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Escolha 4 Pokémon únicos entre os 6 selecionados para a partida.',
    };
  }

  match.pokemonAuctionLineups = {
    ...match.pokemonAuctionLineups,
    [userId]: {
      selectedPokemonIds: [...selectedPokemonIds],
      activePokemonIds: [...activePokemonIds],
    },
  };
  tournament.updatedAt = new Date().toISOString();
  return { ok: true, tournament };
}

async function updateTournamentAtomically(tournamentId, update) {
  tournamentReadCache.delete(tournamentId);
  if (pool) {
    const client = await pool.connect();
    let transactionStarted = false;
    try {
      await client.query('BEGIN');
      transactionStarted = true;
      const { rows } = await client.query(
        'SELECT data FROM gls_tournaments WHERE id = $1 FOR UPDATE',
        [tournamentId]
      );
      if (!rows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return { ok: false, status: 404, error: 'Campeonato não encontrado.' };
      }

      const tournament = rows[0].data;
      const result = update(tournament);
      if (!result.ok) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return result;
      }
      await client.query(
        'UPDATE gls_tournaments SET data = $2::jsonb, updated_at = NOW() WHERE id = $1',
        [tournamentId, JSON.stringify(tournament)]
      );
      await client.query('COMMIT');
      transactionStarted = false;
      return result;
    } catch (err) {
      if (transactionStarted) await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const db = loadLocalDatabase();
  const tournament = db.tournaments.find((item) => item.id === tournamentId);
  if (!tournament) {
    return { ok: false, status: 404, error: 'Campeonato não encontrado.' };
  }
  const result = update(tournament);
  if (!result.ok) return result;
  saveLocalDatabase(db);
  return result;
}

app.get('/api/tournaments', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const viewerUserId =
      typeof req.query?.viewerUserId === 'string' && req.query.viewerUserId
        ? req.query.viewerUserId
        : null;
    if (pool) {
      const { rows } = await pool.query(
        `SELECT t.data
         FROM gls_tournaments t
         WHERE NOT EXISTS (
           SELECT 1 FROM gls_deleted_tournaments d WHERE d.id = t.id
         )
         ORDER BY t.updated_at DESC`
      );
      return res.json({
        ok: true,
        tournaments: rows.map((r) => toPublicTournament(r.data, viewerUserId)),
      });
    }

    const db = loadLocalDatabase();
    const deletedSet = new Set(
      Array.isArray(db.deletedTournamentIds) ? db.deletedTournamentIds : []
    );
    return res.json({
      ok: true,
      tournaments: db.tournaments
        .filter((tournament) => tournament && !deletedSet.has(tournament.id))
        .map((tournament) => toPublicTournament(tournament, viewerUserId)),
    });
  } catch (err) {
    console.error('Erro em GET /api/tournaments:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao carregar campeonatos.' });
  }
});

app.post('/api/tournaments/:id/pokemon-proposals', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para criar propostas.' });
    const { pokemonId, action } = req.body ?? {};
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      proposePokemonVote(tournament, userId, pokemonId, action)
    );
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament, userId) });
  } catch (err) {
    console.error('Erro ao criar proposta de Pokémon:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao criar proposta de Pokémon.' });
  }
});

app.post('/api/tournaments/:id/pokemon-proposals/:proposalId/vote', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para votar.' });
    const { choice } = req.body ?? {};
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      castPokemonVote(tournament, userId, req.params.proposalId, choice)
    );
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament, userId) });
  } catch (err) {
    console.error('Erro ao registrar voto de Pokémon:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao registrar voto de Pokémon.' });
  }
});

app.post('/api/tournaments/:id/pokemon-proposals/clear-history', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para apagar o histórico.' });
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      clearPokemonVoteHistory(tournament, userId)
    );
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament, userId) });
  } catch (err) {
    console.error('Erro ao apagar histórico de propostas de Pokémon:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao apagar histórico de propostas.' });
  }
});

app.post('/api/tournaments/:id/pokemon-proposals/:proposalId/delete', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para excluir propostas.' });
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      deletePokemonVote(tournament, userId, req.params.proposalId)
    );
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament, userId) });
  } catch (err) {
    console.error('Erro ao excluir proposta de Pokémon:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao excluir proposta.' });
  }
});

app.post('/api/tournaments/:id/pokemon-proposals/:proposalId/cancel', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para cancelar propostas.' });
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      cancelPokemonVote(tournament, userId, req.params.proposalId)
    );
    if (!result.ok) return res.status(result.status).json({ ok: false, error: result.error });
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament, userId) });
  } catch (err) {
    console.error('Erro ao cancelar proposta de Pokémon:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao cancelar proposta.' });
  }
});

app.post('/api/tournaments/:id/draft-pick', async (req, res) => {
  const { id } = req.params;
  const { userId, pokemonId } = req.body ?? {};
  if (typeof userId !== 'string' || !userId || !Number.isInteger(pokemonId)) {
    return res.status(400).json({ ok: false, error: 'Dados do pick inválidos.' });
  }

  try {
    const result = await updateTournamentAtomically(id, (tournament) =>
      resolveTournamentDraftPick(tournament, userId, pokemonId)
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível registrar o pick.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/draft-pick:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao registrar pick do draft.' });
  }
});

app.post('/api/tournaments/:id/start-draft', async (req, res) => {
  const { id } = req.params;
  const { organizerUserId, eligiblePokemonIds } = req.body ?? {};
  if (typeof organizerUserId !== 'string' || !organizerUserId) {
    return res.status(400).json({ ok: false, error: 'Organizador inválido.' });
  }

  try {
    const result = await updateTournamentAtomically(id, (tournament) => {
      const started = startTournamentSnakeDraft(tournament, organizerUserId, eligiblePokemonIds);
      if (started.ok) cancelOpenPokemonVotes(tournament);
      return started;
    });
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível iniciar o Draft Snake.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/start-draft:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao iniciar o Draft Snake.' });
  }
});

app.post('/api/tournaments/:id/start-auction', async (req, res) => {
  const { id } = req.params;
  const { organizerUserId, eligiblePokemonIds } = req.body ?? {};
  if (typeof organizerUserId !== 'string' || !organizerUserId) {
    return res.status(400).json({ ok: false, error: 'Organizador inválido.' });
  }

  try {
    const result = await updateTournamentAtomically(id, (tournament) => {
      const started = startTournamentPokemonAuction(tournament, organizerUserId, eligiblePokemonIds);
      if (started.ok) cancelOpenPokemonVotes(tournament);
      return started;
    });
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível iniciar o leilão.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/start-auction:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao iniciar o leilão.' });
  }
});

app.post('/api/tournaments/:id/auction-nomination', async (req, res) => {
  const { id } = req.params;
  const { userId, pokemonId, openingBid } = req.body ?? {};
  if (
    typeof userId !== 'string' ||
    !userId ||
    !Number.isInteger(pokemonId) ||
    !Number.isInteger(openingBid)
  ) {
    return res.status(400).json({ ok: false, error: 'Dados da indicação inválidos.' });
  }

  try {
    const result = await updateTournamentAtomically(id, (tournament) =>
      nominateTournamentAuctionPokemon(tournament, userId, pokemonId, openingBid)
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível registrar a indicação.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/auction-nomination:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao registrar a indicação.' });
  }
});

app.post('/api/tournaments/:id/auction-bid', async (req, res) => {
  const { id } = req.params;
  const { userId, amount } = req.body ?? {};
  if (typeof userId !== 'string' || !userId || !Number.isInteger(amount)) {
    return res.status(400).json({ ok: false, error: 'Dados do lance inválidos.' });
  }

  try {
    const result = await updateTournamentAtomically(id, (tournament) =>
      submitTournamentAuctionBid(tournament, userId, amount)
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível registrar o lance.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/auction-bid:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao registrar o lance.' });
  }
});

app.post('/api/tournaments/:id/resolve-auction', async (req, res) => {
  try {
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      resolveTournamentAuctionLot(tournament)
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível encerrar o lote.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/resolve-auction:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao encerrar o lote.' });
  }
});

app.post('/api/tournaments/:id/auction-lineup', async (req, res) => {
  const { id } = req.params;
  const { userId, matchId, selectedPokemonIds, activePokemonIds } = req.body ?? {};
  if (
    typeof userId !== 'string' ||
    !userId ||
    typeof matchId !== 'string' ||
    !matchId
  ) {
    return res.status(400).json({ ok: false, error: 'Dados da seleção inválidos.' });
  }

  try {
    const result = await updateTournamentAtomically(id, (tournament) =>
      submitTournamentAuctionLineup(
        tournament,
        userId,
        matchId,
        selectedPokemonIds,
        activePokemonIds
      )
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível salvar a seleção da partida.',
      });
    }
    return res.json({ ok: true, tournament: toPublicTournament(result.tournament, userId) });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/auction-lineup:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao salvar a seleção da partida.' });
  }
});

app.post('/api/tournaments/:id/kick', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Entre na sua conta para gerenciar participantes.' });
    }
    const { targetUserId } = req.body ?? {};
    if (typeof targetUserId !== 'string' || !targetUserId.trim()) {
      return res.status(400).json({ ok: false, error: 'Participante inválido.' });
    }

    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      kickTournamentParticipant(tournament, callerId, targetUserId.trim(), {
        propagateTopCutBracket,
      })
    );

    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível expulsar o participante.',
      });
    }

    return res.json({
      ok: true,
      mode: result.mode,
      tournament: toPublicTournament(result.tournament, callerId),
    });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/kick:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao expulsar participante.' });
  }
});

app.post('/api/tournaments/:id/regulation', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({
        ok: false,
        error: 'Entre na sua conta para editar a regulação do campeonato.',
      });
    }
    const { regulation } = req.body ?? {};
    const result = await updateTournamentAtomically(req.params.id, (tournament) =>
      applyOrganizerRegulationUpdate(tournament, callerId, regulation)
    );
    if (!result.ok) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error ?? 'Não foi possível atualizar a regulação do campeonato.',
      });
    }
    return res.json({
      ok: true,
      tournament: toPublicTournament(result.tournament, callerId),
    });
  } catch (err) {
    console.error('Erro em POST /api/tournaments/:id/regulation:', err);
    return res.status(500).json({
      ok: false,
      error: 'Erro ao atualizar a regulação do campeonato.',
    });
  }
});

app.put('/api/tournaments/:id', async (req, res) => {
  tournamentReadCache.delete(req.params.id);
  try {
    const { id } = req.params;
    const { tournament } = req.body ?? {};
    if (!tournament || tournament.id !== id) {
      return res.status(400).json({ ok: false, error: 'Dados do campeonato inválidos.' });
    }

    if (pool) {
      const client = await pool.connect();
      let transactionStarted = false;
      let savedTournament = tournament;
      try {
        await client.query('BEGIN');
        transactionStarted = true;
        const deletedCheck = await client.query(
          'SELECT id FROM gls_deleted_tournaments WHERE id = $1',
          [id]
        );
        if (deletedCheck.rows.length > 0) {
          await client.query('ROLLBACK');
          transactionStarted = false;
          return res.status(410).json({
            ok: false,
            deleted: true,
            error: 'Este campeonato foi excluído permanentemente.',
          });
        }
        const { rows } = await client.query(
          'SELECT data FROM gls_tournaments WHERE id = $1 FOR UPDATE',
          [id]
        );
        if (
          rows.length &&
          ((rows[0].data.format === 'snake_draft' &&
            rows[0].data.draft?.status === 'in_progress') ||
            (rows[0].data.format === 'pokemon_auction' &&
              rows[0].data.pokemonAuction?.status === 'in_progress'))
        ) {
          savedTournament = rows[0].data;
        } else {
          savedTournament = mergeTournamentVotes(mergePreservedAuctionLineups(
            tournament,
            rows.length ? rows[0].data : null
          ), rows.length ? rows[0].data : null);
          if (rows.length && rows[0].data.status === 'inscricoes_abertas' &&
              savedTournament.status === 'suico_em_andamento' &&
              hasInvalidPokemonVoteTeams(savedTournament)) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(409).json({ ok: false, error: 'Há equipes incompatíveis com os Pokémon banidos por votação.' });
          }
          await client.query(
            `INSERT INTO gls_tournaments (id, data, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
            [id, JSON.stringify(savedTournament)]
          );
        }
        await client.query('COMMIT');
        transactionStarted = false;
      } catch (err) {
        if (transactionStarted) await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
      return res.json({
        ok: true,
        tournament: toPublicTournament(savedTournament),
      });
    }

    const db = loadLocalDatabase();
    if (Array.isArray(db.deletedTournamentIds) && db.deletedTournamentIds.includes(id)) {
      return res.status(410).json({
        ok: false,
        deleted: true,
        error: 'Este campeonato foi excluído permanentemente.',
      });
    }
    const idx = db.tournaments.findIndex((t) => t.id === id);
    if (
      idx !== -1 &&
      ((db.tournaments[idx].format === 'snake_draft' &&
        db.tournaments[idx].draft?.status === 'in_progress') ||
        (db.tournaments[idx].format === 'pokemon_auction' &&
          db.tournaments[idx].pokemonAuction?.status === 'in_progress'))
    ) {
      return res.json({
        ok: true,
        tournament: toPublicTournament(db.tournaments[idx]),
      });
    } else if (idx === -1) {
      db.tournaments.unshift(mergeTournamentVotes(tournament, null));
    } else {
      const merged = mergeTournamentVotes(
        mergePreservedAuctionLineups(tournament, db.tournaments[idx]),
        db.tournaments[idx]
      );
      if (db.tournaments[idx].status === 'inscricoes_abertas' &&
          merged.status === 'suico_em_andamento' && hasInvalidPokemonVoteTeams(merged)) {
        return res.status(409).json({ ok: false, error: 'Há equipes incompatíveis com os Pokémon banidos por votação.' });
      }
      db.tournaments[idx] = merged;
    }
    saveLocalDatabase(db);
    return res.json({
      ok: true,
      tournament: toPublicTournament(idx === -1 ? db.tournaments[0] : db.tournaments[idx]),
    });
  } catch (err) {
    console.error('Erro em PUT /api/tournaments:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao salvar campeonato.' });
  }
});

// ==========================================
// INTEGRAÇÃO POKÉMON SHOWDOWN (ARENA EM MODAL)
// ==========================================
const showdownBridge = new ShowdownBridge({
  updateTournamentAtomically,
});

const showdownLocalServer = createShowdownLocalServer({
  onBattleCreated: (info) => {
    tournamentReadCache.clear();
    showdownBridge.handleLocalBattleCreated(info);
  },
  onBattleWin: async (info) => {
    await showdownBridge.handleLocalBattleWin(info);
    tournamentReadCache.clear();
  },
  getFallbackTeamForNick: (userid) => showdownBridge.getFallbackTeamForNick(userid),
});

showdownBridge.showdownLocalServer = showdownLocalServer;

showdownLocalServer.registerExpressRoutes(app);

const tournamentReadCache = new Map();
const TOURNAMENT_READ_CACHE_TTL_MS = 1500;

async function loadTournamentAndMatch(tournamentId, matchId) {
  const now = Date.now();
  const cached = tournamentReadCache.get(tournamentId);
  let tournament = null;

  if (cached && now - cached.cachedAt < TOURNAMENT_READ_CACHE_TTL_MS) {
    tournament = cached.tournament;
  } else {
    if (pool) {
      const { rows } = await pool.query('SELECT data FROM gls_tournaments WHERE id = $1', [
        tournamentId,
      ]);
      tournament = rows[0]?.data ?? null;
    } else {
      const db = loadLocalDatabase();
      tournament = db.tournaments.find((t) => t.id === tournamentId) ?? null;
    }
    if (tournament) {
      tournamentReadCache.set(tournamentId, { tournament, cachedAt: now });
      if (tournamentReadCache.size > 32) {
        const oldestKey = tournamentReadCache.keys().next().value;
        if (oldestKey) tournamentReadCache.delete(oldestKey);
      }
    }
  }

  if (!tournament) return { tournament: null, match: null };
  const match = (tournament.matches || []).find((m) => m.id === matchId) ?? null;
  return { tournament, match };
}

app.post('/api/tournaments/:id/matches/:matchId/battle/prepare', async (req, res) => {
  try {
    const { id, matchId } = req.params;
    const authUserId = await accountUser(req);
    const bodyUserId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const userId = authUserId || bodyUserId;
    const mode = req.body?.mode === 'spectate' ? 'spectate' : 'player';

    if (!userId && mode !== 'spectate') {
      return res.status(401).json({ ok: false, error: 'Sessão inválida para iniciar batalha.' });
    }

    const { tournament, match } = await loadTournamentAndMatch(id, matchId);
    if (!tournament) {
      return res.status(404).json({ ok: false, error: 'Campeonato não encontrado.' });
    }
    if (!match) {
      return res.status(404).json({ ok: false, error: 'Partida não encontrada.' });
    }

    const isMatchParticipant =
      Boolean(userId) && (match.playerAId === userId || match.playerBId === userId);
    const effectiveSpectate = mode === 'spectate' || !isMatchParticipant;

    const session = effectiveSpectate
      ? showdownBridge.prepareSpectatorSession({
          tournament,
          match,
          userId,
          username: req.body?.username || 'Espectador',
        })
      : showdownBridge.preparePlayerSession({
          tournament,
          match,
          userId,
          fallbackTeamSnapshot: req.body?.teamSnapshot ?? null,
        });

    const clientBaseUrl = (
      process.env.SHOWDOWN_CLIENT_URL || '/showdown-client'
    ).replace(/\/$/, '');
    const roomParam = session.battleRoomId
      ? `&room=${encodeURIComponent(session.battleRoomId)}`
      : '';
    const battleUrl = `${clientBaseUrl}/index.html?embed=1&token=${encodeURIComponent(
      session.token
    )}${roomParam}`;

    return res.json({
      ok: true,
      battleUrl,
      status: session.status,
      battleRoomId: session.battleRoomId,
      gameNumber: session.gameNumber,
      role: session.role,
      playerAReady: session.playerAReady,
      playerBReady: session.playerBReady,
      bothPlayersReady: session.bothPlayersReady,
    });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível preparar a arena.',
    });
  }
});

app.post('/api/tournaments/:id/matches/:matchId/battle/leave', (req, res) => {
  const { id, matchId } = req.params;
  const { userId, gameNumber } = req.body ?? {};
  if (typeof userId === 'string' && userId) {
    showdownBridge.markPlayerLeave(id, matchId, userId, Number(gameNumber) || 1);
  }
  return res.json({ ok: true });
});

app.post('/api/tournaments/:id/matches/:matchId/battle/room', (req, res) => {
  const { id, matchId } = req.params;
  const { battleRoomId, gameNumber } = req.body ?? {};
  if (typeof battleRoomId === 'string' && battleRoomId.startsWith('battle-')) {
    tournamentReadCache.delete(id);
    showdownBridge.registerBattleRoom(id, matchId, battleRoomId, Number(gameNumber) || 1);
  }
  return res.json({ ok: true });
});

app.get('/api/showdown/assertion', async (req, res) => {
  try {
    const rawUserid = typeof req.query?.userid === 'string' ? req.query.userid : '';
    const rawChallstr = typeof req.query?.challstr === 'string' ? req.query.challstr : '';
    const userid = rawUserid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18);
    const challstr = rawChallstr.trim();

    if (!userid || !challstr || challstr.length > 512) {
      return res.status(400).json({ ok: false, error: 'Parâmetros de autenticação inválidos.' });
    }

    const upstreamUrl =
      `https://play.pokemonshowdown.com/api/getassertion?userid=${encodeURIComponent(userid)}` +
      `&challstr=${encodeURIComponent(challstr)}`;
    const upstreamRes = await fetch(upstreamUrl, {
      headers: { 'User-Agent': 'GLS-Tournament-Bridge/1.0' },
    });

    if (!upstreamRes.ok) {
      return res.status(502).json({
        ok: false,
        error: `Falha ao autenticar no loginserver do Showdown (HTTP ${upstreamRes.status}).`,
      });
    }

    const assertion = (await upstreamRes.text()).trim();
    if (!assertion || assertion.startsWith(';')) {
      return res.status(409).json({
        ok: false,
        error: 'Este apelido requer senha ou foi recusado pelo Showdown.',
        assertion,
      });
    }

    return res.json({ ok: true, assertion });
  } catch (err) {
    console.error('[ShowdownAssertion] Erro ao obter assertion:', err);
    return res.status(502).json({
      ok: false,
      error: 'Erro ao contatar o loginserver oficial do Pokémon Showdown.',
    });
  }
});

app.get('/api/tournaments/:id/matches/:matchId/battle/status', async (req, res) => {
  try {
    const { id, matchId } = req.params;
    const viewerUserId = typeof req.query?.userId === 'string' ? req.query.userId : '';

    const { tournament, match } = await loadTournamentAndMatch(id, matchId);
    if (!tournament) {
      return res.status(404).json({ ok: false, error: 'Campeonato não encontrado.' });
    }
    if (!match) {
      return res.status(404).json({ ok: false, error: 'Partida não encontrada.' });
    }

    const runtime = showdownBridge.getMatchBattleRuntimeStatus(
      tournament,
      match,
      viewerUserId
    );
    const activeBattleRoomId =
      runtime.battleRoomId || match.showdownBattleRoomId || null;

    return res.json({
      ok: true,
      isCompleted: Boolean(match.isCompleted),
      scoreA: match.scoreA ?? 0,
      scoreB: match.scoreB ?? 0,
      winnerId: match.winnerId ?? null,
      lastGameWinnerId: match.lastGameWinnerId ?? null,
      showdownBattleRoomId: activeBattleRoomId,
      battleRoomId: activeBattleRoomId,
      gameNumber: runtime.gameNumber,
      status: runtime.status,
      playerAReady: runtime.playerAReady,
      playerBReady: runtime.playerBReady,
      bothPlayersReady: runtime.bothPlayersReady,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Erro ao consultar status da batalha.' });
  }
});

app.delete('/api/tournaments/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Entre novamente para excluir o campeonato.' });
    }
    tournamentReadCache.delete(id);

    if (pool) {
      const client = await pool.connect();
      let transactionStarted = false;
      try {
        await client.query('BEGIN');
        transactionStarted = true;
        const { rows } = await client.query(
          'SELECT data FROM gls_tournaments WHERE id = $1 FOR UPDATE',
          [id]
        );
        const existing = rows[0]?.data;
        if (
          existing &&
          existing.organizerUserId &&
          existing.organizerUserId !== 'unknown' &&
          existing.organizerUserId !== callerId
        ) {
          await client.query('ROLLBACK');
          transactionStarted = false;
          return res.status(403).json({
            ok: false,
            error: 'Apenas o criador do campeonato pode excluí-lo.',
          });
        }
        await client.query('DELETE FROM gls_tournaments WHERE id = $1', [id]);
        await client.query(
          `INSERT INTO gls_deleted_tournaments (id, deleted_at)
           VALUES ($1, NOW())
           ON CONFLICT (id) DO UPDATE SET deleted_at = NOW()`,
          [id]
        );
        await client.query('COMMIT');
        transactionStarted = false;
      } catch (err) {
        if (transactionStarted) await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
      return res.json({ ok: true });
    }

    const db = loadLocalDatabase();
    const existing = db.tournaments.find((t) => t.id === id);
    if (
      existing &&
      existing.organizerUserId &&
      existing.organizerUserId !== 'unknown' &&
      existing.organizerUserId !== callerId
    ) {
      return res.status(403).json({
        ok: false,
        error: 'Apenas o criador do campeonato pode excluí-lo.',
      });
    }
    db.tournaments = db.tournaments.filter((t) => t.id !== id);
    db.deletedTournamentIds = Array.from(new Set([...(db.deletedTournamentIds || []), id]));
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em DELETE /api/tournaments:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao excluir campeonato.' });
  }
});

// ==========================================
// BATALHAS AMISTOSAS (AMIGOS OU POR NICK)
// ==========================================
async function lookupRegisteredUser({ userId = '', username = '' }) {
  const cleanId = typeof userId === 'string' ? userId.trim() : '';
  const cleanName = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!cleanId && !cleanName) return null;

  if (pool) {
    if (cleanId) {
      const { rows } = await pool.query(
        'SELECT id, username, normalized_username FROM gls_users WHERE id = $1 LIMIT 1',
        [cleanId]
      );
      if (rows[0]) return rows[0];
    }
    if (cleanName) {
      const { rows } = await pool.query(
        'SELECT id, username, normalized_username FROM gls_users WHERE normalized_username = $1 LIMIT 1',
        [cleanName]
      );
      return rows[0] || null;
    }
    return null;
  }

  const db = loadLocalDatabase();
  const users = Array.isArray(db.users) ? db.users : [];
  if (cleanId) {
    const byId = users.find((u) => u.id === cleanId);
    if (byId) return byId;
  }
  if (cleanName) {
    return (
      users.find(
        (u) => (u.normalizedUsername || String(u.username || '').toLowerCase()) === cleanName
      ) || null
    );
  }
  return null;
}

async function getAcceptedFriendIdsForUser(userId) {
  if (!userId) return new Set();
  if (pool) {
    const { rows } = await pool.query(
      `SELECT requester_id, addressee_id
       FROM gls_friendships
       WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)`,
      [userId]
    );
    const ids = new Set();
    for (const r of rows) {
      ids.add(r.requester_id === userId ? r.addressee_id : r.requester_id);
    }
    return ids;
  }

  const db = loadLocalDatabase();
  const ids = new Set();
  for (const f of db.friendships || []) {
    if (f.status !== 'accepted') continue;
    if (f.requesterId === userId) ids.add(f.addresseeId);
    else if (f.addresseeId === userId) ids.add(f.requesterId);
  }
  return ids;
}

function buildShowdownBattleUrl(token, battleRoomId = null) {
  const clientBaseUrl = (process.env.SHOWDOWN_CLIENT_URL || '/showdown-client').replace(/\/$/, '');
  const roomParam = battleRoomId ? `&room=${encodeURIComponent(battleRoomId)}` : '';
  return `${clientBaseUrl}/index.html?embed=1&token=${encodeURIComponent(token)}${roomParam}`;
}

app.get('/api/friendly-battles', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Faça login para ver batalhas amistosas.' });
    }
    presenceTracker.markOnline(callerId);
    res.setHeader('Cache-Control', 'no-store');
    const invites = showdownBridge.listFriendlyBattlesForUser(callerId);
    const friendIds = await getAcceptedFriendIdsForUser(callerId);
    const spectatableBattles = showdownBridge.listSpectatableFriendlyBattles(callerId, friendIds);
    return res.json({ ok: true, invites, spectatableBattles });
  } catch (err) {
    console.error('Erro em GET /api/friendly-battles:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao listar batalhas amistosas.' });
  }
});

app.post('/api/friendly-battles/invite', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Faça login para convidar para uma batalha.' });
    }
    presenceTracker.markOnline(callerId);

    const {
      targetUserId,
      targetUsername,
      battleFormat,
      generation,
      customRules,
      regulationSnapshot,
      teamSnapshot,
    } = req.body ?? {};
    const trimmedTargetName = typeof targetUsername === 'string' ? targetUsername.trim() : '';
    const trimmedTargetId = typeof targetUserId === 'string' ? targetUserId.trim() : '';

    if (!trimmedTargetId && !trimmedTargetName) {
      return res.status(400).json({ ok: false, error: 'Informe o nick ou selecione um amigo para desafiar.' });
    }

    const challenger = await lookupRegisteredUser({ userId: callerId });
    if (!challenger) {
      return res.status(401).json({ ok: false, error: 'Sua sessão não foi encontrada. Faça login novamente.' });
    }

    const target = await lookupRegisteredUser({
      userId: trimmedTargetId,
      username: trimmedTargetName,
    });
    if (!target) {
      return res.status(404).json({
        ok: false,
        error: `Treinador "${trimmedTargetName || trimmedTargetId}" não encontrado. Confira se o nick está correto.`,
      });
    }

    if (!presenceTracker.isOnline(target.id)) {
      return res.status(409).json({
        ok: false,
        error: `${target.username} está offline no momento. Só é possível desafiar treinadores online.`,
      });
    }

    const safeFormat = battleFormat === 'singles' ? 'singles' : 'doubles';
    const parsedGen = Number(generation);
    const safeGen = Number.isInteger(parsedGen) && parsedGen >= 1 && parsedGen <= 9 ? parsedGen : 9;

    const session = showdownBridge.createFriendlyBattle({
      challenger: { id: challenger.id, username: challenger.username },
      target: { id: target.id, username: target.username },
      battleFormat: safeFormat,
      generation: safeGen,
      customRules,
      regulationSnapshot: regulationSnapshot ?? null,
      teamSnapshot,
    });

    const battleUrl = buildShowdownBattleUrl(session.token, session.battleRoomId);
    return res.json({ ok: true, battleUrl, invite: session });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível criar o convite amistoso.',
    });
  }
});

app.post('/api/friendly-battles/:inviteId/accept', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Faça login para aceitar a batalha.' });
    }
    presenceTracker.markOnline(callerId);

    const { inviteId } = req.params;
    const { teamSnapshot } = req.body ?? {};
    const session = showdownBridge.acceptFriendlyBattle({
      inviteId,
      userId: callerId,
      teamSnapshot,
    });

    const battleUrl = buildShowdownBattleUrl(session.token, session.battleRoomId);
    return res.json({ ok: true, battleUrl, invite: session });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível aceitar a batalha amistosa.',
    });
  }
});

app.post('/api/friendly-battles/:inviteId/join', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Faça login para entrar na arena.' });
    }
    presenceTracker.markOnline(callerId);

    const { inviteId } = req.params;
    const { teamSnapshot } = req.body ?? {};
    const session = showdownBridge.joinFriendlyBattle({
      inviteId,
      userId: callerId,
      teamSnapshot: teamSnapshot ?? null,
    });

    const battleUrl = buildShowdownBattleUrl(session.token, session.battleRoomId);
    return res.json({ ok: true, battleUrl, invite: session });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível abrir a arena amistosa.',
    });
  }
});

app.post('/api/friendly-battles/:inviteId/decline', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Faça login para recusar ou cancelar o convite.' });
    }

    const { inviteId } = req.params;
    const invite = showdownBridge.declineFriendlyBattle({ inviteId, userId: callerId });
    return res.json({ ok: true, invite });
  } catch (err) {
    return res.status(403).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível recusar o convite.',
    });
  }
});

app.post('/api/friendly-battles/:inviteId/leave', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }

    const forfeit = Boolean(req.body?.forfeit);
    const summary = showdownBridge.leaveFriendlyBattle({
      inviteId: req.params.inviteId,
      userId: callerId,
      forfeit,
    });
    return res.json({ ok: true, battle: summary });
  } catch {
    return res.status(500).json({ ok: false, error: 'Erro ao sair da arena.' });
  }
});

app.post('/api/friendly-battles/:inviteId/forfeit', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }

    const summary = showdownBridge.forfeitFriendlyBattle({
      inviteId: req.params.inviteId,
      userId: callerId,
    });
    if (!summary) {
      return res.status(400).json({ ok: false, error: 'Batalha não encontrada ou usuário inválido.' });
    }
    return res.json({ ok: true, battle: summary });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao processar desistência.',
    });
  }
});

app.post('/api/friendly-battles/:inviteId/spectate', async (req, res) => {
  try {
    const callerId = await accountUser(req);
    if (!callerId) {
      return res.status(401).json({ ok: false, error: 'Faça login para assistir batalhas de amigos.' });
    }
    presenceTracker.markOnline(callerId);

    const { inviteId } = req.params;
    const friendIds = await getAcceptedFriendIdsForUser(callerId);
    const session = showdownBridge.prepareFriendlySpectatorSession({
      inviteId,
      userId: callerId,
      friendUserIds: friendIds,
    });

    const battleUrl = buildShowdownBattleUrl(session.token, session.battleRoomId);
    return res.json({ ok: true, battleUrl, invite: session, role: 'spectator' });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Não foi possível abrir o modo espectador.';
    const status = /amigos/i.test(message) ? 403 : 400;
    return res.status(status).json({ ok: false, error: message });
  }
});

app.get('/api/friendly-battles/:inviteId/status', async (req, res) => {
  try {
    const { inviteId } = req.params;
    let viewerId = await accountUser(req);
    let allowSpectator = false;

    if (typeof req.query?.token === 'string') {
      const payload = showdownBridge.verifySignedToken(req.query.token);
      if (payload && payload.kind === 'friendly' && payload.inviteId === inviteId && payload.userId) {
        if (!viewerId) viewerId = payload.userId;
        if (payload.role === 'spectator') allowSpectator = true;
      }
    }

    if (!viewerId) {
      return res.status(401).json({ ok: false, error: 'Acesso não autorizado a esta batalha.' });
    }

    const friendIds = await getAcceptedFriendIdsForUser(viewerId);
    res.setHeader('Cache-Control', 'no-store');
    const status = showdownBridge.getFriendlyBattleStatus({
      inviteId,
      userId: viewerId,
      allowSpectator,
      friendUserIds: friendIds,
    });
    if (!status) {
      return res.status(404).json({ ok: false, error: 'Batalha amistosa não encontrada.' });
    }

    return res.json({
      ok: true,
      ...status,
      gameNumber: status.gameNumber || 1,
      lastGameWinnerId: status.winnerId,
      showdownBattleRoomId: status.battleRoomId,
    });
  } catch (err) {
    console.error('Erro em GET /api/friendly-battles/:inviteId/status:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao consultar status da batalha amistosa.' });
  }
});

app.post('/api/friendly-battles/:inviteId/room', async (req, res) => {
  try {
    const { inviteId } = req.params;
    const { battleRoomId, token } = req.body ?? {};
    let viewerId = await accountUser(req);

    if (!viewerId && typeof token === 'string') {
      const payload = showdownBridge.verifySignedToken(token);
      if (payload && payload.kind === 'friendly' && payload.inviteId === inviteId && payload.userId) {
        viewerId = payload.userId;
      }
    }

    if (!viewerId) {
      return res.status(401).json({ ok: false, error: 'Acesso não autorizado.' });
    }

    if (typeof battleRoomId === 'string' && battleRoomId.startsWith('battle-')) {
      const updated = showdownBridge.registerFriendlyBattleRoom(inviteId, battleRoomId, viewerId);
      if (!updated) {
        return res.status(403).json({ ok: false, error: 'Você não participa desta batalha amistosa.' });
      }
    }
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: 'Erro ao registrar sala da batalha.' });
  }
});

// ==========================================
// MODO PVE (DESAFIO DIÁRIO, TORRE DE CHEFES & IA COMPETITIVA)
// ==========================================
async function getUserRecordById(userId) {
  if (!userId) return null;
  if (pool) {
    const { rows } = await pool.query(
      'SELECT id, username FROM gls_users WHERE id = $1 LIMIT 1',
      [userId]
    );
    return rows[0] ? { id: rows[0].id, username: rows[0].username } : null;
  }
  const db = loadLocalDatabase();
  const user = db.users.find((u) => u.id === userId);
  return user ? { id: user.id, username: user.username } : null;
}

const pveStorageAdapter = {
  async getPvEProfile(userId) {
    if (!userId) return null;
    if (pool) {
      const { rows } = await pool.query(
        'SELECT data FROM gls_pve_profiles WHERE user_id = $1',
        [userId]
      );
      return rows[0]?.data ?? null;
    }
    const db = loadLocalDatabase();
    return db.pveProfiles?.[userId] ?? null;
  },

  async getPvEProfilesForUsers(userIds) {
    const ids = Array.from(new Set((userIds || []).filter(Boolean)));
    if (ids.length === 0) return [];
    if (pool) {
      const { rows } = await pool.query(
        'SELECT data FROM gls_pve_profiles WHERE user_id = ANY($1::text[])',
        [ids]
      );
      return rows.map((r) => r.data).filter(Boolean);
    }
    const db = loadLocalDatabase();
    return ids.map((id) => db.pveProfiles?.[id]).filter(Boolean);
  },

  async savePvEProfile(profile) {
    if (!profile?.userId) return;
    if (pool) {
      await pool.query(
        `INSERT INTO gls_pve_profiles (user_id, data, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (user_id)
         DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [profile.userId, JSON.stringify(profile)]
      );
      return;
    }
    const db = loadLocalDatabase();
    db.pveProfiles = db.pveProfiles || {};
    db.pveProfiles[profile.userId] = profile;
    saveLocalDatabase(db);
  },

  async getPvEDailyEntry(userId, dateKey) {
    if (!userId || !dateKey) return null;
    if (pool) {
      const { rows } = await pool.query(
        'SELECT data FROM gls_pve_daily_entries WHERE user_id = $1 AND date_key = $2',
        [userId, dateKey]
      );
      return rows[0]?.data ?? null;
    }
    const db = loadLocalDatabase();
    return db.pveDailyEntries?.[`${userId}__${dateKey}`] ?? null;
  },

  async getPvEDailyEntriesForUsers(userIds, dateKey) {
    const ids = Array.from(new Set((userIds || []).filter(Boolean)));
    if (ids.length === 0 || !dateKey) return [];
    if (pool) {
      const { rows } = await pool.query(
        'SELECT data FROM gls_pve_daily_entries WHERE date_key = $1 AND user_id = ANY($2::text[])',
        [dateKey, ids]
      );
      return rows.map((r) => r.data).filter(Boolean);
    }
    const db = loadLocalDatabase();
    return ids
      .map((id) => db.pveDailyEntries?.[`${id}__${dateKey}`])
      .filter(Boolean);
  },

  async savePvEDailyEntry(entry) {
    if (!entry?.userId || !entry?.dateKey) return;
    if (pool) {
      await pool.query(
        `INSERT INTO gls_pve_daily_entries (user_id, date_key, data, updated_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (user_id, date_key)
         DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [entry.userId, entry.dateKey, JSON.stringify(entry)]
      );
      return;
    }
    const db = loadLocalDatabase();
    db.pveDailyEntries = db.pveDailyEntries || {};
    db.pveDailyEntries[`${entry.userId}__${entry.dateKey}`] = entry;
    saveLocalDatabase(db);
  },

  async getAcceptedFriendsForUser(userId) {
    if (!userId) return [];
    if (pool) {
      const { rows } = await pool.query(
        `SELECT requester_id, requester_username, addressee_id, addressee_username
         FROM gls_friendships
         WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)`,
        [userId]
      );
      return rows.map((row) =>
        row.requester_id === userId
          ? { userId: row.addressee_id, username: row.addressee_username }
          : { userId: row.requester_id, username: row.requester_username }
      );
    }
    const db = loadLocalDatabase();
    return (db.friendships || [])
      .filter(
        (f) => f.status === 'accepted' && (f.requesterId === userId || f.addresseeId === userId)
      )
      .map((f) =>
        f.requesterId === userId
          ? { userId: f.addresseeId, username: f.addresseeUsername }
          : { userId: f.requesterId, username: f.requesterUsername }
      );
  },
};

const pveManager = new PvEManager({
  showdownLocalServer,
  storage: pveStorageAdapter,
  aiDecisionDelayMs: 550,
});

app.get('/api/pve/overview', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida para acessar o modo PvE.' });
    }
    presenceTracker.markOnline(userId);
    const user = await getUserRecordById(userId);
    const overview = await pveManager.getOverviewForUser(userId, user?.username || 'Treinador');
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, ...overview });
  } catch (err) {
    console.error('Erro em GET /api/pve/overview:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao carregar dados do modo PvE.' });
  }
});

app.post('/api/pve/start', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida para iniciar batalha PvE.' });
    }
    presenceTracker.markOnline(userId);
    const user = await getUserRecordById(userId);
    const { mode, format, rentalOptionIndex } = req.body ?? {};
    const clientBaseUrl = (process.env.SHOWDOWN_CLIENT_URL || '/showdown-client').replace(/\/$/, '');

    const sessionInfo = await pveManager.startSession({
      userId,
      username: user?.username || 'Treinador',
      mode,
      format,
      rentalOptionIndex,
      clientBaseUrl,
    });

    return res.json({ ok: true, session: sessionInfo });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível iniciar a batalha PvE.',
    });
  }
});

app.post('/api/pve/tower/run/start', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida para iniciar a Torre.' });
    }
    presenceTracker.markOnline(userId);
    const { format, towerMode } = req.body ?? {};
    const result = await pveManager.startTowerRun({ userId, format, towerMode });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível iniciar a escalada Roguelike.',
    });
  }
});

app.post('/api/pve/tower/run/pick', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { choiceId, choiceIds, replaceIndex, skip, proceed } = req.body ?? {};
    const result = await pveManager.pickTowerChoice({
      userId,
      choiceId,
      choiceIds: Array.isArray(choiceIds) ? choiceIds : null,
      replaceIndex,
      skip: Boolean(skip),
      proceed: Boolean(proceed),
    });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível registrar a escolha.',
    });
  }
});

app.post('/api/pve/tower/run/augment/pick', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { augmentId } = req.body ?? {};
    const result = await pveManager.chooseTowerAugment({ userId, augmentId });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível confirmar o Augment.',
    });
  }
});

app.post('/api/pve/tower/run/augment/reroll', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { slotIndex } = req.body ?? {};
    const result = await pveManager.rerollTowerAugmentSlot({ userId, slotIndex });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível trocar esta carta de Augment.',
    });
  }
});

app.post('/api/pve/tower/run/evolve-branch', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { partyIndex, branchId, skip } = req.body ?? {};
    const result = await pveManager.chooseTowerBranchEvolution({
      userId,
      partyIndex,
      branchId,
      skip: Boolean(skip),
    });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível confirmar a evolução.',
    });
  }
});

app.post('/api/pve/tower/run/shop/buy', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { kind, partyIndex, itemName, moveSlotIndex, moveName, abilityName } = req.body ?? {};
    const result = await pveManager.buyTowerShop({
      userId,
      kind,
      partyIndex,
      itemName,
      moveSlotIndex,
      moveName,
      abilityName,
    });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível concluir a compra na loja.',
    });
  }
});

app.post('/api/pve/tower/run/shop/reroll', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const result = await pveManager.rerollTowerShopStock({ userId });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível atualizar a vitrine da loja.',
    });
  }
});

app.post('/api/pve/tower/run/enemy/select', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { tier } = req.body ?? {};
    const result = await pveManager.selectTowerEnemy({ userId, tier });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível selecionar o oponente.',
    });
  }
});

app.post('/api/pve/tower/run/shop/division', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { division } = req.body ?? {};
    const result = await pveManager.chooseTowerShopDivision({ userId, division });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível escolher a divisão da loja.',
    });
  }
});

app.post('/api/pve/tower/run/recruit/reroll', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const result = await pveManager.rerollTowerRecruitChoices({ userId });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível atualizar as opções de recrutamento.',
    });
  }
});

app.post('/api/pve/tower/run/abandon', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { runId } = req.body ?? {};
    const result = await pveManager.abandonTowerRun({ userId, runId: runId || null });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível apagar o save.',
    });
  }
});

app.post('/api/pve/tower/saves/load', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { runId } = req.body ?? {};
    const result = await pveManager.loadTowerSave({ userId, runId });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível carregar o save da Torre.',
    });
  }
});

app.post('/api/pve/tower/saves/pause', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const result = await pveManager.pauseTowerRun({ userId });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível voltar para a lista de saves.',
    });
  }
});

app.delete('/api/pve/tower/saves/:runId', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    presenceTracker.markOnline(userId);
    const { runId } = req.params;
    const result = await pveManager.deleteTowerSave({ userId, runId });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Não foi possível apagar o save da Torre.',
    });
  }
});

app.get('/api/pve/sessions/:sessionId/status', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = await accountUser(req);
    const token = typeof req.query?.token === 'string' ? req.query.token : '';

    const status = pveManager.getSessionStatus(sessionId, { userId, token });
    if (!status) {
      return res.status(404).json({ ok: false, error: 'Sessão PvE não encontrada.' });
    }
    if (status.forbidden) {
      return res.status(403).json({ ok: false, error: 'Acesso negado a esta sessão PvE.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json(status);
  } catch (err) {
    console.error('Erro em GET /api/pve/sessions/:sessionId/status:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao consultar status da batalha PvE.' });
  }
});

app.post('/api/pve/sessions/:sessionId/leave', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = await accountUser(req);
    if (!userId) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    }
    pveManager.leaveSession(sessionId, userId);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: 'Erro ao encerrar sessão PvE.' });
  }
});

app.post('/api/pve/sessions/:sessionId/room', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = await accountUser(req);
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const status = pveManager.getSessionStatus(sessionId, { userId, token });
    if (!status || status.forbidden) {
      return res.status(403).json({ ok: false, error: 'Acesso negado.' });
    }
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ ok: false, error: 'Erro ao confirmar sala PvE.' });
  }
});

// ==========================================
// SERVIR CLIENTE WEB DO POKÉMON SHOWDOWN (CONECTADO AO SERVIDOR OFICIAL SMOGON)
// ==========================================
const SHOWDOWN_CLIENT_ROOT = path.join(__dirname, '..', 'showdown', 'client-web');
const EMBED_SNIPPET_PATH = path.join(__dirname, '..', 'showdown', 'embed-snippet.html');

function isClassicShowdownClientHtml(filePath) {
  if (!fs.existsSync(filePath)) return false;
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return /new\s+App\s*\(/.test(content) && /client\.js/.test(content);
  } catch {
    return false;
  }
}

function resolveShowdownClientEntry() {
  const baseDirs = [
    path.join(SHOWDOWN_CLIENT_ROOT, 'play.pokemonshowdown.com'),
    path.join(SHOWDOWN_CLIENT_ROOT, 'dist', 'play.pokemonshowdown.com'),
    path.join(SHOWDOWN_CLIENT_ROOT, 'dist'),
    SHOWDOWN_CLIENT_ROOT,
  ];

  // smogon/pokemon-showdown-client renomeou index.html para caches/index-old.html e index-old.html.
  // Priorizamos o cliente clássico (que instancia window.app = new App()) e evitamos teams.pokemonshowdown.com/index.html.
  const entryCandidates = [
    path.join('caches', 'index-old.html'),
    'index-old.html',
    'index.html',
  ];

  for (const dir of baseDirs) {
    for (const relEntry of entryCandidates) {
      const candidate = path.join(dir, relEntry);
      if (isClassicShowdownClientHtml(candidate)) {
        return { clientDir: dir, entryFile: candidate };
      }
    }
  }

  return null;
}

function resolveShowdownClientDir() {
  const entry = resolveShowdownClientEntry();
  if (entry) return entry.clientDir;
  const playDir = path.join(SHOWDOWN_CLIENT_ROOT, 'play.pokemonshowdown.com');
  return fs.existsSync(playDir) ? playDir : null;
}

setInterval(() => {
  const now = Date.now();
  // Limpa salas pendentes antigas (> 2h) para evitar acúmulo em memória
  if (showdownBridge.pendingRooms) {
    for (const [key, state] of showdownBridge.pendingRooms.entries()) {
      const lastActivity = Math.max(state.playerA?.lastSeenAt || 0, state.playerB?.lastSeenAt || 0);
      if (lastActivity > 0 && now - lastActivity > 2 * 60 * 60 * 1000) {
        showdownBridge.pendingRooms.delete(key);
      }
    }
  }
}, 60 * 1000).unref();

const LOCAL_SHOWDOWN_SERVER_EXPR = `var _isHttps=location.protocol==='https:';var _port=location.port?Number(location.port):(_isHttps?443:80);var srv={id:'gls',host:location.hostname||'localhost',port:_port,httpport:_port,altport:_port,https:_isHttps,registered:true};`;

const OFFICIAL_SHOWDOWN_SERVER_BOOTSTRAP = `(function(){window.Config=window.Config||{};${LOCAL_SHOWDOWN_SERVER_EXPR}window.Config.defaultserver=srv;window.Config.server=srv;window.Config.sockjsprefix='/showdown';window.Config.roomsFirstOpenScript=function(){};})();`;

const PRE_APP_BOOTSTRAP_JS = `(function(){window.Config=window.Config||{};${LOCAL_SHOWDOWN_SERVER_EXPR}window.Config.defaultserver=srv;window.Config.server=srv;window.Config.sockjsprefix='/showdown';window.Config.roomsFirstOpenScript=function(){};if(window.Storage){window.Storage.origin=location.protocol+'//'+location.hostname;}})();`;

const SHOWDOWN_ASSET_CACHE = new Map();
const SHOWDOWN_ASSET_CACHE_MAX_ENTRIES = 140;

const SHOWDOWN_MIME_BY_EXT = {
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

function isValidShowdownAssetPath(relPath) {
  if (!relPath || relPath.includes('..') || relPath.startsWith('/')) return false;
  if (relPath === 'favicon.ico' || relPath === 'pokemonshowdownbeta.png') return true;
  return /^(?:js|style|data|config|fonts|sprites|fx|audio)\/[a-zA-Z0-9._/@-]+$/.test(relPath);
}

async function fetchShowdownAssetBuffer(relPath) {
  const cached = SHOWDOWN_ASSET_CACHE.get(relPath);
  if (cached) return cached;

  const ghPath = relPath.replace(/^js\/oldclient\//, 'src/oldclient/');
  const ghUrl = `https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/${ghPath}`;
  const psUrl = `https://play.pokemonshowdown.com/${relPath}`;

  // Arquivos estáticos de oldclient/lib/style sofrem HTTP 521 no Cloudflare da Smogon sem cachebuster;
  // priorizamos raw.githubusercontent.com para esses arquivos e play.pokemonshowdown.com para data/compilados.
  const preferGithub =
    relPath.startsWith('js/oldclient/') ||
    relPath.startsWith('js/lib/') ||
    relPath.startsWith('style/') ||
    relPath.startsWith('fonts/');

  const candidates = preferGithub ? [ghUrl, psUrl] : [psUrl, ghUrl];
  const ext = path.extname(relPath).toLowerCase();
  const contentType = SHOWDOWN_MIME_BY_EXT[ext] || 'application/octet-stream';

  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        headers: { 'User-Agent': 'GLS-Tournament-Bridge/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) continue;

      let buf = Buffer.from(await upstream.arrayBuffer());
      if (relPath === 'config/config.js') {
        buf = Buffer.concat([buf, Buffer.from(`\n;${OFFICIAL_SHOWDOWN_SERVER_BOOTSTRAP}\n`, 'utf-8')]);
      }

      const entry = { buf, contentType };
      if (SHOWDOWN_ASSET_CACHE.size >= SHOWDOWN_ASSET_CACHE_MAX_ENTRIES) {
        const oldestKey = SHOWDOWN_ASSET_CACHE.keys().next().value;
        if (oldestKey) SHOWDOWN_ASSET_CACHE.delete(oldestKey);
      }
      SHOWDOWN_ASSET_CACHE.set(relPath, entry);
      return entry;
    } catch {
      // Tenta próximo upstream
    }
  }

  return null;
}

function buildHostedShowdownClientHtml() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta id="viewport" name="viewport" content="width=device-width" />
  <title>Showdown!</title>
  <meta http-equiv="X-UA-Compatible" content="IE=Edge" />
  <link rel="shortcut icon" href="/showdown-client/ps/favicon.ico" id="dynamic-favicon" />
  <link rel="stylesheet" href="/showdown-client/ps/style/battle.css" />
  <link rel="stylesheet" href="/showdown-client/ps/style/oldclient.css" />
  <link rel="stylesheet" href="/showdown-client/ps/style/sim-types.css" />
  <link rel="stylesheet" href="/showdown-client/ps/style/utilichart.css" />
  <link rel="stylesheet" href="/showdown-client/ps/style/font-awesome.css" />
</head>
<body>
  <div id="header" class="header">
    <img class="logo" src="/showdown-client/ps/pokemonshowdownbeta.png" alt="Pokémon Showdown!" width="146" height="44" />
    <div class="maintabbarbottom"></div>
  </div>
  <div class="ps-room scrollable" id="mainmenu">
    <div class="mainmenuwrapper">
      <div class="leftmenu">
        <div class="mainmenu">
          <div id="loading-message" class="mainmessage">Initializing...</div>
        </div>
      </div>
      <div class="rightmenu"></div>
    </div>
  </div>
  <script>var LM = document.getElementById('loading-message'); if (LM) LM.innerHTML += ' DONE<br />Loading libraries...';</script>
  <script nomodule src="/showdown-client/ps/js/lib/ps-polyfill.js"></script>
  <script src="/showdown-client/ps/config/config.js"></script>
  <script src="/showdown-client/ps/js/lib/jquery-2.2.4.min.js"></script>
  <script src="/showdown-client/ps/js/lib/jquery-cookie.js"></script>
  <script src="/showdown-client/ps/js/lib/autoresize.jquery.min.js"></script>
  <script src="/showdown-client/ps/js/battle-sound.js"></script>
  <script src="/showdown-client/ps/js/lib/html-css-sanitizer-minified.js"></script>
  <script src="/showdown-client/ps/js/lib/lodash.core.js"></script>
  <script src="/showdown-client/ps/js/lib/backbone.js"></script>
  <script src="/showdown-client/ps/js/lib/d3.v3.min.js"></script>
  <script src="/showdown-client/ps/js/battledata.js"></script>
  <script src="/showdown-client/ps/js/oldclient/storage.js"></script>
  <script src="/showdown-client/ps/data/pokedex-mini.js"></script>
  <script src="/showdown-client/ps/data/typechart.js"></script>
  <script src="/showdown-client/ps/js/battle.js"></script>
  <script src="/showdown-client/ps/js/lib/sockjs-1.4.0-nwjsfix.min.js"></script>
  <script src="/showdown-client/ps/js/lib/color-thief.min.js"></script>
  <script src="/showdown-client/ps/data/commands.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-topbar.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-mainmenu.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-teambuilder.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-ladder.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-chat.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-chat-tournament.js"></script>
  <script src="/showdown-client/ps/js/battle-tooltips.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-battle.js"></script>
  <script src="/showdown-client/ps/js/oldclient/client-rooms.js"></script>
  <script src="/showdown-client/ps/data/graphics.js"></script>
  <script>
    var app;
    if (self === top) {
      app = new App();
    }
  </script>
  <script src="/showdown-client/ps/data/pokedex.js"></script>
  <script src="/showdown-client/ps/data/moves.js"></script>
  <script src="/showdown-client/ps/data/items.js"></script>
  <script src="/showdown-client/ps/data/abilities.js"></script>
  <script src="/showdown-client/ps/data/search-index.js"></script>
  <script src="/showdown-client/ps/data/teambuilder-tables.js"></script>
  <script src="/showdown-client/ps/js/battle-dex-search.js"></script>
  <script src="/showdown-client/ps/js/oldclient/search.js"></script>
  <script src="/showdown-client/ps/data/aliases.js" async></script>
</body>
</html>`;
}

const PRE_STORAGE_BOOTSTRAP_JS = `<script>(function(){window.Config=window.Config||{};${LOCAL_SHOWDOWN_SERVER_EXPR}window.Config.defaultserver=srv;window.Config.server=srv;window.Config.sockjsprefix='/showdown';window.Config.roomsFirstOpenScript=function(){};window.__glsOrigClientRoute=window.Config.routes&&window.Config.routes.client;if(window.Config.routes&&location.protocol==='https:'){window.Config.routes.client=location.hostname;}})();</script>`;

const POST_STORAGE_BOOTSTRAP_JS = `<script>(function(){if(window.Config&&window.Config.routes&&window.__glsOrigClientRoute){window.Config.routes.client=window.__glsOrigClientRoute;}if(window.Storage){window.Storage.origin=location.protocol+'//'+location.hostname;if(window.Storage.whenPrefsLoaded&&!window.Storage.whenPrefsLoaded.isLoaded){window.Storage.whenPrefsLoaded.load();}if(window.Storage.whenTeamsLoaded&&!window.Storage.whenTeamsLoaded.isLoaded){window.Storage.whenTeamsLoaded.load();}}document.querySelectorAll('iframe[src*="crossdomain.php"],iframe[src*="crossprotocol.html"]').forEach(function(el){el.remove();});})();</script>`;

function buildInjectedShowdownHtml(entryFile) {
  let html = entryFile ? fs.readFileSync(entryFile, 'utf-8') : buildHostedShowdownClientHtml();

  // Remove <base href="//play.pokemonshowdown.com/"> para evitar quebra de URLs relativas do embed
  html = html.replace(/<base\b[^>]*>/gi, '');

  // Remove o bloco inline do cliente desktop NW.js (nw.gui) e clean-cookies.php
  html = html.replace(/<script\b[^>]*>[\s\S]*?nw\.gui[\s\S]*?<\/script>/gi, '');
  html = html.replace(/<script\b[^>]*clean-cookies\.php[^>]*><\/script>/gi, '');

  // Redireciona assets JS/CSS/data/config do Showdown para o proxy same-origin (/showdown-client/ps/)
  // evitando bloqueio OpaqueResponseBlocking (Firefox) e HTTP 521 intermitente do Cloudflare.
  html = html.replace(
    /((?:src|href)=["'])(?:https?:)?\/\/play\.pokemonshowdown\.com\/(js|style|data|config|fonts)\//gi,
    '$1/showdown-client/ps/$2/'
  );

  // Permite execução dentro do iframe do modal do GLS sem redirecionar a janela principal
  html = html.replace(/if\s*\(\s*(?:window\.)?self\s*===\s*(?:window\.)?top\s*\)/g, 'if (true)');
  html = html.replace(/if\s*\(\s*(?:window\.)?self\s*!==?\s*(?:window\.)?top\s*\)/g, 'if (false)');
  html = html.replace(/if\s*\(\s*(?:window\.)?top\s*!==?\s*(?:window\.)?self\s*\)/g, 'if (false)');
  html = html.replace(/top\.location(?:\.href)?\s*=\s*[^;]+/g, 'void 0');
  html = html.replace(/top\.location\.replace\([^)]*\)/g, 'void 0');

  // storage.js executa Storage.initialize() imediatamente ao carregar; ajusta Config.routes.client
  // antes e restaura logo depois para evitar o iframe crossdomain.php e liberar whenPrefsLoaded.
  html = html.replace(
    /(<script\b[^>]*storage\.js[^>]*><\/script>)/i,
    `${PRE_STORAGE_BOOTSTRAP_JS}\n$1\n${POST_STORAGE_BOOTSTRAP_JS}`
  );

  // Garante Config.server (HTTPS porta 443) e window.app antes de new App()
  html = html.replace(
    /(?<![.\w$])(?:window\.)?app\s*=\s*new\s+App\s*\(\s*\)\s*;?/,
    `${PRE_APP_BOOTSTRAP_JS}\nwindow.app = app = new App();`
  );

  const headCfg =
    `<script>(function(){window.__glsInitialSearch=window.location.search||'';window.Config=window.Config||{};${LOCAL_SHOWDOWN_SERVER_EXPR}window.Config.defaultserver=srv;window.Config.server=srv;window.Config.sockjsprefix='/showdown';window.Config.roomsFirstOpenScript=function(){};var isEmbed=/(?:\\?|&)embed=1(?:&|$)/.test(window.__glsInitialSearch);if(isEmbed){try{var _origReplaceState=window.history&&window.history.replaceState;if(typeof _origReplaceState==='function'){window.history.replaceState=function(state,title,url){if(typeof url==='string'&&url===window.location.pathname&&window.__glsInitialSearch){return _origReplaceState.call(this,state,title,url+window.__glsInitialSearch);}return _origReplaceState.apply(this,arguments);};}}catch(_){}document.documentElement.classList.add('dark','gls-embed-root');document.documentElement.style.colorScheme='dark';try{var raw=localStorage.getItem('showdown_prefs');var prefs=raw?JSON.parse(raw):{};if(!prefs||typeof prefs!=='object')prefs={};prefs.dark=true;prefs.theme='dark';prefs.mute=true;prefs.effectvolume=0;prefs.musicvolume=0;prefs.notifvolume=0;localStorage.setItem('showdown_prefs',JSON.stringify(prefs));localStorage.setItem('showdown_dark','1');}catch(_){}window.__glsAllowAudio=false;try{var origPlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(!window.__glsAllowAudio){this.muted=true;this.volume=0;}return origPlay.apply(this,arguments);};}catch(_){}}})();</script>`;
  if (!html.includes('gls-embed-root')) {
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${headCfg}`);
    } else if (/<!doctype[^>]*>/i.test(html)) {
      html = html.replace(/<!doctype[^>]*>/i, (m) => `${m}\n${headCfg}`);
    } else {
      html = `${headCfg}\n${html}`;
    }
  }

  if (fs.existsSync(EMBED_SNIPPET_PATH) && !html.includes('initTournamentEmbed')) {
    const snippet = fs.readFileSync(EMBED_SNIPPET_PATH, 'utf-8');
    const idx = html.toLowerCase().lastIndexOf('</body>');
    html =
      idx >= 0
        ? html.slice(0, idx) + snippet + '\n' + html.slice(idx)
        : html + '\n' + snippet;
  }

  return html;
}

app.get(['/showdown-client', '/showdown-client/', '/showdown-client/index.html'], (req, res) => {
  const entry = resolveShowdownClientEntry();

  try {
    const html = buildInjectedShowdownHtml(entry?.entryFile || null);
    return res.type('html').send(html);
  } catch (err) {
    console.error('[ShowdownClient] Erro ao montar HTML da arena:', err);
    return res.status(500).send('Erro ao carregar cliente do Pokémon Showdown.');
  }
});

app.get('/showdown-client/ps/*', async (req, res) => {
  const relPath = String(req.params[0] || '').replace(/^\/+/, '');
  if (!isValidShowdownAssetPath(relPath)) {
    return res.status(400).send('Asset inválido.');
  }

  const asset = await fetchShowdownAssetBuffer(relPath);
  if (!asset) {
    return res.status(502).send('Não foi possível obter asset do Pokémon Showdown.');
  }

  res.setHeader('Content-Type', asset.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(asset.buf);
});

app.get('/showdown-client/config/config.js', (req, res, next) => {
  const clientDir = resolveShowdownClientDir();
  if (!clientDir) return next();
  const cfgPath = path.join(clientDir, 'config', 'config.js');
  if (!fs.existsSync(cfgPath)) return next();
  try {
    const rawCfg = fs.readFileSync(cfgPath, 'utf-8');
    const override = `\n;${OFFICIAL_SHOWDOWN_SERVER_BOOTSTRAP}\n`;
    return res.type('application/javascript').send(rawCfg + override);
  } catch {
    return next();
  }
});

app.use('/showdown-client', (req, res, next) => {
  const clientDir = resolveShowdownClientDir();
  if (!clientDir) return next();
  return express.static(clientDir, { index: false })(req, res, next);
});

// Evita que JS/CSS ausentes de /showdown-client caiam no fallback HTML do React
app.use('/showdown-client', (_req, res) => {
  return res.status(404).send('Asset do Pokémon Showdown não encontrado.');
});

// ==========================================
// SERVIR FRONT-END BUILDADO (VITE DIST)
// ==========================================
app.use(express.static(DIST_DIR));

app.use((req, res, next) => {
  const clientDir = resolveShowdownClientDir();
  if (!clientDir) return next();
  return express.static(clientDir, { index: false })(req, res, next);
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ ok: false, error: 'Rota de API não encontrada.' });
  }

  const indexPath = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }

  return res.status(503).send(
    'Build do front-end não encontrado. Execute "npm run build" antes de iniciar o servidor.'
  );
});

async function startServer() {
  const httpServer = http.createServer(app);
  showdownLocalServer.attachToHttpServer(httpServer);

  await new Promise((resolve) => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`[1/3] Porta HTTP ${PORT} aberta para o Render.`);
      resolve();
    });
  });

  if (pool) {
    try {
      await initPostgresDatabase();
      console.log('[2/3] Banco PostgreSQL inicializado com sucesso.');
    } catch (pgErr) {
      console.error('[2/3] Falha ao conectar no PostgreSQL (usando fallback local db.json):', pgErr.message);
      pool = null;
      ensureDataDir();
      loadLocalDatabase();
    }
  } else {
    ensureDataDir();
    loadLocalDatabase();
    console.log('[2/3] Banco local JSON carregado.');
  }

  showdownBridge.connect();

  const bootRss = Math.round(process.memoryUsage().rss / 1024 / 1024);
  console.log(`[3/3] Servidor GLS online! (RAM: ${bootRss} MB | Simulador Pokémon Showdown integrado)`);
  console.log(`\n  >>> Acesse: http://localhost:${PORT} <<<\n`);
}

startServer().catch((err) => {
  console.error('Erro na rotina de inicialização:', err);
});
