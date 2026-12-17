import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dropPreview, hasPreview, stagePreview } from './previews';

const ID = '0f8e1c2a-0000-4000-8000-00000000000a';

describe('the viewer shows a capture photo that is not handed over yet', () => {
  it('counts a staged picture as one it can show, until it is handed over', () => {
    expect(hasPreview(ID)).toBe(false);
    stagePreview(ID, 'file:///capture-images/a/display');
    expect(hasPreview(ID)).toBe(true);
    dropPreview(ID);
    expect(hasPreview(ID)).toBe(false);
  });

  it('draws each slide from the same staged-aware file as the inline picture', () => {
    const slide = readFileSync(join(__dirname, 'ViewerSlide.tsx'), 'utf8');
    expect(slide).toContain('useImageUri(id, useImageState(id).status)');
    expect(slide).not.toContain('displayUri(');
  });
});
