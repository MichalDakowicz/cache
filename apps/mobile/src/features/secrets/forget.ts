import { onLeaveOpen } from '../lock/lockStore';
import { onForget } from '../sync/forgetHooks';
import { forgetKey } from './keyKeeper';
import { lockSecrets } from './session';

/** For a session that ended or a device that was removed: nothing of the key stays. */
export function forgetSecrets(): void {
  lockSecrets();
  void forgetKey().catch(() => {});
}

// an app lock only locks; a wiped copy takes the kept key with it
onLeaveOpen(lockSecrets);
onForget(forgetSecrets);
