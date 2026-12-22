import { sendKeepalive } from '../keepalive';
import { parseDotenv, serializeDotenv, type DotenvLine } from './dotenv';
import { getClient } from '../auth';
import { check, SecretsError } from './errors';
import {
  deleteRow,
  deleteRowsByIds,
  getRow,
  insertRows,
  listRows,
  setTrashed,
  updateRow,
  type Meta,
} from './rows';
import type { SecretSession } from './session';

export interface EnvProject extends Meta {
  name: string;
}
export interface EnvFile extends Meta {
  name: string;
}
/** `pos` lives inside the ciphertext: the schema has no order column, and batch inserts share a timestamp. */
export type EnvEntry = DotenvLine & Meta & { pos: number };
type EntryPayload = DotenvLine & { pos: number };

const fileOf = (id: string) => ({ column: 'file_id', id });
const projectOf = (id: string) => ({ column: 'project_id', id });
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export const listEnvProjects = async (s: SecretSession) =>
  (await listRows<{ name: string }>(s, 'env_projects')).sort(byName);

export const listTrashedEnvProjects = async (s: SecretSession) =>
  (await listRows<{ name: string }>(s, 'env_projects', undefined, 'trashed')).sort(byName);

/** A new project starts with an empty .env, so there is always a file to open. */
export async function createEnvProject(
  s: SecretSession,
  name: string,
): Promise<{ project: EnvProject; file: EnvFile }> {
  const [project] = await insertRows(s, 'env_projects', [{ name }]);
  if (!project) throw new SecretsError('request-failed');
  try {
    return { project, file: await createEnvFile(s, project.id, '.env') };
  } catch (e) {
    await deleteRow('env_projects', project.id).catch(() => undefined);
    throw e;
  }
}

export const renameEnvProject = (s: SecretSession, id: string, name: string) =>
  updateRow(s, 'env_projects', id, { name });

export const trashEnvProject = (id: string) => setTrashed('env_projects', id, true);
export const restoreEnvProject = (id: string) => setTrashed('env_projects', id, false);

/** Delete forever. Cascades to the project's files and keys. */
export const deleteEnvProject = (id: string) => deleteRow('env_projects', id);
/** The same as the page closes: a keepalive request. False when it could not be sent. */
export const deleteEnvProjectOnLeave = (id: string): boolean =>
  sendKeepalive('DELETE', 'env_projects', id);

export const listEnvFiles = async (s: SecretSession, projectId: string) =>
  (await listRows<{ name: string }>(s, 'env_files', projectOf(projectId))).sort(byName);

export const listTrashedEnvFiles = async (s: SecretSession, projectId: string) =>
  (await listRows<{ name: string }>(s, 'env_files', projectOf(projectId), 'trashed')).sort(byName);

export async function createEnvFile(
  s: SecretSession,
  projectId: string,
  name: string,
): Promise<EnvFile> {
  const [row] = await insertRows(s, 'env_files', [{ name }], projectOf(projectId));
  if (!row) throw new SecretsError('request-failed');
  return row;
}

export const renameEnvFile = (s: SecretSession, id: string, name: string) =>
  updateRow(s, 'env_files', id, { name });

export const trashEnvFile = (id: string) => setTrashed('env_files', id, true);
/** A file inside a trashed project comes back together with that project, so it is never invisible. */
export async function restoreEnvFile(id: string): Promise<void> {
  const row = check(
    await getClient().from('env_files').select('project_id').eq('id', id).maybeSingle(),
  );
  const projectId = (row as { project_id?: string } | null)?.project_id;
  if (projectId) {
    const project = check(
      await getClient().from('env_projects').select('trashed_at').eq('id', projectId).maybeSingle(),
    );
    if ((project as { trashed_at?: string | null } | null)?.trashed_at) {
      await restoreEnvProject(projectId);
    }
  }
  await setTrashed('env_files', id, false);
}

/** Delete forever. Cascades to the file's keys. */
export const deleteEnvFile = (id: string) => deleteRow('env_files', id);
export const deleteEnvFileOnLeave = (id: string): boolean =>
  sendKeepalive('DELETE', 'env_files', id);

