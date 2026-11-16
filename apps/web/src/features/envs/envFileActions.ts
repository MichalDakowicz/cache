import {
  createEnvFile,
  createEnvProject,
  exportDotenv,
  importDotenv,
  renameEnvFile,
  renameEnvProject,
  restoreEnvFile,
  restoreEnvProject,
  trashEnvFile,
  trashEnvProject,
} from '@cache/core';
import { clearsIn, copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';
import { refused, SERVER, UNDO_SECONDS, type EnvScope } from './envDeps';
import { downloadText } from './envDownload';
import { flatFiles, groupsOf } from './envTree';

export interface FileActions {
  /**
   * A project with an empty .env, or with `text` as its file (named `fileName`, .env by default);
   * opens that file.
   */
  createProject: (name: string, text?: string, fileName?: string) => Promise<boolean>;
  /** An empty file in a project; an existing name opens that file instead. */
  createFile: (projectId: string, name: string) => Promise<boolean>;
  renameFile: (id: string, name: string) => Promise<boolean>;
  renameProject: (id: string, name: string) => Promise<boolean>;
  trashFile: (id: string) => void;
  trashProject: (id: string) => void;
  copyFile: (id: string) => void;
  saveToDisk: (id: string) => void;
}

export function buildFileActions(scope: EnvScope): FileActions {
  const { d, live, file } = scope;

  /** Where the selection goes when files leave the list: the next one, else the previous. */
  const neighbour = (leaving: Set<string>, from: string) => {
    const all = flatFiles(groupsOf(d().tree)).map((f) => f.id);
    const at = all.indexOf(from);
    const rest = all.filter((id) => !leaving.has(id));
    return rest.find((id) => all.indexOf(id) > at) ?? rest.at(-1) ?? null;
  };

  const trashed =
    (leaving: Set<string>, openId: string | undefined, restore: () => Promise<void>) =>
    async () => {
      if (!live()) return;
      await d().reload();
      toast('Moved to trash · 30 days to undo', {
        seconds: UNDO_SECONDS,
        undo: () => {
          void restore().then(
            async () => {
              if (!live()) return;
              await d().reload();
              if (openId && leaving.has(openId)) d().select(openId);
            },
            () => toast(SERVER),
          );
        },
      });
    };

  const rename = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch {
      if (live()) toast(SERVER);
      return false;
    }
    if (!live()) return false;
    await d().reload();
    return true;
  };

  return {
    createProject: async (name, text, fileName) => {
      const clean = name.trim();
      if (!clean || !live()) return false;
      try {
        const { file: created } = await createEnvProject(d().session, clean);
        if (fileName && fileName !== created.name) {
          await renameEnvFile(d().session, created.id, fileName);
        }
        if (text) await importDotenv(d().session, created.id, text);
        if (!live()) return false;
        await d().reload();
        d().select(created.id);
        return true;
      } catch {
        if (live()) toast(SERVER);
        return false;
      }
    },
    createFile: async (projectId, name) => {
      const clean = name.trim();
      const project = live() ? d().tree.find((p) => p.project.id === projectId) : undefined;
      if (!clean || !project) return false;
      const same = project.files.find((f) => f.file.name === clean);
      if (same) {
        d().select(same.file.id);
        return true;
      }
      try {
        const created = await createEnvFile(d().session, projectId, clean);
        if (!live()) return false;
        await d().reload();
        d().select(created.id);
        return true;
      } catch {
        if (live()) toast(SERVER);
        return false;
      }
    },
    renameFile: (id, name) => {
      const clean = name.trim();
      const found = file(id);
      if (!clean || !found) return Promise.resolve(false);
      if (clean === found.view.file.name) return Promise.resolve(true);
      const project = d().tree.find((p) => p.project.id === found.project.id);
      // a second file with the same name in the project: refused, the field stays open
      if (project?.files.some((f) => f.file.id !== id && f.file.name === clean)) {
        return Promise.resolve(false);
      }
      return rename(() => renameEnvFile(d().session, id, clean));
    },
    renameProject: (id, name) => {
      const clean = name.trim();
      const project = live() ? d().tree.find((p) => p.project.id === id) : undefined;
      if (!clean || !project) return Promise.resolve(false);
      if (clean === project.project.name) return Promise.resolve(true);
      if (d().tree.some((p) => p.project.id !== id && p.project.name === clean)) {
        return Promise.resolve(false);
      }
      return rename(() => renameEnvProject(d().session, id, clean));
    },
    trashFile: (id) => {
      if (!file(id)) return;
      const leaving = new Set([id]);
      (d().leave ?? d().select)(neighbour(leaving, id));
      void trashEnvFile(id).then(
        trashed(leaving, id, () => restoreEnvFile(id)),
        () => {
          if (!live()) return;
          toast(SERVER);
          d().select(id);
        },
      );
    },
    trashProject: (id) => {
      const project = live() ? d().tree.find((p) => p.project.id === id) : undefined;
      if (!project) return;
      const leaving = new Set(project.files.map((f) => f.file.id));
      const first = project.files[0]?.file.id;
      (d().leave ?? d().select)(first ? neighbour(leaving, first) : null);
      void trashEnvProject(id).then(
        trashed(leaving, first, () => restoreEnvProject(id)),
        () => {
          if (!live()) return;
          toast(SERVER);
          if (first) d().select(first);
        },
      );
    },
    copyFile: (id) => {
      if (!file(id)) return;
      void exportDotenv(d().session, id).then(
        (text) => {
          if (!live()) return;
          void copySecret(text, `Copied as a .env file · ${clearsIn()}`).then(
            (ok) => !ok && refused(),
          );
        },
        () => live() && toast(SERVER),
      );
    },
    saveToDisk: (id) => {
      const found = file(id);
      if (!found) return;
      const name = found.view.file.name;
      void exportDotenv(d().session, id).then(
        (text) => live() && downloadText(name, text),
        () => live() && toast(SERVER),
      );
    },
  };
}
