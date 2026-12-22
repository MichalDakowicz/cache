import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { groupCode, oneTimeView, RING_LENGTH, ringOffset } from '@cache/core';
import { space, useTheme } from '../../theme/theme';
import { Txt } from '../../ui/Txt';
import { copyPlain } from '../secrets/copy';
import { FieldRow } from './FieldRow';
import { useOneTimeCode } from './useOneTimeCode';

/** The code as of the press, never the one last drawn. */
async function copyCode(totp: string): Promise<void> {
  const now = await oneTimeView(totp);
  if (now) await copyPlain(now.code, 'Code copied');
}

/** Grouped digits and a ring draining with the seconds left. */
export function OneTimeRow({ totp }: { totp: string }) {
  const view = useOneTimeCode(totp);
  const { c } = useTheme();
  return (
    <FieldRow
      label="One-time code"
      actions={view ? [{ icon: 'copy', label: 'Copy code', run: () => void copyCode(totp) }] : []}
    >
      {view ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
          <Txt size={14.5} mono weight={500}>
            {groupCode(view.code)}
          </Txt>
          <Svg width={18} height={18} viewBox="0 0 20 20">
            <Circle cx="10" cy="10" r="8" fill="none" stroke={c.lineHi} strokeWidth={2.5} />
            <Circle
              cx="10"
              cy="10"
              r="8"
              fill="none"
              stroke={c.text}
              strokeWidth={2.5}
              strokeDasharray={[RING_LENGTH, RING_LENGTH]}
              strokeDashoffset={ringOffset(view.left, view.period)}
              rotation={-90}
              origin="10, 10"
            />
          </Svg>
          <Txt size={12} tone="dim">
            {view.left} s
          </Txt>
        </View>
      ) : null}
    </FieldRow>
  );
}
