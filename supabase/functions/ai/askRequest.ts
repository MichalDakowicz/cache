// Request parsing for the models, ask and pull ops. No Deno APIs, so vitest can import it.
import type * as Lib from './lib.ts';
import type { ContextK, Kind } from './lib.ts';

// Up to 8 servers, each with an id and a token (at most MAX_TOKEN characters of up to three bytes).
export const MAX_TOOL_SERVERS = 8;
export const MAX_TOKEN = 4096;
const MAX_TOOLS_BYTES = MAX_TOOL_SERVERS * (3 * MAX_TOKEN + 100);
export const MAX_ASK_BODY = 128 * 1024 + MAX_TOOLS_BYTES;
export const MAX_RESUME = 160 * 1024;
export const MAX_PARTIAL = 32_000;
export const MAX_QUESTION = 4000;
// The partial as it travels in the body (JSON-escaped, quotes included): the share MAX_RESEARCH_BODY
// assumes, so control characters (six bytes each once escaped) cannot push the body past it.
export const MAX_PARTIAL_BYTES = 3 * MAX_PARTIAL + 2;
// A continuation: the resume (bytes) plus the partial answer and the question, which are limited in
// characters of up to three bytes each, plus the envelope.
export const MAX_RESEARCH_BODY =
  MAX_RESUME + 3 * MAX_PARTIAL + 3 * MAX_QUESTION + 4 * 1024 + MAX_TOOLS_BYTES;
const MAX_TITLE = 300;
const MAX_HOST = 253;
// Notes and docs, web pages and tool results: up to 8 of each.
const MAX_RESUME_SOURCES = 24;
export const MAX_ANSWER = 8000;
export const MAX_ABOUT_TEXT = 16000;
export const MAX_HISTORY = 6;

export type Think = 'off' | 'low' | 'high';
export type Turn = { q: string; a: string };
export type About = { kind: Kind; id: string } | { text: string };
/** Which notes and docs a run looks at: absent means all; a folder includes its subfolders. */
export type Scope = { workspace?: string; folder?: string };

/** One numbered source block of the research prompt; a web page's text is what was kept of it. */
export type ResumeSource = {
  n: number;
  kind: 'note' | 'doc' | 'web' | 'tool';
  title: string;
  host: string;
  text: string;
};
/**
 * Everything needed to go on writing after the request's time cap cut the write-up short. Its scope
 * is where the sources were found; a continuation may not name another.
 */
export type Resume = {
  model: string;
  contextK: ContextK;
  think: Think;
  sources: ResumeSource[];
  history: Turn[];
  context: string | null;
} & Scope;

/** A server switched on in the chat; the token is the one the device opened, or null for none. */
export type ToolRef = { id: string; token: string | null };
/** The owner's decision on the call a paused run saved. */
export type Approval = { id: string; allow: boolean };

type Common = {
  op: 'ask';
  q: string;
  history: Turn[];
  model: string | null;
  contextK: ContextK | null;
  think: Think;
  about: About | null;
  chat: string | null;
  tools: ToolRef[];
  approval: Approval | null;
  /** The turn this run belongs to; required with servers or a decision, since an approval waits per turn. */
  position: number | null;
} & Scope;
export type ResearchRequest = Common & {
  mode: 'research';
  web: boolean;
  resume: Resume | null;
  partial: string;
};
export type AskRequest = (Common & { mode: 'ask' | 'find' }) | ResearchRequest;

/** The most a request body may be: research carries sources and a partial answer. */
export const bodyLimit = (req: AskRequest): number =>
  req.mode === 'research' ? MAX_RESEARCH_BODY : MAX_ASK_BODY;
/** The validators of lib.ts, passed in so this file imports nothing at run time (vitest loads it as it is). */
export type Guards = Pick<typeof Lib, 'CONTEXT_OPTIONS' | 'canonicalModel' | 'isModelName' | 'isUuid'>;

/** Probe a server by address (before it is saved) or by id (the saved one). */
export type McpToolsRequest = {
  op: 'mcp_tools';
  url: string | null;
  id: string | null;
  token: string | null;
};

export type NewRequest =
  | { op: 'models' }
  | AskRequest
  | { op: 'pull'; name: string }
  | McpToolsRequest;

// [namespace/]model[:tag]. No registry host (a segment before "/" with a dot), no "..".
const PULL_NAME = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)?(:[a-z0-9][a-z0-9._-]*)?$/i;

