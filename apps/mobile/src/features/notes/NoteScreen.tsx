import { useCallback, useEffect } from 'react';
import { editedLabel, type Note } from '@cache/core';
import { footLabel } from '../../lib/syncText';
import { useStore } from '../../lib/store';
import { useSplit } from '../conflict/useSplit';
import { closeNote, nav } from './noteNav';
import { NoteBar } from './NoteBar';
import { NoteBody } from './NoteBody';
import { NoteFoot } from './NoteFoot';
import { OpenShell } from './OpenShell';
import { useNoteEditor } from './useNoteEditor';
import { useNotes } from './useNotes';
import { useOpenGrow } from './useOpenGrow';

/** Board 11: the note full screen. Back saves and shrinks it into its card. */
export function NoteScreen() {
  const { openId, from } = useStore(nav);
  const { all, loaded } = useNotes();
  const note = all.find((n) => n.id === openId) ?? null;
  const { shown, style } = useOpenGrow(note, openId !== null, from);

  useEffect(() => {
    if (openId && loaded && !note) closeNote();
  }, [openId, loaded, note]);

  if (!shown) return null;
  return <Opened key={shown.id} note={note ?? shown} animated={style} />;
}

function Opened({ note, animated }: { note: Note; animated: object }) {
  const editor = useNoteEditor(note);
  const { refused } = useNotes();
  const split = useSplit(note);
  const { flush } = editor;

  const back = useCallback(() => {
    void flush();
    closeNote();
  }, [flush]);

  return (
    <OpenShell animated={animated} tint={note.tint} split={split} onBack={back}>
      <NoteBar note={note} onBack={back} />
      <NoteBody note={note} editor={editor} />
      <NoteFoot
        label={footLabel({
          refused: refused.has(note.id),
          elsewhere: editor.elsewhere,
          edited: editedLabel(note.updatedAt),
        })}
      />
    </OpenShell>
  );
}
