import { useState } from 'react';
import '../../styles.ask.css';
import '../../styles.ask.thread.css';
import { useAppEvent, type AskContext } from '../../lib/appEvents';
import { navigate } from '../../lib/nav';
import { overlayOpen } from '../../lib/overlays';
import { useRoute } from '../../lib/useRoute';
import { useSyncStatus } from '../sync/useSyncStatus';
import { sendQuestion } from './askActions';
import { askHash, askPage } from './askRoute';
import { useDefaultChatSettings } from './chatSettings';
import { EmptyAsk } from './EmptyAsk';
import { FindPage } from './FindPage';
import { KeptPage } from './KeptPage';
import { ThreadPage } from './ThreadPage';

export function AskScreen() {
  const { rest } = useRoute();
  const page = askPage(rest);
  const [about, setAbout] = useState<AskContext | null>(null);
  const defaults = useDefaultChatSettings();
  const offline = useSyncStatus().status.offline;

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
  useAppEvent('escape', () => {
    if (page.page !== 'empty' && !overlayOpen()) navigate(askHash.empty());
  });

  if (page.page === 'chat') return <ThreadPage key={page.id} chatId={page.id} />;
  if (page.page === 'find') return <FindPage />;
  if (page.page === 'kept') return <KeptPage key={page.id} id={page.id} />;
  return <EmptyAsk about={about} onAbout={setAbout} />;
}
