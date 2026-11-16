import { useState } from 'react';
import { PickerSheet, type Choice } from '../../ui/PickerSheet';
import { SetRow, ValueButton } from '../../ui/SetRow';

interface Props<T> {
  title: string;
  hint?: string | undefined;
  value: T;
  choices: readonly Choice<T>[];
  onPick: (value: T) => void;
}

/** A settings row whose value is picked in a bottom sheet (board 24). */
export function PickerRow<T extends string | number>({
  title,
  hint,
  value,
  choices,
  onPick,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const current = choices.find((c) => c.value === value)?.label ?? String(value);
  return (
    <SetRow title={title} hint={hint}>
      <ValueButton label={title} value={current} onPress={() => setOpen(true)} />
      <PickerSheet
        title={title}
        visible={open}
        value={value}
        choices={choices}
        onPick={onPick}
        onClose={() => setOpen(false)}
      />
    </SetRow>
  );
}
