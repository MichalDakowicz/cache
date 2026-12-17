import { Pressable } from 'react-native';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';

export type ImageSource = 'gallery' | 'camera';

const useStyles = makeStyles(({ ink }) => ({
  row: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
    borderRadius: 10,
  },
  pressed: { backgroundColor: ink(0.06) },
}));

/** Board 41: where the picture comes from. */
export function AddImageSheet(p: {
  visible: boolean;
  onClose: () => void;
  onChoose: (source: ImageSource) => void;
}) {
  const s = useStyles();
  const row = (source: ImageSource, icon: 'image' | 'camera', label: string) => (
    <Pressable
      accessibilityRole="menuitem"
      style={({ pressed }) => [s.row, pressed && s.pressed]}
      onPress={() => p.onChoose(source)}
    >
      <Icon name={icon} color={s.theme.c.dim} />
      <Txt size={14} tone="soft">
        {label}
      </Txt>
    </Pressable>
  );
  return (
    <Sheet visible={p.visible} onClose={p.onClose} label="Add image">
      {row('gallery', 'image', 'Gallery')}
      {row('camera', 'camera', 'Camera')}
    </Sheet>
  );
}
