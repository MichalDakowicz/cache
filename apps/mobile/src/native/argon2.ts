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
      (error, result) => {
        if (error) return reject(error);
        // the native buffer is wiped once the key is copied out
        const native = ArrayBuffer.isView(result)
          ? new Uint8Array(result.buffer, result.byteOffset, result.byteLength)
          : new Uint8Array(result as ArrayBuffer);
        const key = native.slice();
        native.fill(0);
        resolve(key);
      },
    );
  });
}
