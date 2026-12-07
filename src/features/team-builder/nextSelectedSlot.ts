export function nextSelectedSlot<T>(members: readonly (T | null)[], selectedSlot: number): number {
  if (members[selectedSlot] != null) return selectedSlot;

  const nextEmpty = members.findIndex((member, index) => index > selectedSlot && member === null);
  if (nextEmpty !== -1) return nextEmpty;

  const earlierEmpty = members.findIndex((member, index) => index < selectedSlot && member === null);
  return earlierEmpty === -1 ? selectedSlot : earlierEmpty;
}
