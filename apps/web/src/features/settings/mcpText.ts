import type { McpServer, McpTool } from '@cache/core';

export const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;
const MAX_URL = 2048;

export const validName = (name: string): boolean => NAME_PATTERN.test(name.trim());

export const validAddress = (url: string): boolean => {
  const v = url.trim();
  return v.length <= MAX_URL && /^https?:\/\/\S+$/i.test(v);
};

export const nameTaken = (name: string, servers: McpServer[]): boolean =>
  servers.some((s) => s.name === name.trim());

export const toolCount = (n: number): string => `${n} ${n === 1 ? 'tool' : 'tools'}`;

/** "address · N tools · token": the tool count once known, "token" when one is stored. */
export function serverHint(s: McpServer): string {
  return [s.url, s.tools.length ? toolCount(s.tools.length) : '', s.hasToken ? 'token' : '']
    .filter(Boolean)
    .join(' · ');
}

/** What runs without asking unless the owner changed it: only tools marked read-only. */
export const toolMode = (tool: McpTool, overrides: McpServer['overrides']): 'ask' | 'auto' =>
  overrides[tool.name] ?? (tool.readOnly ? 'auto' : 'ask');
