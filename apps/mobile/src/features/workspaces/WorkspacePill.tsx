import { Pressable, View } from 'react-native';
import { useStore } from '../../lib/store';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { workspaceSheets } from './workspaceSheets';

const useStyles = makeStyles(({ c }) => ({
  // the press area is the full 44; the pill drawn inside it is 36
  hit: { height: 44, minWidth: 44, justifyContent: 'center' },
  off: { opacity: 0.5 },
  pill: {
    height: 36,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s1,
    paddingLeft: space.s3,
    paddingRight: space.s2,
    borderRadius: radius.pill,
  },
  // an empty name stays empty: a bare outlined pill is what makes it findable
  blank: { paddingLeft: space.s2, borderWidth: 1, borderColor: c.lineHi },
}));

/** The workspace button that leads the tag row (boards 09, 32, 35): its name and a chevron. */
export function WorkspacePill() {
  const s = useStyles();
  const { name, ready } = useCurrentWorkspace();
  const open = useStore(workspaceSheets).switcher;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Workspace"
      accessibilityValue={{ text: name }}
      accessibilityState={{ expanded: open, disabled: !ready }}
      disabled={!ready}
      style={[s.hit, !ready && s.off]}
      onPress={() => workspaceSheets.set({ switcher: true })}
    >
      <View style={[s.pill, !name && s.blank]}>
        {name ? (
          <Txt size={13} tone={open ? 'text' : 'soft'} numberOfLines={1} style={{ maxWidth: 160 }}>
            {name}
          </Txt>
        ) : null}
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="chevron" size={14} />
        </View>
      </View>
    </Pressable>
  );
}
