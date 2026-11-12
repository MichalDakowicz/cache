import { GenSwitchRow } from '../vault/GenSwitchRow';
import type { ChatSettings } from './chatSettings';
import { useWebReady, webSwitchDisabled } from './chatSettings';

interface Props {
  value: ChatSettings;
  onChange: (next: ChatSettings) => void;
}

/** Web access for this chat; dim and not clickable while the server has no SearXNG to use, unless it is on (so it can be turned off). */
export function WebRow({ value, onChange }: Props) {
  const ready = useWebReady();
  return (
    <GenSwitchRow
      label="Web access"
      hint="via SearXNG"
      on={value.web}
      disabled={webSwitchDisabled(ready, value.web)}
      onToggle={() => onChange({ ...value, web: !value.web })}
    />
  );
}
