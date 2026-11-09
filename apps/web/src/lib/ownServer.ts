export function ownServerAddress(loc: Pick<Location, 'protocol' | 'host'>): string {
  return loc.protocol === 'https:' ? loc.host : `${loc.protocol}//${loc.host}`;
}
