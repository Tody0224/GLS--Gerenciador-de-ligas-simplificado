import { create } from 'zustand';
import { AuthSession, UserAccount } from '../domain/models/auth';
import { generateSalt, hashPassword } from '../services/auth/passwordHash';

const USERS_STORAGE_KEY = 'poke-builder-users-v1';
const SESSION_STORAGE_KEY = 'poke-builder-session-v1';

const DEMO_USER_ID = 'demo-trainer-001';
const DEMO_USERNAME = 'treinador';
const DEMO_PASSWORD = '1234';

function loadStoredUsers(): UserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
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

async function ensureDemoAccountExists(currentUsers: UserAccount[]): Promise<UserAccount[]> {
  const hasDemo = currentUsers.some((u) => u.normalizedUsername === DEMO_USERNAME);
  if (hasDemo) return currentUsers;

  const salt = generateSalt();
  const passwordHash = await hashPassword(DEMO_PASSWORD, salt);
  const demoAccount: UserAccount = {
    id: DEMO_USER_ID,
    username: DEMO_USERNAME,
    normalizedUsername: DEMO_USERNAME,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };

  const next = [demoAccount, ...currentUsers];
  saveStoredUsers(next);
  return next;
}

interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface AuthState {
  users: UserAccount[];
  session: AuthSession | null;
  isReady: boolean;
  initAuth: () => Promise<void>;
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

export const useAuthStore = create<AuthState>((set, get) => ({
  users: loadStoredUsers(),
  session: loadStoredSession(),
  isReady: false,

  initAuth: async () => {
    const existing = loadStoredUsers();
    const updated = await ensureDemoAccountExists(existing);
    set({
      users: updated,
      session: loadStoredSession(),
      isReady: true,
    });
  },

  login: async (usernameInput, password, rememberMe = true) => {
    const trimmed = usernameInput.trim();
    const normalized = trimmed.toLowerCase();

    if (!trimmed || !password) {
      return { ok: false, error: 'Preencha o nome de usuário e a senha.' };
    }

    const users = await ensureDemoAccountExists(get().users);
    const user = users.find((u) => u.normalizedUsername === normalized);

    if (!user) {
      return { ok: false, error: 'Usuário não encontrado. Verifique o nome ou crie uma conta.' };
    }

    const computedHash = await hashPassword(password, user.salt);
    if (computedHash !== user.passwordHash) {
      return { ok: false, error: 'Senha incorreta. Tente novamente.' };
    }

    const session: AuthSession = {
      userId: user.id,
      username: user.username,
      loggedInAt: new Date().toISOString(),
    };

    persistSession(session, rememberMe);
    set({ users, session });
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

    const users = await ensureDemoAccountExists(get().users);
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
    set({ users: nextUsers, session });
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
    persistSession(null);
    set({ session: null });
  },
}));
