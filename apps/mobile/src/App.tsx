import { useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ConnectScreen } from './features/connect/ConnectScreen';
import { useConnect } from './features/connect/useConnect';
import { LockGate } from './features/lock/LockGate';
import { NotesScreen } from './features/notes/NotesScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { palettes, useTheme } from './theme/theme';
import { AppCover } from './ui/AppCover';
import { Dock, type Section } from './ui/Dock';
import { ToastHost } from './ui/Toast';

function Main() {
  const [section, setSection] = useState<Section>('notes');
  return (
    <View style={{ flex: 1 }}>
      {section === 'notes' ? <NotesScreen /> : <SettingsScreen />}
      <Dock current={section} onSelect={setSection} />
    </View>
  );
}

export function App() {
  const { c, scheme } = useTheme();
  const connect = useConnect();

  return (
    // Until the stored session is read the screen stays the dark launch colour, never light.
    <View
      style={{ flex: 1, backgroundColor: connect.status === 'checking' ? palettes.dark.bg : c.bg }}
    >
      {connect.status === 'connected' ? (
        <LockGate>
          <Main />
        </LockGate>
      ) : connect.status === 'checking' ? null : (
        <ConnectScreen connect={connect} />
      )}
      <ToastHost />
      <AppCover />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </View>
  );
}
