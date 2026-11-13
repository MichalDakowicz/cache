import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApproveCard } from './ApproveCard';
import { switchDisabled } from './toolText';

const html = (readOnly: boolean) =>
  renderToStaticMarkup(
    <ApproveCard
      call={{ id: 'p', server: 'nas', tool: 'snapshot', args: { name: 'x' }, readOnly }}
      onAllow={() => undefined}
      onDeny={() => undefined}
    />,
  );

describe('ApproveCard', () => {
  it('warns that the tool can change things unless it is read-only', () => {
    expect(html(false)).toContain('This tool can change things on nas.');
    expect(html(true)).not.toContain('can change things');
    expect(html(true)).toContain('Allow once');
  });
});

describe('switchDisabled', () => {
  it('blocks turning an unreachable server on, never turning it off', () => {
    expect(switchDisabled(true, true, false)).toBe(true);
    expect(switchDisabled(true, true, true)).toBe(false);
    expect(switchDisabled(true, false, false)).toBe(false);
    expect(switchDisabled(false, false, true)).toBe(true);
  });
});
