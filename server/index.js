import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  cancelOpenPokemonVotes,
  cancelPokemonVote,
  castPokemonVote,
  clearPokemonVoteHistory,
  deletePokemonVote,
  hasInvalidPokemonVoteTeams,
  mergeTournamentVotes,
  proposePokemonVote,
} from './tournamentPokemonVotes.js';
import { ShowdownBridge } from './showdownBridge.js';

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

  return { users, friendships, messages, tournaments: [], accountSessions: [], accountData: {} };
}

function toPublicUser(u) {
  return {
    id: u.id,
    username: u.username,
    normalizedUsername: u.normalizedUsername || u.username.toLowerCase(),
    passwordHash: '',
    salt: '',
    createdAt: u.createdAt,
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
      accountSessions: Array.isArray(parsed.accountSessions) ? parsed.accountSessions : [],
      accountData: parsed.accountData && typeof parsed.accountData === 'object' ? parsed.accountData : {},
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

const SHOWDOWN_INTERNAL_HOST = '127.0.0.1';
const SHOWDOWN_INTERNAL_PORT = Number(process.env.SHOWDOWN_INTERNAL_PORT) || 8000;

const app = express();
app.use(cors());

app.get(['/healthz', '/api/health'], (_req, res) => {
  const mem = process.memoryUsage();
  const showdownState = showdownStartingPromise
    ? 'starting'
    : showdownChildProcess && !showdownChildProcess.killed
    ? 'running'
    : 'sleeping';

  res.status(200).json({
    ok: true,
    status: 'up',
    rssMB: Math.round(mem.rss / 1024 / 1024),
    heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
    showdownState,
    showdownBridgeConnected: Boolean(showdownBridge?.connected),
    showdownChildPid: showdownChildProcess?.pid || null,
  });
});

// Proxy reverso HTTP para o simulador Showdown interno (SockJS /info, /xhr, etc.)
app.use('/showdown', async (req, res) => {
  touchShowdownActivity();
  await ensureShowdownServerRunning({ waitForReady: true, timeoutMs: 20000 }).catch(() => {});
  if (res.writableEnded || res.headersSent) return;

  const targetPath = req.originalUrl || `/showdown${req.url || ''}`;
  const headers = { ...req.headers };
  delete headers.host;

  const chunks = [];
  let bodyRead = false;
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    bodyRead = true;
  });
  req.on('error', () => {});

  const forwardAttempt = (attempt) => {
    if (res.writableEnded || res.headersSent) return;

    const proxyReq = http.request(
      {
        hostname: SHOWDOWN_INTERNAL_HOST,
        port: SHOWDOWN_INTERNAL_PORT,
        path: targetPath,
        method: req.method,
        headers,
      },
      (proxyRes) => {
        if (!res.headersSent) {
          res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        }
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', () => {
      if (res.writableEnded || res.headersSent) return;
      if (attempt < 10) {
        ensureShowdownServerRunning({ waitForReady: false }).catch(() => {});
        setTimeout(() => forwardAttempt(attempt + 1), 400);
        return;
      }
      res.status(503).json({
        ok: false,
        error: 'Simulador Pokémon Showdown ainda está iniciando. Tente novamente em instantes.',
      });
    });

    if (bodyRead) {
      if (chunks.length > 0) {
        proxyReq.write(Buffer.concat(chunks));
      }
      proxyReq.end();
    } else {
      req.pipe(proxyReq);
    }
  };

  forwardAttempt(1);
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
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao encerrar sessão da conta:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao encerrar sessão da conta.' });
  }
});

