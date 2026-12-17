import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { backTarget, upFrom } from '../../lib/folderUp';
import { isOpen } from '../lock/lockStore';
import { nav } from '../notes/noteNav';
import { useCurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { memory } from '../workspaces/workspaceMemory';

/**
 * Android Back inside a folder goes up one level; at the workspace top it passes, so what Back did
 * before stays. The listener is added once, when Notes mounts, and RN asks the newest first: an
 * open note or doc, Search, Settings, the capture bar and the lock screen all add theirs later and
 * answer before this one. It is never added again, which would put it in front of them.
 */
export function useFolderBack(): void {
  const { folder, folders } = useCurrentWorkspace();
  const up = useRef<string | null | undefined>(undefined);
  up.current = upFrom(folder, folders);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // behind the lock Back is the lock screen's; an open capture bar (also one restored from a
      // draft) closes first, whatever order the two listeners were added in
      const to = backTarget(up.current, { unlocked: isOpen(), capturing: nav.get().capturing });
      if (to === undefined) return false;
      memory.rememberFolder(to);
      return true;
    });
    return () => sub.remove();
  }, []);
}
