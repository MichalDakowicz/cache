/**
 * The things that wait out a window (the Undo of "Delete forever"): all can be settled at once
 * when the window must end early, or dropped when what they would act on is gone.
 */
export interface SettleGroup {
  /** Adds one (`drop` ends it without acting); the returned function takes it out again. */
  add: (settle: () => void, drop?: () => void) => () => void;
  settleAll: () => void;
  dropAll: () => void;
  size: () => number;
}

export function createSettleGroup(): SettleGroup {
  const items = new Map<() => void, () => void>();
  return {
    add: (settle, drop = () => undefined) => {
      items.set(settle, drop);
      return () => void items.delete(settle);
    },
    settleAll: () => {
      const waiting = [...items.keys()];
      items.clear();
      waiting.forEach((settle) => settle());
    },
    dropAll: () => {
      const dropped = [...items.values()];
      items.clear();
      dropped.forEach((drop) => drop());
    },
    size: () => items.size,
  };
}
