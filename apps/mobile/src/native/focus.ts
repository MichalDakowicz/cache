import { Keyboard, TextInput } from 'react-native';

/** Takes the keyboard and the focus off whatever field has them. */
export function releaseFocus(): void {
  Keyboard.dismiss();
  const focused = TextInput.State.currentlyFocusedInput();
  if (focused) TextInput.State.blurTextInput(focused);
}
