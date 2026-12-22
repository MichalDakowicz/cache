import { useEffect, useRef, type ReactNode } from 'react';
import type { SecretSession } from '@cache/core';
import { SecretsLocked } from './SecretsLocked';
import { useSecretsSession } from './session';
import { useSecretsBack } from './useSecretsBack';
import { useSecretsGate } from './useSecretsGate';

/** A section behind the secrets lock: the locked screen, or what `children` makes of the session. */
export function SecretsSection({
  onBack,
  children,
}: {
  onBack: () => void;
  children: (session: SecretSession) => ReactNode;
}) {
  const gate = useSecretsGate();
  const session = useSecretsSession();
  // the prompt opens by itself once per visit: never again after the owner locked what was open
  const prompted = useRef(false);
  useEffect(() => {
    if (gate.open) prompted.current = true;
  }, [gate.open]);
  useSecretsBack(onBack);
  return session ? children(session) : <SecretsLocked gate={gate} prompted={prompted} />;
}
