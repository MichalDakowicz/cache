import { Pressable, View } from 'react-native';
import { upFrom } from '../../lib/folderUp';
import { useStore } from '../../lib/store';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { memory } from './workspaceMemory';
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
  inside: { paddingLeft: space.s2 },
  // an empty name stays empty: a bare outlined pill is what makes it findable
  blank: { paddingLeft: space.s2, borderWidth: 1, borderColor: c.lineHi },
}));

/**
 * The workspace button that leads the tag row (boards 09, 32, 35): its name and a chevron. Inside
 * a folder it reads "‹ Maths" with no chevron and goes up one level (board 41).
 */
export function WorkspacePill() {
  const s = useStyles();
  const { name, ready, folder, folders } = useCurrentWorkspace();
  const open = useStore(workspaceSheets).switcher;
  const inside = folders.find((f) => f.id === folder);
  const up = upFrom(folder, folders);
  if (inside && up !== undefined) {
    const above = folders.find((f) => f.id === up)?.name ?? name;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        accessibilityValue={{ text: above }}
        style={s.hit}
        onPress={() => memory.rememberFolder(up)}
      >
        <View style={[s.pill, s.inside, !inside.name && s.blank]}>
          <Icon name="back" size={14} />
          {inside.name ? (
            <Txt size={13} tone="soft" numberOfLines={1} style={{ maxWidth: 160 }}>
              {inside.name}
            </Txt>
          ) : null}
        </View>
      </Pressable>
    );
  }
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
