import { setChatTools, setChatWeb } from '@cache/core';

/** Per chat: the write in flight (or none) and the latest value waiting behind it. */
function latestWriter<T>(write: (chatId: string, value: T) => Promise<void>) {
  const slots = new Map<string, { latest: T }>();
  /** One write per chat at a time, so they land in order; only the latest waiting value is sent. */
  return (chatId: string, value: T): void => {
    const slot = slots.get(chatId);
    if (slot) {
      slot.latest = value;
      return;
    }
    const mine = { latest: value };
    slots.set(chatId, mine);
    const next = (sending: T): void => {
      void write(chatId, sending)
        .catch(() => undefined)
        .then(() => {
          if (mine.latest === sending) return void slots.delete(chatId);
          next(mine.latest);
        });
    };
    next(value);
  };
}

export const saveWeb = latestWriter<boolean>(setChatWeb);
export const saveTools = latestWriter<string[]>(setChatTools);
