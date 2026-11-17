import { plural } from '@cache/core';
import { DISCONNECT_HINT } from './connectionText';

/** "2 edits haven't synced", "1 edit hasn't synced". */
export const disconnectHeading = (edits: number): string =>
  `${plural(edits, 'edit')} ${edits === 1 ? "hasn't" : "haven't"} synced`;

export const DISCONNECT_LINE = 'Disconnecting removes them from this phone.';
export const COPY_TEXT_LABEL = 'Copy text';

/** What the Disconnect row says: how many edits would be lost, or what it does. */
export const disconnectHint = (waiting: number): string =>
  waiting > 0 ? `${plural(waiting, 'edit')} waiting to sync` : DISCONNECT_HINT;
