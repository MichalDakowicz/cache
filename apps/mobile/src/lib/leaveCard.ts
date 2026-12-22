interface AppFront {
  isForeground: () => boolean;
  onAppState: (listener: (active: boolean) => void) => () => void;
}

/**
 * Runs `then` once: when the leaving animation ends, or when the app leaves the foreground,
 * whichever is first. Android pauses native animations with the window, so an end alone may
 * never come.
 */
export function leaveCard(
  animate: (end: () => void) => void,
  then: () => void,
  app: AppFront,
): void {
  if (!app.isForeground()) return then();
  let ran = false;
  let off = (): void => undefined;
  const run = () => {
    if (ran) return;
    ran = true;
    off();
    then();
  };
  off = app.onAppState((active) => void (active || run()));
  animate(run);
}
