/**
 * Android runs a multiline input's editor action on a hardware Enter's key down and again on its
 * key up, so one press submits twice; the soft keyboard's Enter submits once. An input takes one
 * Enter, then waits to be given the caret again (focused, or asked for its caret).
 */
export function createEnterOnce() {
  let spent = false;
  return {
    take(): boolean {
      if (spent) return false;
      spent = true;
      return true;
    },
    arm() {
      spent = false;
    },
  };
}
