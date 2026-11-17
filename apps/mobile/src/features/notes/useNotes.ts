import { useContext } from 'react';
import { NotesContext, type NotesData } from './notesContext';

/** The notes of this phone's copy, from the one read the provider makes. */
export const useNotes = (): NotesData => useContext(NotesContext);
