// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as core from '@cache/core';
import { addImages } from './addImages';
import { isAnimated } from './animated';
import { attachLabel } from './attachLabel';
import { compress } from './compress';
import { figureProps } from './figureProps';
import { imageMenu } from './imageMenu';
import { originalFileName } from './saveOriginal';
import { viewerList } from './viewerList';
import { toast } from '../../lib/toast';

vi.mock('./compress', () => ({ compress: vi.fn() }));
vi.mock('../../lib/toast', () => ({ toast: vi.fn() }));
vi.mock('@cache/core', async (load) => ({
  ...(await load<typeof core>()),
  imagePipeline: vi.fn(),
}));

const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
const line = (n: number, place: core.ImagePlace) =>
  core.serializeImageToken({ id: id(n), place, caption: '' });

describe('viewerList', () => {
  const body = [line(1, 'attachment'), line(2, 'text'), line(3, 'header')].join('\n');
  it('goes header, text, attachments', () => {
    expect(viewerList(body).map((t) => t.id)).toEqual([id(3), id(2), id(1)]);
  });
  it('skips what is not here', () => {
    expect(viewerList(body, (x) => x !== id(2)).map((t) => t.id)).toEqual([id(3), id(1)]);
  });
});

describe('imageMenu', () => {
  const act = { place: vi.fn(), caption: vi.fn(), save: vi.fn(), remove: vi.fn(), retire: vi.fn() };

  it('checks the current place and moves only to another', () => {
    const items = imageMenu('text', false, act).flatMap((m) => (m.kind === 'item' ? [m] : []));
    expect(items.map((m) => m.label)).toEqual([
      'Header',
      'In the text',
      'Attachments',
      'Caption…',
      'Save original',
      'Remove',
    ]);
    expect(items.slice(0, 3).map((m) => m.checked)).toEqual([false, true, false]);
    items[1]!.onSelect();
    expect(act.place).not.toHaveBeenCalled();
    items[0]!.onSelect();
    expect(act.place).toHaveBeenCalledWith('header');
  });

  it('cannot save the original offline', () => {
    const save = imageMenu('text', true, act).find(
      (m) => m.kind === 'item' && m.label === 'Save original',
    );
    expect(save).toMatchObject({ disabled: true });
  });
});

describe('figureProps', () => {
  const ops = { open: vi.fn(), menu: vi.fn(), remove: vi.fn(), retire: vi.fn(), caption: vi.fn() };
  const press = (key: string, inner = false) => {
    const target = {};
    figureProps('a', ops).onKeyDown({
      key,
      target,
      currentTarget: inner ? {} : target,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as never);
  };

  it('opens on Enter and removes on Delete, only from the figure itself', () => {
    press('Enter', true);
    press('Delete', true);
    expect(ops.open).not.toHaveBeenCalled();
    expect(ops.remove).not.toHaveBeenCalled();
    press('Enter');
    press('Delete');
    expect(ops.open).toHaveBeenCalledWith('a');
    expect(ops.remove).toHaveBeenCalledWith('a');
  });
});

describe('names and formats', () => {
  it('names a saved original', () => {
    expect(originalFileName('cabin.jpg', 'image/jpeg')).toBe('cabin.jpg');
    expect(originalFileName(null, 'image/png')).toBe('image.png');
  });
  it('counts attachments', () => {
    expect([attachLabel(1), attachLabel(2)]).toEqual(['1 attachment', '2 attachments']);
  });
  it('knows an animated file', () => {
    const webp = (flags: number) => {
      const head = new Uint8Array(32);
      head.set(new TextEncoder().encode('VP8X'), 12);
      head[20] = flags;
      return head;
    };
    const avif = (brand: string) => {
      const head = new Uint8Array([0, 0, 0, 20, ...new TextEncoder().encode(`ftyp${brand}`)]);
      return head;
    };
    expect(isAnimated('image/gif', new Uint8Array())).toBe(true);
    expect(isAnimated('image/webp', webp(0x02))).toBe(true);
    expect(isAnimated('image/webp', webp(0x10))).toBe(false);
    expect(isAnimated('image/avif', avif('avis'))).toBe(true);
    expect(isAnimated('image/avif', avif('avif'))).toBe(false);
  });
});

describe('addImages', () => {
  const addImage = vi.fn<(img: core.NewImage) => Promise<void>>(async () => undefined);
  const file = (type: string, size = 3) => {
    const f = new File(['abc'], 'a.png', { type });
    Object.defineProperty(f, 'size', { value: size });
    f.arrayBuffer = async () => new ArrayBuffer(3);
    return f;
  };
  const parent = { kind: 'note' as const, id: 'n' };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(core.imagePipeline).mockReturnValue({ addImage } as never);
    vi.mocked(compress).mockResolvedValue({
      bytes: new Uint8Array(2),
      mime: 'image/webp',
      width: 4,
      height: 3,
    });
  });

  it('toasts what it refuses and adds the rest', async () => {
    const ids = await addImages(
      [file('text/plain'), file('image/png', core.MAX_INPUT_BYTES + 1), file('image/png')],
      parent,
    );
    expect(ids).toHaveLength(1);
    expect(vi.mocked(toast).mock.calls.map((c) => c[0])).toEqual([
      "Can't use this file — images only",
      'Too big — 25 MB at most',
    ]);
    expect(addImage).toHaveBeenCalledTimes(1);
    expect(addImage.mock.calls[0]![0]).toMatchObject({
      id: ids[0],
      parent,
      originalName: 'a.png',
      display: { mime: 'image/webp' },
      original: { mime: 'image/png' },
    });
  });

  it('refuses a file the browser cannot decode', async () => {
    vi.mocked(compress).mockResolvedValue(null);
    expect(await addImages([file('image/png')], parent)).toEqual([]);
    expect(toast).toHaveBeenCalledWith("Can't use this file — images only");
  });
});
