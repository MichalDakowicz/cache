import {
  MAX_SOURCES,
  cut,
  fitPieces,
  groupItems,
  planWindow,
  sourceChars,
} from '../../../../supabase/functions/ai/askText';
import { thinkOption } from '../../../../supabase/functions/ai/chatLine';
import {
  buildMessages,
  buildResearchMessages,
  escapeMarkup,
  itemText,
  researchSystemText,
  systemText,
} from '../../../../supabase/functions/ai/prompt';
import { localPieces } from './own/pieces';
import { aboutKeptOut, asPieceRows, describeLocal, localTotal, tableOf } from './localSources';
import { streamLocal } from './localStream';
import type { AskAbout, AskHistoryTurn, AskMode, AskThink, AskEvent, ContextK } from './types';

/** Find asks for more pieces than it shows, so several pieces of one note do not crowd it out. */
const FIND_PIECES = 24;
const MAX_TITLE = 300;

export interface LocalRun {
  mode: AskMode;
  q: string;
  history: AskHistoryTurn[];
  contextK: ContextK;
  think: AskThink;
  about: AskAbout | undefined;
  /** Where this computer's Ollama listens, the model to ask and whether it can think. */
  url: string;
  model: string;
  thinks: boolean;
  /** Research only: the chat has web access on, which this computer cannot give. */
  web: boolean;
  /** Research only: a tool server is on in the chat, which this computer cannot reach. */
  tools: boolean;
  /** Only this workspace's notes and docs are searched; absent means all of them. */
  workspace?: string;
  /** Only this folder (subfolders included); absent means the whole workspace scope. */
  folder?: string;
}

const size = (s: string): number => escapeMarkup(s).length;

/**
 * Ask, Find or Research (notes only) on this computer, from the local copy and the Ollama here.
 * It sends the same events the server's stream does, so the thread draws it unchanged, and ends
 * with `done` or `error`. A stop (the signal) throws. Nothing here logs a question, text or answer.
 */
export async function runLocal(
  run: LocalRun,
  send: (e: AskEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const { about } = run;
  if (about && 'id' in about && (await aboutKeptOut(about.kind, about.id))) {
    return send({ t: 'error', code: 'server_error' });
  }
  const scope = run.workspace ?? null;
  const folder = run.folder ?? null;
  send({ t: 'searched', total: await localTotal(scope, folder) });
  const research = run.mode === 'research';
  const found = await localPieces(run.q, {
    limit: run.mode === 'find' ? FIND_PIECES : MAX_SOURCES,
    ...(about && 'id' in about && { aboutId: { table: tableOf(about.kind), id: about.id } }),
    scope,
    folder,
    signal,
  });
  const rows = asPieceRows(found);
  const fixed =
    (research
      ? researchSystemText(2 * MAX_SOURCES).length
      : Math.max(systemText(MAX_SOURCES).length, systemText(0).length)) + run.q.length;
  const win = planWindow(
    run.contextK,
    fixed,
    about && 'text' in about ? about.text : null,
    run.history,
    sourceChars(rows, size),
    size,
  );
  const pieces = run.mode === 'find' ? rows : fitPieces(rows, win.sourceChars, size);
  const items = groupItems(pieces, MAX_SOURCES);
  send({
    t: 'sources',
    items: await describeLocal(items),
    meaning: found.some((p) => p.distance !== null),
  });
  if (run.mode === 'find') return send({ t: 'done' });

  if (research && run.web) send({ t: 'awayweb' });
  if (research && run.tools) send({ t: 'awaytools' });
  send({ t: 'writing', model: run.model });
  const input = { q: run.q, history: win.history, aboutText: win.aboutText };
  const messages = research
    ? buildResearchMessages({
        ...input,
        sources: items.map((i) => ({
          kind: i.kind,
          title: cut(i.title, MAX_TITLE),
          host: '',
          text: itemText(i),
        })),
      })
    : buildMessages({ ...input, sources: items });
  await streamLocal(
    {
      url: run.url,
      model: run.model,
      contextK: run.contextK,
      think: thinkOption(run.think, run.model, run.thinks),
    },
    messages,
    send,
    signal,
  );
}
