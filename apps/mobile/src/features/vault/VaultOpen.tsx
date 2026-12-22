import { useCallback, useState } from 'react';
import { Animated, View } from 'react-native';
import { listVaultItems, type SecretSession, type VaultItem } from '@cache/core';
import { space } from '../../theme/theme';
import { useInsets } from '../../ui/insets';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { Txt } from '../../ui/Txt';
import { FindRow } from '../secrets/FindRow';
import { useSecretRead } from '../secrets/useSecretRead';
import { useSecretsBack } from '../secrets/useSecretsBack';
import { LoginDetail } from './LoginDetail';
import { LoginRow } from './LoginRow';
import { filterLogins, warnFor } from './vaultText';

/** Only mounted while a login is open, so its Back answers before the section's. */
function BackToList({ onBack }: { onBack: () => void }) {
  useSecretsBack(onBack);
  return null;
}

/** Boards 62, 63, 78 and 79: the list, and one login open over it. */
export function VaultOpen({ session }: { session: SecretSession }) {
  const insets = useInsets();
  const items = useSecretRead(useCallback(() => listVaultItems(session), [session]));
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const { y, onScroll } = useScrollY();
  const toList = useCallback(() => setOpenId(null), []);
  // a login removed on another device leaves the list showing
  const open = items?.find((i) => i.id === openId);

  if (items && open) {
    return (
      <>
        <BackToList onBack={toList} />
        <LoginDetail key={open.id} item={open} warn={warnFor(open.id, items)} onBack={toList} />
      </>
    );
  }
  const found = filterLogins(items ?? [], query);
  return (
    <View style={{ flex: 1 }}>
      <Animated.FlatList
        data={found}
        keyExtractor={(item: VaultItem) => item.id}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        contentContainerStyle={{
          paddingTop: insets.top + space.s2,
          paddingHorizontal: space.s4,
          paddingBottom: insets.bottom + 110,
        }}
        ListHeaderComponent={
          <FindRow placeholder="Find a login" value={query} onChange={setQuery} />
        }
        renderItem={({ item }: { item: VaultItem }) => <LoginRow item={item} onOpen={setOpenId} />}
        ListEmptyComponent={
          items ? (
            <Txt size={13.5} tone="dim" style={{ marginTop: space.s2, marginHorizontal: space.s3 }}>
              Nothing here.
            </Txt>
          ) : undefined
        }
      />
      <ScrollEdges y={y} />
    </View>
  );
}
