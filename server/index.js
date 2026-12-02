const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const DATA_FILE = path.join(__dirname, 'data.json');

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const data = JSON.parse(raw);
      return {
        users: Array.isArray(data.users) ? data.users : [],
        friendships: Array.isArray(data.friendships) ? data.friendships : [],
        messages: Array.isArray(data.messages) ? data.messages : [],
      };
    }
  } catch (err) {
    console.error('Error loading data.json:', err);
  }
  return { users: [], friendships: [], messages: [] };
}

function saveData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving data.json:', err);
  }
}

// Ensure seed accounts exist
function ensureSeedData() {
  const data = loadData();
  const seedAccounts = [
    { id: 'demo-trainer-001', username: 'treinador', password: '123' },
    { id: 'demo-trainer-cynthia', username: 'cynthia', password: '123' },
    { id: 'demo-trainer-red', username: 'red', password: '123' },
  ];

  let changed = false;
  for (const seed of seedAccounts) {
    const normalized = seed.username.toLowerCase();
    const exists = data.users.some(
      (u) => u.normalizedUsername === normalized || u.id === seed.id
    );
    if (!exists) {
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = crypto
        .pbkdf2Sync(seed.password, salt, 1000, 64, 'sha512')
        .toString('hex');
      data.users.push({
        id: seed.id,
        username: seed.username,
        normalizedUsername: normalized,
        passwordHash,
        salt,
        createdAt: new Date().toISOString(),
      });
      changed = true;
    }
  }

  // Seed default friendship/messages for demo
  if (data.friendships.length === 0 && data.users.some((u) => u.id === 'demo-trainer-001')) {
    const now = new Date().toISOString();
    data.friendships.push({
      id: 'seed-friend-cynthia',
      requesterId: 'demo-trainer-cynthia',
      requesterUsername: 'cynthia',
      addresseeId: 'demo-trainer-001',
      addresseeUsername: 'treinador',
      status: 'accepted',
      createdAt: now,
      updatedAt: now,
    });
    data.messages.push({
      id: 'seed-msg-1',
      conversationId: ['demo-trainer-001', 'demo-trainer-cynthia'].sort().join('__'),
      senderId: 'demo-trainer-cynthia',
      senderUsername: 'cynthia',
      recipientId: 'demo-trainer-001',
      text: 'Olá! Bem-vindo ao chat de treinadores na nuvem (Render)!',
      createdAt: now,
      readAt: null,
    });
    changed = true;
  }

  if (changed) {
    saveData(data);
  }
}

ensureSeedData();

// --- Auth Routes ---
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ ok: false, error: 'Nome de usuário e senha são obrigatórios.' });
  }

  const trimmed = username.trim();
  const normalized = trimmed.toLowerCase();
  const data = loadData();

  const existing = data.users.find((u) => u.normalizedUsername === normalized);
  if (existing) {
    return res.status(400).json({ ok: false, error: 'Este nome de usuário já está em uso.' });
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  const newUser = {
    id: 'user-' + crypto.randomUUID().slice(0, 8),
    username: trimmed,
    normalizedUsername: normalized,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };

  data.users.push(newUser);
  saveData(data);

  res.json({
    ok: true,
    session: {
      userId: newUser.id,
      username: newUser.username,
      token: crypto.randomUUID(),
    },
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ ok: false, error: 'Preencha usuário e senha.' });
  }

  const normalized = username.trim().toLowerCase();
  const data = loadData();
  const user = data.users.find((u) => u.normalizedUsername === normalized);

  if (!user) {
    return res.status(400).json({ ok: false, error: 'Usuário não encontrado.' });
  }

  const hash = crypto.pbkdf2Sync(password, user.salt, 1000, 64, 'sha512').toString('hex');
  if (hash !== user.passwordHash) {
    return res.status(400).json({ ok: false, error: 'Senha incorreta.' });
  }

  res.json({
    ok: true,
    session: {
      userId: user.id,
      username: user.username,
      token: crypto.randomUUID(),
    },
  });
});

app.get('/api/users', (req, res) => {
  const data = loadData();
  const safeUsers = data.users.map((u) => ({
    id: u.id,
    username: u.username,
    normalizedUsername: u.normalizedUsername,
    createdAt: u.createdAt,
  }));
  res.json({ ok: true, users: safeUsers });
});

// --- Friendships Routes ---
app.get('/api/friendships/:userId', (req, res) => {
  const { userId } = req.params;
  const data = loadData();
  const userFriendships = data.friendships.filter(
    (f) => f.requesterId === userId || f.addresseeId === userId
  );
  res.json({ ok: true, friendships: userFriendships });
});

