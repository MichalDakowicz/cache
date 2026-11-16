/** Says yes to the first call and then at most once per `ms`. */
export function createGate(ms: number): (now: number) => boolean {
  let last = -Infinity;
  return (now) => {
    if (now - last < ms) return false;
    last = now;
    return true;
  };
}
