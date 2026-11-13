import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { CLOSE_MS, calm } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { AddServerSheet } from './AddServerSheet';
import { Row } from './Row';

export function AddServerRow() {
  const [open, setOpen] = useState(false);
  const { shown, closing } = usePresence(open ? true : null, calm() ? 0 : CLOSE_MS);
  return (
    <Row
      title="Add a server"
      hint="A URL on your network or the web. Tools that change things always ask first."
    >
      <button className="pill" type="button" onClick={() => setOpen(true)}>
        <Icon name="plus" />
        Add
      </button>
      {shown && <AddServerSheet closing={closing} onClose={() => setOpen(false)} />}
    </Row>
  );
}
