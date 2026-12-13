export const DEFAULT_PRESENCE_TTL_MS = 45_000;

export class UserPresenceTracker {
  constructor(ttlMs = DEFAULT_PRESENCE_TTL_MS) {
    this.ttlMs = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : DEFAULT_PRESENCE_TTL_MS;
    this.lastSeenByUserId = new Map();
  }

  markOnline(userId, now = Date.now()) {
    const cleanId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanId) return;
    this.lastSeenByUserId.set(cleanId, now);
  }

  markOffline(userId) {
    const cleanId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanId) return;
    this.lastSeenByUserId.delete(cleanId);
  }

  prune(now = Date.now()) {
    for (const [userId, lastSeen] of this.lastSeenByUserId.entries()) {
      if (now - lastSeen > this.ttlMs) {
        this.lastSeenByUserId.delete(userId);
      }
    }
  }

  isOnline(userId, now = Date.now()) {
    const cleanId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanId) return false;
    const lastSeen = this.lastSeenByUserId.get(cleanId);
    if (lastSeen === undefined) return false;
    if (now - lastSeen > this.ttlMs) {
      this.lastSeenByUserId.delete(cleanId);
      return false;
    }
    return true;
  }

  getOnlineUserIds(now = Date.now()) {
    this.prune(now);
    return Array.from(this.lastSeenByUserId.keys());
  }
}
