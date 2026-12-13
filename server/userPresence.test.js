import { describe, expect, it } from 'vitest';
import { UserPresenceTracker } from './userPresence.js';

describe('UserPresenceTracker', () => {
  it('treats unknown or expired users as offline and active users as online', () => {
    const tracker = new UserPresenceTracker(30_000);

    expect(tracker.isOnline('demo-trainer-cynthia', 1000)).toBe(false);

    tracker.markOnline('demo-trainer-001', 1000);
    expect(tracker.isOnline('demo-trainer-001', 15_000)).toBe(true);
    expect(tracker.isOnline('demo-trainer-cynthia', 15_000)).toBe(false);
    expect(tracker.getOnlineUserIds(15_000)).toEqual(['demo-trainer-001']);

    expect(tracker.isOnline('demo-trainer-001', 31_001)).toBe(false);
    expect(tracker.getOnlineUserIds(31_001)).toEqual([]);
  });

  it('marks users offline immediately when logging out', () => {
    const tracker = new UserPresenceTracker(45_000);
    tracker.markOnline('u-1', 1000);
    tracker.markOnline('u-2', 1000);

    expect(tracker.getOnlineUserIds(2000)).toEqual(['u-1', 'u-2']);

    tracker.markOffline('u-2');
    expect(tracker.isOnline('u-2', 2000)).toBe(false);
    expect(tracker.isOnline('u-1', 2000)).toBe(true);
    expect(tracker.getOnlineUserIds(2000)).toEqual(['u-1']);
  });
});
