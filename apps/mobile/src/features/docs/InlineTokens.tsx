import { Text } from 'react-native';
import type { InlineToken } from '@cache/core';
import { font } from '../../theme/fonts';
import { useTheme } from '../../theme/theme';

/** Inline tokens as nested text, each mark styled; a [[wiki link]] calls `onLink` with its target. */
export function InlineTokens({
  tokens,
  onLink,
}: {
  tokens: InlineToken[];
  onLink: (title: string) => void;
}) {
  const { c, ink } = useTheme();
  return (
    <>
      {tokens.map((t, i) => {
        const inner = t.children ? <InlineTokens tokens={t.children} onLink={onLink} /> : t.text;
        switch (t.type) {
          case 'bold':
            return (
              <Text key={i} style={{ fontFamily: font(600), color: c.text }}>
                {inner}
              </Text>
            );
          case 'italic':
            return (
              <Text key={i} style={{ fontStyle: 'italic' }}>
                {inner}
              </Text>
            );
          case 'strike':
            return (
              <Text key={i} style={{ textDecorationLine: 'line-through' }}>
                {inner}
              </Text>
            );
          case 'code':
            return (
              <Text
                key={i}
                style={{ fontFamily: font(400, true), fontSize: 13, backgroundColor: ink(0.06) }}
              >
                {t.text}
              </Text>
            );
          case 'link':
          case 'url':
            return (
              <Text key={i} style={{ color: c.text, textDecorationLine: 'underline' }}>
                {t.text}
              </Text>
            );
          case 'wiki':
            return (
              <Text
                key={i}
                accessibilityRole="link"
                style={{
                  color: c.text,
                  textDecorationLine: 'underline',
                  textDecorationColor: c.lineHi,
                }}
                onPress={() => onLink(t.target ?? t.text)}
              >
                {t.text}
              </Text>
            );
          case 'tag':
            return (
              <Text key={i} style={{ color: c.dim }}>
                {t.text}
              </Text>
            );
          default:
            return t.text;
        }
      })}
    </>
  );
}
