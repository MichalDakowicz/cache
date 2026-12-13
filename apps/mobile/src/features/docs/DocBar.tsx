import { Pressable, View } from 'react-native';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';

const useStyles = makeStyles(() => ({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));

interface Props {
  onBack: () => void;
  /** The Outline button is there only when the doc has headings. */
  outline: boolean;
  onOutline: () => void;
  /** The ⋯ menu is for a saved doc: a new one has nothing to act on yet. */
  menu: boolean;
  onMenu: () => void;
}

/** Board 27's top bar: Back, Outline and ⋯. */
export function DocBar({ onBack, outline, onOutline, menu, onMenu }: Props) {
  const s = useStyles();
  return (
    <View style={s.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={s.icon}
        onPress={onBack}
      >
        <Icon name="back" />
      </Pressable>
      <View style={{ flex: 1 }} />
      {outline ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Outline"
          style={s.icon}
          onPress={onOutline}
        >
          <Icon name="rows" />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="More"
        accessibilityElementsHidden={!menu}
        disabled={!menu}
        style={[s.icon, !menu && { opacity: 0 }]}
        onPress={onMenu}
      >
        <Icon name="more" />
      </Pressable>
    </View>
  );
}
