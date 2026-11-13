/** A typed token is encrypted with the open vault key, so locked secrets must be opened first. */
export const needsUnlock = (token: string, secretsOpen: boolean): boolean =>
  token.trim() !== '' && !secretsOpen;

/** What Connect does: ask to unlock first, or go straight to the probe. */
export const connectStep = (token: string, secretsOpen: boolean): 'unlock' | 'connect' =>
  needsUnlock(token, secretsOpen) ? 'unlock' : 'connect';

/** While the unlock is shown: connect the moment secrets open, otherwise keep waiting. */
export const unlockStep = (secretsOpen: boolean): 'connect' | 'wait' =>
  secretsOpen ? 'connect' : 'wait';
