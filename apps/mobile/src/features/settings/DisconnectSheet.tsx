import { useRef } from 'react';
import { ScrollView, View } from 'react-native';
import type { UnsyncedEdits } from '@cache/core';
import { COPY_TEXT_LABEL, DISCONNECT_LINE, disconnectHeading } from '../../lib/disconnectText';
import { space } from '../../theme/theme';
import { Pill } from '../../ui/Pill';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';

interface Props {
  /** The edits that would be lost; null while the sheet is closed. */
  pending: UnsyncedEdits | null;
  onCopy: () => void;
  onCancel: () => void;
  onDisconnect: () => void;
}

/** What Disconnect would throw away: the notes by title, and Copy text, Cancel, Disconnect. */
export function DisconnectSheet({ pending, onCopy, onCancel, onDisconnect }: Props) {
  // the last asked stays while the sheet slides away
  const last = useRef(pending);
  if (pending) last.current = pending;
  const shown = last.current;
  return (
    <Sheet visible={pending !== null} onClose={onCancel} label="Disconnect">
      {shown ? (
        <View style={{ paddingHorizontal: space.s4, gap: space.s3 }}>
          <Txt size={17} weight={600} heading>
            {disconnectHeading(shown.edits)}
          </Txt>
          <Txt size={13} tone="dim">
            {DISCONNECT_LINE}
          </Txt>
          {shown.items.length > 0 ? (
            <ScrollView style={{ maxHeight: 160 }}>
              {shown.items.map((item) => (
                <Txt key={`${item.table}:${item.id}`} size={13.5} tone="soft" numberOfLines={1}>
                  {item.title}
                </Txt>
              ))}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s2 }}>
            <Pill label={COPY_TEXT_LABEL} variant="ghost" onPress={onCopy} />
            <View style={{ flex: 1 }} />
            <Pill label="Cancel" variant="ghost" onPress={onCancel} />
            <Pill label="Disconnect" warn onPress={onDisconnect} />
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
