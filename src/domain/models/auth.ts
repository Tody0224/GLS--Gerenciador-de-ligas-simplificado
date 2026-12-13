export interface UserAccount {
  id: string;
  username: string;
  normalizedUsername: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
  isOnline?: boolean;
}

export interface AuthSession {
  userId: string;
  username: string;
  loggedInAt: string;
  token?: string;
}
