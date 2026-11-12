import type { ContextK } from '@cache/core';
import { Switch } from '../../ui/Switch';
import { AiSelect } from './AiSelect';
import {
  contextLabel,
  contextOptions,
  ollamaLabel,
  searchHint,
  showWebRow,
  withCurrent,
} from './aiText';
import { Row } from './Row';
import { useAiStatus } from './useAiStatus';

const named = (name: string) => ({ value: name, label: name });

/** An empty hint still holds its line, so a row does not grow when the answer arrives. */
const keepLine = (text: string): string => text || '\u00a0';

export function AiSection() {
  const { status, failed, away, indexing, save } = useAiStatus();
  const settings = status?.settings;
  const model = status?.chatModels.find((m) => m.name === settings?.chatModel);
  const chatNames = settings
    ? withCurrent(
        (status?.chatModels ?? []).map((m) => m.name),
        settings.chatModel,
      )
    : [];
  const embedNames = settings
    ? withCurrent(
        (status?.embedModels ?? []).filter((m) => m.dims === 768).map((m) => m.name),
        settings.searchModel,
      )
    : [];
  const off = away || !status;
  const web = status?.web;

  return (
    <div className="set-group">
      <h2>AI</h2>
      <Row title="Ollama" hint={<span className="mono">{keepLine(status?.address ?? '')}</span>}>
        {(status || failed) && (
          <span className={away ? 'status off' : 'status'}>{ollamaLabel(!away)}</span>
        )}
      </Row>
      <Row
        title="Default model"
        hint="Each chat can switch model, context, reasoning and tools from the model chip."
      >
        <AiSelect
          label="Default model"
          value={settings?.chatModel ?? ''}
          options={chatNames.map(named)}
          disabled={off}
          onChange={(chatModel) => void save({ chatModel })}
        />
      </Row>
      <Row title="Default context">
        <AiSelect
          label="Default context"
          value={settings ? String(settings.contextK) : ''}
          options={
            settings
              ? contextOptions(settings.contextK, model?.contextLength).map((k) => ({
                  value: String(k),
                  label: contextLabel(k),
                }))
              : []
          }
          disabled={off}
          onChange={(k) => void save({ contextK: Number(k) as ContextK })}
        />
      </Row>
      <Row title="Search model" hint={keepLine(status ? searchHint(indexing, status.index) : '')}>
        <AiSelect
          label="Search model"
          value={settings?.searchModel ?? ''}
          options={embedNames.map(named)}
          disabled={off}
          onChange={(searchModel) => void save({ searchModel })}
        />
      </Row>
      {showWebRow(web, settings?.web) && (
        <Row title="Web access" hint={<span className="mono">{keepLine(web?.address ?? '')}</span>}>
          {web?.address != null && !web.reachable && (
            <span className="status off">{ollamaLabel(false)}</span>
          )}
          <Switch
            label="Web access"
            on={settings?.web === true}
            disabled={off}
            onToggle={() => void save({ web: settings?.web !== true })}
          />
        </Row>
      )}
    </div>
  );
}
