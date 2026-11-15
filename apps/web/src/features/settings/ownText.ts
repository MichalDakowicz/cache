import type { OwnView } from '../ai/ownStatus';

const SUB = 'Answers and meaning search while your server is away.';

/** The switch row's line; it adds who uses it only while the setting is off. */
export const ownSub = (on: boolean): string => (on ? SUB : `${SUB} Only this computer uses it.`);

const count = (n: number): string => n.toLocaleString('en-US');

/** The Search model row's line, or null while there is nothing to say (Ollama away, model unknown). */
export function ownSearchHint(view: OwnView): string | null {
  if (view.state === 'unreachable' || view.state === 'off' || !view.searchModel) return null;
  if (view.state === 'nomodel') {
    return `${view.searchModel} isn't on this computer. Meaning search needs it.`;
  }
  const p = view.progress;
  if (view.state === 'pulling')
    return `Pulling ${view.searchModel} · ${p?.kind === 'pull' ? p.pct : 0}%`;
  if (view.state === 'syncing' && p?.kind === 'sync') {
    return `Getting notes ready offline · ${count(p.done)} of ${count(p.total)}`;
  }
  const n = view.readyCount;
  return `${view.searchModel} · ${count(n)} ${n === 1 ? 'note' : 'notes'} ready offline`;
}

/** The Chat model row's choice and options: what this computer has, else the saved model alone. */
export function chatModelChoice(
  view: OwnView,
  saved: string | null,
): { value: string; names: string[] } {
  const value = view.chatModel ?? saved ?? '';
  const names = view.chatModels.map((m) => m.name);
  return { value, names: value && !names.includes(value) ? [value, ...names] : names };
}