export function isPullName(name: unknown): name is string {
  if (typeof name !== "string" || name.length > 200 || name.includes("..")) return false;
  if (!PULL_NAME.test(name)) return false;
  const slash = name.indexOf("/");
  return slash < 0 || !name.slice(0, slash).includes(".");
}

const RANK = { note: 0, doc: 0, web: 1, tool: 2 } as const;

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

function parseResume(v: unknown, g: Guards): Resume | null {
  if (!isRecord(v) || new TextEncoder().encode(JSON.stringify(v)).length > MAX_RESUME) return null;
  const { model, contextK, think, sources, context } = v;
  if (!g.isModelName(model)) return null;
  if (!(g.CONTEXT_OPTIONS as readonly unknown[]).includes(contextK)) return null;
  if (think !== 'off' && think !== 'low' && think !== 'high') return null;
  if (!Array.isArray(sources) || sources.length > MAX_RESUME_SOURCES) return null;
  if (!absent(context) && (typeof context !== 'string' || context.length > MAX_ABOUT_TEXT)) return null;
  const history = parseHistory(v.history);
  const scope = parseScope(v, g);
  if (history === null || scope === null) return null;
  const out: ResumeSource[] = [];
  for (const s of sources) {
    if (!isRecord(s) || s.n !== out.length + 1) return null;
    const { kind, title, host, text } = s;
    if (kind !== 'note' && kind !== 'doc' && kind !== 'web' && kind !== 'tool') return null;
    if (typeof title !== 'string' || title.length > MAX_TITLE || typeof text !== 'string') return null;
    if (typeof host !== 'string' || host.length > MAX_HOST || (kind === 'web') !== (host !== '')) return null;
    // Notes come first, then the web, then tool results: the numbering the answer so far was written with.
    if (out.some((o) => RANK[o.kind] > RANK[kind])) return null;
    out.push({ n: out.length + 1, kind, title, host, text });
  }
  return {
    model: g.canonicalModel(model),
    contextK: contextK as ContextK,
    think,
    sources: out,
    history,
    context: absent(context) ? null : (context as string),
    ...scope,
  };
}

function parseResearch(body: Record<string, unknown>, base: Common, g: Guards): ResearchRequest | null {
  const { web, resume, partial } = body;
  if (!absent(web) && typeof web !== 'boolean') return null;
  if (!absent(partial) && (typeof partial !== 'string' || partial.length > MAX_PARTIAL)) return null;
  if (typeof partial === 'string' && new TextEncoder().encode(JSON.stringify(partial)).length > MAX_PARTIAL_BYTES) {
    return null;
  }
  const parsed = absent(resume) ? null : parseResume(resume, g);
  if (!absent(resume) && parsed === null) return null;
  if (otherScope(parsed, base)) return null;
  // a continuation runs in its run's scope: the one it names is the same (checked above), or none
  return {
    ...base,
    ...(parsed ? scopeOf(parsed) : {}),
    mode: 'research',
    web: web === true,
    resume: parsed,
    partial: (partial as string | undefined) ?? '',
  };
}

function parseTools(body: Record<string, unknown>, g: Guards): Pick<Common, 'chat' | 'tools' | 'approval' | 'position'> | null {
  const { chat, tools, approval, position } = body;
  if (!absent(chat) && !g.isUuid(chat)) return null;
  if (!absent(position) && (!Number.isInteger(position) || (position as number) < 0 || (position as number) > 100_000)) return null;
  const refs: ToolRef[] = [];
  if (!absent(tools)) {
    if (!Array.isArray(tools) || tools.length > MAX_TOOL_SERVERS) return null;
    for (const t of tools) {
      if (!isRecord(t) || !g.isUuid(t.id)) return null;
      if (!absent(t.token) && (typeof t.token !== 'string' || t.token.length > MAX_TOKEN)) return null;
      const id = t.id.toLowerCase();
      if (refs.some((r) => r.id === id)) continue;
      refs.push({ id, token: typeof t.token === 'string' && t.token !== '' ? t.token : null });
    }
  }
  let decision: Approval | null = null;
  if (!absent(approval)) {
    if (!isRecord(approval) || !g.isUuid(approval.id) || typeof approval.allow !== 'boolean') return null;
    decision = { id: approval.id.toLowerCase(), allow: approval.allow };
  }
  if ((refs.length > 0 || decision) && absent(chat)) return null;
  return {
    chat: absent(chat) ? null : (chat as string).toLowerCase(),
    tools: refs,
    approval: decision,
    position: absent(position) ? null : (position as number),
  };
}

