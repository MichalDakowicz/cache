/** The id in the address while a new login's form is open on a phone: the form gets its own history entry. */
export const NEW_LOGIN_ID = 'new';

/** What the address says while a new form is open: a phone writes it down, a wider screen leaves it as it was. */
export const newFormAddress = (phone: boolean): string | null => (phone ? NEW_LOGIN_ID : null);

/**
 * Whether an open form stays open for this address. A form for a saved login stays while the address
 * names it; a new one stays while the address is where it opened, so any other move leaves its draft behind.
 */
export function keepsDraft(
  formId: string | null,
  routeId: string | null,
  newAddress: string | null,
): boolean {
  return formId === null ? routeId === newAddress : formId === routeId;
}

/** A phone's address says "new form" but no form is open (it was cancelled, saved or reloaded): leave it. */
export const staleNewAddress = (routeId: string | null, formOpen: boolean, phone: boolean) =>
  phone && routeId === NEW_LOGIN_ID && !formOpen;
