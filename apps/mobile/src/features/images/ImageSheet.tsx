import { Pressable, View } from 'react-native';
import type { ImagePlace } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon, type IconName } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';

const PLACES: [ImagePlace, string][] = [
  ['header', 'Header'],
  ['text', 'In the text'],
  ['attachment', 'Attachments'],
];

const useStyles = makeStyles(({ c, ink }) => ({
  row: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
    borderRadius: 10,
  },
  pressed: { backgroundColor: ink(0.06) },
  off: { opacity: 0.4 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

export interface ImageSheetProps {
  visible: boolean;
  /** Where the image sits; stays what it was while the sheet leaves. */
  place: ImagePlace | null;
  offline: boolean;
  onPlace: (to: ImagePlace) => void;
  onCaption: () => void;
  onSave: () => void;
  onRemove: () => void;
  onClose: () => void;
}

/** Board 42: the image ⋯ in the bottom sheet. */
export function ImageSheet(p: ImageSheetProps) {
  const s = useStyles();
  const { c } = s.theme;
  const row = (
    key: string,
    icon: IconName,
    label: string,
    onPress: () => void,
    opts: { checked?: boolean | undefined; off?: boolean; danger?: boolean; radio?: boolean } = {},
  ) => (
    <Pressable
      key={key}
      accessibilityRole={opts.radio ? 'radio' : 'menuitem'}
      accessibilityState={opts.radio ? { checked: !!opts.checked } : { disabled: !!opts.off }}
      disabled={opts.off}
      style={({ pressed }) => [s.row, pressed && s.pressed, opts.off && s.off]}
      onPress={onPress}
    >
      <View style={opts.radio && !opts.checked ? { opacity: 0 } : undefined}>
        <Icon name={icon} color={opts.danger ? c.warn : c.dim} />
      </View>
      <Txt size={14} tone={opts.danger ? 'warn' : 'soft'}>
        {label}
      </Txt>
    </Pressable>
  );
  return (
    <Sheet visible={p.visible} onClose={p.onClose} label="Image">
      {PLACES.map(([to, label]) =>
        row(to, 'check', label, () => (to === p.place ? p.onClose() : p.onPlace(to)), {
          radio: true,
          checked: to === p.place,
        }),
      )}
      {row('caption', 'edit', 'Caption…', p.onCaption)}
      {row('save', 'download', 'Save original', p.onSave, { off: p.offline })}
      <View style={s.sep} />
      {row('remove', 'trash', 'Remove', p.onRemove, { danger: true })}
    </Sheet>
  );
}
