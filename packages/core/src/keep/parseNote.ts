/** A Keep note as the Takeout JSON holds it, read defensively; everything not listed is ignored. */
export interface KeepNote {
  title: string;
  text: string;
  list: { text: string; checked: boolean }[];
  labels: string[];
  color: string;
  pinned: boolean;
  archived: boolean;
  trashed: boolean;
  createdUsec: number | null;
  editedUsec: number | null;
  /** As listed; a malformed entry has empty fields, so it can never be found. */
  attachments: { filePath: string; mimetype: string }[];
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Keep writes microseconds as a number, or as a string of digits. */
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && /^\d{1,20}$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** Null when the JSON is not shaped like a Keep note. `textContentHtml` is never read. */
export function parseKeepNote(json: unknown): KeepNote | null {
  if (!isObject(json) || typeof json.title !== 'string') return null;
  const hasBody =
    typeof json.textContent === 'string' ||
    Array.isArray(json.listContent) ||
    Array.isArray(json.attachments) ||
    typeof json.isTrashed === 'boolean';
  if (!hasBody) return null;
  const list = Array.isArray(json.listContent) ? (json.listContent as unknown[]) : [];
  const labels = Array.isArray(json.labels) ? (json.labels as unknown[]) : [];
  const attachments = Array.isArray(json.attachments) ? (json.attachments as unknown[]) : [];
  return {
    title: json.title,
    text: str(json.textContent),
    list: list.flatMap((i) =>
      isObject(i) && typeof i.text === 'string'
        ? [{ text: i.text, checked: i.isChecked === true }]
        : [],
    ),
    labels: labels.flatMap((l) => (isObject(l) && typeof l.name === 'string' ? [l.name] : [])),
    color: str(json.color).toUpperCase(),
    pinned: json.isPinned === true,
    archived: json.isArchived === true,
    trashed: json.isTrashed === true,
    createdUsec: num(json.createdTimestampUsec),
    editedUsec: num(json.userEditedTimestampUsec),
    attachments: attachments.map((a) =>
      isObject(a)
        ? { filePath: str(a.filePath), mimetype: str(a.mimetype) }
        : { filePath: '', mimetype: '' },
    ),
  };
}
