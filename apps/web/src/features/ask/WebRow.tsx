import { GenSwitchRow } from '../vault/GenSwitchRow';
import type { ChatSettings } from './chatSettings';
import { useWebReady } from './chatSettings';

interface Props {
  value: ChatSettings;
  onChange: (next: ChatSettings) => void;
}

/** Web access for this chat; dim and not clickable while the server has no SearXNG to use. */
export function WebRow({ value, onChange }: Props) {
  const ready = useWebReady();
  return (
    <GenSwitchRow
      label="Web access"
      hint="via SearXNG"
      on={value.web}
      disabled={!ready}
      onToggle={() => onChange({ ...value, web: !value.web })}
    />
  );
}
