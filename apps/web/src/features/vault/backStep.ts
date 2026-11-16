import { current, type NavLog } from '../../lib/navLog';

/**
 * Where "Back" from an open login or env file goes on a phone: one step back when that lands on
 * the section's list (the browser's Back does the same, so the two never disagree), otherwise
 * the list itself. Nothing when the list is already showing.
 */
export function paneBackStep(log: NavLog, listHash: string): 'back' | 'list' | null {
  if (current(log) === listHash) return null;
  return log.i > 0 && log.stack[log.i - 1] === listHash ? 'back' : 'list';
}
