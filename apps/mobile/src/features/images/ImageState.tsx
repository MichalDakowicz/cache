import { Pressable, View } from 'react-native';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import type { ImageStateProps } from './types';

const useStyles = makeStyles(({ c }) => ({
  chip: {
    position: 'absolute',
    left: space.s2,
    bottom: space.s2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingLeft: space.s2,
    paddingRight: space.s3,
    borderRadius: radius.pill,
    backgroundColor: c.glassFill,
  },
  panel: {
    ...({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const),
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s1,
    backgroundColor: c.panel,
  },
}));

/** Whether the state replaces the picture instead of sitting over it. */
export const hidesPic = ({ status, offline, here }: ImageStateProps): boolean =>
  status === 'missing' && offline && !here;

/** "Waiting for connection", "Didn't upload", or a picture that is not on this phone yet. */
export function ImageState(p: ImageStateProps) {
  const s = useStyles();
  const { c } = s.theme;
  if (hidesPic(p)) {
    return (
      <View style={s.panel}>
        <Icon name="download" />
        <Txt size={13} tone="soft">
          Not on this device yet
        </Txt>
        <Txt size={12} tone="faint">
          Downloads when you&apos;re back online
        </Txt>
      </View>
    );
  }
  // online and not downloaded yet: the quiet panel the picture lands in
  if (p.status === 'missing' && !p.here) {
    return (
      <View style={s.panel} accessible accessibilityLabel="Image">
        <Icon name="image" color={c.faint} />
      </View>
    );
  }
  if (p.waiting) {
    return (
      <View style={s.chip}>
        <Icon name="upload" size={14} />
        <Txt size={12} tone="dim">
          Waiting for connection
        </Txt>
      </View>
    );
  }
  if (p.status === 'failed') {
    return (
      <View style={s.chip}>
        <Icon name="warn" size={14} color={c.warn} />
        <Txt size={12} tone="dim">
          Didn&apos;t upload
        </Txt>
        <Pressable onPress={p.onRetry} hitSlop={12} accessibilityRole="button">
          <Txt size={12} weight={500}>
            Try again
          </Txt>
        </Pressable>
      </View>
    );
  }
  return null;
}
