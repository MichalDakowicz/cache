import { emitAppEvent, type AskContext } from '../../lib/appEvents';
import { navigate } from '../../lib/nav';
import { askHash } from './askRoute';

/** Opens the empty Ask with a doc or a selection as its context, whichever screen is showing. */
export function openAskAbout(about: AskContext): void {
  navigate(askHash.empty());
  requestAnimationFrame(() => requestAnimationFrame(() => emitAppEvent({ type: 'ask', about })));
}
