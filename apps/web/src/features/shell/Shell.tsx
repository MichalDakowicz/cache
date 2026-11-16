import { useCallback, useEffect, useRef, useState } from 'react';
import { findScopeNow, type FindScope } from '../find/findScope';
import { rememberFocus } from '../../lib/focusMemory';
import { usePhone } from '../../lib/useMedia';
import { useOpenTarget, useRoute } from '../../lib/useRoute';
import { startSync } from '../sync/syncInstance';
import { ContextMenu } from '../../ui/ContextMenu';
import { Scroller } from '../../ui/Scroller';
import { Corner } from './Corner';
import { Dock } from './Dock';
import { Palette } from './Palette';
import { screens } from './screens';
import { useContextMenuHost } from './useContextMenuHost';
import { useShellActions } from './useShellActions';
import { useShortcuts } from './useShortcuts';
import { useVersionPrompt } from './useVersionPrompt';

// the rail starts below the corner so it never sits under the dock
const SCROLL_INSET = { top: 88, bottom: 8 };
// the phone's top bar is 28 px shorter
const PHONE_SCROLL_INSET = { top: 64, bottom: 8 };

export function Shell() {
  const { section, go } = useRoute();
  const phone = usePhone();
  useEffect(() => startSync(), []);
  useVersionPrompt(useOpenTarget() !== null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const actions = useShellActions(go);
  const [scope, setScope] = useState<FindScope | null>(null);
  const giveBack = useRef<(() => void) | null>(null);
  /** Opens the palette; the page's focus and selection are remembered for Escape. */
  const show = useCallback(
    (next: FindScope | null) => {
      if (!paletteOpen) giveBack.current = rememberFocus();
      setScope(next);
      setPaletteOpen(true);
    },
    [paletteOpen],
  );
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const dismissPalette = useCallback(() => {
    setPaletteOpen(false);
    giveBack.current?.();
  }, []);
  const openPalette = useCallback(() => show(null), [show]);
  const togglePalette = useCallback(
    () => (paletteOpen ? dismissPalette() : show(null)),
    [paletteOpen, dismissPalette, show],
  );
  // already open: the typed words stay as they are
  const findInPalette = useCallback(() => {
    if (!paletteOpen) show(findScopeNow());
  }, [paletteOpen, show]);
  useShortcuts({ actions, paletteOpen, togglePalette, findInPalette });
  useContextMenuHost(actions, openPalette);
  const Screen = screens[section];

  return (
    <div className="shell">
      <Dock section={section} go={go} openItem={actions.openItem} />
      <Corner
        onSearch={openPalette}
        onLock={actions.lock}
        onSettings={() => actions.go('settings')}
      />
      <Scroller
        hostClassName="shell-scroll"
        fade
        inset={phone ? PHONE_SCROLL_INSET : SCROLL_INSET}
        resetKey={section}
      >
        <main className="view" key={section} data-section={section}>
          {Screen && <Screen />}
        </main>
      </Scroller>
      <Palette
        open={paletteOpen}
        onClose={closePalette}
        onDismiss={dismissPalette}
        scope={scope}
        actions={actions}
      />
      <ContextMenu />
    </div>
  );
}
