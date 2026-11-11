import { useEffect, useRef } from 'react';
import { isContextMenuOpen } from '../../ui/menuStore';
import { lockState } from '../lock/lockStore';
import { secretsSession } from '../lock/secretsSession';
import { envKeyAction, type EnvKeyScene } from './envKeyRules';
import { findEntry, type EnvTree } from './envTree';
import type { EnvActions } from './useEnvActions';
import type { EnvUi } from './useEnvUi';
import { isMasked } from '@cache/core';

/** Layers that sit over the page: the palette and its scrim, an open menu, any modal. */
const OVERLAYS = '.palette.show, .scrim.show, .ctx.show, .pop.show, [aria-modal="true"]';

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

const lineOf = (el: Element | null): HTMLElement | null =>
  el?.closest<HTMLElement>('.env-line[data-id]') ?? null;

/** On the focused key line: Ctrl C copies its value, Space shows it, F2 renames, Del removes. */
export function useEnvKeys(tree: EnvTree, actions: EnvActions, ui: EnvUi) {
  const latest = useRef({ tree, actions, ui });
  useEffect(() => {
    latest.current = { tree, actions, ui };
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const line = lineOf(document.activeElement);
      const scene: EnvKeyScene = {
        onLine: line !== null,
        onLineItself: line !== null && document.activeElement === line,
        live: lockState().phase === 'open' && secretsSession() !== null,
        overlayOpen: isContextMenuOpen() || !!document.querySelector(OVERLAYS),
        typing: typing(e.target),
        textSelected: String(getSelection() ?? '') !== '',
      };
      const action = envKeyAction(e, scene);
      const id = line?.dataset.id;
      if (!action || !id) return;
      const { tree: t, actions: a, ui: u } = latest.current;
      const found = findEntry(t, id);
      if (!found || found.entry.type !== 'entry') return;
      if (action === 'copy') a.copyValue(id, 'menu');
      else if (action === 'delete') a.remove(id);
      else if (action === 'rename') u.edit(id, 'key');
      else if (isMasked(found.entry) && found.entry.value) u.toggleShow(id);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
