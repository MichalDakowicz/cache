import { useId } from 'react';
import Svg, { Circle, Defs, Mask, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme/theme';

const DOT = '#000';

/** The Cache logo (design/icon/logo.svg); the cut-outs are real mask holes. */
export function Mark({ size = 56 }: { size?: number }) {
  const { c } = useTheme();
  // ":" in useId breaks url() references in react-native-svg.
  const id = useId().replace(/:/g, '');
  const front = `${id}front`;
  const note = `${id}note`;
  const back = `${id}back`;
  const tray = (
    <Rect x="12" y="33" width="40" height="19" rx="7" fill={DOT} stroke={DOT} strokeWidth={6} />
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <Mask id={front} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <Rect width="64" height="64" fill="#FFF" />
          <Circle cx="32" cy="40.8" r="3" fill={DOT} />
          <Path d="M30.7 42.5L29.9 47.2H34.1L33.3 42.5Z" fill={DOT} />
        </Mask>
        <Mask id={note} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <Rect width="64" height="64" fill="#FFF" />
          <Rect x="21" y="18" width="14" height="3.5" rx="1.75" fill={DOT} />
          <Rect x="21" y="25" width="9" height="3.5" rx="1.75" fill={DOT} />
          {tray}
        </Mask>
        <Mask id={back} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <Rect width="64" height="64" fill="#FFF" />
          <Rect x="16" y="12" width="24" height="30" rx="5" fill={DOT} />
          {tray}
        </Mask>
      </Defs>
      <Rect
        x="29"
        y="8"
        width="19"
        height="27"
        rx="4.5"
        fill={c.primary}
        opacity={0.3}
        mask={`url(#${back})`}
      />
      <Rect x="16" y="12" width="24" height="30" rx="5" fill={c.primary} mask={`url(#${note})`} />
      <Rect x="12" y="33" width="40" height="19" rx="7" fill={c.primary} mask={`url(#${front})`} />
    </Svg>
  );
}
