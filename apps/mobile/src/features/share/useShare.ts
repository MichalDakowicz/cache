import { useEffect, useRef, useState } from 'react';
import { processColor } from 'react-native';
import { LocalError, randomUuid, sniffContainer } from '@cache/core';
import { shareIn } from '../../../modules/share-in';
import { shareNotePlace } from '../../lib/shareText';
import { useStore } from '../../lib/store';
import { deleteCacheFile } from '../../native/cacheDir';
import { openStagedBlobs, stagedUri } from '../../native/imageBlobs';
import { readBytes, readHead } from '../../native/readFile';
import { space, useTheme } from '../../theme/theme';
import { toast } from '../../ui/Toast';
import { NOT_SAVED, prepareImages, REFUSED } from '../images/addImages';
import { dropPreview, stagePreview } from '../images/previews';
import { createStagedImages, holdStaged, releaseStaged } from '../images/stagedImages';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { storeStaged } from '../notes/storeStaged';
import { onForget } from '../sync/forgetHooks';
import { isStoreDurable } from '../sync/openStore';
import { getSyncEngine, sessionGuard } from '../sync/syncInstance';
import { createRow } from '../sync/writes';
import { createShareController, type Refusal } from './shareController';

const MESSAGES: Record<Refusal, string> = { ...REFUSED, 'not-saved': NOT_SAVED };

function typeOf(uri: string): string {
  try {
    const container = sniffContainer(readHead(uri, 64));
    return container ? `image/${container}` : '';
  } catch {
    return '';
  }
}

async function createNote(body: string, id: string): Promise<void> {
  const engine = await getSyncEngine();
  // a copy that lives in memory would lose the note with the process: keep the card
  if (!isStoreDurable()) throw new LocalError(new Error('Copy not durable'));
  const place = shareNotePlace(await engine.rows('workspaces'));
  await createRow('notes', { body, ...place }, id);
}

/** The share card's state and actions. It lives above the lock, so a lock keeps what was shared. */
export function useShare(open: boolean) {
  const { c } = useTheme();
  // the toast left over the sending app, in the colours of the moment it is left
  const leaveWith = useRef<(text: string) => Promise<void>>(() => Promise.resolve());
  leaveWith.current = (text) =>
    shareIn.closeWithToast(text, {
      panel: processColor(c.panel) as number,
      line: processColor(c.lineHi) as number,
      text: processColor(c.text) as number,
      bottom: space.s7,
    });

  const [card] = useState(() => {
    const files = createStagedImages(openStagedBlobs());
    return createShareController({
      newId: randomUuid,
      hold: holdStaged,
      release: releaseStaged,
      copy: (address, max) => shareIn.copy(address, max),
      typeOf,
      prepare: async (src, refused) =>
        (
          await prepareImages([src], (text) =>
            refused(text === REFUSED['too-big'] ? 'too-big' : 'unsupported'),
          )
        )[0] ?? null,
      read: readBytes,
      put: files.put,
      discard: files.discard,
      preview: (id) => stagePreview(id, stagedUri(id)),
      dropPreview,
      deleteFile: deleteCacheFile,
      session: sessionGuard,
      say: (why) => toast(MESSAGES[why]),
      close: (why) => void leaveWith.current(MESSAGES[why]),
      createNote,
      handOver: (note, records) =>
        storeStaged(files, note, { ids: records.map((r) => r.id), files: records }),
      saveFailed: (e) => toastSaveFailure(failKind(e)),
    });
  });

  useEffect(() => card.setOpen(open), [card, open]);

  useEffect(() => {
    const read = () => {
      const payload = shareIn.take();
      if (payload) card.arrive(payload);
    };
    read();
    const sub = shareIn.addListener('onShare', read);
    const forgotten = onForget(card.dispose);
    return () => {
      sub.remove();
      forgotten();
      card.dispose();
    };
  }, [card]);

  return {
    ...useStore(card.view),
    change: card.type,
    save: card.save,
    discard: card.dispose,
    leaveWithToast: (text: string) => leaveWith.current(text),
  };
}
