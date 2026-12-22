import { totpCode } from '../secrets';
import { storedTotp } from './vaultText';

/** An empty field is valid (it removes the code); anything else must make a code. */
export async function isSavableTotp(input: string): Promise<boolean> {
  const stored = storedTotp(input);
  if (!stored) return true;
  try {
    await totpCode(stored);
    return true;
  } catch {
    return false;
  }
}
