import { describe, expect, it } from 'vitest';
import { plainSnippet, snippetLine } from './snippetText';

describe('plainSnippet', () => {
  it('turns table rows into cells and drops rules, hashes and emphasis', () => {
    expect(plainSnippet('## Ports\n| Port | Use |\n|---|---|\n| 8443 | **receiver** |')).toBe(
      'Ports Port · Use 8443 · receiver',
    );
    expect(plainSnippet('- `docker` run\n---')).toBe('docker run');
  });

  it('keeps underscores inside words', () => {
    expect(plainSnippet('mcp__Claude_Browser__ tools')).toBe('mcp__Claude_Browser__ tools');
  });
});

describe('snippetLine', () => {
  it('wraps in ellipses without doubling a cut one', () => {
    expect(snippetLine('some text')).toBe('…some text…');
    expect(snippetLine('some text…')).toBe('…some text…');
  });
});
