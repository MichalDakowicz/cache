import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(join(__dirname, name), 'utf8');

describe('the viewer gets the swipe', () => {
  // React Native's Modal takes every touch nobody inside it takes on touch down, and after that
  // a move is only offered above the Modal: a viewer that waits for the move never pages.
  it('takes the touch on down, not only on a move', () => {
    const gesture = read('useViewerGesture.ts');
    expect(gesture).toMatch(/onStartShouldSetPanResponder:\s*\(\)\s*=>\s*true/);
    expect(gesture).not.toMatch(/onMoveShouldSetPanResponder/);
  });

  it('sits inside the Modal, on the area the pictures slide in', () => {
    const viewer = read('ImageViewer.tsx');
    expect(viewer).toMatch(/<Modal[\s\S]*<View style=\{s\.area\}[^>]*\{\.\.\.gesture\.handlers\}/);
  });
});
