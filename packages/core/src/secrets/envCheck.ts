import { parseDotenv, type DotenvLine } from './dotenv';

export interface EnvDiff {
  added: string[];
  removed: string[];
  changed: { key: string; from: string; to: string }[];
}

export interface ExampleCheck {
  /** in the example, absent from the env */
  missing: string[];
  /** in the env, not in the example */
  extra: string[];
  /** present in the env but left empty */
  empty: string[];
}

function toMap(lines: DotenvLine[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const l of lines) if (l.type === 'entry') map.set(l.key, l.value);
  return map;
}

const asLines = (v: DotenvLine[] | string) => (typeof v === 'string' ? parseDotenv(v) : v);

/** Last definition of a repeated key wins, like dotenv itself. */
export function diffEnv(a: DotenvLine[], b: DotenvLine[]): EnvDiff {
  const from = toMap(a);
  const to = toMap(b);
  const diff: EnvDiff = { added: [], removed: [], changed: [] };
  for (const [key, value] of to) {
    if (!from.has(key)) diff.added.push(key);
    else if (from.get(key) !== value) diff.changed.push({ key, from: from.get(key)!, to: value });
  }
  for (const key of from.keys()) if (!to.has(key)) diff.removed.push(key);
  return diff;
}

export function checkAgainstExample(env: DotenvLine[] | string, exampleText: string): ExampleCheck {
  const have = toMap(asLines(env));
  const want = toMap(parseDotenv(exampleText));
  return {
    missing: [...want.keys()].filter((k) => !have.has(k)),
    extra: [...have.keys()].filter((k) => !want.has(k)),
    empty: [...have].filter(([, v]) => v === '').map(([k]) => k),
  };
}
