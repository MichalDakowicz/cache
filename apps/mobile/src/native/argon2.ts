import { argon2 } from 'react-native-quick-crypto';

/** RFC 9106 Argon2id v1.3 on OpenSSL, same output as @noble/hashes. `memoryKiB` is the m parameter. */
export function argon2id(
  password: Uint8Array,
  salt: Uint8Array,
  options: { memoryKiB: number; passes: number; parallelism: number; dkLen: number },
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: password,
        nonce: salt,
        memory: options.memoryKiB,
        passes: options.passes,
        parallelism: options.parallelism,
        tagLength: options.dkLen,
      },
      (error, result) => (error ? reject(error) : resolve(new Uint8Array(result))),
    );
  });
}
