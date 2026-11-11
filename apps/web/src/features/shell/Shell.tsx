import { useCallback, useEffect, useState } from 'react';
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

export function Shell() {
  const { section, go } = useRoute();
  useEffect(() => startSync(), []);
  useVersionPrompt(useOpenTarget() !== null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const actions = useShellActions(go);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const togglePalette = useCallback(() => setPaletteOpen((open) => !open), []);
  useShortcuts({ actions, paletteOpen, togglePalette });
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
      <Scroller hostClassName="shell-scroll" fade inset={SCROLL_INSET} resetKey={section}>
        <main className="view" key={section} data-section={section}>
          {Screen && <Screen />}
        </main>
      </Scroller>
      <Palette open={paletteOpen} onClose={closePalette} actions={actions} />
      <ContextMenu />
    </div>
  );
}
