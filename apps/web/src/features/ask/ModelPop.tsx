import { aiSaveSettings } from '@cache/core';
import { invalidateDefaults } from './chatSettings';
import { toast } from '../../lib/toast';
import '../../styles.vault.pop.css';
import '../../styles.ask.pop.css';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { PopShell } from '../vault/PopShell';
import { ScopeSeg } from '../workspaces/ScopeSeg';
import { useSearchScope } from '../workspaces/searchScope';
import type { VaultPopState } from '../vault/vaultPopStore';
import type { ChatSettings } from './chatSettings';
import { ModelList } from './ModelList';
import { clampContext, selectModel } from './modelLimits';
import { useLocalAi } from './localAi';
import { ModelSettings } from './ModelSettings';
import { PullRow } from './PullRow';
import { saveToolDefaults } from './toolServers';
import { ToolSwitches } from './ToolSwitches';
import { WebRow } from './WebRow';
import { useModels } from './useModels';
import { usePullView } from './usePull';

interface Props {
  pop: VaultPopState;
  value: ChatSettings;
  onChange: (next: ChatSettings) => void;
  offline: boolean;
}

/** Placement guess: the list fills in after the popover opens. */
const MIN_HEIGHT = 340;

/** Model, context and reasoning for this chat; grows from the model chip. */
export function ModelPop({ pop, value, onChange, offline }: Props) {
  const scope = useSearchScope();
  const server = useModels(offline);
  const pull = usePullView();
  // the server is away and this computer's Ollama is ready: its models, and no web or tools
  const ai = useLocalAi(offline, value.localModel);
  const models = ai.local ? ai.infos : server.models;
  const selected = ai.local ? (ai.model ?? '') : value.model;
  const info = models.find((m) => m.name === selected);
  const shown = ai.local ? { ...value, contextK: clampContext(value.contextK, info) } : value;
  const pick = (name: string) => {
    if (!ai.local) return onChange(selectModel(value, name, models));
    // applies to this chat only; the device's model changes in Settings, the server's model stays
    onChange({
      ...value,
      localModel: name,
      contextK: clampContext(
        value.contextK,
        models.find((m) => m.name === name),
      ),
    });
  };

  const makeDefault = () =>
    Promise.all([
      aiSaveSettings({ chatModel: value.model, contextK: value.contextK, web: value.web }),
      saveToolDefaults(value.tools),
    ]).then(
      () => {
        invalidateDefaults();
        toast('Saved as default for new chats');
      },
      (e: unknown) => toastSaveFailure(failKind(e)),
    );

  return (
    <PopShell
      pop={pop}
      label="Model for this chat"
      className={ai.local ? 'pop-model local' : 'pop-model'}
      minHeight={MIN_HEIGHT}
    >
      <p className="label pop-label">{ai.local ? 'On this computer' : 'Model'}</p>
      <div className="pop-list" role="radiogroup" aria-label="Model">
        <ModelList models={models} selected={selected} onPick={pick} />
        {!ai.local && <PullRow view={pull} offline={offline} />}
      </div>
      <div className="pop-sep" />
      {(scope.multi || scope.inFolder) && (
        <div className="pop-set">
          <span className="grow">Search in</span>
          <ScopeSeg choice={scope.choice} onPick={scope.set} inFolder={scope.inFolder} />
        </div>
      )}
      <ModelSettings value={shown} info={info} onChange={onChange} />
      <WebRow value={value} onChange={onChange} needsServer={ai.local} />
      <ToolSwitches value={value} info={info} onChange={onChange} needsServer={ai.local} />
      <div className="pop-foot">
        <span className="s">Applies to this chat</span>
        <span className="grow" />
        <button
          className="pill ghost"
          type="button"
          disabled={ai.local}
          onClick={() => void makeDefault()}
        >
          Make default
        </button>
      </div>
    </PopShell>
  );
}
