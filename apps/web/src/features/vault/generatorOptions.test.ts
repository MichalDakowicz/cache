import { describe, expect, it } from 'vitest';
import { generatePassword } from '@cache/core';
import {
  changeLength,
  changeMode,
  flipSwitch,
  freshGen,
  GEN_DEFAULTS,
  generatorCall,
  nextGen,
  sameSettings,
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

describe('functional option changes', () => {
  it('two switches flipped in the same tick both land', () => {
    // each change runs on whatever the state is by then, as React's updater queue does
    const state = [flipSwitch('numbers'), flipSwitch('symbols')].reduce(
      nextGen,
      freshGen(GEN_DEFAULTS),
    );
    expect(state.settings).toMatchObject({ numbers: false, symbols: false });
    expect(state.output.value).toMatch(/^[a-zA-Z]{18}$/);
  });
  it('a mode, a length and a switch together all land, in order', () => {
    const state = [changeMode('pin'), changeLength(9), flipSwitch('avoidLookalikes')].reduce(
      nextGen,
      freshGen(GEN_DEFAULTS),
    );
    expect(state.settings).toMatchObject({ mode: 'pin', length: 9, avoidLookalikes: true });
    expect(state.output.value).toMatch(/^\d{9}$/);
  });
  it('another one makes a new password and keeps the settings', () => {
    const first = freshGen(GEN_DEFAULTS);
    const again = nextGen(first, sameSettings);
    expect(again.settings).toEqual(first.settings);
    expect(again.output.value).not.toBe(first.output.value);
  });
  it('flipping look-alikes shows a value made under the new setting at once', () => {
    let state = freshGen({ ...GEN_DEFAULTS, length: 64, avoidLookalikes: false });
    for (let i = 0; i < 200; i++) {
      state = nextGen(state, flipSwitch('avoidLookalikes'));
      if (state.settings.avoidLookalikes) expect(state.output.value).not.toMatch(/[0OlI1|]/);
    }
  });
});
