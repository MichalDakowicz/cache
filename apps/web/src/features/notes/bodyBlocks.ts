/** A note body as editable rows: checklist, bullet and plain lines, one per markdown line. */
export interface Row {
  id: number;
  check: boolean;
  bullet: boolean;
  done: boolean;
  /** Leading whitespace of a list line, kept so nested items survive a round trip. */
  indent: string;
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
const BULLET = /^(\s*)[-*+] (.*)$/;
const TYPED_BOX = /^\[ ?\] /;
const TYPED_BULLET = /^[-*] /;

const plain = (id: number, text: string): Row => ({
  id,
  check: false,
  bullet: false,
  done: false,
  indent: '',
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
      return { ...plain(newId(), bullet[2] ?? ''), bullet: true, indent: bullet[1] ?? '' };
    }
    if (!m) return plain(newId(), line);
    return {
      id: newId(),
      check: true,
      bullet: false,
      done: m[2] !== ' ',
      indent: m[1] ?? '',
      text: m[3] ?? '',
    };
  });
}

const isEmpty = (row: Row) => !row.text.trim();

/** Back to markdown; empty rows at the end are dropped so a spare box never gets saved. */
export function serializeRows(rows: Row[]): string {
  let end = rows.length;
  while (end > 0 && isEmpty(rows[end - 1]!)) end--;
  return rows
    .slice(0, end)
    .map((r) => {
      if (r.check) return `${r.indent}- [${r.done ? 'x' : ' '}] ${r.text}`;
      return r.bullet ? `${r.indent}- ${r.text}` : r.text;
    })
    .join('\n');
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

const LEAVE = { check: false, bullet: false, done: false, indent: '' };

/** Enter: a list row continues the list, an empty one leaves it, a plain row splits. */
export function splitRow(rows: Row[], id: number, start: number, end: number, newId: NewId): Edit {
  const i = at(rows, id);
  const row = rows[i];
  if (!row) return { rows };
  if ((row.check || row.bullet) && isEmpty(row)) {
    return {
      rows: replace(rows, id, { ...LEAVE, text: '' }),
      focus: { id, offset: 0 },
    };
  }
  const next: Row = {
    id: newId(),
    check: row.check,
    bullet: row.bullet,
    done: false,
    indent: row.indent,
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
  if (row.check || row.bullet) {
    return {
      rows: replace(rows, id, LEAVE),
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

/** "- " or "* " at the start of a plain row makes a bullet; "[] " or "[ ] " makes a checkbox. */
export function typedMarker(rows: Row[], id: number, caret: number): Edit | null {
  const row = rows.find((r) => r.id === id);
  if (!row || row.check) return null;
  const box = TYPED_BOX.exec(row.text)?.[0];
  const dot = row.bullet ? undefined : TYPED_BULLET.exec(row.text)?.[0];
  const prefix = box ?? dot;
  if (!prefix || caret !== prefix.length) return null;
  const kind = box ? { check: true, bullet: false } : { bullet: true };
  return {
    rows: replace(rows, id, { ...kind, text: row.text.slice(prefix.length) }),
    focus: { id, offset: 0 },
  };
}

/** Every filled plain row becomes a checklist row; an empty body gets one starter row. */
export function toChecklistRows(rows: Row[], newId: NewId): Edit {
  if (rows.every(isEmpty) && !rows.some((r) => r.check)) {
    const row = { ...plain(newId(), ''), check: true };
    return { rows: [row], focus: { id: row.id, offset: 0 } };
  }
  const next = rows.map((r) => (r.check || isEmpty(r) ? r : { ...r, check: true, bullet: false }));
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
  const added = parseRows(rest.join('\n'), newId).map((r) => ({
    ...r,
    check: r.check || row.check,
    bullet: r.bullet || (row.bullet && !r.check),
  }));
  const last = added[added.length - 1]!;
  const offset = last.text.length;
  added[added.length - 1] = { ...last, text: last.text + tail };
  return {
    rows: [...rows.slice(0, i), head, ...added, ...rows.slice(i + 1)],
    focus: { id: last.id, offset },
  };
}
