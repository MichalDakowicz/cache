import { shortcutLabel } from '../../lib/shortcutLabel';
import { toast } from '../../lib/toast';
import { askAboutText } from '../ask/selection';
import { item, type MenuItem } from '../../ui/menuStore';
import type { ShellActions } from './useShellActions';

const SEPARATOR: MenuItem = { kind: 'separator' };

export function pageMenu(actions: ShellActions, openPalette: () => void): MenuItem[] {
  return [
    item('plus', 'New note', 'N', actions.newNote),
    item('doc', 'New doc', 'D', actions.newDoc),
    item('folder', 'New folder…', undefined, actions.newFolder),
    item('paste', 'Paste as new note', 'Ctrl Shift V', actions.pasteNote),
    SEPARATOR,
    item('search', 'Search or ask', shortcutLabel('K'), openPalette),
    item('lock', 'Lock now', 'L', actions.lock),
    item('settings', 'Settings', 'Ctrl ,', () => actions.go('settings')),
  ];
}

type Editable = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

function paste(field: Editable): void {
  field.focus();
  void navigator.clipboard
    .readText()
    .then((text) => document.execCommand('insertText', false, text))
    .catch(() => toast('Allow clipboard access to paste'));
}

export function textMenu(actions: ShellActions, target: Element): MenuItem[] {
  const field = target.closest<Editable>('input, textarea, [contenteditable]');
  const asked = askAboutText(target);
  const run = (command: 'cut' | 'copy') => () => {
    field?.focus();
    document.execCommand(command);
    if (command === 'copy') toast('Copied');
  };
  return [
    item('cut', 'Cut', 'Ctrl X', run('cut')),
    item('copy', 'Copy', 'Ctrl C', run('copy')),
    item('paste', 'Paste', 'Ctrl V', () => field && paste(field)),
    item('paste', 'Paste as plain text', 'Ctrl Shift V', () => field && paste(field)),
    SEPARATOR,
    ...(asked
      ? [item('ask', 'Ask about this', undefined, () => actions.askAbout({ text: asked }))]
      : []),
    item('list', 'Turn into checklist', undefined, actions.checklist),
    item('link', 'Link to a note…', '[[', actions.linkNote),
  ];
}
