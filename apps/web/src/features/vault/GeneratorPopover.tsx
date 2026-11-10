import { useState } from 'react';
import { GENERATOR_LENGTHS } from '@cache/core';
import { Icon } from '../../ui/Icon';
import { extendSecrets } from '../lock/secretsSession';
import { copyPasswordValue } from './copyPasswordValue';
import { GEN_MODES, strengthView } from './generatorOptions';
import { GenSwitchRow } from './GenSwitchRow';
import { useGenerator } from './useGenerator';

interface Props {
  /** `Use for GitHub` while saving onto a login, `Use` while filling a draft. */
  useLabel: string;
  /** Typing in a form keeps the secrets window open; so does choosing a password for it. */
  keepOpen: boolean;
  /** Resolves true when the password was taken and the popover can close. */
  onUse: (password: string) => Promise<boolean> | boolean;
  onDone: () => void;
}

/** The password generator, as drawn. Everything here is gone when the popover closes. */
export function GeneratorPopover({ useLabel, keepOpen, onUse, onDone }: Props) {
  const gen = useGenerator(keepOpen ? extendSecrets : undefined);
  const { settings: s, output } = gen;
  const [busy, setBusy] = useState(false);
  const range = GENERATOR_LENGTHS[s.mode];
  const strength = strengthView(output.bits);

  const use = async () => {
    if (busy) return;
    setBusy(true);
    if (keepOpen) extendSecrets();
    try {
      if (await onUse(output.value)) onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="gen-out">
        <span className="mono" data-secret="">
          {output.value}
        </span>
        <button className="icon-btn sm" type="button" title="Another one" onClick={gen.again}>
          <Icon name="refresh" />
        </button>
      </div>
      <p className="gen-strength">
        <span className="bar">
          <i
            style={{
              width: strength.width,
              ...(strength.warn && { background: 'var(--warn)' }),
            }}
          />
        </span>
        {strength.text}
      </p>
      <div className="pop-set">
        <span className="grow">Type</span>
        <div className="seg sm">
          {GEN_MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={s.mode === mode}
              onClick={() => gen.setMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="pop-set">
        <span className="grow">
          Length <span className="s">{s.length}</span>
        </span>
        <input
          type="range"
          className="range"
          aria-label="Length"
          min={range.min}
          max={range.max}
          value={s.length}
          onChange={(e) => gen.setLength(Number(e.target.value))}
        />
      </div>
      {s.mode === 'chars' && (
        <>
          <GenSwitchRow label="Numbers" on={s.numbers} onToggle={() => gen.toggle('numbers')} />
          <GenSwitchRow label="Symbols" on={s.symbols} onToggle={() => gen.toggle('symbols')} />
          <GenSwitchRow
            label="Avoid look-alikes"
            hint="0 O l 1"
            on={s.avoidLookalikes}
            onToggle={() => gen.toggle('avoidLookalikes')}
          />
        </>
      )}
      <div className="pop-foot">
        <button
          className="pill ghost"
          type="button"
          style={{ height: 36 }}
          onClick={() => copyPasswordValue(output.value)}
        >
          <Icon name="copy" />
          Copy
        </button>
        <span className="grow" />
        <button
          className="pill primary"
          type="button"
          style={{ height: 36 }}
          disabled={busy}
          onClick={() => void use()}
        >
          {useLabel}
        </button>
      </div>
    </>
  );
}
