import { chatInfo, type ChatModelInfo } from './chatLine.ts';
import { callOllama } from './embed.ts';
import { classifyModel, parseTags } from './lib.ts';
import { isReachable } from './ollama.ts';

const SHORT_MS = 2000;

export async function opModels(base: string): Promise<{ reachable: boolean; models: ChatModelInfo[] }> {
  if (!(await isReachable(base))) return { reachable: false, models: [] };
  let installed: { name: string; sizeBytes: number }[];
  try {
    installed = parseTags(await callOllama(base, '/api/tags', SHORT_MS));
  } catch {
    return { reachable: false, models: [] };
  }
  const shown = await Promise.allSettled(
    installed.map((m) => callOllama(base, '/api/show', SHORT_MS, { model: m.name })),
  );
  const models: ChatModelInfo[] = [];
  installed.forEach((m, i) => {
    const s = shown[i];
    if (s?.status !== 'fulfilled') return;
    const info = chatInfo(classifyModel(m.name, m.sizeBytes, s.value), s.value);
    if (info) models.push(info);
  });
  return { reachable: true, models };
}
