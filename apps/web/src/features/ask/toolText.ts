import type { ChatModelInfo, McpServer } from '@cache/core';

/** ChatModelInfo.tools is Ollama's `tools` capability; an older function deploy has none. */
export const modelCanUseTools = (info: ChatModelInfo | undefined): boolean => info?.tools === true;

export const toggleTool = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

/** "1 tool" / "N tools", counting only servers that still exist; empty when none. */
export function toolsFlag(ids: string[], servers: McpServer[]): string {
  const n = servers.filter((s) => ids.includes(s.id)).length;
  return n === 0 ? '' : n === 1 ? '1 tool' : `${n} tools`;
}

/** The chip's flags: "web", the tool count, or "web · 2 tools". */
export const chipFlags = (web: boolean, tools: string): string =>
  [web ? 'web' : '', tools].filter(Boolean).join(' · ');

/** An unreachable server's switch can still turn it off; only turning it on is blocked. */
export const switchDisabled = (canUse: boolean, away: boolean, on: boolean): boolean =>
  !canUse || (away && !on);
