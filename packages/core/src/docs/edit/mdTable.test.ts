import { describe, expect, it } from 'vitest';
import { cellShown, cellValue, escapeCell, setCell, splitRow } from './mdTable';

/** The reader as it was before any writer change; stored docs must keep reading this way. */
const legacyShown = (text: string) => text.replace(/\\\|/g, '|');
const legacyValue = (line: string, i: number) => legacyShown(splitRow(line)[i]?.text ?? '');

/** Deterministic strings over the characters that matter to escaping. */
function* strings(count: number) {
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
  const alphabet = ['a', '\\', '|', ' ', 'x', '\\', '|'];
  for (let n = 0; n < count; n++) {
    let s = '';
    const len = next() % 14;
    for (let k = 0; k < len; k++) s += alphabet[next() % alphabet.length];
    yield s;
  }
}

/** A typed pipe after an odd run of backslashes: that backslash is the escape itself, so it cannot read back. */
const representable = (x: string) => !/(^|[^\\])(\\\\)*\\\|/.test(x);

describe('table cell escaping', () => {
  it('reads every input exactly as the legacy reader did', () => {
    for (const s of strings(4000)) {
      expect(cellShown(s)).toBe(legacyShown(s));
      expect(cellShown(`\\\\\\${s}`)).toBe(legacyShown(`\\\\\\${s}`));
    }
    expect(cellShown('a\\\\\\|')).toBe('a\\\\|');
  });

  it('writes text the legacy reader decodes back to what was typed', () => {
    let checked = 0;
    for (const x of strings(4000)) {
      for (const line of ['| a | b |', 'a | b']) {
        for (const i of [0, 1]) {
          const out = setCell(line, i, x);
          expect(splitRow(out)).toHaveLength(2);
          expect(legacyValue(out, 1 - i)).toBe(legacyValue(line, 1 - i));
          const shown = legacyValue(out, i);
          if (representable(x.trim())) {
            expect(shown).toBe(x.trim());
            checked++;
          }
          // rewriting what is shown changes nothing
          expect(setCell(out, i, shown)).toBe(out);
        }
      }
    }
    expect(checked).toBeGreaterThan(4000);
  });

  it('keeps a cell that ends in backslashes', () => {
    const out = setCell('| a | b |', 0, 'c:\\dir\\\\');
    expect(splitRow(out)).toHaveLength(2);
    expect(cellValue(out, 0)).toBe('c:\\dir\\\\');
  });

  it('stays linear on long backslash runs', () => {
    const run = '\\'.repeat(100_000);
    const start = performance.now();
    expect(escapeCell(run)).toBe(run);
    expect(cellShown(run)).toBe(run);
    expect(escapeCell(`${run}|`)).toHaveLength(100_002);
    setCell('| a | b |', 0, run);
    expect(performance.now() - start).toBeLessThan(250);
  });
});
