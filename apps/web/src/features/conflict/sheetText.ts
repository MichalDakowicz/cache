import { deriveTitle, type SyncTable } from '@cache/core';
import { noteLabel } from '../notes/noteText';

export const THIS_COMPUTER = 'This computer';

/** The other device as a `.d-who` label: capitalised, or the drawn fallback. */
export const whoLabel = (name: string | null): string =>
  name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Other device';

const otherName = (name: string | null): string => name ?? 'the other device';

export const sheetHeading = (title: string): string => `${title} was edited in two places`;

/**
 * Who was offline, so the drawn sentence stays true both ways: this computer when its edit was
 * made offline, otherwise the other device.
 */
export function sheetSub(name: string | null, mineOffline: boolean): string {
  const other = otherName(name);
  const offline = mineOffline ? 'this computer' : other;
  return `This computer and ${other} both changed it while ${offline} was offline. Nothing is lost until you choose.`;
}

export const keepMineLabel = "Keep this computer's";
export const keepOtherLabel = (name: string | null): string => `Keep ${otherName(name)}'s`;
export const keepBothLabel = 'Keep both changes';

export const keptMineToast = "Kept this computer's version";
export const keptOtherToast = (name: string | null): string => `Kept ${otherName(name)}'s version`;
export const mergedToast = 'Merged both';

/** The item's name as the app shows it elsewhere: a note without a title by its first words. */
export function itemTitle(table: SyncTable, body: string, rowTitle: string): string {
  if (table === 'notes') return noteLabel(body) || rowTitle || 'Note';
  return rowTitle || deriveTitle(body) || 'Doc';
}
