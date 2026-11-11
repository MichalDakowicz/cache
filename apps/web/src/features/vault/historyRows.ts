import type { PasswordVersion } from '@cache/core';
import { replacedLabel } from './vaultText';

export interface HistoryRow {
  id: string;
  password: string;
  /** `Replaced 3 months ago` */
  when: string;
}

/** Old passwords as lines, in the order the core gives them: newest first. */
export const historyRows = (versions: PasswordVersion[], now: number = Date.now()): HistoryRow[] =>
  versions.map((v) => ({ id: v.id, password: v.password, when: replacedLabel(v.replacedAt, now) }));

/** Which old password a button is for: "Show password replaced 3 months ago". */
export const lineLabel = (action: 'Show' | 'Hide' | 'Copy', when: string): string =>
  `${action} password ${when.charAt(0).toLowerCase()}${when.slice(1)}`;
