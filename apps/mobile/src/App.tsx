import { useCallback, useLayoutEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ConnectScreen } from './features/connect/ConnectScreen';
import { useConnect } from './features/connect/useConnect';
import { LockGate } from './features/lock/LockGate';
import { lockApp } from './features/lock/lockApp';
import { DocMenu } from './features/docs/DocMenu';
import { DocScreen } from './features/docs/DocScreen';
import { askNewNote, isOpen, nav, underHidden } from './features/notes/noteNav';
import { NoteMenus } from './features/notes/NoteMenus';
import { NoteScreen } from './features/notes/NoteScreen';
import { NotesProvider } from './features/notes/NotesProvider';
import { NotesScreen } from './features/notes/NotesScreen';
import { WorkspaceHost } from './features/workspaces/WorkspaceHost';
import { SearchScreen } from './features/search/SearchScreen';
import { startSync } from './features/sync/syncInstance';
import { EnvsScreen } from './features/envs/EnvsScreen';
import { VaultScreen } from './features/vault/VaultScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { palettes, useTheme } from './theme/theme';
import { useStore } from './lib/store';
import { AppCover } from './ui/AppCover';
import { Dock, type Section } from './ui/Dock';
import { ToastHost } from './ui/Toast';

function Main() {
  const [section, setSection] = useState<Section>('notes');
  // before the screens below read the copy: the first start after a sign-in lifts a wipe's refusal
  useLayoutEffect(() => startSync(), []);

  const toNotes = useCallback(() => setSection('notes'), []);
  const onAction = useCallback((action: 'new-note' | 'lock') => {
    if (action === 'lock') return lockApp();
    setSection('notes');
    askNewNote();
  }, []);

  const route = useStore(nav);
  const covered = isOpen(route);

  return (
    <NotesProvider>
      <View style={{ flex: 1 }}>
        {/* under an open note or doc, so out of the screen reader's reach too, and invisible
            once it covers the window: a full uiautomator dump still lists views only hidden from
            accessibility */}
        <View
          style={{ flex: 1, display: underHidden(route) ? 'none' : 'flex' }}
          importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={covered}
          // a view kept either way: flattening it in and out would move the screens under it
          collapsable={false}
        >
          {/* Notes stays mounted so a note being written survives a visit to Search or Settings */}
          <View style={{ flex: 1, display: section === 'notes' ? 'flex' : 'none' }}>
            <NotesScreen />
          </View>
          {section === 'vault' ? <VaultScreen onBack={toNotes} /> : null}
          {section === 'envs' ? <EnvsScreen onBack={toNotes} /> : null}
          {section === 'search' ? <SearchScreen onBack={toNotes} onAction={onAction} /> : null}
          {section === 'settings' ? <SettingsScreen onBack={toNotes} /> : null}
          <Dock current={section} onSelect={setSection} />
        </View>
        <NoteScreen />
        <DocScreen />
        <NoteMenus />
        <DocMenu />
        <WorkspaceHost />
      </View>
    </NotesProvider>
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
