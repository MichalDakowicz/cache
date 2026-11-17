import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { TINTS, type Tint } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';

const LABELS: Record<Tint, string> = {
  sand: 'Sand',
  sage: 'Sage',
  slate: 'Slate',
  clay: 'Clay',
  mist: 'Mist',
};

const useStyles = makeStyles(({ c }) => ({
  row: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
  },
  dots: { flexDirection: 'row', gap: space.s2 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: c.lineHi,
  },
  // board 12: a 1.5 ring 2 px off the swatch, the same circle for every swatch, none or tinted
  ring: {
    position: 'absolute',
    left: -3.5,
    right: -3.5,
    top: -3.5,
    bottom: -3.5,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: c.text,
  },
}));

/** Lives only in a note's ⋯ menu; the menu stays open so tints can be compared. */
export function TintRow({
  current,
  onPick,
}: {
  current: Tint | null;
  onPick: (tint: Tint | null) => void;
}) {
  const s = useStyles();
  const { tint } = s.theme;
  const [value, setValue] = useState(current);
  const pick = (next: Tint | null) => {
    setValue(next);
    onPick(next);
  };
  const dot = (next: Tint | null, label: string) => (
    <Pressable
      key={label}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: value === next }}
      hitSlop={4}
      onPress={() => pick(next)}
    >
      <View style={[s.dot, next ? { backgroundColor: tint(next, 0.55) } : null]}>
        {value === next ? <View pointerEvents="none" style={s.ring} /> : null}
      </View>
    </Pressable>
  );
  return (
    <View style={s.row} accessibilityRole="radiogroup">
      <Txt size={14} tone="soft" style={{ flex: 1 }}>
        Tint
      </Txt>
      <View style={s.dots}>
        {dot(null, 'None')}
        {TINTS.map((t) => dot(t, LABELS[t]))}
      </View>
    </View>
  );
}
