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

/** The override wins; otherwise only a tool the server marks read-only runs without asking. */
export const runsWithoutAsking = (
  overrides: Record<string, 'ask' | 'auto'>,
  tool: string,
  readOnly: boolean,
): boolean => {
  const o = Object.prototype.hasOwnProperty.call(overrides, tool) ? overrides[tool] : undefined;
  return o === 'auto' || (o !== 'ask' && readOnly);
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
        auto: runsWithoutAsking(s.overrides, t.name, t.readOnly),
      });
      defs.push({
        type: 'function',
        function: { name: fn, description: t.description.slice(0, MAX_DESC), parameters: schema },
      });
    }
  }
  return { offered, defs };
}