app.get('/api/account-data', async (req, res) => {
  try {
    const userId = await accountUser(req);
    if (!userId) return res.status(401).json({ ok: false, error: 'Entre novamente para sincronizar seus dados.' });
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
app.get('/api/users', async (_req, res) => {
  try {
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
      }));
      return res.json({ ok: true, users });
    }

    const db = loadLocalDatabase();
    const publicUsers = db.users
      .map(toPublicUser)
      .sort((a, b) => a.username.localeCompare(b.username));
    return res.json({ ok: true, users: publicUsers });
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

      return res.status(201).json({
        ok: true,
        session: { userId: id, username: trimmed, token: await createAccountToken(id) },
        user: {
          id,
          username: trimmed,
          normalizedUsername: normalized,
          passwordHash: '',
          salt: '',
          createdAt,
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

    return res.status(201).json({
      ok: true,
      session: { userId: newUser.id, username: newUser.username, token: await createAccountToken(newUser.id) },
      user: toPublicUser(newUser),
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

    return res.json({
      ok: true,
      session: { userId: user.id, username: user.username, token: await createAccountToken(user.id) },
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
    const viewerUserId =
      typeof req.query?.viewerUserId === 'string' && req.query.viewerUserId
        ? req.query.viewerUserId
        : null;
    if (pool) {
      const { rows } = await pool.query(
        'SELECT data FROM gls_tournaments ORDER BY updated_at DESC'
      );
      return res.json({
        ok: true,
        tournaments: rows.map((r) => toPublicTournament(r.data, viewerUserId)),
      });
    }

    const db = loadLocalDatabase();
    return res.json({
      ok: true,
      tournaments: db.tournaments.map((tournament) =>
        toPublicTournament(tournament, viewerUserId)
      ),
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
    const battleUrl = `${clientBaseUrl}/?embed=1&token=${encodeURIComponent(
      session.token
    )}${roomParam}`;

    // Acorda o simulador Showdown imediatamente em segundo plano enquanto o cliente carrega
    touchShowdownActivity();
    ensureShowdownServerRunning({ waitForReady: false }).catch(() => {});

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
    touchShowdownActivity();
    tournamentReadCache.delete(id);
    showdownBridge.registerBattleRoom(id, matchId, battleRoomId, Number(gameNumber) || 1);
    if (typeof global.gc === 'function') global.gc();
  }
  return res.json({ ok: true });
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

    if (runtime.playerAReady || runtime.playerBReady || activeBattleRoomId) {
      touchShowdownActivity();
      ensureShowdownServerRunning({ waitForReady: false }).catch(() => {});
    }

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

app.get('/api/tournaments/:id/matches/:matchId/battle/chat', (req, res) => {
  const { id, matchId } = req.params;
  return res.json({
    ok: true,
    messages: showdownBridge.getChatMessages(id, matchId),
  });
});

app.post('/api/tournaments/:id/matches/:matchId/battle/chat', async (req, res) => {
  try {
    const { id, matchId } = req.params;
    const authUserId = await accountUser(req);
    const bodyUserId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const userId = authUserId || bodyUserId;
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const text = typeof req.body?.text === 'string' ? req.body.text : '';

    const { tournament, match } = await loadTournamentAndMatch(id, matchId);
    if (!tournament || !match) {
      return res.status(404).json({ ok: false, error: 'Partida não encontrada.' });
    }

    const message = showdownBridge.appendChatMessage({
      tournament,
      match,
      userId,
      username,
      text,
    });

    return res.json({ ok: true, message });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao enviar mensagem.',
    });
  }
});

app.delete('/api/tournaments/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (pool) {
      await pool.query('DELETE FROM gls_tournaments WHERE id = $1', [id]);
      return res.json({ ok: true });
    }

    const db = loadLocalDatabase();
    db.tournaments = db.tournaments.filter((t) => t.id !== id);
    saveLocalDatabase(db);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro em DELETE /api/tournaments:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao excluir campeonato.' });
  }
});

// ==========================================
// SERVIR CLIENTE WEB DO POKÉMON SHOWDOWN
// ==========================================
const SHOWDOWN_CLIENT_ROOT = path.join(__dirname, '..', 'showdown', 'client-web');
const SHOWDOWN_SERVER_ROOT = path.join(__dirname, '..', 'showdown', 'server-sim');
const EMBED_SNIPPET_PATH = path.join(__dirname, '..', 'showdown', 'embed-snippet.html');

function resolveShowdownClientDir() {
  const directCandidates = [
    path.join(SHOWDOWN_CLIENT_ROOT, 'play.pokemonshowdown.com'),
    path.join(SHOWDOWN_CLIENT_ROOT, 'dist', 'play.pokemonshowdown.com'),
    path.join(SHOWDOWN_CLIENT_ROOT, 'dist'),
    SHOWDOWN_CLIENT_ROOT,
  ];

  for (const dir of directCandidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }

  // Busca em subpastas até profundidade 3 caso o build do Showdown gere outro diretório
  if (fs.existsSync(SHOWDOWN_CLIENT_ROOT)) {
    const queue = [{ dir: SHOWDOWN_CLIENT_ROOT, depth: 0 }];
    while (queue.length > 0) {
      const { dir, depth } = queue.shift();
      if (depth > 3) continue;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const sub = path.join(dir, entry.name);
        if (fs.existsSync(path.join(sub, 'index.html'))) {
          return sub;
        }
        queue.push({ dir: sub, depth: depth + 1 });
      }
    }
  }

  return null;
}

function ensureShowdownClientBuilt() {
  let dir = resolveShowdownClientDir();
  if (dir) return dir;

  const buildScript = path.join(SHOWDOWN_CLIENT_ROOT, 'build');
  if (fs.existsSync(buildScript)) {
    try {
      const pkgFile = path.join(SHOWDOWN_CLIENT_ROOT, 'package.json');
      const nodeModulesDir = path.join(SHOWDOWN_CLIENT_ROOT, 'node_modules');
      if (fs.existsSync(pkgFile) && !fs.existsSync(nodeModulesDir)) {
        console.log('[ShowdownClient] Instalando dependências de showdown/client-web...');
        execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund'], {
          cwd: SHOWDOWN_CLIENT_ROOT,
          stdio: 'inherit',
        });
      }

      console.log('[ShowdownClient] Compilando cliente web do Pokémon Showdown automaticamente...');
      execFileSync(process.execPath, ['build'], {
        cwd: SHOWDOWN_CLIENT_ROOT,
        stdio: 'inherit',
      });
      dir = resolveShowdownClientDir();
      if (dir) {
        console.log(`[ShowdownClient] Cliente compilado com sucesso em: ${dir}`);
      }
    } catch (err) {
      console.error('[ShowdownClient] Falha ao compilar cliente web:', err.message);
    }
  }
  return dir;
}

function isTcpPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.setTimeout(600);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const SHOWDOWN_IDLE_TIMEOUT_MS = Number(process.env.SHOWDOWN_IDLE_TIMEOUT_MS) || 10 * 60 * 1000;
let lastShowdownActivityAt = Date.now();
let allowShowdownBridgeReconnect = true;

const originalBridgeConnect = showdownBridge.connect.bind(showdownBridge);
showdownBridge.connect = () => {
  if (!allowShowdownBridgeReconnect) return;
  originalBridgeConnect();
};

function touchShowdownActivity() {
  lastShowdownActivityAt = Date.now();
}

function stubShowdownChatPlugins(pluginsDir) {
  if (!fs.existsSync(pluginsDir)) return 0;
  let stubbedCount = 0;
  const stubContent = "'use strict';\n// Desativado pelo GLS para economizar memória RAM\nmodule.exports = {};\n";

  const stack = [pluginsDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.endsWith('.d.ts')) {
        try {
          const current = fs.readFileSync(fullPath, 'utf-8');
          if (!current.includes('Desativado pelo GLS')) {
            fs.writeFileSync(fullPath, stubContent, 'utf-8');
            stubbedCount += 1;
          }
        } catch {
          // ignora arquivo bloqueado
        }
      }
    }
  }
  return stubbedCount;
}

