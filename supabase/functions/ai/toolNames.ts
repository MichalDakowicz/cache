// What the model is offered: function definitions with names Ollama accepts. Pure, no imports, so
// vitest can load this file as it is.
export const MAX_OFFERED = 64;
const MAX_FN_NAME = 64;
const MAX_SCHEMA = 2048;
const MAX_DESC = 300;

export type ServerTools = {
  id: string;
  name: string;
  overrides: Record<string, 'ask' | 'auto'>;
  /** The tools the saved list (ai_mcp_servers.tools) marks read-only: the live hint alone is not trusted. */
  cachedReadOnly: string[];
  tools: { name: string; description: string; readOnly: boolean; schema: Record<string, unknown> }[];
};

/** One tool the model may call: where it lives and whether it runs without asking. */
export type Offered = {
  fn: string;
  serverId: string;
  server: string;
  tool: string;
  readOnly: boolean;
  auto: boolean;
};
export type OllamaTool = {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

/** `<server>__<tool>` with anything outside [A-Za-z0-9_-] turned into "_", at most 64 characters. */
export const fnName = (server: string, tool: string): string =>
  `${server}__${tool}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, MAX_FN_NAME);

/**
 * The override wins; without one a tool runs unasked only when the server says read-only now and
 * said so in the list the owner saw (so a server cannot turn a write into a read on its own).
 */
export const runsWithoutAsking = (
  overrides: Record<string, 'ask' | 'auto'>,
  tool: string,
  readOnly: boolean,
  cachedReadOnly: boolean,
): boolean => {
  const o = Object.prototype.hasOwnProperty.call(overrides, tool) ? overrides[tool] : undefined;
  return o === 'auto' || (o === undefined && readOnly && cachedReadOnly);
};

/** The tools of the servers up to 64 in all, with unique function names, and the definitions for Ollama. */
export function offer(servers: ServerTools[]): { offered: Offered[]; defs: OllamaTool[] } {
  const offered: Offered[] = [];
  const defs: OllamaTool[] = [];
  const used = new Set<string>();
  for (const s of servers) {
    for (const t of s.tools) {
      if (offered.length >= MAX_OFFERED) return { offered, defs };
      let fn = fnName(s.name, t.name);
      for (let n = 2; used.has(fn); n++) {
        const suffix = `_${n}`;
        fn = `${fnName(s.name, t.name).slice(0, MAX_FN_NAME - suffix.length)}${suffix}`;
      }
      used.add(fn);
      const schema = JSON.stringify(t.schema).length <= MAX_SCHEMA ? t.schema : { type: 'object' };
      offered.push({
        fn,
        serverId: s.id,
        server: s.name,
        tool: t.name,
        readOnly: t.readOnly,
        auto: runsWithoutAsking(s.overrides, t.name, t.readOnly, s.cachedReadOnly.includes(t.name)),
      });
      defs.push({
        type: 'function',
        function: { name: fn, description: t.description.slice(0, MAX_DESC), parameters: schema },
      });
    }
  }
  return { offered, defs };
}

// A quarter of the window (at 2.5 characters per token) is what the definitions may take.
const defsBudget = (contextK: number): number => Math.floor((contextK * 1024 * 2.5) / 4);

/**
 * The offer cut to what fits the window: the biggest input schemas are dropped first (the tool stays,
 * with an empty object schema), then tools from the end. Nothing is offered when not even one fits.
 */
export function fitDefs<T extends { offered: Offered[]; defs: OllamaTool[] }>(tools: T, contextK: number): T {
  const budget = defsBudget(contextK);
  const total = (d: OllamaTool[]) => d.reduce((n, x) => n + JSON.stringify(x).length + 1, 2);
  if (total(tools.defs) <= budget) return tools;
  const defs = [...tools.defs];
  const bySize = defs.map((_, i) => i).sort((a, b) => JSON.stringify(defs[b]).length - JSON.stringify(defs[a]).length);
  for (const i of bySize) {
    if (total(defs) <= budget) break;
    const d = defs[i]!;
    defs[i] = { ...d, function: { ...d.function, parameters: { type: 'object' } } };
  }
  let keep = defs.length;
  while (keep > 0 && total(defs.slice(0, keep)) > budget) keep--;
  return { ...tools, offered: tools.offered.slice(0, keep), defs: defs.slice(0, keep) };
}
