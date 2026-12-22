import { memo } from 'react';
import { Pressable, View } from 'react-native';
import type { VaultItem } from '@cache/core';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';
import { badgeLetter, subLine } from './vaultText';

const useStyles = makeStyles(({ ink }) => ({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingVertical: space.s2,
    paddingHorizontal: space.s3,
    borderRadius: radius.r2,
  },
  pressed: { backgroundColor: ink(0.08) },
  badge: {
    width: 32,
    height: 32,
    borderRadius: radius.r2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink(0.07),
  },
}));

export const LoginRow = memo(function LoginRow({
  item,
  onOpen,
}: {
  item: VaultItem;
  onOpen: (id: string) => void;
}) {
  const s = useStyles();
  const sub = subLine(item);
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [s.row, pressed && s.pressed]}
      onPress={() => onOpen(item.id)}
    >
      <View style={s.badge}>
        <Txt size={13} weight={600} tone="soft">
          {badgeLetter(item.title)}
        </Txt>
      </View>
      <View style={{ flex: 1 }}>
        <Txt size={14} weight={500} numberOfLines={1}>
          {item.title}
        </Txt>
        {sub ? (
          <Txt size={12} tone="dim" numberOfLines={1}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
});