function pruneShowdownServerFootprint() {
  if (!fs.existsSync(SHOWDOWN_SERVER_ROOT)) return;

  // 1. Neutraliza plugins opcionais de chat (trivia, mafia, datasearch, etc.)
  const distPluginsDir = path.join(SHOWDOWN_SERVER_ROOT, 'dist', 'server', 'chat-plugins');
  const stubbed = stubShowdownChatPlugins(distPluginsDir);
  if (stubbed > 0) {
    console.log(`[ShowdownSim] ${stubbed} plugins opcionais neutralizados para economia de RAM.`);
  }

  // 2. Neutraliza geradores de Random Battles
  const distRandomBattlesDir = path.join(SHOWDOWN_SERVER_ROOT, 'dist', 'data', 'random-battles');
  const stubbedRb = stubShowdownChatPlugins(distRandomBattlesDir);
  if (stubbedRb > 0) {
    console.log(`[ShowdownSim] ${stubbedRb} módulos de random-battles neutralizados.`);
  }

  // 3. Remove TODOS os mods de gerações antigas/OMs (Gen 9 Custom Game usa apenas o Dex base)
  let removedMods = 0;
  for (const modsRelPath of [path.join('dist', 'data', 'mods'), path.join('data', 'mods')]) {
    const modsDir = path.join(SHOWDOWN_SERVER_ROOT, modsRelPath);
    if (!fs.existsSync(modsDir)) continue;
    try {
      for (const entry of fs.readdirSync(modsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        fs.rmSync(path.join(modsDir, entry.name), { recursive: true, force: true });
        removedMods += 1;
      }
    } catch {
      // ignora erro de limpeza de mods
    }
  }
  if (removedMods > 0) {
    console.log(`[ShowdownSim] ${removedMods} pastas de mods removidas (economia de ~110 MB RAM).`);
  }

  // 4. Esvazia tabelas gigantes não usadas em Custom Game (learnsets.js ~90MB RAM, formats-data.js ~40MB RAM, text/* ~30MB RAM)
  const heavyDataStubs = [
    ['dist/data/learnsets.js', "'use strict';\n// Neutralizado pelo GLS (Custom Game não valida learnsets)\nexports.Learnsets = {};\n"],
    ['dist/data/formats-data.js', "'use strict';\n// Neutralizado pelo GLS\nexports.FormatsData = {};\n"],
    ['dist/data/text/pokedex.js', "'use strict';\nexports.PokedexText = {};\n"],
    ['dist/data/text/moves.js', "'use strict';\nexports.MovesText = {};\n"],
    ['dist/data/text/items.js', "'use strict';\nexports.ItemsText = {};\n"],
    ['dist/data/text/abilities.js', "'use strict';\nexports.AbilitiesText = {};\n"],
    ['dist/data/text/default.js', "'use strict';\nexports.DefaultText = {};\n"],
  ];
  let stubbedDataCount = 0;
  for (const [relPath, stubCode] of heavyDataStubs) {
    const fullPath = path.join(SHOWDOWN_SERVER_ROOT, ...relPath.split('/'));
    if (!fs.existsSync(fullPath)) continue;
    try {
      const cur = fs.readFileSync(fullPath, 'utf-8');
      if (cur.length > 512) {
        fs.writeFileSync(fullPath, stubCode, 'utf-8');
        stubbedDataCount += 1;
      }
    } catch {
      // ignora erro de escrita
    }
  }
  if (stubbedDataCount > 0) {
    console.log(`[ShowdownSim] ${stubbedDataCount} tabelas pesadas do Dex compactadas (economia de ~150 MB RAM).`);
  }

  // 5. Filtra dist/config/formats.js para manter apenas formatos Custom Game (Gen 9 Singles/Doubles)
  const distFormatsPath = path.join(SHOWDOWN_SERVER_ROOT, 'dist', 'config', 'formats.js');
  if (fs.existsSync(distFormatsPath)) {
    try {
      const rawFmt = fs.readFileSync(distFormatsPath, 'utf-8');
      if (!rawFmt.includes('GLS-FILTERED-FORMATS')) {
        const pruneScript = [
          "const fs = require('fs');",
          `const p = ${JSON.stringify(distFormatsPath)};`,
          "const mod = require(p);",
          "const list = Array.isArray(mod.Formats) ? mod.Formats : [];",
          "const kept = list.filter((f) => f && typeof f.name === 'string' && /^\\[Gen 9\\] (Doubles )?Custom Game$/i.test(f.name));",
          "if (kept.length > 0) {",
          "  const out = '// GLS-FILTERED-FORMATS\\nexports.Formats = ' + JSON.stringify(kept, null, 2) + ';\\n';",
          "  fs.writeFileSync(p, out, 'utf-8');",
          "  console.log('[ShowdownSim] Formatos reduzidos para ' + kept.length + ' modos Gen 9 Custom Game.');",
          "}",
        ].join(' ');
        execFileSync(process.execPath, ['-e', pruneScript], {
          cwd: SHOWDOWN_SERVER_ROOT,
          stdio: 'inherit',
        });
      }
    } catch (err) {
      console.warn('[ShowdownSim] Aviso ao filtrar formatos:', err.message);
    }
  }

  // 6. Remove pastas temporárias de logs/SQLite caso existam
  for (const dirName of ['logs', 'databases', '.build-cache']) {
    const targetDir = path.join(SHOWDOWN_SERVER_ROOT, dirName);
    try {
      if (fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
    } catch {
      // ignora erro de limpeza
    }
  }
}

function ensureShowdownServerConfig() {
  if (!fs.existsSync(SHOWDOWN_SERVER_ROOT)) return;
  const cfgDir = path.join(SHOWDOWN_SERVER_ROOT, 'config');
  const cfgFile = path.join(cfgDir, 'config.js');
  const exampleFile = path.join(cfgDir, 'config-example.js');

  try {
    if (!fs.existsSync(cfgFile) && fs.existsSync(exampleFile)) {
      fs.copyFileSync(exampleFile, cfgFile);
    }
    if (fs.existsSync(cfgFile)) {
      const content = fs.readFileSync(cfgFile, 'utf-8');
      if (!content.includes('GLS-RENDER-CONFIG-V16')) {
        const extra = [
          '',
          '// GLS-RENDER-CONFIG-V16 — Execução 100% single-process (sem processo filho de simulação)',
          `exports.port = ${SHOWDOWN_INTERNAL_PORT};`,
          "exports.bindaddress = '127.0.0.1';",
          'exports.noguestsecurity = true;',
          'exports.nothrottle = true;',
          'exports.allowrequestingties = true;',
          'exports.workers = 0;',
          'exports.simulatorprocesses = 0;',
          'exports.usesqlite = false;',
          'exports.usesqlitechat = false;',
          'exports.backuplogs = false;',
          'exports.logchat = false;',
          'exports.logchallenges = false;',
          'exports.loguserstats = false;',
          'exports.nofswatcher = true;',
          'exports.watchconfig = false;',
          '',
        ].join('\n');
        fs.appendFileSync(cfgFile, extra, 'utf-8');
      }
    }
  } catch (err) {
    console.warn('[ShowdownSim] Não foi possível ajustar config/config.js:', err.message);
  }

  pruneShowdownServerFootprint();
}

let showdownChildProcess = null;
let showdownStartingPromise = null;

function waitForShowdownPort(timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const check = async () => {
      if (!showdownChildProcess || showdownChildProcess.killed) {
        resolve(false);
        return;
      }
      const open = await isTcpPortOpen(SHOWDOWN_INTERNAL_PORT, SHOWDOWN_INTERNAL_HOST);
      if (open) {
        resolve(true);
        return;
      }
      if (Date.now() >= deadline) {
        resolve(false);
        return;
      }
      setTimeout(check, 250);
    };
    check();
  });
}

