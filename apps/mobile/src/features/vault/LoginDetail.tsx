import { useEffect, useState } from 'react';
import { Animated, Linking, Pressable, View } from 'react-native';
import { isValidTotp, type VaultItem } from '@cache/core';
import { useForeground } from '../../native/appState';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { Txt } from '../../ui/Txt';
import { copyPlain, copySecret } from '../secrets/copy';
import { LockPill } from '../secrets/LockPill';
import { FieldRow } from './FieldRow';
import { OneTimeRow } from './OneTimeRow';
import { badgeLetter, changedLabel, openableUrl } from './vaultText';

/** Dots that say "a password" without saying how long it is. */
const MASK = '•'.repeat(16);

const useStyles = makeStyles(({ c, ink }) => ({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', marginHorizontal: -space.s2 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    marginTop: space.s1,
    marginBottom: space.s3,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: radius.r3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink(0.07),
  },
  warn: { flexDirection: 'row', gap: space.s2, marginTop: space.s4 },
  warnIcon: { marginTop: 2 },
  root: { flex: 1, backgroundColor: c.bg },
}));

/** Board 63, reading only. Unmounted on Back and on lock, so a shown password goes with it. */
export function LoginDetail({
  item,
  warn,
  onBack,
}: {
  item: VaultItem;
  warn: string | null;
  onBack: () => void;
}) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  const [shown, setShown] = useState(false);
  const foreground = useForeground();
  useEffect(() => {
    if (!foreground) setShown(false);
  }, [foreground]);
  const site = openableUrl(item.url);
  const { y, onScroll } = useScrollY();

  return (
    <View style={s.root}>
      <Animated.ScrollView
        onScroll={onScroll}
        contentContainerStyle={{
          paddingTop: insets.top,
          paddingHorizontal: space.s4,
          paddingBottom: insets.bottom + 110,
        }}
      >
        <View style={s.bar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={s.back}
            onPress={onBack}
          >
            <Icon name="back" />
          </Pressable>
          <View style={{ flex: 1 }} />
          <LockPill />
        </View>
        <View style={s.head}>
          <View style={s.badge}>
            <Txt size={18} weight={600} tone="soft">
              {badgeLetter(item.title)}
            </Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt size={22} weight={600} heading>
              {item.title}
            </Txt>
            <Txt size={12.5} tone="dim" style={{ marginTop: space.s1 }}>
              {changedLabel(item.updatedAt)}
            </Txt>
          </View>
        </View>
        <FieldRow
          label="Username"
          actions={
            item.username
              ? [
                  {
                    icon: 'copy',
                    label: 'Copy username',
                    run: () => void copyPlain(item.username, 'Username copied'),
                  },
                ]
              : []
          }
        >
          <Txt size={14.5}>{item.username}</Txt>
        </FieldRow>
        <FieldRow
          label="Password"
          actions={
            item.password
              ? [
                  {
                    icon: shown ? 'eye-off' : 'eye',
                    label: shown ? 'Hide' : 'Show',
                    run: () => setShown((v) => !v),
                  },
                  {
                    icon: 'copy',
                    label: 'Copy password',
                    run: () => void copySecret(item.password, 'Password copied'),
                  },
                ]
              : []
          }
        >
          <Txt size={14} mono>
            {item.password ? (shown ? item.password : MASK) : ''}
          </Txt>
        </FieldRow>
        {isValidTotp(item.totp) ? <OneTimeRow totp={item.totp} /> : null}
        {item.url ? (
          <FieldRow
            label="Website"
            actions={
              site
                ? [
                    {
                      icon: 'globe',
                      label: 'Open website',
                      run: () => void Linking.openURL(site).catch(() => {}),
                    },
                  ]
                : []
            }
          >
            <Txt size={14.5}>{item.url}</Txt>
          </FieldRow>
        ) : null}
        {item.notes ? (
          <FieldRow label="Notes">
            <Txt size={14.5} tone="dim" lh={1.5}>
              {item.notes}
            </Txt>
          </FieldRow>
        ) : null}
        {warn ? (
          <View style={s.warn}>
            <View style={s.warnIcon}>
              <Icon name="warn" size={16} color={c.warn} />
            </View>
            <Txt size={13} tone="warn" lh={1.5} style={{ flex: 1 }}>
              {warn}
            </Txt>
          </View>
        ) : null}
      </Animated.ScrollView>
      <ScrollEdges y={y} />
    </View>
  );
}
