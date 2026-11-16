import { useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ConnectScreen } from './features/connect/ConnectScreen';
import { useConnect } from './features/connect/useConnect';
import { LockGate } from './features/lock/LockGate';
import { NotesScreen } from './features/notes/NotesScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { useTheme } from './theme/theme';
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
    <View style={{ flex: 1, backgroundColor: c.bg }}>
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