async function ensureShowdownServerRunning({ waitForReady = true, timeoutMs = 10000 } = {}) {
  touchShowdownActivity();
  allowShowdownBridgeReconnect = true;

  if (showdownChildProcess && !showdownChildProcess.killed) {
    if (showdownStartingPromise && waitForReady) {
      return showdownStartingPromise;
    }
    return true;
  }

  if (showdownStartingPromise) {
    return waitForReady ? showdownStartingPromise : true;
  }

  showdownStartingPromise = (async () => {
    try {
      const alreadyUp = await isTcpPortOpen(SHOWDOWN_INTERNAL_PORT, SHOWDOWN_INTERNAL_HOST);
      if (alreadyUp) {
        if (!showdownBridge.connected) showdownBridge.connect();
        return true;
      }

      if (!fs.existsSync(SHOWDOWN_SERVER_ROOT)) {
        console.warn('[ShowdownSim] Diretório showdown/server-sim não encontrado.');
        return false;
      }

      ensureShowdownServerConfig();

      const entryScript = path.join(SHOWDOWN_SERVER_ROOT, 'pokemon-showdown');
      if (!fs.existsSync(entryScript)) {
        console.warn('[ShowdownSim] Arquivo showdown/server-sim/pokemon-showdown não encontrado.');
        return false;
      }

      if (typeof global.gc === 'function') {
        global.gc();
      }
      const rssNow = Math.round(process.memoryUsage().rss / 1024 / 1024);
      console.log(`[ShowdownSim] Iniciando simulador leve na porta ${SHOWDOWN_INTERNAL_PORT} (RAM GLS atual: ${rssNow} MB)...`);
      const child = spawn(
        process.execPath,
        ['--max-old-space-size=128', entryScript],
        {
          cwd: SHOWDOWN_SERVER_ROOT,
          env: {
            ...process.env,
            PORT: String(SHOWDOWN_INTERNAL_PORT),
            NODE_OPTIONS: '--max-old-space-size=128',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      );

      showdownChildProcess = child;

      child.stdout?.on('data', (chunk) => {
        const text = chunk.toString().trim();
        if (text) console.log(`[ShowdownSim] ${text}`);
      });

      child.stderr?.on('data', (chunk) => {
        const text = chunk.toString().trim();
        if (text) console.warn(`[ShowdownSim] ${text}`);
      });

      child.on('error', (err) => {
        console.error('[ShowdownSim] Erro ao iniciar processo filho:', err.message);
        if (showdownChildProcess === child) showdownChildProcess = null;
      });

      child.on('exit', (code, signal) => {
        console.warn(`[ShowdownSim] Processo encerrado (código ${code}, sinal ${signal || 'nenhum'}).`);
        if (showdownChildProcess === child) {
          showdownChildProcess = null;
        }
      });

      const cleanupChild = () => {
        if (showdownChildProcess && !showdownChildProcess.killed) {
          showdownChildProcess.kill('SIGTERM');
        }
      };
      process.once('exit', cleanupChild);
      process.once('SIGINT', cleanupChild);
      process.once('SIGTERM', cleanupChild);

      const ready = await waitForShowdownPort(timeoutMs);
      if (ready && !showdownBridge.connected) {
        showdownBridge.connect();
      }
      return ready;
    } finally {
      showdownStartingPromise = null;
    }
  })();

  return waitForReady ? showdownStartingPromise : true;
}

function stopShowdownServerForIdle() {
  if (!showdownChildProcess || showdownChildProcess.killed) return;
  if (showdownBridge.activeMatches && showdownBridge.activeMatches.size > 0) return;

  console.log('[ShowdownSim] Hibernando simulador por inatividade para liberar memória RAM...');
  allowShowdownBridgeReconnect = false;
  try {
    if (showdownBridge.ws) {
      showdownBridge.ws.close();
      showdownBridge.ws = null;
      showdownBridge.connected = false;
    }
  } catch {
    // ignora erro ao fechar WS
  }

  try {
    showdownChildProcess.kill('SIGTERM');
  } catch {
    // ignora erro ao encerrar processo
  }
  showdownChildProcess = null;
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

  // Hiberna o simulador após SHOWDOWN_IDLE_TIMEOUT_MS sem atividade de batalha
  if (
    showdownChildProcess &&
    !showdownChildProcess.killed &&
    now - lastShowdownActivityAt > SHOWDOWN_IDLE_TIMEOUT_MS
  ) {
    stopShowdownServerForIdle();
  }
}, 60 * 1000).unref();

const SAME_ORIGIN_SERVER_BOOTSTRAP = `(function(){var h=window.location.hostname||'127.0.0.1';var isHttps=window.location.protocol==='https:';var p=window.location.port?Number(window.location.port):(isHttps?443:80);window.Config=window.Config||{};var srv={id:'gls-local',host:h,port:p,httpport:p,altport:p,registered:false};window.Config.defaultserver=srv;window.Config.server=srv;})();`;

function buildInjectedShowdownHtml(clientDir) {
  const indexFile = path.join(clientDir, 'index.html');
  let html = fs.readFileSync(indexFile, 'utf-8');

  // Remove <base href="//play.pokemonshowdown.com/"> para carregar assets localmente
  html = html.replace(/<base\b[^>]*>/gi, '');

  // Remove o bloco inline do cliente desktop NW.js (nw.gui) diretamente do HTML
  // sem simular ambiente desktop no navegador (o que faria o Showdown redirecionar para play.pokemonshowdown.com)
  html = html.replace(/<script\b[^>]*>[\s\S]*?nw\.gui[\s\S]*?<\/script>/gi, '');

  // O cliente antigo do Showdown só cria o "app" quando self === top e, dentro
  // de um iframe, tenta redirecionar a janela inteira (top.location = self.location).
  html = html.replace(/if\s*\(\s*(?:window\.)?self\s*===\s*(?:window\.)?top\s*\)/g, 'if (true)');
  html = html.replace(/if\s*\(\s*(?:window\.)?self\s*!==?\s*(?:window\.)?top\s*\)/g, 'if (false)');
  html = html.replace(/if\s*\(\s*(?:window\.)?top\s*!==?\s*(?:window\.)?self\s*\)/g, 'if (false)');
  html = html.replace(/top\.location(?:\.href)?\s*=\s*[^;]+/g, 'void 0');
  html = html.replace(/top\.location\.replace\([^)]*\)/g, 'void 0');

  const headCfg =
    `<script>(function(){var h=window.location.hostname||'127.0.0.1';var isHttps=window.location.protocol==='https:';var p=window.location.port?Number(window.location.port):(isHttps?443:80);window.Config=window.Config||{};var srv={id:'gls-local',host:h,port:p,httpport:p,altport:p,registered:false};window.Config.defaultserver=srv;window.Config.server=srv;var isEmbed=/(?:\\?|&)embed=1(?:&|$)/.test(window.location.search);if(isEmbed){document.documentElement.classList.add('dark','gls-embed-root');document.documentElement.style.colorScheme='dark';try{var raw=localStorage.getItem('showdown_prefs');var prefs=raw?JSON.parse(raw):{};if(!prefs||typeof prefs!=='object')prefs={};prefs.dark=true;prefs.mute=true;prefs.effectvolume=0;prefs.musicvolume=0;prefs.notifvolume=0;localStorage.setItem('showdown_prefs',JSON.stringify(prefs));localStorage.setItem('showdown_dark','1');}catch(_){}window.__glsAllowAudio=false;try{var origPlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(!window.__glsAllowAudio){this.muted=true;this.volume=0;}return origPlay.apply(this,arguments);};}catch(_){}}})();</script>`;
  if (!html.includes('window.Config.defaultserver')) {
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
  const clientDir = resolveShowdownClientDir() || ensureShowdownClientBuilt();
  if (!clientDir) {
    return res
      .status(503)
      .type('html')
      .send(`<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Arena Showdown</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;color:#e2e8f0;font-family:system-ui,sans-serif;padding:24px;text-align:center;">
  <div style="max-width:460px;background:#0f172a;border:1px solid #334155;border-radius:16px;padding:24px;">
    <h2 style="margin:0 0 8px;font-size:18px;color:#fff;">Cliente do Pokémon Showdown não encontrado</h2>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">
      O diretório <code>showdown/client-web</code> ainda não possui os arquivos compilados. Execute <code>npm install &amp;&amp; node build</code> dentro de <code>showdown/client-web</code> e recarregue.
    </p>
  </div>
</body>
</html>`);
  }

  try {
    const html = buildInjectedShowdownHtml(clientDir);
    return res.type('html').send(html);
  } catch (err) {
    return res.status(500).send('Erro ao carregar cliente do Pokémon Showdown.');
  }
});

