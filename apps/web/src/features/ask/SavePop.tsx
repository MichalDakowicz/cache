import type { Turn } from '@cache/core';
import '../../styles.vault.pop.css';
import '../../styles.ask.pop.css';
import { GenSwitchRow } from '../vault/GenSwitchRow';
import { PopShell } from '../vault/PopShell';
import { closeVaultPop, type VaultPopState } from '../vault/vaultPopStore';
import { useSaveTurn } from './useSaveTurn';

interface Props {
  pop: VaultPopState;
  turn: Turn;
}

/** What to keep of an answer and where: grows from the Save button. */
export function SavePop({ pop, turn }: Props) {
  const { choice, canSave, flip, setAs, save } = useSaveTurn(turn, () => closeVaultPop(pop.id));

  return (
    <PopShell pop={pop} label="Save this answer" className="pop-save">
      <p className="label pop-label">Save</p>
      <GenSwitchRow label="Question as title" on={choice.title} onToggle={() => flip('title')} />
      <GenSwitchRow label="Answer" on={choice.answer} onToggle={() => flip('answer')} />
      <GenSwitchRow
        label="Citation markers"
        hint="[1]"
        on={choice.markers}
        onToggle={() => flip('markers')}
      />
      <GenSwitchRow label="Sources as links" on={choice.sources} onToggle={() => flip('sources')} />
      <div className="pop-foot">
        <div className="seg sm">
          <button type="button" aria-pressed={choice.as === 'note'} onClick={() => setAs('note')}>
            Note
          </button>
          <button type="button" aria-pressed={choice.as === 'doc'} onClick={() => setAs('doc')}>
            Doc
          </button>
        </div>
        <span className="grow" />
        <button className="pill primary" type="button" disabled={!canSave} onClick={save}>
          Save
        </button>
      </div>
    </PopShell>
  );
}
