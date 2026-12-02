import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = path.join(__dirname, '..', 'dist');

const DEMO_USER_ID = 'demo-trainer-001';
const DEMO_USERNAME = 'treinador';
const DEMO_PASSWORD = '1234';
const DEMO_RIVAL_CYNTHIA_ID = 'demo-trainer-cynthia';
const DEMO_RIVAL_RED_ID = 'demo-trainer-red';

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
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

function createInitialDatabase() {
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

  return {
    users,
    friendships,
    messages,
    tournaments: [],
  };
}

function loadDatabase() {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    saveDatabase(initial);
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
    console.error('Erro ao ler db.json, recriando banco inicial:', err);
    const initial = createInitialDatabase();
    saveDatabase(initial);
    return initial;
  }
}

function saveDatabase(db) {
  ensureDataDir();
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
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

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ==========================================
// HEALTH CHECK
// ==========================================
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, status: 'online', timestamp: new Date().toISOString() });
});

// ==========================================
// USUÁRIOS & AUTENTICAÇÃO
// ==========================================
app.get('/api/users', (_req, res) => {
  const db = loadDatabase();
  const publicUsers = db.users
    .map(toPublicUser)
    .sort((a, b) => a.username.localeCompare(b.username));
  res.json({ ok: true, users: publicUsers });
});

app.post('/api/auth/register', (req, res) => {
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

  const db = loadDatabase();
  const exists = db.users.some(
    (u) => (u.normalizedUsername || u.username.toLowerCase()) === normalized
  );

  if (exists) {
    return res.status(409).json({
      ok: false,
      error: 'Este nome de usuário já está em uso.',
    });
  }

  const salt = generateSaltServer();
  const passwordHash = hashPasswordServer(password, salt);
  const newUser = {
    id: crypto.randomUUID(),
    username: trimmed,
    normalizedUsername: normalized,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };

  db.users.unshift(newUser);
  saveDatabase(db);

  return res.status(201).json({
    ok: true,
    session: {
      userId: newUser.id,
      username: newUser.username,
    },
    user: toPublicUser(newUser),
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body ?? {};
  const trimmed = typeof username === 'string' ? username.trim() : '';
  const normalized = trimmed.toLowerCase();

  if (!trimmed || typeof password !== 'string' || !password) {
    return res.status(400).json({
      ok: false,
      error: 'Preencha o nome de usuário e a senha.',
    });
  }

  const db = loadDatabase();
  const user = db.users.find(
    (u) => (u.normalizedUsername || u.username.toLowerCase()) === normalized
  );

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
    session: {
      userId: user.id,
      username: user.username,
    },
  });
});

app.post('/api/auth/change-password', (req, res) => {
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

  const db = loadDatabase();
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
  db.users[userIndex] = {
    ...user,
    salt: newSalt,
    passwordHash: newHash,
  };
  saveDatabase(db);

  return res.json({ ok: true });
});

// ==========================================
// AMIZADES & SOLICITAÇÕES
// ==========================================
app.get('/api/friendships/:userId', (req, res) => {
  const { userId } = req.params;
  const db = loadDatabase();
  const friendships = db.friendships.filter(
    (f) => f.requesterId === userId || f.addresseeId === userId
  );
  res.json({ ok: true, friendships });
});

app.post('/api/friendships/request', (req, res) => {
  const { requesterId, targetUsername } = req.body ?? {};
  const trimmed = typeof targetUsername === 'string' ? targetUsername.trim() : '';

  if (!requesterId) {
    return res.status(401).json({ ok: false, error: 'Faça login para adicionar amigos.' });
  }

  if (!trimmed) {
    return res.status(400).json({ ok: false, error: 'Digite o nome de usuário do treinador.' });
  }

  const db = loadDatabase();
  const requester = db.users.find((u) => u.id === requesterId);
  if (!requester) {
    return res.status(404).json({ ok: false, error: 'Sua sessão é inválida. Faça login novamente.' });
  }

  const normalizedTarget = trimmed.toLowerCase();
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

  const now = new Date().toISOString();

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

      db.friendships[existingIndex] = {
        ...existing,
        status: 'accepted',
        updatedAt: now,
      };
      saveDatabase(db);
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
    saveDatabase(db);
    return res.json({
      ok: true,
      message: `Solicitação de amizade enviada para ${targetUser.username}!`,
    });
  }

  const newFriendship = {
    id: crypto.randomUUID(),
    requesterId: requester.id,
    requesterUsername: requester.username,
    addresseeId: targetUser.id,
    addresseeUsername: targetUser.username,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  db.friendships.unshift(newFriendship);
  saveDatabase(db);

  return res.status(201).json({
    ok: true,
    message: `Solicitação de amizade enviada para ${targetUser.username}!`,
  });
});

