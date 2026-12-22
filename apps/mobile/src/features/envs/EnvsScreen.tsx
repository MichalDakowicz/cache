import { SecretsSection } from '../secrets/SecretsSection';
import { EnvsOpen } from './EnvsOpen';

export function EnvsScreen({ onBack }: { onBack: () => void }) {
  return (
    <SecretsSection onBack={onBack}>{(session) => <EnvsOpen session={session} />}</SecretsSection>
  );
}
