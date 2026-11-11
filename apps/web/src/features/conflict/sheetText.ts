import { deriveTitle, type SyncTable } from '@cache/core';
import { noteLabel } from '../notes/noteText';

export const THIS_COMPUTER = 'This computer';
export const splitTitle = 'Edited in two places';

/** The other device as a column head: capitalised, or the drawn fallback. */
export const whoLabel = (name: string | null): string =>
  name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Other device';

const otherName = (name: string | null): string => name ?? 'the other device';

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
export const keepSelectedLabel = 'Keep selected';

export const keptMineToast = "Kept this computer's version";
export const keptOtherToast = (name: string | null): string => `Kept ${otherName(name)}'s version`;
export const mergedToast = 'Merged both';
export const pickedToast = 'Kept your picks';

/** The primary button and its toast: both changes while every pick is in, else the picks. */
export const primaryText = (all: boolean): { label: string; toast: string } =>
  all
    ? { label: keepBothLabel, toast: mergedToast }
    : { label: keepSelectedLabel, toast: pickedToast };

/** The item's name as the app shows it elsewhere: a note without a title by its first words. */
export function itemTitle(table: SyncTable, body: string, rowTitle: string): string {
  if (table === 'notes') return noteLabel(body) || rowTitle || 'Note';
  return rowTitle || deriveTitle(body) || 'Doc';
}
