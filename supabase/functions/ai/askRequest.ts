// Request parsing for the models, ask and pull ops. No Deno APIs, so vitest can import it.
import type * as Lib from './lib.ts';
import type { ContextK, Kind } from './lib.ts';

export const MAX_ASK_BODY = 64 * 1024;
export const MAX_QUESTION = 4000;
export const MAX_ANSWER = 8000;
export const MAX_ABOUT_TEXT = 16000;
export const MAX_HISTORY = 6;

export type Think = 'off' | 'low' | 'high';
export type Turn = { q: string; a: string };
export type About = { kind: Kind; id: string } | { text: string };

export type AskRequest = {
  op: 'ask';
  mode: 'ask' | 'find';
  q: string;
  history: Turn[];
  model: string | null;
  contextK: ContextK | null;
  think: Think;
  about: About | null;
};
/** The validators of lib.ts, passed in so this file imports nothing at run time (vitest loads it as it is). */
export type Guards = Pick<typeof Lib, 'CONTEXT_OPTIONS' | 'canonicalModel' | 'isModelName' | 'isUuid'>;

export type NewRequest = { op: 'models' } | AskRequest | { op: 'pull'; name: string };

const PULL_NAME = /^[a-zA-Z0-9._/-]+(:[a-zA-Z0-9._-]+)?$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const absent = (v: unknown) => v === undefined || v === null;

function parseHistory(v: unknown): Turn[] | null {
  if (absent(v)) return [];
  if (!Array.isArray(v) || v.length > MAX_HISTORY) return null;
  const out: Turn[] = [];
  for (const t of v) {
    if (!isRecord(t) || typeof t.q !== 'string' || typeof t.a !== 'string') return null;
    if (t.q.length > MAX_QUESTION || t.a.length > MAX_ANSWER) return null;
    out.push({ q: t.q, a: t.a });
  }
  return out;
}

function parseAbout(v: unknown, g: Guards): About | null | undefined {
  if (absent(v)) return null;
  if (!isRecord(v)) return undefined;
  if (typeof v.text === 'string') {
    return v.text.length <= MAX_ABOUT_TEXT && v.text.trim() !== '' ? { text: v.text } : undefined;
  }
  return (v.kind === 'note' || v.kind === 'doc') && g.isUuid(v.id)
    ? { kind: v.kind, id: v.id.toLowerCase() }
    : undefined;
}

function parseAsk(body: Record<string, unknown>, g: Guards): AskRequest | null {
  const { mode, q, model, contextK, think } = body;
  if (mode !== 'ask' && mode !== 'find') return null;
  if (typeof q !== 'string' || q.trim() === '' || q.length > MAX_QUESTION) return null;
  if (!absent(model) && !g.isModelName(model)) return null;
  if (!absent(contextK) && !(g.CONTEXT_OPTIONS as readonly unknown[]).includes(contextK)) return null;
  if (!absent(think) && think !== 'off' && think !== 'low' && think !== 'high') return null;
  const history = parseHistory(body.history);
  const about = parseAbout(body.about, g);
  if (history === null || about === undefined) return null;
  return {
    op: 'ask',
    mode,
    q: q.trim(),
    history,
    model: absent(model) ? null : g.canonicalModel(model as string),
    contextK: absent(contextK) ? null : (contextK as ContextK),
    think: absent(think) ? 'off' : (think as Think),
    about,
  };
}

/** The models, ask or pull request in a body, or null for anything else (or anything off). */
export function parseNewRequest(body: unknown, g: Guards): NewRequest | null {
  if (!isRecord(body)) return null;
  switch (body.op) {
    case 'models':
      return { op: 'models' };
    case 'ask':
      return parseAsk(body, g);
    case 'pull':
      return typeof body.name === 'string' && body.name.length <= 200 && PULL_NAME.test(body.name)
        ? { op: 'pull', name: body.name }
        : null;
    default:
      return null;
  }
}
