import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { breakpoints } from '@cache/tokens';

const dir = new URL('.', import.meta.url);
const files = readdirSync(dir).filter((f) => /^styles\.narrow.*\.css$/.test(f));
const allowed = new Set<number>(Object.values(breakpoints));
const QUERY =
  /^@media\s*\(\s*max-width:\s*(\d+)px\s*\)(\s+and\s+\(\s*(hover:\s*none|pointer:\s*coarse)\s*\))?$/;

/** Elements that exist only for narrow layouts: hidden at 1024 and wider by a rule outside any query. */
const NARROW_ONLY = new Set([
  '.vault .pane-back',
  '.conflict-tabs',
  '.doc-top .outline-pill',
  '.pop.pop-outline',
]);

interface Block {
  prelude: string;
  body: string;
}

function topLevel(css: string): Block[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks: Block[] = [];
  let depth = 0;
  let start = 0;
  let open = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth === 0) open = i;
      depth++;
    } else if (text[i] === '}') {
      depth--;
      if (depth === 0) {
        blocks.push({ prelude: text.slice(start, open).trim(), body: text.slice(open + 1, i) });
        start = i + 1;
      }
    }
  }
  return blocks;
}

describe('narrow stylesheets leave 1024 px and wider untouched', () => {
  it.each(files)('%s', (file) => {
    const css = readFileSync(new URL(file, dir), 'utf8');
    for (const { prelude, body } of topLevel(css)) {
      if (prelude.startsWith('@media')) {
        const m = QUERY.exec(prelude);
        expect(m, `${file}: ${prelude}`).not.toBeNull();
        expect(allowed.has(Number(m?.[1])), `${file}: ${prelude}`).toBe(true);
      } else {
        // outside a query only "hidden until a narrow rule shows it" is allowed, for narrow-only elements
        const decls = body
          .split(';')
          .map((d) => d.trim())
          .filter(Boolean);
        expect(
          decls.every((d) => /^display:\s*none$/.test(d)),
          `${file}: ${prelude}`,
        ).toBe(true);
        for (const selector of prelude.split(',').map((s) => s.trim())) {
          expect(
            NARROW_ONLY.has(selector),
            `${file}: ${selector} is not a narrow-only element`,
          ).toBe(true);
        }
      }
    }
  });
});
