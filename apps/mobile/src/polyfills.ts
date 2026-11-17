// Must be the first import of the app entry: @cache/core and @cache/crypto read
// the global `crypto`, TextEncoder and URL while their modules load.
import 'react-native-url-polyfill/auto';
import { install } from 'react-native-quick-crypto';

install();

type TextCodec = { new (): unknown };
type BufferLike = {
  from(
    data: string | Uint8Array,
    encoding?: string,
  ): Uint8Array & { toString(encoding: string): string };
};
const g = globalThis as unknown as {
  Buffer: BufferLike;
  TextEncoder?: TextCodec;
  TextDecoder?: TextCodec;
};

if (!g.TextEncoder) {
  g.TextEncoder = class {
    readonly encoding = 'utf-8';
    encode(input = ''): Uint8Array {
      return new Uint8Array(g.Buffer.from(input, 'utf8'));
    }
  };
}

if (!g.TextDecoder) {
  g.TextDecoder = class {
    readonly encoding = 'utf-8';
    decode(input?: ArrayBuffer | ArrayBufferView): string {
      if (!input) return '';
      const bytes = ArrayBuffer.isView(input)
        ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        : new Uint8Array(input);
      return g.Buffer.from(bytes).toString('utf8');
    }
  };
}
