import { clearsIn, copySecret } from '../../lib/clipboard';
import { toast } from '../../lib/toast';

/**
 * A password held by a popover (generated or old) goes to the clipboard like any secret: wiped
 * after the time set for this device. Resolves false when the browser refused.
 */
export async function copyPasswordValue(password: string): Promise<boolean> {
  const ok = await copySecret(password, `Password copied · ${clearsIn()}`);
  if (!ok) toast('Allow clipboard access to copy');
  return ok;
}
