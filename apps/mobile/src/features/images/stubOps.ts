import type { ImageOps } from './types';

const nothing = (): void => undefined;

/** What an image does until the viewer and the ⋯ sheet exist: nothing. The image ops replace it. */
export const stubOps: ImageOps = {
  open: nothing,
  menu: nothing,
  caption: nothing,
  remove: nothing,
};
