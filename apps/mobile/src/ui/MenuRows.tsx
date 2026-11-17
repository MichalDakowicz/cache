import { Pressable, View } from 'react-native';
import type { MenuAction, MenuRow } from '../lib/noteMenu';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon } from './Icon';
import { Txt } from './Txt';

const useStyles = makeStyles(({ c }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingHorizontal: space.s4 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

/** The rows of a note menu: icon and label, the destructive one in the warn colour. */
export function MenuRows({
  rows,
  height,
  rounded,
  fontSize,
  onPick,
}: {
  rows: MenuRow[];
  /** 48 in the bottom sheet, 44 in the popover. */
  height: number;
  rounded: number;
  fontSize: number;
  onPick: (action: MenuAction) => void;
}) {
  const s = useStyles();
  const { c } = s.theme;
  return (
    <>
      {rows.map((row, i) =>
        row.kind === 'sep' ? (
          <View key={`sep${i}`} style={s.sep} />
        ) : (
          <Pressable
            key={row.action}
            accessibilityRole="menuitem"
            style={({ pressed }) => [
              s.row,
              { height, borderRadius: rounded },
              pressed && { backgroundColor: s.theme.ink(0.06) },
            ]}
            onPress={() => onPick(row.action)}
          >
            <Icon name={row.icon} color={row.danger ? c.warn : c.dim} />
            <Txt size={fontSize} tone={row.danger ? 'warn' : 'soft'}>
              {row.label}
            </Txt>
          </Pressable>
        ),
      )}
    </>
  );
}

export const MENU_ROUND = { sheet: radius.r2, popover: radius.r1 } as const;
