/** Written next to the server address; not secret. Tells whose copy the local copy is. */
export const OWNER_KEY = 'cache-owner-id';

/**
 * A kept copy, queue and drafts belong to one owner of one server. After a SUCCESSFUL sign-in to
 * another server, or as another owner at the same address, they must neither show nor be pushed.
 * Nothing is decided before the password was accepted, so a typo deletes nothing.
 */
export function shouldWipeOnSignIn(input: {
  previousServer: string | null;
  address: string;
  previousOwner: string | null;
  owner: string | null;
}): boolean {
  const { previousServer, address, previousOwner, owner } = input;
  if (previousServer !== null && previousServer !== address) return true;
  return previousOwner !== null && owner !== null && previousOwner !== owner;
}
