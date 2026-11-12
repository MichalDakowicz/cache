import { callOllama } from './embed.ts';
import { classifyModel, parseTags, type ChatModel, type EmbedModel } from './lib.ts';

const SHORT_MS = 2000;

export async function isReachable(base: string): Promise<boolean> {
  try {
    await callOllama(base, '/api/version', SHORT_MS);
    return true;
  } catch {
    return false;
  }
}

/** Installed models split by what /api/show says they can do; an unanswered model is left out. */
export async function listModels(
  base: string,
): Promise<{ chat: ChatModel[]; embed: EmbedModel[] }> {
  const out = { chat: [] as ChatModel[], embed: [] as EmbedModel[] };
  let installed: { name: string; sizeBytes: number }[];
  try {
    installed = parseTags(await callOllama(base, '/api/tags', SHORT_MS));
  } catch {
    return out;
  }
  const shown = await Promise.allSettled(
    installed.map((m) => callOllama(base, '/api/show', SHORT_MS, { model: m.name })),
  );
  installed.forEach((m, i) => {
    const s = shown[i];
    const c = s?.status === 'fulfilled' ? classifyModel(m.name, m.sizeBytes, s.value) : null;
    if (c?.type === 'chat') out.chat.push(c.model);
    else if (c?.type === 'embed') out.embed.push(c.model);
  });
  return out;
}

