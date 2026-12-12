import { useSyncExternalStore } from 'react';
import type { ContentTable } from '@cache/core';

export type WorkspaceSheetRequest =
  /** `move`: the note or doc whose Move menu asked for it; it goes in and the view stays. */
  | { kind: 'new'; move?: { table: ContentTable; id: string } }
  | { kind: 'rename'; id: string }
  | { kind: 'delete'; id: string; count: number };

let current: WorkspaceSheetRequest | null = null;
const listeners = new Set<() => void>();

function set(next: WorkspaceSheetRequest | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

export const openWorkspaceSheet = (request: WorkspaceSheetRequest): void => set(request);
export const closeWorkspaceSheet = (): void => set(null);

export const useWorkspaceSheet = (): WorkspaceSheetRequest | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => current,
  );
