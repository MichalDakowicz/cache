import { useToolStatus } from '../ask/useToolServers';
import { AddServerRow } from './AddServerRow';
import { ToolServerRow } from './ToolServerRow';

/** Settings → Tools (MCP): the servers the AI may call and which are on for new chats. */
export function ToolsSection() {
  const { servers, reachable } = useToolStatus();
  return (
    <div className="set-group">
      <h2>Tools (MCP)</h2>
      <p className="s dim tools-intro">
        Servers the AI may call. Off by default per chat unless you turn them on here.
      </p>
      {servers.map((s) => (
        <ToolServerRow key={s.id} server={s} reachable={reachable(s.id)} />
      ))}
      <AddServerRow />
    </div>
  );
}
