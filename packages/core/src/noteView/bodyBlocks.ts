import { isList, markers } from './orderedMarkers';

export type Ordered = 'num' | 'alpha';

/** A note body as editable rows: checklist, bullet, numbered, lettered and plain lines. */
export interface Row {
  id: number;
  check: boolean;
  bullet: boolean;
  /** Numbered or lettered item; the actual number or letter comes from `markers`. */
  ordered: Ordered | null;
  done: boolean;
  /** Nesting depth of a list line, 0 to MAX_LEVEL; two spaces per level in markdown. */
  level: number;
  text: string;
}

export interface Focus {
  id: number;
  offset: number;
}

export interface Edit {
  rows: Row[];
  focus?: Focus;
}

export type NewId = () => number;

const ITEM = /^(\s*)[-*+]\s+\[([ xX])\](?:\s(.*))?$/;
const FENCE = /^\s*(```|~~~)/;
export const MAX_LEVEL = 4;

/** Two spaces (or a tab) are one level. */
const levelOf = (space: string) =>
  Math.min(MAX_LEVEL, Math.floor(space.replace(/\t/g, '  ').length / 2));
const pad = (level: number) => '  '.repeat(level);

const BULLET = /^(\s*)[-*+] (.*)$/;
const ORDERED = /^(\s*)(\d+|[a-z])\. (.*)$/;
const TYPED_ORDER = /^(\d+|[a-z])\. /;
const TYPED_BOX = /^\[ ?\] /;
const TYPED_BULLET = /^[-*] /;

const plain = (id: number, text: string): Row => ({
  id,
  check: false,
  bullet: false,
  ordered: null,
  done: false,
  level: 0,
  text,
});

/** Splits a body into rows; checklist syntax inside code fences stays plain text. */
export function parseRows(body: string, newId: NewId): Row[] {
  let fenced = false;
  return body.split('\n').map((line) => {
    if (FENCE.test(line)) fenced = !fenced;
    const m = fenced ? null : ITEM.exec(line);
    const bullet = fenced || m ? null : BULLET.exec(line);
    if (bullet) {
      return { ...plain(newId(), bullet[2] ?? ''), bullet: true, level: levelOf(bullet[1] ?? '') };
    }
    const ordered = fenced || m ? null : ORDERED.exec(line);
    if (ordered) {
      const tag = ordered[2] ?? '';
      return {
        ...plain(newId(), ordered[3] ?? ''),
        ordered: /\d/.test(tag) ? 'num' : 'alpha',
        level: levelOf(ordered[1] ?? ''),
      };
    }
    if (!m) return plain(newId(), line);
    return {
      id: newId(),
      check: true,
      bullet: false,
      ordered: null,
      done: m[2] !== ' ',
      level: levelOf(m[1] ?? ''),
      text: m[3] ?? '',
    };
  });
}

const isEmpty = (row: Row) => !row.text.trim();

/** Back to markdown; empty rows at the end are dropped so a spare box never gets saved. */
export function serializeRows(rows: Row[]): string {
  let end = rows.length;
  while (end > 0 && isEmpty(rows[end - 1]!)) end--;
  const labels = markers(rows);
  return rows
    .slice(0, end)
    .map((r, i) => markdownPrefix(r, labels[i]) + r.text)
    .join('\n');
}

/** What starts a row's line in markdown: its indent and list marker; `label` is its number or letter. */
export function markdownPrefix(r: Row, label?: string): string {
  if (r.check) return `${pad(r.level)}- [${r.done ? 'x' : ' '}] `;
  if (r.ordered) return `${pad(r.level)}${label}. `;
  return r.bullet ? `${pad(r.level)}- ` : '';
}

const at = (rows: Row[], id: number) => rows.findIndex((r) => r.id === id);
const replace = (rows: Row[], id: number, patch: Partial<Row>) =>
  rows.map((r) => (r.id === id ? { ...r, ...patch } : r));

export function setText(rows: Row[], id: number, text: string): Row[] {
  return replace(rows, id, { text });
}

export function toggleRow(rows: Row[], id: number): Row[] {
  return rows.map((r) => (r.id === id ? { ...r, done: !r.done } : r));
}

const LEAVE = { check: false, bullet: false, ordered: null, done: false, level: 0 };

/** Tab / Shift+Tab on a list row; null for plain rows, which have no levels. */
export function shiftLevel(rows: Row[], id: number, delta: 1 | -1): Row[] | null {
  const row = rows.find((r) => r.id === id);
  if (!row || !isList(row)) return null;
  const level = Math.max(0, Math.min(MAX_LEVEL, row.level + delta));
  return replace(rows, id, { level });
}

/** Enter: a list row continues the list, an empty one leaves it, a plain row splits. */
export function splitRow(rows: Row[], id: number, start: number, end: number, newId: NewId): Edit {
  const i = at(rows, id);
  const row = rows[i];
  if (!row) return { rows };
  if (isList(row) && isEmpty(row)) {
    const patch = row.level > 0 ? { level: row.level - 1 } : { ...LEAVE, text: '' };
    return {
      rows: replace(rows, id, patch),
      focus: { id, offset: 0 },
    };
  }
  const next: Row = {
    id: newId(),
    check: row.check,
    bullet: row.bullet,
    ordered: row.ordered,
    done: false,
    level: row.level,
    text: row.text.slice(end),
  };
  const head = { ...row, text: row.text.slice(0, start) };
  return {
    rows: [...rows.slice(0, i), head, next, ...rows.slice(i + 1)],
    focus: { id: next.id, offset: 0 },
  };
}

/** Backspace at the start: a list row becomes plain, a plain row joins the one above. */
export function backspaceAtStart(rows: Row[], id: number): Edit | null {
  const i = at(rows, id);
  const row = rows[i];
  if (!row) return null;
  if (isList(row)) {
    return {
      rows: replace(rows, id, row.level > 0 ? { level: row.level - 1 } : LEAVE),
      focus: { id, offset: 0 },
    };
  }
  const prev = rows[i - 1];
  if (!prev) return null;
  const merged = { ...prev, text: prev.text + row.text };
  return {
    rows: [...rows.slice(0, i - 1), merged, ...rows.slice(i + 1)],
    focus: { id: prev.id, offset: prev.text.length },
  };
}

/**
 * At the start of a plain row: "- " or "* " makes a bullet, "1. " or "a. " an ordered item.
 * "[] " or "[ ] " makes a checkbox on any row that is not one already.
 *
 * `from`..`caret` is what was just typed; the mark is taken when its last character is in there,
 * as typing it a key at a time would have, so a paste of "- [ ] milk" makes a box. With nothing
 * typed (a deletion), the caret must sit right after the mark.
 */
export function typedMarker(rows: Row[], id: number, caret: number, from = caret): Edit | null {
  const row = rows.find((r) => r.id === id);
  if (!row || row.check) return null;
  const open = !row.bullet && !row.ordered;
  const box = TYPED_BOX.exec(row.text)?.[0];
  const dot = open ? TYPED_BULLET.exec(row.text)?.[0] : undefined;
  const num = open ? TYPED_ORDER.exec(row.text)?.[0] : undefined;
  const prefix = box ?? dot ?? num;
  const m = prefix?.length ?? 0;
  if (!prefix || m > caret || (m <= from && m !== caret)) return null;
  let kind: Partial<Row> = { ordered: /\d/.test(prefix) ? 'num' : 'alpha' };
  if (box) kind = { check: true, bullet: false, ordered: null };
  else if (dot) kind = { bullet: true };
  const text = row.text.slice(m);
  const next = replace(rows, id, { ...kind, text });
  const offset = Math.min(caret - m, text.length);
  // what was typed after this mark may hold the next one ("- " then "[ ] ")
  return typedMarker(next, id, offset, 0) ?? { rows: next, focus: { id, offset } };
}

/** Every filled plain row becomes a checklist row; an empty body gets one starter row. */
export function toChecklistRows(rows: Row[], newId: NewId): Edit {
  if (rows.every(isEmpty) && !rows.some((r) => r.check)) {
    const row = { ...plain(newId(), ''), check: true };
    return { rows: [row], focus: { id: row.id, offset: 0 } };
  }
  const next = rows.map((r) =>
    r.check || isEmpty(r) ? r : { ...r, check: true, bullet: false, ordered: null },
  );
  const last = next[next.length - 1]!;
  return { rows: next, focus: { id: last.id, offset: last.text.length } };
}

/** Adds a `#` after the last row's text, ready for the tag name. */
export function appendTag(rows: Row[]): Edit {
  const last = rows[rows.length - 1]!;
  const text = `${last.text.replace(/\s+$/, '')}${isEmpty(last) ? '' : ' '}#`;
  return {
    rows: replace(rows, last.id, { text }),
    focus: { id: last.id, offset: text.length },
  };
}

/** Pastes text over the selection; every pasted line after the first becomes its own row. */
export function pasteRows(
  rows: Row[],
  id: number,
  start: number,
  end: number,
  pasted: string,
  newId: NewId,
): Edit {
  const i = at(rows, id);
  const row = rows[i];
  if (!row) return { rows };
  const [first = '', ...rest] = pasted.replace(/\r\n?/g, '\n').split('\n');
  const tail = row.text.slice(end);
  const head = { ...row, text: row.text.slice(0, start) + first };
  if (!rest.length) {
    const offset = head.text.length;
    head.text += tail;
    return { rows: [...rows.slice(0, i), head, ...rows.slice(i + 1)], focus: { id, offset } };
  }
  const added = parseRows(rest.join('\n'), newId).map((r) =>
    isList(r)
      ? r
      : { ...r, check: row.check, bullet: row.bullet, ordered: row.ordered, level: row.level },
  );
  const last = added[added.length - 1]!;
  const offset = last.text.length;
  added[added.length - 1] = { ...last, text: last.text + tail };
  return {
    rows: [...rows.slice(0, i), head, ...added, ...rows.slice(i + 1)],
    focus: { id: last.id, offset },
  };
}
