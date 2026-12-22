import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useForeground } from '../../native/appState';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import { enforceExpiry, lockSecrets, useSecretsOpenUntil } from './session';

const useStyles = makeStyles(({ c }) => ({
  pill: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.s3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
  },
}));

const mmss = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** How long secrets stay open; a tap locks now. Absent on a phone with no window. */
export function LockPill() {
  const s = useStyles();
  const until = useSecretsOpenUntil();
  const foreground = useForeground();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until || !foreground) return;
    const tick = () => {
      setNow(Date.now());
      enforceExpiry();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until, foreground]);
  if (!until) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Lock now, ${mmss(until - now)} left`}
      hitSlop={6}
      style={s.pill}
      onPress={lockSecrets}
    >
      <Icon name="lock" size={14} color={s.theme.c.dim} />
      <Txt size={12} mono tone="dim">
        {mmss(until - now)}
      </Txt>
    </Pressable>
  );
}