app.get('/showdown-client/config/config.js', (req, res, next) => {
  const clientDir = resolveShowdownClientDir();
  if (!clientDir) return next();
  const cfgPath = path.join(clientDir, 'config', 'config.js');
  if (!fs.existsSync(cfgPath)) return next();
  try {
    const rawCfg = fs.readFileSync(cfgPath, 'utf-8');
    const override = `\n;${SAME_ORIGIN_SERVER_BOOTSTRAP}\n`;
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
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
}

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

function attachShowdownWebSocketTunnel(httpServer) {
  httpServer.on('upgrade', (req, clientSocket, head) => {
    const url = req.url || '';
    if (!url.startsWith('/showdown')) {
      clientSocket.destroy();
      return;
    }

    touchShowdownActivity();
    ensureShowdownServerRunning({ waitForReady: false }).catch(() => {});

    let attempts = 0;
    const maxAttempts = 12;

    const connectUpstream = () => {
      if (clientSocket.destroyed) return;
      attempts += 1;

      const upstream = net.connect(SHOWDOWN_INTERNAL_PORT, SHOWDOWN_INTERNAL_HOST, () => {
        let rawHeaders = `${req.method || 'GET'} ${url} HTTP/${req.httpVersion || '1.1'}\r\n`;
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          const key = req.rawHeaders[i];
          const val = req.rawHeaders[i + 1];
          if (key.toLowerCase() === 'host') {
            rawHeaders += `Host: ${SHOWDOWN_INTERNAL_HOST}:${SHOWDOWN_INTERNAL_PORT}\r\n`;
          } else {
            rawHeaders += `${key}: ${val}\r\n`;
          }
        }
        rawHeaders += '\r\n';

        upstream.write(rawHeaders);
        if (head && head.length > 0) {
          upstream.write(head);
        }

        clientSocket.pipe(upstream);
        upstream.pipe(clientSocket);
      });

      upstream.on('error', () => {
        if (!clientSocket.destroyed && attempts < maxAttempts) {
          setTimeout(connectUpstream, 400);
        } else {
          clientSocket.destroy();
        }
      });

      clientSocket.on('error', () => {
        upstream.destroy();
      });
    };

    connectUpstream();
  });
}

async function startServer() {
  const httpServer = http.createServer(app);
  attachShowdownWebSocketTunnel(httpServer);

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

  ensureShowdownClientBuilt();
  ensureShowdownServerConfig();

  if (typeof global.gc === 'function') {
    global.gc();
  }
  const bootRss = Math.round(process.memoryUsage().rss / 1024 / 1024);
  console.log(`[3/3] Servidor GLS web online! (RAM: ${bootRss} MB | Simulador Showdown sob demanda)`);
  console.log(`\n  >>> Acesse: http://localhost:${PORT} <<<\n`);
}

startServer().catch((err) => {
  console.error('Erro na rotina de inicialização:', err);
});
