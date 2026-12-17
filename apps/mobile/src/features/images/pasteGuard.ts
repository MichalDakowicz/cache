/**
 * A pasted picture is taken only by the run it was pasted in: one the keyboard hands over after a
 * sign-out (or after the next sign-in) is deleted from the cache, never added.
 */
export function guardPaste<T extends { uri: string }>(
  live: () => boolean,
  take: (image: T) => void,
  drop: (uri: string) => void,
): (image: T) => void {
  return (image) => (live() ? take(image) : drop(image.uri));
}
