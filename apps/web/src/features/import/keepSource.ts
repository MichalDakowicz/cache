import type { ZipSource } from '@cache/core';

/** Only the slices the reader asks for are read from disk, so a 2 GB zip never sits in memory. */
export const fileSource = (file: File): ZipSource => ({
  size: file.size,
  read: async (offset, length) =>
    new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
});
