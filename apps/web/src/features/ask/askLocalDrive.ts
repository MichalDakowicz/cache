import { runLocal, type AskEvent } from '@cache/core';
import { ownView } from '../ai/ownStatus';
import { localInfos, localModelOf } from './localAi';
import { patch, type RunInit } from './askRunStore';
import { clampContext } from './modelLimits';
import { EMPTY_RESEARCH } from './researchSteps';
import { knownServers } from './toolServers';

/** Tool servers switched on in the chat; ones the saved list no longer has do not count. */
function toolsOn(init: RunInit): boolean {
  if (init.mode === 'find' || init.chatId === null) return false;
  const known = knownServers();
  return known
    ? init.settings.tools.some((id) => known.some((s) => s.id === id))
    : init.settings.tools.length > 0;
}

/**
 * Answers on this computer: the run starts over (a server attempt may have left steps behind) and
 * the events go the way the server's would. The model is the one chosen for this computer.
 */
export async function driveLocal(
  key: string,
  init: RunInit,
  feed: (e: AskEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  patch(key, {
    local: true,
    searched: null,
    sources: null,
    research: init.mode === 'research' ? EMPTY_RESEARCH : null,
    tools: [],
    calling: null,
    pending: null,
    meaning: true,
    writing: null,
    thinking: '',
    thinkSeconds: 0,
    answer: '',
  });
  const own = ownView();
  const model = localModelOf(init.settings.localModel, own);
  if (!model) return feed({ t: 'error', code: 'ollama_unreachable' });
  const info = localInfos(own.chatModels).find((m) => m.name === model);
  const { scope } = init;
  await runLocal(
    {
      mode: init.mode,
      q: init.question,
      history: init.history,
      contextK: clampContext(init.settings.contextK, info),
      think: info?.thinking ? init.settings.think : 'off',
      about: init.about,
      ...(scope?.workspace && { workspace: scope.workspace }),
      ...(scope?.folder && { folder: scope.folder }),
      url: own.url,
      model,
      thinks: info?.thinking === true,
      web: init.settings.web,
      tools: toolsOn(init),
    },
    feed,
    signal,
  );
}
