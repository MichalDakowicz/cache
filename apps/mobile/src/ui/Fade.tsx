import { useId } from 'react';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/**
 * A vertical gradient from the colour to nothing: `down` is clear at the top and solid at the
 * bottom (content fading out under what is below), `up` the other way round.
 */
export function Fade({
  height,
  color,
  direction,
  solidAt,
  width,
}: {
  height: number;
  /** Fixed width makes it a gradient across: `down` is clear at the left and solid at the right. */
  width?: number;
  /** `r,g,b` channels, e.g. "10,10,11". */
  color: string;
  direction: 'down' | 'up';
  /** Where (0-1) the colour is already fully solid; the gradient is linear up to there. */
  solidAt?: number;
}) {
  const id = useId().replace(/:/g, '');
  const [from, to] = direction === 'down' ? [0, 1] : [1, 0];
  return (
    <Svg width={width ?? '100%'} height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={width ? '1' : '0'} y2={width ? '0' : '1'}>
          <Stop offset="0" stopColor={`rgb(${color})`} stopOpacity={from} />
          <Stop offset={solidAt ?? 1} stopColor={`rgb(${color})`} stopOpacity={to} />
        </LinearGradient>
      </Defs>
      <Rect width={width ?? '100%'} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}
