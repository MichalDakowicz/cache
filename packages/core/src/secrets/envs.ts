import { parseDotenv, serializeDotenv, type DotenvLine } from './dotenv';
import { SecretsError } from './errors';
import {
  deleteRow,
  deleteRowsOf,
  getRow,
  insertRows,
  listRows,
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

export const listEnvProjects = async (s: SecretSession) =>
  (await listRows<{ name: string }>(s, 'env_projects')).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

export async function createEnvProject(s: SecretSession, name: string): Promise<EnvProject> {
  const [row] = await insertRows(s, 'env_projects', [{ name }]);
  if (!row) throw new SecretsError('request-failed');
  return row;
}

export const renameEnvProject = (s: SecretSession, id: string, name: string) =>
  updateRow(s, 'env_projects', id, { name });

/** Cascades to the project's files and keys. */
export const deleteEnvProject = (id: string) => deleteRow('env_projects', id);

export const listEnvFiles = async (s: SecretSession, projectId: string) =>
  (await listRows<{ name: string }>(s, 'env_files', { column: 'project_id', id: projectId })).sort(
    (a, b) => a.name.localeCompare(b.name),
  );

export async function createEnvFile(
  s: SecretSession,
  projectId: string,
  name: string,
): Promise<EnvFile> {
  const [row] = await insertRows(s, 'env_files', [{ name }], {
    column: 'project_id',
    id: projectId,
  });
  if (!row) throw new SecretsError('request-failed');
  return row;
}

export const renameEnvFile = (s: SecretSession, id: string, name: string) =>
  updateRow(s, 'env_files', id, { name });

/** Cascades to the file's keys. */
export const deleteEnvFile = (id: string) => deleteRow('env_files', id);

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

export const deleteEnvEntry = (id: string) => deleteRow('env_entries', id);

/** Paste or drop a .env: comments, blank lines, quotes and `export` are kept. */
export async function importDotenv(
  s: SecretSession,
  fileId: string,
  text: string,
  options: { replace?: boolean } = {},
): Promise<number> {
  if (options.replace) await deleteRowsOf('env_entries', fileOf(fileId));
  const base = options.replace ? 0 : nextPos(await listEnvEntries(s, fileId));
  const payloads = parseDotenv(text).map((l, i) => ({ ...l, pos: base + i }));
  return (await insertRows(s, 'env_entries', payloads, fileOf(fileId))).length;
}

/** The file as .env text, for copy or save to disk. */
export async function exportDotenv(s: SecretSession, fileId: string): Promise<string> {
  const entries = await listEnvEntries(s, fileId);
  return serializeDotenv(entries.map(stripMeta));
}

function stripMeta(e: EnvEntry): DotenvLine {
  const line: Record<string, unknown> = { ...e };
  for (const k of ['id', 'createdAt', 'updatedAt', 'pos']) delete line[k];
  return line as unknown as DotenvLine;
}
