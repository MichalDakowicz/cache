import { describe, expect, it } from 'vitest';
import { plainSnippet, snippetLine } from './snippetText';

describe('plainSnippet', () => {
  it('turns table rows into cells and drops rules, hashes and emphasis', () => {
    expect(plainSnippet('## Ports\n| Port | Use |\n|---|---|\n| 8443 | **receiver** |')).toBe(
      'Ports Port · Use 8443 · receiver',
    );
    expect(plainSnippet('- `docker` run\n---')).toBe('docker run');
  });

  it('drops table separator rows and dash-only cells', () => {
    const table =
      '| File | Committed | What it holds |\n| ------ | :---: | ------------ |\n| a.md | yes | notes |';
    expect(plainSnippet(table)).toBe('File · Committed · What it holds a.md · yes · notes');
    expect(plainSnippet('File | Committed | What it holds | ------------------------')).toBe(
      'File · Committed · What it holds',
    );
  });

  it('removes a cut separator run anywhere, with its " · "', () => {
    expect(plainSnippet('| File | What it holds |\n| ------ | ------------…')).toBe(
      'File · What it holds …',
    );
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
