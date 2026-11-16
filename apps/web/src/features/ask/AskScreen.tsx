import { useEffect, useRef, useState } from 'react';
import '../../styles.ask.css';
import '../../styles.ask.thread.css';
import '../../styles.ask.tools.css';
import { useAppEvent, type AskContext } from '../../lib/appEvents';
import { navigate } from '../../lib/nav';
import { overlayOpen } from '../../lib/overlays';
import { useRoute } from '../../lib/useRoute';
import { isVaultPopOpen } from '../vault/vaultPopStore';
import { useSyncStatus } from '../sync/useSyncStatus';
import { sendQuestion } from './askActions';
import { askHash, askPage } from './askRoute';
import { useDefaultChatSettings } from './chatSettings';
import { EmptyAsk } from './EmptyAsk';
import { useOfflinePush } from './useOfflinePush';
import { FindPage } from './FindPage';
import { KeptPage } from './KeptPage';
import { ThreadPage } from './ThreadPage';
// last: its narrow rules override the popover and box styles the screens above pull in
import '../../styles.narrow.ask.css';

export function AskScreen() {
  const { rest } = useRoute();
  const page = askPage(rest);
  const [about, setAbout] = useState<AskContext | null>(null);
  const defaults = useDefaultChatSettings();
  const offline = useSyncStatus().status.offline;
  useOfflinePush(offline);

  useAppEvent('ask', (e) => {
    if (e.about) {
      setAbout(e.about);
      if (page.page !== 'empty') navigate(askHash.empty());
    } else if (e.query) {
      void sendQuestion({
        q: e.query,
        mode: 'ask',
        settings: defaults,
        chatId: null,
        turns: [],
        offline,
      });
    }
  });
  // a popover closes itself on Escape; looked at before it does, so that same key does not also go back
  const layered = useRef(false);
  useEffect(() => {
    const look = (e: KeyboardEvent) => {
      if (e.key === 'Escape') layered.current = overlayOpen() || isVaultPopOpen();
    };
    document.addEventListener('keydown', look, true);
    return () => document.removeEventListener('keydown', look, true);
  }, []);
  useAppEvent('escape', () => {
    if (page.page !== 'empty' && !layered.current) navigate(askHash.empty());
  });

  if (page.page === 'chat') return <ThreadPage key={page.id} chatId={page.id} />;
  if (page.page === 'find') return <FindPage />;
  if (page.page === 'kept') return <KeptPage key={page.id} id={page.id} />;
  return <EmptyAsk about={about} onAbout={setAbout} />;
}
