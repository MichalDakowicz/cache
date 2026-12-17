// Kept free of imports: the flush registry reads it, and it must load anywhere.
let picking = 0;

/** True while the gallery or camera is open: the app is in the background but the owner is not away. */
export const isPicking = (): boolean => picking > 0;

/** Marks the picker or camera as open until `run` settles. */
export async function whilePicking<T>(run: () => Promise<T>): Promise<T> {
  picking += 1;
  try {
    return await run();
  } finally {
    picking -= 1;
  }
}
