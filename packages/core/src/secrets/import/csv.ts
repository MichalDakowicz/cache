import { SecretsError } from '../errors';

export type Delimiter = ',' | ';' | '\t';

/** Comma, semicolon or tab, whichever the header line uses most outside quotes; comma on a tie. */
export function detectDelimiter(text: string): Delimiter {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const c of src) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === '\n' || c === '\r')) break;
    else if (!quoted && c in counts) counts[c as Delimiter]++;
  }
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return ',';
}

/**
 * RFC 4180 reader: quoted fields (also after leading spaces), "" escapes, CRLF or LF, newlines
 * inside quotes, leading BOM. A quote that is never closed throws: the rest of the file would
 * otherwise vanish into one field.
 */
export function parseCsv(text: string, delimiter: Delimiter = ','): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let started = false;

  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
    started = false;
  };

  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && field.trim() === '') {
      field = '';
      quoted = true;
      started = true;
    } else if (c === delimiter) {
      endField();
      started = true;
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      if (started || field !== '' || row.length > 0) endRow();
    } else {
      field += c;
      started = true;
    }
  }
  if (quoted) throw new SecretsError('unreadable-import');
  if (started || field !== '' || row.length > 0) endRow();
  return rows;
}
