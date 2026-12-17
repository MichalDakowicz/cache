import { createContext } from 'react';

/** The scroll step of the notes list; null where nothing scrolls, so every card shows its images. */
export const ScrollStep = createContext<number | null>(null);

/** Whether a card mounts its pictures yet (cards far below the screen wait). */
export const CardImages = createContext(true);
