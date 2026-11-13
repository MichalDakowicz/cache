import { useEffect } from 'react';
import { removeServer, setOverride, type McpServer } from '@cache/core';
import { Scroller } from '../../ui/Scroller';
import { SheetFrame } from '../conflict/SheetFrame';
import { useSecretsSession } from '../lock/secretsSession';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { knownServers, patchServer, probeOne, setServers } from '../ask/toolServers';
import { useReach } from '../ask/useToolServers';
import { toolMode } from './mcpText';

interface Props {
  server: McpServer;
  closing: boolean;
  onClose: () => void;
}

/** The server's tools, each with what happens before it runs. Changes save at once. */
export function ServerToolsSheet({ server, closing, onClose }: Props) {
  const session = useSecretsSession();
  const status = useReach()(server.id);

  // the cached list shows meanwhile; a fresh one replaces it
  useEffect(() => {
    void probeOne(server, session);
    // once per opening: the list refreshing must not probe again
  }, []);

  const choose = (tool: string, mode: 'ask' | 'auto') => {
    const before = server.overrides;
    patchServer(server.id, { overrides: { ...before, [tool]: mode } });
    setOverride(server.id, tool, mode).catch((e: unknown) => {
      patchServer(server.id, { overrides: before });
      toastSaveFailure(failKind(e));
    });
  };

  const remove = () => {
    removeServer(server.id).then(
      () => {
        onClose();
        setServers((knownServers() ?? []).filter((s) => s.id !== server.id));
      },
      (e: unknown) => toastSaveFailure(failKind(e)),
    );
  };

  return (
    <SheetFrame label="Server tools" closing={closing} onDismiss={onClose}>
      <div className="tools-sheet">
        <h2 className="mono">{server.name}</h2>
        <p className="s mono tools-url">{server.url}</p>
        {status !== undefined && (
          <p className={status ? 'status' : 'status off'}>
            {status ? 'Connected' : 'Not reachable'}
          </p>
        )}
        <p className="s dim tools-intro">
          Read-only tools run without asking. You can change any of them.
        </p>
        <Scroller hostClassName="tool-host" className="tool-list">
          {server.tools.map((t) => {
            const mode = toolMode(t, server.overrides);
            return (
              <div className="tool-row" key={t.name}>
                <div className="grow">
                  <p className="t mono">{t.name}</p>
                  <p className="s">{t.description}</p>
                </div>
                <div className="seg sm" role="group" aria-label={`${t.name} before it runs`}>
                  <button
                    type="button"
                    aria-pressed={mode === 'ask'}
                    onClick={() => choose(t.name, 'ask')}
                  >
                    Ask first
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === 'auto'}
                    onClick={() => choose(t.name, 'auto')}
                  >
                    Don&apos;t ask
                  </button>
                </div>
              </div>
            );
          })}
        </Scroller>
        <div className="sheet-foot">
          <button className="pill ghost warn" type="button" onClick={remove}>
            Remove server
          </button>
          <span className="grow" />
          <button className="pill primary" type="button" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </SheetFrame>
  );
}
