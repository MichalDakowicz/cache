export function serverHost(address: string): string {
  const typed = address.trim();
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`).host;
  } catch {
    return typed;
  }
}
