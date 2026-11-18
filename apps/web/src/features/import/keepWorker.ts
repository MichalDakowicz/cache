import { readKeepZip } from '@cache/core';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<File>) => void) | null;
  postMessage: (message: unknown) => void;
};

/** One zip per worker: the whole read happens here so the page never waits on it. */
scope.onmessage = (e) => {
  void readKeepZip(e.data.stream()).then(
    (result) => scope.postMessage(result),
    () => scope.postMessage({ kind: 'unreadable' }),
  );
};
