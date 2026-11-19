import { useRef } from 'react';
import { useBlockFileDrop } from '../../lib/useBlockFileDrop';
import { Icon } from '../../ui/Icon';
import { Row } from '../settings/Row';
import { ImportSheet } from './ImportSheet';
import { useImport } from './useImport';

export function ImportRow() {
  const { model, busy, ready, pick, close, confirm } = useImport();
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // a file dropped on Settings is not opened by the browser
  useBlockFileDrop();

  const closeAndReturn = () => {
    close();
    button.current?.focus();
  };

  return (
    <Row
      title="Import"
      hint="Google Keep (Takeout), .env files, Bitwarden, Chrome and KeePass passwords."
    >
      <input
        ref={input}
        type="file"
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
      {model && (
        <ImportSheet
          {...model}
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
