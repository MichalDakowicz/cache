import { plural } from '../sync/dotState';

/** "2 edits haven't synced", "1 edit hasn't synced". */
export const disconnectHeading = (edits: number): string =>
  `${plural(edits, 'edit')} ${edits === 1 ? "hasn't" : "haven't"} synced`;

export const disconnectLine = 'Disconnecting removes them from this computer.';
export const copyTextLabel = 'Copy text';
