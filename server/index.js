import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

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

let pool = null;

if (DATABASE_URL) {
  const isLocal =
    DATABASE_URL.includes('localhost') ||
    DATABASE_URL.includes('127.0.0.1') ||
    DATABASE_URL.includes('sslmode=disable');

  pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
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

  return { users, friendships, messages, tournaments: [] };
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
app.use(cors());
app.use(express.json({ limit: '10mb' }));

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
        session: { userId: id, username: trimmed },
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
      session: { userId: newUser.id, username: newUser.username },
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
      session: { userId: user.id, username: user.username },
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

function toPublicTournament(tournament) {
  if (tournament.format !== 'snake_draft' || !tournament.draft) {
    return tournament;
  }
  return {
    ...tournament,
    draft: {
      ...tournament.draft,
      currentRoundSubmissions: {},
    },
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

async function updateTournamentAtomically(tournamentId, update) {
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

app.get('/api/tournaments', async (_req, res) => {
  try {
    if (pool) {
      const { rows } = await pool.query(
        'SELECT data FROM gls_tournaments ORDER BY updated_at DESC'
      );
      return res.json({ ok: true, tournaments: rows.map((r) => toPublicTournament(r.data)) });
    }

    const db = loadLocalDatabase();
    return res.json({
      ok: true,
      tournaments: db.tournaments.map((tournament) => toPublicTournament(tournament)),
    });
  } catch (err) {
    console.error('Erro em GET /api/tournaments:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao carregar campeonatos.' });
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
    const result = await updateTournamentAtomically(id, (tournament) =>
      startTournamentSnakeDraft(tournament, organizerUserId, eligiblePokemonIds)
    );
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

app.put('/api/tournaments/:id', async (req, res) => {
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
          rows[0].data.format === 'snake_draft' &&
          rows[0].data.draft?.status === 'in_progress'
        ) {
          savedTournament = rows[0].data;
        } else {
          await client.query(
            `INSERT INTO gls_tournaments (id, data, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
            [id, JSON.stringify(tournament)]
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
      db.tournaments[idx].format === 'snake_draft' &&
      db.tournaments[idx].draft?.status === 'in_progress'
    ) {
      return res.json({
        ok: true,
        tournament: toPublicTournament(db.tournaments[idx]),
      });
    } else if (idx === -1) {
      db.tournaments.unshift(tournament);
    } else {
      db.tournaments[idx] = tournament;
    }
    saveLocalDatabase(db);
    return res.json({ ok: true, tournament: toPublicTournament(tournament) });
  } catch (err) {
    console.error('Erro em PUT /api/tournaments:', err);
    return res.status(500).json({ ok: false, error: 'Erro ao salvar campeonato.' });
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
// SERVIR FRONT-END BUILDADO (VITE DIST)
// ==========================================
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
}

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
  if (pool) {
    console.log('Conectando ao PostgreSQL via DATABASE_URL...');
    await initPostgresDatabase();
    console.log('Tabelas PostgreSQL verificadas e prontas!');
  } else {
    ensureDataDir();
    loadLocalDatabase();
    console.log('DATABASE_URL não definida: usando banco local em server/data/db.json');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GLS Server rodando na porta ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha crítica ao iniciar o servidor:', err);
  process.exit(1);
});