app.post('/api/friendships/:id/accept', (req, res) => {
  const { id } = req.params;
  const db = loadDatabase();
  const idx = db.friendships.findIndex((f) => f.id === id);
  if (idx === -1) {
    return res.status(404).json({ ok: false, error: 'Solicitação não encontrada.' });
  }

  db.friendships[idx] = {
    ...db.friendships[idx],
    status: 'accepted',
    updatedAt: new Date().toISOString(),
  };
  saveDatabase(db);
  return res.json({ ok: true });
});

app.post('/api/friendships/:id/decline', (req, res) => {
  const { id } = req.params;
  const db = loadDatabase();
  db.friendships = db.friendships.filter((f) => f.id !== id);
  saveDatabase(db);
  return res.json({ ok: true });
});

app.post('/api/friendships/:id/cancel', (req, res) => {
  const { id } = req.params;
  const db = loadDatabase();
  db.friendships = db.friendships.filter((f) => f.id !== id);
  saveDatabase(db);
  return res.json({ ok: true });
});

app.delete('/api/friendships/:id', (req, res) => {
  const { id } = req.params;
  const db = loadDatabase();
  db.friendships = db.friendships.filter((f) => f.id !== id);
  saveDatabase(db);
  return res.json({ ok: true });
});

// ==========================================
// MENSAGENS & CHAT
// ==========================================
app.get('/api/messages/:userId', (req, res) => {
  const { userId } = req.params;
  const db = loadDatabase();
  const messages = db.messages
    .filter((m) => m.senderId === userId || m.recipientId === userId)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  res.json({ ok: true, messages });
});

app.post('/api/messages', (req, res) => {
  const { senderId, senderUsername, recipientId, text, attachment } = req.body ?? {};
  const trimmed = typeof text === 'string' ? text.trim() : '';

  if (!senderId || !recipientId) {
    return res.status(400).json({ ok: false, error: 'Remetente ou destinatário inválido.' });
  }

  if (!trimmed && !attachment) {
    return res.status(400).json({ ok: false, error: 'Digite uma mensagem antes de enviar.' });
  }

  const db = loadDatabase();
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
    id: crypto.randomUUID(),
    conversationId: buildConversationId(senderId, recipientId),
    senderId,
    senderUsername: sender?.username || senderUsername || 'Treinador',
    recipientId,
    text: trimmed,
    ...(attachment ? { attachment } : {}),
    createdAt: new Date().toISOString(),
    readAt: null,
  };

  db.messages.push(newMsg);
  saveDatabase(db);

  return res.status(201).json({ ok: true, message: newMsg });
});

app.post('/api/messages/read', (req, res) => {
  const { userId, friendUserId } = req.body ?? {};
  if (!userId || !friendUserId) {
    return res.status(400).json({ ok: false, error: 'Parâmetros inválidos.' });
  }

  const convId = buildConversationId(userId, friendUserId);
  const db = loadDatabase();
  const now = new Date().toISOString();
  let changed = false;

  db.messages = db.messages.map((m) => {
    if (m.conversationId === convId && m.recipientId === userId && !m.readAt) {
      changed = true;
      return { ...m, readAt: now };
    }
    return m;
  });

  if (changed) {
    saveDatabase(db);
  }

  return res.json({ ok: true });
});

app.delete('/api/messages/:userId/:friendUserId', (req, res) => {
  const { userId, friendUserId } = req.params;
  const convId = buildConversationId(userId, friendUserId);
  const db = loadDatabase();
  db.messages = db.messages.filter((m) => m.conversationId !== convId);
  saveDatabase(db);
  return res.json({ ok: true });
});

// ==========================================
// CAMPEONATOS (SINCRONIZAÇÃO DE CONVITES E PARTIDAS)
// ==========================================
app.get('/api/tournaments', (_req, res) => {
  const db = loadDatabase();
  res.json({ ok: true, tournaments: db.tournaments });
});

app.put('/api/tournaments/:id', (req, res) => {
  const { id } = req.params;
  const { tournament } = req.body ?? {};
  if (!tournament || tournament.id !== id) {
    return res.status(400).json({ ok: false, error: 'Dados do campeonato inválidos.' });
  }

  const db = loadDatabase();
  const idx = db.tournaments.findIndex((t) => t.id === id);
  if (idx === -1) {
    db.tournaments.unshift(tournament);
  } else {
    db.tournaments[idx] = tournament;
  }
  saveDatabase(db);
  return res.json({ ok: true, tournament });
});

app.delete('/api/tournaments/:id', (req, res) => {
  const { id } = req.params;
  const db = loadDatabase();
  db.tournaments = db.tournaments.filter((t) => t.id !== id);
  saveDatabase(db);
  return res.json({ ok: true });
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

app.listen(PORT, '0.0.0.0', () => {
  ensureDataDir();
  loadDatabase();
  console.log(`GLS Server rodando na porta ${PORT}`);
});
