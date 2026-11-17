import { View } from 'react-native';
import { confirmFailureText } from '../../lib/passwordChange';
import { space } from '../../theme/theme';
import { Field, Hint } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { useConfirmPassword } from './useConfirmPassword';

interface Props {
  visible: boolean;
  onCancel: () => void;
  /** The password was right; whatever it guarded is saved here. */
  onConfirmed: () => Promise<void>;
}

/** A small sheet: one password field, and the change waits for it. */
function ConfirmForm({ onCancel, onConfirmed }: Omit<Props, 'visible'>) {
  const c = useConfirmPassword(onConfirmed);
  const cancel = () => {
    if (!c.busy) onCancel();
  };
  return (
    <View style={{ paddingHorizontal: space.s4, paddingTop: space.s2, gap: space.s4 }}>
      <Txt size={20} weight={600} heading>
        Confirm it&apos;s you
      </Txt>
      <Field label="Password" secret autoFocus value={c.password} onChangeText={c.type}>
        {c.failure ? <Hint error>{confirmFailureText(c.failure)}</Hint> : null}
      </Field>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.s2 }}>
        <Pill label="Cancel" variant="ghost" disabled={c.busy} onPress={cancel} />
        <Pill label="Confirm" variant="primary" busy={c.busy} onPress={() => void c.submit()} />
      </View>
    </View>
  );
}

/** The form is mounted per opening, so a typed password never outlives the sheet. */
export function ConfirmItsYouSheet({ visible, onCancel, onConfirmed }: Props) {
  return (
    <Sheet visible={visible} onClose={onCancel} label="Confirm it's you">
      <ConfirmForm onCancel={onCancel} onConfirmed={onConfirmed} />
    </Sheet>
  );
}
