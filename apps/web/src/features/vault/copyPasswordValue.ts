import { copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';

/**
 * A password held by a popover (generated or old) goes to the clipboard like any secret: wiped
 * in 30 s. Resolves false when the browser refused.
 */
export async function copyPasswordValue(password: string): Promise<boolean> {
  const ok = await copySecret(password, 'Password copied · clears in 30 s');
  if (!ok) toast('Allow clipboard access to copy');
  return ok;
}
