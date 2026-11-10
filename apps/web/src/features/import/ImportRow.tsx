import { useRef } from 'react';
import { Icon } from '../../ui/Icon';
import { Row } from '../settings/Row';
import { ImportSheet } from './ImportSheet';
import { useImport } from './useImport';

export function ImportRow() {
  const { rows, busy, ready, pick, close, confirm } = useImport();
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const closeAndReturn = () => {
    close();
    button.current?.focus();
  };

  return (
    <Row title="Import" hint="Bitwarden, Chrome and KeePass passwords.">
      <input
        ref={input}
        type="file"
        accept=".json,.csv"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void pick(file);
        }}
      />
      <button
        ref={button}
        className="pill"
        disabled={busy}
        onClick={() => ready() && input.current?.click()}
      >
        <Icon name="upload" />
        Import
      </button>
      {rows && (
        <ImportSheet
          rows={rows}
          onCancel={closeAndReturn}
          onImport={() => {
            void confirm();
            button.current?.focus();
          }}
        />
      )}
    </Row>
  );
}
