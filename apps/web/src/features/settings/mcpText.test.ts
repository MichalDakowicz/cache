import { describe, expect, it } from 'vitest';
import type { McpServer } from '@cache/core';
import { nameTaken, serverHint, toolMode, validAddress, validName } from './mcpText';

const server = (over: Partial<McpServer> = {}): McpServer => ({
  id: 's',
  name: 'home',
  url: 'http://h/mcp',
  hasToken: false,
  tools: [],
  overrides: {},
  onDefault: false,
  ...over,
});

describe('mcp names and addresses', () => {
  it('accepts the server name pattern, trimmed, up to 40 characters', () => {
    expect(validName(' home-1.a_b ')).toBe(true);
    expect(validName('')).toBe(false);
    expect(validName('-x')).toBe(false);
    expect(validName('a b')).toBe(false);
    expect(validName('a'.repeat(41))).toBe(false);
  });
  it('needs an http(s) address', () => {
    expect(validAddress('http://192.168.1.2:3000/mcp')).toBe(true);
    expect(validAddress('https://x.y')).toBe(true);
    expect(validAddress('ftp://x')).toBe(false);
    expect(validAddress('')).toBe(false);
  });
  it('knows a taken name', () => {
    expect(nameTaken(' home ', [server()])).toBe(true);
    expect(nameTaken('other', [server()])).toBe(false);
  });
});

describe('serverHint', () => {
  const tools = [{ name: 'a', description: '', readOnly: true }];
  it('joins address, tool count and token', () => {
    expect(serverHint(server())).toBe('http://h/mcp');
    expect(serverHint(server({ tools }))).toBe('http://h/mcp · 1 tool');
    expect(serverHint(server({ tools: [...tools, ...tools], hasToken: true }))).toBe(
      'http://h/mcp · 2 tools · token',
    );
  });
});

describe('toolMode', () => {
  it("is the override, else Don't ask for read-only tools and Ask first for the rest", () => {
    const ro = { name: 'r', description: '', readOnly: true };
    const rw = { name: 'w', description: '', readOnly: false };
    expect(toolMode(ro, {})).toBe('auto');
    expect(toolMode(rw, {})).toBe('ask');
    expect(toolMode(ro, { r: 'ask' })).toBe('ask');
    expect(toolMode(rw, { w: 'auto' })).toBe('auto');
  });
});
