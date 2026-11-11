import { describe, expect, it, vi } from 'vitest';
import { fetchLatestBuild, OFFER_EVERY_MS, shouldOffer, type OfferFacts } from './versionOffer';

const facts = (over: Partial<OfferFacts> = {}): OfferFacts => ({
  mine: 'a',
  latest: 'b',
  itemOpen: false,
  toastShowing: false,
  unsynced: 0,
  now: 10 * OFFER_EVERY_MS,
  offeredAt: null,
  ...over,
});

describe('shouldOffer', () => {
  it('offers a different build when nothing is open or waiting', () => {
    expect(shouldOffer(facts())).toBe(true);
  });
  it('stays quiet for the same build, or when either build is unknown', () => {
    expect(shouldOffer(facts({ latest: 'a' }))).toBe(false);
    expect(shouldOffer(facts({ latest: null }))).toBe(false);
    expect(shouldOffer(facts({ mine: undefined }))).toBe(false);
  });
  it('waits while a note, doc or login form is open, another toast is up, or edits are unsynced', () => {
    expect(shouldOffer(facts({ itemOpen: true }))).toBe(false);
    expect(shouldOffer(facts({ toastShowing: true }))).toBe(false);
    expect(shouldOffer(facts({ unsynced: 1 }))).toBe(false);
  });
  it('offers again at most once an hour', () => {
    const now = 10 * OFFER_EVERY_MS;
    expect(shouldOffer(facts({ now, offeredAt: now - OFFER_EVERY_MS + 1 }))).toBe(false);
    expect(shouldOffer(facts({ now, offeredAt: now - OFFER_EVERY_MS }))).toBe(true);
  });
});

describe('fetchLatestBuild', () => {
  const reply = (body: unknown, ok = true) =>
    vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) }) as unknown as typeof fetch;

  it('reads the version from this origin without a cache', async () => {
    const impl = reply({ version: '2026' });
    expect(await fetchLatestBuild(impl)).toBe('2026');
    expect(impl).toHaveBeenCalledWith('/version.json', { cache: 'no-store' });
  });
  it('gives null for a missing file, a bad body or a failed request', async () => {
    expect(await fetchLatestBuild(reply({}, false))).toBeNull();
    expect(await fetchLatestBuild(reply({ version: 3 }))).toBeNull();
    expect(await fetchLatestBuild(vi.fn().mockRejectedValue(new Error('x')) as never)).toBeNull();
  });
});
