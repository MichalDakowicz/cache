import type { ChatModelInfo } from '@cache/core';
import { Switch } from '../../ui/Switch';
import type { ChatSettings } from './chatSettings';
import { modelCanUseTools, switchDisabled, toggleTool } from './toolText';
import { useToolStatus } from './useToolServers';

interface Props {
  value: ChatSettings;
  info: ChatModelInfo | undefined;
  onChange: (next: ChatSettings) => void;
  /** Answering on this computer: tools need the server, so the rows are dimmed. */
  needsServer?: boolean;
}

/** The Tools block of the model popover: one switch per saved MCP server. */
export function ToolSwitches({ value, info, onChange, needsServer = false }: Props) {
  const { servers, reachable } = useToolStatus();
  const canUse = modelCanUseTools(info) && !needsServer;
  if (!servers.length) return null;
  return (
    <>
      <div className="pop-sep" />
      <div className={canUse ? undefined : 'no-tools'}>
        <p className="label pop-label">
          Tools <span className="s">MCP</span>
        </p>
        {!canUse && (
          <p className="s tools-note">
            {needsServer ? 'Needs your server' : "This model can't use tools."}
          </p>
        )}
        {servers.map((s) => {
          const away = reachable(s.id) === false;
          return (
            <div key={s.id} className={away ? 'pop-set off' : 'pop-set'}>
              <span className="grow mono">
                {s.name}{' '}
                <span className="s">
                  ·{' '}
                  {away
                    ? 'not reachable'
                    : `${s.tools.length} ${s.tools.length === 1 ? 'tool' : 'tools'}`}
                </span>
              </span>
              <Switch
                label={s.name}
                on={value.tools.includes(s.id)}
                disabled={switchDisabled(canUse, away, value.tools.includes(s.id))}
                onToggle={() => onChange({ ...value, tools: toggleTool(value.tools, s.id) })}
              />
            </div>
          );
        })}
      </div>
    </>
  );
}
