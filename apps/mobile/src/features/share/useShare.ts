import { useEffect } from 'react';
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
import { sessionStore } from '../connect/sessionStore';
import { noteTouch } from '../lock/activity';
import { lockStore } from '../lock/lockStore';
import { checkLock } from '../lock/useLock';
import { readShareDraft, writeShareDraft } from '../sync/drafts';
import { onForget } from '../sync/forgetHooks';
import { isStoreDurable } from '../sync/openStore';
import { getSyncEngine, sessionGuard } from '../sync/syncInstance';
import { createRow, readRow } from '../sync/writes';
import { createShareController, type Refusal } from './shareController';
import { createShareSeen } from './shareSeen';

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

type ToastLeave = (text: string) => void;
/** The toast left over the sending app, in the colours of the window that is up. */
let leaveWith: ToastLeave = () => undefined;
const shown = createShareSeen(sessionStore, lockStore);
let made: ReturnType<typeof createShareController> | null = null;

/** One for the app run: a window Android builds again finds its card, locked shares and all. */
function controller() {
  if (made) return made;
  const files = createStagedImages(openStagedBlobs());
  const card = createShareController({
    newId: randomUuid,
    hold: holdStaged,
    release: releaseStaged,
    copy: (address, max, ms) => shareIn.copy(address, max, ms),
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
    close: (why) => leaveWith(MESSAGES[why]),
    finish: () => shareIn.close(),
    seen: shown.seen,
    watch: shown.watch,
    createNote,
    noteExists: async (id) => (await readRow('notes', id)) !== null,
    handOver: (note, records) =>
      storeStaged(files, note, { ids: records.map((r) => r.id), files: records }),
    saveFailed: (e) => toastSaveFailure(failKind(e)),
    draft: { read: readShareDraft, write: writeShareDraft },
  });
  onForget(card.forget);
  return (made = card);
}

/** The share card's state and actions. It lives above the lock, so a lock keeps what was shared. */
export function useShare() {
  const { c } = useTheme();
  leaveWith = (text) =>
    shareIn.closeWithToast(text, {
      panel: processColor(c.panel) as number,
      line: processColor(c.lineHi) as number,
      text: processColor(c.text) as number,
      bottom: space.s7,
    });
  const card = controller();

  useEffect(() => {
    const gone = shown.windowUp();
    const read = () => {
      const payload = shareIn.take();
      if (!payload) return;
      // the lock is decided before the share is looked at
      if (sessionStore.get().status === 'connected') checkLock();
      card.arrive(payload);
    };
    read();
    const sub = shareIn.addListener('onShare', read);
    return () => {
      sub.remove();
      gone();
    };
  }, [card]);

  const state = useStore(card.view);
  return {
    ...state,
    change: (text: string) => {
      noteTouch();
      card.type(text);
    },
    save: card.save,
    discard: card.dispose,
    /** Whether the card of this round is still the one up. */
    current: (round: number) => card.view.get().round === round,
    leaveWithToast: (text: string) => leaveWith(text),
  };
}