app.post('/api/friendships/request', (req, res) => {
  const { requesterId, targetUsername } = req.body;
  if (!requesterId || !targetUsername) {
    return res.status(400).json({ ok: false, error: 'Dados incompletos.' });
  }

  const data = loadData();
  const requester = data.users.find((u) => u.id === requesterId);
  if (!requester) {
    return res.status(400).json({ ok: false, error: 'Usuário solicitante não encontrado.' });
  }

  const normalizedTarget = targetUsername.trim().toLowerCase();
  if (normalizedTarget === requester.normalizedUsername) {
    return res.status(400).json({ ok: false, error: 'Você não pode adicionar a si mesmo.' });
  }

  const targetUser = data.users.find((u) => u.normalizedUsername === normalizedTarget);
  if (!targetUser) {
    return res.status(400).json({
      ok: false,
      error: `Treinador "${targetUsername}" não encontrado. Confira se ele já criou uma conta.`,
    });
  }

  const existing = data.friendships.find(
    (f) =>
      (f.requesterId === requester.id && f.addresseeId === targetUser.id) ||
      (f.requesterId === targetUser.id && f.addresseeId === requester.id)
  );

  const now = new Date().toISOString();

  if (existing) {
    if (existing.status === 'accepted') {
      return res.status(400).json({ ok: false, error: `Você e ${targetUser.username} já são amigos!` });
    }
    if (existing.status === 'pending') {
      if (existing.requesterId === requester.id) {
        return res.status(400).json({ ok: false, error: 'Pedido de amizade já enviado.' });
      } else {
        existing.status = 'accepted';
        existing.updatedAt = now;
        saveData(data);
        return res.json({ ok: true, friendship: existing });
      }
    }
  }

  const newFriendship = {
    id: 'friend-' + crypto.randomUUID().slice(0, 8),
    requesterId: requester.id,
    requesterUsername: requester.username,
    addresseeId: targetUser.id,
    addresseeUsername: targetUser.username,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  data.friendships.push(newFriendship);
  saveData(data);
  res.json({ ok: true, friendship: newFriendship });
});

app.post('/api/friendships/:id/accept', (req, res) => {
  const { id } = req.params;
  const data = loadData();
  const friendship = data.friendships.find((f) => f.id === id);
  if (!friendship) {
    return res.status(404).json({ ok: false, error: 'Amizade não encontrada.' });
  }
  friendship.status = 'accepted';
  friendship.updatedAt = new Date().toISOString();
  saveData(data);
  res.json({ ok: true, friendship });
});

app.post('/api/friendships/:id/decline', (req, res) => {
  const { id } = req.params;
  const data = loadData();
  data.friendships = data.friendships.filter((f) => f.id !== id);
  saveData(data);
  res.json({ ok: true });
});

app.post('/api/friendships/:id/cancel', (req, res) => {
  const { id } = req.params;
  const data = loadData();
  data.friendships = data.friendships.filter((f) => f.id !== id);
  saveData(data);
  res.json({ ok: true });
});

app.delete('/api/friendships/:id', (req, res) => {
  const { id } = req.params;
  const data = loadData();
  data.friendships = data.friendships.filter((f) => f.id !== id);
  saveData(data);
  res.json({ ok: true });
});

// --- Messages Routes ---
app.get('/api/messages/:userId', (req, res) => {
  const { userId } = req.params;
  const data = loadData();
  const userMessages = data.messages.filter(
    (m) => m.senderId === userId || m.recipientId === userId
  );
  res.json({ ok: true, messages: userMessages });
});

app.post('/api/messages', (req, res) => {
  const { senderId, senderUsername, recipientId, text, attachment } = req.body;
  if (!senderId || !recipientId || !text) {
    return res.status(400).json({ ok: false, error: 'Mensagem inválida.' });
  }

  const data = loadData();
  const conversationId = [senderId, recipientId].sort().join('__');
  const now = new Date().toISOString();

  const newMessage = {
    id: 'msg-' + crypto.randomUUID().slice(0, 8),
    conversationId,
    senderId,
    senderUsername: senderUsername || 'Treinador',
    recipientId,
    text,
    attachment: attachment || null,
    createdAt: now,
    readAt: null,
  };

  data.messages.push(newMessage);
  saveData(data);
  res.json({ ok: true, message: newMessage });
});

// Serve frontend static files in production
const frontendDist = path.join(__dirname, '../dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`GLS Backend server running on port ${PORT}`);
});
