import { indexTotal } from './ask.ts';
import { MAX_RESUME, type ResearchRequest, type Resume } from './askRequest.ts';
import {
  MAX_SOURCES,
  WRAPPER_CHARS,
  cut,
  fitPieces,
  fitResume,
  fitWeb,
  groupItems,
  planWindow,
  sourceChars,
} from './askText.ts';
import { STREAM_CAP_MS } from './budget.ts';
import { thinkOption } from './chatLine.ts';
import { loadSettings, type Ctx } from './ctx.ts';
import { gather } from './gather.ts';
import { modelCaps } from './ollamaStream.ts';
import type { Page } from './pages.ts';
import {
  buildResearchMessages,
  escapeMarkup,
  itemText,
  researchSystemText,
  type PromptSource,
} from './prompt.ts';
import { describe, retrieve } from './retrieve.ts';
import { StreamError, type Send } from './sse.ts';
import { answerWithTools, continueRun, offerTools, type ToolKit } from './toolRun.ts';
import { streamAnswer } from './write.ts';

// A write-up that is still going when the request's time cap hits is handed on to the next request
// (`continue`).
export const RESEARCH_MS = STREAM_CAP_MS;
// What is gathered stops early enough that the writing keeps most of the request.
const GATHER_MS = 150_000;
// Sources and the history must fit the resume a follow-up request sends back, which is counted in
// UTF-8 bytes: the sources are budgeted in bytes too, so non-Latin text does not overflow it.
const MAX_SOURCE_BYTES = 90_000;
const encoder = new TextEncoder();
const MAX_PAGES = 8;
const PAGE_TEXT = 4000;
const WEB_ESTIMATE = MAX_PAGES * (PAGE_TEXT + WRAPPER_CHARS);

// A note's title is its first line and has no length limit; a resume carries at most this much.
const MAX_TITLE = 300;

const webItem = (p: Page, n: number) => ({
  n,
  kind: 'web' as const,
  url: p.url,
  host: p.host,
  title: p.title,
  snippet: p.snippet,
});

const capEventFor = (resume: Resume | null): Record<string, unknown> =>
  resume ? { t: 'continue', resume } : { t: 'error', code: 'timeout' };

/**
 * A research run that goes on after an approval: the tool loop again, whose resume (carried in the
 * saved run, tool results joining it) is what a time cap hands on.
 */
export function researchApproval(ctx: Ctx, req: ResearchRequest) {
  let resume: Resume | null = null;
  return {
    // the approval store only hands over a run saved in this request's workspace (or none)
    run: continueRun(ctx, req, (r) => {
      resume = r;
    }),
    capEvent: () => capEventFor(resume),
  };
}

/**
 * Research: notes like Ask, then (when asked and SearXNG is set up) a few searches and the best
 * pages, then a cited write-up. `capEvent` is what ends a request cut by its time cap: `continue`
 * with what the next request needs once writing has begun, else the timeout error.
 */