/** One card in the Trash: a name, never a key or a value. */
export interface TrashedEnv {
  id: string;
  /** `matro / .env.production` for a file, `matro` for a project */
  title: string;
  updatedAt: string;
  kind: 'file' | 'project';
  projectId: string;
  /** the project is in the trash too, so restoring the file brings it back */
  projectTrashed: boolean;
}

/**
 * Trashed projects, and every file deleted on its own, whether its project is live or trashed. A
 * trashed project's other files are not listed. `partial` when a project's files could not be read.
 */
export async function listTrashedEnvs(
  s: SecretSession,
): Promise<{ items: TrashedEnv[]; partial: boolean }> {
  // live first: finding a row gone from the live copy marks the trashed one stale, so it is read after
  const live = await listEnvProjects(s);
  const trashed = await listTrashedEnvProjects(s);
  const projects = [...live, ...trashed];
  const files = await Promise.allSettled(projects.map((p) => listTrashedEnvFiles(s, p.id)));
  const items: TrashedEnv[] = trashed.map((p) => ({
    id: p.id,
    title: p.name,
    updatedAt: p.updatedAt,
    kind: 'project',
    projectId: p.id,
    projectTrashed: true,
  }));
  files.forEach((result, i) => {
    const project = projects[i];
    if (result.status !== 'fulfilled' || !project) return;
    for (const f of result.value) {
      items.push({
        id: f.id,
        title: `${project.name} / ${f.name}`,
        updatedAt: f.updatedAt,
        kind: 'file',
        projectId: project.id,
        projectTrashed: Boolean(project.trashedAt),
      });
    }
  });
  return {
    items: items.sort((a, b) => a.title.localeCompare(b.title)),
    partial: files.some((r) => r.status === 'rejected'),
  };
}

export async function listEnvEntries(s: SecretSession, fileId: string): Promise<EnvEntry[]> {
  const rows = await listRows<EntryPayload>(s, 'env_entries', fileOf(fileId));
  return rows.sort((a, b) => a.pos - b.pos);
}

const nextPos = (entries: EnvEntry[]) => entries.reduce((m, e) => Math.max(m, e.pos), -1) + 1;

export async function addEnvEntry(
  s: SecretSession,
  fileId: string,
  line: DotenvLine,
  pos?: number,
): Promise<EnvEntry> {
  const at = pos ?? nextPos(await listEnvEntries(s, fileId));
  const [row] = await insertRows<EntryPayload>(
    s,
    'env_entries',
    [{ ...stripMeta(line as EnvEntry), pos: at }],
    fileOf(fileId),
  );
  if (!row) throw new SecretsError('request-failed');
  return row;
}

/**
 * Lines (and the comments right above them) whose key the file already has are left out; a key
 * repeated in `lines` counts once, the first winning.
 */
function withoutKnownKeys(lines: DotenvLine[], known: Set<string>): DotenvLine[] {
  const out: DotenvLine[] = [];
  let comments: DotenvLine[] = [];
  for (const l of lines) {
    if (l.type === 'comment') comments.push(l);
    else if (l.type === 'entry') {
      if (!known.has(l.key)) {
        known.add(l.key);
        out.push(...comments, l);
      }
      comments = [];
    } else {
      out.push(...comments, l);
      comments = [];
    }
  }
  return [...out, ...comments];
}

/**
 * Several lines at once, after the existing ones, in one request. The position comes from what
 * the server holds when this runs. `skipKnownKeys` never makes a second line for a key.
 */
export async function addEnvEntries(
  s: SecretSession,
  fileId: string,
  lines: DotenvLine[],
  options: { skipKnownKeys?: boolean } = {},
): Promise<EnvEntry[]> {
  if (!lines.length) return [];
  const existing = await listEnvEntries(s, fileId);
  const known = new Set(existing.flatMap((e) => (e.type === 'entry' ? [e.key] : [])));
  const fresh = options.skipKnownKeys ? withoutKnownKeys(lines, known) : lines;
  if (!fresh.length) return [];
  const base = nextPos(existing);
  return insertRows<EntryPayload>(
    s,
    'env_entries',
    fresh.map((l, i) => ({ ...stripMeta(l as EnvEntry), pos: base + i })),
    fileOf(fileId),
  );
}

