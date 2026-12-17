import { useState } from 'react';
import type { AskAbout, AskMode } from '@cache/core';
import type { AskContext } from '../../lib/appEvents';
import { useSyncStatus } from '../sync/useSyncStatus';
import { useSearchScope } from '../workspaces/searchScope';
import { askScopeText } from '../../lib/searchScope';
import { sendQuestion } from './askActions';
import { AskBox } from './AskBox';
import { useChatSettings } from './chatSettings';
import { RecentList } from './RecentList';

const HINTS: Record<AskMode, string> = {
  ask: 'Ask answers from your notes and docs, with sources.',
  research:
    'Research works in steps — your notes, the web, your tools — and ends in a write-up you can keep.',
  find: 'Find only points you to notes and docs. Nothing gets written.',
};

const label = (about: AskContext): string =>
  'text' in about ? 'About the selected text' : `About ${about.title}`;

const forServer = (about: AskContext): AskAbout =>
  'text' in about ? { text: about.text } : { kind: about.kind, id: about.id };

interface Props {
  about: AskContext | null;
  onAbout: (about: AskContext | null) => void;
}

export function EmptyAsk({ about, onAbout }: Props) {
  const [mode, setMode] = useState<AskMode>('ask');
  const [settings, setSettings] = useChatSettings();
  const offline = useSyncStatus().status.offline;
  const scope = useSearchScope();

  return (
    <div className="ask">
      <div className="ask-empty">
        <h1 className="page-title">What are you looking for?</h1>
        <p className="page-meta">{askScopeText(scope.choice, scope.name, scope.folderName)}</p>
        <AskBox
          autoFocus
          placeholder="Ask, or describe the note you half remember…"
          mode={mode}
          onMode={setMode}
          settings={settings}
          onSettings={setSettings}
          offline={offline}
          context={about ? { label: label(about), onRemove: () => onAbout(null) } : undefined}
          onSend={(q) => {
            void sendQuestion({
              q,
              mode,
              settings,
              about: about ? forServer(about) : undefined,
              chatId: null,
              turns: [],
              offline,
            });
            onAbout(null);
          }}
        />
        <p className="mode-hint">{HINTS[mode]}</p>
        {!about && <RecentList />}
        <p className="privacy">
          Runs on your Ollama. Passwords and env values are never sent to the model.
        </p>
      </div>
    </div>
  );
}
