/** Postgres stamps carry microseconds, which Date.parse drops: two writes in one millisecond must still order. */
function micros(stamp: string): number {
  const fraction = /\.(\d+)/.exec(stamp)?.[1] ?? '';
  const ms = Date.parse(stamp.replace(/\.\d+/, ''));
  return ms * 1000 + Number(fraction.padEnd(6, '0').slice(0, 6));
}

/** Negative when a is earlier than b, 0 when the same instant. Unparsable stamps count as equal. */
export function compareInstants(a: string, b: string): number {
  const d = micros(a) - micros(b);
  return Number.isNaN(d) ? 0 : d;
}