/**
 * A continuation whose scope is not its run's: once a request names a workspace or a folder, both
 * must be the run's (a run without one was over all of them). One that names none is let through
 * and takes the run's scope (an approval request carries none). No run (null) binds nothing.
 */
export const otherScope = (run: Scope | null, req: Scope): boolean =>
  run !== null &&
  (req.workspace !== undefined || req.folder !== undefined) &&
  (run.workspace !== req.workspace || run.folder !== req.folder);

/** Just the scope of a request or resume. */
export const scopeOf = (s: Scope): Scope => ({
  ...(s.workspace ? { workspace: s.workspace } : {}),
  ...(s.folder ? { folder: s.folder } : {}),
});

/** The scope as the arguments of search_all, ai_pieces and ai_index_total (left out when absent). */
export const scopeArgs = (s: Scope): { p_workspace?: string; p_folder?: string } => ({
  ...(s.workspace ? { p_workspace: s.workspace } : {}),
  ...(s.folder ? { p_folder: s.folder } : {}),
});

/** The workspace and folder of a body: each absent or null (all) or an id. */
function parseScope(v: Record<string, unknown>, g: Guards): Scope | null {
  const out: Scope = {};
  for (const k of ['workspace', 'folder'] as const) {
    const id = v[k];
    if (absent(id)) continue;
    if (!g.isUuid(id)) return null;
    out[k] = id.toLowerCase();
  }
  return out;
}

function parseAsk(body: Record<string, unknown>, g: Guards): AskRequest | null {
  const { mode, q, model, contextK, think } = body;
  if (mode !== 'ask' && mode !== 'find' && mode !== 'research') return null;
  if (typeof q !== 'string' || q.trim() === '' || q.length > MAX_QUESTION) return null;
  if (!absent(model) && !g.isModelName(model)) return null;
  if (!absent(contextK) && !(g.CONTEXT_OPTIONS as readonly unknown[]).includes(contextK)) return null;
  if (!absent(think) && think !== 'off' && think !== 'low' && think !== 'high') return null;
  const history = parseHistory(body.history);
  const about = parseAbout(body.about, g);
  const withTools = parseTools(body, g);
  const scope = parseScope(body, g);
  if (history === null || about === undefined || withTools === null || scope === null) return null;
  const usesTools = withTools.tools.length > 0 || withTools.approval !== null;
  if (mode !== 'find' && usesTools && withTools.position === null) return null;
  const base: Common = {
    op: 'ask',
    q: q.trim(),
    history,
    model: absent(model) ? null : g.canonicalModel(model as string),
    contextK: absent(contextK) ? null : (contextK as ContextK),
    think: absent(think) ? 'off' : (think as Think),
    about,
    ...scope,
    // Find never uses tools and has nothing to continue.
    ...(mode === 'find' ? { ...withTools, tools: [], approval: null } : withTools),
  };
  return mode === 'research' ? parseResearch(body, base, g) : { ...base, mode };
}

/** A probe by address (before saving a server) or by id (the saved one), with an optional token. */
function parseMcpTools(body: Record<string, unknown>, g: Guards): McpToolsRequest | null {
  const { url, id, token } = body;
  if (absent(url) === absent(id)) return null;
  if (!absent(token) && (typeof token !== 'string' || token.length > MAX_TOKEN)) return null;
  const t = typeof token === 'string' && token !== '' ? token : null;
  if (!absent(id)) return g.isUuid(id) ? { op: 'mcp_tools', url: null, id: id.toLowerCase(), token: t } : null;
  return typeof url === 'string' && url.length <= 2048 && /^https?:[/][/]/.test(url)
    ? { op: 'mcp_tools', url, id: null, token: t }
    : null;
}

/** The models, ask, pull or mcp_tools request in a body, or null for anything else (or anything off). */
export function parseNewRequest(body: unknown, g: Guards): NewRequest | null {
  if (!isRecord(body)) return null;
  switch (body.op) {
    case 'models':
      return { op: 'models' };
    case 'ask':
      return parseAsk(body, g);
    case 'mcp_tools':
      return parseMcpTools(body, g);
    case 'pull':
      return isPullName(body.name)
        ? { op: 'pull', name: body.name }
        : null;
    default:
      return null;
  }
}
