import { StatusBar } from 'expo-status-bar';
import { Text, useColorScheme, View } from 'react-native';
import { native } from '@cache/tokens/native';
import { normaliseServerAddress } from '@cache/core';

export function App() {
  const palette = native.colors[useColorScheme() === 'light' ? 'light' : 'dark'];
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: palette.bg,
        justifyContent: 'center',
        padding: native.spacing.s4,
      }}
    >
      <Text style={{ color: palette.text, fontSize: native.typography.size.s20 }}>
        Cache {typeof normaliseServerAddress}
      </Text>
      <StatusBar style="auto" />
    </View>
  );
}
