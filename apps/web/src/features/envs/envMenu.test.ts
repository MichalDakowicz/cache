import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../../ui/menuStore';
import { closeOwnedMenu, ENV_MENU, menuSnapshot, openContextMenu } from '../../ui/menuStore';
import { lineMenu, moreMenu, type MoreHandlers } from './envMenu';
import type { EnvActions } from './useEnvActions';

const labels = (items: MenuItem[]) =>
  items.map((i) => (i.kind === 'item' ? i.label : i.kind === 'head' ? `# ${i.text}` : '-'));

const actions = {
  copyValue: vi.fn(),
  copyLine: vi.fn(),
  remove: vi.fn(),
} as unknown as EnvActions;
const ui = { toggleShow: vi.fn(), renameKey: vi.fn() };

describe('line menu', () => {
  it('lists the drawn items for a hidden value', () => {
    const items = lineMenu('x', { key: 'API_KEY', value: 'fake-value-1' }, false, actions, ui);
    expect(labels(items)).toEqual([
      '# API_KEY',
      'Copy value',
      'Copy as KEY=value',
      'Show value',
      'Rename key',
      '-',
      'Delete',
    ]);
  });

  it('has no Show for a plain value, and Hide once shown', () => {
    const plain = lineMenu('x', { key: 'PORT', value: '8080' }, false, actions, ui);
    expect(labels(plain)).not.toContain('Show value');
    const shown = lineMenu('x', { key: 'API_KEY', value: 'fake-value-1' }, true, actions, ui);
    expect(labels(shown)).toContain('Hide value');
  });

  it('has no Copy value for an empty one', () => {
    const items = lineMenu('x', { key: 'PORT', value: '' }, false, actions, ui);
    expect(labels(items)).not.toContain('Copy value');
  });

  it('acts by id when an item is chosen', () => {
    const items = lineMenu('x', { key: 'PORT', value: '8080' }, false, actions, ui);
    for (const i of items) if (i.kind === 'item') i.onSelect();
    expect(actions.copyValue).toHaveBeenCalledWith('x', 'menu');
    expect(actions.copyLine).toHaveBeenCalledWith('x');
    expect(actions.remove).toHaveBeenCalledWith('x');
    expect(ui.renameKey).toHaveBeenCalledWith('x');
  });
});

describe('more menu', () => {
  const names = [
    'newFile',
    'renameFile',
    'renameProject',
    'deleteFile',
    'deleteProject',
    'toggleExample',
  ];
  const on = Object.fromEntries(names.map((k) => [k, vi.fn()])) as unknown as MoreHandlers;

  it('offers the example check only when the project has an example', () => {
    expect(labels(moreMenu(true, on))).toContain('Check against .env.example');
    expect(labels(moreMenu(false, on))).not.toContain('Check against .env.example');
  });

  it('lists the chosen items, deletes as danger', () => {
    const items = moreMenu(true, on);
    expect(labels(items).filter((l) => l !== '-')).toEqual([
      'New file',
      'Rename file',
      'Rename project',
      'Check against .env.example',
      'Delete file',
      'Delete project',
    ]);
    expect(items.filter((i) => i.kind === 'item' && i.danger).length).toBe(2);
  });
});

describe('env menu owner', () => {
  it('is closed by its own owner and by no other', () => {
    openContextMenu([], 0, 0, ENV_MENU);
    closeOwnedMenu('login');
    expect(menuSnapshot()?.open).toBe(true);
    closeOwnedMenu(ENV_MENU);
    expect(menuSnapshot()?.open).toBe(false);
  });
});