/** Where a removed line goes back so the order holds: between its old neighbours, never on top of a newer line. */
export function restorePos(entries: { pos: number }[], pos: number): number {
  const before = entries.filter((e) => e.pos < pos).reduce((m, e) => Math.max(m, e.pos), -Infinity);
  const after = entries.filter((e) => e.pos >= pos).reduce((m, e) => Math.min(m, e.pos), Infinity);
  if (after === Infinity) return pos;
  return before === -Infinity ? after - 1 : (before + after) / 2;
}

/** Puts a removed line back where it was, by what the file holds now. */
export async function restoreEnvEntry(
  s: SecretSession,
  fileId: string,
  line: DotenvLine,
  pos: number,
): Promise<EnvEntry> {
  return addEnvEntry(s, fileId, line, restorePos(await listEnvEntries(s, fileId), pos));
}

export async function updateEnvEntry(
  s: SecretSession,
  id: string,
  line: DotenvLine,
): Promise<EnvEntry> {
  const current = await getRow<EntryPayload>(s, 'env_entries', id);
  if (!current) throw new SecretsError('request-failed');
  return updateRow<EntryPayload>(s, 'env_entries', id, {
    ...stripMeta(line as EnvEntry),
    pos: current.pos,
  });
}

export interface EntryPatch {
  key?: string;
  value?: string;
  quote?: '' | '"' | "'";
}

/**
 * Changes only the named parts of a line, as the server holds it now: a key or value edited here
 * never writes back another part from a stale copy. Null when the line is gone.
 */
export async function patchEnvEntry(
  s: SecretSession,
  id: string,
  patch: EntryPatch,
): Promise<EnvEntry | null> {
  const current = await getRow<EntryPayload>(s, 'env_entries', id);
  if (!current || current.type !== 'entry') return null;
  return updateRow<EntryPayload>(s, 'env_entries', id, {
    ...stripMeta(current),
    ...patch,
    pos: current.pos,
  });
}

/** Keys have no trash: the UI offers Undo by adding the line back at its `pos`. */
export const deleteEnvEntry = (id: string) => deleteRow('env_entries', id);

/**
 * Paste or drop a .env: comments, blank lines, quotes and `export` are kept. A replace inserts the
 * new keys after the old ones first and only then deletes the old ones, so a failure in between
 * leaves both sets rather than losing data.
 */
export async function importDotenv(
  s: SecretSession,
  fileId: string,
  text: string,
  options: { replace?: boolean } = {},
): Promise<number> {
  const parsed = parseDotenv(text);
  // Replacing with something that has no keys would wipe the file; refuse before touching it.
  if (options.replace && !parsed.some((l) => l.type === 'entry')) {
    throw new SecretsError('empty-import');
  }
  const existing = await listEnvEntries(s, fileId);
  const base = nextPos(existing);
  const payloads = parsed.map((l, i) => ({ ...l, pos: base + i }));
  const inserted = await insertRows(s, 'env_entries', payloads, fileOf(fileId));
  if (options.replace) {
    await deleteRowsByIds(
      'env_entries',
      existing.map((e) => e.id),
    );
  }
  return inserted.length;
}

/** The file as .env text, for copy or save to disk. */
export async function exportDotenv(s: SecretSession, fileId: string): Promise<string> {
  const entries = await listEnvEntries(s, fileId);
  return serializeDotenv(entries.map(stripMeta));
}

function stripMeta(e: EnvEntry): DotenvLine {
  const line: Record<string, unknown> = { ...e };
  for (const k of ['id', 'createdAt', 'updatedAt', 'trashedAt', 'pos']) delete line[k];
  return line as unknown as DotenvLine;
}
