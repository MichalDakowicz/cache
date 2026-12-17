/**
 * Android runs a multiline input's editor action on a hardware Enter's key down and again on its
 * key up, so one press submits twice; the soft keyboard's Enter submits once. An input takes one
 * Enter as its own, then until it is given the caret again (focused, or asked for its caret) any
 * other Enter it gets is either that key-up or a quick second press: see `createKeyUps`.
 */
export function createEnterOnce() {
  let spent = false;
  return {
    /** True for the input's own Enter; false for one that came after it, before the caret came back. */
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

/**
 * Hardware Enter key-ups seen lately. Each one is owed one late submit (the key-up half of a
 * press), so a late submit that finds one waiting is that duplicate; one that finds none is a
 * second press. A key-up whose submit never came (the input was already gone) expires.
 */
export function createKeyUps(life = 500) {
  const ups: number[] = [];
  return {
    up(now: number) {
      ups.push(now);
    },
    claim(now: number): boolean {
      while (ups.length > 0 && now - ups[0]! > life) ups.shift();
      return ups.shift() !== undefined;
    },
  };
}
