import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useInsets } from './insets';
import { space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Mark } from './Mark';
import { Txt } from './Txt';

interface Props {
  title: string;
  /** The line under the title. */
  sub?: ReactNode;
  /** Extra room at the bottom, so the content clears something drawn over it (the system prompt). */
  clearBottom?: number;
  children?: ReactNode;
  footer?: string;
}

const useStyles = makeStyles(({ c }) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: space.s5,
    paddingBottom: space.s7,
  },
  mark: { alignSelf: 'center', marginBottom: space.s5 },
  form: { marginTop: space.s6, gap: space.s4 },
}));

/** The Connect and Locked screens: mark, title, a line, the form, a foot line. */
export function GateFrame({ title, sub, clearBottom = 0, children, footer }: Props) {
  const s = useStyles();
  const insets = useInsets();
  return (
    <View style={[s.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: space.s7 + clearBottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.mark}>
          <Mark />
        </View>
        <Txt size={28} weight={600} heading align="center">
          {title}
        </Txt>
        {typeof sub === 'string' ? (
          <Txt size={13.5} tone="dim" lh={1.5} align="center" style={{ marginTop: space.s2 }}>
            {sub}
          </Txt>
        ) : (
          sub
        )}
        <View style={s.form}>{children}</View>
        {footer ? (
          <Txt size={12} tone="faint" lh={1.5} align="center" style={{ marginTop: space.s5 }}>
            {footer}
          </Txt>
        ) : null}
      </ScrollView>
    </View>
  );
}
