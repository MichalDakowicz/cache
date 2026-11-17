import { describe, expect, it } from 'vitest';
import {
  halfwayScrollTop,
  pendingReveal,
  toggleSection,
  viewOfNote,
} from '../src/noteWork/sectionRules';

describe('toggleSection', () => {
  it('opens a closed section', () => expect(toggleSection(null, 'archive')).toBe('archive'));
  it('closes the open one', () => expect(toggleSection('trash', 'trash')).toBeNull());
  it('switches to the other', () => expect(toggleSection('archive', 'trash')).toBe('trash'));
});

describe('viewOfNote', () => {
  it('reads the place from the note', () => {
    expect(viewOfNote({ archivedAt: null, trashedAt: null })).toBe('notes');
    expect(viewOfNote({ archivedAt: 'x', trashedAt: null })).toBe('archive');
    expect(viewOfNote({ archivedAt: 'x', trashedAt: 'y' })).toBe('trash');
  });
});

describe('halfwayScrollTop', () => {
  const base = { boxTop: 0, boxHeight: 800, scrollTop: 100, maxScroll: 2000 };
  it('puts the row at half the box height', () => {
    expect(halfwayScrollTop({ ...base, rowTop: 900 })).toBe(600);
  });
  it('never scrolls past the end', () => {
    expect(halfwayScrollTop({ ...base, rowTop: 5000 })).toBe(2000);
  });
  it('scrolls back up when the row is already above half', () => {
    expect(halfwayScrollTop({ ...base, rowTop: 200 })).toBe(0);
  });
  it('allows for a box that does not start at the top', () => {
    expect(halfwayScrollTop({ ...base, boxTop: 50, rowTop: 900 })).toBe(550);
  });
});

describe('pendingReveal', () => {
  it('owes a reveal to a newly opened section', () => {
    expect(pendingReveal(null, 'archive', null)).toBe('archive');
    expect(pendingReveal('archive', 'trash', null)).toBe('trash');
  });
  it('owes nothing new while the same section stays open (remount, rerender)', () => {
    expect(pendingReveal('trash', 'trash', null)).toBeNull();
    expect(pendingReveal('trash', 'trash', 'trash')).toBe('trash');
  });
  it('drops the debt when the section closes', () => {
    expect(pendingReveal('archive', null, 'archive')).toBeNull();
  });
});
