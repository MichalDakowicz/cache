export interface TakerDeps {
  /** Gives the password to its login (or the draft). Resolves true when it was taken. */
  take: (password: string) => Promise<boolean> | boolean;
  /** Puts it on the clipboard. Resolves false when the browser refused. */
  copy: (password: string) => Promise<boolean>;
  /** Using the generator keeps the secrets window open. */
  extend: () => void;
  /** False once the popover is gone: nothing more is started for it. */
  alive: () => boolean;
  onBusy?: (busy: boolean) => void;
}

export interface Taker {
  /** Resolves true when the popover can close. */
  use: (password: string) => Promise<boolean>;
  copy: (password: string) => Promise<void>;
}

/**
 * What Use and Copy do with the shown password. Copy copies and also keeps the value, exactly as
 * Use does, but leaves the popover open; Use afterwards with the same value only closes. One
 * thing runs at a time, so a double click saves once.
 */
export function createTaker(deps: TakerDeps): Taker {
  let busy = false;
  let kept: string | null = null;

  const keep = async (password: string): Promise<boolean> => {
    busy = true;
    deps.onBusy?.(true);
    try {
      const taken = await deps.take(password);
      if (taken) kept = password;
      return taken;
    } finally {
      busy = false;
      deps.onBusy?.(false);
    }
  };

  return {
    use: async (password) => {
      if (busy || !deps.alive()) return false;
      deps.extend();
      if (kept === password) return true;
      return (await keep(password)) && deps.alive();
    },
    copy: async (password) => {
      if (busy || !deps.alive()) return;
      deps.extend();
      busy = true;
      let copied: boolean;
      try {
        copied = await deps.copy(password);
      } finally {
        busy = false;
      }
      // a refused copy leaves nothing in the user's hands, so nothing is kept either
      if (copied && kept !== password && deps.alive()) await keep(password);
    },
  };
}
