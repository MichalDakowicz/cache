import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon, type IconName } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(({ c }) => ({
  field: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.s2,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  body: { flex: 1, gap: 2 },
  value: { minHeight: 28, justifyContent: 'center' },
  acts: { flexDirection: 'row', marginRight: -space.s3 },
  act: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));

export interface FieldAction {
  icon: IconName;
  label: string;
  run: () => void;
}

/** One labelled line of an open login, its actions on the right where the thumb is. */
export function FieldRow({
  label,
  actions = [],
  children,
}: {
  label: string;
  actions?: FieldAction[];
  children: ReactNode;
}) {
  const s = useStyles();
  return (
    <View style={s.field}>
      <View style={s.body}>
        <Txt size={12} weight={500} tone="dim">
          {label}
        </Txt>
        <View style={s.value}>{children}</View>
      </View>
      <View style={s.acts}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={s.act}
            onPress={a.run}
          >
            <Icon name={a.icon} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
