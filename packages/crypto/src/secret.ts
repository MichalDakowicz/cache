import { open, seal, type Sealed } from './aes';

const AAD = new TextEncoder().encode('cache:secret:v1');

export type EncryptedSecret = Sealed;

export async function encryptSecret(
  dataKey: CryptoKey,
  plaintext: string,
): Promise<EncryptedSecret> {
  return seal(dataKey, new TextEncoder().encode(plaintext), AAD);
}

/** Throws if the key is wrong or the ciphertext/nonce was modified. */
export async function decryptSecret(dataKey: CryptoKey, secret: EncryptedSecret): Promise<string> {
  return new TextDecoder().decode(await open(dataKey, secret, AAD));
}
