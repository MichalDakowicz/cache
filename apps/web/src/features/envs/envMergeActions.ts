import {
  addEnvEntries,
  createEnvFile,
  deleteEnvEntry,
  importDotenv,
  listEnvEntries,
  parseDotenv,
  patchEnvEntry,
  trashEnvFile,
  type EnvFile,
  type EntryPatch,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { SERVER, UNDO_SECONDS, type EnvScope } from './envDeps';
import { mergeStoppedText, mergeText, planMerge } from './envMerge';
import { fileNameFor, keyCount } from './envText';
import { holdUndo, takeUndo } from './envUndoStore';

/** Larger than this is not an env file. */
export const MAX_ENV_BYTES = 1024 * 1024;
export const UNREADABLE = "Couldn't read this file.";

export interface MergeActions {
  /** Merges pasted text into a file. Pasted text with no keys in it does nothing. */
  paste: (fileId: string, text: string) => Promise<void>;
  /** Reads a dropped file and merges it into the open one. */
  dropOnFile: (fileId: string, file: File) => Promise<void>;
  /** A dropped file on the list: a new file in the project, or a merge when the name exists. */
  dropOnList: (projectId: string, file: File) => Promise<void>;
}

interface Merged {
  fileId: string;
  addedIds: string[];
  updates: { id: string; before: EntryPatch }[];
}

type FileLike = Pick<File, 'name' | 'size' | 'text'>;

/** Text a .env can be: a NUL byte means a binary file, which is never one. */
export const isEnvText = (text: string): boolean =>
  !text.includes('\0') && keyCount(parseDotenv(text)) > 0;

/** The text of a dropped file, or null when it is too big, unreadable, binary or has no keys. */
export async function readEnvText(file: FileLike): Promise<string | null> {
  if (file.size > MAX_ENV_BYTES) return null;
  try {
    const text = await file.text();
    return isEnvText(text) ? text : null;
  } catch {
    return null;
  }
}

export function buildMergeActions(scope: EnvScope): MergeActions {
  const { d, live, file } = scope;
  /** What is being merged right now: a second paste or drop on the same target is ignored. */
  const busy = new Set<string>();
  const guarded = async (key: string, work: () => Promise<void>) => {
    if (busy.has(key)) return;
    busy.add(key);
    try {
      await work();
    } finally {
      busy.delete(key);
    }
  };

  const undoMerge = (token: number) => {
    const back = takeUndo<Merged>(token);
    if (!back || !live()) return;
    void (async () => {
      for (const id of back.addedIds) {
        if (!live()) return false;
        await deleteEnvEntry(id);
      }
      for (const u of back.updates) {
        if (!live()) return false;
        await patchEnvEntry(d().session, u.id, u.before);
      }
      return true;
    })().then(
      (ok) => (ok ? d().reloadFile(back.fileId) : undefined),
      () => {
        if (!live()) return;
        toast(SERVER);
        void d().reloadFile(back.fileId);
      },
    );
  };

  const mergeInto = async (fileId: string, text: string) => {
    if (!file(fileId)) return;
    const { session } = d();
    const done: Merged = { fileId, addedIds: [], updates: [] };
    let added = 0;
    let stopped = false;
    try {
      // plan against the file as the server holds it now, not the copy on screen
      const plan = planMerge(await listEnvEntries(session, fileId), text);
      if (!live() || !mergeText(plan.added, plan.updated)) return;
      const rows = plan.adds.length
        ? await addEnvEntries(session, fileId, plan.adds, { skipKnownKeys: true })
        : [];
      done.addedIds = rows.map((r) => r.id);
      added = rows.filter((r) => r.type === 'entry').length;
      for (const u of plan.updates) {
        if (!live()) return;
        await patchEnvEntry(session, u.id, { value: u.line.value, quote: u.line.quote });
        done.updates.push({ id: u.id, before: { value: u.before.value, quote: u.before.quote } });
      }
    } catch {
      stopped = true;
    }
    if (!live()) return;
    const updated = done.updates.length;
    const any = done.addedIds.length + updated > 0;
    if (stopped && !any) {
      toast(SERVER);
      return;
    }
    await d().reloadFile(fileId);
    const summary = stopped ? mergeStoppedText(added, updated) : mergeText(added, updated);
    if (!summary) return;
    const token = holdUndo(done);
    toast(summary, { seconds: UNDO_SECONDS, undo: () => undoMerge(token) });
  };

  const merge = (fileId: string, text: string) => guarded(fileId, () => mergeInto(fileId, text));

  const newFile = async (projectId: string, name: string, text: string) => {
    const { session } = d();
    let created: EnvFile | undefined;
    try {
      created = await createEnvFile(session, projectId, name);
      await importDotenv(session, created.id, text);
    } catch {
      // no empty file left behind
      if (created) void trashEnvFile(created.id).catch(() => undefined);
      if (live()) toast(SERVER);
      return;
    }
    if (!live()) return;
    const id = created.id;
    const prior = d().selectedId;
    await d().reload();
    d().select(id);
    toast(`Added ${name}`, {
      seconds: UNDO_SECONDS,
      undo: () => {
        if (!live()) return;
        const wasOpen = d().selectedId === id;
        void trashEnvFile(id).then(
          async () => {
            if (!live()) return;
            await d().reload();
            if (wasOpen) d().select(prior);
          },
          () => toast(SERVER),
        );
      },
    });
  };

  return {
    paste: async (fileId, text) => {
      if (isEnvText(text)) await merge(fileId, text);
    },
    dropOnFile: (fileId, dropped) =>
      guarded(fileId, async () => {
        const text = await readEnvText(dropped);
        if (!live()) return;
        if (text === null) return void toast(UNREADABLE);
        await mergeInto(fileId, text);
      }),
    dropOnList: (projectId, dropped) =>
      guarded(`new:${projectId}:${fileNameFor(dropped.name)}`, async () => {
        const text = await readEnvText(dropped);
        if (!live()) return;
        const name = fileNameFor(dropped.name);
        if (text === null || !name) return void toast(UNREADABLE);
        const project = d().tree.find((p) => p.project.id === projectId);
        if (!project) return;
        const same = project.files.find((f) => f.file.name === name);
        if (same) return merge(same.file.id, text);
        await newFile(projectId, name, text);
      }),
  };
}
