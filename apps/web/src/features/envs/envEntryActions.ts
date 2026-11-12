import {
  addEnvEntry,
  deleteEnvEntry,
  listEnvEntries,
  patchEnvEntry,
  restoreEnvEntry,
  serializeDotenv,
  type EnvEntry,
} from '@cache/core';
import { clearsIn, copyPlain, copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { refused, SERVER, UNDO_SECONDS, type EnvScope } from './envDeps';
import { lineOf } from './envMerge';
import { copyToast, entryLines, validKey, type CopyVia } from './envText';
import { holdUndo, takeUndo } from './envUndoStore';

export type KeyResult =
  { kind: 'ok' } | { kind: 'duplicate'; id: string } | { kind: 'invalid' } | { kind: 'failed' };

/** Every action names a line by id and looks it up when it runs, never holding its value. */
export interface EntryActions {
  copyValue: (id: string, via: CopyVia) => void;
  copyLine: (id: string) => void;
  setValue: (id: string, value: string) => Promise<boolean>;
  renameKey: (id: string, key: string) => Promise<KeyResult>;
  addKey: (fileId: string, key: string, value: string) => Promise<KeyResult>;
  remove: (id: string) => void;
}

interface Removed {
  fileId: string;
  line: ReturnType<typeof lineOf>;
  pos: number;
}

export function buildEntryActions(scope: EnvScope): EntryActions {
  const { d, live, entry, file } = scope;
  const failed = (e: unknown): KeyResult => {
    if (live()) toastSaveFailure(failKind(e));
    return { kind: 'failed' };
  };
  const twin = (view: { entries: EnvEntry[] } | undefined, key: string, except?: string) =>
    entryLines(view?.entries ?? []).find((e) => e.key === key && e.id !== except);

  return {
    copyValue: (id, via) => {
      const found = entry(id);
      if (!found || found.entry.type !== 'entry' || !found.entry.value) return;
      const { text, secret } = copyToast(found.entry, via, clearsIn());
      const copy = secret ? copySecret : copyPlain;
      void copy(found.entry.value, text).then((ok) => !ok && refused());
    },
    copyLine: (id) => {
      const found = entry(id);
      if (!found || found.entry.type !== 'entry') return;
      const line = serializeDotenv([lineOf(found.entry)]).trimEnd();
      void copySecret(line, `Line copied · ${clearsIn()}`).then((ok) => !ok && refused());
    },
    setValue: async (id, value) => {
      const found = entry(id);
      if (!found || found.entry.type !== 'entry') return false;
      if (found.entry.value === value) return true;
      try {
        // the line as the server holds it now, with only its value changed
        await patchEnvEntry(d().session, id, { value });
      } catch (e) {
        failed(e);
        return false;
      }
      if (!live()) return false;
      await d().reloadFile(found.view.file.id);
      return true;
    },
    renameKey: async (id, key) => {
      const found = entry(id);
      if (!found || found.entry.type !== 'entry') return { kind: 'failed' };
      if (key === found.entry.key) return { kind: 'ok' };
      if (!validKey(key)) return { kind: 'invalid' };
      const fileId = found.view.file.id;
      try {
        // the file as the server holds it now: a key added elsewhere in the meantime still counts
        const same = twin({ entries: await listEnvEntries(d().session, fileId) }, key, id);
        if (same) return { kind: 'duplicate', id: same.id };
        await patchEnvEntry(d().session, id, { key });
      } catch (e) {
        return failed(e);
      }
      if (!live()) return { kind: 'failed' };
      await d().reloadFile(fileId);
      return { kind: 'ok' };
    },
    addKey: async (fileId, key, value) => {
      const found = file(fileId);
      if (!found) return { kind: 'failed' };
      if (!validKey(key)) return { kind: 'invalid' };
      const same = twin(found.view, key);
      if (same) return { kind: 'duplicate', id: same.id };
      try {
        await addEnvEntry(d().session, fileId, {
          type: 'entry',
          key,
          value,
          quote: '',
          exported: false,
        });
      } catch (e) {
        return failed(e);
      }
      if (!live()) return { kind: 'failed' };
      await d().reloadFile(fileId);
      return { kind: 'ok' };
    },
    remove: (id) => {
      const found = entry(id);
      if (!found || found.entry.type !== 'entry') return;
      const gone: Removed = {
        fileId: found.view.file.id,
        line: lineOf(found.entry),
        pos: found.entry.pos,
      };
      void deleteEnvEntry(id).then(
        async () => {
          if (!live()) return;
          const token = holdUndo(gone);
          await d().reloadFile(gone.fileId);
          toast('Key removed', {
            seconds: UNDO_SECONDS,
            undo: () => {
              const back = takeUndo<Removed>(token);
              if (!back || !live()) return;
              void restoreEnvEntry(d().session, back.fileId, back.line, back.pos).then(
                () => d().reloadFile(back.fileId),
                () => toast(SERVER),
              );
            },
          });
        },
        () => live() && toast(SERVER),
      );
    },
  };
}
