import { describe, expect, it } from 'vitest';
import { parseShareDraft } from './shareDraft';

describe('parseShareDraft', () => {
  it('reads a kept card and refuses anything else', () => {
    const card = { id: 'n', text: 't', typed: true, pictures: [] };
    expect(parseShareDraft(JSON.stringify({ window: 'w', card }))?.card).toEqual(card);
    expect(parseShareDraft(JSON.stringify({ window: 'w', card: null }))).not.toBeNull();
    for (const bad of ['{', 'null', '{"window":"w"}', '{"window":"w","card":{"id":"n"}}']) {
      expect(parseShareDraft(bad)).toBeNull();
    }
  });
});
