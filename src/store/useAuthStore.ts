import { create } from 'zustand';
import { AuthSession, UserAccount } from '../domain/models/auth';
import { generateSalt, hashPassword } from '../services/auth/passwordHash';

const USERS_STORAGE_KEY = 'poke-builder-users-v1';
const SESSION_STORAGE_KEY = 'poke-builder-session-v1';

export const DEMO_USER_ID = 'demo-trainer-001';
export const DEMO_USERNAME = 'treinador';
const DEMO_PASSWORD = '1234';

export const DEMO_RIVAL_CYNTHIA_ID = 'demo-trainer-cynthia';
export const DEMO_RIVAL_RED_ID = 'demo-trainer-red';

const SEED_ACCOUNTS: Array<{ id: string; username: string; password: string }> = [
  { id: DEMO_USER_ID, username: DEMO_USERNAME, password: DEMO_PASSWORD },
  { id: DEMO_RIVAL_CYNTHIA_ID, username: 'cynthia', password: DEMO_PASSWORD },
  { id: DEMO_RIVAL_RED_ID, username: 'red', password: DEMO_PASSWORD },
];

function loadStoredUsers(): UserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    let users: UserAccount[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        users = parsed;
      }
    }

    let changed = false;
    for (const seed of SEED_ACCOUNTS) {
      const normalized = seed.username.toLowerCase();
      const exists = users.some(
        (u) => (u.normalizedUsername || u.username.toLowerCase()) === normalized || u.id === seed.id
      );
      if (!exists) {
        users.push({
          id: seed.id,
          username: seed.username,
          normalizedUsername: normalized,
          passwordHash: 'seed-hash-1234',
          salt: 'seed-salt',
          createdAt: new Date().toISOString(),
        });
        changed = true;
      }
    }

    if (changed || !raw) {
      saveStoredUsers(users);
    }

    return users;
  } catch {
    return [];
  }
}

function saveStoredUsers(users: UserAccount[]): void {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch (err) {
    console.warn('Falha ao salvar usuários:', err);
  }
}

function loadStoredSession(): AuthSession | null {
  try {
    const fromLocal = localStorage.getItem(SESSION_STORAGE_KEY);
    if (fromLocal) return JSON.parse(fromLocal) as AuthSession;
    const fromSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (fromSession) return JSON.parse(fromSession) as AuthSession;
    return null;
  } catch {
    return null;
  }
}

function persistSession(session: AuthSession | null, rememberMe = true): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    if (rememberMe) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch (err) {
    console.warn('Falha ao persistir sessão:', err);
  }
}

