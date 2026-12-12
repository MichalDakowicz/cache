import { deleteChat, keepQuestion } from '@cache/core';
import { rememberKeptScope } from './askScope';
import { emit, markSettled, patch, runsOf, type RunInit } from './askRunStore';

/** The question waits for the server. `epoch`: a wipe since the run began keeps nothing. */
export async function keepForLater(key: string, init: RunInit, epoch: number): Promise<void> {
  const keptId = crypto.randomUUID();
  // the chat made for this question goes with it, unless a follow-up is already queued in it
  const alone = init.chatId !== null && runsOf(init.chatId).every((r) => r.key === key);
  const emptyChat = init.fresh && alone;
  if (init.workspace !== undefined) rememberKeptScope(keptId, init.workspace);
  keepQuestion(
    {
      id: keptId,
      chatId: emptyChat ? null : init.chatId,
      q: init.question,
      mode: init.mode,
      ...(init.about && { about: init.about }),
      ...(init.mode === 'research' && { web: init.settings.web }),
      createdAt: new Date().toISOString(),
    },
    epoch,
  );
  patch(key, { state: 'needs-server', keptId, writing: null });
  if (emptyChat && init.chatId) await deleteChat(init.chatId).catch(() => undefined);
  markSettled();
  emit();
}
