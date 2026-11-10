import { useEffect, useState } from 'react';
import '../../styles.secrets.css';
import { useSecretsTimer } from '../lock/secretsStore';

const mmss = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Counts down the open secrets window; absent while locked or when this device has no limit. */
export function LockTimer() {
  const openUntil = useSecretsTimer();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!openUntil) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [openUntil]);

  if (!openUntil || openUntil <= now) return null;
  return (
    <span className="lock-timer" title="Secrets lock again when this runs out">
      {mmss(openUntil - now)}
    </span>
  );
}
