import { SecretsSection } from '../secrets/SecretsSection';
import { VaultOpen } from './VaultOpen';

export function VaultScreen({ onBack }: { onBack: () => void }) {
  return (
    <SecretsSection onBack={onBack}>{(session) => <VaultOpen session={session} />}</SecretsSection>
  );
}
