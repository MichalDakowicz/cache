import { readKeepZip, type ZipSource } from '@cache/core';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<File>) => void) | null;
  postMessage: (message: unknown) => void;
};

/** Only the slices the reader asks for are read from disk, so a 2 GB zip never sits in memory. */
const fileSource = (file: File): ZipSource => ({
  size: file.size,
  read: async (offset, length) =>
    new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
});

/** One zip per worker: the whole read happens here so the page never waits on it. */
scope.onmessage = (e) => {
  void readKeepZip(fileSource(e.data)).then(
    (result) => scope.postMessage(result),
    () => scope.postMessage({ kind: 'unreadable' }),
  );
};
