import { useCallback, useState } from 'react';
import { Animated, View } from 'react-native';
import type { SecretSession } from '@cache/core';
import { space } from '../../theme/theme';
import { useInsets } from '../../ui/insets';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { Txt } from '../../ui/Txt';
import { FindRow } from '../secrets/FindRow';
import { useSecretRead } from '../secrets/useSecretRead';
import { filterGroups, keysLabel, readGroups } from './envList';

/** Board 70, read only: files open in a later slice. */
export function EnvsOpen({ session }: { session: SecretSession }) {
  const insets = useInsets();
  const groups = useSecretRead(useCallback(() => readGroups(session), [session]));
  const [query, setQuery] = useState('');
  const found = filterGroups(groups ?? [], query);
  const { y, onScroll } = useScrollY();
  return (
    <View style={{ flex: 1 }}>
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        contentContainerStyle={{
          paddingTop: insets.top + space.s2,
          paddingHorizontal: space.s4,
          paddingBottom: insets.bottom + 110,
        }}
      >
        <FindRow placeholder="Find a key or project" value={query} onChange={setQuery} />
        {found.map((group) => (
          <View key={group.id}>
            <Txt
              size={12}
              weight={500}
              tone="dim"
              style={{ marginTop: space.s4, marginBottom: space.s1, paddingHorizontal: space.s3 }}
            >
              {group.name}
            </Txt>
            {group.files.map((file) => (
              <View
                key={file.id}
                style={{
                  height: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.s3,
                  paddingHorizontal: space.s3,
                }}
              >
                <Txt size={13.5} mono weight={500} numberOfLines={1} style={{ flex: 1 }}>
                  {file.name}
                </Txt>
                <Txt size={12} tone="dim">
                  {keysLabel(file.keys)}
                </Txt>
              </View>
            ))}
          </View>
        ))}
        {groups && found.length === 0 ? (
          <Txt size={13.5} tone="dim" style={{ marginTop: space.s2, marginHorizontal: space.s3 }}>
            Nothing here.
          </Txt>
        ) : null}
      </Animated.ScrollView>
      <ScrollEdges y={y} />
    </View>
  );
}
