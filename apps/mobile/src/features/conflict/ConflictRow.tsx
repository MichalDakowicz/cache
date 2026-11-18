import { Pressable, View } from 'react-native';
import type { Cell } from '@cache/core';
import { withOpacity } from '../../lib/color';
import { rowLook } from '../../lib/conflictLook';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(({ c }) => ({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    marginVertical: 2,
    paddingLeft: space.s6,
    paddingRight: space.s3,
    paddingVertical: space.s1,
    borderRadius: radius.r1,
  },
  box: { width: 14, height: 14, borderRadius: 4, borderWidth: 1.5, borderColor: c.faint },
  boxDone: { backgroundColor: c.faint },
  pick: { position: 'absolute', left: space.s2, top: 14 },
}));

interface Props {
  cell: Cell;
  /** Whose text this is ("This phone"), so a tap reads as "This phone: Coffee beans". */
  who: string;
  /** The side is left out of the result. */
  off: boolean;
  onToggle: (pick: string) => void;
}

/** One line of one side (board 18): a changed line is a button that takes it in or out of the result. */
export function ConflictRow({ cell, who, off, onToggle }: Props) {
  const s = useStyles();
  const { c } = s.theme;
  const look = rowLook(cell, off);
  const tint = look.tint ? { backgroundColor: withOpacity(c[look.tint], 0.09) } : null;
  const body = (
    <>
      {cell.shape === 'item' ? <View style={[s.box, cell.done && s.boxDone]} /> : null}
      <Txt
        size={14.5}
        weight={cell.shape === 'title' ? 600 : 400}
        tone={
          look.faint ? 'faint' : cell.kind === 'add' || cell.shape === 'title' ? 'text' : 'soft'
        }
        style={{
          flex: 1,
          ...(look.struck ? { textDecorationLine: 'line-through' } : {}),
        }}
      >
        {cell.text || '​'}
      </Txt>
      {look.picked ? (
        <View style={s.pick} pointerEvents="none">
          <Icon name="check" size={16} />
        </View>
      ) : null}
    </>
  );
  const pick = cell.pick;
  if (pick === null) return <View style={s.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !off }}
      accessibilityLabel={`${who}: ${cell.text}`}
      style={[s.row, tint]}
      onPress={() => onToggle(pick)}
    >
      {body}
    </Pressable>
  );
}
