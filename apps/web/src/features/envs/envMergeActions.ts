import {
  addEnvEntries,
  createEnvFile,
  deleteEnvEntry,
  importDotenv,
  parseDotenv,
  updateEnvEntry,
  type DotenvEntry,
} from '@cache/core';
import { toast } from '../../lib/toast';
import { SERVER, UNDO_SECONDS, type EnvScope } from './envDeps';
import { mergeText, planMerge } from './envMerge';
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
  updates: { id: string; before: DotenvEntry }[];
}

type FileLike = Pick<File, 'name' | 'size' | 'text'>;

/** The text of a dropped file, or null when it is too big, unreadable or has no keys. */
export async function readEnvText(file: FileLike): Promise<string | null> {
  if (file.size > MAX_ENV_BYTES) return null;
  try {
    const text = await file.text();
    return keyCount(parseDotenv(text)) > 0 ? text : null;
  } catch {
    return null;
  }
}

export function buildMergeActions(scope: EnvScope): MergeActions {
  const { d, live, file } = scope;

  const merge = async (fileId: string, text: string) => {
    const found = file(fileId);
    if (!found) return;
    const plan = planMerge(found.view.entries, text);
    const summary = mergeText(plan.added, plan.updated);
    if (!summary) return;
    const { session } = d();
    const done: Merged = { fileId, addedIds: [], updates: [] };
    try {
      done.addedIds = (await addEnvEntries(session, fileId, plan.adds)).map((r) => r.id);
      for (const u of plan.updates) {
        await updateEnvEntry(session, u.id, u.line);
        done.updates.push({ id: u.id, before: u.before });
      }
    } catch {
      if (live()) {
        toast(SERVER);
        await d().reload();
      }
      return;
    }
    if (!live()) return;
    const token = holdUndo(done);
    await d().reload();
    toast(summary, {
      seconds: UNDO_SECONDS,
      undo: () => {
        const back = takeUndo<Merged>(token);
        if (!back || !live()) return;
        void (async () => {
          for (const id of back.addedIds) await deleteEnvEntry(id);
          for (const u of back.updates) await updateEnvEntry(d().session, u.id, u.before);
        })().then(
          () => d().reload(),
          () => toast(SERVER),
        );
      },
    });
  };

  return {
    paste: async (fileId, text) => {
      if (keyCount(parseDotenv(text)) > 0) await merge(fileId, text);
    },
    dropOnFile: async (fileId, dropped) => {
      const text = await readEnvText(dropped);
      if (!live()) return;
      if (text === null) return void toast(UNREADABLE);
      await merge(fileId, text);
    },
    dropOnList: async (projectId, dropped) => {
      const text = await readEnvText(dropped);
      if (!live()) return;
      const name = fileNameFor(dropped.name);
      if (text === null || !name) return void toast(UNREADABLE);
      const project = d().tree.find((p) => p.project.id === projectId);
      const same = project?.files.find((f) => f.file.name === name);
      if (same) return merge(same.file.id, text);
      if (!project) return;
      try {
        const created = await createEnvFile(d().session, projectId, name);
        await importDotenv(d().session, created.id, text);
        if (!live()) return;
        await d().reload();
        d().select(created.id);
      } catch {
        if (live()) toast(SERVER);
      }
    },
  };
}
