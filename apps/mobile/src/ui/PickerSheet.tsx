import { Pressable, View } from 'react-native';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Sheet } from './Sheet';
import { Txt } from './Txt';

export interface Choice<T> {
  value: T;
  label: string;
}

interface Props<T> {
  /** The row's title: the sheet's heading and its accessibility name. */
  title: string;
  visible: boolean;
  value: T;
  choices: readonly Choice<T>[];
  onPick: (value: T) => void;
  onClose: () => void;
}

const useStyles = makeStyles(({ c }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    height: 48,
    paddingHorizontal: space.s4,
    borderRadius: radius.r2,
  },
  radio: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: c.faint,
  },
  on: { borderWidth: 4, borderColor: c.text },
}));

/** Every select is this bottom sheet: the current value marked, a tap picks and closes. */
export function PickerSheet<T extends string | number>({
  title,
  visible,
  value,
  choices,
  onPick,
  onClose,
}: Props<T>) {
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} label={title}>
      <View accessibilityRole="radiogroup">
        <Txt
          size={12}
          tone="faint"
          numberOfLines={1}
          style={{ paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 }}
        >
          {title}
        </Txt>
        {choices.map((choice) => {
          const on = choice.value === value;
          return (
            <Pressable
              key={String(choice.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={s.row}
              onPress={() => {
                onPick(choice.value);
                onClose();
              }}
            >
              <View style={[s.radio, on && s.on]} />
              <Txt size={14} tone="soft">
                {choice.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}
