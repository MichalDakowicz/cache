/** The words of the conflict view, said for the device they are shown on. */
export interface ConflictText {
  /** The head of this device's column or section. */
  mineHead: string;
  /** The other device as a column head: capitalised, or the drawn fallback. */
  whoLabel: (name: string | null) => string;
  /** Only this device's own offline edit is claimed; the other device is never said to be offline. */
  sheetSub: (name: string | null, mineOffline: boolean) => string;
  keepMineLabel: string;
  keepOtherLabel: (name: string | null) => string;
  keptMineToast: string;
  keptOtherToast: (name: string | null) => string;
}

export const splitTitle = 'Edited in two places';
export const keepBothLabel = 'Keep both changes';
export const keepSelectedLabel = 'Keep selected';
export const mergedToast = 'Merged both';
export const pickedToast = 'Kept your picks';

/** The primary button: both changes while every box is where it started, else the picks. */
export const primaryText = (all: boolean): string => (all ? keepBothLabel : keepSelectedLabel);

const otherName = (name: string | null): string => name ?? 'the other device';

/** The conflict words for a computer (web, desktop) or a phone. */
export function conflictText(self: 'computer' | 'phone'): ConflictText {
  return {
    mineHead: `This ${self}`,
    whoLabel: (name) => (name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Other device'),
    sheetSub: (name, mineOffline) => {
      const clause = mineOffline ? ` while this ${self} was offline` : '';
      return `This ${self} and ${otherName(name)} both changed it${clause}. Nothing is lost until you choose.`;
    },
    keepMineLabel: `Keep this ${self}'s`,
    keepOtherLabel: (name) => `Keep ${otherName(name)}'s`,
    keptMineToast: `Kept this ${self}'s version`,
    keptOtherToast: (name) => `Kept ${otherName(name)}'s version`,
  };
}
