import type { ReactNode } from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { font, tracked, type Weight } from '../theme/fonts';
import { useTheme, type Palette } from '../theme/theme';

type Tone = 'text' | 'soft' | 'muted' | 'dim' | 'faint' | 'warn' | 'good' | 'primary' | 'onPrimary';

interface Props extends Omit<TextProps, 'style'> {
  size?: number;
  tone?: Tone;
  weight?: Weight;
  mono?: boolean;
  /** Heading tracking from the tokens (-0.035em). */
  heading?: boolean;
  /** Line height as a multiple of the size. */
  lh?: number;
  align?: TextStyle['textAlign'];
  style?: TextStyle;
  children?: ReactNode;
}

/** All type goes through here: one family per weight, tokens for tracking and colour. */
export function Txt({
  size = 14,
  tone = 'text',
  weight = 400,
  mono,
  heading,
  lh,
  align,
  style,
  children,
  ...rest
}: Props) {
  const { c } = useTheme();
  return (
    <Text
      {...rest}
      style={[
        {
          color: c[tone as keyof Palette] as string,
          fontSize: size,
          fontFamily: font(weight, mono),
          ...(heading ? { letterSpacing: tracked(-0.035, size) } : {}),
          ...(lh ? { lineHeight: Math.round(size * lh * 10) / 10 } : {}),
          ...(align ? { textAlign: align } : {}),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
