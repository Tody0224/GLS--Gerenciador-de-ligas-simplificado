import { describe, expect, it } from 'vitest';
import { nextSelectedSlot } from './nextSelectedSlot';

describe('nextSelectedSlot', () => {
  it('advances to the next empty slot, skipping occupied slots', () => {
    expect(nextSelectedSlot([null, {}, null, {}, null, null], 0)).toBe(2);
  });

  it('wraps around to an earlier empty slot', () => {
    expect(nextSelectedSlot([null, {}, {}, null, {}, {}], 3)).toBe(0);
  });

  it('keeps the selected slot when replacing or filling the last vacancy', () => {
    expect(nextSelectedSlot([{}, null, {}, {}, {}, {}], 0)).toBe(0);
    expect(nextSelectedSlot([{}, null, {}, {}, {}, {}], 1)).toBe(1);
  });
});
