import { useState } from 'react';
import { CLOSE_MS, calm } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { ChangePasswordSheet } from './ChangePasswordSheet';
import { Row } from './Row';

export function PasswordRow() {
  const [open, setOpen] = useState(false);
  const { shown, closing } = usePresence(open ? true : null, calm() ? 0 : CLOSE_MS);

  return (
    <Row
      title="Password"
      hint="One password for every device. Changing it signs out your other devices."
    >
      <button className="pill" onClick={() => setOpen(true)}>
        Change
      </button>
      {shown && <ChangePasswordSheet closing={closing} onClose={() => setOpen(false)} />}
    </Row>
  );
}
