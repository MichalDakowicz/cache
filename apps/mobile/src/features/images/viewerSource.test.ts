import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// no React Native renderer ships with the app's React: the slide is called as React would, with
// the store hook reading its snapshot, and the element it returns is looked at
vi.mock('react', async (actual) => ({
  ...(await actual<typeof import('react')>()),
  useSyncExternalStore: (_sub: unknown, snapshot: () => unknown) => snapshot(),
}));
vi.mock('react-native', () => ({ Animated: { View: 'Animated.View' }, Image: 'Image' }));
const state = { status: null as string | null };
vi.mock('./useImageState', () => ({ useImageState: () => state }));
vi.mock('../../native/imageBlobs', () => ({ displayUri: (id: string) => `file:///blobs/${id}` }));

const { dropPreview, hasPreview, stagePreview } = await import('./previews');
const { ViewerSlide } = await import('./ViewerSlide');

const ID = '0f8e1c2a-0000-4000-8000-00000000000a';
const STAGED = 'file:///capture-images/a/display';

type Slide = ReactElement<{ children: ReactElement<{ source: { uri: string } }> | null }>;
const shown = (): string | null => {
  const zero = { scale: 1, x: 0, y: 0 } as never;
  const slide = ViewerSlide({ id: ID, box: { w: 4, h: 3 }, offset: 0, gesture: zero }) as Slide;
  return slide.props.children?.props.source.uri ?? null;
};

describe('the viewer shows a capture photo that is not handed over yet', () => {
  it('counts a staged picture as one it can show, until it is handed over', () => {
    expect(hasPreview(ID)).toBe(false);
    stagePreview(ID, STAGED);
    expect(hasPreview(ID)).toBe(true);
    dropPreview(ID);
    expect(hasPreview(ID)).toBe(false);
  });

  it("draws the staged photo's own file in its slide, then the display copy once stored", () => {
    expect(shown()).toBeNull();
    stagePreview(ID, STAGED);
    expect(shown()).toBe(STAGED);
    state.status = 'saved';
    expect(shown()).toBe(`file:///blobs/${ID}`);
    dropPreview(ID);
  });
});
