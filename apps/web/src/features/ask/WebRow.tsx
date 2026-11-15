import { GenSwitchRow } from '../vault/GenSwitchRow';
import type { ChatSettings } from './chatSettings';
import { useWebReady, webSwitchDisabled } from './chatSettings';

interface Props {
  value: ChatSettings;
  onChange: (next: ChatSettings) => void;
  /** Answering on this computer: the web needs the server, so the row is dimmed. */
  needsServer?: boolean;
}

/** Web access for this chat; dim and not clickable while the server has no SearXNG to use, unless it is on (so it can be turned off). */
export function WebRow({ value, onChange, needsServer = false }: Props) {
  const ready = useWebReady();
  return (
    <GenSwitchRow
      label="Web access"
      hint={needsServer ? 'Needs your server' : 'via SearXNG'}
      on={value.web}
      disabled={needsServer || webSwitchDisabled(ready, value.web)}
      onToggle={() => onChange({ ...value, web: !value.web })}
    />
  );
}
