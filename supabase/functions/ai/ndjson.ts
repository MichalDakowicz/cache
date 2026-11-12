// Reading an NDJSON body line by line. No imports, so vitest can load this file as it is.

/** The lines of an NDJSON body; a final line without a newline is still returned. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let at = buf.indexOf('\n');
      while (at >= 0) {
        const line = buf.slice(0, at).trim();
        buf = buf.slice(at + 1);
        if (line) yield line;
        at = buf.indexOf('\n');
      }
    }
    buf += dec.decode();
    if (buf.trim()) yield buf.trim();
  } finally {
    reader.cancel().catch(() => {});
  }
}
