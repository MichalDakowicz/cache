import { describe, expect, it } from 'vitest';
import { generatePassword } from '@cache/core';
import {
  GEN_DEFAULTS,
  generatorCall,
  strengthView,
  withMode,
  type GenSettings,
} from './generatorOptions';

describe('generator settings', () => {
  it('start from the design: characters, 18, numbers and symbols on, look-alikes allowed', () => {
    expect(GEN_DEFAULTS).toEqual({
      mode: 'chars',
      length: 18,
      numbers: true,
      symbols: true,
      avoidLookalikes: false,
    });
    expect(generatePassword(generatorCall(GEN_DEFAULTS)).value).toHaveLength(18);
  });
  it('a mode takes its own default length and keeps the switches', () => {
    const off = { ...GEN_DEFAULTS, symbols: false };
    expect(withMode(off, 'words')).toMatchObject({ mode: 'words', length: 5, symbols: false });
    expect(withMode(off, 'pin').length).toBe(6);
    expect(withMode(withMode(off, 'pin'), 'chars').length).toBe(18);
  });
  it('turns settings into the generator call', () => {
    const s: GenSettings = {
      mode: 'pin',
      length: 8,
      numbers: false,
      symbols: false,
      avoidLookalikes: true,
    };
    expect(generatorCall(s)).toEqual(s);
    expect(generatePassword(generatorCall(s)).value).toMatch(/^\d{8}$/);
  });
});

describe('strengthView', () => {
  it('reads label and rounded bits, and warns below 60', () => {
    expect(strengthView(116.4)).toEqual({
      text: 'Very strong · ~116 bits',
      width: `${(116.4 / 128) * 100}%`,
      warn: false,
    });
    expect(strengthView(35).text).toBe('Weak · ~35 bits');
    expect(strengthView(59.9).warn).toBe(true);
    expect(strengthView(60).warn).toBe(false);
  });
  it('the bar is full from 128 bits', () => {
    expect(strengthView(300).width).toBe('100%');
  });
});
