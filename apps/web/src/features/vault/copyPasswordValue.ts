import { copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';

/** A password held by a popover (generated or old) goes to the clipboard like any secret: wiped in 30 s. */
export function copyPasswordValue(password: string): void {
  void copySecret(password, 'Password copied · clears in 30 s').then(
    (ok) => !ok && toast('Allow clipboard access to copy'),
  );
}
