import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./chatSettings', async (orig) => ({ ...(await orig<object>()), useWebReady: () => true }));

import { findHeader, stepsOf } from './askSteps';
import { localInfos, localModelOf } from './localAi';
import { contextOptions } from './modelLimits';
import { EMPTY_RESEARCH, researchFacts, researchSteps, viewFromFacts } from './researchSteps';
import { SourceRows } from './SourceRows';
import { WebRow } from './WebRow';

const note = {
  n: 1,
  kind: 'note' as const,
  id: 'a',
  title: 'NAS',
  heading: '',
  snippet: 's',
  line: null,
};
const settings = { model: 'm', contextK: 8 as const, think: 'off' as const, web: true, tools: [] };

describe('answered on this computer', () => {
  it('names this computer in the writing step and in the Find header', () => {
    const live = { searched: 3, sources: [note], writing: 'llama3.2:3b', running: true };
    expect(stepsOf({ ...live, local: true }).at(-1)?.text).toBe(
      'Writing · llama3.2:3b · this computer',
    );
    expect(stepsOf(live).at(-1)?.text).toBe('Writing · llama3.2:3b');
    expect(findHeader(2, true, true)).toBe('2 likely matches · by meaning, on this computer');
    expect(findHeader(1, true, true)).toBe('1 likely match · by meaning, on this computer');
    expect(findHeader(2, false, true)).toBe('2 likely matches');
  });

  it('draws the grey web and tools steps after the notes, and keeps them in the saved facts', () => {
    const view = { ...EMPTY_RESEARCH, webAway: true, toolsAway: true };
    const steps = researchSteps({
      searched: 3,
      sources: [note],
      writing: null,
      running: false,
      research: view,
    });
    expect(steps.map((s) => `${s.kind}:${s.text}`)).toEqual([
      'done:Read your notes: NAS',
      'miss:Web needs your server',
      'miss:Tools need your server',
    ]);
    expect(viewFromFacts(researchFacts(view), true)).toMatchObject({
      webAway: true,
      toolsAway: true,
    });
    const plain = researchSteps({
      searched: 3,
      sources: [note],
      writing: null,
      running: false,
      research: EMPTY_RESEARCH,
    });
    expect(plain.map((s) => s.text)).toEqual(['Read your notes: NAS']);
  });

  it('on this computer counts the notes then reads them, as Ask does, even for Research', () => {
    const steps = (sources: (typeof note)[] | null, over = {}) =>
      researchSteps({
        searched: 412,
        sources,
        writing: null,
        running: false,
        research: { ...EMPTY_RESEARCH, webAway: true, toolsAway: true },
        local: true,
        ...over,
      }).map((s) => `${s.kind}:${s.text}`);
    expect(steps([note])).toEqual([
      'done:Searched 412 notes and docs',
      'done:Read 1 that matched',
      'miss:Web needs your server',
      'miss:Tools need your server',
    ]);
    expect(steps([])[1]).toBe('miss:Nothing in your notes matched');
    expect(steps(null)).toHaveLength(3);
  });

  it('picks the model for a chat from what this computer has', () => {
    const own = { chatModel: 'a', chatModels: [{ name: 'a' }, { name: 'b' }] } as never;
    expect(localModelOf('b', own)).toBe('b');
    expect(localModelOf('zzz', own)).toBe('a');
    expect(localModelOf(undefined, own)).toBe('a');
  });

  it('labels the notes as a group for research answered here', () => {
    const html = renderToStaticMarkup(
      <SourceRows sources={[note]} onOpen={() => undefined} groups />,
    );
    expect(html).toContain('>Notes<');
    expect(
      renderToStaticMarkup(<SourceRows sources={[note]} onOpen={() => undefined} />),
    ).toContain('>Sources<');
  });
});

describe('the model popover answering here', () => {
  it('dims Web access with "Needs your server" and keeps its on look', () => {
    const html = renderToStaticMarkup(
      <WebRow value={settings} onChange={() => undefined} needsServer />,
    );
    expect(html).toContain('Needs your server');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('aria-checked="true"');
    expect(renderToStaticMarkup(<WebRow value={settings} onChange={() => undefined} />)).toContain(
      'via SearXNG',
    );
  });

  it('lists this computer’s models with their limits, so Context is capped and Reasoning follows', () => {
    const infos = localInfos([
      { name: 'llama3.2:3b', size: 2e9, contextMax: 8192, thinks: false, tools: false },
      { name: 'qwen3:8b', size: 5e9, contextMax: undefined, thinks: true, tools: true },
    ]);
    expect(infos[0]).toMatchObject({ thinking: false, contextLength: 8192, sizeBytes: 2e9 });
    expect(contextOptions(infos[0])).toEqual([4, 8]);
    expect(infos[1]).toMatchObject({ thinking: true, contextLength: null });
  });
});
