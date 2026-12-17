import { expect, it, vi } from 'vitest';
import type { Note } from '@cache/core';

const copied = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));
vi.mock('../../native/clipboard', () => ({ copyToClipboard: copied }));
vi.mock('../../native/appState', () => ({ onAppState: vi.fn() }));
vi.mock('../../ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../lib/noteRows', () => ({ baseOf: vi.fn() }));
vi.mock('../sync/hiddenRows', () => ({ hideRow: vi.fn(), showRow: vi.fn() }));
vi.mock('../sync/writes', () => ({ removeRow: vi.fn(), updateRow: vi.fn() }));
vi.mock('../workspaces/workspaceSnapshot', () => ({ workspaceSnapshot: vi.fn() }));
vi.mock('./makeDoc', () => ({ makeDoc: vi.fn() }));
vi.mock('./saveToast', () => ({ run: vi.fn() }));
vi.mock('./saveNoteBody', () => ({ saveNoteBody: vi.fn() }));

const { copy } = await import('./noteActions');

it('Copy text leaves the image lines out and keeps their captions', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const body = [
    `![](cache-image:${id} "header")`,
    'Title',
    'text',
    `![The road in](cache-image:${id})`,
    'end',
    `![](cache-image:${id} "attachment")`,
  ].join('\n');
  copy({ body } as Note);
  expect(copied).toHaveBeenCalledWith('Title\ntext\nThe road in\nend');
});
