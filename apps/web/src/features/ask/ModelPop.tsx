import { aiSaveSettings } from '@cache/core';
import { invalidateDefaults } from './chatSettings';
import { toast } from '../../lib/toast';
import '../../styles.vault.pop.css';
import '../../styles.ask.pop.css';
import { failKind, toastSaveFailure } from '../notes/saveToast';
import { PopShell } from '../vault/PopShell';
import type { VaultPopState } from '../vault/vaultPopStore';
import type { ChatSettings } from './chatSettings';
import { ModelList } from './ModelList';
import { selectModel } from './modelLimits';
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
  const { models } = useModels(offline);
  const pull = usePullView();
  const info = models.find((m) => m.name === value.model);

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
    <PopShell pop={pop} label="Model for this chat" className="pop-model" minHeight={MIN_HEIGHT}>
      <p className="label pop-label">Model</p>
      <div className="pop-list" role="radiogroup" aria-label="Model">
        <ModelList
          models={models}
          selected={value.model}
          onPick={(name) => onChange(selectModel(value, name, models))}
        />
        <PullRow view={pull} offline={offline} />
      </div>
      <div className="pop-sep" />
      <ModelSettings value={value} info={info} onChange={onChange} />
      <WebRow value={value} onChange={onChange} />
      <ToolSwitches value={value} info={info} onChange={onChange} />
      <div className="pop-foot">
        <span className="s">Applies to this chat</span>
        <span className="grow" />
        <button className="pill ghost" type="button" onClick={() => void makeDefault()}>
          Make default
        </button>
      </div>
    </PopShell>
  );
}
