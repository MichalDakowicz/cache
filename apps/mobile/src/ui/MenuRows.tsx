import { useRef } from 'react';
import { Pressable, View, type HostInstance } from 'react-native';
import type { MenuAction, MenuRow } from '../lib/noteMenu';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon } from './Icon';
import { Txt } from './Txt';

/** A rectangle in the window: what a popover grows from. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const useStyles = makeStyles(({ c }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingHorizontal: space.s4 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

type Action = Extract<MenuRow, { kind: 'row' }>;

interface RowProps {
  row: Action;
  height: number;
  rounded: number;
  fontSize: number;
  onPick: (action: MenuAction, from: Rect) => void;
}

/** One row. It says where it is when it is taken, so a popover (Add tag…) can grow from it. */
function Row({ row, height, rounded, fontSize, onPick }: RowProps) {
  const s = useStyles();
  const { c } = s.theme;
  const ref = useRef<HostInstance>(null);
  return (
    <Pressable
      ref={ref}
      accessibilityRole="menuitem"
      style={({ pressed }) => [
        s.row,
        { height, borderRadius: rounded },
        pressed && { backgroundColor: s.theme.ink(0.06) },
      ]}
      onPress={() => {
        const node = ref.current;
        if (!node) return;
        node.measureInWindow((x, y, w, h) => onPick(row.action, { x, y, w, h }));
      }}
    >
      <Icon name={row.icon} color={row.danger ? c.warn : c.dim} />
      <Txt size={fontSize} tone={row.danger ? 'warn' : 'soft'}>
        {row.label}
      </Txt>
    </Pressable>
  );
}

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
  onPick: (action: MenuAction, from: Rect) => void;
}) {
  const s = useStyles();
  return (
    <>
      {rows.map((row, i) =>
        row.kind === 'sep' ? (
          <View key={`sep${i}`} style={s.sep} />
        ) : (
          <Row
            key={row.action}
            row={row}
            height={height}
            rounded={rounded}
            fontSize={fontSize}
            onPick={onPick}
          />
        ),
      )}
    </>
  );
}

export const MENU_ROUND = { sheet: radius.r2, popover: radius.r1 } as const;
