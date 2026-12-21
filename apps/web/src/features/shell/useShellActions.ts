import { useMemo } from 'react';
import type { RowRef } from '@cache/core';
import { emitAppEvent, type AppEvent, type AskContext } from '../../lib/appEvents';
import type { Section } from '../../lib/route';
import { openAskAbout } from '../ask/openAsk';
import { currentSection } from '../../lib/useRoute';

export interface ShellActions {
  go: (section: Section) => void;
  /** Opens a note or doc in the notes section, wherever the person is. */
  openItem: (item: RowRef) => void;
  newNote: () => void;
  newDoc: () => void;
  newFolder: () => void;
  lock: () => void;
  focus: () => void;
  ask: (query: string) => void;
  askAbout: (about: AskContext) => void;
  pasteNote: () => void;
  checklist: () => void;
  linkNote: () => void;
}

/**
 * What the user can ask the shell for. Where a screen has to be showing first, the shell
 * navigates, waits for it to mount, then announces on the bus for that screen to pick up.
 */
export function useShellActions(go: (section: Section) => void): ShellActions {
  return useMemo(() => {
    const onSection = (section: Section, event: AppEvent) => {
      if (currentSection() === section) return emitAppEvent(event);
      go(section);
      requestAnimationFrame(() => requestAnimationFrame(() => emitAppEvent(event)));
    };
    return {
      go,
      openItem: ({ table, id }) =>
        onSection(
          'notes',
          table === 'notes' ? { type: 'open-note', id } : { type: 'open-doc', id },
        ),
      newNote: () => onSection('notes', { type: 'new-note' }),
      newDoc: () => onSection('notes', { type: 'new-doc' }),
      newFolder: () => onSection('notes', { type: 'new-folder' }),
      lock: () => emitAppEvent({ type: 'lock' }),
      focus: () => emitAppEvent({ type: 'focus' }),
      ask: (query) => onSection('ask', { type: 'ask', query }),
      askAbout: openAskAbout,
      pasteNote: () => onSection('notes', { type: 'paste-note' }),
      checklist: () => emitAppEvent({ type: 'checklist' }),
      linkNote: () => emitAppEvent({ type: 'link-note' }),
    };
  }, [go]);
}
