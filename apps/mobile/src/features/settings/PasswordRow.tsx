import { useState } from 'react';
import { Pill } from '../../ui/Pill';
import { SetRow } from '../../ui/SetRow';
import { ChangePasswordSheet } from './ChangePasswordSheet';

export function PasswordRow() {
  const [open, setOpen] = useState(false);
  return (
    <SetRow
      title="Password"
      hint="One password for every device. Changing it signs out your other devices."
    >
      <Pill label="Change" onPress={() => setOpen(true)} />
      <ChangePasswordSheet visible={open} onClose={() => setOpen(false)} />
    </SetRow>
  );
}
