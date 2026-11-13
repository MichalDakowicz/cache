import { useEffect, useSyncExternalStore } from 'react';
import { readOwnOllama } from '@cache/core';
import { ownView, refreshOwn, subscribeOwnView, type OwnView } from './ownStatus';
import { requestVectorSync } from './ownVectors';

/**
 * The Ollama on this computer: whether it runs, its chat models, the search model and how many
 * notes are ready offline. It looks when the component mounts and when the window gets focus
 * (someone may have started Ollama meanwhile), never on a timer.
 */
export function useOwnOllama(): OwnView {
  const view = useSyncExternalStore(subscribeOwnView, ownView, ownView);
  useEffect(() => {
    const look = () => {
      if (readOwnOllama().on) void refreshOwn().then(() => requestVectorSync(0));
    };
    look();
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, []);
  return view;
}
