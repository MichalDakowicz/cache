import { useEffect } from 'react';
import { Animated, BackHandler, View } from 'react-native';
import { useInsets } from '../../ui/insets';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { SetGroup, SetRow } from '../../ui/SetRow';
import { Txt } from '../../ui/Txt';
import { isOpen } from '../lock/lockStore';
import { AppearanceSection } from './AppearanceSection';
import { ConnectionSection } from './ConnectionSection';
import { DevicesSection } from './DevicesSection';
import { ThisPhoneSection } from './ThisPhoneSection';

const useStyles = makeStyles(({ c }) => ({ root: { flex: 1, backgroundColor: c.bg } }));

/** Boards 21-23. No AI, Tools or Ollama rows: they come with their units. */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const s = useStyles();
  const insets = useInsets();
  const { y, onScroll } = useScrollY();

  // Back goes to Notes like the dock does; without this it would reach a capture bar kept below
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isOpen()) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  return (
    <View style={s.root}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + space.s3,
          paddingHorizontal: space.s4,
          paddingBottom: insets.bottom + 120,
        }}
      >
        <View style={{ marginBottom: space.s5 }}>
          <Txt size={28} weight={600} heading>
            Settings
          </Txt>
          <Txt size={13} tone="dim" style={{ marginTop: space.s1 }}>
            Cache 0.1.0 · open source
          </Txt>
        </View>
        <ConnectionSection />
        <ThisPhoneSection />
        <DevicesSection />
        <AppearanceSection />
        <SetGroup title="Data">
          <SetRow
            title="Import"
            hint="Google Keep import is on the web for now. Open Cache there, Settings → Data → Import."
          />
        </SetGroup>
      </Animated.ScrollView>
      <ScrollEdges y={y} />
    </View>
  );
}
