import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(__dirname, '..', '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

describe('image ops are mounted', () => {
  it('leaves no placeholder ops behind', () => {
    const left = files(src).filter(
      (f) => !f.endsWith('mounted.test.ts') && readFileSync(f, 'utf8').includes('stubOps'),
    );
    expect(left).toEqual([]);
  });

  it('the open note makes the ops once, draws the layer once and gives the ops to its pictures', () => {
    const screen = read('features/notes/NoteScreen.tsx');
    expect(screen.match(/useImageOps\(/g)).toHaveLength(1);
    expect(screen.match(/\{layer\}/g)).toHaveLength(1);
    expect(screen).toContain('ops={ops}');
    const body = read('features/notes/NoteBody.tsx');
    for (const part of ['ImageHeader', 'BodyEditor', 'ImageAttach'])
      expect(body).toMatch(new RegExp(`<${part}[^>]*ops=\\{ops\\}`, 's'));
  });

  it('the open doc has its own ops and layer, given to its three kinds of pictures', () => {
    const screen = read('features/docs/DocOpened.tsx');
    expect(screen.match(/useImageOps\(/g)).toHaveLength(1);
    expect(screen.match(/\{layer\}/g)).toHaveLength(1);
    const body = read('features/docs/DocBody.tsx');
    for (const part of ['ImageHeader', 'ImageFigure', 'ImageAttach'])
      expect(body).toMatch(new RegExp(`<${part}[^>]*ops=\\{ops\\}`, 's'));
  });

  it('the capture bar has its own ops and layer', () => {
    expect(read('features/notes/useCapture.ts')).toContain('useImageOps(');
    expect(read('features/notes/CaptureBar.tsx')).toContain('ops={capture.images.ops}');
    expect(read('features/notes/CaptureBar.tsx')).toContain('capture.images.layer');
  });
});