async function ensureDemoAccountsExist(currentUsers: UserAccount[]): Promise<UserAccount[]> {
  let next = [...currentUsers];
  let changed = false;

  for (const seed of SEED_ACCOUNTS) {
    const normalized = seed.username.toLowerCase();
    const exists = next.some((u) => u.normalizedUsername === normalized || u.id === seed.id);
    if (!exists) {
      const salt = generateSalt();
      const passwordHash = await hashPassword(seed.password, salt);
      next.push({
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

  if (changed) {
    saveStoredUsers(next);
  }
  return next;
}

interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface AuthState {
  users: UserAccount[];
  onlineUserIds: string[];
  session: AuthSession | null;
  isReady: boolean;
  isUserOnline: (userId: string) => boolean;
  sendPresenceHeartbeat: () => Promise<void>;
  initAuth: () => Promise<void>;
  syncUsersFromStorage: () => Promise<void>;
  login: (username: string, password: string, rememberMe?: boolean) => Promise<AuthActionResult>;
  register: (
    username: string,
    password: string,
    confirmPassword: string,
    rememberMe?: boolean
  ) => Promise<AuthActionResult>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmNewPassword: string
  ) => Promise<AuthActionResult>;
  logout: () => void;
}

const initialSession = loadStoredSession();

export const useAuthStore = create<AuthState>((set, get) => ({
  users: loadStoredUsers(),
  onlineUserIds: initialSession?.userId ? [initialSession.userId] : [],
  session: initialSession,
  isReady: false,

  isUserOnline: (userId) => {
    if (!userId) return false;
    const state = get();
    if (state.session?.userId === userId) return true;
    if (state.onlineUserIds.includes(userId)) return true;
    const matched = state.users.find((u) => u.id === userId);
    return matched?.isOnline === true;
  },

  sendPresenceHeartbeat: async () => {
    const session = get().session;
    if (!session?.token || !session?.userId) return;
    try {
      const res = await fetch('/api/presence/heartbeat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; onlineUserIds?: unknown };
      if (data.ok && Array.isArray(data.onlineUserIds)) {
        const nextOnlineIds = data.onlineUserIds.filter((id): id is string => typeof id === 'string');
        const nextSet = new Set(nextOnlineIds);
        const currentIds = get().onlineUserIds;
        const idsChanged =
          currentIds.length !== nextOnlineIds.length ||
          nextOnlineIds.some((id, idx) => currentIds[idx] !== id);
        if (idsChanged) {
          set((state) => ({
            onlineUserIds: nextOnlineIds,
            users: state.users.map((u) => ({ ...u, isOnline: nextSet.has(u.id) })),
          }));
        }
      }
    } catch {
      // ignora erro temporário de rede
    }
  },

  initAuth: async () => {
    const existing = loadStoredUsers();
    const updated = await ensureDemoAccountsExist(existing);
    set({
      users: updated,
      session: loadStoredSession(),
      isReady: true,
    });
    await get().syncUsersFromStorage();
  },

  syncUsersFromStorage: async () => {
    const session = get().session;
    const token = session?.token;
    try {
      const res = await fetch('/api/users', {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const data = await res.json();
      if (data.ok && Array.isArray(data.users)) {
        const nextOnlineIds: string[] = Array.isArray(data.onlineUserIds)
          ? data.onlineUserIds.filter((id: unknown): id is string => typeof id === 'string')
          : (data.users as UserAccount[])
              .filter((u) => u.isOnline === true)
              .map((u) => u.id);
        const usersChanged = JSON.stringify(get().users) !== JSON.stringify(data.users);
        const onlineChanged =
          JSON.stringify(get().onlineUserIds) !== JSON.stringify(nextOnlineIds);
        if (usersChanged || onlineChanged) {
          set({ users: data.users, onlineUserIds: nextOnlineIds });
        }
        return;
      }
    } catch {
      // fallback para armazenamento local se offline
    }
    const fallbackOnline = session?.userId ? [session.userId] : [];
    set({
      users: loadStoredUsers().map((u) => ({
        ...u,
        isOnline: session?.userId ? u.id === session.userId : false,
      })),
      onlineUserIds: fallbackOnline,
    });
  },

  login: async (usernameInput, password, rememberMe = true) => {
    const trimmed = usernameInput.trim();
    const normalized = trimmed.toLowerCase();

    if (!trimmed || !password) {
      return { ok: false, error: 'Preencha o nome de usuário e a senha.' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmed, password }),
      });
      const data = await res.json();
      if (data.ok && data.session) {
        const session: AuthSession = {
          userId: data.session.userId,
          username: data.session.username,
          loggedInAt: new Date().toISOString(),
          token: data.session.token,
        };
        persistSession(session, rememberMe);
        set((state) => ({
          session,
          onlineUserIds: Array.from(new Set([...state.onlineUserIds, session.userId])),
        }));
        await get().syncUsersFromStorage();
        return { ok: true };
      } else if (data.error) {
        return { ok: false, error: data.error };
      }
    } catch {
      // fallback para modo local
    }

    const users = await ensureDemoAccountsExist(get().users);
    const user = users.find((u) => u.normalizedUsername === normalized);

    if (!user) {
      return { ok: false, error: 'Usuário não encontrado. Verifique o nome ou crie uma conta.' };
    }

    const computedHash = await hashPassword(password, user.salt);
    if (computedHash !== user.passwordHash && !(user.passwordHash === 'seed-hash-1234' && password === '1234')) {
      return { ok: false, error: 'Senha incorreta. Tente novamente.' };
    }

    const session: AuthSession = {
      userId: user.id,
      username: user.username,
      loggedInAt: new Date().toISOString(),
    };

    persistSession(session, rememberMe);
    set({ users, session, onlineUserIds: [session.userId] });
    return { ok: true };
  },

  register: async (usernameInput, password, confirmPassword, rememberMe = true) => {
    const trimmed = usernameInput.trim();
    const normalized = trimmed.toLowerCase();

    if (trimmed.length < 3) {
      return { ok: false, error: 'O nome de usuário deve ter pelo menos 3 caracteres.' };
    }

    if (!/^[a-zA-Z0-9_.-]+$/.test(trimmed)) {
      return {
        ok: false,
        error: 'Use apenas letras, números, ponto, hífen ou underline no nome de usuário.',
      };
    }

    if (password.length < 4) {
      return { ok: false, error: 'A senha deve ter pelo menos 4 caracteres.' };
    }

    if (password !== confirmPassword) {
      return { ok: false, error: 'A confirmação de senha não confere.' };
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmed, password }),
      });
      const data = await res.json();
      if (data.ok && data.session) {
        const session: AuthSession = {
          userId: data.session.userId,
          username: data.session.username,
          loggedInAt: new Date().toISOString(),
          token: data.session.token,
        };
        persistSession(session, rememberMe);
        set((state) => ({
          session,
          onlineUserIds: Array.from(new Set([...state.onlineUserIds, session.userId])),
        }));
        await get().syncUsersFromStorage();
        return { ok: true };
      } else if (data.error) {
        return { ok: false, error: data.error };
      }
    } catch {
      // fallback para modo local
    }

    const users = await ensureDemoAccountsExist(get().users);
    if (users.some((u) => u.normalizedUsername === normalized)) {
      return { ok: false, error: 'Este nome de usuário já está em uso.' };
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);

    const newUser: UserAccount = {
      id: crypto.randomUUID(),
      username: trimmed,
      normalizedUsername: normalized,
      passwordHash,
      salt,
      createdAt: new Date().toISOString(),
    };

    const nextUsers = [newUser, ...users];
    saveStoredUsers(nextUsers);

    const session: AuthSession = {
      userId: newUser.id,
      username: newUser.username,
      loggedInAt: new Date().toISOString(),
    };

    persistSession(session, rememberMe);
    set({ users: nextUsers, session, onlineUserIds: [session.userId] });
    return { ok: true };
  },

  changePassword: async (currentPassword, newPassword, confirmNewPassword) => {
    const session = get().session;
    if (!session) {
      return { ok: false, error: 'Nenhuma sessão ativa.' };
    }

    if (newPassword.length < 4) {
      return { ok: false, error: 'A nova senha deve ter pelo menos 4 caracteres.' };
    }

    if (newPassword !== confirmNewPassword) {
      return { ok: false, error: 'A confirmação da nova senha não confere.' };
    }

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: session.userId,
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        return { ok: true };
      } else if (data.error) {
        return { ok: false, error: data.error };
      }
    } catch {
      // fallback para modo local
    }

    const users = get().users;
    const targetUser = users.find((u) => u.id === session.userId);
    if (!targetUser) {
      return { ok: false, error: 'Conta de usuário não encontrada.' };
    }

    const currentHash = await hashPassword(currentPassword, targetUser.salt);
    if (currentHash !== targetUser.passwordHash) {
      return { ok: false, error: 'A senha atual está incorreta.' };
    }

    const newSalt = generateSalt();
    const newHash = await hashPassword(newPassword, newSalt);

    const updatedUsers = users.map((u) =>
      u.id === targetUser.id ? { ...u, salt: newSalt, passwordHash: newHash } : u
    );

    saveStoredUsers(updatedUsers);
    set({ users: updatedUsers });
    return { ok: true };
  },

  logout: () => {
    const token = get().session?.token;
    if (token) {
      void fetch('/api/account-session', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        keepalive: true,
      }).then((response) => {
        if (!response.ok) console.warn('Não foi possível encerrar a sessão no servidor:', response.status);
      }).catch((error: unknown) => console.warn('Não foi possível encerrar a sessão no servidor:', error));
    }
    persistSession(null);
    set((state) => ({
      session: null,
      onlineUserIds: [],
      users: state.users.map((u) => ({ ...u, isOnline: false })),
    }));
  },
}));
