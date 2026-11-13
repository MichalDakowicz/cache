import { describe, expect, it } from 'vitest';
import { MEANING_CUTOFF, RRF_K, SIDE_LIMIT, closest, fuse } from '../src/ai/own/fuse';
import { OWN_EMBED_DIMS, cosineDistance, normalise, parseVector } from '../src/ai/own/vectors';

const literal = (n: number, fill = 0.5): string =>
  `[${Array.from({ length: n }, () => fill).join(',')}]`;

describe('parseVector', () => {
  it('reads the text form PostgREST returns', () => {
    const v = parseVector(
      `[${Array.from({ length: OWN_EMBED_DIMS }, (_, i) => i / 10).join(',')}]`,
    );
    expect(v).toBeInstanceOf(Float32Array);
    expect(v).toHaveLength(OWN_EMBED_DIMS);
    expect(v?.[10]).toBeCloseTo(1, 5);
  });

  it('takes an array of the right width as it is', () => {
    expect(parseVector(new Array(OWN_EMBED_DIMS).fill(1))).toHaveLength(OWN_EMBED_DIMS);
  });

  it.each([
    ['the wrong width', literal(OWN_EMBED_DIMS - 1)],
    ['no brackets', literal(OWN_EMBED_DIMS).slice(1, -1)],
    ['a non-number', literal(OWN_EMBED_DIMS).replace('0.5', 'abc')],
    ['an infinity', literal(OWN_EMBED_DIMS).replace('0.5', 'Infinity')],
    ['null', null],
    ['an object', {}],
  ])('refuses %s', (_label, value) => expect(parseVector(value)).toBeNull());
});

describe('cosine distance', () => {
  it('is 1 - cosine for unit vectors, like pgvector', () => {
    const a = normalise(Float32Array.from([1, 0]));
    const b = normalise(Float32Array.from([1, 1]));
    expect(cosineDistance(a, a)).toBeCloseTo(0, 6);
    expect(cosineDistance(a, b)).toBeCloseTo(1 - Math.SQRT1_2, 6);
    expect(cosineDistance(a, normalise(Float32Array.from([0, 1])))).toBeCloseTo(1, 6);
  });

  it('leaves a zero vector alone', () => {
    expect(Array.from(normalise(Float32Array.from([0, 0])))).toEqual([0, 0]);
  });
});

describe('fuse', () => {
  it('adds 1/(60+position) per side', () => {
    expect(RRF_K).toBe(60);
    const out = fuse(['a', 'b'], ['b', 'c']);
    const score = (k: string) => out.find((f) => f.key === k)?.score;
    expect(score('a')).toBeCloseTo(1 / 61, 10);
    expect(score('b')).toBeCloseTo(1 / 62 + 1 / 61, 10);
    expect(score('c')).toBeCloseTo(1 / 62, 10);
    expect(out.find((f) => f.key === 'b')).toMatchObject({ wordPos: 2, meaningPos: 1 });
  });

  it('uses only the top 50 of each side', () => {
    const words = Array.from({ length: 60 }, (_, i) => `w${i}`);
    const keys = fuse(words, []).map((f) => f.key);
    expect(keys).toHaveLength(SIDE_LIMIT);
    expect(keys).not.toContain('w50');
  });
});

describe('closest', () => {
  it('keeps only distances under 0.68, nearest first', () => {
    expect(MEANING_CUTOFF).toBe(0.68);
    const out = closest([
      { k: 'far', distance: 0.7 },
      { k: 'edge', distance: 0.68 },
      { k: 'near', distance: 0.2 },
      { k: 'mid', distance: 0.5 },
    ]);
    expect(out.map((e) => e.k)).toEqual(['near', 'mid']);
  });

  it('keeps at most 50', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ distance: i / 200 }));
    expect(closest(many)).toHaveLength(SIDE_LIMIT);
  });
});