export function researchRun(ctx: Ctx, req: ResearchRequest) {
  const state: { resume: Resume | null } = { resume: null };
  const capEvent = () => capEventFor(state.resume);

  const goOn = async (r: Resume, send: Send, signal: AbortSignal) => {
    state.resume = r;
    const thinks = (await modelCaps(ctx.ollama, r.model)).thinks;
    await streamAnswer(
      ctx,
      {
        model: r.model,
        contextK: r.contextK,
        // The answer so far is already there: it is not thought through a second time.
        think: thinkOption(req.partial ? 'off' : r.think, r.model, thinks),
        messages: buildResearchMessages({
          q: req.q,
          history: r.history,
          sources: r.sources,
          aboutText: r.context,
          partial: req.partial,
        }),
      },
      send,
      signal,
    );
  };

  const run = async (send: Send, signal: AbortSignal) => {
    if (req.resume) return goOn(req.resume, send, signal);
    const held: { kit: ToolKit | null } = { kit: null };
    try {
      await fresh(send, signal, held);
    } finally {
      held.kit?.close();
    }
  };

  const fresh = async (send: Send, signal: AbortSignal, held: { kit: ToolKit | null }) => {
    const started = Date.now();
    send({ t: 'searched', total: await indexTotal(ctx, req) });
    const settings = await loadSettings(ctx);
    const model = req.model ?? settings.chatModel;
    const contextK = req.contextK ?? settings.contextK;
    const useWeb = req.web && ctx.searx !== '';
    const { kit, caps } = await offerTools(ctx, req, model, contextK, signal, (r) => {
      state.resume = r;
    });
    held.kit = kit;
    const found = await retrieve(ctx, settings, req, MAX_SOURCES);
    const size = (s: string) => escapeMarkup(s).length;
    const bytes = (s: string) => encoder.encode(escapeMarkup(s)).length;
    const win = planWindow(
      contextK,
      researchSystemText(2 * MAX_SOURCES, !!kit).length + req.q.length + (kit?.defsChars ?? 0),
      req.about && 'text' in req.about ? req.about.text : null,
      req.history,
      sourceChars(found.pieces, size) + (useWeb ? WEB_ESTIMATE : 0),
      size,
    );
    const budget = Math.min(win.sourceChars, MAX_SOURCE_BYTES);
    // With the web on, notes keep at most half of the sources so the pages have room too.
    const pieces = fitPieces(found.pieces, useWeb ? Math.floor(budget / 2) : budget, bytes);
    const announced = groupItems(pieces, MAX_SOURCES);
    send({ t: 'sources', items: await describe(ctx, announced), meaning: found.meaning });

    const thinks = (caps ?? (await modelCaps(ctx.ollama, model))).thinks;
    let pages: Page[] = [];
    if (!useWeb) {
      send({ t: 'weboff' });
    } else {
      const got = await gather(
        ctx,
        {
          q: req.q,
          earlier: req.history.map((t) => t.q),
          model,
          contextK,
          think: thinkOption('off', model, thinks),
          until: started + GATHER_MS,
        },
        send,
        signal,
      );
      if (signal.aborted) throw new StreamError('timeout');
      pages = fitWeb(got.pages, Math.max(0, budget - sourceChars(pieces, bytes)), bytes);
      if (!got.failed) {
        const shown = pages.map((p, i) => webItem(p, announced.length + 1 + i));
        send({ t: 'web', items: shown, tried: got.tried });
      }
    }

    // Without pages the web's half of the budget goes back to the notes already announced: the
    // same notes in the same order, with more of their text.
    let items = announced;
    if (useWeb && pages.length === 0) {
      const key = (x: { kind: string; id: string }) => `${x.kind}:${x.id}`;
      const keep = new Set(announced.map(key));
      const refit = groupItems(
        fitPieces(found.pieces.filter((p) => keep.has(key(p))), budget, bytes),
        MAX_SOURCES,
      );
      if (refit.length === announced.length && refit.every((x, i) => key(x) === key(announced[i]!))) {
        items = refit;
      }
    }
    const sources: PromptSource[] = [
      ...items.map((i) => ({
        kind: i.kind,
        title: cut(i.title, MAX_TITLE),
        host: '',
        text: itemText(i),
      })),
      ...pages.map((p) => ({ kind: 'web' as const, title: p.title, host: p.host, text: p.text })),
    ];
    // A resume the next request would refuse is not offered: the cap then ends the run instead.
    state.resume = fitResume(
      {
        model,
        contextK,
        think: req.think,
        sources: sources.map((s, i) => ({ n: i + 1, ...s })),
        history: win.history,
        context: win.aboutText,
        ...(req.workspace ? { workspace: req.workspace } : {}),
        ...(req.folder ? { folder: req.folder } : {}),
      },
      MAX_RESUME,
    );
    send({ t: 'writing', model });
    const think = thinkOption(req.think, model, thinks);
    const messages = buildResearchMessages({
      q: req.q,
      history: win.history,
      sources,
      aboutText: win.aboutText,
      tools: !!kit,
    });
    if (kit) {
      const w = {
        mode: 'research' as const,
        model,
        contextK,
        think,
        messages,
        nextN: sources.length + 1,
        resume: state.resume,
      };
      await answerWithTools(kit, w, send, signal);
      return;
    }
    await streamAnswer(ctx, { model, contextK, think, messages }, send, signal);
  };

  return { run, capEvent };
}
