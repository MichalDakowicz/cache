import { createChat, startOfflineChat } from '@cache/core';
import type { ChatSettings } from './chatSettings';
import { localReady } from './localAi';

/**
 * The chat a first question goes into: made on the server, or on this device while the server is
 * away (it is pushed once the server is back). `local` says the answer is written on this computer.
 * Null when neither can hold it, so the question is kept instead.
 */
export async function makeChat(
  title: string,
  settings: ChatSettings,
  away: boolean,
): Promise<{ id: string; local: boolean } | null> {
  const fields = {
    title,
    contextK: settings.contextK,
    think: settings.think,
    web: settings.web,
    tools: settings.tools,
  };
  if (!away) {
    try {
      const chat = await createChat({ ...fields, model: settings.model || null });
      return { id: chat.id, local: false };
    } catch {
      // the server could not be reached after all: this computer may still answer
      if (!(await localReady())) return null;
    }
  }
  try {
    // the model of this computer is not the server's: the chat takes the server's default later
    return { id: startOfflineChat({ ...fields, model: null }).id, local: true };
  } catch {
    return null;
  }
}
