import { useState } from 'react';
import { setOnDefault, type McpServer } from '@cache/core';
import { Icon } from '../../ui/Icon';
import { Switch } from '../../ui/Switch';
import { invalidateDefaults } from '../ask/chatSettings';
import { patchServer } from '../ask/toolServers';
import { CLOSE_MS, calm } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { serverHint } from './mcpText';
import { ServerToolsSheet } from './ServerToolsSheet';

interface Props {
  server: McpServer;
  /** undefined: not probed yet, or skipped because its token needs open secrets. */
  reachable: boolean | undefined;
}

/** One saved server: status, "On for new chats", and the ⋯ that opens its tools. */
export function ToolServerRow({ server, reachable }: Props) {
  const [open, setOpen] = useState(false);
  const { shown, closing } = usePresence(open ? true : null, calm() ? 0 : CLOSE_MS);

  const toggle = () => {
    const on = !server.onDefault;
    patchServer(server.id, { onDefault: on });
    setOnDefault(server.id, on).then(invalidateDefaults, (e: unknown) => {
      patchServer(server.id, { onDefault: !on });
      toastSaveFailure(failKind(e));
    });
  };

  return (
    <div className="set">
      <div className="grow">
        <p className="t mono tools-name">{server.name}</p>
        <p className="s">{serverHint(server)}</p>
      </div>
      {reachable !== undefined && (
        <span className={reachable ? 'status' : 'status off'}>
          {reachable ? 'Connected' : 'Not reachable'}
        </span>
      )}
      <Switch label="On for new chats" on={server.onDefault} onToggle={toggle} />
      <button
        className="icon-btn sm"
        type="button"
        title="More"
        aria-label={`${server.name} tools`}
        onClick={() => setOpen(true)}
      >
        <Icon name="more" />
      </button>
      {shown && (
        <ServerToolsSheet server={server} closing={closing} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
