import { ownerFetch } from '../_shared/ownerFetch.ts';
import { connect, type McpClient } from './mcpClient.ts';
import { openLegacy } from './mcpLegacy.ts';
import * as parse from './mcpParse.ts';

/** Connects to one of the owner's MCP servers with the real fetch (see mcpClient.ts). */
export const connectMcp = (url: string, token: string | undefined, signal: AbortSignal): Promise<McpClient> =>
  connect(url, token, { fetch: ownerFetch, parse, legacy: openLegacy }, signal);
