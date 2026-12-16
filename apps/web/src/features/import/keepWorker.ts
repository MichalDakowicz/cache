import { readKeepZip } from '@cache/core';
import { fileSource } from './keepSource';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<File>) => void) | null;
  postMessage: (message: unknown) => void;
};

/** One zip per worker: the whole read happens here so the page never waits on it. */
scope.onmessage = (e) => {
  void readKeepZip(fileSource(e.data)).then(
    (result) => scope.postMessage(result),
    () => scope.postMessage({ kind: 'unreadable' }),
  );
};
