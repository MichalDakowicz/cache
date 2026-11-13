import { describe, expect, it } from 'vitest';
import type { Resume } from '../../../supabase/functions/ai/askRequest';
import { addToolSource, resumeBytes } from '../../../supabase/functions/ai/askText';
import { resumeLoop, runLoop } from '../../../supabase/functions/ai/toolLoop';
import { harness, tools } from './aiToolsFakes';

const resume = (): Resume => ({
  model: 'm',
  contextK: 8,
  think: 'off',
  sources: [{ n: 1, kind: 'note', title: 'N', host: '', text: 'note text' }],
  history: [],
  context: null,
});

describe('a tool result joining the research resume', () => {
  it('is numbered after the sources', () => {
    const r = addToolSource(resume(), { server: 'home', tool: 'read', text: 'hello' }, 100_000);
    expect(r.sources[1]).toEqual({
      n: 2,
      kind: 'tool',
      title: 'home.read',
      host: '',
      text: 'hello',
    });
  });

  it('is clipped to the bytes left instead of dropping the resume', () => {
    const limit = resumeBytes(resume()) + 600;
    const r = addToolSource(
      resume(),
      { server: 'home', tool: 'read', text: 'é'.repeat(2000) },
      limit,
    );
    expect(r.sources).toHaveLength(2);
    expect(r.sources[1]!.text.length).toBeGreaterThan(50);
    expect(r.sources[1]!.text.length).toBeLessThan(2000);
    expect(resumeBytes(r)).toBeLessThanOrEqual(limit);
  });

  it('keeps the resume as it was when not even an empty source fits', () => {
    const r = resume();
    expect(addToolSource(r, { server: 'home', tool: 'read', text: 'x' }, resumeBytes(r))).toBe(r);
  });
});

describe('research across an approval', () => {
  const asking = () => [{ calls: [{ name: 'home__write', args: { t: 1 } }] }, { tokens: ['done'] }];

  it('saves the resume with the paused run and passes it on after the decision', async () => {
    const h = harness(asking());
    const s = h.state({ mode: 'research', resume: resume() });
    expect(await runLoop(h.io, s, tools, h.send, h.signal)).toBe('paused');
    const saved = JSON.parse(JSON.stringify(h.rows.get('p1')!.state)) as { resume: Resume };
    expect(saved.resume.sources).toHaveLength(1);

    expect(await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal)).toBe('done');
    expect(h.resumes[0]).toEqual(saved.resume);
    const last = h.resumes.at(-1) as Resume;
    expect(last.sources.map((x) => x.kind)).toEqual(['note', 'tool']);
  });

  it('has no resume for Ask', async () => {
    const h = harness(asking());
    await runLoop(h.io, h.state(), tools, h.send, h.signal);
    await resumeLoop(h.io, 'p1', true, tools, h.send, h.signal);
    expect(h.resumes).toEqual([null]);
  });
});
